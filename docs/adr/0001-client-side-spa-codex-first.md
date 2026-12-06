# ADR 0001: Client-Side Static SPA with Codex-First Entry and Local Save Snapshots

- **Status**: Accepted
- **Date**: 2026-12-06

## Context

Archmage Idle players want a fast, privacy-respecting companion tool to inspect locked game content, trace item acquisition paths, and analyze their imported `AT1:` save state alongside the Steam client (often in half-screen split view at ~720–960 px width). Hosting a backend database or user-account server adds operational overhead and friction for a single-player idle game.

## Decision

1. **Pure Client-Side Static SPA**: All save decoding (`AT1:` Base64 + XOR), bonus evaluation, and **Acquisition Graph** construction run 100% in the browser with zero backend dependencies, deployable to static hosts (GitHub Pages, Vercel, Cloudflare Pages).
2. **Codex-First Default**: The app opens immediately into the full **Codex** (`Overview`, `Skills`, `Items`, `Locations`) with no save required. Locked and undiscovered entries are revealed in full by default (dimmed with a `Locked` badge and unlock requirement), paired with an optional `"Hide Locked"` toggle.
3. **Persistent Active Save & Save Snapshot History**: Importing a Standard-mode save (via paste or `.txt` drop) persists it in `localStorage` across visits and automatically stores up to 20 timestamped **Save Snapshots** (deduplicated by save `timestamp`) with Rename, Delete, Restore-as-Active, and an Overview progress diff card.
4. **Mode & Version Guardrails**: Turbo-mode saves (`activeGameMode` starting with `"turbo"`) are explicitly rejected with an unsupported-mode message. Version-mismatched Standard-mode saves load on a best-effort basis with a dismissible warning banner.
5. **v1 Scope Boundary**: v1 ships `Overview`, `Skills`, `Items` (including `/items/:id` Sigma.js **Acquisition Graph**), `Locations`, and **Save Snapshot** history. Interactive **What-If Sandbox** overrides and the interactive 64-hex map canvas are deferred to v1.1.

## Consequences

- Zero server maintenance cost and instant local save decoding.
- Data is scoped per browser profile (`localStorage`); users who clear site storage re-import their `.txt` save.
- All views must gracefully support both **Base Value** (no save) and **Effective Value** + **Stat Breakdown** (save loaded) states.
