import AppKit
import UniformTypeIdentifiers

/// Shared notes (Leaflets). A shared note is one small file ("<title>.alcovenote") that the person keeps
/// in an iCloud Drive folder they share with someone else. Both people's Alcove read and write that file.
///
/// The file is JSON. Its note is sealed with a key made from a share code, which the page creates and the
/// person sends separately; this side never sees the code or the key, only the sealed text. The page
/// decides what to write and how to settle edits made in two places at once (see app.js, "shared notes").
///
/// Alcove remembers where each file is with a security-scoped bookmark, kept per Mac in UserDefaults
/// under the note's share id ("sid" in the file).
final class SharedNotes {
    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    static let fileExtension = "alcovenote"
    private static let bookmarksKey = "shareBookmarks"
    private let queue = DispatchQueue(label: "com.curtmac.alcove.share", qos: .userInitiated)
    private let defaults = UserDefaults.standard

    private var bookmarks: [String: Data] {
        get { defaults.dictionary(forKey: SharedNotes.bookmarksKey) as? [String: Data] ?? [:] }
        set { defaults.set(newValue, forKey: SharedNotes.bookmarksKey) }
    }

    /// The share ids this Mac knows where to find.
    func known() -> [String] { Array(bookmarks.keys) }

    // MARK: Panels

    /// Save panel for a new shared note, starting in iCloud Drive. Writes the file and remembers it under sid.
    func create(sid: String, name: String, text: String, window: NSWindow?, done: @escaping (Result<[String: Any]?, Error>) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = SharedNotes.safeName(name) + "." + SharedNotes.fileExtension
        panel.canCreateDirectories = true
        panel.isExtensionHidden = false
        panel.prompt = "Share"
        panel.message = "Save it in an iCloud Drive folder you share with the other person (in Finder: Share > Share Folder)."
        let iCloud = SharedNotes.iCloudDrive()
        if FileManager.default.fileExists(atPath: iCloud.path) { panel.directoryURL = iCloud }
        let finish: (NSApplication.ModalResponse) -> Void = { [weak self] response in
            guard let self = self, response == .OK, let url = panel.url else { done(.success(nil)); return }
            self.queue.async {
                let result = Result { () -> [String: Any]? in
                    try self.writeText(text, to: url)
                    self.remember(sid: sid, url: url)
                    return ["name": url.lastPathComponent, "folder": SyncEngine.displayPath(url.deletingLastPathComponent()), "stamp": SyncEngine.stamp(url)]
                }
                DispatchQueue.main.async { done(result) }
            }
        }
        if let window = window { panel.beginSheetModal(for: window, completionHandler: finish) } else { finish(panel.runModal()) }
    }

    /// Open panel for a shared note someone sent. Returns the file's text; the page checks it and the code.
    /// When sid is given (finding a file again), the file must be that shared note.
    func open(expect sid: String?, window: NSWindow?, done: @escaping (Result<[String: Any]?, Error>) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        if let type = UTType(filenameExtension: SharedNotes.fileExtension) { panel.allowedContentTypes = [type] }
        panel.prompt = "Open"
        panel.message = sid == nil ? "Choose the shared note (a .alcovenote file), usually in a shared iCloud Drive folder."
                                   : "Find this shared note's file again (a .alcovenote file)."
        let iCloud = SharedNotes.iCloudDrive()
        if FileManager.default.fileExists(atPath: iCloud.path) { panel.directoryURL = iCloud }
        let finish: (NSApplication.ModalResponse) -> Void = { [weak self] response in
            guard let self = self, response == .OK, let url = panel.url else { done(.success(nil)); return }
            self.queue.async {
                let result = Result { () -> [String: Any]? in
                    let scoped = url.startAccessingSecurityScopedResource()
                    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                    let text = try self.readText(url)
                    guard let data = text.data(using: .utf8),
                          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                          let fileSid = obj["sid"] as? String, !fileSid.isEmpty else {
                        throw Failure(message: "That file isn't an Alcove shared note.")
                    }
                    if let sid = sid, sid != fileSid { throw Failure(message: "That's a different shared note.") }
                    self.remember(sid: fileSid, url: url)
                    return ["sid": fileSid, "text": text, "name": url.lastPathComponent, "stamp": SyncEngine.stamp(url)]
                }
                DispatchQueue.main.async { done(result) }
            }
        }
        if let window = window { panel.beginSheetModal(for: window, completionHandler: finish) } else { finish(panel.runModal()) }
    }

