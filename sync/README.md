# Agent Sync

Requires Node.js 20+, pnpm, Git, Pi and a Codex CLI supporting `plugin` commands.
Sync installs missing Codex plugins, then runs `pi update --all` to update Pi itself
and its packages. Pi's package declarations and preferences stay in its settings.json;
they are not duplicated in YAML. If Codex sync fails, Pi update does not run.

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm sync --dry-run
pnpm sync
pnpm test
```

`plugins.yaml` is the shared installation manifest, not native Codex configuration:

```yaml
codex:
  marketplaces:
    ponytail:
      source: https://github.com/DietrichGebert/ponytail.git
  plugins:
    - ponytail@ponytail
```

Marketplace keys must match the names declared by their sources. Sources may be
credential-free HTTPS Git URLs or GitHub `owner/repo` shorthand. Each plugin must
reference a declared marketplace. Unknown fields and duplicate plugins are rejected.

The script honors `CODEX_HOME`; if unset, it uses this repository's `agents/codex/`.
It resolves the manifest relative to the script, not your working directory.
Pi honors `PI_CODING_AGENT_DIR`, falling back to this repository's `agents/pi/`.
Windows uses PowerShell to resolve and invoke the CLI `.cmd` or `.exe` launchers.
`--dry-run` prints the planned Pi update without executing it.

## Import native Codex installations

After using `codex plugin add` or removing a plugin locally:

```sh
pnpm sync:import --dry-run
pnpm sync:import
```

This is a manual snapshot, not a background watcher. It reads `$CODEX_HOME/config.toml`
for marketplace sources and queries `codex plugin list --json` for actual installations.
It replaces the YAML inventory with this machine's user-installed Git plugins,
including disabled ones; stale YAML plugins and unused marketplaces are removed.
Official `INSTALLED_BY_DEFAULT` plugins are excluded. Other unsupported sources,
pinned refs or sparse checkouts cause an error rather than a partial export.

The YAML records installation membership, not enabled/disabled state. Importing a
disabled plugin keeps it in the list; installing it on a new machine uses Codex's
normal enablement default. Existing plugins keep their local enablement during sync.
No credentials, hook trust hashes, project trust or general preferences are exported.

Import verifies the existing YAML and refuses malformed inventory or observed concurrent
config changes. Before writing, it saves the previous YAML as `plugins.yaml.bak`
(ignored by Git) and replaces the file via a temporary file. The backup holds the
previous changed snapshot, not a history. An unchanged import writes nothing.
`--dry-run` prints the proposed YAML without writing files. Inspect the Git diff before
committing: exporting from a machine with fewer plugins intentionally shrinks the list.

## Behavior

- Query all declared existing marketplaces before changing installation state.
- Skip marketplaces with matching sources; stop on source conflicts.
- Install missing plugins only; leave installed plugins enabled or disabled as-is.
- Never uninstall unlisted plugins, refresh existing marketplaces, or grant hook trust.
- Query failures, unexpected JSON, command failures and timeouts stop the run.
- Verify new marketplace names/sources and plugin installations after each add.
- `--dry-run` performs CLI queries but no add/remove commands. Codex itself may
  maintain its own caches during queries.

The Codex portion is additive installation sync, not version or enablement synchronization.
Sources are not pinned: installations at different times may get different versions.
Update plugins explicitly through Codex, not by deleting their cache.
After installing, review the plugin hooks in Codex `/hooks` and start a new session.

Codex commands time out after two minutes; Pi update streams output and times out
after ten minutes. Pi and unpinned packages may change version on every sync.
A failed run may have partially installed
items; inspect Codex state before retrying. There is no destructive rollback.
Keep credentials, hook trust and plugin caches local; track only this manifest,
script, tests and the root package manifest and lockfile. Setup scripts do not run sync automatically.
