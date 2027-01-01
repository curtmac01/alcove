import AppKit
import WebKit

/// Hosts Alcove's interface (the files in the bundle's "web" folder) and answers
/// the page's native calls:
///   folioStore  reads and writes sealed records in the SQLite database
///   folioSave   shows a Save panel and writes an export or backup to disk
///   folioBio    Touch ID unlock (see TouchIDUnlock.swift)
///   folioDevice the key that opens Alcove without a password (see DeviceKey.swift)
///   folioUpdate checks GitHub for a newer interface (see Updater.swift)
///   folioSync   iCloud Drive sync: picks the folder, starts and stops it (see SyncEngine.swift)
///   folioShare  retired shared notes (Leaflets): only read once more and forgotten (see SharedNotes.swift)
///   folioSend   Send a Copy: the share sheet for a note's text or a web page file
///   folioFetch  downloads a picture a note links to, when asked (see PictureFetcher.swift)
final class WebController: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply, NSSharingServicePickerDelegate {
    static let scheme = "folio"
    static let startURL = URL(string: "folio://app/index.html")!

    let webView: WKWebView
    private let database: Database
    private let files: BundleSchemeHandler
    private let touchID = TouchIDUnlock()
    private let device = DeviceKey()
    let updater: Updater
    /// Whole-app updates (Sparkle). Set by AppDelegate.
    var appUpdates: AppUpdates? {
        didSet { appUpdates?.automatic = updater.automatic }
    }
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
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        #if DEBUG || ALCOVE_PERSONAL_GARMIN
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioGarmin")
        #endif

        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioKeys")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioStore")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioSave")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioBio")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioDevice")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioUpdate")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioSync")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioShare")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioSend")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioOura")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "folioFetch")
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        webView.allowsMagnification = false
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
        // In builds run from Xcode: right-click > Inspect Element, or Safari's Develop menu.
        if #available(macOS 13.3, *) { webView.isInspectable = true }
        #endif
    }

    func load() {
        webView.load(URLRequest(url: WebController.startURL))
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
                // This version needs a new Alcove app: Sparkle offers it in its own window.
                if let appUpdates = self.appUpdates { appUpdates.checkInBackground(); return }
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

    /// Alcove > Check for Updates…: a newer copy of the pages first (it only needs a reload), then a new Alcove app.
    func checkForUpdatesFromMenu() {
        Task { @MainActor in
            let outcome = await updater.check()
            if let appUpdates = appUpdates {
                if case .ready = outcome {} else { appUpdates.checkNow(); return }
            }
            let alert = NSAlert()
            switch outcome {
            case .upToDate(let version):
                alert.messageText = "Alcove is up to date"
                alert.informativeText = "You have version \(version)."
            case .ready(let version):
                alert.messageText = "Version \(version) is ready"
                alert.informativeText = "Reload now to start using it. Alcove will save your note and ask you to unlock again. Otherwise it loads the next time you open Alcove."
                alert.addButton(withTitle: "Reload Now")
                alert.addButton(withTitle: "Later")
            case .needsNewApp(let version):
                alert.messageText = "Version \(version) needs a new download"
                alert.informativeText = "This update changes the Mac side of Alcove, so it can't install itself. Download the new project from GitHub and build it in Xcode as before. Your notes stay where they are."
                alert.addButton(withTitle: "Open GitHub")
                alert.addButton(withTitle: "Later")
            case .notConfigured:
                alert.messageText = "Updates aren't set up"
                alert.informativeText = "This copy of Alcove wasn't built with an update address."
            case .failed(let message):
                alert.messageText = "Couldn't check for updates"
                alert.informativeText = message
            }
            let respond: (NSApplication.ModalResponse) -> Void = { [weak self] response in
                guard let self = self, response == .alertFirstButtonReturn else { return }
                if case .ready = outcome { self.installUpdate() }
                if case .needsNewApp = outcome, let url = URL(string: "https://github.com/\(Updater.repository)") { NSWorkspace.shared.open(url) }
            }
            if let window = webView.window { alert.beginSheetModal(for: window, completionHandler: respond) } else { respond(alert.runModal()) }
        }
    }

    private func update(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        func state() -> [String: Any] {
            ["version": updater.servingVersion, "ready": updater.readyVersion.map { $0 as Any } ?? NSNull(),
             "auto": updater.automatic, "configured": updater.configured, "shell": Updater.shellVersion,
             "appUpdates": appUpdates != nil]
        }
        switch body["op"] as? String ?? "" {
        case "status":
            reply(state(), nil)
        case "setAuto":
            updater.automatic = body["on"] as? Bool ?? true
            appUpdates?.automatic = updater.automatic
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
        case "checkApp":
            appUpdates?.checkNow()
            reply(appUpdates != nil, nil)
        case "openRepo":
            if let appUpdates = appUpdates { appUpdates.checkNow(); reply(true, nil); return }
            if updater.configured, let url = URL(string: "https://github.com/\(Updater.repository)") { NSWorkspace.shared.open(url) }
            reply(true, nil)
        default:
            reply(nil, "Unknown update call")
        }
    }

    /// Runs one of the page's commands (the ids in commandList() in app.js).
    func run(_ command: String) {
        guard let data = try? JSONEncoder().encode(command), let literal = String(data: data, encoding: .utf8) else { return }
        webView.evaluateJavaScript("window.folioRun && window.folioRun(\(literal))", completionHandler: nil)
    }

    func setFullScreen(_ on: Bool) {
        webView.evaluateJavaScript("document.documentElement.classList.toggle('fullscreen', \(on ? "true" : "false"))", completionHandler: nil)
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
        // Only Alcove's own page may use the database or the Save panel.
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == WebController.scheme else {
            replyHandler(nil, "Not allowed")
            return
        }
        guard let body = message.body as? [String: Any] else {
            replyHandler(nil, "Unreadable message")
            return
        }
        switch message.name {
        case "folioKeys":
            // Update only Alcove commands. Leave standard macOS editing and window shortcuts alone.
            for menu in NSApp.mainMenu?.items ?? [] {
                for item in menu.submenu?.items ?? [] {
                    guard let id = item.representedObject as? String, item.target is AppDelegate else { continue }
                    let chord = body[id] as? String ?? ""
                    var mask: NSEvent.ModifierFlags = [.command]
                    if chord.contains("⇧") { mask.insert(.shift) }
                    if chord.contains("⌥") { mask.insert(.option) }
                    if chord.contains("⌃") { mask.insert(.control) }
                    item.keyEquivalent = chord.contains("⌘") ? String(chord.suffix(1)).lowercased() : ""
                    item.keyEquivalentModifierMask = mask
                }
            }
            replyHandler(NSNull(), nil)
        case "folioStore": store(body, replyHandler)
        case "folioSave": save(body, replyHandler)
        case "folioBio": touch(body, replyHandler)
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
                NSWorkspace.shared.activateFileViewerSelecting([database.url])
                reply(true, nil)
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
            sync.choose(window: webView.window) { result in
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
            sync.reveal()
            reply(true, nil)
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
            shared.create(sid: sid, name: body["name"] as? String ?? "Shared Note", text: text, window: webView.window, done: answer)
        case "open":
            shared.open(expect: sid.isEmpty ? nil : sid, window: webView.window, done: answer)
        case "read":
            shared.read(sid: sid, done: answer)
        case "write":
            guard let text = body["text"] as? String else { reply(nil, "Nothing to write"); return }
            shared.write(sid: sid, text: text, done: answer)
        case "forget":
            shared.forget(sid: sid)
            reply(true, nil)
        case "reveal":
            reply(shared.reveal(sid: sid), nil)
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

    private func touch(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        switch body["op"] as? String ?? "" {
        case "status":
            reply(touchID.status(), nil)
        case "enable":
            guard let base64 = body["key"] as? String, let key = Data(base64Encoded: base64), key.count == 32 else {
                reply(nil, "Touch ID couldn't be turned on: the key was missing.")
                return
            }
            touchID.enable(key: key) { result in
                switch result {
                case .success(let on): reply(on, nil)
                case .failure(let error): reply(nil, error.localizedDescription)
                }
            }
        case "unlock":
            touchID.unlock { result in
                switch result {
                case .success(let key):
                    if let key = key { reply(key.base64EncodedString(), nil) } else { reply(NSNull(), nil) }
                case .failure(let error):
                    reply(nil, error.localizedDescription)
                }
            }
        case "disable":
            touchID.disable()
            reply(true, nil)
        default:
            reply(nil, "Unknown Touch ID call")
        }
    }

    /// The page's answer for the share sheet that is open, if any.
    private var sendReply: ((Any?, String?) -> Void)?

    /// Send a Copy: shows the share sheet (Messages, Mail, AirDrop…) for a note's text, or for a file the
    /// page made when it gives a name (a web page). Answers true once something was picked, false if not.
    private func send(_ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        guard let text = body["text"] as? String else {
            reply(nil, "Nothing to send")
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
        sendReply?(false, nil)
        sendReply = reply
        let picker = NSSharingServicePicker(items: [item])
        picker.delegate = self
        let b = webView.bounds
        picker.show(relativeTo: NSRect(x: b.midX, y: b.midY, width: 1, height: 1), of: webView, preferredEdge: .minY)
    }

    func sharingServicePicker(_ sharingServicePicker: NSSharingServicePicker, didChoose service: NSSharingService?) {
        let reply = sendReply
        sendReply = nil
        reply?(service != nil, nil)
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
                try Data().write(to: file)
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
                let panel = NSSavePanel()
                panel.nameFieldStringValue = file.lastPathComponent
                panel.canCreateDirectories = true
                panel.isExtensionHidden = false
                let finish: (NSApplication.ModalResponse) -> Void = { [weak self] response in
                    defer { self?.dropExport() }
                    guard response == .OK, let url = panel.url else { reply(false, nil); return }
                    do {
                        // Copied beside the destination first, so a failed copy never replaces a good older file.
                        let fm = FileManager.default
                        if fm.fileExists(atPath: url.path) {
                            let staging = try fm.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: url, create: true)
                            defer { try? fm.removeItem(at: staging) }
                            let copy = staging.appendingPathComponent(url.lastPathComponent)
                            try fm.copyItem(at: file, to: copy)
                            _ = try fm.replaceItemAt(url, withItemAt: copy)
                        } else {
                            try fm.copyItem(at: file, to: url)
                        }
                        reply(true, nil)
                    } catch {
                        reply(nil, error.localizedDescription)
                    }
                }
                if let window = webView.window { panel.beginSheetModal(for: window, completionHandler: finish) } else { finish(panel.runModal()) }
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
        let name = (body["name"] as? String ?? "Alcove export")
            .replacingOccurrences(of: "/", with: "-")
            .replacingOccurrences(of: ":", with: "-")

        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        panel.canCreateDirectories = true
        panel.isExtensionHidden = false
        let finish: (NSApplication.ModalResponse) -> Void = { response in
            guard response == .OK, let url = panel.url else {
                reply(false, nil)
                return
            }
            do {
                try data.write(to: url, options: .atomic)
                reply(true, nil)
            } catch {
                reply(nil, error.localizedDescription)
            }
        }
        if let window = webView.window {
            panel.beginSheetModal(for: window, completionHandler: finish)
        } else {
            finish(panel.runModal())
        }
    }

    // MARK: File pickers, links and new windows

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.canChooseFiles = true
        let finish: (NSApplication.ModalResponse) -> Void = { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
        if let window = webView.window {
            panel.beginSheetModal(for: window, completionHandler: finish)
        } else {
            finish(panel.runModal())
        }
    }

    /// Links that would open a new window (target=_blank, ⌘-click) go to the default browser instead.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url, WebController.opensOutside(url) {
            NSWorkspace.shared.open(url)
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
            NSWorkspace.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    /// If WebKit's page process stops, load Alcove again (it opens on the lock screen).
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
