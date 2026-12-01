#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"

echo "Starting CUE: ELITE on http://127.0.0.1:3000 ..."
echo "Open http://127.0.0.1:3000 in Chrome on your Android device (rotate to landscape for best play)."
exec node ./node_modules/vite/bin/vite.js --port=3000 --host=127.0.0.1
