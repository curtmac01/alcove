# Alcove · Public release handoff

This candidate targets iPhone and Mac under com.curtmac.alcove.phone. Base commit 21a70cc. No App Store Connect fields or live services were changed.

## Before submitting

1. Review the public policy and support drafts in site/. Supply a monitored public contact, confirm the support retention policy and hosting provider, and publish both pages on an approved site. Verify signed-out HTTPS access and add the URLs to App Store Connect. The old beta site text is stale. Keep Settings → Data → Privacy Policy consistent with the final page.
2. Confirm Oura production access (the [Oura API docs](https://cloud.ouraring.com/v2/docs) list a 10-user cap before approval), authorization flow, permitted user count, branding and a working reviewer route. Omit the integration from the public candidate if it cannot be reviewed. Keep the personal Garmin connector out of the public build. Verify on a signed build that no token, summary or cycle log is written into synced notes, backups, exports or diagnostics by the integration.
3. Review App Privacy against the complete binary and third parties. The manifest declares no tracking or collected data and reasons for UserDefaults and file timestamps. Verify those reasons and any other required APIs using the Xcode privacy report. Review Oura requests, Apple sync, optional remote image loading, support email, diagnostics and any website logging separately. Do not submit a data collection answer based only on the manifest.
4. Complete the encryption questionnaire. The app bundles libsodium and uses XChaCha20-Poly1305 and Argon2id, with a WebCrypto AES-GCM and PBKDF2 fallback. Do not assume system-only encryption or mark an exemption without review. Confirm required documents and territories before release.
5. Check App Store Connect for current build numbers, agreements, pricing, availability, trader status as applicable, content rights, age ratings, accessibility claims, support and review contacts. Set manual release for both platforms if desired. Confirm the seller and display names.
6. Review drafts/ for composition only. These images use disposable browser layouts. Replace with genuine device or simulator and Mac captures of the release candidate. Check for stale dates, private content, clipped text and simulated sync status. Confirm screenshot slots in App Store Connect.
7. Test signed builds on an iPhone and Mac with a disposable Apple Account. Verify first launch, upgrade from the last TestFlight build, keyboard and unlock, offline edits, simultaneous changes, iCloud Keychain delays, restore from independent backup, attachment recovery, integration disconnect and deletion. Record outcomes. Preserve an independent export before migration.

## Build sequence

Use a clean checkout and Node 22.12 or newer. Run the following locally.

    node tools/check.mjs
    node tools/check-protection.mjs
    node tools/cloud-check.mjs
    node tools/check-journal.mjs
    bash tools/app-store.sh check

With Python Playwright, an installed Chromium browser and CHROMIUM pointing to its executable, run python3 tools/check-store.py. ALCOVE_DRAFTS can point to a writable folder for disposable screenshots.

After review and separate merge approval, verify current main. Choose an unused build number in App Store Connect. With personal Garmin disabled, run BUILD_NUMBER=<unused-number> bash tools/app-store.sh archive with the placeholder replaced by a number. The archive command requires signing and may update provisioning. It creates signed archives locally. The existing upload-internal path is unsuitable for release.

After explicit upload approval, use Xcode Organizer → Distribute App → App Store Connect for each platform. Avoid TestFlight Internal Only. Confirm processing, compliance, entitlements, build selection and review details. Obtain separate approval before submitting for review and releasing.

## Apple references

- [Review guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Privacy details](https://developer.apple.com/app-store/app-privacy-details/)
- [Encryption compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/)
- [Screenshot dimensions](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)
