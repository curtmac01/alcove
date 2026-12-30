import AppKit

@main
final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    static func main() {
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        app.run()
    }

    private var window: NSWindow?
    private var web: WebController?
    private let dragStrip = DragStrip()
    private lazy var appUpdates = AppUpdates()
    private var quitting = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        let database: Database
        do {
            database = try Database.openDefault()
        } catch {
            let alert = NSAlert()
            alert.messageText = "Alcove couldn't open its database"
            alert.informativeText = error.localizedDescription
            alert.runModal()
            NSApp.terminate(nil)
            return
        }
        let web = WebController(database: database)
        self.web = web
        web.appUpdates = appUpdates
        NSApp.mainMenu = buildMenu()

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1240, height: 800),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false)
        window.title = "Alcove"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.isReleasedWhenClosed = false
        window.tabbingMode = .disallowed
        window.minSize = NSSize(width: 760, height: 500)
        window.delegate = self

        // The page fills the window; a clear 28-point strip on top lets you drag the window
        // by its title bar area (the page leaves that space empty in the Mac app).
        let content = NSView()
        web.webView.translatesAutoresizingMaskIntoConstraints = false
        dragStrip.translatesAutoresizingMaskIntoConstraints = false
        content.addSubview(web.webView)
        content.addSubview(dragStrip)
        NSLayoutConstraint.activate([
            web.webView.topAnchor.constraint(equalTo: content.topAnchor),
            web.webView.bottomAnchor.constraint(equalTo: content.bottomAnchor),
            web.webView.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            web.webView.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            dragStrip.topAnchor.constraint(equalTo: content.topAnchor),
            dragStrip.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            dragStrip.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            dragStrip.heightAnchor.constraint(equalToConstant: 28),
        ])
        window.contentView = content
        window.center()
        window.setFrameAutosaveName("AlcoveMainWindow")
        self.window = window

        web.load()
        web.startUpdateChecks()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    /// Lets the page save the note you're typing in, and sync send it, before Alcove quits.
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard let web = web, !quitting else { return .terminateNow }
        quitting = true
        web.flushAndSync { NSApp.reply(toApplicationShouldTerminate: true) }
        return .terminateLater
    }

    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool {
        true
    }

    // MARK: Full screen

    func windowDidEnterFullScreen(_ notification: Notification) {
        dragStrip.isHidden = true
        web?.setFullScreen(true)
    }

    func windowDidExitFullScreen(_ notification: Notification) {
        dragStrip.isHidden = false
        web?.setFullScreen(false)
    }

    // MARK: Menu bar

    @objc private func runCommand(_ sender: NSMenuItem) {
        guard let id = sender.representedObject as? String else { return }
        web?.run(id)
    }

    @objc private func checkForUpdates(_ sender: Any?) {
        web?.checkForUpdatesFromMenu()
    }

    private func checkUpdates() -> NSMenuItem {
        let item = NSMenuItem(title: "Check for Updates…", action: #selector(checkForUpdates(_:)), keyEquivalent: "")
        item.target = self
        return item
    }

    @objc private func showAbout(_ sender: Any?) {
        let credits = NSAttributedString(
            string: "Your private place to think.",
            attributes: [.font: NSFont.systemFont(ofSize: 11), .foregroundColor: NSColor.secondaryLabelColor])
        NSApp.orderFrontStandardAboutPanel(options: [.credits: credits])
    }

    /// A menu item that runs one of Alcove's own commands in the page.
    /// Shortcuts the page already handles (⌘N, ⌘K, ⌘O, ⌘L, ⌘F, ⌘,) are shown here too;
    /// the page takes them first, so they never run twice.
    private func command(_ title: String, _ id: String, key: String = "", _ modifiers: NSEvent.ModifierFlags = .command) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: #selector(runCommand(_:)), keyEquivalent: key)
        item.keyEquivalentModifierMask = modifiers
        item.representedObject = id
        item.target = self
        return item
    }

    /// A standard menu item handled by AppKit or the text you're editing.
    private func system(_ title: String, _ action: Selector?, key: String = "", _ modifiers: NSEvent.ModifierFlags = .command) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
        item.keyEquivalentModifierMask = modifiers
        return item
    }

    private func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenuItem {
        let top = NSMenuItem(title: title, action: nil, keyEquivalent: "")
        let menu = NSMenu(title: title)
        items.forEach(menu.addItem)
        top.submenu = menu
        return top
    }

    private func buildMenu() -> NSMenu {
        let main = NSMenu()

        let about = NSMenuItem(title: "About Alcove", action: #selector(showAbout(_:)), keyEquivalent: "")
        about.target = self
        let services = NSMenuItem(title: "Services", action: nil, keyEquivalent: "")
        services.submenu = NSMenu(title: "Services")
        NSApp.servicesMenu = services.submenu
        main.addItem(menu("Alcove", [
            about,
            checkUpdates(),
            .separator(),
            command("Settings…", "settings", key: ","),
            .separator(),
            command("Lock Alcove", "lock", key: "l"),
            command("Lock Vault Now", "lockvault"),
            .separator(),
            services,
            .separator(),
            system("Hide Alcove", #selector(NSApplication.hide(_:)), key: "h"),
            system("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), key: "h", [.command, .option]),
            system("Show All", #selector(NSApplication.unhideAllApplications(_:))),
            .separator(),
            system("Quit Alcove", #selector(NSApplication.terminate(_:)), key: "q"),
        ]))

        main.addItem(menu("File", [
            command("New Note", "new", key: "n"),
            command("New Note in New Tab", "newtab", key: "t"),
            command("New Notebook", "newnb", key: "n", [.command, .shift]),
            command("New Tag", "newtag"),
            command("New Reminder", "newrem"),
            .separator(),
            command("Quick Open…", "switcher", key: "o"),
            command("Command Palette…", "palette", key: "k"),
            .separator(),
            command("Send a Copy…", "leaflet"),
            command("Export Note as Markdown", "exportmd"),
            command("Export Note as HTML", "exporthtml"),
            .separator(),
            command("Import Notes…", "import"),
            command("Export Encrypted Backup…", "backup"),
            command("Restore Encrypted Backup…", "restore"),
            command("Export All Notes as Markdown…", "exportall"),
            .separator(),
            system("Close Window", #selector(NSWindow.performClose(_:)), key: "w"),
        ]))

        main.addItem(menu("Edit", [
            system("Undo", Selector(("undo:")), key: "z"),
            system("Redo", Selector(("redo:")), key: "z", [.command, .shift]),
            .separator(),
            system("Cut", #selector(NSText.cut(_:)), key: "x"),
            system("Copy", #selector(NSText.copy(_:)), key: "c"),
            system("Paste", #selector(NSText.paste(_:)), key: "v"),
            system("Paste and Match Style", #selector(NSTextView.pasteAsPlainText(_:)), key: "v", [.command, .option, .shift]),
            system("Delete", #selector(NSText.delete(_:))),
            system("Select All", #selector(NSText.selectAll(_:)), key: "a"),
            .separator(),
            command("Search Notes", "search", key: "f"),
            .separator(),
            command("Insert Link to Note…", "link"),
            command("Attach File…", "attach"),
        ]))

        main.addItem(menu("Note", [
            command("Rename Note", "rename"),
            command("Duplicate Note", "dup"),
            command("Pin or Unpin Note", "pin"),
            command("Show Version History…", "history"),
            command("Show Linked Mentions", "backlinks"),
            command("Copy Note as Markdown", "copymd"),
            command("Lock Note in Vault", "locknote"),
            command("Remove Lock from Note", "unlocknote"),
            .separator(),
            command("Move Note to Trash", "trash"),
            command("Empty Trash", "emptytrash"),
        ]))

        main.addItem(menu("Go", [
            command("Homepage", "go-home"),
            command("Templates", "go-templates"),
            .separator(),
            command("Today's Daily Note", "today", key: "d"),
            command("Yesterday's Daily Note", "yesterday"),
            command("Tomorrow's Daily Note", "tomorrow"),
            command("This Week's Note", "week"),
            command("This Month's Note", "month"),
            command("This Quarter's Note", "quarter"),
            command("This Year's Note", "year"),
            .separator(),
            command("Next Tab", "nexttab", key: "]", [.command, .shift]),
            command("Previous Tab", "prevtab", key: "[", [.command, .shift]),
            command("Close Tab", "closetab"),
        ]))

        main.addItem(menu("View", [
            command("Toggle Focus", "focus-mode", key: "f", [.command, .shift]),
            command("Standard Layout", "layout-standard"),
            command("Compact Layout", "layout-compact"),
            command("Focus Layout", "layout-focus"),
            .separator(),
            command("Show or Hide Calendar", "cal", key: "c", [.command, .option]),
            .separator(),
            command("Use Light Mode", "mode-light"),
            command("Use Dark Mode", "mode-dark"),
            command("Match System Appearance", "mode-system"),
            .separator(),
            system("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), key: "f", [.command, .control]),
        ]))

        let windowMenu = menu("Window", [
            system("Minimize", #selector(NSWindow.performMiniaturize(_:)), key: "m"),
            system("Zoom", #selector(NSWindow.performZoom(_:))),
            .separator(),
            system("Bring All to Front", #selector(NSApplication.arrangeInFront(_:))),
        ])
        main.addItem(windowMenu)
        NSApp.windowsMenu = windowMenu.submenu

        let helpMenu = menu("Help", [
            command("Keyboard Shortcuts", "keys"),
        ])
        main.addItem(helpMenu)
        NSApp.helpMenu = helpMenu.submenu

        return main
    }
}

/// The clear strip across the top of the window: drag to move, double-click to zoom
/// (or minimize, following System Settings > Desktop & Dock).
final class DragStrip: NSView {
    override var mouseDownCanMoveWindow: Bool { true }

    override func mouseDown(with event: NSEvent) {
        guard let window = window else { return }
        if event.clickCount == 2 {
            switch UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") {
            case "Minimize": window.performMiniaturize(nil)
            case "None": break
            default: window.performZoom(nil)
            }
            return
        }
        window.performDrag(with: event)
    }
}
