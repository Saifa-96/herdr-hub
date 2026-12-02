# Source this file from ~/.zshrc or ~/.bashrc:
#   source "/path/to/herdr-hub/scripts/env.sh"

if [ -n "${ZSH_VERSION:-}" ]; then
  # %x resolves the sourced script path even inside eval (unlike %N)
  eval '_HERDR_HUB_SCRIPT="${(%):-%x}"'
elif [ -n "${BASH_VERSION:-}" ]; then
  _HERDR_HUB_SCRIPT="${BASH_SOURCE[0]}"
else
  _HERDR_HUB_SCRIPT="$0"
fi

export HERDR_HUB_DIR="$(cd "$(dirname "$_HERDR_HUB_SCRIPT")/.." && pwd)"
export PI_CODING_AGENT_DIR="$HERDR_HUB_DIR/agents/pi"
export CODEX_HOME="$HERDR_HUB_DIR/agents/codex"

unset _HERDR_HUB_SCRIPT
