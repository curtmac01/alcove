#!/bin/bash
# Run on a Mac with Xcode. Default mode never signs or uploads.
set -euo pipefail
cd "$(dirname "$0")/.."
platform=${1:-both}
mode=${2:-check}
case "$platform" in ios|macos|both) ;; *) echo 'Choose ios, macos or both'; exit 2;; esac
case "$mode" in check|archive|upload-internal) ;; *) echo 'Choose check, archive or upload-internal'; exit 2;; esac
build=${BUILD_NUMBER:-}
if [[ "$mode" != check ]]; then
  [[ "$build" =~ ^[1-9][0-9]{0,3}$ ]] || { echo 'Set BUILD_NUMBER to a positive integer up to 9999'; exit 2; }
  [[ -z "$(git status --porcelain --untracked-files=normal)" ]] || { echo 'Use a clean checkout for signing'; exit 2; }
else
  build=1
fi
if [[ "$mode" == upload-internal ]]; then
  [[ "$platform" == both ]] || { echo "Release both platforms together"; exit 2; }
  [[ "$(git symbolic-ref --short HEAD)" == main ]] || { echo "Upload only from main"; exit 2; }
  remote=$(git ls-remote --exit-code origin refs/heads/main)
  [[ "${remote%%[[:space:]]*}" == "$(git rev-parse HEAD)" ]] || { echo "Use the current origin/main"; exit 2; }
