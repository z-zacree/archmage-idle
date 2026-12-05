# Archmage Idle Companion — v1 Design Brief (Input for `to-spec`)

This document consolidates every settled product, UX, domain, architecture, and verification decision from our discovery rounds for **Archmage Idle Companion (v1, Standard Mode)** so the `to-spec` skill can produce a complete, unambiguous implementation specification.

All domain terms follow [GLOSSARY.md](../../GLOSSARY.md). Architectural trade-offs are recorded in [docs/adr/](../adr/). Game-engine formulas are documented in [docs/game-mechanics/README.md](../game-mechanics/README.md). In-game UI references for the 13 **Skills** are in [docs/skill-page-reference/](../skill-page-reference/).

---

## 1. Product Goal & Scope

Build a **100% client-side static SPA** (**Codex-first**) for **Archmage Idle (v3.0.10, Standard Mode)** that:

1. Works immediately with **zero save required** so new and mid-game players can inspect all unlocked and locked **Skills**, **Actions**, **Items**, **Locations**, and mob drop tables.
2. Decodes local `AT1:` save exports (paste or `.txt` drag-and-drop), persists the active save in `localStorage` across visits, maintains up to **20 Save Snapshots** for progress diffing, and overlays live **Effective Values** with itemized **Stat Breakdown** popovers across the app.
3. Visualizes every **Item**'s upstream acquisition paths using a custom, deterministic, jitter-free **`sigma.js`** **Acquisition Graph**, paired with a clickable `"Used In"` downstream consumer panel.

### Scope Boundaries (v1 vs. v1.1 / Out of Scope)

| Capability | Target |
|---|---|
| **Codex** (`Overview`, `Skills`, `Items` + `/items/:id`, `Locations`) | **v1** |
| `AT1:` save decoding, `localStorage` active save persistence, & **Save Snapshot** history (up to 20, diff card on Overview) | **v1** |
| Bundled extracted v3.0.10 **Catalog** + local `app.asar` extractor script | **v1** |
| 1:1 Standard-mode **Bonus Factor** engine & Kobalte **Stat Breakdown** popovers | **v1** |
| Custom `sigma.js` **Acquisition Graph** (combat sources ranked by combat difficulty) | **v1** |
| Interactive **What-If Sandbox** (hypothetical Elixir/Cauldron/loadout overrides) | **v1.1** |
| Personalized expected items-per-hour source ranking in **Acquisition Graph** | **v1.1** |
| Interactive 64-hex world map canvas visualization | **v1.1** |
| **Turbo Mode** saves (`activeGameMode` starting with `"turbo"`) | **Out of Scope** (explicitly rejected on import) |
| Backend server / cloud accounts / manual blank-save builder | **Out of Scope** |

---

## 2. Architecture & Verified Tech Stack

See [ADR 0001](../adr/0001-client-side-spa-codex-first.md), [ADR 0002](../adr/0002-solid2-kobalte-sigma-stack.md), [ADR 0003](../adr/0003-bundled-catalog-and-engine-fidelity.md), and [ADR 0004](../adr/0004-two-tier-tdd-vitest-playwright.md).

- **Runtime & Build**: Static SPA built with **Vite 8**, **TypeScript** (`strict: true`, `jsxImportSource: "@solidjs/web"`), **Solid 2** (`solid-js@^2`, `@solidjs/web@^2`, `@solidjs/vite-plugin@^3`, `@solidjs/babel-plugin@^2`).
- **Routing**: **`@solidjs/router@^2`** (`createRouter`, `defineRoutes`) with deep-linkable routes (`/`, `/skills`, `/items`, `/items/:id`, `/locations`).
- **UI Primitives & Styling**: **`@kobalte/core@^2`** (Popovers for **Stat Breakdowns**, Dialogs for save import & **Save Snapshot** management, Tabs, Switches/Toggles) + **Tailwind CSS v4** (`@tailwindcss/vite`).
- **Graph Visualization**: **`sigma@^4`** + **`graphology`** (`^0.26`).
- **Icons**: Custom copyright-safe inline SVG icons with elemental and category color coding (no copyrighted Steam sprites; avoid Solid 1.x icon packages such as `lucide-solid`).
- **Visual Direction**: **Dark-first Arcane Observatory / High-Density Companion** — obsidian/slate surfaces, refined gold + elemental accents (Fire ember-red, Ice frost-cyan, Lightning storm-gold/violet, Chromatic prismatic), crisp `tabular-nums`, optimized for **half-screen split-view (~720–960 px wide)** alongside Steam as well as wide desktop, with responsive fallbacks on narrow screens.

