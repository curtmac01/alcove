import AppKit

/// iCloud Drive sync. Alcove keeps a copy of every sealed record as its own small file in a folder
/// the person picks (usually in iCloud Drive), and takes in the files that other devices write there.
///
/// The files hold the same ciphertext as the database, so iCloud only ever sees sealed records.
/// Inside the picked folder, everything lives in a folder named "Alcove":
///
///   alcove-sync.json          marks the folder as Alcove's: {"app": "Alcove", "format": 1}
///   keyring.json             {"t": ms, "v": "<wrapped keyring JSON>"}
///   records/<hex id>.json    {"id": "...", "t": ms, "rec": "<sealed record JSON>"}
///                            or {"id": "...", "t": ms, "del": true} for a deleted record
///
/// One file per record means two devices editing different notes never write the same file, and a
/// note changed on both keeps the newer copy (by change time, "t"). File names are the record id in
/// hex, because iCloud Drive folders don't tell upper and lower case apart. An iPhone app can read
/// and write the same files later.
///
/// No iCloud entitlement or paid developer membership is needed: the person picks the folder in an
/// Open panel, and a security-scoped bookmark lets Alcove use it again after a restart.
final class SyncEngine {
    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    static let format = 1
    private static let bookmarkKey = "syncBookmark"

    private let db: Database
    private let queue = DispatchQueue(label: "com.curtmac.alcove.sync", qos: .utility)
    private let defaults = UserDefaults.standard
    /// The folder the person picked. Alcove's own folder is inside it (see syncFolder).
    private var root: URL?
    private var cloudAccount: Data?
    #if ALCOVE_CLOUD
    private var cloudBusy = false
    private var pendingBatch: (RecoveryBatch, Data, String)?
    private var arrivals: NSMetadataQuery?
    private var arrivalObservers: [NSObjectProtocol] = []
    private var arrivalPending = false
    #endif
    /// A folder picked in the Open panel that sync hasn't started with yet.
    private var candidate: URL?
    private var timer: Timer?
    private var soon: DispatchWorkItem?
    private var running = false
    private var again = false
    private var waiters: [(Bool) -> Void] = []
    private var activeObserver: NSObjectProtocol?
    private(set) var lastSync: Date?
    private(set) var lastError: String?
    /// Record files in the folder that couldn't be read on the last pass. Their notes don't sync until that's fixed.
    private(set) var skipped = 0

    /// Called on the main thread with the ids of records that changed from the folder, and whether the keyring changed.
    /// The third list holds the other version of each record that both devices changed: [["id": ..., "rec": ...]].
    var onStatusChange: (() -> Void)?
    var onRemoteChange: (([String], Bool, [[String: String]]) -> Void)?

    init(database: Database) {
        db = database
        if let data = defaults.data(forKey: SyncEngine.bookmarkKey) {
            var stale = false
            if let url = try? URL(resolvingBookmarkData: data, options: [.withSecurityScope], relativeTo: nil, bookmarkDataIsStale: &stale) {
                root = url
                if stale {
                    let scoped = url.startAccessingSecurityScopedResource()
                    if let fresh = try? SyncEngine.bookmark(url) { defaults.set(fresh, forKey: SyncEngine.bookmarkKey) }
                    if scoped { url.stopAccessingSecurityScopedResource() }
                }
            } else {
                lastError = "Alcove lost access to the sync folder. Turn sync off and on again to pick it."
            }
        }
        db.onLocalChange = { [weak self] in
            DispatchQueue.main.async { self?.syncSoon() }
        }
        activeObserver = NotificationCenter.default.addObserver(forName: NSApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            self?.syncSoon(after: 0.5)
        }
        if root != nil {
            startTimer()
            syncSoon(after: 1)
        }
    }

    deinit {
        if let o = activeObserver { NotificationCenter.default.removeObserver(o) }
    }

    var isOn: Bool { root != nil }

