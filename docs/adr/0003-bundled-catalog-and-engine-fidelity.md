# ADR 0003: Bundled Extracted v3.0.10 Catalog and 1:1 Standard-Mode Engine

- **Status**: Accepted
- **Date**: 2026-12-06

## Context

Archmage Idle's raw `definitions-3.0.10.json` omits 178 item acquisition rules that live in the game's compiled JS bundle (Gold Shop materials, Souls, Field Research, Scrap/Glass Bundles, Chromatic Runes, Aspect Forging recipes, Sigilry outcome tables, and Scavenging/Appraisal Artifacts & Curios, plus 19 **Legacy Items**). Additionally, saved `AT1:` files store zero computed bonuses, skill levels, or completion percentages; the game recomputes everything on load.

## Decision

1. **Bundled Complete Catalog + Local Extractor**: Commit a complete, normalized v3.0.10 **Catalog** JSON (`src/data/catalog-3.0.10.json`) extracted directly from the Steam client's `app.asar` via a reproducible local script (`scripts/extract-catalog.mjs`). Every obtainable **Item** carries complete acquisition rules; genuinely unobtainable items are explicitly flagged as **Legacy Items**.
2. **1:1 Standard-Mode Simulation Core**: Implement pure TypeScript domain modules (`src/domain/`) faithfully reproducing v3.0.10 Standard-mode mechanics:
   - `AT1:` Base64 + XOR codec (including cloud `{ c: 1, k, d }` dictionary expansion).
   - Action Level → **Skill Point** → **Skill Level** recomputation (`E8e = 1.5`, `CUe = 0.5`).
   - **Bonus Factor** aggregation across **Multiplicative** and **Additive** **Channels** with **Actor Scope** (`all`, `archmage`, `animus`) and dynamic **Action Level Bonus** projections, returning full **Stat Breakdown** objects for every calculated stat.
   - All permanent bonus sources (Skill Milestones with NG+ scaling & **Altered World** swaps, Concept Upgrades, Mercantile Tree, Guild Shop, Gold Shop, unlocked **Spirits**, **Wizards**, Chronomancy **Era Stability**, **Runic Cauldron**, Inventory **Sigil Passives**, Loadout Gear/Tomes/Artifacts/Aspects, **Elixirs**, **Astral Web**, VIP/IAP, and **Animus** Cores/Modules/Sets).
   - Exact **Completion Log** calculation, 50 ms **Compression**, **Resource Preservation**, **Echo**, Sigilry **Harmonization**, and Combat Drop Chance / Qty multipliers.

## Consequences

- Future game patches require only re-running `scripts/extract-catalog.mjs` against the updated Steam `app.asar` and bumping the bundled catalog version.
- Every number shown in the UI is backed by a structured **Stat Breakdown** matching the in-game popover hierarchy (`Base` → itemized factors → `Combined` → `Effective Value`).
