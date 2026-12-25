# Endgame Systems & Save File Architecture (v3.0.10, Standard Mode)

This document covers **Chronomancy**, **Animus** (NG+1+), the **World Engine / NG+ / Astral Web**, and the complete **`AT1:` Save File Format (Schema v17)** + recomputation pipeline required to build external calculators and optimizers.

---

## 1. Chronomancy (`skillId: 9`)

### The 4 Eras & Stability Bonuses
- **4 Eras**: `Present` (`1`), `Past` (`2`), `Future` (`3`), `Void` (`4`), each leveling `0..100` (`totalStability S ∈ [0, 400]`).
- **Permanent Bonuses** (alternating by parity of $S$):
  - **Echo Chance** (`2420`, additive, odd levels): $\min(\lceil S / 2 \rceil \times 0.0015,\; 0.30) \times \text{eraStabilityEcho}$ (up to `+30%` base; `+36%` with Astral Web `Resonant Timeline` `61004`).
  - **Wizard Spell Cast Speed** (`2421`, additive, even levels): $\min(\lfloor S / 2 \rfloor \times 0.0015,\; 0.30)$ (up to `+30%`).
- **Least-Stable Era Catch-Up**: Every `60 s` real time (frozen offline), `leastStableEraMask` marks eras tied for `min(era.level)`. Astral Web `Timeline Catch-Up` (`61014`) multiplies Stability applied to those eras by `×1.25`.

### Actions (`800–813`) & Exact Formulas
Let `expRatio = sum(chronoActionLevels) / (14 * 100)`.

#### 5 Warp Actions (`800–804`, NOT Warp Token eligible)
| ID | Action | Prog Lv | Base Time | Parallel Speed Target | `base → max` Mult (`NX`) | Outputs |
|---:|---|---:|---:|---|---|---|
| `800` | Warp Combat | 1 | `5 s` | `COMBAT_SPEED_MULT` | `1.1 → 1.5` | 1 Time Crystal (`881`) |
| `801` | Warp Bazaar | 15 | `5 s` | `BAZAAR_SPEED_MULT` | `1.1 → 1.5` | 1 Time Crystal (`881`) |
| `802` | Warp Academy | 30 | `5 s` | `ACADEMY_SPEED_MULT` | `1.1 → 1.5` | 1 Time Crystal (`881`) |
| `803` | Forge Warp Token (`WARP_ROUTES`) | 45 | `12 s` | *None* | `1.0` | 1 Warp Token (`882`) |
| `804` | Warp All | 60 | `6 s` | Combat + Bazaar + Academy | `1.05 → 1.25` | 1 Time Crystal + 20% Warp Token |

- **Archmage Active Warp Multiplier**:
  $$\text{warpMult}_{\text{archmage}} = \big(\text{baseMult} + (\text{maxMult} - \text{baseMult}) \cdot \text{expRatio}\big) \times (1 + \text{CHRONOMANCY\_POTENCY})$$
- **Animus Active Warp Multiplier** (stacks **multiplicatively** with Archmage Warp!):
  $$\text{warpMult}_{\text{animus}} = 1 + \frac{\text{raw}_{\text{animus}} - 1}{5}$$

#### 9 Stabilize Actions (`805–813`, Warp Token eligible)
- Single Eras (`805–808`, Lv `5/20/35/50`, `4 s`), Era Pairs (`809–812`, Lv `65/70/75/80`, `5 s`), and Mirror (`813`, all 4 Eras, Lv `90`, `6 s`). Consume PAR-scaled **Time Crystals**.
- **Stability per Completion** (split evenly across target eras; carries over across era levels):
  $$\text{stability} = (100 + 100 \cdot \text{expRatio}) \times (1 + \text{potency}) \times \text{outputMult} \times C_{\text{comp}}$$
  *(Note: `outputMult` already includes `stabilityProduction`, e.g., Mercantile Node 29 `×3` and AL 100 `×2`.)*

