// Compiled in the same file as SyncEngine by store-stage.py for both Apple targets.
import CryptoKit
import Security
import LocalAuthentication

extension SyncEngine {
    private static let containerID = "iCloud.com.curtmac.alcove.phone"
    private static let accountKey = "cloud.account.v1"
    private static let libraryKey = "cloud.library.v1"

    private func cloudError(_ message: String) -> Failure { Failure(message: message) }

    private func account() throws -> Data {
        guard let token = FileManager.default.ubiquityIdentityToken else {
            throw cloudError("iCloud Drive is unavailable. Your local notes are unchanged.")
        }
        return try NSKeyedArchiver.archivedData(withRootObject: token, requiringSecureCoding: false)
    }

    private func checkAccount(_ saved: Data) throws {
        guard let current = FileManager.default.ubiquityIdentityToken,
              let previous = try NSKeyedUnarchiver.unarchiveTopLevelObjectWithData(saved) as? NSObject,
              previous.isEqual(current) else {
            throw cloudError("Sync paused. Sign back into the original iCloud account.")
        }
    }

    private func libraryID(_ key: Data) -> String {
        SHA256.hash(data: key).map { String(format: "%02x", $0) }.joined()
    }

    // Discover both halves independently. A Drive placeholder without its Keychain
    // entry (or the reverse) is a library in transit, never permission to seed over it.
    private func visibleLibraries(_ base: URL) throws -> Set<String> {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.curtmac.alcove.recovery.v1",
            kSecAttrSynchronizable as String: true,
            kSecUseDataProtectionKeychain as String: true,
            kSecReturnAttributes as String: true,
            kSecMatchLimit as String: kSecMatchLimitAll
        ]
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        var ids = Set<String>()
        if status != errSecItemNotFound {
            guard status == errSecSuccess, let entries = result as? [[String: Any]] else {
                throw cloudError("Waiting for iCloud Keychain.")
            }
            for item in entries {
                guard let id = item[kSecAttrAccount as String] as? String else {
                    throw cloudError("Waiting for the library identifier.")
                }
                ids.insert(id)
            }
        }
        let documents = base.appendingPathComponent("Documents", isDirectory: true)
        do {
            for entry in try FileManager.default.contentsOfDirectory(atPath: documents.path) {
                let id = entry.hasPrefix(".") && entry.hasSuffix(".icloud") ? String(entry.dropFirst().dropLast(7)) : entry
                if id.count == 64 && id.allSatisfy({ $0.isHexDigit }) { ids.insert(id) }
            }
        } catch CocoaError.fileReadNoSuchFile {
            // iCloud creates Documents lazily for a new container.
        }
        return ids
    }

    // Discovery never sends a key or note to the UI before authentication.
    func probeCloud(reply: @escaping (Any?, String?) -> Void) {
        guard root == nil, !cloudBusy, !running, defaults.data(forKey: Self.bookmarkKey) == nil else {
            reply(nil, "Sync is already active."); return
        }
        let pending = defaults.bool(forKey: Self.restorePending) || defaults.string(forKey: Self.libraryKey) != nil
        queue.async {
            do {
                let saved = try self.account()
                if let prior = self.defaults.data(forKey: Self.accountKey) { try self.checkAccount(prior) }
                guard let base = FileManager.default.url(forUbiquityContainerIdentifier: Self.containerID) else {
                    throw self.cloudError("iCloud Drive is unavailable.")
                }
                let ids = try self.visibleLibraries(base)
                try self.checkAccount(saved)
                guard ids.count <= 1 else {
                    DispatchQueue.main.async { reply("conflict", nil) }; return
                }
                let state = pending || !ids.isEmpty ? "restore" : "empty"
                DispatchQueue.main.async {
                    // Bind this setup to the account that was inspected, even if the
                    // account changes while the device authentication prompt is open.
                    do {
                        try self.checkAccount(saved)
                        self.defaults.set(saved, forKey: Self.accountKey)
                        reply(state, nil)
                    } catch { reply(nil, error.localizedDescription) }
                }
            } catch {
                DispatchQueue.main.async { reply(pending ? "restore" : "unavailable", nil) }
            }
        }
    }

    // Separate account per library. Concurrent first launches must never overwrite each other's keys.
    private func recoveryKey(enroll key: Data?, expected: String? = nil) throws -> Data {
        var query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.curtmac.alcove.recovery.v1",
            kSecAttrSynchronizable as String: true,
            kSecUseDataProtectionKeychain as String: true
        ]
        let id = key.map { libraryID($0) } ?? expected
        func available() throws -> [Data] {
            var lookup = query
            lookup[kSecReturnData as String] = true
            lookup[kSecMatchLimit as String] = kSecMatchLimitAll
            var item: CFTypeRef?
            let status = SecItemCopyMatching(lookup as CFDictionary, &item)
            if status == errSecItemNotFound { return [] }
            guard status == errSecSuccess, let keys = item as? [Data], keys.allSatisfy({ $0.count == 32 }) else {
                throw cloudError("Keychain unavailable. Check Passwords & Keychain on both devices.")
            }
            return Array(Set(keys))
        }
        var keys = try available()
        if keys.isEmpty, let key = key {
            query[kSecAttrAccount as String] = libraryID(key)
            var add = query
            add[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlocked
            add[kSecValueData as String] = key
            let status = SecItemAdd(add as CFDictionary, nil)
            guard status == errSecSuccess || status == errSecDuplicateItem else {
                throw cloudError("Could not save to Keychain (\(status)).")
            }
            keys = try available()
        }
        if let id = id, let match = keys.first(where: { libraryID($0) == id }) { return match }
        guard !keys.isEmpty else { throw cloudError("Waiting for your iCloud Keychain recovery key.") }
        guard id == nil, keys.count == 1 else {
            throw cloudError("Different Alcove libraries detected. Keep the original devices and export separate backups.")
        }
        return keys[0]
    }

    func connectCloud(_ body: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        guard root == nil, !cloudBusy, !running else { reply(nil, "Sync is already active."); return }
        pendingBatch = nil
        cloudBusy = true
        let restoring = body["op"] as? String == "cloudRestore"
        let resume = body["op"] as? String == "cloudResume"
        let supplied = (body["key"] as? String).flatMap { Data(base64Encoded: $0) }
        let automatic = body["automatic"] as? Bool == true
        let finish: (Any?, String?) -> Void = { value, error in
            self.cloudBusy = false
            reply(value, error)
        }
        let work = {
            self.queue.async {
                do {
                    let saved = try self.account()
                    if let prior = self.defaults.data(forKey: Self.accountKey) { try self.checkAccount(prior) }
                    guard let base = FileManager.default.url(forUbiquityContainerIdentifier: Self.containerID) else {
                        throw self.cloudError("Check iCloud Drive and Alcove’s iCloud permissions.")
                    }
                    try self.checkAccount(saved)
                    let local = try self.db.getMeta("keyring")
                    if restoring {
                        guard local == nil, try self.db.count() == 0, !DeviceKey().isStored || self.defaults.bool(forKey: Self.restorePending) else {
                            throw self.cloudError("Recovery requires an empty installation.")
                        }
                    } else {
                        guard local != nil, supplied?.count == 32 else { throw self.cloudError("Unlock your notes first.") }
                    }
                    if !resume {
                        let visible = try self.visibleLibraries(base)
                        if restoring {
                            guard visible.count == 1 else { throw self.cloudError("Waiting for a single iCloud library.") }
                        } else if let supplied = supplied, !visible.isSubset(of: [self.libraryID(supplied)]) {
                            throw self.cloudError("Another iCloud library was found. Your local notes are separate. Export a backup before changing devices.")
                        }
                    }
                    if automatic {
                        guard try self.db.getMeta("cloud.pending") == "true",
                              self.defaults.data(forKey: Self.bookmarkKey) == nil else {
                            throw self.cloudError("Automatic setup was turned off.")
                        }
                    }
                    try self.checkAccount(saved)
                    let key = try self.recoveryKey(enroll: restoring || resume ? nil : supplied, expected: resume ? self.defaults.string(forKey: Self.libraryKey) : nil)
                    let id = self.libraryID(key)
                    if !restoring && (key != supplied || (resume && self.defaults.string(forKey: Self.libraryKey) != id)) {
                        throw self.cloudError("This device and iCloud have different keys. Sync paused.")
                    }
                    let url = base.appendingPathComponent("Documents/\(id)/Alcove", isDirectory: true)
                    let ringURL = url.appendingPathComponent("keyring.json")
                    let auth = CloudAuth(key)
                    try self.checkAccount(saved)
                    if restoring {
                        let batch = try self.recoveryBatch(url, auth: auth)
                        try self.checkAccount(saved)
                        DispatchQueue.main.async {
                            self.defaults.set(true, forKey: Self.restorePending)
                            self.pendingBatch = (batch, saved, id)
                            // Only ids here. The page asks for the sealed records a few megabytes at a time (cloudRecords).
                            finish(["key": key.base64EncodedString(), "ring": batch.ring,
                                    "token": batch.token, "ids": batch.ids], nil)
                        }
                        return
                    }
                    if !resume, !(try self.visibleLibraries(base)).isSubset(of: [id]) {
                        throw self.cloudError("Multiple iCloud libraries detected. Sync paused.")
                    }
                    if Self.exists(ringURL) {
                        let remote = try auth.open(self.readJSON(ringURL), scope: "keyring")
                        guard let ring = remote["v"] as? String, let local = local,
                              try self.matchesLibrary(local, ring) else { throw self.cloudError("Different library detected.") }
                    }
                    try self.checkAccount(saved)
                    DispatchQueue.main.async {
                        guard self.root == nil, (try? self.db.getMeta("keyring")) == local else {
                            finish(nil, "Library changed. Try again."); return
                        }
                        do {
                            try self.checkAccount(saved)
                            if automatic, try self.db.getMeta("cloud.pending") != "true" {
                                throw self.cloudError("Automatic setup was turned off.")
                            }
                            if !resume { try self.db.forgetRemote() }
                            self.defaults.set(saved, forKey: Self.accountKey)
                            self.defaults.set(id, forKey: Self.libraryKey)
                            if automatic { try self.db.setMeta("cloud.pending", "false") }
                            self.candidate = nil
                            self.cloudAccount = saved
                            self.root = url
                            self.startTimer()
                            self.syncNow { _ in finish(self.status(), nil) }
                        } catch { finish(nil, error.localizedDescription) }
                    }
                } catch { DispatchQueue.main.async { finish(nil, error.localizedDescription) } }
            }
        }
        if restoring {
            let context = LAContext()
            context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Recover your encrypted Alcove notes") { ok, _ in
                DispatchQueue.main.async {
                    if ok { work() } else { finish(nil, "Recovery cancelled.") }
                }
            }
        } else { work() }
    }

    private func matchesLibrary(_ a: String, _ b: String) throws -> Bool {
        let left = try JSONSerialization.jsonObject(with: Data(a.utf8)) as? NSDictionary
        let right = try JSONSerialization.jsonObject(with: Data(b.utf8)) as? NSDictionary
        guard let check = left?["check"] as? NSDictionary, let other = right?["check"] as? NSDictionary else { return false }
        return check.isEqual(other) && left?["suite"] as? String == right?["suite"] as? String
    }

    /// Records at least this long (attachments, mostly) are kept once in Snapshots/Files and shared by every day.
    private static let sharedSize = 256 * 1024

    private static func hex(_ data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    private func readData(_ url: URL) throws -> Data {
        var coordError: NSError?
        var result: Result<Data, Error> = .failure(cloudError("Couldn't read \(url.lastPathComponent)"))
        NSFileCoordinator(filePresenter: nil).coordinate(readingItemAt: url, options: [], error: &coordError) { u in
            result = Result { try Data(contentsOf: u) }
        }
        if let e = coordError { throw e }
        return try result.get()
    }

    private func writeData(_ data: Data, to url: URL) throws {
        var coordError: NSError?
        var failure: Error?
        NSFileCoordinator(filePresenter: nil).coordinate(writingItemAt: url, options: .forReplacing, error: &coordError) { u in
            do { try data.write(to: u, options: .atomic) } catch { failure = error }
        }
        if let e = coordError { throw e }
        if let f = failure { throw f }
    }

    /// One snapshot a day, seven kept. Notes go in the day's own file. A large sealed record is written once, named by
    /// the SHA-256 of its ciphertext, and each day only lists that name inside its authenticated file. An interrupted
    /// snapshot carries on where it stopped, because the day's file is written last.
    private func snapshot(_ folder: URL, auth: CloudAuth, identity: Data) throws {
        let day = Int(Date().timeIntervalSince1970 / 86400)
        let dir = folder.appendingPathComponent("Snapshots", isDirectory: true)
        let files = dir.appendingPathComponent("Files", isDirectory: true)
        let fm = FileManager.default
        try fm.createDirectory(at: files, withIntermediateDirectories: true)
        let url = dir.appendingPathComponent("\(day).json")
        guard !Self.exists(url) else { return }
        var items: [Any] = []
        var shared: [[String: String]] = []
        for id in try db.recordIDs() {
            try autoreleasepool {
                guard let record = try db.record(id: id)?.record else { return }
                let bytes = Data(record.utf8)
                if bytes.count < Self.sharedSize {
                    items.append(try JSONSerialization.jsonObject(with: bytes))
                    return
                }
                let name = Self.hex(bytes)
                let file = files.appendingPathComponent(name + ".rec")
                if !Self.exists(file) {
                    try checkAccount(identity)
                    try writeData(bytes, to: file)
                }
                shared.append(["id": id, "h": name])
            }
        }
        guard !items.isEmpty || !shared.isEmpty else { return }
        try checkAccount(identity)
        try writeJSON(auth.seal(["v": 2, "items": items, "shared": shared], scope: "snapshot/\(day)"), to: url)
        for old in Set(try snapshotDays(dir)).sorted(by: >).dropFirst(7) where old < day {
            try fm.removeItem(at: dir.appendingPathComponent("\(old).json"))
        }
        // Tidying never fails a sync: anything uncertain keeps every shared file until another day.
        try? pruneShared(dir, files: files, auth: auth)
    }

    /// Removes shared records that no kept snapshot lists. Every kept day must be readable first, and a new file is
    /// left for two days, in case another device wrote it for a snapshot that hasn't arrived here yet.
    private func pruneShared(_ dir: URL, files: URL, auth: CloudAuth) throws {
        let fm = FileManager.default
        var used = Set<String>()
        for day in Set(try snapshotDays(dir)) {
            try autoreleasepool {
                let url = dir.appendingPathComponent("\(day).json")
                let size = (try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
                guard size < 200 * 1024 * 1024 else { throw cloudError("A snapshot is too large to check.") }
                let snapshot = try auth.open(readJSON(url), scope: "snapshot/\(day)")
                for row in snapshot["shared"] as? [[String: String]] ?? [] { if let h = row["h"] { used.insert(h) } }
            }
        }
        for url in try fm.contentsOfDirectory(at: files, includingPropertiesForKeys: [.contentModificationDateKey], options: []) {
            var name = url.lastPathComponent
            if name.hasPrefix("."), name.hasSuffix(".icloud") { name = String(name.dropFirst().dropLast(7)) }
            guard name.hasSuffix(".rec"), !used.contains(String(name.dropLast(4))),
                  let changed = try url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate,
                  Date().timeIntervalSince(changed) > 2 * 86400 else { continue }
            try fm.removeItem(at: files.appendingPathComponent(name))
        }
    }
}

extension SyncEngine {
    private func snapshotDays(_ dir: URL) throws -> [Int] {
        try FileManager.default.contentsOfDirectory(atPath: dir.path).compactMap { name -> Int? in
            let clean = name.hasPrefix(".") && name.hasSuffix(".icloud") ? String(name.dropFirst().dropLast(7)) : name
            guard clean.hasSuffix(".json"), let day = Int(clean.dropLast(5)), clean == "\(day).json" else { return nil }
            return day
        }.sorted(by: >)
    }

    func cloudHistory(_ body: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        guard let url = root, let saved = cloudAccount else { reply(nil, "Connect iCloud first."); return }
        queue.async {
            do {
                try self.checkAccount(saved)
                let dir = url.appendingPathComponent("Snapshots", isDirectory: true)
                let days = try self.snapshotDays(dir)
                if let day = body["day"] as? Int, days.contains(day) {
                    let auth = try self.cloudAuth(url, saved)
                    if let name = body["file"] as? String {
                        // One shared record. Its name came from the authenticated snapshot, and must match its contents.
                        guard name.count == 64, name.allSatisfy({ $0.isHexDigit }) else { throw self.cloudError("Unknown snapshot file.") }
                        let bytes = try self.readData(dir.appendingPathComponent("Files/\(name).rec"))
                        guard Self.hex(bytes) == name, let record = String(data: bytes, encoding: .utf8) else {
                            throw self.cloudError("Unverified snapshot file.")
                        }
                        DispatchQueue.main.async { reply(record, nil) }
                        return
                    }
                    let snapshot = try auth.open(self.readJSON(dir.appendingPathComponent("\(day).json")), scope: "snapshot/\(day)")
                    DispatchQueue.main.async { reply(snapshot, nil) }
                } else {
                    DispatchQueue.main.async { reply(days, nil) }
                }
            } catch { DispatchQueue.main.async { reply(nil, error.localizedDescription) } }
        }
    }
}

// Authenticate the complete envelope, including timestamps and deletions, before SQLite sees it.
// The original encrypted record and its encryption key remain unchanged.
private struct CloudAuth {
    let key: SymmetricKey
    init(_ raw: Data) {
        key = HKDF<SHA256>.deriveKey(inputKeyMaterial: SymmetricKey(data: raw),
            salt: Data("Alcove.Cloud.v2".utf8), info: Data("file authentication".utf8), outputByteCount: 32)
    }
    func seal(_ object: [String: Any], scope: String) throws -> [String: Any] {
        let bytes = try JSONSerialization.data(withJSONObject: [scope, object], options: [.sortedKeys])
        return ["payload": bytes.base64EncodedString(),
                "mac": Data(HMAC<SHA256>.authenticationCode(for: bytes, using: key)).base64EncodedString()]
    }
    func open(_ envelope: [String: Any], scope: String) throws -> [String: Any] {
        guard let payload = envelope["payload"] as? String, let bytes = Data(base64Encoded: payload),
              let tag = envelope["mac"] as? String, let mac = Data(base64Encoded: tag),
              HMAC<SHA256>.isValidAuthenticationCode(mac, authenticating: bytes, using: key),
              let pair = try JSONSerialization.jsonObject(with: bytes) as? [Any], pair.count == 2,
              pair[0] as? String == scope, let object = pair[1] as? [String: Any] else {
            throw SyncEngine.Failure(message: "Unverified iCloud data. Sync paused. Keep your local copy.")
        }
        return object
    }
}

extension SyncEngine {
    static let restorePending = "cloud.restorePending.v2"
    /// A recovery in progress: what iCloud's inventory lists, and a fingerprint of each record the page has checked.
    /// `seen` is only used on the sync queue.
    final class RecoveryBatch {
        let token = UUID().uuidString
        let folder: URL
        let ring: String
        let time: Int64
        let expected: [String: Int64]
        var ids: [String] { expected.keys.sorted() }
        /// nil for a record that was deleted.
        var seen: [String: Data?] = [:]
        init(folder: URL, ring: String, time: Int64, expected: [String: Int64]) {
            self.folder = folder
            self.ring = ring
            self.time = time
            self.expected = expected
        }
    }
    private func cloudAuth(_ folder: URL, _ identity: Data) throws -> CloudAuth {
        try checkAccount(identity)
        let id = folder.deletingLastPathComponent().lastPathComponent
        let key = try recoveryKey(enroll: nil, expected: id)
        guard id == libraryID(key) else { throw cloudError("Library changed. Sync paused.") }
        // Two offline devices can each have seen an empty container. Pause both
        // once the other identifier arrives instead of silently diverging.
        let container = folder.deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        guard try visibleLibraries(container).isSubset(of: [id]) else {
            throw cloudError("Multiple iCloud libraries detected. Back up each device separately.")
        }
        return CloudAuth(key)
    }

    // The inventory is published last. A partial directory listing is never a recovery boundary.
    private func inventory(_ folder: URL, auth: CloudAuth) throws -> [String: Int64] {
        let obj = try auth.open(readJSON(folder.appendingPathComponent("inventory.json")), scope: "inventory")
        guard let times = obj["times"] as? [String: NSNumber], !times.isEmpty else {
            throw cloudError("Waiting for a complete iCloud inventory.")
        }
        return times.mapValues { $0.int64Value }
    }

    private func recoveryBatch(_ folder: URL, auth: CloudAuth) throws -> RecoveryBatch {
        let expected = try inventory(folder, auth: auth)
        let remote = try auth.open(readJSON(folder.appendingPathComponent("keyring.json")), scope: "keyring")
        guard let ring = remote["v"] as? String, let t = remote["t"] as? NSNumber else {
            throw cloudError("Waiting for the library keyring.")
        }
        return RecoveryBatch(folder: folder, ring: ring, time: t.int64Value, expected: expected)
    }

    /// One authenticated record at exactly the time the inventory lists, or nil if it was deleted.
    private func recoveryRecord(_ id: String, _ batch: RecoveryBatch, auth: CloudAuth) throws -> String? {
        let file = batch.folder.appendingPathComponent("records", isDirectory: true).appendingPathComponent(Self.fileName(for: id))
        let obj = try auth.open(readJSON(file), scope: "record/" + id)
        guard let time = batch.expected[id], obj["id"] as? String == id, (obj["t"] as? NSNumber)?.int64Value == time else {
            throw cloudError("iCloud is still updating. Retry recovery shortly.")
        }
        if let record = obj["rec"] as? String { return record }
        guard obj["del"] as? Bool == true else { throw cloudError("Incomplete iCloud record.") }
        return nil
    }

    /// The first of the asked-for records, up to about 8 MB, so the page can check a library of any size.
    func recoveryRecords(_ body: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        guard let (batch, saved, id) = pendingBatch, body["token"] as? String == batch.token,
              let ids = body["ids"] as? [String], root == nil else {
            reply(nil, "Recovery expired. Try again."); return
        }
        queue.async {
            do {
                try self.checkAccount(saved)
                let auth = CloudAuth(try self.recoveryKey(enroll: nil, expected: id))
                var out: [Any] = []
                var size = 0
                for id in ids where size < 8 * 1024 * 1024 {
                    try autoreleasepool {
                        let record = try self.recoveryRecord(id, batch, auth: auth)
                        batch.seen.updateValue(record.map { Data(SHA256.hash(data: Data($0.utf8))) }, forKey: id)
                        out.append(record.map { $0 as Any } ?? NSNull())
                        size += record?.utf8.count ?? 0
                    }
                }
                DispatchQueue.main.async { reply(out, nil) }
            } catch { DispatchQueue.main.async { reply(nil, error.localizedDescription) } }
        }
    }

    func commitRecovery(_ body: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        guard let (batch, saved, id) = pendingBatch, body["token"] as? String == batch.token,
              root == nil, !cloudBusy, !running, DeviceKey().isStored else {
            reply(nil, "Recovery expired. Try again."); return
        }
        pendingBatch = nil
        cloudBusy = true
        queue.async {
            let result = Result {
                try self.checkAccount(saved)
                let auth = CloudAuth(try self.recoveryKey(enroll: nil, expected: id))
                guard try self.inventory(batch.folder, auth: auth) == batch.expected else {
                    throw self.cloudError("Library is changing. Retry recovery later.")
                }
                guard batch.seen.count == batch.expected.count, batch.seen.values.contains(where: { $0 != nil }) else {
                    throw self.cloudError("Recovery was not fully checked. Try again.")
                }
                // Records are read again one at a time, and each must be exactly what the page checked.
                try self.db.restoreCloud(ring: batch.ring, time: batch.time, ids: batch.ids) { id in
                    let record = try self.recoveryRecord(id, batch, auth: auth)
                    guard let known = batch.seen[id], known == record.map({ Data(SHA256.hash(data: Data($0.utf8))) }) else {
                        throw self.cloudError("Library is changing. Retry recovery later.")
                    }
                    return record.map { (record: $0, time: batch.expected[id] ?? 0) }
                }
            }
            DispatchQueue.main.async {
                self.cloudBusy = false
                switch result {
                case .success:
                    self.defaults.set(saved, forKey: Self.accountKey)
                    self.defaults.set(id, forKey: Self.libraryKey)
                    self.defaults.removeObject(forKey: Self.restorePending)
                    reply(true, nil)
                case .failure(let error): reply(nil, error.localizedDescription)
                }
            }
        }
    }
}
