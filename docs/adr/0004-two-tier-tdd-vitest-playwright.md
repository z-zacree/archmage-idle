# ADR 0004: Two-Tier TDD Contract (Vitest Domain & Store vs. Playwright E2E)

- **Status**: Accepted
- **Date**: 2026-12-06

## Context

Frontend test suites frequently degrade into brittle unit tests asserting static button text or DOM snapshots while leaving core math bugs or broken browser flows untested. This project has heavy simulation math (`AT1:` codec, bonus algebra, skill reconstruction, DAG graph construction) paired with rich interactive UI (Sigma.js WebGL canvas, Kobalte popovers, save import/persistence).

## Decision

Enforce a strict two-tier testing contract, writing tests before implementation for each feature slice:

1. **Vitest (`src/**/*.test.ts`) — Pure Domain Logic & Reactive Store Invariants**:
   - `AT1:` save codec encode/decode round-trip, cloud key-dictionary expansion, malformed-input errors, and Turbo-mode rejection.
   - Bonus **Channel** & **Actor Scope** algebra, **Stat Breakdown** factor tracing, and dynamic **Action Level Bonus** projection.
   - Skill Level & **Skill Point** reconstruction, **Completion Log**, 50 ms **Compression**, **Resource Preservation**, Sigilry **Harmonization**, and drop multiplier calculations verified against real save fixtures.
   - **Acquisition Graph** builder invariants (every non-legacy item has at least one upstream source, cycle safety, 3-hop vs. full-tree expansion, selectable-input & high-fan-in collapsing, difficulty-ordered combat sources, and downstream `"Used In"` reverse index).
   - Reactive store & `localStorage` **Save Snapshot** deduplication, 20-snapshot cap, restore/rename/delete, and snapshot diff calculations.
   - **Forbidden**: Trivial component render tests asserting static copy or DOM snapshots.
2. **Playwright (`e2e/**/*.spec.ts`) — High-Value Browser Journeys**:
   - Codex-first browsing without a save (`Overview`, `Skills` with game-familiar layouts & `"Hide Locked"` toggle, `Items` Grid/List + filters, `/items/:id` Sigma.js **Acquisition Graph** + `"Used In"` navigation, `Locations` search & drop tables).
   - Importing a real `AT1:` save via paste and `.txt` upload, verifying persistence across page reload, live **Effective Values** + Kobalte **Stat Breakdown** popovers, and **Save Snapshot** diffing/restoring.
   - Guardrail journeys: rejecting Turbo saves with a clear error message, displaying a dismissible warning banner for version-mismatched Standard saves, and handling corrupted text gracefully.

## Consequences

- Fast sub-second Vitest feedback loop on pure math and graph invariants.
- Real browser confidence on WebGL Sigma.js rendering, Kobalte focus/popover behavior, and `localStorage` persistence without mocked DOM illusions.