#### Warp Tokens (`882`) & Warp Control
- On any non-`"warp"` Archmage action (including Stabilize, Scavenging, Diplomacy; **NOT** Appraisal Study or Animus), automatically consumes `1` Warp Token per physical completion (unless **Warp Control** is purchased & enabled) to multiply action rate by **`1.5 + warpTokenRateIncrease`** (`×1.75` with Astral Web `61003`).
- **Action-Level Rules**: `+10%` Rate / 20 AL; `+0.5%` Chronomancy Potency / 1 AL; `×2` Output / 100 AL.
- **Key Milestones**: Lv10 `×1.15` Global Rate, Lv20 `×1.5` Unlock Discount, Lv30 `×1.5` Research XP, Lv40 `×1.1` Global XP, Lv50 `+3%` Echo, Lv60 `×1.5` Appraisal Rate, Lv80 `+5%` Potency, Lv90 `×1.5` Sigilry XP, Lv100 `×1.1` Global Output.

---

## 2. Animus (NG+1+ Parallel Automation Engine)

### Unlock & 3 Core Sockets
- **System Unlock**: Any NG+1+ profile (`activeNgPlusTier > 0`).
- **Socket 0 (Primary)**: Unlocked immediately in NG+1+.
- **Socket 1 (Auxiliary 1)**: Unlocks at **`20%` Completion Log**.
- **Socket 2 (Auxiliary 2)**: Unlocks via IAP `ANIMUS_AUGMENT` (also grants Animus-scoped `×1.1` XP & `×1.1` Output).

### 13 Cores, 39 Components & Calibration
- **13 Cores (`3000–3012`)**: 1 per skill. Each Core has **6 Module Sockets**: `2 Cognition` (`3100–3112`), `2 Frame` (`3200–3212`), `2 Implement` (`3300–3312`).
- **Component Ranks (`0..3`)**: Dormant (0, unequippable) → Awakened (1) → Refined (2) → Perfected (3).
  - **Calibration** is a **non-consuming inventory ownership check** (2 options A/B per rank, 2 cross-skill items each, scaled by `animusCalibrationRequirement`, `×0.8` via Astral Web `61079`). All 117 ranks count for **`20%` of NG+ Completion Log**.
  - **4 Stat Curves** (`front / steady / late / mid` at Ranks 1/2/3):
    - XP or Output Mult: up to `1.22 / 1.26 / 1.30 / 1.28`
    - Action Rate Mult: up to `1.11 / 1.12 / 1.14 / 1.13`
    - Preserve Additive: up to `+6% / +7% / +9% / +8%`
- **13 Skill Set Bonuses** (equip 2 or 3 modules of the same skill on a Core):
  - **Research**: 2pc `×1.5` Docs | 3pc `×2` Epiphany chances
  - **Runecrafting**: 2pc `+15%` Preserve | 3pc `×3` Chromatic chance & `×2` Chromatic output
  - **Alchemy**: 2pc `+10%` Success | 3pc `×20` Glass Shard output & `+20%` bonus shard proc on success
  - **Meditation**: 2pc `×2` Stone chance | 3pc `×2` Stone output
  - **Summoning**: 2pc `-30%` Anchor Soul cost | 3pc `×2` Anchor XP to lowest-level slotted Spirit
  - **Chronomancy**: 2pc `×2` Stability | 3pc `×5` Stability *(replaces 2pc)*
  - **Sigilry**: 2pc `-50%` Scribing Difficulty | 3pc `×4` Sigilry output
  - **Scavenging**: 2pc `×1.5` Artifact drop chance | 3pc `30%` Animus output on non-artifacts at active combat tile
  - **Appraisal**: 2pc `+25%` Study Preserve | 3pc `×2` Appraisal XP when preserved
  - **Mercantile**: 2pc `+30%` Preserve on non-gold Funding inputs | 3pc `×3` Commodity Swap output
  - **Attunement**: 2pc `-35%` Mana cost | 3pc `×3` Mana Regen while running/waiting on Attunement
  - **Diplomacy**: 2pc `0` Gold & `-25%` item tribute | 3pc `-15%` Enemy HP at active combat tile
  - **Academy**: 2pc `×1.5` Wizard XP | 3pc Wizards train `+2` levels past cap (up to Lv 102)

