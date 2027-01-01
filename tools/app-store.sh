#!/bin/bash
# iPhone App Store candidates only. This script never exports or uploads.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-check}" in
  check|archive) ;;
  *) echo 'Choose check or archive. Use Xcode Organizer for App Store distribution.' >&2; exit 2 ;;
esac
if [[ "${ALCOVE_PERSONAL_GARMIN:-0}" != 0 ]]; then
  echo 'Disable personal Garmin before preparing a public build.' >&2
  exit 2
fi
export ALCOVE_PERSONAL_GARMIN=0
exec bash tools/testflight.sh ios "${1:-check}"
