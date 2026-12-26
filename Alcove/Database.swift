import Foundation
import SQLite3

/// Alcove's database: one SQLite file in the app's own Application Support folder.
///
/// Every note, notebook, tag and setting arrives here already sealed with
/// XChaCha20-Poly1305 by the page (see crypto.js), so this file only ever holds
/// ciphertext plus each record's id. The password never reaches Swift.
///
/// Tables:
///   meta(k, v)        the wrapped keyring and other small JSON values
///   items(id, rec, t) one sealed record per row, as JSON {id, n, c}, and when it last changed (ms)
///   tomb(id, t)       records deleted on this Mac, so sync can pass the deletion on
///   remote(id, t, stamp) what the sync folder holds for each record (see SyncEngine.swift)
final class Database {
    private var db: OpaquePointer?
    let url: URL
    /// The page saves on the main thread while sync works in the background; changes that read and then write hold this.
    private let lock = NSRecursiveLock()

    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    /// ~/Library/Containers/<bundle id>/Data/Library/Application Support/Alcove/alcove.sqlite
    static func openDefault() throws -> Database {
        let fm = FileManager.default
        let support = try fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        let folder = support.appendingPathComponent("Alcove", isDirectory: true)
        try fm.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        return try Database(url: folder.appendingPathComponent("alcove.sqlite"))
    }

    init(url: URL) throws {
        self.url = url
        let flags = SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX
        if sqlite3_open_v2(url.path, &db, flags, nil) != SQLITE_OK {
            let message = db.map { String(cString: sqlite3_errmsg($0)) } ?? "unknown error"
            sqlite3_close(db)
            db = nil
            throw Failure(message: "Couldn't open the database: \(message)")
        }
        // WAL keeps writes quick; secure_delete zeroes the space that deleted rows used.
        try exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA secure_delete = ON;")
        try exec("""
            CREATE TABLE IF NOT EXISTS meta  (k  TEXT PRIMARY KEY NOT NULL, v   TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY NOT NULL, rec TEXT NOT NULL);
            """)
        // Version 3 of the app adds change times and deletion records for iCloud Drive sync.
        var hasTime = false
        try run("PRAGMA table_info(items)", []) { if Database.text($0, 1) == "t" { hasTime = true } }
        if !hasTime { try exec("ALTER TABLE items ADD COLUMN t INTEGER NOT NULL DEFAULT 0;") }
        try exec("""
            CREATE TABLE IF NOT EXISTS tomb   (id TEXT PRIMARY KEY NOT NULL, t INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS remote (id TEXT PRIMARY KEY NOT NULL, t INTEGER NOT NULL, stamp TEXT NOT NULL);
            """)
        // Records sealed with another library's key while two libraries are being combined (see combineCloud). Anything
        // left here means that never finished, and the notes themselves were not touched.
        try exec("CREATE TABLE IF NOT EXISTS staged (id TEXT PRIMARY KEY NOT NULL, rec TEXT NOT NULL); DELETE FROM staged;")
        // Ids and times on their own, so sync can look for changes without reading past every attachment.
        try exec("CREATE INDEX IF NOT EXISTS items_time ON items (id, t);")
        try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
    }

    /// Milliseconds since 1970, the clock every change time uses.
    static func now() -> Int64 { Int64(Date().timeIntervalSince1970 * 1000) }

    /// Called after the page saves or deletes something, so sync can send it.
    var onLocalChange: (() -> Void)?

    deinit {
        sqlite3_close(db)
    }

    // MARK: The calls the page makes (see NativeStore in crypto.js)

    func getMeta(_ key: String) throws -> String? {
        var value: String?
        try run("SELECT v FROM meta WHERE k = ?", [key]) { value = Database.text($0, 0) }
        return value
    }

    func setMeta(_ key: String, _ value: String) throws {
        lock.lock(); defer { lock.unlock() }
        try run("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", [key, value])
        if key == "keyring" {
            // A new password (or a keyring taken from the sync folder) gets a fresh change time.
            let old = Int64(try getMeta("sync.keyring.t") ?? "0") ?? 0
            try run("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", ["sync.keyring.t", String(max(Database.now(), old + 1))])
            onLocalChange?()
        }
    }

    /// Stores a keyring that came from the sync folder, keeping its change time.
    func setSyncedKeyring(_ value: String, time: Int64) throws {
        lock.lock(); defer { lock.unlock() }
        try run("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", ["keyring", value])
        try run("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", ["sync.keyring.t", String(time)])
    }

    func allRecords() throws -> [String] {
        var records: [String] = []
        try run("SELECT rec FROM items", []) { records.append(Database.text($0, 0)) }
        return records
    }