---

## 3. Bundled Catalog & Extractor Requirements

- **Bundled Dataset**: Commit a normalized v3.0.10 **Catalog** JSON (`src/data/catalog-3.0.10.json`) extracted from the installed Steam client's `resources/app.asar` (`dist/assets/GameRoot-*.js`).
- **Local Extractor Script**: Provide a reproducible Node script (`scripts/extract-catalog.mjs`) that reads `app.asar` so future game patches can regenerate the **Catalog** without manual edits.
- **Complete Acquisition Coverage**: The extractor must capture all rules that live in the game's JS code in addition to static definitions:
  - All **13 Skills**, **130 Skill Milestones**, **Action Level Bonuses**, and PAR-scaled skill unlock Gold costs.
  - All **Actions** (including PAR-scaled inputs, unlock Gold costs, base XP, `selectableInputs`, `failureOutputs`, Alchemy success rates, Attunement mana costs, Mercantile 4-band funding inputs & **Commodity Swap** tables, Appraisal Study item candidate lists, Chronomancy Warp & Stabilize specs, Academy lecture topics).
  - All **405 Items** with complete `acquisitionSources` covering:
    - Standard **Action** outputs & failure outputs (e.g., Alchemy `Glass Shard`)
    - Research bonus drops (`Paper Scrap`, 4 **Epiphany** tiers, **Stone Seeker** `Silver Transcendent Stone`)
    - Runecrafting **Chromatic Rune** procs
    - Ubiquitous sources (**Souls** from all 64 combat **Locations**; **Field Research** from any non-Research **Action**)
    - **Location** combat drops, First Victory rewards, **Conquest** rewards, Scavenging drops, and Scavenging **Mysterious Artifacts**
    - Appraisal Identify outcomes (64 Location Curios + 21 Unique Artifacts)
    - **Sigilry** 5-tier outcome tables (20 scribing actions → 38 Sigils + dual **Sigil Passives**)
    - **Aspect** forging recipes (5 Aspects from Sigils + 15 Elemental **Dungeon** boss drops)
    - Gold Shop materials (`Leather Binding`, `Vial`) and all **Item Transforms** (Binding upgrades, Scrap/Glass Bundles, Tome tier upgrades)
    - **Mercantile** **Commodity Swaps** & Quest/Supporter rewards
  - Flag any item with zero valid acquisition sources in the current game version as a **`Legacy Item`** (`isLegacy: true`) so it can be clearly badged and filtered.
  - All **64 Locations** (including **15 Dungeons**) with difficulty, conquest counts, enemy HP/DPS, base Souls, drop tables, First Victory & Conquest rewards, Diplomacy tributes, and adjacent tile IDs.
  - Supporting progression tables: **24 Wizards** & 43 spells, **6 Spirit Slots** & **42 Spirits**, **48 Concept Upgrades**, **32 Mercantile Tree Nodes**, **60 Astral Web Nodes**, **5 Altered Worlds**, **8 Elixirs**, **8 Potions**, **8 Tonics**, **33 Spell Tomes**, **Runic Cauldron** buffs, **Guild Shop** (13 items), and VIP/IAP bonus tables.

---

## 4. Save Lifecycle, Guardrails & Simulation Fidelity

### 4.1 `AT1:` Codec & Validation

- **Format**: Strip `"AT1:"` → Base64-decode → XOR each byte with `"ArchmageTycoon2026xK9"` (`key.charCodeAt(i % 21)`) → `JSON.parse`.
- **Cloud Saves**: Support compact key-dictionary expansion (`{ c: 1, k: string[], d: payload }` where `"_" + idx.toString(36)` maps back to `k[idx]`). Also accept raw decoded JSON pasted directly.
- **Turbo Mode Guardrail**: Reject any save whose `activeGameMode` starts with `"turbo"` with a clear, non-destructive error message (`"Turbo mode saves are not supported yet — Standard mode only."`).
- **Version Mismatch Guardrail**: Allow Standard-mode saves whose `gameVersion` differs from the bundled **Catalog** (`3.0.10`), displaying a prominent **dismissible warning banner** stating the save version vs. catalog version.
- **Corrupted Input**: Surface a clean inline validation error without clearing an existing active save.

