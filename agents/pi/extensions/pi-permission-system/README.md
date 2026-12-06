# Pi Permission Policy

`config.json` preserves the former pi-hub policy: default allow, with approval for
Git commits and the listed GitHub CLI mutations/API calls.

Additional shell commands require approval:

- Common Node.js package/runtime installations and updates (npm, pnpm, yarn, Bun,
  npx/dlx, nvm, fnm, Volta, Corepack).
- Common Python package/runtime installations, updates and environment syncs
  (pip/pipx/pipenv, python/py -m pip, uv/uvx, Poetry, PDM, Conda, Mamba, pyenv, Rye).
- curl, wget, aria2c, HTTPie and listed PowerShell download forms. These are
  command-level rules: even a curl header-only request asks.
- Shell grep, egrep, fgrep and rg. Prefer Pi's fffind/ffgrep tools; those are not
  restricted by these bash rules. Plain find/ls remain allowed.

No new uninstall/remove restrictions are added. Direct `pi` commands remain
allowed, including `pi install` and `pi update --all`, as requested. Existing
GitHub extension-removal approval rules are intentionally preserved.

This is an approval policy, not a sandbox or complete network/package-manager
firewall. Globs cover common spellings, not every alias, executable path, flag
order, inline program or script. Allowed Pi commands can download/install code.
Independent Codex processes are not governed by this Pi extension. The extension
may still ask for opaque wrappers or unparseable shell commands even when their
inner command would otherwise be allowed. Session grants and higher-precedence
trusted project/local policies can alter effective behavior.

Reload Pi after changing this policy. Review prompts rather than granting broad
session approvals. Keep machine-local `config.local.json` and logs out of Git.
