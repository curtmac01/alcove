import Foundation
import SQLite3

/// Folio's database: one SQLite file in the app's own Application Support folder.
///
/// Every note, notebook, tag and setting arrives here already sealed with
/// XChaCha20-Poly1305 by the page (see crypto.js), so this file only ever holds
/// ciphertext plus each record's id. The password never reaches Swift.
///
/// Tables:
///   meta(k, v)     the wrapped keyring and other small JSON values
///   items(id, rec) one sealed record per row, as JSON {id, n, c}
final class Database {
    private var db: OpaquePointer?
    let url: URL

    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    /// ~/Library/Containers/<bundle id>/Data/Library/Application Support/Folio/folio.sqlite
    static func openDefault() throws -> Database {
        let fm = FileManager.default
        let support = try fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        let folder = support.appendingPathComponent("Folio", isDirectory: true)
        try fm.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        return try Database(url: folder.appendingPathComponent("folio.sqlite"))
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
        try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
    }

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
        try run("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", [key, value])
    }

    func allRecords() throws -> [String] {
        var records: [String] = []
        try run("SELECT rec FROM items", []) { records.append(Database.text($0, 0)) }
        return records
    }

    func put(id: String, record: String) throws {
        try run("INSERT INTO items (id, rec) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET rec = excluded.rec", [id, record])
    }

    func delete(id: String) throws {
        try run("DELETE FROM items WHERE id = ?", [id])
    }

    func wipe() throws {
        try exec("DELETE FROM items; DELETE FROM meta;")
        try exec("VACUUM;")
    }

    // MARK: SQLite helpers

    private static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

    private func exec(_ sql: String) throws {
        var error: UnsafeMutablePointer<CChar>?
        if sqlite3_exec(db, sql, nil, nil, &error) != SQLITE_OK {
            let message = error.map { String(cString: $0) } ?? "unknown error"
            sqlite3_free(error)
            throw Failure(message: message)
        }
    }

    private func run(_ sql: String, _ values: [String], row: ((OpaquePointer) -> Void)? = nil) throws {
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
