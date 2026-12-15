import Foundation
import CryptoKit

/// Keeps Alcove's interface (the "web" folder) up to date without rebuilding the app.
///
/// How it works:
///   1. It downloads updates/manifest.json and updates/manifest.sig from Alcove's GitHub repository.
///   2. The manifest lists a version number and the SHA-256 of every interface file.
///      Its signature must check out against the Ed25519 public key built into this app,
///      so only someone holding the matching private key can publish an update.
///   3. Each file is downloaded (or copied, when it hasn't changed) and checked against its SHA-256.
///   4. The files are staged in Application Support/Alcove/Interface/next and take over at the
///      next launch, or straight away when you choose Reload Now.
///
/// It never sends anything about you or your notes; GitHub only sees an ordinary download.
/// Changes to the Swift side of the app can't arrive this way: when an update needs a newer
/// app (minShell), Alcove says so and keeps running the version it has.
final class Updater {
    /// Raise this whenever the Swift side changes in a way the interface depends on.
    static let shellVersion = 5
    /// The GitHub repository updates come from, as "owner/name". Empty turns updates off.
    static let repository = "curtmac01/alcove"
    /// Ed25519 public key (raw 32 bytes, base64) that every update must be signed with.
    static let publicKey = "wkr3dgmI5Qjr6it8JWCtbQ37+/r7sMR+mvvqzKD2bgM="
    static let checkInterval: TimeInterval = 6 * 60 * 60

    struct Manifest: Decodable {
        let app: String
        let version: Int
        let minShell: Int
        let ref: String
        let base: String
        let files: [String: String]
    }

    enum Outcome {
        case upToDate(Int)
        case ready(Int)
        case needsNewApp(Int)
        case notConfigured
        case failed(String)
    }

    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    private let fm = FileManager.default
    private let bundled: URL
    private let folder: URL
    private(set) var serving: URL
    private(set) var servingVersion = 0
    private var busy = false

    var configured: Bool { !Updater.repository.isEmpty }

