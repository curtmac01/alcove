# Alcove updates

After the consolidated PR lands, use one branch per change and one PR into main. Retire superseded PRs only after verifying the merge. Keep personal notes off test devices.

## Check a change

Run these commands from the repo root. The first two tests use disposable data. The archive check requires a Mac with Xcode and Python 3.

```bash
node tools/check-protection.mjs
node tools/cloud-check.mjs
bash tools/testflight.sh both check
```

For a signed local rehearsal use an unused build number and archive mode. This can update provisioning profiles. It does not install or upload.

```bash
BUILD_NUMBER=3 bash tools/testflight.sh both archive
```

Before approving this recovery release use a separate test Apple Account, two test devices and a verified independent encrypted backup. Verify both signed entitlements, delayed Keychain arrival, partial iCloud downloads, cancellation during restore, concurrent first launches, simultaneous edits and deletes, offline edits, account changes, cold restart, and recovery of a copy from a snapshot. Compare the complete set of original test notes with the restored notes. Confirm manual folder sync still works. Verify that damaged cloud envelopes pause imports and that local notes remain usable.

The new automatic mode requires authenticated files. Do not point it at an earlier experimental cloud library. Keep the original devices, verify an independent export and plan migration first. A local Keychain write cannot confirm remote replication. Even a consistent cloud inventory can lag behind the latest edits. Snapshots share the same account and key.

## Automatic setup checks

Run `python3 tools/check-cloud-setup.py` with Playwright and Chromium installed. It uses synthetic libraries and in-memory stand-ins for Apple services. It also checks that an existing local library stays local on upgrade.

On a test Apple Account enable iCloud Drive and Passwords & Keychain on both devices. Start with a fresh library on one device, choose Get Started and add a unique test note. After Drive and Keychain propagate, choose Get Started on the other fresh device. Verify the same note appears without duplicate starter notes and an edit syncs back. A local sync pass cannot confirm delivery to another device.

Test offline creation separately. Confirm the local status banner appears, reconnect and check that sync retries. If a different library appears, keep both copies and export separate backups. Check Turn Off in Settings → Data during a pending retry and an active session, then relaunch and confirm it stays off. Do not erase a device to simulate a fresh install if it contains real notes.

## Internal TestFlight

After explicit merge approval and a separate upload approval, use a clean checkout of current main on the signing Mac. Confirm the build number is unused on both platforms. Substitute that number for the example. Confirm privacy manifests, export compliance and signing before uploading.

```bash
BUILD_NUMBER=3 bash tools/testflight.sh both upload-internal
```

This runs the checks and builds both signed archives before beginning the first upload. Uploads are sequential. If the second fails, check App Store Connect before retrying with a fresh number. Verify processing and both internal tester builds. This does not submit for public App Review. The direct Mac release and signed interface feed remain separate channels.

## Visible iCloud Drive folder

Run `python3 tools/check-drive-layout.py` on macOS. The archive check verifies both targets publish the same Alcove folder metadata. In a fresh test account confirm Finder and Files show iCloud Drive → Alcove after the first successful sync. New libraries use Library/<identifier> and Backups/<identifier>/YYYY-MM-DD.json (UTC). Confirm Browse restores a copy, export dialogs suggest Exports, and canceling an export writes nothing there. Markdown exports contain plaintext. Older libraries keep their original paths. Verify a build 5 installation resumes without seeding a second library. Do not mix builds on a newly created library. Test manual folder selection separately outside the automatic container.
