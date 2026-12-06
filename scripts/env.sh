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

_HERDR_HUB_ROOT="$(cd "$(dirname "$_HERDR_HUB_SCRIPT")/.." && pwd)"
export HERDR_APP_HOME="$_HERDR_HUB_ROOT/herdr-app"
export PI_CODING_AGENT_DIR="$_HERDR_HUB_ROOT/agents/pi"
export CODEX_HOME="$_HERDR_HUB_ROOT/agents/codex"

unset _HERDR_HUB_SCRIPT _HERDR_HUB_ROOT
