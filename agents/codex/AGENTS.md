# Codex Global Instructions

## 1. Third-Party Libraries & SDKs: Official Docs and Public APIs First

- **Verify the locked version first**: before writing code against any third-party library or SDK, check the exact version locked in the repository (`package.json`, lockfiles, `Cargo.lock`, etc.).
- **Read official docs and public types**: read the matching official documentation, public type definitions (`.d.ts`), and official examples before designing or writing code. Never guess APIs from training memory.
- **Map requirement to public entrypoints**: explicitly map `Requirement → Public API entrypoint → Remaining gap (if any)`. If you suspect a limitation in the library, prove it with a minimal check rather than assuming.

## 2. No Silent Workarounds, Shims, or Reinventing the Wheel

- **Use the library as designed**: always solve the problem through the library's official, public API surface.
- **Forbidden without prior approval**:
  - Writing custom shims, adapters, or polyfills to bypass a library's design;
  - Intercepting or wrapping CLI commands / environment binaries (e.g. fake `npm`/`pnpm` wrappers);
  - Re-implementing package resolution, parsing, or lifecycle logic that belongs to the library;
  - Coupling to a library's undocumented internal state or version-specific private behavior.
- **No self-assigned scope creep**: do not silently promote edge-case compatibility, extra diagnostics, or out-of-scope features into mandatory goals.

## 3. Escalate Before Building Custom Wheels

If a requirement genuinely cannot be satisfied by the library's public API:
1. **Stop before writing the workaround**. Do not implement the shim first and ask later.
2. **Report the options and trade-offs** to the user (or to the coordinating agent via `hc send` when running as a Herdr worker):
   - What the public API supports and what exact gap remains;
   - **Option A (Preferred)**: Narrow scope or align with the library's official default behavior;
   - **Option B**: Build a custom workaround/wheel, explicitly stating its maintenance cost and version-coupling risk.
3. **Wait for explicit user decision** before implementing Option B.
