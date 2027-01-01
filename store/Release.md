# Alcove · Public release handoff

Only iPhone goes to the App Store under com.curtmac.alcove.phone. Mac distribution is a separate signed download. This plan covers main after PRs 31 and 32 were consolidated with 3e79806. No App Store Connect fields or live services were changed.

## Before submitting

1. The website goes on GitHub Pages (Curtis's choice, December 31) with .github/workflows/site.yml, run by hand only after his yes. It refuses to publish while the support email placeholder remains. Review the public policy and support drafts in site/. Supply a monitored public contact, confirm the support retention policy and hosting provider, and publish both pages on an approved site. Verify signed-out HTTPS access and add the URLs to App Store Connect. The old beta site text is stale. Keep Settings → Data → Privacy Policy consistent with the final page.
2. Confirm Oura production access (the [Oura API docs](https://cloud.ouraring.com/v2/docs) list a 10-user cap before approval), authorization flow, permitted user count, branding and a working reviewer route. Curtis chose on December 31 to ship Oura in 1.0, so public builds use ALCOVE_OURA=1. If Oura can't be approved or reviewed in time, build with ALCOVE_OURA=0, which leaves the Oura client ID out and hides the Oura row in Settings. Personal TestFlight builds keep Oura. Keep the personal Garmin connector out of the public build. Verify on a signed build that no token, summary or cycle log is written into synced notes, backups, exports or diagnostics by the integration.
3. Review App Privacy against the complete binary and third parties. The manifest declares no tracking or collected data and reasons for UserDefaults and file timestamps. Verify those reasons and any other required APIs using the Xcode privacy report. Review Oura requests, Apple sync, optional remote image loading, support email, diagnostics and any website logging separately. Do not submit a data collection answer based only on the manifest.
4. Complete the encryption questionnaire. The app bundles libsodium and uses XChaCha20-Poly1305 and Argon2id, with a WebCrypto AES-GCM and PBKDF2 fallback. Both Info.plists already set ITSAppUsesNonExemptEncryption to NO, from Curtis's December 21 answer in App Store Connect (standard algorithms, not France). Curtis confirms that answer still holds for a public release. Confirm required documents and territories before release.
5. Check App Store Connect for current build numbers, agreements, pricing, availability, trader status as applicable, content rights, age ratings, accessibility claims, support and review contacts. Set manual release for iPhone if desired. Confirm the seller and display names.
6. The six campaign images are browser-based design proofs. Rebuild them with release iPhone or simulator captures, keeping real system chrome only once. Check for stale dates, private content, clipped text and simulated sync status. Confirm screenshot slots in App Store Connect.
7. Test signed builds on an iPhone and Mac with a disposable Apple Account. Verify first launch, upgrade from the last TestFlight build, keyboard and unlock, offline edits, simultaneous changes, iCloud Keychain delays, restore from independent backup, attachment recovery, integration disconnect and deletion. Record outcomes. Preserve an independent export before migration.

## Build sequence

Use a clean checkout and Node 22.12 or newer. Run the following locally.

    node tools/check.mjs
    node tools/check-protection.mjs
    node tools/cloud-check.mjs
    node tools/check-journal.mjs
    ALCOVE_OURA=0 bash tools/app-store.sh check
    ALCOVE_OURA=1 bash tools/app-store.sh check

With Python Playwright, an installed Chromium browser and CHROMIUM pointing to its executable, run python3 tools/check-store.py. ALCOVE_DRAFTS can point to a writable folder for disposable screenshots.

After review and separate merge approval, verify current main. Choose an unused build number in App Store Connect. With personal Garmin disabled, run ALCOVE_OURA=<0-or-1> BUILD_NUMBER=<unused-number> bash tools/app-store.sh archive with both placeholders replaced. The script refuses to run until ALCOVE_OURA says whether Oura ships. The archive command requires signing and may update provisioning. It creates a signed iOS archive locally. The existing upload-internal path is unsuitable for release.

After explicit upload approval, use Xcode Organizer → Distribute App → App Store Connect for iPhone. Avoid TestFlight Internal Only. Confirm processing, compliance, entitlements, build selection and review details. Obtain separate approval before submitting for review and releasing.

## Apple references

- [Review guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Privacy details](https://developer.apple.com/app-store/app-privacy-details/)
- [Encryption compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/)
- [Screenshot dimensions](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)

## Direct Mac download

tools/mac-download.sh builds the direct download from the same staged project as the Mac TestFlight build, so it keeps com.curtmac.alcove.phone, the shared iCloud container and the TestFlight library on Curtis's Mac. It has no Sparkle and no interface updater, so a new version means a new download. The older mac-release.yml workflow (com.curtmac.alcove, ad hoc signing, Sparkle) stays out of the public launch.

    ALCOVE_OURA=0 bash tools/mac-download.sh check
    ALCOVE_OURA=<0-or-1> BUILD_NUMBER=<unused-number> bash tools/mac-download.sh archive

The archive step signs with Developer ID, checks hardened runtime, the iCloud entitlements and the team, and leaves Alcove.app and a signed Alcove.dmg in ~/Desktop/Alcove-download-<number>. It may create a Developer ID Application certificate and profile. It does not notarize or publish. With Xcode's cloud-managed Developer ID certificate (created December 31) there's no local private key, so the DMG stays unsigned and notarizing the DMG covers the app inside.

- Before notarizing, verify on the signed build that iCloud recovery and sync work in both directions with the iPhone app, using a disposable Apple Account. Confirm that Developer ID signing keeps the iCloud container (the export step fails if it doesn't).
- Notarize through Xcode (Curtis's choice, January 1): with his separate yes, run bash tools/mac-download.sh notarize ~/Desktop/Alcove-download-<number>. It uses the account signed in to Xcode, waits for Apple, staples the app and makes Alcove-notarized.dmg. The notarize-dmg mode with a notarytool profile remains as a fallback. Validate Gatekeeper on a clean Mac.
- Posting the DMG (website, GitHub release) is a separate yes. The repository is public, so a GitHub release is public too.
- Keep the website to product information, the verified Mac download, iPhone App Store link, support and privacy. Do not publish a browser version or substitute an interface update for a signed release.
- Replace the drawn App Store button with Apple's official Download on the App Store badge when the App Store link goes live.