    var automatic: Bool {
        get { UserDefaults.standard.object(forKey: "autoUpdate") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "autoUpdate") }
    }

    /// The version waiting in "next", if any.
    var readyVersion: Int? {
        guard let m = verified(at: url("next")), m.version > servingVersion else { return nil }
        return m.version
    }

    init(bundled: URL) {
        self.bundled = bundled.standardizedFileURL
        let support = (try? fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true))
            ?? fm.temporaryDirectory
        folder = support.appendingPathComponent("Alcove/Interface", isDirectory: true)
        serving = self.bundled
        try? fm.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    }

    private func url(_ name: String) -> URL { folder.appendingPathComponent(name, isDirectory: true) }

    private var bundledVersion: Int {
        guard let data = try? Data(contentsOf: bundled.appendingPathComponent("manifest.json")),
              let m = try? JSONDecoder().decode(Manifest.self, from: data) else { return 0 }
        return m.version
    }

    /// Picks the folder to serve at launch: a staged update moves in first, then the newest
    /// verified copy wins over the one inside the app.
    @discardableResult
    func prepareAtLaunch() -> URL {
        promoteNext()
        choose()
        return serving
    }

    /// Moves a staged update into place now. Returns the folder to serve.
    @discardableResult
    func applyNow() -> URL {
        promoteNext()
        choose()
        return serving
    }

    private func promoteNext() {
        let next = url("next"), active = url("active")
        guard fm.fileExists(atPath: next.path) else { return }
        guard let m = verified(at: next), m.minShell <= Updater.shellVersion,
              m.version > max(verified(at: active)?.version ?? 0, bundledVersion) else {
            try? fm.removeItem(at: next)
            return
        }
        try? fm.removeItem(at: active)
        do { try fm.moveItem(at: next, to: active) } catch { try? fm.removeItem(at: next) }
    }

    private func choose() {
        let active = url("active")
        if let m = verified(at: active), m.minShell <= Updater.shellVersion, m.version > bundledVersion {
            serving = active.standardizedFileURL
            servingVersion = m.version
        } else {
            if fm.fileExists(atPath: active.path) { try? fm.removeItem(at: active) }
            serving = bundled
            servingVersion = bundledVersion
        }
    }

    // MARK: Checking signatures and files

    private func signatureOK(_ manifest: Data, _ signature: Data) -> Bool {
        guard let raw = Data(base64Encoded: Updater.publicKey),
              let key = try? Curve25519.Signing.PublicKey(rawRepresentation: raw),
              let sig = Data(base64Encoded: String(decoding: signature, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines))
        else { return false }
        return key.isValidSignature(sig, for: manifest)
    }

    private func decode(_ manifest: Data, _ signature: Data) throws -> Manifest {
        guard signatureOK(manifest, signature) else { throw Failure(message: "The update's signature didn't match, so Alcove ignored it.") }
        let m = try JSONDecoder().decode(Manifest.self, from: manifest)
        guard m.app == "folio", m.files.count <= 64, m.files["index.html"] != nil,
              Updater.safe(m.base), Updater.safe(m.ref, slash: false),
              m.files.allSatisfy({ Updater.safe($0.key) && Updater.isHash($0.value) }) else {
            throw Failure(message: "The update's file list wasn't in the expected form.")
        }
        return m
    }

    /// Reads and re-checks a folder: signature, then every file's SHA-256.
    private func verified(at dir: URL) -> Manifest? {
        guard let data = try? Data(contentsOf: dir.appendingPathComponent("manifest.json")),
              let sig = try? Data(contentsOf: dir.appendingPathComponent("manifest.sig")),
              let m = try? decode(data, sig) else { return nil }
        for (path, hash) in m.files {
            guard let file = try? Data(contentsOf: dir.appendingPathComponent(path)), Updater.sha256(file) == hash else { return nil }
        }
        return m
    }

    static func sha256(_ data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    private static func isHash(_ s: String) -> Bool {
        s.count == 64 && s.allSatisfy { $0.isHexDigit && !$0.isUppercase }
    }

    /// A relative path made of plain names: letters, digits, dot, dash and underscore. No "..".
    private static func safe(_ path: String, slash: Bool = true) -> Bool {
        let parts = path.split(separator: "/", omittingEmptySubsequences: false)
        guard !path.isEmpty, path.count <= 200, parts.count <= 8, slash || parts.count == 1 else { return false }
        return parts.allSatisfy { part in
            !part.isEmpty && part != "." && part != ".." &&
                part.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || "._-".contains($0)) }
        }
    }

    // MARK: Downloading

    private lazy var session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.httpCookieStorage = nil
        config.timeoutIntervalForRequest = 30
        config.timeoutIntervalForResource = 120
        return URLSession(configuration: config)
    }()

    private func fetch(_ path: String, ref: String, limit: Int) async throws -> Data {
        let encoded = path.split(separator: "/").map { String($0).addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? "" }.joined(separator: "/")
        guard let url = URL(string: "https://api.github.com/repos/\(Updater.repository)/contents/\(encoded)?ref=\(ref)") else {
            throw Failure(message: "The update address wasn't valid.")
        }
        var request = URLRequest(url: url)
        request.setValue("application/vnd.github.raw+json", forHTTPHeaderField: "Accept")
        request.setValue("2022-11-28", forHTTPHeaderField: "X-GitHub-Api-Version")
        request.setValue("Alcove-Updater", forHTTPHeaderField: "User-Agent")
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw Failure(message: "GitHub didn't answer.") }
        guard http.statusCode == 200 else {
            if http.statusCode == 403 || http.statusCode == 429 { throw Failure(message: "GitHub asked Alcove to wait before checking again.") }
            if http.statusCode == 404 { throw Failure(message: "Alcove couldn't find its updates on GitHub.") }
            throw Failure(message: "GitHub answered with error \(http.statusCode).")
        }
        guard data.count <= limit else { throw Failure(message: "An update file was larger than expected.") }
        return data
    }

    /// Looks for a newer version on GitHub and stages it. Call on the main thread.
    @MainActor
    func check() async -> Outcome {
        guard configured else { return .notConfigured }
        if busy { return .failed("Alcove is already checking for updates.") }
        busy = true
        defer { busy = false }
        UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: "lastUpdateCheck")
        do {
            let data = try await fetch("updates/manifest.json", ref: "main", limit: 256 * 1024)
            let sig = try await fetch("updates/manifest.sig", ref: "main", limit: 1024)
            let m = try decode(data, sig)
            if let ready = readyVersion, ready >= m.version { return .ready(ready) }
            guard m.version > servingVersion else { return .upToDate(servingVersion) }
            guard m.minShell <= Updater.shellVersion else { return .needsNewApp(m.version) }

            let staging = url("staging")
            try? fm.removeItem(at: staging)
            try fm.createDirectory(at: staging, withIntermediateDirectories: true)
            var total = 0
            for (path, hash) in m.files.sorted(by: { $0.key < $1.key }) {
                let current = serving.appendingPathComponent(path)
                var file = (try? Data(contentsOf: current)).flatMap { Updater.sha256($0) == hash ? $0 : nil }
                if file == nil {
                    let fetched = try await fetch("\(m.base)/\(path)", ref: m.ref, limit: 8 * 1024 * 1024)
                    guard Updater.sha256(fetched) == hash else { throw Failure(message: "A downloaded file didn't match the signed list, so Alcove threw the update away.") }
                    file = fetched
                }
                total += file!.count
                guard total <= 40 * 1024 * 1024 else { throw Failure(message: "The update was larger than expected.") }
                let target = staging.appendingPathComponent(path)
                try fm.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
                try file!.write(to: target, options: .atomic)
            }
            try data.write(to: staging.appendingPathComponent("manifest.json"), options: .atomic)
            try sig.write(to: staging.appendingPathComponent("manifest.sig"), options: .atomic)
            guard verified(at: staging) != nil else { throw Failure(message: "The downloaded update didn't check out, so Alcove threw it away.") }
            let next = url("next")
            try? fm.removeItem(at: next)
            try fm.moveItem(at: staging, to: next)
            return .ready(m.version)
        } catch {
            try? fm.removeItem(at: url("staging"))
            if let f = error as? Failure { return .failed(f.message) }
            if (error as? URLError) != nil { return .failed("Alcove couldn't reach GitHub. Check your internet connection.") }
            return .failed(error.localizedDescription)
        }
    }

    /// True when it's time for the automatic check.
    var due: Bool {
        let last = UserDefaults.standard.double(forKey: "lastUpdateCheck")
        return configured && automatic && Date().timeIntervalSince1970 - last >= Updater.checkInterval - 60
    }
}
