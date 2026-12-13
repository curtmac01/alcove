import Foundation
import LocalAuthentication
import Security

/// Unlock with Touch ID.
///
/// When you turn it on, Folio keeps a copy of its data key in the Mac's Keychain and
/// hands it back to the page only after a fingerprint. Your password still works, and
/// still protects the notes file itself.
///
/// Two ways of keeping the key, picked automatically:
///  - "protected": a Keychain item macOS itself releases only after a fingerprint, and
///    throws away if the fingerprints on the Mac change. This needs the app to be signed
///    with an Apple developer team.
///  - "login": for a "Sign to Run Locally" build, which can't use that kind of item. The key
///    sits in your login keychain, and Folio reads it only after Touch ID says yes. If the
///    fingerprints on the Mac change, Folio turns Touch ID off and asks for the password.
final class TouchIDUnlock {
    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    private let service = "app.folionotes.Folio.touchid"
    private let account = "data-key"
    private let defaults = UserDefaults.standard
    private let enabledKey = "touchIDEnabled"
    private let modeKey = "touchIDMode"
    private let stateKey = "touchIDDomainState"

    var isAvailable: Bool {
        var error: NSError?
        return LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)
    }

    var isEnabled: Bool { defaults.bool(forKey: enabledKey) }

    func status() -> [String: Any] {
        let available = isAvailable
        return ["available": available, "enabled": available && isEnabled]
    }

    /// Asks for a fingerprint, then keeps the key. Calls back with false if you cancel.
    func enable(key: Data, completion: @escaping (Result<Bool, Error>) -> Void) {
        let context = LAContext()
        context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: "turn on Touch ID for your notes") { ok, _ in
            DispatchQueue.main.async {
                guard ok else {
                    completion(.success(false))
                    return
                }
                do {
                    try self.store(key: key, context: context)
                    completion(.success(true))
                } catch {
                    completion(.failure(error))
                }
            }
        }
    }

    /// Asks for a fingerprint and returns the key, or nil if you cancel or choose the password.
    func unlock(completion: @escaping (Result<Data?, Error>) -> Void) {
        guard isEnabled else {
            completion(.success(nil))
            return
        }
        let context = LAContext()
        context.localizedCancelTitle = "Use Password"
        context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: "unlock your notes") { ok, _ in
            DispatchQueue.main.async {
                guard ok else {
                    // Cancelled, or Touch ID is locked out after too many tries. The password still works.
                    completion(.success(nil))
                    return
                }
                if let saved = self.defaults.data(forKey: self.stateKey), let now = context.evaluatedPolicyDomainState, saved != now {
                    self.disable()
                    completion(.failure(Failure(message: "The fingerprints on this Mac changed, so Folio needs your password. You can turn Touch ID back on in Settings.")))
                    return
                }
                completion(self.read(context: context))
            }
        }
    }

    func disable() {
        for protected in [true, false] {
            var query = baseQuery()
            if protected { query[kSecUseDataProtectionKeychain as String] = true }
            SecItemDelete(query as CFDictionary)
        }
        defaults.removeObject(forKey: enabledKey)
        defaults.removeObject(forKey: modeKey)
        defaults.removeObject(forKey: stateKey)
    }

    // MARK: Keychain

    private func baseQuery() -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
    }

    private func store(key: Data, context: LAContext) throws {
        disable()
        if let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, .biometryCurrentSet, nil) {
            var query = baseQuery()
            query[kSecUseDataProtectionKeychain as String] = true
            query[kSecAttrAccessControl as String] = access
            query[kSecValueData as String] = key
            let status = SecItemAdd(query as CFDictionary, nil)
            if status == errSecSuccess {
                remember(mode: "protected", context: context)
                return
            }
            if status != errSecMissingEntitlement {
                throw Failure(message: "Touch ID couldn't be turned on: the Keychain said \(status).")
            }
        }
        var query = baseQuery()
        query[kSecAttrLabel as String] = "Folio Touch ID key"
        query[kSecValueData as String] = key
        let status = SecItemAdd(query as CFDictionary, nil)
        guard status == errSecSuccess else {
            throw Failure(message: "Touch ID couldn't be turned on: the Keychain said \(status).")
        }
        remember(mode: "login", context: context)
    }

    private func remember(mode: String, context: LAContext) {
        defaults.set(true, forKey: enabledKey)
        defaults.set(mode, forKey: modeKey)
        if let state = context.evaluatedPolicyDomainState {
            defaults.set(state, forKey: stateKey)
        }
    }

    private func read(context: LAContext) -> Result<Data?, Error> {
        var query = baseQuery()
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        if defaults.string(forKey: modeKey) == "protected" {
            query[kSecUseDataProtectionKeychain as String] = true
            query[kSecUseAuthenticationContext as String] = context
        }
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        switch status {
        case errSecSuccess:
            if let data = result as? Data { return .success(data) }
            return .failure(Failure(message: "Folio's Touch ID key couldn't be read."))
        case errSecUserCanceled, errSecAuthFailed:
            return .success(nil)
        case errSecItemNotFound:
            disable()
            return .failure(Failure(message: "Folio's Touch ID key is gone, so it needs your password. You can turn Touch ID back on in Settings."))
        default:
            return .failure(Failure(message: "Folio couldn't read its Touch ID key: the Keychain said \(status)."))
        }
    }
}
