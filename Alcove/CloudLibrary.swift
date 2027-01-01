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

    // Keep a non-secret tombstone in the same Keychain slot. An offline device
    // must never be able to re-enroll a retired key when it comes back online.
    private static let retired = Data("retired-v1".utf8)

    func eraseLibrary(_ body: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        guard !cloudBusy, defaults.data(forKey: Self.bookmarkKey) == nil,
              let encoded = body["key"] as? String, let key = Data(base64Encoded: encoded), key.count == 32 else {
            reply(nil, "Wait for iCloud setup to finish."); return
        }
        let id = libraryID(key)
        let prior = defaults.data(forKey: Self.accountKey)
        let linked = defaults.string(forKey: Self.libraryKey)
        guard linked == nil || linked == id else { reply(nil, "Library changed. Reset stopped."); return }
        cloudBusy = true
        let finish: (String?) -> Void = { error in
            DispatchQueue.main.async {
                self.cloudBusy = false
                if error == nil { self.turnOff() }
                reply(error == nil, error)
            }
        }
        LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Permanently erase this Alcove library from iCloud and this device") { ok, _ in
            guard ok else { finish("Authentication cancelled. Nothing was erased."); return }
            self.queue.async {
                do {
                    let identity = try self.account()
                    if let prior = prior { try self.checkAccount(prior) }
                    let fm = FileManager.default
                    guard let base = fm.url(forUbiquityContainerIdentifier: Self.containerID) else {
                        throw self.cloudError("Check iCloud Drive and retry.")
                    }
                    let visible = try self.visibleLibraries(base)
                    if visible.isEmpty && linked == nil { finish(nil); return }
                    guard prior != nil, visible == [id], try self.recoveryKey(enroll: nil, expected: id) == key else {
                        throw self.cloudError("Could not verify this iCloud library. Local data was kept.")
                    }
                    let docs = base.appendingPathComponent("Documents")
                    let folder = docs.appendingPathComponent("Database").appendingPathComponent(id)
                    guard !Self.exists(docs.appendingPathComponent(id)) else {
                        throw self.cloudError("An older library folder is present. Connect iCloud before resetting.")
                    }
                    if Self.exists(folder) {
                        try self.checkAccount(identity)
                        let expected = base.resolvingSymlinksInPath().appendingPathComponent("Documents/Database/" + id)
                        guard folder.resolvingSymlinksInPath().path == expected.path else {
                            throw self.cloudError("Unexpected iCloud folder. Reset stopped.")
                        }
                        _ = try CloudAuth(key).open(self.readJSON(folder.appendingPathComponent("keyring.json")), scope: "keyring")
                        var problem: NSError?
                        var failure: Error?
                        NSFileCoordinator(filePresenter: nil).coordinate(writingItemAt: folder, options: .forDeleting, error: &problem) { target in
                            do {
                                try self.checkAccount(identity)
                                guard target.resolvingSymlinksInPath().path == expected.path else {
                                    throw self.cloudError("The library moved. Reset stopped.")
                                }
                                try fm.removeItem(at: target)
                            } catch { failure = error }
                        }
                        if let error = problem ?? failure { throw error }
                    }
                    try self.checkAccount(identity)
                    let query: [String: Any] = [
                        kSecClass as String: kSecClassGenericPassword,
                        kSecAttrService as String: "com.curtmac.alcove.recovery.v1",
                        kSecAttrAccount as String: id,
                        kSecAttrSynchronizable as String: true,
                        kSecUseDataProtectionKeychain as String: true
                    ]
                    guard SecItemUpdate(query as CFDictionary, [kSecValueData as String: Self.retired] as CFDictionary) == errSecSuccess else {
                        throw self.cloudError("Drive reset completed but Keychain did not update. Keep this device and retry.")
                    }
                    finish(nil)
                } catch { finish(error.localizedDescription) }
            }
        }
    }

    /// For a library whose files are gone from iCloud Drive (for example, someone deleted the Alcove folder) while its
    /// recovery key is still in iCloud Keychain. Recovery can never succeed then, so after device authentication this
    /// retires the key, the same way Erase Everything does. It refuses while any of the library's files are still there.
    func forgetMissingLibrary(reply: @escaping (Any?, String?) -> Void) {
        guard root == nil, !cloudBusy, !running, defaults.data(forKey: Self.bookmarkKey) == nil,
              (try? db.getMeta("keyring")) == nil else {
            reply(nil, "Close this device's notes first."); return
        }
        cloudBusy = true
        let finish: (String?) -> Void = { error in
            DispatchQueue.main.async {
                self.cloudBusy = false
                if error == nil { self.turnOff() }
                reply(error == nil, error)
            }
        }
        LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Forget the Alcove library that is missing from iCloud Drive") { ok, _ in
            guard ok else { finish("Cancelled. Nothing was changed."); return }
            self.queue.async {
                do {
                    let identity = try self.account()
                    guard let base = FileManager.default.url(forUbiquityContainerIdentifier: Self.containerID) else {
                        throw self.cloudError("Check iCloud Drive and retry.")
                    }
                    let ids = try self.visibleLibraries(base)
                    guard ids.count == 1, let id = ids.first else {
                        throw self.cloudError("Alcove found more than one iCloud library. Nothing was changed.")
                    }
                    let docs = base.appendingPathComponent("Documents")
                    let folder = docs.appendingPathComponent("Database").appendingPathComponent(id)
                    // An empty records folder can come back from an older device's sync pass. Any record, or the keyring or
                    // inventory, means the library is still (or again) in iCloud Drive.
                    let records = (try? FileManager.default.contentsOfDirectory(atPath: folder.appendingPathComponent("records").path)) ?? []
                    let present = !records.isEmpty || ["keyring.json", "inventory.json"].contains { Self.exists(folder.appendingPathComponent($0)) }
                    guard !present, !Self.exists(docs.appendingPathComponent(id)) else {
                        throw self.cloudError("Your iCloud library is still there. Choose Recover from iCloud instead.")
                    }
                    try self.checkAccount(identity)
                    let query: [String: Any] = [
                        kSecClass as String: kSecClassGenericPassword,
                        kSecAttrService as String: "com.curtmac.alcove.recovery.v1",
                        kSecAttrAccount as String: id,
                        kSecAttrSynchronizable as String: true,
                        kSecUseDataProtectionKeychain as String: true
                    ]
                    guard SecItemUpdate(query as CFDictionary, [kSecValueData as String: Self.retired] as CFDictionary) == errSecSuccess else {
                        throw self.cloudError("Keychain did not update. Nothing else was changed. Retry.")
                    }
                    finish(nil)
                } catch { finish(error.localizedDescription) }
            }
        }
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
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitAll
        ]
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        var ids = Set<String>(), retiredIDs = Set<String>()
        if status != errSecItemNotFound {
            guard status == errSecSuccess, let entries = result as? [[String: Any]] else {
                throw cloudError("Waiting for iCloud Keychain.")
            }
            for item in entries {
                guard let id = item[kSecAttrAccount as String] as? String else {
                    throw cloudError("Waiting for the library identifier.")
                }
                if item[kSecValueData as String] as? Data == Self.retired { retiredIDs.insert(id) }
                else { ids.insert(id) }
            }
        }
        // Libraries live in Database. Before build 9 they were directly in Documents.
        let documents = base.appendingPathComponent("Documents", isDirectory: true)
        for place in [documents, documents.appendingPathComponent("Database", isDirectory: true)] {
            do {
                for entry in try FileManager.default.contentsOfDirectory(atPath: place.path) {
                    let id = entry.hasPrefix(".") && entry.hasSuffix(".icloud") ? String(entry.dropFirst().dropLast(7)) : entry
                    if id.count == 64 && id.allSatisfy({ $0.isHexDigit }) { ids.insert(id) }
                }
            } catch CocoaError.fileReadNoSuchFile {
                // iCloud creates these lazily for a new container.
            }
        }
        return ids.subtracting(retiredIDs)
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
            guard status == errSecSuccess, let keys = item as? [Data], keys.allSatisfy({ $0.count == 32 || $0 == Self.retired }) else {
                throw cloudError("Keychain unavailable. Check Passwords & Keychain on both devices.")
            }
            return Array(Set(keys.filter { $0 != Self.retired }))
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
        if let id = id {
            // Another device erased this library. Say so, instead of waiting for a key that will never arrive.
            var slot = query
            slot[kSecAttrAccount as String] = id
            slot[kSecReturnData as String] = true
            var item: CFTypeRef?
            if SecItemCopyMatching(slot as CFDictionary, &item) == errSecSuccess, item as? Data == Self.retired {
                throw cloudError("This library was erased from iCloud on another device. Notes on this device are kept. Turn off iCloud sync in Settings → Data.")
            }
        }
        guard !keys.isEmpty else { throw cloudError("Waiting for your iCloud Keychain recovery key.") }
        guard id == nil, keys.count == 1 else {
            throw cloudError("Different Alcove libraries detected. Keep the original devices and export separate backups.")
        }
        return keys[0]
    }

    /// iCloud Drive shows Documents as a folder named Alcove:
    ///
    ///   Alcove/Database/<library>/   the encrypted database, one sealed file per record
    ///   Alcove/Backups/              one encrypted file per backup, with attachments shared between them
    ///
    /// Before build 9 a library was in <library>/Alcove. It's moved the first time a newer build connects.
    private func libraryFolder(_ base: URL, _ id: String) throws -> URL {
        let documents = base.appendingPathComponent("Documents", isDirectory: true)
        let folder = documents.appendingPathComponent("Database/\(id)", isDirectory: true)
        let old = documents.appendingPathComponent("\(id)/Alcove", isDirectory: true)
        let fm = FileManager.default
        if !fm.fileExists(atPath: folder.path), Self.exists(old.appendingPathComponent("keyring.json")) {
            try fm.createDirectory(at: folder.deletingLastPathComponent(), withIntermediateDirectories: true)
            var problem: NSError?
            var failure: Error?
            NSFileCoordinator(filePresenter: nil).coordinate(writingItemAt: old, options: .forMoving, writingItemAt: folder, options: .forReplacing, error: &problem) { from, to in
                do { try fm.moveItem(at: from, to: to) } catch { failure = error }
            }
            if let e = problem ?? failure { throw e }
            // Only an empty folder is removed.
            let parent = old.deletingLastPathComponent()
            if (try? fm.contentsOfDirectory(atPath: parent.path))?.isEmpty == true { try? fm.removeItem(at: parent) }
        }
        return folder
    }

    private func backupsFolder(_ library: URL) -> URL {
        library.deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("Backups", isDirectory: true)
    }

    /// The copy made before combining, kept for 30 days next to the database.
    private var beforeCombining: URL { db.url.deletingLastPathComponent().appendingPathComponent("before-combining.sqlite") }

    func connectCloud(_ body: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        guard root == nil, !cloudBusy, !running else { reply(nil, "Sync is already active."); return }
        pendingBatch = nil
        cloudBusy = true
        let restoring = body["op"] as? String == "cloudRestore"
        let resume = body["op"] as? String == "cloudResume"
        let joining = body["op"] as? String == "cloudJoin" // open the iCloud library so this device's notes can be added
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
                        if restoring || joining {
                            guard visible.count == 1 else { throw self.cloudError("Waiting for a single iCloud library.") }
                        } else if let supplied = supplied, !visible.isSubset(of: [self.libraryID(supplied)]) {
                            if visible.count == 1, !automatic {
                                DispatchQueue.main.async { finish(["other": true], nil) } // the page offers to combine them
                                return
                            }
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
                    let key = try self.recoveryKey(enroll: restoring || resume || joining ? nil : supplied, expected: resume ? self.defaults.string(forKey: Self.libraryKey) : nil)
                    let id = self.libraryID(key)
                    if joining && key == supplied { throw self.cloudError("These notes already belong to this iCloud library. Choose Connect again.") }
                    if !restoring && !joining && (key != supplied || (resume && self.defaults.string(forKey: Self.libraryKey) != id)) {
                        throw self.cloudError("This device and iCloud have different keys. Sync paused.")
                    }
                    let url = try self.libraryFolder(base, id)
                    let ringURL = url.appendingPathComponent("keyring.json")
                    let auth = CloudAuth(key)
                    try self.checkAccount(saved)
                    if restoring || joining {
                        let batch = try self.recoveryBatch(url, auth: auth)
                        try self.checkAccount(saved)
                        DispatchQueue.main.async {
                            if restoring { self.defaults.set(true, forKey: Self.restorePending) }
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
        if let made = (try? FileManager.default.attributesOfItem(atPath: beforeCombining.path))?[.creationDate] as? Date, Date().timeIntervalSince(made) > 30 * 86400 {
            try? FileManager.default.removeItem(at: beforeCombining)
        }
        if restoring || joining {
            let context = LAContext()
            context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: restoring ? "Recover your encrypted Alcove notes" : "Combine your Alcove notes") { ok, _ in
                DispatchQueue.main.async {
                    if ok { work() } else { finish(nil, restoring ? "Recovery cancelled." : "Cancelled. Nothing was changed.") }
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

    private static func backupName(_ date: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd HH.mm.ss"
        return "Alcove " + f.string(from: date)
    }

    /// Writes one backup. Notes go in the backup's own file. A large sealed record is written once, named by the
    /// SHA-256 of its ciphertext, and each backup only lists that name inside its authenticated file. The backup's
    /// file is written last, so an interrupted one never looks complete. Alcove never removes a backup itself.
    private func backup(to dir: URL, auth: CloudAuth, identity: Data, date: Date = Date()) throws -> String {
        let files = dir.appendingPathComponent("Attachments", isDirectory: true)
        try FileManager.default.createDirectory(at: files, withIntermediateDirectories: true)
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
        guard !items.isEmpty || !shared.isEmpty else { throw cloudError("There are no notes to back up.") }
        try checkAccount(identity)
        let name = Self.backupName(date)
        let time = Int64(date.timeIntervalSince1970 * 1000)
        try writeJSON(auth.seal(["v": 2, "time": time, "items": items, "shared": shared], scope: "backup"), to: dir.appendingPathComponent(name + ".alcove"))
        // Tidying never fails a backup: anything uncertain keeps every shared file until another time.
        try? pruneShared(dir, files: files, auth: auth)
        return name
    }

    /// Removes attachments that no remaining backup lists, for when someone deletes a backup. Every backup must be
    /// readable first, and a new file is left for two days, in case another device wrote it for a backup that hasn't
    /// arrived here yet.
    private func pruneShared(_ dir: URL, files: URL, auth: CloudAuth) throws {
        let fm = FileManager.default
        var used = Set<String>()
        for name in try names(dir, ".alcove") {
            try autoreleasepool {
                let url = dir.appendingPathComponent(name + ".alcove")
                let size = (try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
                guard size < 200 * 1024 * 1024 else { throw cloudError("A backup is too large to check.") }
                let backup = try auth.open(readJSON(url), scope: "backup")
                for row in backup["shared"] as? [[String: String]] ?? [] { if let h = row["h"] { used.insert(h) } }
            }
        }
        for name in try names(files, ".rec") where !used.contains(name) {
            let url = files.appendingPathComponent(name + ".rec")
            guard let changed = try url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate,
                  Date().timeIntervalSince(changed) > 2 * 86400 else { continue }
            try fm.removeItem(at: url)
        }
    }

    /// Names in a folder without their ending, including files iCloud hasn't downloaded yet.
    private func names(_ dir: URL, _ ending: String) throws -> [String] {
        guard FileManager.default.fileExists(atPath: dir.path) else { return [] }
        return try FileManager.default.contentsOfDirectory(atPath: dir.path).compactMap { entry -> String? in
            let clean = entry.hasPrefix(".") && entry.hasSuffix(".icloud") ? String(entry.dropFirst().dropLast(7)) : entry
            return clean.hasSuffix(ending) && !clean.hasPrefix(".") ? String(clean.dropLast(ending.count)) : nil
        }.sorted(by: >)
    }

    func cloudBackup(reply: @escaping (Any?, String?) -> Void) {
        guard let url = root, let saved = cloudAccount else { reply(nil, "Connect iCloud first."); return }
        queue.async {
            let result = Result { try self.backup(to: self.backupsFolder(url), auth: self.cloudAuth(url, saved), identity: saved) }
            DispatchQueue.main.async {
                switch result {
                case .success(let name): reply(name, nil)
                case .failure(let error): reply(nil, error.localizedDescription)
                }
            }
        }
    }

    /// Lists backups, opens one, or reads one of its attachments. Daily snapshots made by older builds are still
    /// listed, as "daily/<day>", until someone deletes them.
    func cloudHistory(_ body: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        guard let url = root, let saved = cloudAccount else { reply(nil, "Connect iCloud first."); return }
        queue.async {
            do {
                try self.checkAccount(saved)
                let backups = self.backupsFolder(url)
                let daily = url.appendingPathComponent("Snapshots", isDirectory: true)
                let list = try self.names(backups, ".alcove") + self.names(daily, ".json").filter { Int($0) != nil }.map { "daily/" + $0 }
                guard let name = body["name"] as? String else {
                    DispatchQueue.main.async { reply(list, nil) }
                    return
                }
                guard list.contains(name) else { throw self.cloudError("That backup is no longer in iCloud Drive.") }
                let auth = try self.cloudAuth(url, saved)
                let day = name.hasPrefix("daily/") ? String(name.dropFirst(6)) : nil
                if let file = body["file"] as? String {
                    // One shared record. Its name came from the authenticated backup, and must match its contents.
                    guard file.count == 64, file.allSatisfy({ $0.isHexDigit }) else { throw self.cloudError("Unknown backup file.") }
                    let bytes = try self.readData((day == nil ? backups.appendingPathComponent("Attachments") : daily.appendingPathComponent("Files")).appendingPathComponent(file + ".rec"))
                    guard Self.hex(bytes) == file, let record = String(data: bytes, encoding: .utf8) else {
                        throw self.cloudError("Unverified backup file.")
                    }
                    DispatchQueue.main.async { reply(record, nil) }
                    return
                }
                let backup = try day.map { try auth.open(self.readJSON(daily.appendingPathComponent($0 + ".json")), scope: "snapshot/" + $0) }
                    ?? auth.open(self.readJSON(backups.appendingPathComponent(name + ".alcove")), scope: "backup")
                DispatchQueue.main.async { reply(backup, nil) }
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
        let id = folder.lastPathComponent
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
        let batch = RecoveryBatch(folder: folder, ring: ring, time: t.int64Value, expected: expected)
        // Ask iCloud for every record now, so they download together. Reading alone fetches one small file at a time.
        let records = folder.appendingPathComponent("records", isDirectory: true), ids = batch.ids
        DispatchQueue.global(qos: .userInitiated).async {
            for id in ids { try? FileManager.default.startDownloadingUbiquitousItem(at: records.appendingPathComponent(Self.fileName(for: id))) }
        }
        return batch
    }

    /// An iPhone that turns its screen off pauses Alcove, and the download with it. Called on the main queue for each
    /// step, and the screen goes back to normal a few minutes after the last one.
    private func keepScreenOn(_ on: Bool = true) {
        #if os(iOS)
        screenHold += 1
        let hold = screenHold
        UIApplication.shared.isIdleTimerDisabled = on
        if on { DispatchQueue.main.asyncAfter(deadline: .now() + 300) { [weak self] in if self?.screenHold == hold { self?.keepScreenOn(false) } } }
        #endif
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
        keepScreenOn()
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
            } catch { DispatchQueue.main.async { self.keepScreenOn(false); reply(nil, error.localizedDescription) } }
        }
    }

    /// iCloud says when a file from another device arrives, so its changes show in moments instead of at the next
    /// 30-second check. The check stays, in case iCloud says nothing. Main thread.
    func watchArrivals() {
        guard arrivals == nil else { return }
        let query = NSMetadataQuery()
        query.searchScopes = [NSMetadataQueryUbiquitousDocumentsScope]
        query.predicate = NSPredicate(format: "%K LIKE '*.json'", NSMetadataItemFSNameKey)
        query.notificationBatchingInterval = 0.5
        arrivalObservers = [NSNotification.Name.NSMetadataQueryDidFinishGathering, .NSMetadataQueryDidUpdate].map { name in
            NotificationCenter.default.addObserver(forName: name, object: query, queue: .main) { [weak self] note in
                self?.arrived((note.userInfo?[NSMetadataQueryUpdateAddedItemsKey] as? [NSMetadataItem] ?? [])
                    + (note.userInfo?[NSMetadataQueryUpdateChangedItemsKey] as? [NSMetadataItem] ?? []))
            }
        }
        arrivals = query
        query.start()
    }

    func stopArrivals() {
        arrivals?.stop()
        arrivals = nil
        arrivalObservers.forEach { NotificationCenter.default.removeObserver($0) }
        arrivalObservers = []
    }

    private func arrived(_ items: [NSMetadataItem]) {
        // This device's own files are reported too while they upload. Those need nothing.
        let theirs = items.filter { $0.value(forAttribute: NSMetadataUbiquitousItemIsUploadingKey) as? Bool != true
            && $0.value(forAttribute: NSMetadataUbiquitousItemIsUploadedKey) as? Bool != false }
        guard !theirs.isEmpty else { return }
        for item in theirs where item.value(forAttribute: NSMetadataUbiquitousItemDownloadingStatusKey) as? String != NSMetadataUbiquitousItemDownloadingStatusCurrent {
            if let url = item.value(forAttribute: NSMetadataItemURLKey) as? URL { try? FileManager.default.startDownloadingUbiquitousItem(at: url) }
        }
        // Reports come in bursts: one pass for each, without putting it off again and again.
        guard !arrivalPending else { return }
        arrivalPending = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in
            self?.arrivalPending = false
            self?.syncNow(nil)
        }
    }

    func commitRecovery(_ body: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        guard let (batch, saved, id) = pendingBatch, body["token"] as? String == batch.token,
              root == nil, !cloudBusy, !running, DeviceKey().isStored else { // the page saves a key first, for either kind
            reply(nil, "Recovery expired. Try again."); return
        }
        pendingBatch = nil
        cloudBusy = true
        let unlock = body["unlock"] as? String, staged = body["staged"] as? Int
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
                let read = { (id: String) throws -> (record: String, time: Int64)? in
                    let record = try self.recoveryRecord(id, batch, auth: auth)
                    guard let known = batch.seen[id], known == record.map({ Data(SHA256.hash(data: Data($0.utf8))) }) else {
                        throw self.cloudError("Library is changing. Retry recovery later.")
                    }
                    return record.map { (record: $0, time: batch.expected[id] ?? 0) }
                }
                if let unlock = unlock, let staged = staged {
                    let size = (try? FileManager.default.attributesOfItem(atPath: self.db.url.path))?[.size] as? Int64 ?? 0
                    let room = try self.db.url.deletingLastPathComponent().resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey]).volumeAvailableCapacityForImportantUsage ?? .max
                    guard room > size * 2 + 200_000_000 else {
                        throw self.cloudError("There isn't enough free storage to combine safely. Nothing was changed. Free up some space and try again.")
                    }
                    try self.db.copy(to: self.beforeCombining)
                    try self.db.combineCloud(ring: batch.ring, time: batch.time, ids: batch.ids, staged: staged, unlock: unlock, read: read)
                } else {
                    try self.db.restoreCloud(ring: batch.ring, time: batch.time, ids: batch.ids, read: read)
                }
            }
            DispatchQueue.main.async {
                self.cloudBusy = false
                self.keepScreenOn(false)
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