### Core Resonance & Water-Filling Scheduler
- **Core Resonance (`0..1` per Core)**:
  - Inactive Cores charge linearly over **`48 hours`** (`0 → 1`).
  - The currently executing Core drains linearly over **`30 minutes`** (`1 → 0`), granting `resonanceXpMult = 1 + 2 * avgCharge ∈ [1.0, 3.0]` (**up to `3×` XP**)!
- **Speed & Time-Share Allocation**:
  - Base rate: **`0.1×`** for Socket 0; **`0.2×`** (`0.1 × 2.0`) for Auxiliary Sockets 1 & 2, multiplied by equipped component `actionRateMultiplier` and Animus-scoped skill rate.
  - Time shares: `[100%]` (1 socket), `[90%, 10%]` (2 sockets), `[80%, 10%, 10%]` (3 sockets). Scheduler picks the enabled socket minimizing `accumulatedTimeMs[s] / share[s]`.
  - **Primary Priority**: If Socket 0 cannot afford/run its action, Auxiliary sockets pause until Socket 0 can proceed.
- **Isolation Rules**: Animus runs fully in parallel with Archmage, shares inventory/Gold/Mana/Souls/Elixirs/Field Research, never procs Echo, never consumes Warp Tokens, and handles its own `sigilryRecoveryRemainingMs` stun without stunning the Archmage.

---

## 3. World Engine / NG+ / Astral Web

### Completion Log Exact Weights
1. **Skills (`40%` of base)**: Average of `(unlockedSkillLevels / 1300)` and `(trackedActionAndLocLevels / (N * 100))`.
2. **Combat / Map (`20%` of base)**: `conqueredLocations / 64`.
3. **Guild (`20%` of base)**: Equal average of `completedQuests / totalQuests`, `unlockedWizards / 24`, and `sum(unlockedWizardLevels) / 2400`.
4. **Items (`20%` of base)**: `discoveredCountedItems / totalCountedItems`.
5. **Final Score**:
   - **Standard (`tier = 0`)**: `baseTotal` (`0..100%`)
   - **NG+1+ (`tier >= 1`)**: `0.8 * baseTotal + 0.2 * (sum(animusComponentRanks) / 117 * 100)`

### NG+ Milestone Scaling & Mirroring
- **Skill Milestone Scaling**: Standard (`tier = 0`) applies `2×` raw milestone bonus; NG+`N` applies `(2 + N)×` raw bonus (i.e., `×(2 + N) / 2` relative to Standard). Special `ngPlusAdditiveBonusPerTier` milestones add `perTier * N`.
- **World Engine Unlocks**: `unlocked = true` in NG+1; `worldsUnlocked = true` upon first `100%` Completion Log in NG+1+.
- **Tier >= 2 Mirroring**: `tier >= 2` profiles mirror the highest-point NG+1 profile's Astral Web (cannot earn shards or edit directly); entering an Altered World spawns a fresh `standard_ng_plus_1` altered-world profile.

### The 5 Altered Worlds (`60001–60005`)
Players must complete (`100%`) all 5 Altered Worlds in `rosterCycle.worlds` before the cycle resets.

| ID | World Name | Swapped Skill Milestone Pairs | Amplified Bonus Sources |
|---:|---|---|---|
| `60000` | Base NG+ | *(none)* | *(none)* |
| `60001` | **War Market** | `Research ↔ Diplomacy`, `Alchemy ↔ Attunement` | Mercantile `×2.0`, Spirits `×1.5` |
| `60002` | **Wizard's Dominion** | `Runecrafting ↔ Academy`, `Sigilry ↔ Mercantile` | Wizards `×1.25`, Tomes `×1.25` |
| `60003` | **Echo Workshop** | `Alchemy ↔ Chronomancy`, `Appraisal ↔ Summoning` | Alchemy `×1.5`, Sigils `×1.25` |
| `60004` | **Serene Concord** | `Meditation ↔ Chronomancy`, `Diplomacy ↔ Scavenging` | Meditation `×1.25`, Diplomacy `×1.5` |
| `60005` | **Relic Exchange** | `Attunement ↔ Sigilry`, `Research ↔ Diplomacy` | Artifacts `×2.0`, Aspects `×1.2` |