    func status() -> [String: Any] {
        var out: [String: Any] = ["on": root != nil, "busy": running, "queued": soon != nil]
        #if ALCOVE_CLOUD
        out["cloudAvailable"] = defaults.data(forKey: Self.bookmarkKey) == nil
        out["cloudEnabled"] = defaults.string(forKey: Self.libraryKey) != nil
        out["cloudSetup"] = true
        out["cloudPending"] = (try? db.getMeta("cloud.pending")) == "true"
        if cloudAccount != nil { out["folder"] = "iCloud Drive/Alcove" }
        #endif
        if let root = root, out["folder"] == nil { out["folder"] = SyncEngine.displayPath(SyncEngine.syncFolder(in: root)) }
        if let d = lastSync { out["last"] = Int64(d.timeIntervalSince1970 * 1000) }
        if let e = lastError { out["error"] = e }
        if root != nil, let n = try? db.waiting() { out["waiting"] = n }
        if skipped > 0 { out["skipped"] = skipped }
        return out
    }

    // MARK: Choosing, starting and stopping

    /// Shows an Open panel for picking the sync folder and says what is already in it.
    /// Returns nil when the panel is cancelled.
    func choose(window: NSWindow?, done: @escaping (Result<[String: Any]?, Error>) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.canCreateDirectories = true
        panel.allowsMultipleSelection = false
        panel.prompt = "Use This Folder"
        panel.message = "Click Use This Folder to keep your notes in iCloud Drive, in a folder named Alcove. Use the same place on every device."
        // Open at iCloud Drive's Alcove folder when another device already made it, so one click joins it.
        // Otherwise open at iCloud Drive itself, and Alcove makes the Alcove folder there. A sandboxed app
        // can't make the folder before the person picks, so the panel can't start inside a new one.
        let iCloud = URL(fileURLWithPath: SyncEngine.realHome()).appendingPathComponent("Library/Mobile Documents/com~apple~CloudDocs", isDirectory: true)
        let alcove = iCloud.appendingPathComponent("Alcove", isDirectory: true)
        var isDir: ObjCBool = false
        if FileManager.default.fileExists(atPath: alcove.path, isDirectory: &isDir), isDir.boolValue {
            panel.directoryURL = alcove
            panel.message = "Click Use This Folder to sync with the Alcove folder in iCloud Drive. Use the same place on every device."
        } else if FileManager.default.fileExists(atPath: iCloud.path) {
            panel.directoryURL = iCloud
        }
        let finish: (NSApplication.ModalResponse) -> Void = { [weak self] response in
            guard let self = self, response == .OK, let url = panel.url else { done(.success(nil)); return }
            self.candidate = url
            self.queue.async {
                let result = Result { try self.inspect(url) }
                DispatchQueue.main.async { done(result.map { Optional($0) }) }
            }
        }
        if let window = window { panel.beginSheetModal(for: window, completionHandler: finish) } else { finish(panel.runModal()) }
    }

    /// What a picked folder holds: nothing of Alcove's yet, or notes from another device.
    private func inspect(_ picked: URL) throws -> [String: Any] {
        let scoped = picked.startAccessingSecurityScopedResource()
        defer { if scoped { picked.stopAccessingSecurityScopedResource() } }
        let folder = SyncEngine.syncFolder(in: picked)
        let marker = folder.appendingPathComponent("alcove-sync.json")
        guard SyncEngine.exists(marker) else {
            return ["state": "empty", "folder": SyncEngine.displayPath(folder)]
        }
        if let info = try? readJSON(marker), let f = (info["format"] as? NSNumber)?.intValue, f > SyncEngine.format {
            throw Failure(message: "That folder was made by a newer version of Alcove. Update Alcove on this Mac first.")
        }
        var out: [String: Any] = ["state": "existing", "folder": SyncEngine.displayPath(folder)]
        let keyURL = folder.appendingPathComponent("keyring.json")
        if SyncEngine.exists(keyURL) {
            let key = try readJSON(keyURL)
            if let v = key["v"] as? String { out["keyring"] = v }
        }
        let records = folder.appendingPathComponent("records", isDirectory: true)
        out["count"] = ((try? FileManager.default.contentsOfDirectory(atPath: records.path)) ?? []).filter { $0.hasSuffix(".json") || $0.hasSuffix(".icloud") }.count
        return out
    }

    /// Every record in the picked folder, as sealed JSON, so the page can combine them with this Mac's notes.
    func peek(done: @escaping (Result<[String], Error>) -> Void) {
        guard let picked = candidate ?? root else { done(.failure(Failure(message: "Choose a folder first."))); return }
        queue.async {
            let result = Result { () -> [String] in
                let scoped = picked.startAccessingSecurityScopedResource()
                defer { if scoped { picked.stopAccessingSecurityScopedResource() } }
                let records = SyncEngine.syncFolder(in: picked).appendingPathComponent("records", isDirectory: true)
                var out: [String] = []
                for url in try self.recordFiles(records) {
                    if let obj = try? self.readJSON(url), let rec = obj["rec"] as? String { out.append(rec) }
                }
                return out
            }
            DispatchQueue.main.async { done(result) }
        }
    }

