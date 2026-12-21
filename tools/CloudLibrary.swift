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

    // A single, add-only recovery item. Never replace another library on a delayed download.
    private func recoveryKey(enroll key: Data?) throws -> Data {
        var query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.curtmac.alcove.recovery.v1",
            kSecAttrAccount as String: "primary",
            kSecAttrSynchronizable as String: true,
            kSecUseDataProtectionKeychain as String: true
        ]
        if let key = key {
            var add = query
            add[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlocked
            add[kSecValueData as String] = key
            let status = SecItemAdd(add as CFDictionary, nil)
            guard status == errSecSuccess || status == errSecDuplicateItem else {
                throw cloudError("Could not save to Keychain (\(status)).")
            }
        }
        query[kSecReturnData as String] = true
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let value = item as? Data, value.count == 32 else {
            throw cloudError("Recovery key unavailable. Check iCloud Passwords & Keychain on both devices and try again.")
        }
        if let key = key, key != value {
            throw cloudError("Keychain contains another Alcove library. No libraries were merged.")
        }
        return value
    }

    func connectCloud(_ body: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        guard root == nil, !cloudBusy, !running else { reply(nil, "Sync is already active."); return }
        cloudBusy = true
        let restoring = body["op"] as? String == "cloudRestore"
        let resume = body["op"] as? String == "cloudResume"
        let supplied = (body["key"] as? String).flatMap { Data(base64Encoded: $0) }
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
                        guard local == nil, try self.db.allRecords().isEmpty, !DeviceKey().isStored else {
                            throw self.cloudError("Recovery requires an empty installation.")
                        }
                    } else {
                        guard local != nil, supplied?.count == 32 else { throw self.cloudError("Unlock your notes first.") }
                    }
                    let key = try self.recoveryKey(enroll: restoring || resume ? nil : supplied)
                    let id = self.libraryID(key)
                    if !restoring && (key != supplied || (resume && self.defaults.string(forKey: Self.libraryKey) != id)) {
                        throw self.cloudError("This device and iCloud have different keys. Sync paused.")
                    }
                    let url = base.appendingPathComponent("Documents/\(id)/Alcove", isDirectory: true)
                    let ringURL = url.appendingPathComponent("keyring.json")
                    try self.checkAccount(saved)
                    if restoring {
                        let remote = try self.readJSON(ringURL)
                        guard let ring = remote["v"] as? String else { throw self.cloudError("Waiting for iCloud Drive.") }
                        DispatchQueue.main.async {
                            finish(["key": key.base64EncodedString(), "ring": ring], nil)
                        }
                        return
                    }
                    if Self.exists(ringURL) {
                        let remote = try self.readJSON(ringURL)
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
                            if !resume { try self.db.forgetRemote() }
                            self.defaults.set(saved, forKey: Self.accountKey)
                            self.defaults.set(id, forKey: Self.libraryKey)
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

    private func snapshot(_ folder: URL) throws {
        let day = Int(Date().timeIntervalSince1970 / 86400)
        let dir = folder.appendingPathComponent("Snapshots", isDirectory: true)
        let fm = FileManager.default
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        let url = dir.appendingPathComponent("\(day).json")
        guard !Self.exists(url) else { return }
        let records = try db.allRecords()
        guard !records.isEmpty else { return }
        try writeJSON(["v": 1, "items": try records.map { try JSONSerialization.jsonObject(with: Data($0.utf8)) }], to: url)
        for old in Set(try snapshotDays(dir)).sorted(by: >).dropFirst(7) where old < day {
            try fm.removeItem(at: dir.appendingPathComponent("\(old).json"))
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
                    let snapshot = try self.readJSON(dir.appendingPathComponent("\(day).json"))
                    DispatchQueue.main.async { reply(snapshot, nil) }
                } else {
                    DispatchQueue.main.async { reply(days, nil) }
                }
            } catch { DispatchQueue.main.async { reply(nil, error.localizedDescription) } }
        }
    }
}