    /// Every record's id, oldest first. Reads no record contents, so it stays quick with large attachments.
    func recordIDs() throws -> [String] {
        var ids: [String] = []
        try run("SELECT id FROM items ORDER BY rowid", []) { ids.append(Database.text($0, 0)) }
        return ids
    }

    /// Records for the first of `ids`, in order, stopping once about `limit` bytes are read, so a batch never
    /// holds a whole library. At least one is always read. An id with no record gives nil. The caller asks again
    /// from where the answer stopped.
    func records(ids: [String], limit: Int) throws -> [String?] {
        var out: [String?] = []
        var size = 0
        for id in ids {
            let record = try self.record(id: id)?.record
            out.append(record)
            size += record?.utf8.count ?? 0
            if size >= limit { break }
        }
        return out
    }

    /// One record and its change time, read together.
    func record(id: String) throws -> (record: String, t: Int64)? {
        var found: (record: String, t: Int64)?
        try run("SELECT rec, t FROM items WHERE id = ?", [id]) {
            found = (record: Database.text($0, 0), t: sqlite3_column_int64($0, 1))
        }
        return found
    }

    func put(id: String, record: String) throws {
        lock.lock(); defer { lock.unlock() }
        try writeItem(id: id, record: record)
        onLocalChange?()
    }

    private func writeItem(id: String, record: String) throws {
        // The change time always moves forward, even if another device's clock is ahead of this one.
        let now = String(Database.now())
        try run("""
            INSERT INTO items (id, rec, t) VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET rec = excluded.rec, t = MAX(excluded.t, items.t + 1)
            """, [id, record, now])
        try run("DELETE FROM tomb WHERE id = ?", [id])
    }

    /// Commit a note and its newly sealed file records together, or keep the old vault box.
    func replaceLocked(id: String, nonce: String, rows: [[String: String]]) throws {
        lock.lock(); defer { lock.unlock() }
        try exec("BEGIN IMMEDIATE")
        do {
            guard let current = try record(id: id),
                  let saved = try JSONSerialization.jsonObject(with: Data(current.record.utf8)) as? [String: Any],
                  saved["n"] as? String == nonce, rows.last?["id"] == id else {
                throw Failure(message: "Note changed. Reopen it and try again.")
            }
            for (index, row) in rows.enumerated() {
                guard let key = row["id"], let value = row["rec"],
                      let parsed = try JSONSerialization.jsonObject(with: Data(value.utf8)) as? [String: Any],
                      parsed["id"] as? String == key, parsed["n"] is String, parsed["c"] is String else {
                    throw Failure(message: "Invalid encrypted record.")
                }
                if index < rows.count - 1 {
                    guard try record(id: key) == nil else { throw Failure(message: "Attachment id in use.") }
                }
                try writeItem(id: key, record: value)
            }
            try exec("COMMIT")
        } catch {
            try? exec("ROLLBACK")
            throw error
        }
        onLocalChange?()
    }

    func delete(id: String) throws {
        lock.lock(); defer { lock.unlock() }
        var old: Int64 = 0
        try run("SELECT t FROM items WHERE id = ?", [id]) { old = sqlite3_column_int64($0, 0) }
        try run("DELETE FROM items WHERE id = ?", [id])
        try run("INSERT INTO tomb (id, t) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET t = excluded.t",
                [id, String(max(Database.now(), old + 1))])
        onLocalChange?()
    }

    func wipe() throws {
        lock.lock(); defer { lock.unlock() }
        try exec("DELETE FROM items; DELETE FROM meta; DELETE FROM tomb; DELETE FROM remote; DELETE FROM staged;")
        try exec("VACUUM;")
    }

    // MARK: Sync bookkeeping (see SyncEngine.swift)

    /// This Mac's change time for a record: when it was last saved, or when it was deleted (deleted is then true).
    func localTime(id: String) throws -> (t: Int64, deleted: Bool)? {
        var found: (Int64, Bool)?
        try run("SELECT t FROM items INDEXED BY items_time WHERE id = ?", [id]) { found = (sqlite3_column_int64($0, 0), false) }
        if found == nil { try run("SELECT t FROM tomb WHERE id = ?", [id]) { found = (sqlite3_column_int64($0, 0), true) } }
        return found.map { (t: $0.0, deleted: $0.1) }
    }