fi
command -v xcodebuild >/dev/null || { echo 'Install Xcode on macOS first'; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# Never include local untracked files in the release.
mkdir "$tmp/src"
git archive HEAD Alcove AlcovePhone Alcove.xcodeproj AlcovePhone.xcodeproj tools/store-stage.py tools/cloud-check.mjs tools/check-protection.mjs | tar xf - -C "$tmp/src"
if [[ "$mode" != check ]]; then
  node "$tmp/src/tools/check-protection.mjs"
  node "$tmp/src/tools/cloud-check.mjs"
fi
python3 "$tmp/src/tools/store-stage.py" "$tmp/store"
cd "$tmp/store"
python3 - <<'PY'
import plistlib
with open("Export.plist", "wb") as out:
    plistlib.dump(dict(method="app-store-connect", destination="upload", teamID="NH75LP9N7T",
                       signingStyle="automatic", manageAppVersionAndBuildNumber=False,
                       testFlightInternalTestingOnly=True), out)
PY
auth=()
if [[ "$mode" != check ]]; then
  auth+=(-allowProvisioningUpdates)
  if [[ -n "${ASC_KEY_PATH:-}" ]]; then
    auth+=(-authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "${ASC_KEY_ID:?}" -authenticationKeyIssuerID "${ASC_ISSUER_ID:?}")
  fi
fi
archives=()
for target in ios macos; do
  [[ "$platform" == both || "$platform" == "$target" ]] || continue
  scheme=AlcovePhone; destination='generic/platform=iOS'; contents=''
  if [[ "$target" == macos ]]; then
    scheme=Alcove; destination='generic/platform=macOS'; contents='/Contents'
  fi
  args=(-project "$scheme.xcodeproj" -scheme "$scheme" -configuration Release -destination "$destination" -derivedDataPath "$tmp/$target" CURRENT_PROJECT_VERSION="$build")
  # Explicit opt-in for the owner's personal build. Never supply credentials at build time.
  if [[ "${ALCOVE_PERSONAL_GARMIN:-0}" == 1 ]]; then
    args+=('SWIFT_ACTIVE_COMPILATION_CONDITIONS=$(inherited) ALCOVE_PERSONAL_GARMIN')
  fi
  # A public build can leave Oura out by building without its client ID (see tools/app-store.sh).
  if [[ "${ALCOVE_OURA:-1}" == 0 ]]; then
    args+=('OURA_CLIENT_ID=')
  fi
  archive="$tmp/$target.xcarchive"
  if [[ "$mode" == check ]]; then
    xcodebuild "${args[@]}" -archivePath "$archive" CODE_SIGNING_ALLOWED=NO archive
  else
    archive="$HOME/Library/Developer/Xcode/Archives/$(date +%Y-%m-%d)/Alcove-$target-$build-$(date +%H%M%S).xcarchive"
    mkdir -p "$(dirname "$archive")"
    xcodebuild "${args[@]}" "${auth[@]}" -archivePath "$archive" archive
  fi
  app="$archive/Products/Applications/Alcove.app"
  info="$app$contents/Info.plist"
  executable=$(plutil -extract CFBundleExecutable raw "$info")
  if [[ "$target" == macos ]]; then executable="MacOS/$executable"; fi
  has_garmin=0
  if LC_ALL=C grep -aFq 'personal.connectapi.garmin.com' "$app$contents/$executable"; then has_garmin=1; fi
  [[ "$has_garmin" == "${ALCOVE_PERSONAL_GARMIN:-0}" ]] || { echo "Unexpected Garmin configuration for $target"; exit 1; }
  echo "Verified $target personal Garmin connector = $has_garmin"
  [[ $(plutil -extract CFBundleIdentifier raw "$info") == com.curtmac.alcove.phone ]]
  [[ $(plutil -extract CFBundleShortVersionString raw "$info") == 1.0 ]]
  [[ $(plutil -extract CFBundleVersion raw "$info") == "$build" ]]
  [[ $(plutil -extract ITSAppUsesNonExemptEncryption raw "$info") == false ]]
  oura_id=$(plutil -extract OuraClientID raw "$info" 2>/dev/null || true)
  if [[ "${ALCOVE_OURA:-1}" == 0 ]]; then
    [[ -z "$oura_id" ]] || { echo "Oura should be left out of this $target build"; exit 1; }
  else
    [[ -n "$oura_id" && "$oura_id" != *'$('* ]] || { echo "Oura client ID missing from this $target build"; exit 1; }
  fi
  echo "Verified $target Oura included = ${ALCOVE_OURA:-1}"
  if [[ "$target" == macos ]]; then
    test -f "$app/Contents/Resources/web/app.js"
  else
    test -f "$app/web/app.js"
  fi
  resources="$app"
  if [[ "$target" == macos ]]; then resources="$app/Contents/Resources"; fi
  plutil -lint "$resources/PrivacyInfo.xcprivacy"
  grep -Fq 'id="s_privacy"' "$resources/web/app.js"
  [[ -z "$(find "$app" -iname '*sparkle*' -print)" ]]
  if [[ "$mode" != check ]]; then
    codesign --verify --deep --strict "$app"
    codesign -d --entitlements :- "$app" > "$tmp/$target.plist"
    python3 - "$tmp/$target.plist" <<'PYCODE'
import plistlib, sys
with open(sys.argv[1], "rb") as handle:
    ent = plistlib.load(handle)
for field in ("icloud-container-identifiers", "ubiquity-container-identifiers"):
    if "iCloud.com.curtmac.alcove.phone" not in ent.get("com.apple.developer." + field, []):
        raise SystemExit("Missing signed entitlement " + field)
if "CloudDocuments" not in ent.get("com.apple.developer.icloud-services", []):
    raise SystemExit("Missing signed iCloud Documents entitlement")
if ent.get("com.apple.developer.team-identifier") != "NH75LP9N7T":
    raise SystemExit("Unexpected signing team")
PYCODE
    archives+=("$archive")
    echo "Signed archive saved at $archive"
  fi
done

# No export until every requested archive has passed. Apple processes uploads independently.
if [[ "$mode" == upload-internal ]]; then
  [[ ${#archives[@]} == 2 ]]
  for index in 0 1; do
    xcodebuild -exportArchive -archivePath "${archives[$index]}" -exportOptionsPlist Export.plist -exportPath "$tmp/export-$index" "${auth[@]}"
  done
fi
