import UIKit
import WebKit

/// Hosts Alcove's interface (the shared "web" folder) on iPhone and answers the page's native calls,
/// the same ones the Mac app answers:
///   folioStore  reads and writes sealed records in the SQLite database
///   folioSave   saves an export or backup through the Files app
///   folioBio    Face ID or Touch ID unlock (see BiometricUnlock.swift)
///   folioDevice the key that opens Alcove without a password (see DeviceKey.swift)
///   folioUpdate checks GitHub for a newer interface (see Updater.swift, shared with the Mac app)
///   folioSync   iCloud Drive sync: picks the folder, starts and stops it (see SyncEngine.swift)
///   folioShare  retired shared notes (Leaflets): only read once more and forgotten (see SharedNotes.swift)
///   folioSend   Send a Copy: the share sheet for a note's text or a web page file
///   folioFetch  downloads a picture a note links to, when asked (see PictureFetcher.swift)
final class WebController: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
    static let scheme = "folio"
    static let startURL = URL(string: "folio://app/index.html")!

    let webView: WKWebView
    /// The screen that shows pickers and the Files app's save sheet.
    weak var presenter: UIViewController?
    private let database: Database
    private let files: BundleSchemeHandler
    private let bio = BiometricUnlock()
    private let device = DeviceKey()
    let updater: Updater
    let sync: SyncEngine
    private let shared = SharedNotes()
    private let oura = Oura()
    private let pictures = PictureFetcher()
    private var updateTimer: Timer?

    init(database: Database) {
        self.database = database
        sync = SyncEngine(database: database)
        let webFolder = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true)
        updater = Updater(bundled: webFolder)
        files = BundleSchemeHandler(root: updater.prepareAtLaunch())

        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(files, forURLScheme: WebController.scheme)
        config.userContentController = WKUserContentController()
        config.dataDetectorTypes = []
        // Tells the page it is in the iPhone app, and what the phone's unlock is called, before app.js runs.
        let name = bio.displayName
        let view = WKWebView(frame: .zero, configuration: config)
        webView = view
        // Hide the keyboard's arrows-and-checkmark bar (see hidesFormBar). If that doesn't take, as on a future iOS, the
        // bar stays: the view still stops above the keyboard and that bar, and the page is told the bar is there.
        let barHidden = WebController.hidesFormBar && removeFormAccessoryBar(from: view)
        // iOS 26 floats that bar over the page instead of above it, so the page leaves room when it shows.
        var floatingBar = false
        if #available(iOS 26, *) { floatingBar = !barHidden }
        let platform = "window.folioPlatform = 'ios'; window.folioBioName = '\(name)'; window.folioFloatingKeyboardBar = \(floatingBar);"
        config.userContentController.addUserScript(WKUserScript(source: platform, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        super.init()
        #if DEBUG || ALCOVE_PERSONAL_GARMIN
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioGarmin")
        #endif

        for handler in ["folioStore", "folioSave", "folioBio", "folioDevice", "folioUpdate", "folioSync", "folioShare", "folioSend", "folioFetch", "folioOura"] {
            config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: handler)
        }
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        webView.allowsLinkPreview = false
        webView.isOpaque = false
        webView.backgroundColor = .systemBackground
        sync.onStatusChange = { [weak self] in
            self?.webView.evaluateJavaScript("void window.folioSyncStatusChanged?.()", completionHandler: nil)
        }
        sync.onRemoteChange = { [weak self] ids, keyringChanged, conflicts in
            guard let self = self else { return }
            // Passed as arguments, never pasted into the script, so record text can't change what runs.
            self.webView.callAsyncJavaScript("if (window.folioSyncChanged) { await window.folioSyncChanged(ids, keyChanged, others); } return true;",
                                             arguments: ["ids": ids, "keyChanged": keyringChanged, "others": conflicts],
                                             in: nil, in: .page, completionHandler: nil)
        }
        #if DEBUG
        // In builds run from Xcode: Safari on the Mac > Develop > (your iPhone) shows this page.
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif
    }

    func load() {
        webView.load(URLRequest(url: WebController.startURL))
    }

    /// Alcove is back on screen: the page locks if it was away longer than the lock setting, or offers Face ID.
    func wake() {
        webView.evaluateJavaScript("window.folioWake && window.folioWake()", completionHandler: nil)
        sync.syncSoon(after: 0.5)
    }

    // MARK: Updates

    /// Checks shortly after launch, then every few hours while Alcove is open, if updates are on.
    func startUpdateChecks() {
        updateTimer?.invalidate()
        updateTimer = Timer.scheduledTimer(withTimeInterval: 15 * 60, repeats: true) { [weak self] _ in self?.autoCheck() }
        DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak self] in self?.autoCheck() }
    }

    private func autoCheck() {
        guard updater.due else { return }
        Task { @MainActor in
            let outcome = await updater.check()
            switch outcome {
            case .ready(let version):
                notifyPage("folioUpdateReady", version)
            case .needsNewApp(let version):
                let key = "newAppNotice"
                if UserDefaults.standard.integer(forKey: key) != version {
                    UserDefaults.standard.set(version, forKey: key)
                    notifyPage("folioUpdateNeedsApp", version)
                }
            default:
                break
            }
        }
    }

    private func notifyPage(_ function: String, _ version: Int) {
        webView.evaluateJavaScript("window.\(function) && window.\(function)(\(version))", completionHandler: nil)
    }

    /// Saves the open note, swaps in the staged update and reloads (Alcove opens on the lock screen).
    func installUpdate() {
        flush { [weak self] in
            guard let self = self else { return }
            self.files.root = self.updater.applyNow()
            self.load()
        }
    }

    private func update(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        func state() -> [String: Any] {
            ["version": updater.servingVersion, "ready": updater.readyVersion.map { $0 as Any } ?? NSNull(),
             "auto": updater.automatic, "configured": updater.configured, "shell": Updater.shellVersion]
        }
        switch body["op"] as? String ?? "" {
        case "status":
            reply(state(), nil)
        case "setAuto":
            updater.automatic = body["on"] as? Bool ?? true
            reply(state(), nil)
        case "check":
            Task { @MainActor in
                var result = state()
                switch await updater.check() {
                case .upToDate(let v): result["result"] = "current"; result["version"] = v
                case .ready(let v): result["result"] = "ready"; result["ready"] = v
                case .needsNewApp(let v): result["result"] = "newapp"; result["available"] = v
                case .notConfigured: result["result"] = "off"
                case .failed(let message): result["result"] = "error"; result["message"] = message
                }
                reply(result, nil)
            }
        case "install":
            reply(true, nil)
            DispatchQueue.main.async { [weak self] in self?.installUpdate() }
        case "openRepo":
            if updater.configured, let url = URL(string: "https://github.com/\(Updater.repository)") { UIApplication.shared.open(url) }
            reply(true, nil)
        default:
            reply(nil, "Unknown update call")
        }
    }

    /// Asks the page to save the note being edited, then calls done (after 3 seconds at most).
    func flush(then done: @escaping () -> Void) {
        var finished = false
        let finish = {
            if finished { return }
            finished = true
            done()
        }
        webView.callAsyncJavaScript("if (window.folioFlush) { await window.folioFlush(); } return true;", arguments: [:], in: nil, in: .page) { _ in finish() }
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { finish() }
    }

    /// Saves the open note and, when sync is on, sends the last changes to the sync folder (5 seconds at most).
    func flushAndSync(then done: @escaping () -> Void) {
        flush { [weak self] in
            guard let self = self, self.sync.isOn else { done(); return }
            var finished = false
            let finish = {
                if finished { return }
                finished = true
                done()
            }
            self.sync.syncNow { _ in finish() }
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) { finish() }
        }
    }

    // MARK: Messages from the page

    #if DEBUG || ALCOVE_PERSONAL_GARMIN
    @MainActor private lazy var garmin = Garmin()
    #endif

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        // Only Alcove's own page may use the database or the Files app.
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == WebController.scheme else {
            replyHandler(nil, "Not allowed")
            return
        }
        guard let body = message.body as? [String: Any] else {
            replyHandler(nil, "Unreadable message")
            return
        }
        switch message.name {
        case "folioStore": store(body, replyHandler)
        case "folioSave": save(body, replyHandler)
        case "folioBio": biometric(body, replyHandler)
        #if DEBUG || ALCOVE_PERSONAL_GARMIN
        case "folioGarmin": garmin.handle(body, window: webView.window, reply: replyHandler)
        #endif
        case "folioDevice": deviceCall(body, replyHandler)
        case "folioUpdate": update(body, replyHandler)
        case "folioSync": syncCall(body, replyHandler)
        case "folioShare": shareCall(body, replyHandler)
        case "folioSend": send(body, replyHandler)
        case "folioOura": oura.handle(body, window: webView.window, reply: replyHandler)
        case "folioFetch": fetchPicture(body, replyHandler)
        default: replyHandler(nil, "Unknown message")
        }
    }

    /// Downloads one linked picture the person asked for (see PictureFetcher.swift).
    private func fetchPicture(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        pictures.fetch(body["url"] as? String ?? "") { result in
            switch result {
            case .success(let picture): reply(picture, nil)
            case .failure(let error): reply(nil, error.localizedDescription)
            }
        }
    }

    private func store(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        let op = body["op"] as? String ?? ""
        func string(_ key: String) throws -> String {
            guard let value = body[key] as? String else { throw Database.Failure(message: "Missing \(key)") }
            return value
        }
        do {
            switch op {
            case "getMeta":
                let name = try string("k")
                let value = try name.hasPrefix("cycles-") ? LocalCycleStore.read(name) : database.getMeta(name)
                reply(value.map { $0 as Any } ?? NSNull(), nil)
            case "setMeta":
                let name = try string("k"), value = try string("v")
                if name.hasPrefix("cycles-") { try LocalCycleStore.write(name, value) }
                else { try database.setMeta(name, value) }
                reply(NSNull(), nil)
            case "all":
                reply(try database.allRecords(), nil)
            case "ids":
                reply(try database.recordIDs(), nil)
            case "some":
                // A batch, so a large library is never handed over in one piece (see each() in crypto.js).
                let ids = body["ids"] as? [String] ?? []
                reply(try database.records(ids: ids, limit: 8 * 1024 * 1024).map { $0.map { $0 as Any } ?? NSNull() }, nil)
            case "replaceLocked":
                guard let rows = body["rows"] as? [[String: String]] else {
                    throw Database.Failure(message: "Missing vault records")
                }
                try database.replaceLocked(id: try string("id"), nonce: try string("nonce"), rows: rows)
                reply(true, nil)
            case "put":
                try database.put(id: try string("id"), record: try string("rec"))
                reply(NSNull(), nil)
            case "del":
                try database.delete(id: try string("id"))
                reply(NSNull(), nil)
            #if ALCOVE_CLOUD
            case "stage":
                try database.stage(id: try string("id"), record: try string("rec"))
                reply(NSNull(), nil)
            case "stageClear":
                try database.clearStaged()
                reply(NSNull(), nil)
            #endif
            case "wipe":
                // Stop sync and let a pass that is already running finish first, so it can't write into the erased database.
                sync.turnOff()
                sync.whenIdle { [weak self] in
                    guard let self = self else { return }
                    do {
                        try self.database.wipe()
                        try LocalCycleStore.wipe()
                        reply(NSNull(), nil)
                    } catch {
                        reply(nil, error.localizedDescription)
                    }
                }
            case "reveal":
                // There's no Finder on iPhone; the database lives inside Alcove.
                reply(false, nil)
            default:
                reply(nil, "Unknown store call: \(op)")
            }
        } catch {
            reply(nil, error.localizedDescription)
        }
    }

    private func syncCall(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        switch body["op"] as? String ?? "" {
        case "status":
            reply(sync.status(), nil)
        #if ALCOVE_CLOUD
        case "cloudErase":
            sync.eraseLibrary(body, reply: reply)
        case "cloudForget":
            sync.forgetMissingLibrary(reply: reply)
        case "cloudProbe":
            sync.probeCloud(reply: reply)
        case "cloudRecords":
            sync.recoveryRecords(body, reply: reply)
        case "cloudCommit":
            sync.commitRecovery(body, reply: reply)
        case "cloudHistory":
            sync.cloudHistory(body, reply: reply)
        case "cloudBackup":
            sync.cloudBackup(reply: reply)
        case "cloudEnroll", "cloudRestore", "cloudResume", "cloudJoin":
            sync.connectCloud(body, reply: reply)
        #endif
        case "choose":
            sync.choose(presenter: presenter) { result in
                switch result {
                case .success(let info): reply(info.map { $0 as Any } ?? NSNull(), nil)
                case .failure(let error): reply(nil, error.localizedDescription)
                }
            }
        case "peek":
            sync.peek { result in
                switch result {
                case .success(let records): reply(records, nil)
                case .failure(let error): reply(nil, error.localizedDescription)
                }
            }
        case "start":
            sync.start { [weak self] ok, message in
                guard let self = self else { return }
                if ok { reply(self.sync.status(), nil) } else { reply(nil, message ?? "Sync couldn't start.") }
            }
        case "now":
            sync.syncNow { [weak self] _ in reply(self?.sync.status() ?? [:], nil) }
        case "off":
            sync.turnOff()
            reply(sync.status(), nil)
        case "reveal":
            reply(false, nil)
        default:
            reply(nil, "Unknown sync call")
        }
    }

    private func shareCall(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        let sid = body["sid"] as? String ?? ""
        let answer: (Result<[String: Any]?, Error>) -> Void = { result in
            switch result {
            case .success(let info): reply(info.map { $0 as Any } ?? NSNull(), nil)
            case .failure(let error): reply(nil, error.localizedDescription)
            }
        }
        switch body["op"] as? String ?? "" {
        case "known":
            reply(shared.known(), nil)
        case "create":
            guard !sid.isEmpty, let text = body["text"] as? String else { reply(nil, "Nothing to share"); return }
            shared.create(sid: sid, name: body["name"] as? String ?? "Shared Note", text: text, presenter: presenter, done: answer)
        case "open":
            shared.open(expect: sid.isEmpty ? nil : sid, presenter: presenter, done: answer)
        case "read":
            shared.read(sid: sid, done: answer)
        case "write":
            guard let text = body["text"] as? String else { reply(nil, "Nothing to write"); return }
            shared.write(sid: sid, text: text, done: answer)
        case "forget":
            shared.forget(sid: sid)
            reply(true, nil)
        case "reveal":
            reply(false, nil)
        default:
            reply(nil, "Unknown share call")
        }
    }

    /// The key that opens Alcove without a password (see DeviceKey.swift).
    private func deviceCall(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        switch body["op"] as? String ?? "" {
        case "status":
            reply(device.status(), nil)
        case "save":
            guard let base64 = body["key"] as? String, let key = Data(base64Encoded: base64), key.count == 32 else {
                reply(nil, "Alcove couldn't keep its key: the key was missing.")
                return
            }
            device.save(key: key, presence: body["presence"] as? Bool ?? false, reason: "protect your notes") { result in
                switch result {
                case .success(let on): reply(on, nil)
                case .failure(let error): reply(nil, error.localizedDescription)
                }
            }
        case "load":
            device.load(reason: "open your notes") { result in
                switch result {
                case .success(let key):
                    if let key = key { reply(key.base64EncodedString(), nil) } else { reply(NSNull(), nil) }
                case .failure(let error):
                    reply(nil, error.localizedDescription)
                }
            }
        case "forget":
            device.forget()
            reply(true, nil)
        default:
            reply(nil, "Unknown device key call")
        }
    }

    private func biometric(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        switch body["op"] as? String ?? "" {
        case "status":
            reply(bio.status(), nil)
        case "enable":
            guard let base64 = body["key"] as? String, let key = Data(base64Encoded: base64), key.count == 32 else {
                reply(nil, "\(bio.displayName) couldn't be turned on: the key was missing.")
                return
            }
            bio.enable(key: key) { result in
                switch result {
                case .success(let on): reply(on, nil)
                case .failure(let error): reply(nil, error.localizedDescription)
                }
            }
        case "unlock":
            bio.unlock { result in
                switch result {
                case .success(let key):
                    if let key = key { reply(key.base64EncodedString(), nil) } else { reply(NSNull(), nil) }
                case .failure(let error):
                    reply(nil, error.localizedDescription)
                }
            }
        case "disable":
            bio.disable()
            reply(true, nil)
        default:
            reply(nil, "Unknown unlock call")
        }
    }

    /// Writes an export or backup to a temporary file, then lets the person save it with the Files app.
    /// Send a Copy: shows the share sheet (Messages, Mail, AirDrop…) for a note's text, or for a file the
    /// page made when it gives a name (a web page). Answers true once it was sent, false if not.
    private func send(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        guard let text = body["text"] as? String else {
            reply(nil, "Nothing to send")
            return
        }
        guard let presenter = presenter?.topMost else {
            reply(false, nil)
            return
        }
        var item: Any = text
        if let given = body["name"] as? String {
            var name = given
                .replacingOccurrences(of: "/", with: "-")
                .replacingOccurrences(of: ":", with: "-")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            if name.isEmpty || name.hasPrefix(".") { name = "Alcove note" + name }
            let fm = FileManager.default
            // One folder for copies being sent; the last one's file is cleared out when the next is made.
            let folder = fm.temporaryDirectory.appendingPathComponent("Send", isDirectory: true)
            let file = folder.appendingPathComponent(name)
            do {
                try? fm.removeItem(at: folder)
                try fm.createDirectory(at: folder, withIntermediateDirectories: true)
                try Data(text.utf8).write(to: file, options: .atomic)
            } catch {
                reply(nil, error.localizedDescription)
                return
            }
            item = file
        }
        let sheet = UIActivityViewController(activityItems: [item], applicationActivities: nil)
        var answered = false
        sheet.completionWithItemsHandler = { _, completed, _, _ in
            guard !answered else { return }
            answered = true
            reply(completed, nil)
        }
        if let pop = sheet.popoverPresentationController {
            let b = webView.bounds
            pop.sourceView = webView
            pop.sourceRect = CGRect(x: b.midX, y: b.midY, width: 1, height: 1)
            pop.permittedArrowDirections = []
        }
        presenter.present(sheet, animated: true)
    }

    // A backup or export too large to hold in memory arrives in pieces: begin, any number of writes, then end.
    // The pieces wait in a private temporary folder, which goes away once the file is saved or cancelled.

    private var exportFolder: URL?
    private var exportHandle: FileHandle?

    private func dropExport() {
        try? exportHandle?.close()
        exportHandle = nil
        if let folder = exportFolder { try? FileManager.default.removeItem(at: folder) }
        exportFolder = nil
    }

    private static func exportName(_ value: Any?) -> String {
        let name = (value as? String ?? "")
            .replacingOccurrences(of: "/", with: "-")
            .replacingOccurrences(of: ":", with: "-")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return name.isEmpty || name.hasPrefix(".") ? "Alcove export" + name : name
    }

    /// Returns true when the message was one of these steps.
    private func saveInPieces(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) -> Bool {
        guard let op = body["op"] as? String else { return false }
        do {
            switch op {
            case "begin":
                dropExport()
                let folder = FileManager.default.temporaryDirectory.appendingPathComponent("Export-" + UUID().uuidString, isDirectory: true)
                exportFolder = folder
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
                let file = folder.appendingPathComponent(WebController.exportName(body["name"]))
                try Data().write(to: file, options: .completeFileProtection)
                exportHandle = try FileHandle(forWritingTo: file)
                reply(true, nil)
            case "write":
                guard let handle = exportHandle else { throw Database.Failure(message: "The export was interrupted") }
                let data = (body["text"] as? String).map { Data($0.utf8) } ?? (body["b64"] as? String).flatMap { Data(base64Encoded: $0) }
                guard let bytes = data else { throw Database.Failure(message: "Nothing to save") }
                try handle.write(contentsOf: bytes)
                reply(true, nil)
            case "end":
                guard let handle = exportHandle, let folder = exportFolder else { throw Database.Failure(message: "The export was interrupted") }
                try handle.close()
                exportHandle = nil
                let file = folder.appendingPathComponent(WebController.exportName(body["name"]))
                let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
                Picker.present(picker, from: presenter) { [weak self] urls in
                    self?.dropExport()
                    reply(urls?.isEmpty == false, nil)
                }
            case "cancel":
                dropExport()
                reply(true, nil)
            default:
                reply(nil, "Unknown save call: \(op)")
            }
        } catch {
            dropExport()
            reply(nil, error.localizedDescription)
        }
        return true
    }

    private func save(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        if saveInPieces(body, reply) { return }
        let data: Data
        if let text = body["text"] as? String {
            data = Data(text.utf8)
        } else if let base64 = body["b64"] as? String, let decoded = Data(base64Encoded: base64) {
            data = decoded
        } else {
            reply(nil, "Nothing to save")
            return
        }
        var name = (body["name"] as? String ?? "Alcove export")
            .replacingOccurrences(of: "/", with: "-")
            .replacingOccurrences(of: ":", with: "-")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        if name.isEmpty || name.hasPrefix(".") { name = "Alcove export" + name }
        let fm = FileManager.default
        let folder = fm.temporaryDirectory.appendingPathComponent("Export-" + UUID().uuidString, isDirectory: true)
        let file = folder.appendingPathComponent(name)
        do {
            try fm.createDirectory(at: folder, withIntermediateDirectories: true)
            try data.write(to: file, options: [.atomic, .completeFileProtection])
        } catch {
            reply(nil, error.localizedDescription)
            return
        }
        let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
        Picker.present(picker, from: presenter) { urls in
            try? fm.removeItem(at: folder)
            reply(urls?.isEmpty == false, nil)
        }
    }

    // MARK: Links

    /// Links that would open a new window go to Safari instead.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url, WebController.opensOutside(url) {
            UIApplication.shared.open(url)
        }
        return nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.cancel)
            return
        }
        let scheme = url.scheme?.lowercased() ?? ""
        let mainFrame = navigationAction.targetFrame?.isMainFrame ?? true
        if scheme == WebController.scheme || scheme == "about" || (!mainFrame && (scheme == "blob" || scheme == "data")) {
            decisionHandler(.allow)
            return
        }
        if navigationAction.navigationType == .linkActivated, WebController.opensOutside(url) {
            UIApplication.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    /// If WebKit's page process stops (iPhone can end it while Alcove is in the background), load Alcove again.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        load()
    }

    private static func opensOutside(_ url: URL) -> Bool {
        ["http", "https", "mailto"].contains(url.scheme?.lowercased() ?? "")
    }
}

