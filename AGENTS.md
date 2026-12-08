# Working in herdr-hub

This repository holds portable configuration alongside the local state produced by Pi, Codex and Herdr App. The setup scripts point each tool at a home inside the checkout.

| Environment variable | Repository path | Owns |
| --- | --- | --- |
| `PI_CODING_AGENT_DIR` | `agents/pi/` | Pi settings, model overrides, package declarations, extensions and skills |
| `CODEX_HOME` | `agents/codex/` | Codex instructions, custom skills and machine-local configuration |
| `HERDR_APP_HOME` | `herdr-app/` | Herdr App keys, layouts, mods and generated resources |

Use `shared/skills/` for skills shared across agents. Keep agent-specific operating instructions in [the Pi guide](agents/pi/AGENTS.md) and [the Codex guide](agents/codex/AGENTS.md).

## Making portable changes visible to Git

The root `.gitignore` starts with `*`. Every new portable file needs an explicit `!<path>` allowance. Check for an existing matching rule first. For a new location, allow each ignored parent directory before allowing the file. Keep exceptions narrow, especially inside a tool's home.

From the repository root, run `git status --short --untracked-files=all -- <path>` to verify a new file appears. If it is missing, use `git check-ignore -v --no-index -- <path>` to see the matching rule. A pattern beginning with `!` allows the path. Check a neighboring local file when widening a rule.

Never track credentials (`auth.json`), live `mcp.json`, sessions, caches, local `agents/codex/config.toml`, or Herdr-generated files such as `herdr-app/AGENTS.md` and its `*.d.ts` definitions. Use `agents/pi/mcp.json.example` for a portable, credential-free MCP example.

## Pi settings, packages and models

Edit `agents/pi/settings.json` for preferences, the default model and Pi package declarations. Run `pi update` with `PI_CODING_AGENT_DIR` set to this checkout to apply package updates. Put Pi-specific extensions in `agents/pi/extensions/` and skills in `agents/pi/skills/`.

Edit `agents/pi/models.json` for provider and model overrides. When adding a context-window override, match the exact model ID to its compaction settings in `settings.json`. Restart Pi and run `pi --list-models gpt` for GPT changes. See the [README](README.md) for the repository's model budgets.

## Codex skills and marketplace plugins

Edit custom skills in `agents/codex/skills/`. Codex manages its built-in `.system/` skills. Use local `config.toml` for machine preferences and trust. In Herdr, launch `codex --no-daemon` with `CODEX_HOME` set and omit the profile argument.

Run plugin commands from the repository root after `pnpm install --frozen-lockfile`.

- **Apply the shared inventory.** Edit `sync/plugins.yaml`, preview with `pnpm sync --dry-run`, then run `pnpm sync`. Sync installs missing Codex marketplaces and plugins, preserves existing installations and trust settings, then runs `pi update --all` after Codex succeeds.
- **Capture local changes.** After adding or removing plugins through Codex, preview with `pnpm sync:import --dry-run`. Run `pnpm sync:import` to replace the manifest with this machine's supported user-installed inventory. Review `git diff -- sync/plugins.yaml` for entries dropped from a smaller installation.
- **Verify sync changes.** Run `pnpm test`. See the [sync guide](sync/README.md) for prerequisites, manifest syntax and import behavior.

## Herdr App keys, layouts and mods

Read the generated `herdr-app/AGENTS.md` and [AGENTS.local.md](herdr-app/AGENTS.local.md) before changing the UI. If the generated guide is missing, launch Herdr App with the configured home so it initializes its resources. Put durable local instructions in `AGENTS.local.md` and portable key bindings in `herdr-app/keys.json`.

Use the app's settings for built-in appearance options. Before editing a shipped layout or mod, clone it with `layout.clone` or `mod.clone` as described in the generated guide. A cloned layout still references the original mods. Point its block at the cloned mod when changing mod code. Run `herdr-app check "$HERDR_APP_HOME/mods/<name>"` for each changed mod and inspect the layout or binding in the app.

## Bootstrap on both platforms

On macOS/Linux, source `scripts/env.sh` to set the three homes in the current shell, then run `./scripts/setup.sh`. On Windows, run `scripts/setup.ps1` in PowerShell and reopen the terminal to pick up the persisted user variables. Launch Herdr App from the refreshed environment.

When changing a home path or bootstrap step, update the corresponding behavior in `scripts/env.sh` and `scripts/setup.sh` on Unix and `scripts/setup.ps1` on Windows. Keep setup repeatable and preserve the checks that skip unavailable CLIs. Plugin sync is a separate, explicit operation.
