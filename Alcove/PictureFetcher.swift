import Foundation

/// Downloads one picture a note links to, for an import with "Download online pictures" on or when asked from a menu.
///
/// The page can't reach the internet itself (see the content security policy in index.html). This fetches over
/// HTTPS only, sends no cookies or saved sign-ins, keeps no cache, and hands back nothing but a picture of 10 MB or less.
/// Shared by the Mac and iPhone apps.
final class PictureFetcher: NSObject, URLSessionDataDelegate {
    typealias Done = (Result<[String: Any], Error>) -> Void

    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    static let limit = 10 * 1024 * 1024
    static let types: Set<String> = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "image/bmp"]

    private struct Job { var data = Data(); var mime = ""; var problem: String?; let done: Done }
    /// Used only on the session's delegate queue, which is the main queue.
    private var jobs: [Int: Job] = [:]
    private lazy var session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForRequest = 20
        config.timeoutIntervalForResource = 60
        return URLSession(configuration: config, delegate: self, delegateQueue: .main)
    }()

    /// A public HTTPS address: no other scheme, no sign-in in the address, nothing on this device or the local network.
    static func allowed(_ url: URL?) -> Bool {
        guard let url = url, url.scheme?.lowercased() == "https", url.user == nil, url.password == nil,
              let host = url.host?.lowercased(), host.contains("."), !host.contains(":") else { return false }
        if host.hasSuffix(".local") || host.hasSuffix(".localhost") || host.hasSuffix(".internal") { return false }
        // An address written as numbers rather than a name.
        return host.split(separator: ".").last.map { !$0.allSatisfy(\.isNumber) && !$0.hasPrefix("0x") } ?? false
    }

    /// Call on the main thread. Answers on the main thread.
    func fetch(_ address: String, done: @escaping Done) {
        guard let url = URL(string: address), PictureFetcher.allowed(url) else {
            return done(.failure(Failure(message: "That address can't be downloaded.")))
        }
        var request = URLRequest(url: url)
        request.setValue("image/*", forHTTPHeaderField: "Accept")
        let task = session.dataTask(with: request)
        jobs[task.taskIdentifier] = Job(done: done)
        task.resume()
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(PictureFetcher.allowed(request.url) ? request : nil)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        let mime = response.mimeType?.lowercased() ?? ""
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status != 200 { jobs[dataTask.taskIdentifier]?.problem = "The site answered \(status)." }
        else if !PictureFetcher.types.contains(mime) { jobs[dataTask.taskIdentifier]?.problem = "That isn't a picture." }
        else if response.expectedContentLength > Int64(PictureFetcher.limit) { jobs[dataTask.taskIdentifier]?.problem = "That picture is over 10 MB." }
        jobs[dataTask.taskIdentifier]?.mime = mime
        completionHandler(jobs[dataTask.taskIdentifier]?.problem == nil ? .allow : .cancel)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        let id = dataTask.taskIdentifier
        jobs[id]?.data.append(data)
        if (jobs[id]?.data.count ?? 0) > PictureFetcher.limit {
            jobs[id]?.problem = "That picture is over 10 MB."
            jobs[id]?.data = Data()
            dataTask.cancel()
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let job = jobs.removeValue(forKey: task.taskIdentifier) else { return }
        if let problem = job.problem { return job.done(.failure(Failure(message: problem))) }
        if let error = error { return job.done(.failure(error)) }
        guard !job.data.isEmpty else { return job.done(.failure(Failure(message: "The picture was empty."))) }
        job.done(.success(["mime": job.mime, "data": job.data.base64EncodedString()]))
    }
}