    /// Takes a record or a deletion from the sync folder when it is newer than this device's copy.
    ///
    /// `lastSeen` is the time the folder's copy had when this device last read or wrote it. When this device changed
    /// the record since then (its time is newer) and the folder's copy changed too, both devices edited it: the newer
    /// one still wins here, so every device ends up with the same record, and the one that lost comes back as
    /// `other` so the interface can keep it and ask which to use. Nothing else in the database changes for that.
    func applyRemote(id: String, record: String?, time: Int64, lastSeen: Int64?) throws -> (changed: Bool, other: String?) {
        lock.lock(); defer { lock.unlock() }
        var mine: String?
        try run("SELECT rec FROM items WHERE id = ?", [id]) { mine = Database.text($0, 0) }
        let local = try localTime(id: id)
        let bothChanged: Bool = {
            guard let seen = lastSeen, let local = local, !local.deleted, record != nil, mine != record else { return false }
            return local.t > seen && time > seen
        }()
        if record == nil, let seen = lastSeen, let local = local, !local.deleted, local.t > seen, local.t <= time {
            // Deleted on another device after this one changed it: keep the change rather than lose it. Making it
            // newer than the deletion sends it back to the folder, so the other device gets the note back too.
            try run("UPDATE items SET t = ? WHERE id = ?", [String(time + 1), id])
            return (false, nil)
        }
        if let local = local {
            if local.t > time { return (false, bothChanged ? record : nil) }
            if local.t == time {
                if !local.deleted, let mine = mine, mine == record { return (false, nil) } // already the same everywhere
                // Same time on both sides: settle it the same way on every device, so they agree.
                if local.deleted || record == nil { return (false, nil) }
                if (mine ?? "") >= record! {
                    // This copy wins the tie. Make it newer, so it goes back to the folder and the other device takes it.
                    try run("UPDATE items SET t = t + 1 WHERE id = ?", [id])
                    return (false, bothChanged ? record : nil)
                }
            }
        } else if record == nil {
            try run("INSERT INTO tomb (id, t) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET t = excluded.t", [id, String(time)])
            return (false, nil)
        }
        if let record = record {
            try run("INSERT INTO items (id, rec, t) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET rec = excluded.rec, t = excluded.t",
                    [id, record, String(time)])
            try run("DELETE FROM tomb WHERE id = ?", [id])
        } else {
            try run("DELETE FROM items WHERE id = ?", [id])
            try run("INSERT INTO tomb (id, t) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET t = excluded.t", [id, String(time)])
        }
        return (true, bothChanged ? mine : nil)
    }

    /// What the sync folder held for each record the last time it was read or written.
    func remoteStamps() throws -> [String: (t: Int64, stamp: String)] {
        var out: [String: (t: Int64, stamp: String)] = [:]
        try run("SELECT id, t, stamp FROM remote", []) { out[Database.text($0, 0)] = (t: sqlite3_column_int64($0, 1), stamp: Database.text($0, 2)) }
        return out
    }

    func setRemote(id: String, time: Int64, stamp: String) throws {
        try run("INSERT INTO remote (id, t, stamp) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET t = excluded.t, stamp = excluded.stamp",
                [id, String(time), stamp])
    }

    func forgetRemote(id: String? = nil) throws {
        if let id = id { try run("DELETE FROM remote WHERE id = ?", [id]) } else { try exec("DELETE FROM remote;") }
    }

    /// Records and deletions on this Mac that are newer than what the sync folder holds. Only ids: the caller reads
    /// one record at a time with record(id:), so attachments never pile up in memory.
    func pendingUploads() throws -> [(id: String, deleted: Bool, t: Int64)] {
        lock.lock(); defer { lock.unlock() }
        var out: [(id: String, deleted: Bool, t: Int64)] = []
        try run("SELECT i.id, i.t FROM items i LEFT JOIN remote r ON r.id = i.id WHERE r.id IS NULL OR i.t > r.t", []) {
            out.append((id: Database.text($0, 0), deleted: false, t: sqlite3_column_int64($0, 1)))
        }
        try run("SELECT b.id, b.t FROM tomb b LEFT JOIN remote r ON r.id = b.id WHERE r.id IS NOT NULL AND b.t > r.t", []) {
            out.append((id: Database.text($0, 0), deleted: true, t: sqlite3_column_int64($0, 1)))
        }
        return out
    }

    /// How many records are still to be written to the sync folder.
    func waiting() throws -> Int {
        var n = 0
        try run("SELECT COUNT(*) FROM items i INDEXED BY items_time LEFT JOIN remote r ON r.id = i.id WHERE r.id IS NULL OR i.t > r.t", []) { n = Int(sqlite3_column_int64($0, 0)) }
        return n
    }

    func count() throws -> Int {
        var n = 0
        try run("SELECT COUNT(*) FROM items", []) { n = Int(sqlite3_column_int64($0, 0)) }
        return n
    }

    // MARK: SQLite helpers

    private static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

