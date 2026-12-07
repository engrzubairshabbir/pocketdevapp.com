#!/bin/bash
echo "Starting PocketDev Desktop Agentic AI Studio (macOS)..."
if ! command -v node &> /dev/null; then
  echo "Node.js not found. Opening https://nodejs.org ..."
  open "https://nodejs.org/"
  exit 1
fi
DIR="$(cd "$(dirname "$0")" && pwd)"
echo "Syncing latest PocketDev Antigravity IDE..."
curl -fsSL "https://pocketdevapp.com/downloads/pocketdev-desktop-studio.mjs" -o "$DIR/pocketdev-desktop-studio.mjs.tmp" && mv -f "$DIR/pocketdev-desktop-studio.mjs.tmp" "$DIR/pocketdev-desktop-studio.mjs" || true
node "$DIR/pocketdev-desktop-studio.mjs"
