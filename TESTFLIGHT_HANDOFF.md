# Alcove • Curtis's private iPhone beta

Resume on a Mac with Xcode and access to curtmac01/alcove. Scope is an internal TestFlight build for Curtis only. No public release, external testers, main merge, update feed changes, or Mac deployment. This file records instructions and grants no account access.

## Resume safely

1. Fetch origin and inspect git status, branch history and the diff against origin/main. Preserve local edits. Use a clean worktree from origin/feature/device-protection-and-restore if needed. Check for newer changes before building. Follow applicable repository instructions.
2. Current work is on feature/device-protection-and-restore. The workflow .github/workflows/iphone-preflight.yml only checks an unsigned archive. Manual workflow dispatch requires that workflow on the default branch. Run locally from the repository root instead.
3. Run node --check Alcove/web/app.js and node tools/check-protection.mjs with Node 22+. This branch prevents fallback after canceled native setup and checks backup records before restore. Passwordless cross-device recovery, scheduled snapshots and CloudKit are unfinished. Existing backup passwords are still needed. Restore is not transactional and valid records alone cannot detect missing records. Do not migrate real notes or remove recovery paths.
4. With disposable data test cancellation, relaunch offline, normal unlock, valid legacy restore, and rejection of a damaged backup without losing existing notes. Check that the bundled web interface is the tested revision, including after an update check. Verify a separate recoverable backup before replacing any existing install. Never uninstall Curtis's working copy to resolve signing.

## Archive and upload

- Run bash tools/iphone-archive.sh for an unsigned archive check. This has not been verified with Xcode yet. Resolve build issues on the branch and rerun. Check that Apple's current upload SDK requirements are met.
- Confirm membership activation and use the verified paid team in Xcode, automatic signing, AlcovePhone.xcodeproj, AlcovePhone target, AlcoveArchive scheme, bundle ID com.curtmac.alcove.phone. Verify the App ID belongs to this team. Stop on an ownership mismatch. Never silently rename the bundle or replace a signing identity. Use Xcode's local session. Never commit credentials or request passwords or verification codes in chat.
- Confirm the matching iOS app record in App Store Connect. If missing, resolve the app name, SKU and access with Curtis before creating it. Leave legal agreements and any uncertain export compliance answers to the account holder.
- Set APPLE_TEAM_ID locally to the verified team ID. Run bash tools/iphone-archive.sh --signed with local signing configured. Open the printed .xcarchive in Xcode Organizer. Inspect signing, entitlements, bundle ID, version and build. Validate and resolve errors. The script does not upload anything.
- Use Distribute App and TestFlight Internal Only. Verify tester groups and automatic distribution before uploading. Stop if access cannot be limited to Curtis. Wait for processing, resolve compliance prompts accurately, and assign the build only to Curtis's internal group. Never submit for public review.
- Report tested commit, version/build, checks, processing status, and whether Curtis can install in TestFlight. Record remaining blockers and avoid duplicate uploads.

## Notebook toolbar integration

The approved desktop layout is on origin/ui/notebook-toolbar (through 7fe86ad), branched separately from main. For the combined build integrate both branches on a clean integration branch. Retain the device protection and restore checks. Verify the gray compose button, inline count, sliders menu, templates, list mode, sorting and notebook selection after creation on Mac. Chromium preview passed these interaction checks using disposable data, with the phone layout checked for count and floating button presence. Native Xcode and device testing remain outstanding.