    private func exec(_ sql: String) throws {
        lock.lock(); defer { lock.unlock() }
        var error: UnsafeMutablePointer<CChar>?
        if sqlite3_exec(db, sql, nil, nil, &error) != SQLITE_OK {
            let message = error.map { String(cString: $0) } ?? "unknown error"
            sqlite3_free(error)
            throw Failure(message: message)
        }
    }

    private func run(_ sql: String, _ values: [String], row: ((OpaquePointer) -> Void)? = nil) throws {
        // The page (main thread) and sync (a background queue) share this connection, one call at a time.
        lock.lock(); defer { lock.unlock() }
        var statement: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &statement, nil) == SQLITE_OK, let stmt = statement else {
            throw lastError()
        }
        defer { sqlite3_finalize(stmt) }
        for (index, value) in values.enumerated() {
            guard sqlite3_bind_text(stmt, Int32(index + 1), value, -1, Database.transient) == SQLITE_OK else {
                throw lastError()
            }
        }
        while true {
            let result = sqlite3_step(stmt)
            if result == SQLITE_ROW {
                row?(stmt)
            } else if result == SQLITE_DONE {
                return
            } else {
                throw lastError()
            }
        }
    }

    private func lastError() -> Failure {
        Failure(message: db.map { String(cString: sqlite3_errmsg($0)) } ?? "the database is closed")
    }

    private static func text(_ stmt: OpaquePointer, _ column: Int32) -> String {
        guard let chars = sqlite3_column_text(stmt, column) else { return "" }
        return String(cString: chars)
    }
}

#if ALCOVE_CLOUD
extension Database {
    func stage(id: String, record: String) throws {
        try run("INSERT INTO staged (id, rec) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET rec = excluded.rec", [id, record])
    }
    func clearStaged() throws { try exec("DELETE FROM staged;") }

    /// A complete copy of the database in one file, made before two libraries are combined.
    func copy(to url: URL) throws {
        try? FileManager.default.removeItem(at: url)
        try run("VACUUM INTO ?", [url.path])
        try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
    }

    /// Replaces this library with the iCloud one plus the staged records, all in one transaction: it either happens
    /// completely or not at all. `unlock` is the new library's key sealed with the old one, so quitting before the
    /// device saves the new key can't lock anyone out (see devUnlock in app.js). `staged` is how many were staged.
    func combineCloud(ring: String, time: Int64, ids: [String], staged: Int, unlock: String,
                      read: (String) throws -> (record: String, time: Int64)?) throws {
        lock.lock(); defer { lock.unlock() }
        try exec("BEGIN IMMEDIATE")
        do {
            var ready = 0
            try run("SELECT COUNT(*) FROM staged", []) { ready = Int(sqlite3_column_int64($0, 0)) }
            guard ready == staged, !ids.isEmpty, try getMeta("keyring") != nil else {
                throw Failure(message: "Some notes weren't ready. Nothing was changed. Try again.")
            }
            try exec("DELETE FROM items; DELETE FROM tomb; DELETE FROM remote; DELETE FROM meta WHERE k = 'lazyIndex';")
            try setSyncedKeyring(ring, time: time)
            for id in ids {
                try autoreleasepool {
                    guard let row = try read(id) else { return }
                    try run("INSERT INTO items (id, rec, t) VALUES (?, ?, ?)", [id, row.record, String(row.time)])
                }
            }
            // A plain insert: an id in both libraries is an error here, never a silent overwrite.
            try run("INSERT INTO items (id, rec, t) SELECT id, rec, CAST(? AS INTEGER) FROM staged", [String(Database.now())])
            try run("INSERT INTO meta (k, v) VALUES ('combine.key', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", [unlock])
            try exec("DELETE FROM staged;")
            try exec("COMMIT")
        } catch {
            try? exec("ROLLBACK")
            throw error
        }
    }

    // Only called after native authentication and verification of every sealed item by the editor. `read` gives one
    // record at a time. Everything is added in one transaction, so a failure part way leaves the library empty.
    func restoreCloud(ring: String, time: Int64, ids: [String], read: (String) throws -> (record: String, time: Int64)?) throws {
        lock.lock(); defer { lock.unlock() }
        try exec("BEGIN IMMEDIATE")
        do {
            guard try getMeta("keyring") == nil, try count() == 0, !ids.isEmpty else {
                throw Failure(message: "Recovery requires an empty library.")
            }
            try setSyncedKeyring(ring, time: time)
            for id in ids {
                try autoreleasepool {
                    guard let row = try read(id) else { return }
                    try run("INSERT INTO items (id, rec, t) VALUES (?, ?, ?)", [id, row.record, String(row.time)])
                }
            }
            try exec("COMMIT")
        } catch {
            try? exec("ROLLBACK")
            throw error
        }
    }
}
#endif
