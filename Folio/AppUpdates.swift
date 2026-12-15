import AppKit
import Sparkle

/// Updates the whole Alcove app, not just its pages, using Sparkle (https://sparkle-project.org).
///
/// Sparkle reads the list of Mac app versions at updates/appcast.xml in Alcove's GitHub repository
/// (SUFeedURL in Info.plist). Each new version is a zip on the repository's Releases page, and the
/// list carries an Ed25519 signature of that zip made with Alcove's private update key. Sparkle checks
/// it against the public key in Info.plist (SUPublicEDKey) before it installs anything, so a copy that
/// someone else made, or a zip that was changed on the way, is refused. Sparkle then replaces
/// Alcove.app in Applications and opens the new version. Your notes stay in Alcove's database.
///
/// Alcove is sandboxed, so Sparkle installs through its own small helper (SUEnableInstallerLauncherService).
final class AppUpdates: NSObject {
    private let controller: SPUStandardUpdaterController

    override init() {
        controller = SPUStandardUpdaterController(startingUpdater: true, updaterDelegate: nil, userDriverDelegate: nil)
        super.init()
    }

    /// Alcove > Check for Updates…: shows Sparkle's window with the new version, or that Alcove is up to date.
    func checkNow() {
        controller.checkForUpdates(nil)
    }

    /// Looks quietly and only shows a window when there is a new version.
    func checkInBackground() {
        controller.updater.checkForUpdatesInBackground()
    }

    /// Follows the Check Automatically switch in Settings > General.
    var automatic: Bool {
        get { controller.updater.automaticallyChecksForUpdates }
        set { controller.updater.automaticallyChecksForUpdates = newValue }
    }
}
