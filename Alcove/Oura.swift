import AuthenticationServices
import Foundation
import Security

// Optional native-only integration. Oura's client-side flow issues no refresh
// token. Never send credentials to JavaScript, iCloud, logs or a third party.
@MainActor
final class Oura: NSObject, ASWebAuthenticationPresentationContextProviding {
    typealias Reply = (Any?, String?) -> Void
    private let scheme = "com.curtmac.alcove.oura"
    private var session: ASWebAuthenticationSession?
    private weak var anchor: ASPresentationAnchor?
    private var generation = 0

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        anchor ?? ASPresentationAnchor()
    }

    private func query(_ library: String) -> [String: Any] {
        var q: [String:Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "Alcove.Oura.v1",
         kSecAttrAccount as String: library]
        #if !os(macOS) || !DEBUG
        q[kSecUseDataProtectionKeychain as String] = true
        #endif
        return q
    }

    private func token(_ library: String) -> String? {
        var q = query(library)
        q[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &result) == errSecSuccess, let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private func store(_ value: String, library: String) -> Bool {
        var q = query(library)
        let changes = [kSecValueData as String: Data(value.utf8)]
        let status = SecItemUpdate(q as CFDictionary, changes as CFDictionary)
        guard status == errSecItemNotFound else { return status == errSecSuccess }
        #if !os(macOS) || !DEBUG
        q[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        #endif
        q[kSecValueData as String] = Data(value.utf8)
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }

    func handle(_ body: [String: Any], window: ASPresentationAnchor?, reply: @escaping Reply) {
        guard let library = body["library"] as? String, !library.isEmpty else { return reply(nil,"Library unavailable") }
        let op = body["op"] as? String
        if op == "disconnect" {
            generation += 1
            session?.cancel()
            let result = SecItemDelete(query(library) as CFDictionary)
            guard result == errSecSuccess || result == errSecItemNotFound else { return reply(nil,"Keychain unavailable") }
            return reply(true,nil)
        }
        guard let client = Bundle.main.object(forInfoDictionaryKey:"OuraClientID") as? String,
              !client.isEmpty, !client.contains("$(") else {
            return op == "status" ? reply("unavailable",nil) : reply(nil,"Setup pending")
        }
        switch op {
        case "status": reply(token(library) == nil ? "ready" : "connected", nil)
        case "connect":
            guard let window = window, session == nil else { return reply(nil,"Window unavailable") }
            anchor = window
            let state = UUID().uuidString
            let redirect = scheme + "://callback"
            var url = URLComponents(string:"https://cloud.ouraring.com/oauth/authorize")!
            url.queryItems = ["client_id":client, "response_type":"token", "redirect_uri":redirect,
                              "scope":"daily", "state":state].map { URLQueryItem(name:$0.key,value:$0.value) }
            let request = generation
            let auth = ASWebAuthenticationSession(url:url.url!,callbackURLScheme:scheme) { [weak self] callback,_ in
                Task { @MainActor in
                    guard let self = self else { return }
                    self.session = nil
                    guard self.generation == request, let callback = callback,
                          callback.absoluteString.hasPrefix(redirect + "#"),
                          let fragment = URLComponents(url:callback,resolvingAgainstBaseURL:false)?.percentEncodedFragment,
                          let values = URLComponents(string:"?" + fragment)?.queryItems,
                          values.first(where:{$0.name == "state"})?.value == state,
                          let key = values.first(where:{$0.name == "access_token"})?.value, !key.isEmpty,
                          !key.contains("\n"), !key.contains("\r"),
                          self.store(key,library:library) else { return reply(nil,"Oura authorization incomplete") }
                    reply(true,nil)
                }
            }
            auth.presentationContextProvider = self
            auth.prefersEphemeralWebBrowserSession = true
            session = auth
            if !auth.start() { session = nil; reply(nil,"Could not open Oura") }
        case "day":
            guard let day = body["date"] as? String, let key = token(library) else { return reply(nil,"Reconnect Oura") }
            let request = generation
            Task {
                do {
                    let result = try await Self.fetch(day, token:key)
                    guard generation == request else { return reply(nil,"Disconnected") }
                    reply(result,nil)
                } catch {
                    if (error as? URLError)?.code == .userAuthenticationRequired && token(library) == key {
                        SecItemDelete(query(library) as CFDictionary)
                    }
                    reply(nil,"Oura unavailable")
                }
            }
        default: reply(nil,"Unknown operation")
        }
    }

    private static func fetch(_ day: String, token: String) async throws -> [String:Double] {
        let format = DateFormatter()
        format.locale = Locale(identifier:"en_US_POSIX")
        format.timeZone = TimeZone(secondsFromGMT:0)
        format.dateFormat = "yyyy-MM-dd"
        guard let date = format.date(from:day), format.string(from:date) == day else { throw URLError(.badURL) }
        let next = format.string(from:date.addingTimeInterval(86400))
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 15
        config.httpShouldSetCookies = false
        let session = URLSession(configuration:config,delegate:OuraNoRedirect(),delegateQueue:nil)
        defer { session.invalidateAndCancel() }
        var result = [String:Double]()
        for endpoint in ["daily_sleep","daily_readiness","daily_activity","sleep"] {
            var url = URLComponents(string:"https://api.ouraring.com/v2/usercollection/" + endpoint)!
            let dates = [URLQueryItem(name:"start_date",value:day),URLQueryItem(name:"end_date",value:next)]
            var cursor: String?
            var longest = 0.0
            for _ in 0..<10 {
                url.queryItems = dates + (cursor.map { [URLQueryItem(name:"next_token",value:$0)] } ?? [])
                var request = URLRequest(url:url.url!)
                request.setValue("Bearer " + token,forHTTPHeaderField:"Authorization")
                let (data, response) = try await session.data(for:request)
                let code = (response as? HTTPURLResponse)?.statusCode
                if code == 401 { throw URLError(.userAuthenticationRequired) }
                guard code == 200, let page = try JSONSerialization.jsonObject(with:data) as? [String:Any],
                      let rows = page["data"] as? [[String:Any]] else { throw URLError(.badServerResponse) }
                for row in rows where row["day"] as? String == day {
                    switch endpoint {
                    case "daily_sleep": result["sleepScore"] = row["score"] as? Double
                    case "daily_readiness": result["readiness"] = row["score"] as? Double
                    case "daily_activity":
                        result["activity"] = row["score"] as? Double
                        result["steps"] = row["steps"] as? Double
                    default:
                        guard row["type"] as? String == "long_sleep",
                              let duration = row["total_sleep_duration"] as? Double, duration > longest else { continue }
                        longest = duration
                        result["sleep"] = duration / 60
                        result["restingHR"] = row["lowest_heart_rate"] as? Double
                        result["hrv"] = row["average_hrv"] as? Double
                    }
                }
                cursor = page["next_token"] as? String
                if cursor == nil { break }
            }
        }
        return result
    }
}

private final class OuraNoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

// Device-local sealed records, independent of the journal database and its sync snapshots.
enum LocalCycleStore {
    private static func folder() throws -> URL {
        try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                    appropriateFor: nil, create: true).appendingPathComponent("AlcoveLocalCycles", isDirectory: true)
    }
    private static func file(_ name: String) throws -> URL {
        guard name.range(of: #"^cycles-[A-Za-z0-9_-]{1,96}$"#, options: .regularExpression) != nil else {
            throw CocoaError(.fileReadInvalidFileName)
        }
        return try folder().appendingPathComponent(name)
    }
    static func read(_ name: String) throws -> String? {
        let url = try file(name)
        do { return try String(contentsOf: url, encoding: .utf8) }
        catch CocoaError.fileReadNoSuchFile { return nil }
    }
    static func write(_ name: String, _ sealed: String) throws {
        let url = try file(name)
        var dir = url.deletingLastPathComponent()
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        var flags = URLResourceValues()
        flags.isExcludedFromBackup = true
        try dir.setResourceValues(flags)
        try Data(sealed.utf8).write(to: url, options: .atomic)
    }
    static func wipe() throws {
        let dir = try folder()
        if FileManager.default.fileExists(atPath: dir.path) { try FileManager.default.removeItem(at: dir) }
    }
}