### Astral Web (60-Node Hex Tree, `61000–61089`)
- **Structure**: 4 concentric hex rings (`6 + 12 + 18 + 24 = 60` nodes). 6 Ring-1 starter nodes (`61000, 61015, 61030, 61045, 61060, 61075`) start discovered. Allocating any node discovers its hex neighbors.
- **Astral Shards**: Earned in NG+1 at **`1` per `10%` Completion Log** (`0..10`/cycle), **`+1` per Altered World first clear** (max `5`), plus `2` per owned VIP+ pack (max `10`).
- **Respec Credits**: `+1` on any `100%` clear, `+1` per VIP+ pack, and automatic `+1` refill every **`72 hours`** when at `0`. Respec clears `allocated` while keeping `discovered`.
- **High-Impact Astral Web Nodes**:
  - *Speed (`61000–61014`)*: `61001` Echo `+2%`, `61002` Combat Prep `×0.9`, `61003` Warp Token `+0.25` (`×1.75`), `61004` Era Stability Echo `×1.2` (`36%` max), `61005` Field Research Cap `×1.1`, `61014` Least-Stable Era `×1.25`.
  - *Learning (`61015–61029`)*: `61016` Self-Study Decay Red. `+10%`, `61017` Appraisal Outcome Lv `-1`, `61018` Insight Buildup `×1.2`, `61019` Passive Anchor XP `×1.25`, `61022` Frontier Diplomacy `×1.5`, `61023` Beginner's Mind Early Concept XP `×2`, **`61024` Continuous Learning (Online XP Carryover)**, **`61025` Wizards Start Lv 10**, **`61026` Spirits Start Lv 5**, `61029` Chromatic Wizard XP `×2`.
  - *Production (`61030–61044`)*: `61031` Alchemy Success `+5%`, `61034` Chromatic `+5%`, `61035` Sigilry Success `+5%`, `61036` Adjacent Artifact `×1.25`, `61038` Attunement Mismatch `×1.2`, `61039` Unowned Sigil Weight `×2`, `61040` Skilling Artifact Strength `×1.2`, `61041` Cauldron Drain `×0.9`, **`61044` Preserve Cap `+1%` (95% → 96%)**.
  - *Economy (`61045–61059`)*: `61046` Artifact Stockpile `+10`, `61050/61051/61052` Skill/Bazaar/Binding Cost `×0.8`, `61053` Tome Sale `×5`, `61054` Direct Sale `×2`, `61056` Alchemy Failure Preservation, `61057` Patient Auctions (`×0.5` speed / `×2.2` value), `61059` Commodity Swap Output `×2`.
  - *Combat (`61060–61074`)*: `61060` Mana Regen `×1.2`, `61061` Ice Combat Drop Qty `×1.25`, `61062` Lightning Souls `×1.1`, **`61063` Deep Reserves (Barrier Strain threshold `50% → 25%`)**, `61064` Combat Drop Qty `×1.1`, `61074` Swift Victory Qty `×2`.
  - *Animus (`61075–61089`)*: `61075–61078` Animus-scoped Output/Speed/XP `×1.1` & Preserve `+5%`, `61079` Calibration Req `×0.8`, **`61089` Finish Line XP `×2` (AL 96–99)**.

### World Transition: Persist vs. Reset
- **Persists**: `worldEngine` (Shards, Astral Web `allocated`/`discovered`, Respec credits, `firstClears`, `rosterCycle`, `history`), `iap`, `vip`, `navigation`, `tutorial`, `versionNotes`, `cloudSync`.
- **Resets Completely**: All gameplay managers (`player`, `xp`, `skills`, `inventory`, `quests`, `map`, `battle`, `wizards`, `shop`, `conceptUpgrades`, `elixirs`, `chronomancy`, `sigilry`, `scavenging`, `diplomacy`, `appraisal`, `mercantile`, `bazaar`, `unlock`, `actionUnlock`, `guildShop`, `mana`, `research`, `cauldron`, `spirits`, `academy`, **`animus`** cores/ranks/loadouts/resonance). Starting levels (`Lv10` Wizards / `Lv5` Spirits) re-apply immediately if allocated.

