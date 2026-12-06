#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./env.sh
source "$SCRIPT_DIR/env.sh"

mkdir -p "$PI_CODING_AGENT_DIR" "$CODEX_HOME" "$HERDR_APP_HOME"

# --- Pi ---
if command -v pi >/dev/null 2>&1; then
  echo "[pi] syncing packages under $PI_CODING_AGENT_DIR"
  if [ -f "$PI_CODING_AGENT_DIR/package.json" ] && command -v pnpm >/dev/null 2>&1; then
    (cd "$PI_CODING_AGENT_DIR" && pnpm install)
  fi
  if [ -f "$PI_CODING_AGENT_DIR/settings.json" ]; then
    pi update
  fi
  if [ -f "$PI_CODING_AGENT_DIR/mcp.json.example" ] && [ ! -f "$PI_CODING_AGENT_DIR/mcp.json" ]; then
    echo "[pi] hint: copy $PI_CODING_AGENT_DIR/mcp.json.example to mcp.json and fill in your keys"
  fi
else
  echo "[pi] skipped (not found on PATH)"
fi

echo "Done."
