import CryptoKit
import Foundation
import LocalAuthentication
import Security

/// The key that opens Alcove without a password.
///
/// A new install makes its data key and keeps it here, so you can start writing straight away.
/// The data key is sealed (ChaChaPoly) with a key agreed with a Secure Enclave key, the way ECIES
/// works. The Secure Enclave key never leaves the chip and works only on this device. Only the
/// sealed copy is saved in Alcove's settings, and it is useless anywhere else. No Keychain item is
/// used, so this works in a "Sign to Run Locally" build and never asks for the login keychain.
///
/// Two ways to open it:
///  - "none": the Secure Enclave key works whenever this device is unlocked, so Alcove opens at once.
///  - "presence": the Secure Enclave key works only after Touch ID or Face ID, or the device's own
///    password or passcode. Because the device password always works, a changed fingerprint or
///    face can never lock you out of your notes.
///
/// A password can be added later in Settings. It's needed for iCloud sync and backups, and it's
/// how notes move to a new device; this key never leaves the one it was made on.
final class DeviceKey {
    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    private let defaults = UserDefaults.standard
    private let enclaveKeyKey = "deviceKeyEnclave"
    private let peerKey = "deviceKeyPeer"
    private let boxKey = "deviceKeyBox"
    private let lockKey = "deviceKeyLock"
    private let label = Data("Alcove device key".utf8)

    var isAvailable: Bool { SecureEnclave.isAvailable }
    var isStored: Bool { defaults.data(forKey: boxKey) != nil }
    var requiresPresence: Bool { defaults.string(forKey: lockKey) == "presence" }

    /// True when this device can ask for Touch ID, Face ID or its own password.
    var canUsePresence: Bool {
        var error: NSError?
        return LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: &error)
    }

    func status() -> [String: Any] {
        let available = isAvailable
        return [
            "available": available,
            "stored": available && isStored,
            "presence": requiresPresence,
            "canPresence": available && canUsePresence,
        ]
    }

    /// Seals the data key on this device. With presence, asks for Touch ID, Face ID or the device
    /// password first, and calls back with false if you cancel.
    func save(key: Data, presence: Bool, reason: String, completion: @escaping (Result<Bool, Error>) -> Void) {
        guard isAvailable else {
            completion(.failure(Failure(message: "This device has no Secure Enclave, so Alcove needs a password instead.")))
            return
        }
        guard presence else {
            do {
                try seal(key: key, presence: false, context: nil)
                completion(.success(true))
            } catch {
                completion(.failure(error))
            }
            return
        }
        let context = LAContext()
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { ok, _ in
            DispatchQueue.main.async {
                guard ok else {
                    completion(.success(false))
                    return
                }
                do {
                    try self.seal(key: key, presence: true, context: context)
                    completion(.success(true))
                } catch {
                    completion(.failure(error))
                }
            }
        }
    }

    /// Returns the data key, or nil if there is none or you cancel.
    func load(reason: String, completion: @escaping (Result<Data?, Error>) -> Void) {
        guard isAvailable, isStored else {
            completion(.success(nil))
            return
        }
        guard requiresPresence else {
            completion(open(context: nil))
            return
        }
        let context = LAContext()
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { ok, _ in
            DispatchQueue.main.async {
                guard ok else {
                    completion(.success(nil))
                    return
                }
                completion(self.open(context: context))
            }
        }
    }

    func forget() {
        for key in [enclaveKeyKey, peerKey, boxKey, lockKey] {
            defaults.removeObject(forKey: key)
        }
    }

    // MARK: Secure Enclave

    private func wrappingKey(_ shared: SharedSecret, peer: Data) -> SymmetricKey {
        shared.hkdfDerivedSymmetricKey(using: SHA256.self, salt: peer, sharedInfo: label, outputByteCount: 32)
    }

    private func seal(key: Data, presence: Bool, context: LAContext?) throws {
        let flags: SecAccessControlCreateFlags = presence ? [.privateKeyUsage, .userPresence] : [.privateKeyUsage]
        var error: Unmanaged<CFError>?
        guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, flags, &error) else {
            throw Failure(message: "Alcove couldn't keep its key on this device: \((error?.takeRetainedValue() as Error?)?.localizedDescription ?? "access control failed").")
        }
        do {
            let enclaveKey = try SecureEnclave.P256.KeyAgreement.PrivateKey(accessControl: access, authenticationContext: context)
            let ephemeral = P256.KeyAgreement.PrivateKey()
            let peer = ephemeral.publicKey.x963Representation
            let shared = try ephemeral.sharedSecretFromKeyAgreement(with: enclaveKey.publicKey)
            let box = try ChaChaPoly.seal(key, using: wrappingKey(shared, peer: peer), authenticating: label)
            defaults.set(enclaveKey.dataRepresentation, forKey: enclaveKeyKey)
            defaults.set(peer, forKey: peerKey)
            defaults.set(box.combined, forKey: boxKey)
            defaults.set(presence ? "presence" : "none", forKey: lockKey)
        } catch {
            throw Failure(message: "Alcove couldn't keep its key on this device: \(error.localizedDescription)")
        }
    }

    private func open(context: LAContext?) -> Result<Data?, Error> {
        guard let blob = defaults.data(forKey: enclaveKeyKey),
              let peer = defaults.data(forKey: peerKey),
              let sealed = defaults.data(forKey: boxKey) else {
            return .failure(Failure(message: "Alcove's key on this device is missing."))
        }
        do {
            let enclaveKey = try SecureEnclave.P256.KeyAgreement.PrivateKey(dataRepresentation: blob, authenticationContext: context)
            let shared = try enclaveKey.sharedSecretFromKeyAgreement(with: P256.KeyAgreement.PublicKey(x963Representation: peer))
            let key = try ChaChaPoly.open(ChaChaPoly.SealedBox(combined: sealed), using: wrappingKey(shared, peer: peer), authenticating: label)
            return .success(key)
        } catch {
            // The key is kept: a passing failure (the device still locked, say) shouldn't throw it away.
            return .failure(Failure(message: "Alcove couldn't open its key on this device: \(error.localizedDescription)"))
        }
    }
}