    /// Starts syncing with the picked folder (or the current one) and reports after the first pass.
    func start(done: @escaping (Bool, String?) -> Void) {
        guard let url = candidate ?? root else { done(false, "Choose a folder first."); return }
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        do {
            let mark = try SyncEngine.bookmark(url)
            #if ALCOVE_CLOUD
            guard cloudAccount == nil, !cloudBusy, defaults.string(forKey: Self.libraryKey) == nil else {
                throw Failure(message: "Turn off automatic sync before choosing a folder.")
            }
            #endif
            if root != url { try db.forgetRemote() }
            defaults.set(mark, forKey: SyncEngine.bookmarkKey)
            root = url
            candidate = nil
            lastError = nil
            startTimer()
            // Sync is on from here; a first pass that fails shows its error in the status and tries again later.
            syncNow { _ in done(true, nil) }
        } catch {
            done(false, error.localizedDescription)
        }
    }

    /// Stops syncing. Notes stay on this Mac and in the folder.
    func turnOff() {
        #if ALCOVE_CLOUD
        pendingBatch = nil
        defaults.removeObject(forKey: Self.restorePending)
        defaults.removeObject(forKey: Self.libraryKey)
        try? db.setMeta("cloud.pending", "false")
        cloudAccount = nil
        stopArrivals()
        #endif
        timer?.invalidate()
        timer = nil
        soon?.cancel()
        soon = nil
        root = nil
        onStatusChange?()
        candidate = nil
        lastError = nil
        lastSync = nil
        defaults.removeObject(forKey: SyncEngine.bookmarkKey)
        try? db.forgetRemote()
    }

    /// Runs on the main thread once any sync pass that is under way has finished, for example before erasing
    /// the database, so a pass can't write into it afterwards.
    func whenIdle(_ work: @escaping () -> Void) {
        queue.async { DispatchQueue.main.async(execute: work) }
    }

    func reveal() {
        guard let root = root else { return }
        let scoped = root.startAccessingSecurityScopedResource()
        NSWorkspace.shared.activateFileViewerSelecting([SyncEngine.syncFolder(in: root)])
        if scoped { root.stopAccessingSecurityScopedResource() }
    }

    // MARK: Running a pass

