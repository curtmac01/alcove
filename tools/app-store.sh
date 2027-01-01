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
# Oura's developer access allows a handful of users until Oura approves the app, so each public
# build states whether it includes Oura: ALCOVE_OURA=1 keeps it, ALCOVE_OURA=0 leaves it out.
case "${ALCOVE_OURA:-}" in
  0|1) ;;
  *) echo 'Set ALCOVE_OURA=0 to leave Oura out of this public build, or ALCOVE_OURA=1 to include it.' >&2; exit 2 ;;
esac
export ALCOVE_PERSONAL_GARMIN=0 ALCOVE_OURA
exec bash tools/testflight.sh ios "${1:-check}"
