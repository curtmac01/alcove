// Compiled in the same file as SyncEngine by store-stage.py for both Apple targets.
import CryptoKit
import Security
import LocalAuthentication

// The container's Documents directory is presented by Apple as iCloud Drive / Alcove.
// Keep separate identifiers for offline creations, even inside the friendly folders.
struct DriveLayout {
    let documents: URL
    let id: String
    let legacy: Bool

    var library: URL {
        documents.appendingPathComponent(legacy ? "\(id)/Alcove" : "Library/\(id)", isDirectory: true)
    }
    var backups: URL {
        legacy ? library.appendingPathComponent("Snapshots", isDirectory: true)
               : documents.appendingPathComponent("Backups/\(id)", isDirectory: true)
    }
    var exports: URL { documents.appendingPathComponent("Exports", isDirectory: true) }

    private static let dateFormat: DateFormatter = {
        let fmt = DateFormatter()
        fmt.locale = Locale(identifier: "en_US_POSIX")
        fmt.timeZone = TimeZone(secondsFromGMT: 0)
        fmt.dateFormat = "yyyy-MM-dd"
        return fmt
    }()

    func snapshotURL(_ day: Int) -> URL {
        let name = legacy ? String(day) : Self.dateFormat.string(from: Date(timeIntervalSince1970: Double(day) * 86400))
        return backups.appendingPathComponent(name + ".json")
    }

    func snapshotDays() throws -> [Int] {
        let entries = try FileManager.default.contentsOfDirectory(atPath: backups.path)
        let days = entries.compactMap { name -> Int? in
            let clean = name.hasPrefix(".") && name.hasSuffix(".icloud") ? String(name.dropFirst().dropLast(7)) : name
            guard clean.hasSuffix(".json") else { return nil }
            let stem = String(clean.dropLast(5))
            let value = legacy ? Int(stem) : Self.dateFormat.date(from: stem).map { Int($0.timeIntervalSince1970 / 86400) }
            guard let day = value, snapshotURL(day).lastPathComponent == clean else { return nil }
            return day
        }
        return Set(days).sorted(by: >)
    }

    init(library url: URL) {
        legacy = url.lastPathComponent == "Alcove"
        let parent = url.deletingLastPathComponent()
        documents = parent.deletingLastPathComponent()
        id = legacy ? parent.lastPathComponent : url.lastPathComponent
    }

    static func identifiers(in directory: URL) throws -> Set<String> {
        do {
            let entries = try FileManager.default.contentsOfDirectory(atPath: directory.path)
            return Set(entries.compactMap { entry -> String? in
                let name = entry.hasPrefix(".") && entry.hasSuffix(".icloud") ? String(entry.dropFirst().dropLast(7)) : entry
                return name.count == 64 && name.allSatisfy({ $0.isHexDigit }) ? name : nil
            })
        } catch CocoaError.fileReadNoSuchFile { return [] }
    }

    init(documents: URL, id: String, pinnedLegacy: Bool?) throws {
        self.documents = documents
        self.id = id
        let old = try Self.identifiers(in: documents).contains(id)
        let current = try Self.identifiers(in: documents.appendingPathComponent("Library")).contains(id)
        guard !(old && current), !(old && pinnedLegacy == false), !(current && pinnedLegacy == true) else {
            throw NSError(domain: "Alcove", code: 1, userInfo: [NSLocalizedDescriptionKey: "Conflicting iCloud folders. Sync paused to protect both copies."])
        }
        legacy = pinnedLegacy ?? old
    }
}

