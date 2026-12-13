# Folio for Mac

A native Mac app for Folio. It shows the same Folio interface you've been using, in a proper Mac window with a menu bar. Your notes are kept in an encrypted database file on your Mac.

## What you need

- A Mac running macOS 14 Sonoma or later.
- Xcode, which is free from the Mac App Store. It's a big download.
- You don't need an Apple Developer membership to run Folio on your own Mac.

## Run it

1. Get the project: on [github.com/curtmac01/folio](https://github.com/curtmac01/folio), click the green **Code** button and choose **Download ZIP**, then unzip it. (Or unzip `Folio-mac.zip` if you were sent one.)
2. Double-click `Folio.xcodeproj`. Xcode opens the project.
3. In the bar at the top of Xcode, check that it says **Folio** and **My Mac**.
4. Press **⌘R**, or choose **Product > Run**. Folio builds and opens, starting on the screen where you create your password.

If Xcode stops with a signing message, click **Folio** at the top of the file list on the left. Then open **Signing & Capabilities**, set **Team** to **None** and **Signing Certificate** to **Sign to Run Locally**, and press ⌘R again. If you add your Apple ID as a team in Xcode's settings, that free Personal Team works too.

If the build stops with a red error, copy the error text and send it to Claude.

### Keep a copy in Applications

After it runs once, choose **Product > Show Build Folder in Finder**. Open **Products > Debug** and drag **Folio.app** to your Applications folder. That copy runs without Xcode.

### Share it with a friend

Zip the **Folio.app** from your Applications folder and send it. The first time your friend opens it, their Mac says it can't check the developer. They click **Done**, open **System Settings > Privacy & Security**, scroll down and click **Open Anyway**. After that it opens normally and updates itself like yours. Their notes are their own, with their own password.

This build is for Macs with Apple silicon (M1 or later), the same kind of Mac it was built on.

## Your notes

- Folio keeps your notes in one SQLite database file. Each note, notebook, tag and setting is encrypted with XChaCha20-Poly1305 before it's saved, using a key that only your password unlocks (Argon2id). The file holds no readable text.
- The file is at `~/Library/Containers/app.folionotes.Folio/Data/Library/Application Support/Folio/folio.sqlite`. **Settings > Data > Storage > Show in Finder** opens that folder.
- The Mac app doesn't share notes with the browser version. To bring notes over, open the browser version and use **Settings > Data > Encrypted Backup > Export**. Then, in the Mac app, use **File > Restore Encrypted Backup…** and enter that backup's password.
- If you forget your password, the notes can't be recovered. Keep a backup somewhere safe.

## Touch ID

Turn it on in **Settings > Security > Unlock with Touch ID**. Folio asks for your fingerprint once to turn it on. After that, the lock screen offers **Unlock with Touch ID**, and Folio asks for it when it opens. Your password always works too.

- In this "Sign to Run Locally" build, a second copy of the key that opens your notes is sealed with a key held in the Mac's Secure Enclave. That key never leaves the chip, works only after a fingerprint, and stops working if the fingerprints on the Mac change. No Keychain item is used, so macOS doesn't ask for your Mac login password, even after a rebuild.
- Once Folio is signed with an Apple developer team, it uses a Keychain item that macOS releases only after a fingerprint instead.
- Builds from before December 13 kept the key in the login keychain, which made macOS ask for your Mac password. The new build stops using it and asks you to turn Touch ID on again. You can delete the old "Folio Touch ID key" in Keychain Access.
- If the fingerprints on your Mac change, Folio turns Touch ID off and asks for your password once.

## What's in the project

| File | What it does |
| --- | --- |
| `Folio/AppDelegate.swift` | Opens the window and builds the menu bar (File, Edit, Note, Go, View, Window, Help) |
| `Folio/WebController.swift` | Shows the interface, loads it from inside the app with no network, and handles Save and Open panels and links |
| `Folio/Database.swift` | The SQLite database the encrypted records are kept in |
| `Folio/TouchIDUnlock.swift` | Unlock with Touch ID |
| `Folio/Updater.swift` | Checks this GitHub repository for a newer, signed interface and installs it |
| `Folio/web/` | Folio's interface: the same files as the browser version, minus the web font |
| `Folio/Folio.entitlements` | Sandbox settings: Folio can only touch files you pick in a Save or Open panel |
| `Folio/Assets.xcassets` | A placeholder app icon |

## Known limits in this first build

- It hasn't been built on a Mac yet, so the first build may need small fixes.
- Automatic updates need this repository to be public, because the app downloads updates without signing in to GitHub.
- Passwords on Leaflets may not work in the Mac window. If they don't, Folio tells you so, and leaflets without a password still work.
- If **File > Restore Encrypted Backup…** or **Import from Notesnook…** doesn't open a file picker, use the buttons in **Settings > Data** instead.
- Copy Note as Markdown may show the text in a box to copy, instead of copying it straight away.
- Sync with iCloud and an iPhone app are planned for later. Both need the Apple Developer membership ($99 a year).
- The interface is the web version in a native window. Rebuilding every screen in SwiftUI is a possible later step.

## Updates

Folio checks this repository for a newer interface when it opens and every six hours after that. You can also choose **Folio > Check for Updates…**, or go to **Settings > General**, where you can also turn automatic checks off.

- **What gets updated:** the files in `Folio/web`, which is almost everything you see. A new version downloads in the background and takes over the next time you open Folio, or right away if you click **Reload Now**. Reloading saves your note and asks you to unlock again.
- **How it stays safe:** every update comes with a list of its files and their fingerprints (SHA-256), signed with a private key that isn't in this repository. The app has the matching public key built in. It throws away any update whose signature or files don't match, so someone who changed this repository couldn't push code into your copy of Folio.
- **What GitHub sees:** only that a copy of Folio downloaded some files. Nothing about you or your notes is sent.
- **When you need a new download:** changes to the Swift files can't arrive this way. When an update needs them, Folio says so; download the project again and build it in Xcode. Your notes stay where they are.

### Publishing an update (for whoever holds the key)

1. Copy the new interface files into `Folio/web/` (leave out the two `fonts.googleapis.com` lines in `index.html`). Commit and push them.
2. Run `FOLIO_SIGNING_KEY=/path/to/update-key.pem node tools/release.mjs <version>` with a version number higher than the last one. Add a second number when the update needs a newer Mac app (it matches `shellVersion` in `Updater.swift`). The manifest points at the commit from step 1.
3. Commit the manifest files and push.
