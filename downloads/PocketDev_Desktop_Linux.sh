#!/usr/bin/env bash
set -e
echo "==========================================="
echo "  PocketDev Antigravity IDE - Linux"
echo "==========================================="
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js LTS is required: https://nodejs.org/"
  exit 1
fi
DIR="$HOME/.pocketdev-desktop"
mkdir -p "$DIR"
curl -fsSL "https://pocketdevapp.com/downloads/pocketdev-desktop-studio.mjs" -o "$DIR/pocketdev-desktop-studio.mjs"
node "$DIR/pocketdev-desktop-studio.mjs"
