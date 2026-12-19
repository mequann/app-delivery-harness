#!/usr/bin/env bash
# Zips the harness folder for hand-in or download, leaving out installed
# packages, local working data, any zip already made, and secrets (.env, secrets/, *.pem).
#   bash scripts/zip.sh [output.zip]
# zip -FS keeps an existing archive in step with the folder (adds, updates and
# drops entries), so no file is deleted by this script.
set -euo pipefail
cd "$(dirname "$0")/../.."
name="trp2-week2-harness"
out="${1:-${name}.zip}"
zip -qr -FS "$out" "$name" -x "$name/node_modules/*" "$name/data/*" "$name/*.zip" "$name/.git/*" "$name/checks/records/*" "$name/.env" "$name/secrets/*" "$name/*.pem"
echo "wrote $(pwd)/$out"
