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
command -v xcodebuild >/dev/null || { echo 'Install Xcode on macOS first'; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# Never include local untracked files in the release.
mkdir "$tmp/src"
git archive HEAD Alcove AlcovePhone Alcove.xcodeproj AlcovePhone.xcodeproj tools/store-stage.py | tar xf - -C "$tmp/src"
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
for target in ios macos; do
  [[ "$platform" == both || "$platform" == "$target" ]] || continue
  scheme=AlcovePhone; destination='generic/platform=iOS'; contents=''
  if [[ "$target" == macos ]]; then
    scheme=Alcove; destination='generic/platform=macOS'; contents='/Contents'
  fi
  args=(-project "$scheme.xcodeproj" -scheme "$scheme" -configuration Release -destination "$destination" -derivedDataPath "$tmp/$target" CURRENT_PROJECT_VERSION="$build")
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
  [[ $(plutil -extract CFBundleIdentifier raw "$info") == com.curtmac.alcove.phone ]]
  [[ $(plutil -extract CFBundleShortVersionString raw "$info") == 1.0 ]]
  [[ $(plutil -extract CFBundleVersion raw "$info") == "$build" ]]
  if [[ "$target" == macos ]]; then
    test -f "$app/Contents/Resources/web/app.js"
  else
    test -f "$app/web/app.js"
  fi
  [[ -z "$(find "$app" -iname '*sparkle*' -print)" ]]
  if [[ "$mode" != check ]]; then
    codesign --verify --deep --strict "$app"
    echo "Signed archive saved at $archive"
  fi
  if [[ "$mode" == upload-internal ]]; then
    xcodebuild -exportArchive -archivePath "$archive" -exportOptionsPlist Export.plist -exportPath "$tmp/export-$target" "${auth[@]}"
  fi
done