---

## 4. Save File Formats (`AT1:` & `AT2:`) & Schema v17

### Exact Encoding / Decoding Algorithm
- **Prefixes**: `"AT1:"` (uncompressed) and `"AT2:"` (raw DEFLATE compressed) — case-sensitive, independent of `gameVersion` and `version`.
- **Shared XOR Key**: `"ArchmageTycoon2026xK9"` (length `21`, ASCII bytes starting at index `0` of the decoded payload, not the prefix).
- **Shared Prefix Pipeline (Decode)**:
  1. Read as UTF-8, strip optional leading UTF-8 BOM (`\uFEFF`), and trim surrounding whitespace.
  2. Detect exact `"AT1:"` or `"AT2:"` prefix and remove the 4-character prefix.
  3. Base64-decode the remainder into raw bytes.
  4. XOR byte `i` with `keyBytes[i % 21]`.
- **`AT1:` Decode**: UTF-8 decode the XORed bytes (strict, no silent replacement) → `JSON.parse`.
- **`AT2:` Decode**: Decompress the XORed bytes with **raw DEFLATE** (`wbits=-15` / `inflateRaw`, no zlib or gzip wrapper) → UTF-8 decode → `JSON.parse`.
- **Cloud Saves** wrap the JSON in a compact key dictionary `{ c: 1, k: string[], d: payload }` before encoding (keys replaced with `"_" + index.toString(36)`). Local exports (`encoded-save-file.txt`) use raw JSON without `{ c: 1 }`.

### Schema v17 Top-Level Structure (44 Keys)
- **6 Metadata Keys**: `version` (`17`), `appVersion` (`"3.0.10"`), `gameVersion` (`"3.0.10"`), `timestamp`, `activeGameMode` (`"standard"` or `"standard_ng_plus_<N>"`), `lastInteraction`.
- **38 Manager Keys**: `player`, `resources`, `xp`, `skills`, `inventory`, `quests`, `map`, `wizards`, `battle`, `shop`, `conceptUpgrades`, `elixirs`, `chronomancy`, `sigilry`, `scavenging`, `diplomacy`, `appraisal`, `mercantile`, `bazaar`, `unlock`, `actionUnlock`, `guildShop`, `iap`, `vip`, `ads`, `mana`, `research`, `cauldron`, `spirits`, `academy`, `offlineGains`, `tutorial`, `navigation`, `cloudSync`, `autoLoadout`, `versionNotes`, `animus`, `worldEngine`.

### Critical Rule for External Tools: Stored vs. Recomputed State
**The save file stores ZERO computed bonus totals, rates, DPS values, or Completion Log %.** To accurately reproduce in-game values from a decoded save + `definitions-3.0.10.json`, an external tool must replay the game's load sequence:
1. Read `activeGameMode` (sets NG+ tier & PAR curve) and `worldEngine` (applies active Altered World milestone swaps & bonus source strengths **before** computing any bonuses).
2. Recompute every Skill's `level`, `skillPoints`, `skillPointsToNextLevel`, and `experienceToNextLevel` directly from saved `xp.actionExperience[].actionLevel` and `xp.locationExperience[].actionLevel` (saved skill levels are overwritten on load).
3. Register all bonus factors from: `xp` (Skill Milestones + Attunement flat Pulse dmg), `conceptUpgrades`, `mercantile`, `guildShop`, `shop` (Stone Seeker, Lecture Efficiency), `spirits` (all unlocked spirits, not just slotted), `wizards` (Commander/Acolyte combat + Manager/Assistant passives), `chronomancy` (Era Echo/Cast Speed + active Warps), `cauldron` (current burning element + Hearth/Crucible `×2/×2`), `battle` (Loadout Tome/Artifacts/Aspect + Inventory Sigil Passives), `iap`, `vip`, `ads`, `animus` (Cores/Modules/Sets), and `worldEngine` (Astral Web nodes).
4. Project `actionLevelBonuses` dynamically at query time per `(skillId, actionLevel)` and combine with active `elixirs.selectedElixirs[skillId]`, `Field Research`, and `Warp Tokens`.