### 4.2 Persistence & Save Snapshot History

- Auto-persist the active imported save in `localStorage` so returning users immediately see their progress.
- Automatically record every imported save as a **Save Snapshot** (up to **20** stored locally, **deduplicated by save `timestamp`**).
- Snapshot controls: **Rename**, **Restore as Active**, **Delete**, and **Clear Active Save** (return to pure **Codex** mode).
- On **Overview**, display a **"Compare vs. Snapshot"** diff card showing signed deltas for **Completion Log %**, total **Skill Levels**, conquered **Locations**, **Gold**, and owned **Items** (distinct & total units).

### 4.3 1:1 Standard-Mode Calculation Engine

Saves store **zero** computed stats. On load, the pure TypeScript domain engine (`src/domain/`) must recompute:

1. **Skill Level & Skill Point Reconstruction**: Derive every **Skill**'s `level`, `skillPoints`, `skillPointsIntoLevel`, `skillPointsForNextLevel`, and unlocked **Skill Milestones** strictly from saved `actionExperience[].actionLevel` and `locationExperience[].actionLevel` using the exact `E8e = 1.5` / `CUe = 0.5` curve.
2. **Bonus Container Algebra (`pt`)**: Track **Multiplicative** ($M = \prod v$) and **Additive** ($S = \sum v$) **Channels** with **Actor Scope** (`all`, `archmage`, `animus`):
   - `baseValue === 0 ? S * M : baseValue * M * (1 + S)`
