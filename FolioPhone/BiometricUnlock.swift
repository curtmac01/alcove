import CryptoKit
import Foundation
import LocalAuthentication
import Security

/// Unlock with Face ID (or Touch ID on an iPhone with a Home button).
///
/// When it's on, Alcove keeps a copy of its data key that the iPhone hands back to the page only
/// after Face ID. Your password still works, and still protects the database itself.
///
/// Two ways of keeping the key, picked automatically, the same as the Mac app:
///  - "protected": a Keychain item that iOS releases only after Face ID, and throws away if the
///    faces or fingerprints set up on the phone change.
///  - "enclave": if the Keychain refuses that kind of item, the key is sealed (ChaChaPoly) with a
///    key agreed with a Secure Enclave key, which never leaves the chip, works only after Face ID
///    and stops working if the enrolled faces or fingerprints change.
final class BiometricUnlock {
    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    private let service = "app.folionotes.Folio.biometric"
    private let account = "data-key"
    private let defaults = UserDefaults.standard
    private let enabledKey = "bioEnabled"
    private let modeKey = "bioMode"
    private let stateKey = "bioDomainState"
    private let enclaveKeyKey = "bioEnclaveKey"
    private let enclavePeerKey = "bioEnclavePeer"
    private let enclaveBoxKey = "bioEnclaveBox"
    private let label = Data("Folio Face ID".utf8)

