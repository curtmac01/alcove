import UIKit
import UniformTypeIdentifiers

/// Shared notes (Leaflets), iPhone version. The same "<title>.alcovenote" files as the Mac app's
/// SharedNotes.swift, kept in an iCloud Drive folder that two people share.
///
/// The file is JSON. Its note is sealed with a key made from a share code, which the page creates and the
/// person sends separately; this side never sees the code or the key, only the sealed text. The page
/// decides what to write and how to settle edits made in two places at once (see app.js, "shared notes").
///
/// iPhone can't save a new file anywhere with a Save panel, so sharing a note asks for the shared
/// folder and writes the file inside it. Alcove remembers where each file is with a bookmark, kept on
/// this phone under the note's share id ("sid" in the file): the folder and the file's name for a
/// note shared from here, or the file itself for one someone else shared.
final class SharedNotes {
    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    static let fileExtension = "alcovenote"
    private static let filesKey = "shareBookmarks"
    private static let foldersKey = "shareFolders"
    private let queue = DispatchQueue(label: "com.curtmac.alcove.share", qos: .userInitiated)
    private let defaults = UserDefaults.standard

    /// sid -> bookmark of the .alcovenote file (opened from the Files app).
    private var files: [String: Data] {
        get { defaults.dictionary(forKey: SharedNotes.filesKey) as? [String: Data] ?? [:] }
        set { defaults.set(newValue, forKey: SharedNotes.filesKey) }
    }

    /// sid -> ["folder": bookmark of the shared folder, "name": the file's name in it] (shared from here).
    private var folders: [String: [String: Any]] {
        get { defaults.dictionary(forKey: SharedNotes.foldersKey) as? [String: [String: Any]] ?? [:] }
        set { defaults.set(newValue, forKey: SharedNotes.foldersKey) }
    }

    /// The share ids this iPhone knows where to find.
    func known() -> [String] { Array(Set(files.keys).union(folders.keys)) }

    // MARK: Pickers

    /// Asks for the shared iCloud Drive folder, writes the new shared note into it and remembers it under sid.
    func create(sid: String, name: String, text: String, presenter: UIViewController?, done: @escaping (Result<[String: Any]?, Error>) -> Void) {
        Picker.present(Picker.folder(), from: presenter) { [weak self] urls in
            guard let self = self, let folder = urls?.first else { done(.success(nil)); return }
            self.queue.async {
                let result = Result { () -> [String: Any]? in
                    let scoped = folder.startAccessingSecurityScopedResource()
                    defer { if scoped { folder.stopAccessingSecurityScopedResource() } }
                    let file = SharedNotes.freeName(SharedNotes.safeName(name), in: folder)
                    try self.writeText(text, to: file)
                    let mark = try SyncEngine.bookmark(folder)
                    var all = self.folders
                    all[sid] = ["folder": mark, "name": file.lastPathComponent]
                    self.folders = all
                    return ["name": file.lastPathComponent, "folder": SyncEngine.displayPath(folder), "stamp": SyncEngine.stamp(file)]
                }
                DispatchQueue.main.async { done(result) }
            }
        }
    }

    /// Files app picker for a shared note someone sent. Returns the file's text; the page checks it and the code.
    /// When sid is given (finding a file again), the file must be that shared note.
    func open(expect sid: String?, presenter: UIViewController?, done: @escaping (Result<[String: Any]?, Error>) -> Void) {
        var types: [UTType] = [.data]
        if let type = UTType(filenameExtension: SharedNotes.fileExtension) { types.insert(type, at: 0) }
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: false)
        picker.allowsMultipleSelection = false
        Picker.present(picker, from: presenter) { [weak self] urls in
            guard let self = self, let url = urls?.first else { done(.success(nil)); return }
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
                    let mark = try SyncEngine.bookmark(url)
                    var all = self.files
                    all[fileSid] = mark
                    self.files = all
                    var dirs = self.folders
                    dirs.removeValue(forKey: fileSid)
                    self.folders = dirs
                    return ["sid": fileSid, "text": text, "name": url.lastPathComponent, "stamp": SyncEngine.stamp(url)]
                }
                DispatchQueue.main.async { done(result) }
            }
        }
    }

    // MARK: Reading and writing

    /// The file's text and when it last changed; nil when this iPhone doesn't know where the file is or it's gone.
    func read(sid: String, done: @escaping (Result<[String: Any]?, Error>) -> Void) {
        queue.async {
            let result = Result { () -> [String: Any]? in
                guard let place = self.resolve(sid) else { return nil }
                let scoped = place.scope.startAccessingSecurityScopedResource()
                defer { if scoped { place.scope.stopAccessingSecurityScopedResource() } }
                if !SyncEngine.exists(place.file) { return nil }
                try? FileManager.default.startDownloadingUbiquitousItem(at: place.file)
                return ["text": try self.readText(place.file), "stamp": SyncEngine.stamp(place.file)]
            }
            DispatchQueue.main.async { done(result) }
        }
    }

    func write(sid: String, text: String, done: @escaping (Result<[String: Any]?, Error>) -> Void) {
        queue.async {
            let result = Result { () -> [String: Any]? in
                guard let place = self.resolve(sid) else { return nil }
                let scoped = place.scope.startAccessingSecurityScopedResource()
                defer { if scoped { place.scope.stopAccessingSecurityScopedResource() } }
                try self.writeText(text, to: place.file)
                return ["stamp": SyncEngine.stamp(place.file)]
            }
            DispatchQueue.main.async { done(result) }
        }
    }

    func forget(sid: String) {
        var all = files
        all.removeValue(forKey: sid)
        files = all
        var dirs = folders
        dirs.removeValue(forKey: sid)
        folders = dirs
    }

    // MARK: Helpers

    /// Where a shared note is: the URL to ask permission for (the file, or its folder) and the file itself.
    private func resolve(_ sid: String) -> (scope: URL, file: URL)? {
        if let entry = folders[sid], let data = entry["folder"] as? Data, let name = entry["name"] as? String,
           let folder = SharedNotes.resolveBookmark(data, refresh: { fresh in
               var dirs = self.folders
               dirs[sid] = ["folder": fresh, "name": name]
               self.folders = dirs
           }) {
            return (folder, folder.appendingPathComponent(name))
        }
        if let data = files[sid], let file = SharedNotes.resolveBookmark(data, refresh: { fresh in
            var all = self.files
            all[sid] = fresh
            self.files = all
        }) {
            return (file, file)
        }
        return nil
    }

    private static func resolveBookmark(_ data: Data, refresh: (Data) -> Void) -> URL? {
        var stale = false
        guard let url = try? URL(resolvingBookmarkData: data, options: [], relativeTo: nil, bookmarkDataIsStale: &stale) else { return nil }
        if stale {
            // It moved or was renamed: keep following it.
            let scoped = url.startAccessingSecurityScopedResource()
            if let fresh = try? SyncEngine.bookmark(url) { refresh(fresh) }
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

    /// "<name>.alcovenote", or "<name> 2.alcovenote" and so on when that name is taken in the folder.
    private static func freeName(_ name: String, in folder: URL) -> URL {
        var file = folder.appendingPathComponent(name + "." + fileExtension)
        var n = 2
        while SyncEngine.exists(file) && n < 100 {
            file = folder.appendingPathComponent("\(name) \(n)." + fileExtension)
            n += 1
        }
        return file
    }

    static func safeName(_ name: String) -> String {
        let cleaned = name.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-").trimmingCharacters(in: .whitespacesAndNewlines)
        return cleaned.isEmpty ? "Shared Note" : String(cleaned.prefix(80))
    }
}
