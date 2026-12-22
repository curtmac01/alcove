# Alcove release workflow

Use main as the only long-lived integration branch. Start each change on a short-lived branch from current origin/main. Target main directly, coordinate overlapping files, and describe the commit and remaining tests in the PR. Preserve users' data and existing installations. Keep signing credentials outside the repo. Ask Curtis separately before merging and before any upload. Leave unrelated branches alone.

Run local checks first with Node 22.12 or newer. Keep macOS Actions usage light. See RELEASE.md for the two-platform release process. Never publish a direct interface update as a substitute for a TestFlight build.
