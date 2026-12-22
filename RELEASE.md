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

## Internal TestFlight

After explicit merge approval and a separate upload approval, use a clean checkout of current main on the signing Mac. Confirm the build number is unused on both platforms. Substitute that number for the example. Confirm privacy manifests, export compliance and signing before uploading.

```bash
BUILD_NUMBER=3 bash tools/testflight.sh both upload-internal
```

This runs the checks and builds both signed archives before beginning the first upload. Uploads are sequential. If the second fails, check App Store Connect before retrying with a fresh number. Verify processing and both internal tester builds. This does not submit for public App Review. The direct Mac release and signed interface feed remain separate channels.
