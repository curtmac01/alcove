#!/bin/bash
# Run from the repository root on macOS. No uploads or provisioning changes.
# For a local signed build, set APPLE_TEAM_ID and pass --signed.
# Use Xcode Organizer to validate the resulting archive before distribution.
set -euo pipefail
project=AlcovePhone.xcodeproj
scheme="AlcoveArchive"
expected=com.curtmac.alcove.phone
case "${1:-}" in
  '') signing=(CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO) ;;
  --signed)
    [[ ${APPLE_TEAM_ID:-} =~ ^[A-Z0-9]{10}$ ]] || { echo 'Set APPLE_TEAM_ID to the ten-character paid team ID.' >&2; exit 2; }
    signing=("DEVELOPMENT_TEAM=$APPLE_TEAM_ID" CODE_SIGN_STYLE=Automatic) ;;
  *) echo 'Expected no argument or --signed' >&2; exit 2 ;;
esac
command -v xcodebuild >/dev/null || { echo 'Xcode required' >&2; exit 1; }
out=$(mktemp -d "${TMPDIR:-/tmp}/iphone-archive.XXXXXXXX")
archive="$out/alcove.xcarchive"
xcodebuild -project "$project" -scheme "$scheme" -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive" \
  "CURRENT_PROJECT_VERSION=$(date +%s)" "${signing[@]}" archive
apps=("$archive"/Products/Applications/*.app)
[[ ${#apps[@]} == 1 && -d "${apps[0]}" ]] || { echo 'Expected one archived app' >&2; exit 1; }
app=${apps[0]}
bundle=$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")
[[ "$bundle" == "$expected" ]] || { echo "Unexpected app: $bundle" >&2; exit 1; }
if [[ ${1:-} == --signed ]]; then
  codesign --verify --strict "$app"
  codesign -dv --verbose=4 "$app" 2>&1 | grep -Fx "TeamIdentifier=$APPLE_TEAM_ID"
fi
echo "Verified archive for $bundle at $archive"
