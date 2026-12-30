import UIKit
import UniformTypeIdentifiers

/// Alcove for iPhone. The same interface as the Mac app (the files in the shared "web" folder), in a
/// full-screen web view, with its records sealed in a SQLite database on the phone (Database.swift,
/// shared with the Mac app). Optional iCloud Drive sync uses the same folder format as the Mac, so
/// both see the same encrypted notes.
@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    private(set) var web: WebController?
    private(set) var startError: String?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        do {
            let database = try Database.openDefault()
            let web = WebController(database: database)
            self.web = web
            web.startUpdateChecks()
        } catch {
            startError = error.localizedDescription
        }
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default", sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var cover: UIView?
    private var background: UIBackgroundTaskIdentifier = .invalid

    private var app: AppDelegate? { UIApplication.shared.delegate as? AppDelegate }

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: windowScene)
        if let web = app?.web {
            window.rootViewController = PhoneViewController(web: web)
        } else {
            window.rootViewController = StartErrorViewController(message: app?.startError ?? "Alcove couldn't open its database.")
        }
        window.makeKeyAndVisible()
        self.window = window
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        hideCover()
        app?.web?.wake()
    }

    /// Covers the notes when Alcove leaves the screen, so the app switcher's picture of it shows nothing.
    func sceneWillResignActive(_ scene: UIScene) {
        showCover()
    }

    /// Saves the open note and sends the last changes to the sync folder before iPhone suspends Alcove.
    func sceneDidEnterBackground(_ scene: UIScene) {
        guard let web = app?.web else { return }
        endBackgroundTask()
        background = UIApplication.shared.beginBackgroundTask(withName: "Save notes") { [weak self] in self?.endBackgroundTask() }
        web.flushAndSync { [weak self] in self?.endBackgroundTask() }
    }

    private func endBackgroundTask() {
        guard background != .invalid else { return }
        UIApplication.shared.endBackgroundTask(background)
        background = .invalid
    }

    private func showCover() {
        guard cover == nil, let window = window else { return }
        let blur = UIVisualEffectView(effect: UIBlurEffect(style: .systemThickMaterial))
        blur.frame = window.bounds
        blur.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        // The folded A, as on the Home Screen, so the app switcher shows Alcove while notes are hidden.
        let logo = UIImageView(image: UIImage(named: "AlcoveMark"))
        logo.contentMode = .scaleAspectFill
        logo.layer.cornerRadius = 15
        logo.layer.cornerCurve = .continuous
        logo.clipsToBounds = true
        logo.translatesAutoresizingMaskIntoConstraints = false
        blur.contentView.addSubview(logo)
        NSLayoutConstraint.activate([
            logo.centerXAnchor.constraint(equalTo: blur.contentView.centerXAnchor),
            logo.centerYAnchor.constraint(equalTo: blur.contentView.centerYAnchor),
            logo.widthAnchor.constraint(equalToConstant: 64),
            logo.heightAnchor.constraint(equalToConstant: 64),
        ])
        window.addSubview(blur)
        cover = blur
    }

    private func hideCover() {
        cover?.removeFromSuperview()
        cover = nil
    }
}

/// Holds the web view full screen. The page draws under the status bar and home indicator itself
/// (with CSS safe-area insets), and the view shrinks above the keyboard so the note stays in sight.
final class PhoneViewController: UIViewController, UIScrollViewDelegate {
    private let web: WebController
    private var bottom: NSLayoutConstraint?

    init(web: WebController) {
        self.web = web
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let webView = web.webView
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        let bottom = webView.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            bottom,
        ])
        self.bottom = bottom
        // The page scrolls its own lists and notes; the web view itself stays put.
        let scroll = webView.scrollView
        scroll.contentInsetAdjustmentBehavior = .never
        scroll.isScrollEnabled = false
        scroll.bounces = false
        scroll.delegate = self
        web.presenter = self
        NotificationCenter.default.addObserver(self, selector: #selector(keyboardChanged(_:)), name: UIResponder.keyboardWillChangeFrameNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(keyboardChanged(_:)), name: UIResponder.keyboardWillHideNotification, object: nil)
        web.load()
    }

    @objc private func keyboardChanged(_ note: Notification) {
        guard let bottom = bottom else { return }
        var overlap: CGFloat = 0
        if note.name != UIResponder.keyboardWillHideNotification,
           let end = (note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue,
           let screen: UICoordinateSpace = view.window?.screen.coordinateSpace {
            let frame = view.convert(end, from: screen)
            overlap = max(0, view.bounds.maxY - frame.minY)
        }
        // Tells the page whether the keyboard is up: the view already stops above it (and above iOS 26's floating
        // arrows bar), so the formatting bar needs no extra room then. With the keyboard down the floating bar can
        // still sit over the bottom of the page, and the page leaves room for it.
        web.webView.evaluateJavaScript("document.documentElement.classList.toggle('kbup', \(overlap > 0))", completionHandler: nil)
        guard bottom.constant != -overlap else { return }
        bottom.constant = -overlap
        let duration = note.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double ?? 0.25
        UIView.animate(withDuration: duration) { self.view.layoutIfNeeded() }
    }

    /// iPhone moves the web view's content to show the caret; the page already keeps it in view.
    func scrollViewDidScroll(_ scrollView: UIScrollView) {
        if scrollView.contentOffset != .zero { scrollView.contentOffset = .zero }
    }

    func viewForZooming(in scrollView: UIScrollView) -> UIView? { nil }
}

final class StartErrorViewController: UIViewController {
    private let message: String
    init(message: String) {
        self.message = message
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError("not used") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let label = UILabel()
        label.text = "Alcove couldn't start.\n\n\(message)"
        label.numberOfLines = 0
        label.textAlignment = .center
        label.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(label)
        NSLayoutConstraint.activate([
            label.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            label.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor),
            label.trailingAnchor.constraint(equalTo: view.layoutMarginsGuide.trailingAnchor),
        ])
    }
}

// MARK: Files app pickers

/// Shows a Files app picker and calls back once with what was picked, or nil when it was cancelled.
enum Picker {
    /// Keeps the delegate alive while its picker is on screen.
    private static var active: Delegate?

    static func present(_ picker: UIDocumentPickerViewController, from presenter: UIViewController?, done: @escaping ([URL]?) -> Void) {
        // One picker at a time: a quick second tap would otherwise replace the first picker's delegate while it is on screen.
        guard active == nil, let presenter = presenter?.topMost else { done(nil); return }
        let delegate = Delegate { urls in
            active = nil
            done(urls)
        }
        active = delegate
        picker.delegate = delegate
        presenter.present(picker, animated: true)
    }

    /// A picker for choosing a folder, such as the iCloud Drive folder Alcove syncs with.
    static func folder() -> UIDocumentPickerViewController {
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.folder], asCopy: false)
        picker.allowsMultipleSelection = false
        return picker
    }

    private final class Delegate: NSObject, UIDocumentPickerDelegate {
        private var done: (([URL]?) -> Void)?
        init(_ done: @escaping ([URL]?) -> Void) { self.done = done }

        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { finish(urls) }
        func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finish(nil) }

        private func finish(_ urls: [URL]?) {
            let call = done
            done = nil
            call?(urls)
        }
    }
}

extension UIViewController {
    /// The controller on top, so a picker can show over a sheet that is already up.
    var topMost: UIViewController { presentedViewController?.topMost ?? self }
}
