---
name: std
description: Execute coding or code-review tasks under the project's coding standards. Use via `$std <task>` or whenever asked for standards-compliant code or review — reads code-organization and coding-style first, then performs the task.
---

# Standards-Loaded Coding & Review ($std)

Before doing anything else, read these files completely (paths relative to this skill directory):

1. `code-organization/rules.md` — skip if already read earlier in this conversation.
2. `coding-style/rules.md` — skip if already read earlier in this conversation. It is an index; follow it and read the matching reference under `coding-style/references/` for the task's language (e.g. `typescript.md`, `react/index.md` and its siblings).

Then execute the coding or code-review task given in the prompt, applying both standards to every file you write, edit, or review.

If invoked without a task (bare `$std`), confirm the standards are loaded and ask what to build or review.
