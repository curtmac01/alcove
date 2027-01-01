#!/bin/bash
# The direct Mac download: the same app as the Mac TestFlight build (com.curtmac.alcove.phone, with the
# shared iCloud container), signed with Developer ID instead of for the App Store.
#
#   ALCOVE_OURA=0|1 bash tools/mac-download.sh check
#       Unsigned build of the staged project. Changes nothing outside a temporary folder.
#   ALCOVE_OURA=0|1 BUILD_NUMBER=<n> bash tools/mac-download.sh archive
#       Signed Developer ID archive, exported app and Alcove.dmg in ~/Desktop/Alcove-download-<n>.
#       May create a Developer ID certificate and profile. Nothing is notarized, uploaded or published.
#   NOTARY_PROFILE=<keychain profile> bash tools/mac-download.sh notarize <path to Alcove.dmg>
#       Sends the DMG to Apple's notary service, staples the ticket and checks Gatekeeper. Only with
#       Curtis's separate yes. Set up the profile yourself first with xcrun notarytool store-credentials.
# Posting the DMG anywhere public is a separate step and is not done here.
set -euo pipefail
cd "$(dirname "$0")/.."
mode=${1:-check}
case "$mode" in check|archive|notarize) ;; *) echo 'Choose check, archive or notarize'; exit 2;; esac
command -v xcodebuild >/dev/null || { echo 'Install Xcode on macOS first'; exit 1; }

if [[ "$mode" == notarize ]]; then
  dmg=${2:?Give the path to Alcove.dmg}
  [[ -f "$dmg" ]] || { echo "No file at $dmg"; exit 2; }
  : "${NOTARY_PROFILE:?Set NOTARY_PROFILE to a notarytool keychain profile}"
  xcrun notarytool submit "$dmg" --keychain-profile "$NOTARY_PROFILE" --wait
  xcrun stapler staple "$dmg"
  xcrun stapler validate "$dmg"
  spctl --assess --type open --context context:primary-signature --verbose=2 "$dmg"
  echo "Notarized and stapled $dmg. Publishing it is a separate step."
  exit 0
fi

[[ "${ALCOVE_PERSONAL_GARMIN:-0}" == 0 ]] || { echo 'Disable personal Garmin for the public download.' >&2; exit 2; }
case "${ALCOVE_OURA:-}" in 0|1) ;; *) echo 'Set ALCOVE_OURA=0 to leave Oura out, or ALCOVE_OURA=1 to include it.' >&2; exit 2;; esac
build=1
if [[ "$mode" == archive ]]; then
  build=${BUILD_NUMBER:-}
  [[ "$build" =~ ^[1-9][0-9]{0,3}$ ]] || { echo 'Set BUILD_NUMBER to a positive integer up to 9999'; exit 2; }
  [[ -z "$(git status --porcelain --untracked-files=normal)" ]] || { echo 'Use a clean checkout for signing'; exit 2; }
  node tools/check-protection.mjs
  node tools/cloud-check.mjs
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/src"
git archive HEAD Alcove AlcovePhone Alcove.xcodeproj AlcovePhone.xcodeproj tools/store-stage.py | tar xf - -C "$tmp/src"
python3 "$tmp/src/tools/store-stage.py" "$tmp/store"
cd "$tmp/store"

args=(-project Alcove.xcodeproj -scheme Alcove -configuration Release -destination 'generic/platform=macOS'
      -derivedDataPath "$tmp/dd" CURRENT_PROJECT_VERSION="$build")
[[ "$ALCOVE_OURA" == 1 ]] || args+=('OURA_CLIENT_ID=')
archive="$tmp/Alcove.xcarchive"
if [[ "$mode" == check ]]; then
  xcodebuild "${args[@]}" -archivePath "$archive" CODE_SIGNING_ALLOWED=NO archive
else
  xcodebuild "${args[@]}" -allowProvisioningUpdates -archivePath "$archive" archive
fi

app="$archive/Products/Applications/Alcove.app"
info="$app/Contents/Info.plist"
[[ $(plutil -extract CFBundleIdentifier raw "$info") == com.curtmac.alcove.phone ]]
[[ $(plutil -extract CFBundleVersion raw "$info") == "$build" ]]
[[ -z "$(find "$app" -iname '*sparkle*' -print)" ]]
if LC_ALL=C grep -aFq 'personal.connectapi.garmin.com' "$app/Contents/MacOS/$(plutil -extract CFBundleExecutable raw "$info")"; then
  echo 'Personal Garmin found in the public download'; exit 1
fi
oura_id=$(plutil -extract OuraClientID raw "$info" 2>/dev/null || true)
if [[ "$ALCOVE_OURA" == 0 ]]; then [[ -z "$oura_id" ]]; else [[ -n "$oura_id" && "$oura_id" != *'$('* ]]; fi
echo "Verified bundle, build $build, no Sparkle, no personal Garmin, Oura included = $ALCOVE_OURA"
[[ "$mode" == check ]] && exit 0

python3 - <<'PY'
import plistlib
with open("Export.plist", "wb") as out:
    plistlib.dump(dict(method="developer-id", teamID="NH75LP9N7T", signingStyle="automatic",
                       destination="export"), out)
PY
xcodebuild -exportArchive -archivePath "$archive" -exportOptionsPlist Export.plist -exportPath "$tmp/export" -allowProvisioningUpdates
signed="$tmp/export/Alcove.app"
codesign --verify --deep --strict --verbose=2 "$signed"
codesign -dv "$signed" 2>&1 | grep -q 'Authority=Developer ID Application' || { echo 'Not signed with Developer ID'; exit 1; }
codesign -dv "$signed" 2>&1 | grep -q 'flags=.*runtime' || { echo 'Hardened runtime is off'; exit 1; }
codesign -d --entitlements :- "$signed" > ent.plist
python3 - <<'PY'
import plistlib
ent = plistlib.load(open("ent.plist", "rb"))
for field in ("icloud-container-identifiers", "ubiquity-container-identifiers"):
    if "iCloud.com.curtmac.alcove.phone" not in ent.get("com.apple.developer." + field, []):
        raise SystemExit("Missing signed entitlement " + field)
if "CloudDocuments" not in ent.get("com.apple.developer.icloud-services", []):
    raise SystemExit("Missing signed iCloud Documents entitlement")
if ent.get("com.apple.developer.team-identifier") != "NH75LP9N7T":
    raise SystemExit("Unexpected signing team")
PY

out="$HOME/Desktop/Alcove-download-$build"
[[ ! -e "$out" ]] || { echo "$out already exists. Choose another build number or move it."; exit 2; }
mkdir -p "$tmp/dmg"
ditto "$signed" "$tmp/dmg/Alcove.app"
ln -s /Applications "$tmp/dmg/Applications"
hdiutil create -volname Alcove -srcfolder "$tmp/dmg" -ov -format UDZO "$tmp/Alcove.dmg"
codesign --sign 'Developer ID Application' --timestamp "$tmp/Alcove.dmg"
mkdir -p "$out"
ditto "$signed" "$out/Alcove.app"
cp "$tmp/Alcove.dmg" "$out/Alcove.dmg"
echo "Signed, not yet notarized: $out/Alcove.dmg"
