import CryptoKit
import Foundation
import LocalAuthentication
import Security

/// Unlock with Touch ID.
///
/// When you turn it on, Alcove keeps a copy of its data key in the Mac's Keychain and
/// hands it back to the page only after a fingerprint. Your password still works, and
/// still protects the notes file itself.
///
/// Two ways of keeping the key, picked automatically:
///  - "protected": a Keychain item macOS itself releases only after a fingerprint, and
///    throws away if the fingerprints on the Mac change. This needs the app to be signed
///    with an Apple developer team.
///  - "enclave": for a "Sign to Run Locally" build, which can't use that kind of item. The
///    data key is sealed (ChaChaPoly) with a key agreed with a Secure Enclave key, the way
///    ECIES works. The Secure Enclave key never leaves the chip, works only on this Mac, only
///    after a fingerprint, and stops working if the fingerprints change. What's saved in
///    Alcove's settings is useless without it. No Keychain item is used, so macOS never asks
///    for your login keychain password, even after a rebuild.
///  - "login" (older builds only): kept the key in the login keychain, which made macOS ask
///    for the login password after every rebuild. Alcove stops using it and asks you to turn
///    Touch ID on again.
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
    private let enclaveKeyKey = "touchIDEnclaveKey"
    private let enclavePeerKey = "touchIDEnclavePeer"
    private let enclaveBoxKey = "touchIDEnclaveBox"
    private let label = Data("Folio Touch ID".utf8)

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
        if defaults.string(forKey: modeKey) == "login" {
            // Reading the old login-keychain item is what made macOS ask for the login password.
            forget()
            completion(.failure(Failure(message: "Touch ID now uses a safer key that won't ask for your Mac password. Please turn it back on in Settings > Security.")))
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
                    completion(.failure(Failure(message: "The fingerprints on this Mac changed, so Alcove needs your password. You can turn Touch ID back on in Settings.")))
                    return
                }
                completion(self.read(context: context))
            }
        }
    }

    func disable() {
        var query = baseQuery()
        query[kSecUseDataProtectionKeychain as String] = true
        SecItemDelete(query as CFDictionary)
        // The old login-keychain item from earlier builds is left alone: touching it makes
        // macOS ask for the login password. It can be deleted in Keychain Access.
        forget()
    }

    private func forget() {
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
            // A "Sign to Run Locally" build gets errSecMissingEntitlement here; use the Secure Enclave instead.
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
            throw Failure(message: "Touch ID couldn't be turned on: this Mac has no Secure Enclave.")
        }
        var error: Unmanaged<CFError>?
        guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, [.privateKeyUsage, .biometryCurrentSet], &error) else {
            throw Failure(message: "Touch ID couldn't be turned on: \((error?.takeRetainedValue() as Error?)?.localizedDescription ?? "access control failed").")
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
            throw Failure(message: "Touch ID couldn't be turned on: \(error.localizedDescription)")
        }
    }

    private func openFromEnclave(context: LAContext) -> Result<Data?, Error> {
        guard let blob = defaults.data(forKey: enclaveKeyKey),
              let peer = defaults.data(forKey: enclavePeerKey),
              let sealed = defaults.data(forKey: enclaveBoxKey) else {
            disable()
            return .failure(Failure(message: "Alcove's Touch ID key is gone, so it needs your password. You can turn Touch ID back on in Settings."))
        }
        do {
            let enclaveKey = try SecureEnclave.P256.KeyAgreement.PrivateKey(dataRepresentation: blob, authenticationContext: context)
            let shared = try enclaveKey.sharedSecretFromKeyAgreement(with: P256.KeyAgreement.PublicKey(x963Representation: peer))
            let key = try ChaChaPoly.open(ChaChaPoly.SealedBox(combined: sealed), using: wrappingKey(shared, peer: peer), authenticating: label)
            return .success(key)
        } catch {
            // Fingerprints changed (the key no longer works) or the saved copy is damaged.
            disable()
            return .failure(Failure(message: "Alcove couldn't use its Touch ID key, so it needs your password. You can turn Touch ID back on in Settings."))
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
        var query = baseQuery()
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        query[kSecUseDataProtectionKeychain as String] = true
        query[kSecUseAuthenticationContext as String] = context
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        switch status {
        case errSecSuccess:
            if let data = result as? Data { return .success(data) }
            return .failure(Failure(message: "Alcove's Touch ID key couldn't be read."))
        case errSecUserCanceled, errSecAuthFailed:
            return .success(nil)
        case errSecItemNotFound:
            disable()
            return .failure(Failure(message: "Alcove's Touch ID key is gone, so it needs your password. You can turn Touch ID back on in Settings."))
        default:
            return .failure(Failure(message: "Alcove couldn't read its Touch ID key: the Keychain said \(status)."))
        }
    }
}