    /// "Face ID", "Touch ID" or "Optic ID", for the page's wording.
    var displayName: String {
        let context = LAContext()
        var error: NSError?
        _ = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)
        switch context.biometryType {
        case .touchID: return "Touch ID"
        case .faceID: return "Face ID"
        default:
            if #available(iOS 17.0, *), context.biometryType == .opticID { return "Optic ID" }
            return "Face ID"
        }
    }

    var isAvailable: Bool {
        var error: NSError?
        return LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)
    }

    var isEnabled: Bool { defaults.bool(forKey: enabledKey) }

    func status() -> [String: Any] {
        let available = isAvailable
        return ["available": available, "enabled": available && isEnabled, "name": displayName]
    }

    /// Asks for Face ID, then keeps the key. Calls back with false if you cancel.
    func enable(key: Data, completion: @escaping (Result<Bool, Error>) -> Void) {
        let context = LAContext()
        context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: "Turn on \(displayName) for your notes") { ok, _ in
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

    /// Asks for Face ID and returns the key, or nil if you cancel or choose the password.
    func unlock(completion: @escaping (Result<Data?, Error>) -> Void) {
        guard isEnabled else {
            completion(.success(nil))
            return
        }
        let name = displayName
        let context = LAContext()
        context.localizedCancelTitle = "Use Password"
        context.localizedFallbackTitle = ""
        context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: "Unlock your notes") { ok, _ in
            DispatchQueue.main.async {
                guard ok else {
                    // Cancelled, or locked out after too many tries. The password still works.
                    completion(.success(nil))
                    return
                }
                if let saved = self.defaults.data(forKey: self.stateKey), let now = context.evaluatedPolicyDomainState, saved != now {
                    self.disable()
                    completion(.failure(Failure(message: "\(name) on this iPhone changed, so Alcove needs your password. You can turn \(name) back on in Settings.")))
                    return
                }
                completion(self.read(context: context))
            }
        }
    }

    func disable() {
        SecItemDelete(baseQuery() as CFDictionary)
        for key in [enabledKey, modeKey, stateKey, enclaveKeyKey, enclavePeerKey, enclaveBoxKey] {
            defaults.removeObject(forKey: key)
        }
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
        if let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, .biometryCurrentSet, nil) {
            var query = baseQuery()
            query[kSecAttrAccessControl as String] = access
            query[kSecValueData as String] = key
            if SecItemAdd(query as CFDictionary, nil) == errSecSuccess {
                remember(mode: "protected", context: context)
                return
            }
        }
        try sealInEnclave(key: key, context: context)
        remember(mode: "enclave", context: context)
    }

    // MARK: Secure Enclave

    private func wrappingKey(_ shared: SharedSecret, peer: Data) -> SymmetricKey {
        shared.hkdfDerivedSymmetricKey(using: SHA256.self, salt: peer, sharedInfo: label, outputByteCount: 32)
    }

    private func sealInEnclave(key: Data, context: LAContext) throws {
        guard SecureEnclave.isAvailable else {
            throw Failure(message: "\(displayName) couldn't be turned on: this iPhone has no Secure Enclave.")
        }
        var error: Unmanaged<CFError>?
        guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, [.privateKeyUsage, .biometryCurrentSet], &error) else {
            throw Failure(message: "\(displayName) couldn't be turned on: \((error?.takeRetainedValue() as Error?)?.localizedDescription ?? "access control failed").")
        }
        do {
            let enclaveKey = try SecureEnclave.P256.KeyAgreement.PrivateKey(accessControl: access, authenticationContext: context)
            let ephemeral = P256.KeyAgreement.PrivateKey()
            let peer = ephemeral.publicKey.x963Representation
            let shared = try ephemeral.sharedSecretFromKeyAgreement(with: enclaveKey.publicKey)
            let box = try ChaChaPoly.seal(key, using: wrappingKey(shared, peer: peer), authenticating: label)
            defaults.set(enclaveKey.dataRepresentation, forKey: enclaveKeyKey)
            defaults.set(peer, forKey: enclavePeerKey)
            defaults.set(box.combined, forKey: enclaveBoxKey)
        } catch {
            throw Failure(message: "\(displayName) couldn't be turned on: \(error.localizedDescription)")
        }
    }

    private func openFromEnclave(context: LAContext) -> Result<Data?, Error> {
        let name = displayName
        guard let blob = defaults.data(forKey: enclaveKeyKey),
              let peer = defaults.data(forKey: enclavePeerKey),
              let sealed = defaults.data(forKey: enclaveBoxKey) else {
            disable()
            return .failure(Failure(message: "Alcove's \(name) key is gone, so it needs your password. You can turn \(name) back on in Settings."))
        }
        do {
            let enclaveKey = try SecureEnclave.P256.KeyAgreement.PrivateKey(dataRepresentation: blob, authenticationContext: context)
            let shared = try enclaveKey.sharedSecretFromKeyAgreement(with: P256.KeyAgreement.PublicKey(x963Representation: peer))
            let key = try ChaChaPoly.open(ChaChaPoly.SealedBox(combined: sealed), using: wrappingKey(shared, peer: peer), authenticating: label)
            return .success(key)
        } catch {
            disable()
            return .failure(Failure(message: "Alcove couldn't use its \(name) key, so it needs your password. You can turn \(name) back on in Settings."))
        }
    }

    private func remember(mode: String, context: LAContext) {
        defaults.set(true, forKey: enabledKey)
        defaults.set(mode, forKey: modeKey)
        if let state = context.evaluatedPolicyDomainState {
            defaults.set(state, forKey: stateKey)
        }
    }

    private func read(context: LAContext) -> Result<Data?, Error> {
        if defaults.string(forKey: modeKey) == "enclave" { return openFromEnclave(context: context) }
        let name = displayName
        var query = baseQuery()
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        query[kSecUseAuthenticationContext as String] = context
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        switch status {
        case errSecSuccess:
            if let data = result as? Data { return .success(data) }
            return .failure(Failure(message: "Alcove's \(name) key couldn't be read."))
        case errSecUserCanceled, errSecAuthFailed:
            return .success(nil)
        case errSecItemNotFound:
            disable()
            return .failure(Failure(message: "Alcove's \(name) key is gone, so it needs your password. You can turn \(name) back on in Settings."))
        default:
            return .failure(Failure(message: "Alcove couldn't read its \(name) key: the Keychain said \(status)."))
        }
    }
}
