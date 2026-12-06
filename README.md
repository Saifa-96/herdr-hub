# Herdr Hub

A portable configuration repository for Herdr and multi-agent workflows (Pi / Codex). Uses a **whitelist `.gitignore`** so only managed configurations, skills, and extensions are tracked in Git—automatically isolating auth credentials, session histories, caches, and machine-local paths.

## Directory Structure

```text
herdr-hub/
├── .gitignore              # Whitelist mode (* + !managed paths)
├── scripts/
│   ├── env.sh              # macOS/Linux environment variable entrypoint
│   ├── setup.sh            # macOS/Linux idempotent bootstrap script
│   └── setup.ps1           # Windows PowerShell bootstrap script (persists User env vars)
├── sync/                   # Standalone Codex plugin manifest and Node.js sync command
├── herdr-app/              # HERDR_APP_HOME (generated files and state stay local)
├── shared/
│   └── skills/             # Shared cross-agent skills directory
└── agents/
    ├── pi/                 # PI_CODING_AGENT_DIR
    │   ├── AGENTS.md
    │   ├── settings.json
    │   ├── models.json
    │   ├── extensions/
    │   └── skills/
    └── codex/              # CODEX_HOME
        ├── AGENTS.md
        └── skills/
```

## Quick Start

### 1. Prerequisites

- Install the agent CLIs you use (e.g. `pi`, `codex`).
- On Windows, Pi requires [Git for Windows](https://git-scm.com/download/win) (Pi executes shell commands via Git Bash).

### 2. Bootstrap Environment

#### macOS / Linux (zsh / bash)

1. Add the following line to your `~/.zshrc` (or `~/.bashrc`), adjusting the path to your local clone:

```bash
source "$HOME/Documents/Workspace/herdr-hub/scripts/env.sh"
```

2. Reload your shell (`source ~/.zshrc`) and run the setup script:

```bash
./scripts/setup.sh
```

#### Windows (PowerShell)

Run a single command from the repository root (persists User-level environment variables and initializes installed tools):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
```

Reopen your terminal afterwards so new shell sessions pick up the updated User environment variables. Restart Herdr App from that refreshed environment to use `HERDR_APP_HOME`.

Both setup scripts automatically skip any CLI not installed on the current machine and only configure available tools:
- **Pi**: Runs `pnpm install` if `package.json` exists, and runs `pi update` if `settings.json` exists.

### 3. Authenticate & Run

- Sign in within each agent CLI (credential files such as `auth.json` are stored in their respective directories and ignored by `.gitignore`).

## Pi Context Window

Pi defaults to `openai-codex/gpt-6.2-astra`. `agents/pi/models.json` sets all 10 currently available GPT models on that provider (5.6, 6, 6.1, and 6.2 families) to a 1,000,000-token context window. Matching per-model compaction settings in `settings.json` reserve 128,000 tokens, triggering automatic compaction above about 872,000 tokens to leave headroom below their documented API input limit of 922,000 tokens. Other providers retain their defaults. Overrides use exact model IDs; newly released models need entries in both files.

These are local budget overrides, not a guarantee that the ChatGPT/Codex endpoint accepts the API's full window. Long-context requests can consume more quota. Restart Pi after changing these files; verify with `pi --list-models gpt`. New sessions use Astra; resumed sessions retain their saved model unless changed with `/model`. Keep credentials in ignored `auth.json`, not the tracked `models.json`.

## Sync Agents

With Node.js 20+, pnpm, Git, Pi and Codex installed, run from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm sync --dry-run
pnpm sync
```

After installing or removing plugins with Codex, run `pnpm sync:import --dry-run` to preview the local inventory, then `pnpm sync:import` to replace the YAML with it (including disabled user plugins, excluding official defaults). The previous YAML is backed up locally.

Edit `sync/plugins.yaml` to declare Codex marketplaces and plugins. Codex sync only installs missing items; it does not upgrade or remove existing plugins or grant hook trust. After Codex succeeds, sync runs `pi update --all`, updating Pi itself and its packages using `PI_CODING_AGENT_DIR` (or this repository's `agents/pi/`). Pi settings and package declarations remain in `settings.json`; `--dry-run` does not update Pi. See [sync/README.md](sync/README.md) for behavior and tests.

## Herdr App Home

The scripts set `HERDR_APP_HOME` to this repository's `herdr-app/` directory. Herdr App initializes its resources there when launched with this environment; the scripts do not install or launch the app, migrate the previous home, or change herdr-core's data directory.

For an existing installation, keep the previous `~/.config/herdr-app` directory until the new home is verified. Read the generated guide at `$HERDR_APP_HOME/AGENTS.md` (PowerShell: `$env:HERDR_APP_HOME\AGENTS.md`). Generated guides, built-in resources and runtime state are ignored by Git; explicitly whitelist any portable custom configuration you later want to share.

On macOS, GUI launches do not necessarily inherit variables from shell startup files. Launch Herdr App from a shell that has sourced `scripts/env.sh`, or configure its launcher environment separately.

## Conventions

- **Track portable files only**: When adding new file types that should be version-controlled, explicitly allow them with `!` in `.gitignore`.
- **Codex configuration**: `agents/codex/config.toml` stays machine-local and is ignored by Git. Codex uses `CODEX_HOME` directly; no custom profile is required. Track instructions, custom skills and the plugin manifest instead of runtime state or trust records.
- **Codex in Herdr**: Launch with `codex --no-daemon`, without a profile argument. This keeps commands associated with the correct Herdr terminal.
- **Codex Desktop app note**: macOS GUI applications do not read `CODEX_HOME` from `~/.zshrc` by default. To share the same directory between the desktop app and CLI, symlink `~/.codex` to `agents/codex` if needed.
