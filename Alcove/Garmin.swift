#if DEBUG || ALCOVE_PERSONAL_GARMIN
import Foundation
import Security
#if os(macOS)
import AppKit
typealias GarminWindow = NSWindow
#else
import UIKit
typealias GarminWindow = UIWindow
#endif

// Personal testing only. Neither the key nor the bearer token enters WebKit.
@MainActor
final class Garmin {
    typealias Reply = (Any?, String?) -> Void
    private var busy = false
    private var cached: (library: String, bearer: String, until: Date)?
    private let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.urlCache = nil
        config.timeoutIntervalForResource = 20
        return URLSession(configuration: config, delegate: GarminNoRedirect(), delegateQueue: nil)
    }()
    private func query(_ library: String) -> [String: Any] {
        var q: [String:Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "Alcove.Garmin.v1",
         kSecAttrAccount as String: library]
        // A local Mac preview has no provisioning profile for the data protection Keychain.
        #if !os(macOS)
        q[kSecUseDataProtectionKeychain as String] = true
        #endif
        return q
    }

    private func key(_ library: String) -> String? {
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
        #if !os(macOS)
        q[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        #endif
        q[kSecValueData as String] = Data(value.utf8)
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }

    private func prompt(_ window: GarminWindow, completion: @escaping (String?) -> Void) {
        let title = "Connect Garmin"
        let detail = "Enter your personal API key. Alcove verifies it with Garmin and saves it in Keychain on this device. Daily summaries are shown on demand."
        #if os(macOS)
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = detail
        let field = NSSecureTextField(frame: NSRect(x:0,y:0,width:300,height:26))
        alert.accessoryView = field
        alert.window.initialFirstResponder = field
        alert.addButton(withTitle:"Connect")
        alert.addButton(withTitle:"Cancel")
        alert.beginSheetModal(for:window) { result in
            let value = field.stringValue
            field.stringValue = ""
            completion(result == .alertFirstButtonReturn ? value : nil)
        }
        #else
        guard let host = window.rootViewController, host.presentedViewController == nil else { completion(nil); return }
        let alert = UIAlertController(title:title,message:detail,preferredStyle:.alert)
        alert.addTextField { field in
            field.isSecureTextEntry = true
            field.autocapitalizationType = .none
            field.autocorrectionType = .no
        }
        alert.addAction(UIAlertAction(title:"Cancel",style:.cancel) { _ in completion(nil) })
        alert.addAction(UIAlertAction(title:"Connect",style:.default) { [weak alert] _ in
            completion(alert?.textFields?.first?.text)
        })
        host.present(alert,animated:true)
        #endif
    }

    func handle(_ body:[String:Any], window:GarminWindow?, reply:@escaping Reply) {
        guard let library = body["library"] as? String, !library.isEmpty, let op = body["op"] as? String else {
            reply(nil,"Invalid request"); return
        }
        if op == "status" { reply(key(library) != nil,nil); return }
        guard !busy else { reply(nil,"Busy"); return }
        if op == "disconnect" {
            cached = nil
            let code = SecItemDelete(query(library) as CFDictionary)
            guard code == errSecSuccess || code == errSecItemNotFound else { reply(nil,"Keychain"); return }
            reply(false,nil); return
        }
        if op == "connect", let window {
            busy = true
            prompt(window) { raw in
                Task { @MainActor in
                    defer { self.busy = false }
                    guard let value = raw?.trimmingCharacters(in:.whitespacesAndNewlines) else { reply(false,nil); return }
                    guard !value.isEmpty, value.utf8.allSatisfy({ (33...126).contains($0) }) else { reply(["error":"format"],nil); return }
                    do {
                        let bearer = try await self.exchange(value)
                        guard self.store(value,library:library), self.key(library) == value else { reply(["error":"storage"],nil); return }
                        self.cache(bearer,library)
                        reply(true,nil)
                    } catch Failure.auth { reply(["error":"auth"],nil) }
                      catch Failure.limit { reply(["error":"limit"],nil) }
                      catch Failure.format { reply(["error":"response"],nil) }
                      catch is URLError { reply(["error":"network"],nil) }
                      catch { reply(["error":"service"],nil) }
                }
            }
            return
        }
        guard op == "day", let date = body["date"] as? String,
              date.count == 10, date.range(of:"^[0-9]{4}-[0-9]{2}-[0-9]{2}$",options:.regularExpression) != nil,
              let value = key(library) else { reply(nil,"Unavailable"); return }
        busy = true
        Task {
            defer { busy = false }
            do {
                let bearer:String
                if let cached, cached.library == library, cached.until > Date() { bearer = cached.bearer }
                else { bearer = try await exchange(value); cache(bearer,library) }
                var rows = [Any]()
                var failed = 0
                for path in Self.paths(date) {
                    do { rows.append(try await request(path,"Bearer " + bearer)) }
                    catch Failure.auth { cached = nil; throw Failure.auth }
                    catch Failure.limit { throw Failure.limit }
                    catch { rows.append(NSNull()); failed += 1 }
                }
                guard failed < rows.count else { throw Failure.network }
                reply(["metrics":Self.metrics(rows,date),"partial":failed > 0],nil)
            } catch Failure.limit { reply(["error":"limit"],nil) }
              catch Failure.auth { reply(["error":"auth"],nil) }
              catch { reply(nil,"Garmin unavailable") }
        }
    }

    private func cache(_ bearer:String,_ library:String) {
        cached = (library,bearer,Date().addingTimeInterval(3600))
    }
    enum Failure: Error { case auth, limit, network, format }
    private func exchange(_ value:String) async throws -> String {
        let result = try await request("/personalapitoken-service/personal-api/personal-api-key/token","ApiKey " + value,post:true)
        guard let data = result as? Data else { throw Failure.format }
        return try Self.bearerToken(data)
    }

    // Only parse responses from the personal key exchange. Never log response bodies.
    static func bearerToken(_ data: Data) throws -> String {
        guard data.count <= 65536 else { throw Failure.format }
        let candidate: String?
        if let json = try? JSONSerialization.jsonObject(with: data, options: .fragmentsAllowed) {
            func field(_ object: [String: Any]) -> String? {
                for name in ["access_token", "accessToken", "token", "bearerToken"] {
                    if let token = object[name] as? String { return token }
                }
                return nil
            }
            if let object = json as? [String: Any] {
                guard object["error"] == nil, object["success"] as? Bool != false else { throw Failure.auth }
                let nested = object["data"] as? [String: Any] ?? [:]
                candidate = field(object) ?? field(nested) ?? object["data"] as? String
            } else {
                candidate = json as? String
            }
        } else {
            candidate = String(data: data, encoding: .utf8)
        }
        guard var token = candidate?.trimmingCharacters(in: .whitespacesAndNewlines) else { throw Failure.format }
        if token.prefix(7).lowercased() == "bearer " { token.removeFirst(7) }
        guard token.utf8.count >= 16,
              token.range(of: #"^[A-Za-z0-9._~+/-]+=*$"#, options: .regularExpression) != nil,
              !token.contains("\n"), !token.contains("\r") else { throw Failure.format }
        return token
    }

    private func request(_ path:String,_ authorization:String,post:Bool = false) async throws -> Any {
        guard let url = URL(string:"https://personal.connectapi.garmin.com" + path) else { throw Failure.network }
        var request = URLRequest(url:url)
        request.setValue(authorization,forHTTPHeaderField:"Authorization")
        request.httpMethod = post ? "POST" : "GET"
        let (data,response) = try await session.data(for:request)
        switch (response as? HTTPURLResponse)?.statusCode {
        case 200 where post: return data
        case 200:
            guard let json = try? JSONSerialization.jsonObject(with:data) else { throw Failure.format }
            return json
        case 204: return NSNull()
        case 401,403: throw Failure.auth
        case 429: throw Failure.limit
        default: throw Failure.network
        }
    }

    static func paths(_ day:String) -> [String] {
        ["/usersummary-service/usersummary/daily?calendarDate=" + day,
         "/sleep-service/sleep/dailySleep?date=" + day,
         "/hrv-service/hrv/" + day,
         "/activitylist-service/activities/search/activities?startDate=" + day + "&endDate=" + day + "&excludeChildren=true"]
    }

    static func metrics(_ rows:[Any],_ day:String) -> [String:Int] {
        typealias Row = [String:Any]
        var result = [String:Int]()
        func record(_ name:String,_ value:Any?) {
            if let n = value as? Int, n >= 0 { result[name] = n }
        }
        if let daily = rows[0] as? Row, daily["calendarDate"] as? String == day {
            record("Steps",daily["totalSteps"])
            record("Resting heart rate",daily["restingHeartRate"])
            record("Body Battery at wake",daily["bodyBatteryAtWakeTime"])
            record("Average stress",daily["averageStressLevel"])
            record("Sleep",daily["sleepingSeconds"])
        }
        if let sleep = rows[1] as? Row, sleep["calendarDate"] as? String == day {
            record("Sleep",sleep["sleepTimeSeconds"])
            let scores = sleep["sleepScores"] as? [String:Row]
            record("Sleep score",scores?["overall"]?["value"])
        }
        if let hrv = (rows[2] as? Row)?["hrvSummary"] as? Row, hrv["calendarDate"] as? String == day {
            record("Overnight HRV",hrv["lastNightAvg"])
        }
        if let workouts = rows[3] as? [Row] {
            result["Workouts"] = workouts.filter { ($0["startTimeLocal"] as? String)?.hasPrefix(day) == true }.count
        }
        return result
    }
}
private final class GarminNoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
#endif