extension SyncEngine {
    private static let layoutKey = "cloud.organizedLayout"
    var driveDocuments: URL? {
        guard cloudAccount != nil, let root = root else { return nil }
        return DriveLayout(library: root).documents
    }
    var exportDirectory: URL? { driveDocuments?.appendingPathComponent("Exports", isDirectory: true) }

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
        ids.formUnion(try DriveLayout.identifiers(in: documents))
        ids.formUnion(try DriveLayout.identifiers(in: documents.appendingPathComponent("Library")))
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
                        guard local == nil, try self.db.allRecords().isEmpty, !DeviceKey().isStored || self.defaults.bool(forKey: Self.restorePending) else {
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
                    let layout = try DriveLayout(documents: base.appendingPathComponent("Documents", isDirectory: true),
                                                 id: id, pinnedLegacy: resume ? !self.defaults.bool(forKey: Self.layoutKey) : nil)
                    let url = layout.library
                    let ringURL = url.appendingPathComponent("keyring.json")
                    let auth = CloudAuth(key)
                    try self.checkAccount(saved)
                    if restoring {
                        let batch = try self.recoveryBatch(url, auth: auth)
                        try self.checkAccount(saved)
                        DispatchQueue.main.async {
                            self.defaults.set(true, forKey: Self.restorePending)
                            self.pendingBatch = (batch, saved, id, layout.legacy)
                            finish(["key": key.base64EncodedString(), "ring": batch.ring,
                                    "token": batch.token, "count": batch.records.count,
                                    "records": batch.records.map { ["id": $0.id, "record": $0.record] }], nil)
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
                            self.defaults.set(!layout.legacy, forKey: Self.layoutKey)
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

    private func snapshot(_ folder: URL, auth: CloudAuth) throws {
        let day = Int(Date().timeIntervalSince1970 / 86400)
        let layout = DriveLayout(library: folder)
        let dir = layout.backups
        try FileManager.default.createDirectory(at: layout.exports, withIntermediateDirectories: true)
        let fm = FileManager.default
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        let url = layout.snapshotURL(day)
        guard !Self.exists(url) else { return }
        let records = try db.allRecords()
        guard !records.isEmpty else { return }
        let payload: [String: Any] = ["v": 1, "items": try records.map { try JSONSerialization.jsonObject(with: Data($0.utf8)) }]
        try writeJSON(auth.seal(payload, scope: "snapshot/\(day)"), to: url)
        for old in try layout.snapshotDays().dropFirst(7) where old < day {
            try fm.removeItem(at: layout.snapshotURL(old))
        }
    }
}

extension SyncEngine {
    func cloudHistory(_ body: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        guard let url = root, let saved = cloudAccount else { reply(nil, "Connect iCloud first."); return }
        queue.async {
            do {
                try self.checkAccount(saved)
                let layout = DriveLayout(library: url)
                let days = try layout.snapshotDays()
                if let day = body["day"] as? Int, days.contains(day) {
                    let auth = try self.cloudAuth(url, saved)
                    let snapshot = try auth.open(self.readJSON(layout.snapshotURL(day)), scope: "snapshot/\(day)")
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
    struct RecoveryBatch {
        let token = UUID().uuidString
        let ring: String
        let time: Int64
        var records: [(id: String, record: String, time: Int64)] = []
    }
    private func cloudAuth(_ folder: URL, _ identity: Data) throws -> CloudAuth {
        try checkAccount(identity)
        let layout = DriveLayout(library: folder)
        let id = layout.id
        _ = try DriveLayout(documents: layout.documents, id: id, pinnedLegacy: layout.legacy)
        let key = try recoveryKey(enroll: nil, expected: id)
        guard id == libraryID(key) else { throw cloudError("Library changed. Sync paused.") }
        // Two offline devices can each have seen an empty container. Pause both
        // once the other identifier arrives instead of silently diverging.
        let container = layout.documents.deletingLastPathComponent()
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
        var batch = RecoveryBatch(ring: ring, time: t.int64Value)
        let dir = folder.appendingPathComponent("records", isDirectory: true)
        for (id, time) in expected {
            let file = dir.appendingPathComponent(Self.fileName(for: id))
            let obj = try auth.open(readJSON(file), scope: "record/" + id)
            guard obj["id"] as? String == id, (obj["t"] as? NSNumber)?.int64Value == time else {
                throw cloudError("iCloud is still updating. Retry recovery shortly.")
            }
            if let record = obj["rec"] as? String {
                batch.records.append((id, record, time))
            } else if obj["del"] as? Bool != true { throw cloudError("Incomplete iCloud record.") }
        }
        guard !batch.records.isEmpty, try inventory(folder, auth: auth) == expected else {
            throw cloudError("Library is empty or changing. Retry recovery later.")
        }
        return batch
    }

    func commitRecovery(_ body: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        guard let (batch, saved, id, legacy) = pendingBatch, body["token"] as? String == batch.token,
              root == nil, !cloudBusy, !running, DeviceKey().isStored else {
            reply(nil, "Recovery expired. Try again."); return
        }
        pendingBatch = nil
        do {
            try checkAccount(saved)
            _ = try recoveryKey(enroll: nil, expected: id)
            try db.restoreCloud(batch)
            defaults.set(saved, forKey: Self.accountKey)
            defaults.set(!legacy, forKey: Self.layoutKey)
            defaults.set(id, forKey: Self.libraryKey)
            defaults.removeObject(forKey: Self.restorePending)
            reply(true, nil)
        } catch { reply(nil, error.localizedDescription) }
    }
}