    private func startTimer() {
        #if ALCOVE_CLOUD
        if cloudAccount != nil { watchArrivals() }
        #endif
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in self?.syncNow(nil) }
    }

    /// Syncs a moment after a change, so a burst of edits goes out together.
    func syncSoon(after delay: Double = 2) {
        guard root != nil else { return }
        soon?.cancel()
        let work = DispatchWorkItem { [weak self] in
            self?.soon = nil
            self?.syncNow(nil)
        }
        soon = work
        onStatusChange?()
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    /// Runs one pass now. Call on the main thread; done runs on the main thread.
    func syncNow(_ done: ((Bool) -> Void)?) {
        guard let picked = root else { done?(false); return }
        if running {
            // A pass is already going: run another right after it, for changes made since it began.
            again = true
            if let done = done { waiters.append(done) }
            return
        }
        running = true
        onStatusChange?()
        let identity = cloudAccount
        queue.async { [weak self] in
            guard let self = self else { return }
            var changed: [String] = []
            var keyringChanged = false
            var conflicts: [[String: String]] = []
            var failure: String?
            var unreadable = 0
            do {
                // What a pass took in before a failure still reaches the interface, so no other version is dropped.
                #if ALCOVE_CLOUD
                if let identity = identity { try self.checkAccount(identity) }
                #endif
                try self.pass(picked, identity: identity, changed: &changed, keyringChanged: &keyringChanged, conflicts: &conflicts, unreadableCount: &unreadable)
                #if ALCOVE_CLOUD
                if let identity = identity, unreadable == 0 {
                    try self.checkAccount(identity)
                    let auth = try self.cloudAuth(picked, identity)
                    let times = try self.db.remoteStamps().mapValues { $0.t }
                    let index = picked.appendingPathComponent("inventory.json")
                    if !times.isEmpty {
                        let prior: [String: Int64] = Self.exists(index) ? try self.inventory(picked, auth: auth) : [:]
                        guard prior.allSatisfy({ (times[$0.key] ?? -1) >= $0.value }) else {
                            throw self.cloudError("Waiting for remaining iCloud records.")
                        }
                        if prior != times {
                            try self.writeJSON(auth.seal(["times": times], scope: "inventory"), to: index)
                        }
                    }
                }
                #endif
            } catch {
                failure = error.localizedDescription
            }
            DispatchQueue.main.async {
                defer { self.onStatusChange?() }
                self.running = false
                self.lastError = failure
                self.skipped = unreadable
                if failure == nil { self.lastSync = Date() }
                if !changed.isEmpty || keyringChanged || !conflicts.isEmpty { self.onRemoteChange?(changed, keyringChanged, conflicts) }
                done?(failure == nil)
                if self.again {
                    self.again = false
                    let next = self.waiters
                    self.waiters = []
                    self.syncNow { ok in next.forEach { $0(ok) } }
                }
            }
        }
    }

    /// One sync pass: the keyring, then records from the folder, then this Mac's changes to the folder.
    private func pass(_ picked: URL, identity: Data?, changed: inout [String], keyringChanged: inout Bool, conflicts: inout [[String: String]], unreadableCount: inout Int) throws {
        let scoped = picked.startAccessingSecurityScopedResource()
        defer { if scoped { picked.stopAccessingSecurityScopedResource() } }
        let fm = FileManager.default
        let folder = identity == nil ? SyncEngine.syncFolder(in: picked) : picked
        let records = folder.appendingPathComponent("records", isDirectory: true)
        try fm.createDirectory(at: records, withIntermediateDirectories: true)
        let marker = folder.appendingPathComponent("alcove-sync.json")
        if !SyncEngine.exists(marker) {
            try writeJSON(["app": "Alcove", "format": identity == nil ? SyncEngine.format : 2], to: marker)
        } else if identity == nil, let version = try readJSON(marker)["format"] as? NSNumber, version.intValue > Self.format {
            throw Failure(message: "Use automatic recovery for this iCloud library.")
        }

        // 1. The keyring: the newer copy wins. It changes only when the password changes, and the data key inside stays the same.
        let keyURL = folder.appendingPathComponent("keyring.json")
        #if ALCOVE_CLOUD
        let auth = try identity.map { try cloudAuth(folder, $0) }
        var expected: [String: Int64] = [:]
        if let auth = auth, Self.exists(folder.appendingPathComponent("inventory.json")) {
            expected = try inventory(folder, auth: auth)
        }
        #endif
        func checkedRead(_ url: URL, _ scope: String) throws -> [String: Any] {
            let obj = try readJSON(url)
            #if ALCOVE_CLOUD
            if let auth = auth { return try auth.open(obj, scope: scope) }
            #endif
            return obj
        }
        func checkedWrite(_ value: [String: Any], _ url: URL, _ scope: String) throws {
            #if ALCOVE_CLOUD
            if let auth = auth, let identity = identity {
                try checkAccount(identity)
                try writeJSON(auth.seal(value, scope: scope), to: url)
                return
            }
            #endif
            try writeJSON(value, to: url)
        }
        let localKey = try db.getMeta("keyring")
        #if ALCOVE_CLOUD
        if auth != nil && !expected.isEmpty && !Self.exists(keyURL) {
            throw cloudError("Waiting for the iCloud keyring.")
        }
        #endif
        let localT = Int64(try db.getMeta("sync.keyring.t") ?? "0") ?? 0
        if SyncEngine.exists(keyURL) {
            let remote = try checkedRead(keyURL, "keyring")
            if let v = remote["v"] as? String, let t = (remote["t"] as? NSNumber)?.int64Value {
                #if ALCOVE_CLOUD
                if identity != nil, let local = localKey,
                   try !matchesLibrary(local, v) { throw cloudError("Cloud key mismatch. Sync paused.") }
                #endif
                if localKey == nil || t > localT {
                    if localKey != v { keyringChanged = true }
                    try db.setSyncedKeyring(v, time: t)
                } else if t < localT, let k = localKey {
                    try checkedWrite(["t": localT, "v": k], keyURL, "keyring")
                }
            }
        } else if let k = localKey {
            try checkedWrite(["t": max(localT, 1), "v": k], keyURL, "keyring")
        }

        // 2. Records from the folder that changed since the last pass.
        let known = try db.remoteStamps()
        var seen = Set<String>()
        var unreadable = Set<String>()
        // Each file gets its own pool, so a large attachment is let go before the next one is read.
        for url in try recordFiles(records) {
            try autoreleasepool {
                guard let id = SyncEngine.id(fromFileName: url.lastPathComponent) else { return }
                seen.insert(id)
                let stamp = SyncEngine.stamp(url)
                if let k = known[id], k.stamp == stamp {
                    #if ALCOVE_CLOUD
                    if identity == nil || k.t >= (expected[id] ?? 0) { return }
                    #else
                    return
                    #endif
                }
                guard let obj = try? checkedRead(url, "record/" + id), (obj["id"] as? String) == id, let t = (obj["t"] as? NSNumber)?.int64Value else {
                    unreadable.insert(id)
                    return
                }
                #if ALCOVE_CLOUD
                if let identity = identity {
                    try checkAccount(identity)
                    guard t >= max(known[id]?.t ?? 0, expected[id] ?? 0) else {
                        throw cloudError("Older cloud record detected. Sync paused.")
                    }
                }
                #endif
                let rec = obj["rec"] as? String
                if rec == nil && (obj["del"] as? Bool) != true { unreadable.insert(id); return }
                let result = try db.applyRemote(id: id, record: rec, time: t, lastSeen: known[id]?.t)
                if result.changed { changed.append(id) }
                if let other = result.other { conflicts.append(["id": id, "rec": other]) }
                try db.setRemote(id: id, time: t, stamp: SyncEngine.stamp(url))
            }
        }
        // A record file that disappeared from the folder is sent again from this Mac, if it still has the record.
        #if ALCOVE_CLOUD
        if identity != nil {
            guard unreadable.isEmpty, Set(expected.keys).isSubset(of: seen), Set(known.keys).isSubset(of: seen) else {
                throw cloudError("Waiting for complete, verified iCloud files. Uploads paused.")
            }
        } else {
            for id in known.keys where !seen.contains(id) { try db.forgetRemote(id: id) }
        }
        #else
        for id in known.keys where !seen.contains(id) { try db.forgetRemote(id: id) }
        #endif
        unreadableCount = unreadable.count

        // 3. This Mac's changes. A file that couldn't be read is left alone, so a newer copy there is never overwritten.
        for up in try db.pendingUploads() where !unreadable.contains(up.id) {
            try autoreleasepool {
                #if ALCOVE_CLOUD
                if let identity = identity { try checkAccount(identity) }
                #endif
                let url = records.appendingPathComponent(SyncEngine.fileName(for: up.id))
                var obj: [String: Any] = ["id": up.id]
                var time = up.t
                if up.deleted {
                    // Saved again since the list was made: the next pass sends the record.
                    guard try db.localTime(id: up.id)?.deleted == true else { return }
                    obj["del"] = true
                } else {
                    // Deleted since the list was made: the next pass sends the deletion.
                    guard let now = try db.record(id: up.id) else { return }
                    obj["rec"] = now.record
                    time = now.t
                }
                obj["t"] = time
                try checkedWrite(obj, url, "record/" + up.id)
                try db.setRemote(id: up.id, time: time, stamp: SyncEngine.stamp(url))
            }
        }
    }

    /// The record files in the folder, using real names. Files iCloud hasn't downloaded yet are
    /// asked for; reading them through a file coordinator waits for the download.
    private func recordFiles(_ records: URL) throws -> [URL] {
        let fm = FileManager.default
        guard fm.fileExists(atPath: records.path) else { return [] }
        var out: [URL] = []
        for url in try fm.contentsOfDirectory(at: records, includingPropertiesForKeys: [.contentModificationDateKey, .fileSizeKey], options: []) {
            let name = url.lastPathComponent
            if name.hasPrefix("."), name.hasSuffix(".icloud") {
                // Older versions of macOS show a placeholder named .<name>.icloud for a file that isn't downloaded.
                let real = records.appendingPathComponent(String(name.dropFirst().dropLast(7)))
                try? fm.startDownloadingUbiquitousItem(at: real)
                out.append(real)
            } else if name.hasSuffix(".json") {
                out.append(url)
            }
        }
        return out
    }

    // MARK: Files

    private func readJSON(_ url: URL) throws -> [String: Any] {
        var coordError: NSError?
        var result: Result<Data, Error> = .failure(Failure(message: "Couldn't read \(url.lastPathComponent)"))
        NSFileCoordinator(filePresenter: nil).coordinate(readingItemAt: url, options: [], error: &coordError) { u in
            result = Result { try Data(contentsOf: u) }
        }
        if let e = coordError { throw e }
        guard let obj = try JSONSerialization.jsonObject(with: try result.get()) as? [String: Any] else {
            throw Failure(message: "\(url.lastPathComponent) isn't an Alcove sync file.")
        }
        return obj
    }

    private func writeJSON(_ obj: [String: Any], to url: URL) throws {
        let data = try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
        var coordError: NSError?
        var failure: Error?
        NSFileCoordinator(filePresenter: nil).coordinate(writingItemAt: url, options: .forReplacing, error: &coordError) { u in
            do { try data.write(to: u, options: .atomic) } catch { failure = error }
        }
        if let e = coordError { throw e }
        if let f = failure { throw f }
    }

    // MARK: Helpers

    static func bookmark(_ url: URL) throws -> Data {
        try url.bookmarkData(options: [.withSecurityScope], includingResourceValuesForKeys: nil, relativeTo: nil)
    }

    /// Alcove's folder inside the picked one, unless the picked folder already is Alcove's.
    /// Picking iCloud Drive uses the Alcove folder inside it. Picking that Alcove folder itself, or any
    /// folder named Alcove, uses it as is, unless an older setup already keeps its notes one level down.
    static func syncFolder(in picked: URL) -> URL {
        if exists(picked.appendingPathComponent("alcove-sync.json")) { return picked }
        let inside = picked.appendingPathComponent("Alcove", isDirectory: true)
        if exists(inside.appendingPathComponent("alcove-sync.json")) { return inside }
        if picked.lastPathComponent.caseInsensitiveCompare("Alcove") == .orderedSame { return picked }
        return inside
    }

    /// True for a file that is here, or in iCloud and not downloaded yet.
    static func exists(_ url: URL) -> Bool {
        let fm = FileManager.default
        if fm.fileExists(atPath: url.path) { return true }
        let placeholder = url.deletingLastPathComponent().appendingPathComponent("." + url.lastPathComponent + ".icloud")
        return fm.fileExists(atPath: placeholder.path)
    }

    /// A short name for a folder: "iCloud Drive/Notes/Alcove" for one in iCloud Drive.
    static func displayPath(_ url: URL) -> String {
        let path = url.path
        if let r = path.range(of: "/Library/Mobile Documents/com~apple~CloudDocs") {
            return "iCloud Drive" + path[r.upperBound...]
        }
        let parent = url.deletingLastPathComponent().lastPathComponent
        return parent.isEmpty ? url.lastPathComponent : parent + "/" + url.lastPathComponent
    }

    /// The person's home folder, not the app's sandbox container.
    static func realHome() -> String {
        if let pw = getpwuid(getuid()), let dir = pw.pointee.pw_dir { return String(cString: dir) }
        return NSHomeDirectory()
    }

    static func fileName(for id: String) -> String {
        id.utf8.map { String(format: "%02x", $0) }.joined() + ".json"
    }

    static func id(fromFileName name: String) -> String? {
        guard name.hasSuffix(".json") else { return nil }
        let hex = Array(name.dropLast(5).utf8)
        guard !hex.isEmpty, hex.count % 2 == 0, hex.count <= 256 else { return nil }
        var bytes: [UInt8] = []
        var i = 0
        while i < hex.count {
            guard let pair = String(bytes: hex[i..<(i + 2)], encoding: .ascii), let b = UInt8(pair, radix: 16) else { return nil }
            bytes.append(b)
            i += 2
        }
        return String(bytes: bytes, encoding: .utf8)
    }

    /// When a file last changed and its size: a cheap way to tell whether it needs reading again.
    static func stamp(_ url: URL) -> String {
        let v = try? url.resourceValues(forKeys: [.contentModificationDateKey, .fileSizeKey])
        return "\(v?.contentModificationDate?.timeIntervalSince1970 ?? 0)|\(v?.fileSize ?? -1)"
    }
}
