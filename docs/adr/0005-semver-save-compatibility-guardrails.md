# ADR 0005: Major-Version Save Compatibility Guardrails

- **Status**: Accepted (amends [ADR 0001](0001-client-side-spa-codex-first.md))
- **Date**: 2026-12-24

## Context

Updating the bundled **Catalog** from game version `3.0.10` to `3.2.6` confirmed that minor and patch game releases can ship visual, UI, and performance improvements with zero changes to static **Catalog** definitions, Standard-mode formulas, or the save schema (`saveSchema = 17`). Requiring an exact `gameVersion` match would create unnecessary friction for players across minor/patch updates, whereas loading saves across major game versions risks silent miscalculation or incompatible save structures.

## Decision

1. **Reject Major-Version Mismatches**: Compare the parsed major version of the save (`gameVersion ?? appVersion`) against the bundled **Catalog** major version during save evaluation. Saves with a different major version (for example, `2.x` or `4.x` against a `3.x` **Catalog**) are rejected with `SaveDecodeError("INCOMPATIBLE_MAJOR_VERSION")` without overwriting the active **Save Snapshot**.
2. **Allow Same-Major Saves with Accuracy Warning**: Standard-mode saves sharing the bundled **Catalog**'s major version (or omitting a parseable version) load cleanly. Whenever the save's version differs from the bundled **Catalog** version, display a dismissible warning banner informing the user that calculations might not be accurate due to a version mismatch.
3. **Catalog Tracking**: Continue bundling the latest verified static **Catalog** (`src/data/catalog-<version>.json`) extracted via `scripts/extract-catalog.mjs`, updating domain formulas only when a game patch changes Standard-mode calculations or save structure.

## Consequences

- Players on earlier or newer minor/patch releases within the same major version can import **Save Snapshots** immediately without waiting for a companion update, with transparent accuracy warnings.
- Breaking major-version game updates fail fast instead of silently computing inaccurate **Effective Values**.
- If a future minor/patch release alters formulas before the companion is updated, the version-mismatch warning alerts players until the bundled **Catalog** and domain engine are updated.