    // MARK: Reading and writing

    /// The file's text and when it last changed; nil when this Mac doesn't know where the file is or it's gone.
    func read(sid: String, done: @escaping (Result<[String: Any]?, Error>) -> Void) {
        queue.async {
            let result = Result { () -> [String: Any]? in
                guard let url = self.resolve(sid) else { return nil }
                let scoped = url.startAccessingSecurityScopedResource()
                defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                if !SyncEngine.exists(url) { return nil }
                try? FileManager.default.startDownloadingUbiquitousItem(at: url)
                return ["text": try self.readText(url), "stamp": SyncEngine.stamp(url)]
            }
            DispatchQueue.main.async { done(result) }
        }
    }

    func write(sid: String, text: String, done: @escaping (Result<[String: Any]?, Error>) -> Void) {
        queue.async {
            let result = Result { () -> [String: Any]? in
                guard let url = self.resolve(sid) else { return nil }
                let scoped = url.startAccessingSecurityScopedResource()
                defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                try self.writeText(text, to: url)
                return ["stamp": SyncEngine.stamp(url)]
            }
            DispatchQueue.main.async { done(result) }
        }
    }

    func forget(sid: String) {
        var all = bookmarks
        all.removeValue(forKey: sid)
        bookmarks = all
    }

    func reveal(sid: String) -> Bool {
        guard let url = resolve(sid) else { return false }
        let scoped = url.startAccessingSecurityScopedResource()
        NSWorkspace.shared.activateFileViewerSelecting([url])
        if scoped { url.stopAccessingSecurityScopedResource() }
        return true
    }

    // MARK: Helpers

    private func remember(sid: String, url: URL) {
        guard let mark = try? SyncEngine.bookmark(url) else { return }
        var all = bookmarks
        all[sid] = mark
        bookmarks = all
    }

    private func resolve(_ sid: String) -> URL? {
        guard let data = bookmarks[sid] else { return nil }
        var stale = false
        guard let url = try? URL(resolvingBookmarkData: data, options: [.withSecurityScope], relativeTo: nil, bookmarkDataIsStale: &stale) else { return nil }
        if stale {
            // The file moved or was renamed: keep following it.
            let scoped = url.startAccessingSecurityScopedResource()
            remember(sid: sid, url: url)
            if scoped { url.stopAccessingSecurityScopedResource() }
        }
        return url
    }

    private func readText(_ url: URL) throws -> String {
        var coordError: NSError?
        var result: Result<String, Error> = .failure(Failure(message: "Couldn't read \(url.lastPathComponent)"))
        NSFileCoordinator(filePresenter: nil).coordinate(readingItemAt: url, options: [], error: &coordError) { u in
            result = Result {
                let data = try Data(contentsOf: u)
                guard let text = String(data: data, encoding: .utf8) else { throw Failure(message: "\(url.lastPathComponent) isn't an Alcove shared note.") }
                return text
            }
        }
        if let e = coordError { throw e }
        return try result.get()
    }

    private func writeText(_ text: String, to url: URL) throws {
        var coordError: NSError?
        var failure: Error?
        NSFileCoordinator(filePresenter: nil).coordinate(writingItemAt: url, options: .forReplacing, error: &coordError) { u in
            do { try Data(text.utf8).write(to: u, options: .atomic) } catch { failure = error }
        }
        if let e = coordError { throw e }
        if let f = failure { throw f }
    }

    static func iCloudDrive() -> URL {
        URL(fileURLWithPath: SyncEngine.realHome()).appendingPathComponent("Library/Mobile Documents/com~apple~CloudDocs", isDirectory: true)
    }

    static func safeName(_ name: String) -> String {
        let cleaned = name.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-").trimmingCharacters(in: .whitespacesAndNewlines)
        return cleaned.isEmpty ? "Shared Note" : String(cleaned.prefix(80))
    }
}