/// Serves the interface folder at folio://app/…, so the page and its
/// modules load from inside the app with no network.
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    /// The folder being served: the app's own copy, or a verified update (see Updater.swift).
    var root: URL

    init(root: URL) {
        self.root = root.standardizedFileURL
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL

        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            let response = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "text/plain"])!
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(Data("Not found".utf8))
            urlSchemeTask.didFinish()
            return
        }
        let headers = [
            "Content-Type": BundleSchemeHandler.mimeType(for: file.pathExtension),
            "Content-Length": String(data.count),
            "Cache-Control": "no-store",
        ]
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!
        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    private static func mimeType(for ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "wasm": return "application/wasm"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "woff2": return "font/woff2"
        default: return "application/octet-stream"
        }
    }
}

extension WebController {
    /// Hides the arrows-and-checkmark bar that iPhone puts above the keyboard for a web view, so the keyboard looks like
    /// a native app's, with Alcove's own formatting bar and Hide Keyboard button above it. Set to false to turn it off.
    static let hidesFormBar = true
}

/// There's no public API for this bar. This is the same approach as Capacitor's Keyboard plugin
/// (setAccessoryBarVisible(false)), used by many App Store apps, Obsidian's among them: the web view's text view is
/// given a subclass whose inputAccessoryView is nil. It names no private API, only WebKit's view by its class name, and
/// if WebKit changes that view it does nothing and the bar simply shows again.
/// Returns whether the bar is now hidden.
private func removeFormAccessoryBar(from webView: WKWebView) -> Bool {
    guard let content = webView.scrollView.subviews.first(where: { NSStringFromClass(type(of: $0)).hasPrefix("WKContent") }) else { return false }
    let base: AnyClass = type(of: content)
    let name = NSStringFromClass(base) + "_AlcoveNoFormBar"
    var subclass: AnyClass? = NSClassFromString(name)
    if subclass == nil, let made = objc_allocateClassPair(base, name, 0) {
        let none: @convention(block) (AnyObject) -> AnyObject? = { _ in nil }
        class_addMethod(made, #selector(getter: UIResponder.inputAccessoryView), imp_implementationWithBlock(none), "@@:")
        objc_registerClassPair(made)
        subclass = made
    }
    guard let subclass = subclass else { return false }
    object_setClass(content, subclass)
    return content.inputAccessoryView == nil
}
