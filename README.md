<p align="center"><img src="Alcove/Assets.xcassets/AppIcon.appiconset/icon_256x256.png" width="128" height="128" alt="Alcove icon"></p>

<h1 align="center">Alcove</h1>

<p align="center"><b>Your private place to think.</b><br>Encrypted notes for Mac and iPhone.</p>

Alcove is a calm, private notes app built around a daily note. Write today's page, plan with the calendar, keep checklists, link notes together, gather them with tags, and find anything with ⌘K.

## Private by design

- **On your devices.** Your notes live on your Mac and iPhone. There's no account, no server of ours and nothing tracking you.
- **Encrypted as you write.** Every note is sealed before it's saved, so the file on disk reads as noise to anyone but you.
- **Synced through your own iCloud Drive**, still sealed. Apple carries the files but can't read them.
- **Opens with Touch ID or Face ID.** No password to start. Add one when you turn on sync or make a backup, and keep it safe: nobody can reset it.

## Get it on your Mac

1. Download **Alcove.dmg** from the [latest release](https://github.com/curtmac01/alcove/releases/latest).
2. Open it and drag **Alcove** to **Applications**.
3. The first time you open it, macOS says it can't check the app. Click **Done**, then go to **System Settings > Privacy & Security** and click **Open Anyway**.

That step is needed once, because Alcove isn't notarized by Apple. You need macOS 14 or later, on Apple silicon or Intel.

After that, Alcove keeps itself up to date. **Alcove > Check for Updates…** checks right away. Every update is signed, and Alcove refuses any that isn't.

## Get it on your iPhone

The iPhone app is built from this project with Xcode and a free Apple ID:

1. Open `AlcovePhone.xcodeproj`, choose the **AlcovePhone** target, then **Signing & Capabilities**, and pick your Personal Team.
2. Plug in your iPhone, pick it at the top of Xcode and press **Run**.
3. On the iPhone, trust the app in **Settings > General > VPN & Device Management**, and turn on **Developer Mode** if asked.

A free Apple ID install lasts 7 days. Press **Run** again to renew it; your notes stay on the phone.

## Use it on more than one device

On the first device, turn on **Settings > Data > iCloud Drive Sync** and pick a folder. On the next device, choose **I Have Notes on Another Device** on the first screen, pick the same folder and enter your password.

## For developers

| Path | What it is |
| --- | --- |
| `Alcove/web/` | The interface (HTML, CSS, JavaScript), shared by both apps |
| `Alcove/` | The Mac app: window, menus, database, device key, sync, updates |
| `AlcovePhone/` | The iPhone app |
| `tools/` | Signing scripts for updates |
| `updates/` | The signed update feeds the apps read |

To try a change, run `node tools/preview.mjs` and open http://localhost:4173. The interface runs in your browser with its own throwaway storage, so your real notes aren't touched. `node tools/check.mjs` runs quick checks (the JavaScript parses, encryption round-trips, the update feed is signed and matches its commit) in a few seconds, on your own computer, with no GitHub Actions.

Encryption uses libsodium (XChaCha20-Poly1305, Argon2id) and Apple's CryptoKit with the Secure Enclave. Nothing is home-made.

To publish, whoever holds the private update key runs `tools/release.mjs` for an interface update, or starts **Mac app release** on the Actions tab and then signs the feed with `tools/appcast.mjs`. The key is never stored in this repository.