3. **Permanent Bonus Factor Sources**: Aggregate **Skill Milestones** (with `(2 + ngPlusTier)` scaling and **Altered World** milestone swaps & source strength multipliers), **Concept Upgrades**, **Mercantile** tree nodes, **Guild Shop** (additive channel), all unlocked **Spirits** (linear `(L - 1) / 99`), **Wizards** (Manager/Assistant passives + Commander/Acolyte), Chronomancy **Era Stability** (odd → **Echo**, even → Wizard cast speed), **Runic Cauldron** (with **Hearth** `×2` & **Crucible** `×2`), owned inventory **Sigil Passives**, equipped Loadout gear/Artifacts/**Aspects**, active per-skill **Elixirs**, **Astral Web** nodes, VIP ranks, and Attunement derived flat **Arcane Pulse** damage.
4. **Dynamic Projections & Caps**: Project **Action Level Bonuses** dynamically per `(skillId, actionLevel)`; apply **50 ms Compression** ($C = 50 / \text{rawMs}$ when $\text{rawMs} < 50\text{ ms}$), **Resource Preservation** cap (`0.95 + capIncrease`, hard cap `1.0`), **Echo** clamp `[0, 1]`, Alchemy & Sigilry **Harmonization** success formulas, and Combat Drop Chance / Drop Quantity / Soul multipliers.
5. **Completion Log**: Compute exact weighted progress (`40%` Skills, `20%` Map, `20%` Guild, `20%` Items; NG+ `0.8 * base + 0.2 * Animus`).
6. **Stat Presentation**: Display **Effective Value** as the primary tabular number (or **Base Value** when no save is loaded), paired with a Kobalte **Stat Breakdown** popover modeled directly on the in-game dark breakdown panel (`Base` → itemized `×...` / `+...%` **Bonus Factors** → `Combined` → `Total`).

---

## 5. Views & UX Specification

Navigation lives in a **collapsible sidebar** (with persistent active save badge + Import/Snapshot trigger in the header) exposing 4 deep-linkable views:

### 5.1 Overview (`/`)
- **No-Save (Codex) State**: Clean welcome / quick-import dropzone (paste `AT1:` or drop `.txt`) plus high-level **Catalog** summary tiles (13 Skills, 405 Items, 64 Locations / 15 Dungeons) with jump links into the **Codex**.
- **Save-Loaded State**:
  - **Completion Log** summary card (overall % + Skills / Map / Guild / Items / NG+ Animus bars).
  - Compact 13-**Skill** overview grid (Skill Level, SP progress bar, Milestones unlocked, click through to `/skills?skill=:id`).
  - Currencies & progression strip (Gold, Guild Marks, Guild Rank, Conquered Locations `/64`, Discovered Items, Active World / NG+ tier).
  - **"Compare vs. Snapshot"** diff card (dropdown to pick any stored **Save Snapshot** as baseline, showing deltas for Completion %, Skill Levels, Conquered Locations, Gold, Owned Items) + snapshot management controls (Rename, Restore, Delete).

### 5.2 Skills (`/skills`, deep-linkable via `?skill=<id>&action=<id>`)
- **Master-Detail Layout**: Compact rail listing all 13 **Skills** (Skill icon, Name, Skill Level, SP progress bar, locked/unlocked status). Clicking any skill opens its detail pane.
- **Shared Skill Header**: Mirrors Archmage Idle's in-game header (`Skill Level`, SP bar, skill-specific summary strip such as Field Research / Mana Pool / Timeline Eras), a **Skill Milestones** strip (Lv 10 → 100 showing unlocked vs. locked milestones and Altered World swaps), and a **`"Hide Locked"` toggle** (OFF by default — **all locked/undiscovered entries are revealed in full by default**, dimmed with a `Locked` badge and exact Gold/Level unlock requirement).
- **Game-Familiar Skill Content Layouts** (referencing [docs/skill-page-reference/](../skill-page-reference/)):
  - **Card-Grid Skills** (`Research`, `Runecraft`, `Alchemy`, `Attunement`, `Meditation` + **Concept Upgrades** sub-view, `Appraisal` Study/Identify tabs, `Mercantile` Funding + 32-node Tree, `Academy` Lectures): category filter pills + responsive **2–3 column Action Cards** showing Action Level bar, single-value **Stat Chips** (`Time` + Compression badge, `XP`, `Output`, `Preserve`, `Mana`, `Success %`) with Kobalte **Stat Breakdown** popovers, and `Requires` / `Outputs` / `Extra` item chips showing owned counts when a save is loaded. **Every item chip links directly to `/items/:id`**.
  - **4 Specialized In-Game Layouts**:
    1. **Summoning**: Active/Passive **Anchoring** header + 6 **Spirit** Slot cards expanding to all **42 Spirits** (current bonus vs. Lv 100 max bonus, slotting gold/item costs, unlocked permanent-bonus indicator).
    2. **Sigilry**: 5 Shape cards (`Circle → Hexagon`) with Paper/Stone/Bone/Essence substrate selector, Scribing Difficulty vs. live **Harmonization**, live Success % with **Stat Breakdown**, and all 5 `Possible Outcomes` linking to `/items/:id`.
    3. **Chronomancy**: Top 4-Era Timeline panel (`S/400`, live **Echo** & Wizard Cast Speed bonuses) + 5 Warp Actions + 9 Stabilize Actions.
    4. **Scavenging & Diplomacy**: Searchable **Location** list + detail panel (matching `Scavenging-skill-page.png` — location drops + adjacent conquered tile artifact search chances for Scavenging; tribute cost + Enemy DPS/HP reduction for Diplomacy).

### 5.3 Items (`/items`) & Item Detail + Acquisition Graph (`/items/:id`)
- **Items Index (`/items`)**:
  - Toggleable **Grid / List** view.
  - Instant search by item name/description.
  - Game-matching category tabs (`All`, `Materials`, `Reagents`, `Documents`, `Runes`, `Tomes`, `Alchemy`, `Sigils`, `Aspects`, `Artifacts`, `Market`).
  - Ownership / Discovery / **Legacy Item** filters (`All`, `Owned`, `Unowned`, `Discovered`, `Undiscovered`, `Legacy`) + Sort (`Default`, `Name`, `Owned Qty`, `Sell Value`).
  - Clicking any item navigates to `/items/:id`.
- **Item Detail (`/items/:id`)**:
  - Metadata header (Name, category, rarity badge, **Legacy Item** badge if applicable, sell value, owned qty & discovery status when a save is loaded, **Sigil Passive** / **Aspect** / **Elixir** / **Tome** effect card if applicable).
  - **Custom `sigma.js` Acquisition Graph**:
    - **Deterministic left-to-right layered DAG** (raw sources on left → intermediate crafts/actions → target item on right; **zero physics, zero jitter**).
    - Default **3 hops** depth + **`"Show Full Tree"`** toggle.
    - Distinct color-coded node types (`Target Item`, `Ingredient Item`, `Skill Action`, `Location / Dungeon`, `Shop / Transform`, `Special / Ubiquitous`, `Expandable Group`).
    - Edge labels showing quantity & drop/proc chance (e.g., `×2 · 15%`).
    - **Fan-In & Selectable-Input Collapsing**:
      - Collapse `selectableInputs` (e.g., Alchemy 9 Combat Reagents) into an expandable `"Any 1 of N Reagents"` group node.
      - Summarize ubiquitous sources (`"All 64 Combat Locations"` for Souls, `"Any Non-Research Action"` for Field Research).
      - Order combat/scavenging **Locations** by **combat difficulty ascending**, displaying the first 5 plus an expandable `"+N more Locations"` group node.
    - **Interactions**: Zoom in/out + Fit-to-View controls, **hover path highlighting** (dimming unrelated nodes/edges to trace the hovered branch), **save-aware state styling** (emerald highlight on owned/unlocked sources, dimmed slate on locked sources), clicking group nodes expands them in place, and **click-to-navigate** jumps to the clicked Item (`/items/:id`), Skill Action (`/skills?skill=...&action=...`), or Location (`/locations?loc=...`).
  - **`"Used In"` Downstream Panel**: Dedicated scannable clickable list beside the graph showing every **Action**, **Aspect**, **Item Transform**, **Spirit**, **Appraisal Identify**, or **Diplomacy** tribute that consumes this item (keeping the upstream DAG clean and readable).

### 5.4 Locations (`/locations`, deep-linkable via `?loc=<id>`)
- Filterable **Region-grouped** table/card view (`All`, `Neutral`, `Fire`, `Ice`, `Lightning`), **`Dungeons only`** toggle, status filter (`All`, `Conquered`, `Accessible`, `Locked`), and instant search matching **either Location name OR any dropped Item name**.
- Each Location displays: Difficulty badge, **Dungeon** badge, **Conquest** progress (`victories / required`), enemy HP/DPS & Souls per victory, First Victory & **Conquest** rewards, and its full mob drop table with live **Effective Value** drop chance & quantity + Kobalte **Stat Breakdown** popovers and clickable item chips to `/items/:id`.

---

## 6. Two-Tier TDD Contract

Per [ADR 0004](../adr/0004-two-tier-tdd-vitest-playwright.md), tests are written **before** implementation for each slice and strictly split:

1. **Vitest (`src/**/*.test.ts`) — Pure Domain Math, Graph Invariants & Store State**:
   - `AT1:` codec round-trip, Unicode escaping, cloud `{ c: 1, k, d }` dictionary expansion, Turbo rejection, corrupted input errors.
   - Bonus container **Channel** & **Actor Scope** algebra, **Skill Point → Skill Level** curve, dynamic **Action Level Bonus** projections, 50 ms **Compression**, **Resource Preservation** cap, **Completion Log**, and full save evaluation cross-checked against real v3.0.10 save fixtures.
   - **Acquisition Graph** builder invariants across all 405 **Catalog** items (cycle safety, finite deterministic coordinates, combat locations sorted by difficulty ascending, group-node collapse/expand for `selectableInputs` & `>5` locations, 3-hop vs. full-tree behavior, `"Used In"` reverse index).
   - **Save Snapshot** `localStorage` persistence, timestamp deduplication, 20-snapshot cap, Rename/Restore/Delete, and diff math.
   - **No** trivial DOM-text or snapshot unit tests.
2. **Playwright (`e2e/**/*.spec.ts`) — Real Browser Journeys**:
   - Codex-first exploration across `Overview`, `Skills` (all 13 skills, specialized layouts, `"Hide Locked"` toggle, Kobalte **Stat Breakdown** popover), `Items` (Grid/List, category/search/sort), `/items/:id` (WebGL `sigma.js` graph render, group expand, Full Tree toggle, `"Used In"` click-through), and `Locations` (region/dungeon/item-drop search).
   - Real `AT1:` save import (paste & `.txt` file upload), persistence across reload, live **Effective Value** updates, and **Save Snapshot** diffing/restoring/clearing.
   - Guardrail E2E tests: Turbo save rejection, version-mismatched Standard save warning banner (dismissible), and corrupted save error handling.
