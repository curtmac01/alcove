# Folio for Mac and iPhone

A native Mac app for Folio, and an iPhone app (see [iPhone app](#iphone-app)). It shows the same Folio interface you've been using, in a proper Mac window with a menu bar. Your notes are kept in an encrypted database file on your Mac.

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

## iCloud Drive sync

Turn it on in **Settings > Data > iCloud Drive Sync > Turn On** and pick a folder in iCloud Drive. Folio makes a folder named `Folio` inside it.

- Each note, notebook, tag and setting goes into that folder as its own small file, still encrypted. iCloud only ever sees ciphertext. Your password file (wrapped with Argon2id, the same as on this Mac) goes there too, so another Mac can open the notes with your password.
- On a second Mac, open Folio and choose **Have notes on another Mac? Use your iCloud Drive folder** (on iPhone: **Have notes on your Mac?**) on the first screen, pick the same folder, and unlock with your usual password.
- If the second Mac already has notes with a different password, turning on sync there offers to combine them. You enter the password from the first Mac, and both Macs use it from then on. Matching notebooks and tags are merged, and the starter notes aren't doubled. Touch ID turns off on that Mac; turn it on again in Settings.
- Folio syncs every 30 seconds, a moment after each change, when it comes to the front, and when it quits. When the same note changes on two Macs, the newer change wins.
- No Apple Developer membership is needed, because you pick the folder yourself. The file layout is meant to be shared with an iPhone app later:

```
Folio/
  folio-sync.json        {"app": "Folio", "format": 1}
  keyring.json           {"t": <ms>, "v": "<wrapped keyring>"}
  records/<hex id>.json  {"id", "t", "rec": "<sealed record>"} or {"id", "t", "del": true}
```

## Shared notes (Leaflets)

A leaflet is one note that you and one other person can both edit. It travels as a small encrypted file in an iCloud Drive folder you share with them.

1. Open the note and choose **Share Note…** (share button, More menu, or **File > Share Note…**). Pick a folder in iCloud Drive and Folio saves the note there as `<title>.folionote`.
2. In Finder, share that folder with the other person (**Share > Share Folder…**). Folio shows a 20-character share code; send it to them separately, for example by text.
3. They choose **File > Open Shared Note…** in Folio (or **+** in Leaflets), pick the file and enter the code. The note appears in their Folio.

- The note in the file is sealed with XChaCha20-Poly1305 under its own key, made with Argon2id from the share code and the file's salt. iCloud and anyone else who can see the folder sees only ciphertext. Each Mac keeps the key inside its own encrypted notes, so the code is needed once.
- Folio checks the file every 20 seconds, when you open the note, and a moment after each change.
- Each save writes a new revision along with the revision it was based on. If you both change the note before seeing each other's change, Folio shows **See Theirs / Use Theirs / Keep Both / Keep Mine** above the note instead of merging. Keep Both saves their version as a separate note.
- **Stop Sharing** (right-click it in Leaflets) keeps your copy and stops this Mac from syncing it. The file stays in the folder, so the other person keeps the last version; stop sharing the folder or delete the file to cut them off.
- Pictures and attached files stay on your Mac. Locked vault notes can't be shared. Both people need a Mac and iCloud Drive for now.
- **Export as Web Page…** still makes a one-time web page copy of a note, with an optional password and expiry date.

## Touch ID

Turn it on in **Settings > Security > Unlock with Touch ID**. Folio asks for your fingerprint once to turn it on. After that, the lock screen offers **Unlock with Touch ID**, and Folio asks for it when it opens. Your password always works too.

- In this "Sign to Run Locally" build, a second copy of the key that opens your notes is sealed with a key held in the Mac's Secure Enclave. That key never leaves the chip, works only after a fingerprint, and stops working if the fingerprints on the Mac change. No Keychain item is used, so macOS doesn't ask for your Mac login password, even after a rebuild.
- Once Folio is signed with an Apple developer team, it uses a Keychain item that macOS releases only after a fingerprint instead.
- Builds from before December 13 kept the key in the login keychain, which made macOS ask for your Mac password. The new build stops using it and asks you to turn Touch ID on again. You can delete the old "Folio Touch ID key" in Keychain Access.
- If the fingerprints on your Mac change, Folio turns Touch ID off and asks for your password once.

## iPhone app

`FolioPhone.xcodeproj` builds Folio for iPhone. It's the same interface, laid out for a phone, with your notes in an encrypted database on the phone and Face ID or Touch ID to unlock. It reads and writes the same iCloud Drive folder as the Mac, so your notes show up on both.

### Put it on your iPhone with a free Apple ID

You need a Mac with Xcode and a cable for your iPhone (iPhone on iOS 16 or later).

1. Open `FolioPhone.xcodeproj` in Xcode.
2. Click the blue **FolioPhone** project at the top of the file list, choose the **FolioPhone** target, then **Signing & Capabilities**. Under **Team**, pick your name (Personal Team). If you don't see it, choose **Add an Account…** and sign in with your Apple ID.
3. If Xcode says the bundle identifier isn't available, change `app.folionotes.FolioPhone` to something only you'd use, such as `com.yourname.folio`.
4. Plug in your iPhone, unlock it and tap **Trust** if it asks. Pick your iPhone in the device menu at the top of Xcode.
5. On the iPhone, turn on **Settings > Privacy & Security > Developer Mode** and restart when asked. (The switch only shows up after the phone has been plugged into Xcode once.)
6. Press **Run** (the ▶ button) in Xcode.
7. The first time, the iPhone won't open the app until you trust it: **Settings > General > VPN & Device Management**, tap your Apple ID under Developer App, then **Trust**. Open Folio again.

To get the notes from your Mac: on the iPhone's first screen choose **Have notes on your Mac? Use your iCloud Drive folder**, pick the `Folio` folder in iCloud Drive, or the folder it sits in, and unlock with your usual password. If you already made notes on the phone, turn sync on in **Settings > Data > iCloud Drive Sync** and choose to combine.

### What the free install allows

- Folio runs on your own iPhone, with every feature: encryption, Face ID, iCloud Drive sync, shared notes, updates.
- After 7 days the app stops opening. Your notes stay on the phone. Plug the phone into the Mac and press **Run** in Xcode again to renew it for another 7 days.
- A free Apple ID can have up to 3 of these apps on one phone at a time.
- You can't send it to friends or use TestFlight. Those need the Apple Developer membership ($99 a year), which also removes the 7-day limit.

Interface updates from this repository reach the iPhone app too, the same way as on the Mac.

## What's in the project

| File | What it does |
| --- | --- |
| `Folio/AppDelegate.swift` | Opens the window and builds the menu bar (File, Edit, Note, Go, View, Window, Help) |
| `Folio/WebController.swift` | Shows the interface, loads it from inside the app with no network, and handles Save and Open panels and links |
| `Folio/Database.swift` | The SQLite database the encrypted records are kept in |
| `Folio/TouchIDUnlock.swift` | Unlock with Touch ID |
| `Folio/SyncEngine.swift` | iCloud Drive sync: one encrypted file per record in a folder you pick |
| `Folio/SharedNotes.swift` | Shared notes: saves, finds and reads each leaflet's file and remembers where it is |
| `Folio/Updater.swift` | Checks this GitHub repository for a newer, signed interface and installs it |
| `Folio/web/` | Folio's interface: the same files as the browser version, minus the web font |
| `Folio/Folio.entitlements` | Sandbox settings: Folio can only touch files and folders you pick in a Save or Open panel, and can remember the sync folder |
| `Folio/Assets.xcassets` | A placeholder app icon |
| `FolioPhone.xcodeproj` | The iPhone app's project. It uses `Folio/Database.swift`, `Folio/Updater.swift` and `Folio/web/` from the Mac app |
| `FolioPhone/App.swift` | Starts the iPhone app, keeps the page above the keyboard, and hides your notes in the app switcher |
| `FolioPhone/WebController.swift` | The iPhone version of the Mac's WebController, with the Files app in place of Save and Open panels |
| `FolioPhone/BiometricUnlock.swift` | Unlock with Face ID or Touch ID |
| `FolioPhone/SyncEngine.swift`, `FolioPhone/SharedNotes.swift` | iCloud Drive sync and shared notes, the same file format as the Mac |

## Known limits in this first build

- It hasn't been built on a Mac yet, so the first build may need small fixes.
- Automatic updates need this repository to be public, because the app downloads updates without signing in to GitHub.
- Passwords on exported web pages may not work in the Mac window. If they don't, Folio tells you so, and pages without a password still work.
- If **File > Restore Encrypted Backup…** or **Import Notes…** doesn't open a file picker, use the buttons in **Settings > Data** instead.
- Copy Note as Markdown may show the text in a box to copy, instead of copying it straight away.
- The iPhone app hasn't been built on an iPhone yet either. With a free Apple ID it has to be renewed from Xcode every 7 days (see [iPhone app](#iphone-app)).
- Sync uses a folder you pick, so it works without the membership. A locked vault note can't be combined from a second Mac; move it out of the vault first.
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
