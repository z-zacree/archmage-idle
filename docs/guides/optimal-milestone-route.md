# Archmage Idle (v3.2.6) — Optimal Milestone Routes (NG → NG+++)

Mathematically optimized **Milestone Routes** for **Standard Mode, Base World** from **New Game (NG)** through **New Game+++ (NG+++)**, minimizing total wall-clock time to **100% Completion Log** per run.

All domain terms follow [GLOSSARY.md](../../GLOSSARY.md). Every route is computed reproducibly by [scripts/optimize-milestone-route.mjs](../../scripts/optimize-milestone-route.mjs) using exact v3.2.6 **PAR** experience tables extracted from `app.asar` by [scripts/extract-par-tables.mjs](../../scripts/extract-par-tables.mjs) into [src/data/par-tables-3.2.6.json](../../src/data/par-tables-3.2.6.json).

---

## 1. Executive Summary & Methodology

### Benchmark Summary (Simulated Wall-Clock Time to 100% Completion Log)

| Run Tier | Milestone Scaling | Optimized Route | Reference Route | Time Saved | Notes |
|---|---|---:|---:|---:|---|
| **NG** | `×1.0` (`scale = 2`) | **39.09 h** | *(steps 1–76 missing)* | — | Fills in complete NG steps 1–130 |
| **NG+** | `×1.5` (`scale = 3`) | **27.03 h** | 51.2 h | **−24.17 h (−47.2%)** | Earns 10 **Astral Shards** (1 per 10% CL) + 2-socket **Animus** |
| **NG++** | `×2.0` (`scale = 4`) | **21.39 h** | 47.43 h | **−26.04 h (−54.9%)** | Mirrors 10-shard **Astral Web** from Step 1 |
| **NG+++** | `×2.5` (`scale = 5`) | **17.58 h** | 48.68 h | **−31.1 h (−63.89%)** | Mirrors 10-shard **Astral Web** from Step 1; `122×` late PAR XP |

> *Note on absolute hours*: Simulated hours represent active wall-clock time under uniform F2P station uptime assumptions; their primary purpose is comparing exact relative speedups between route orderings on the same v3.2.6 engine model.

### Modeling Assumptions (v3.2.6 Standard Mode, Base World)

- **F2P Baseline (VIP 0, no IAP)**: Standard `×3.0` **Field Research** boost, **1 → 2 Animus sockets** in NG+1/2/3 (`Socket 0` at 0% CL; `Socket 1` at 20% CL with exact `0.9 / 0.1` time-slice weights and `×2.0` Aux 1 speed, no **Echo**, no **Runic Cauldron**, no **Warp Tokens**).
- **Exact v3.2.6 PAR XP Curves**: Extracted `4 × 13 × 101` `ParManager.parExperienceGain` curves with both `ngPlusTier` and `ngPlusRank` set to `0..3`, early-tier pacing discount `Eje(t)` (`startTier ≤ 15`, up to `70%` discount at `t = 8`), and exact `u^1.5` **Skill Point** thresholds (cross-verified across 624 Action/Location/Spirit XP samples to `≤ 0.61%` max interpolation error).
- **Exact v3.2.6 Skill Milestone Scaling**:
  - Standard multiplicative: `1 + (raw - 1) × (2 + tier)`; standard additive: `raw × (2 + tier)`.
  - **Research Lv 60** (`Echo`): `0.10 + 0.05 × tier` → `+10% / +15% / +20% / +25%`.
  - **Attunement Lv 80** (`Mana Cost`): flat `-10%` across NG0–NG+3.
  - **Sigilry Lv 10** (`Harmonization`): `standardNgPlusTierCap: 1` → `+10` (NG), `+15` (NG+/NG++/NG+++).
- **Optimal Within-Skill SP Spreading**: Always farm the lowest-cost unlocked **Actions**, **Locations**, or **Spirits** first to hit **Skill Milestones** Lv 10–80 cheaply, deferring expensive AL 80–100 grinds until Lv 90–100 cleanup.
- **Online XP Carryover**: Disabled (max `+1 AL` per physical completion) throughout NG and early NG+1 until allocating **Astral Web** `61024 Continuous Learning` at 40% **Completion Log** in NG+1 (active from Step 1 in NG+2 and NG+3).
- **Progressive Station Stack**: Models progressive ramps for **Runic Cauldron** (`×3→×13` Archmage XP with **Hearth** + **Crucible**), **Elixirs** (**Wisp** at Alchemy 9, **Greater Wisp** at Alchemy 58), **Concept Upgrades**, **Spirits** (6-slot **Anchoring**), **Wizards** / **Self-Study**, **Era Stability**, **Sigil Passives**, **Mercantile** tree, and **Combat / Conquest** completion time.

### Why NG → NG+++ Routes Shift Mechanically in v3.2.6

1. **PAR Action XP Explodes While Action Unlock Gold Stays Flat**: Because `ParManager` recalculates expected XP gain from scaled NG+ milestones, late-tier Action XP climbs sharply (`~5.9×` in NG+1, `~29×` in NG+2, `~122×` in NG+3 for high-AL actions), whereas Action Unlock Gold stays locked to NG0 PAR gold. Result: **Gold & Action Unlock Discounts matter most in NG**, while **stacking every Global XP / Rate / Echo & Cross-Skill XP milestone before Lv 80–100 grinds becomes overwhelmingly dominant in NG+1 → NG+3**.
2. **Direct Base-World Astral Web Mirroring**: Only NG+1 earns **Astral Shards** (10 from Base NG+1; NG+2/NG+3 mirror your NG+1 build read-only). Starting NG+2 and NG+3 with `Continuous Learning`, `Beginner's Mind`, `Finish Line`, and `Experienced Wizards` eliminates early online no-carryover bottlenecks and slashes AL 96–100 cleanup time in half.
3. **Animus Parallel Pre-Leveling (NG+1/2/3)**: Even without **Echo** or **Runic Cauldron**, F2P **Animus** runs continuously in the background with **Core Resonance** (up to `×3.0` XP) and high-leverage 3-piece Skill Sets—especially **Chronomancy** (`×5` Stability → feeds Archmage **Echo**), **Meditation** (`×4` Stone drops), **Runecraft** (`×3` Chromatic proc chance), **Sigilry** (`-50%` Difficulty), and **Diplomacy** (free Gold tributes).

### F2P 10-Shard Astral Web Build Order (Base NG+1 → Mirrored to NG+2 & NG+3)

Every **Astral Web** node costs **1 Astral Shard** and requires hex-adjacency to an allocated node (or Ring 1). Base NG+1 awards 1 shard per 10% **Completion Log**:

| Shard # | Earned At | Node ID & Name | Ring | Hex Path | Why This Order |
|---:|---:|---|---:|---|---|
| 1 | 10% CL | `61000` Ring 1 Root (Research/Meditation sector) | R1 | Start | Opens shortest path to `Beginner's Mind` & `Continuous Learning` |
| 2 | 20% CL | `61019` Bridge Node | R2 | `61000 → 61019` | Stepping stone to Ring 3/4 |
| 3 | 30% CL | `61023` **Beginner's Mind** | R3 | `→ 61023` | Up to `×2.0` Meditation XP before Concept purchases (huge for NG+2/3 opener!) |
| 4 | 40% CL | `61024` **Continuous Learning** | R4 | `→ 61024` | **Unlocks online XP Carryover** — removes the 1-AL/completion online cap permanently |
| 5 | 50% CL | `61030` Ring 1 Root (Academy/Finish Line sector) | R1 | Start | Opens shortest path to `Finish Line` & `Experienced Wizards` |
| 6 | 60% CL | `61061` Bridge Node | R2 | `61030 → 61061` | Stepping stone to Ring 3/4 |
| 7 | 70% CL | `61089` **Finish Line** | R3 | `→ 61089` | **`×2.0` Action XP at AL ≥ 96** for both Archmage & **Animus** (cuts Lv 90→100 grinds in half!) |
| 8 | 80% CL | `61025` **Experienced Wizards** | R4 | `→ 61025` | **Wizards** start at Lv 10 in NG+2/NG+3 — instant passive buffs & skips early Academy grind |
| 9 | 90% CL | `61050` **Skill Scholarships** | R2 | `61000 → 61050` | `-20%` Skill unlock Gold cost (shaves 46M off Diplomacy's 230M unlock & speeds GR 2–5) |
| 10 | 100% CL | `61075` **Animus Output** *(or `61079` Easier Calibration)* | R1/R2 | R1 `61075` | Immediate permanent **Animus** throughput boost from Step 1 of NG+2 & NG+3 |

### Hard Progression Gates Quick Reference (v3.2.6 Linear Skill Chain)

| Unlock Order | Skill | Prereq Skill | Guild Rank (Quests) | Listed Gold | Action Unlock Gold Sum | Key Hard Bottleneck |
|---:|---|---|---:|---:|---:|---|
| 1–5 | **Research → Attunement → Runecraft → Summoning → Meditation** | Linear chain | GR 0 (0) | 0 → 3.5k | 16.1B–708.8B | Free / trivial initial gold |
| 6–7 | **Sigilry → Alchemy** | Meditation → Sigilry | **GR 1** (3) | 4k / 10k | 93.1B / 103.7B | Combat d2 Copper Ore, Ash Pile, Basic Fire Rune |
| 8–10 | **Academy → Scavenging → Appraisal** | Alchemy → … | **GR 2** (10) | 2.3M each | 2.8B / 0 / 82.8B | 7 of 9 Rank 1 quests + 6.9M gold |
| 11 | **Chronomancy** | Appraisal | **GR 3** (17) | 24M | 22.2B | Combat d7 + Research 9 / Runecraft 4 / Alchemy 5 |
| 12 | **Mercantile** | Chronomancy | **GR 4** (24) | 50M | 68.5B | Combat d14 + Research 18 / Attunement 16 / Sigilry 5 |
| 13 | **Diplomacy** | Mercantile | **GR 5** (31) | 230M | 0 | Combat d21 + Research 27 / Runecraft 26 / Attunement 30 |

---

## 2. New Game (NG) — Optimal Milestone Route

- **Scaling**: ×1.0 milestone baseline (scale = 2)
- **Astral Web**: 0 shards (Base NG)
- **Simulated Time to 100% Completion Log**: **39.09 h** *(Complete Steps 1–130, filling in the missing NG steps 1–76)*

### New Game (NG) — 13×10 Skill Milestone Grid

| Level | Research | Attunement | Runecraft | Summoning | Meditation | Sigilry | Alchemy | Academy | Scavenging | Appraisal | Chronomancy | Mercantile | Diplomacy |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | 1 | 5 | 2 | 16 | 3 | 7 | 6 | 10 | 11 | 12 | 15 | 29 | 35 |
| 20 | 20 | 28 | 4 | 33 | 9 | 19 | 55 | 13 | 17 | 43 | 24 | 31 | 36 |
| 30 | 21 | 34 | 8 | 59 | 25 | 22 | 80 | 14 | 18 | 44 | 27 | 32 | 38 |
| 40 | 30 | 72 | 23 | 60 | 46 | 26 | 81 | 40 | 37 | 69 | 53 | 61 | 62 |
| 50 | 54 | 91 | 39 | 84 | 47 | 51 | 82 | 41 | 42 | 70 | 57 | 68 | 63 |
| 60 | 56 | 100 | 73 | 96 | 48 | 58 | 83 | 49 | 45 | 71 | 76 | 88 | 64 |
| 70 | 67 | 101 | 74 | 105 | 52 | 66 | 118 | 50 | 85 | 75 | 77 | 89 | 65 |
| 80 | 110 | 115 | 92 | 106 | 78 | 79 | 119 | 90 | 86 | 125 | 104 | 95 | 128 |
| 90 | 114 | 116 | 102 | 107 | 99 | 93 | 120 | 94 | 87 | 126 | 113 | 97 | 129 |
| 100 | 123 | 117 | 103 | 108 | 109 | 111 | 121 | 124 | 112 | 127 | 122 | 98 | 130 |

### New Game (NG) — Ordered 1 → 130 Route (Phased)

#### Phase 1 — Foundation & Guild Ranks 0–3 (Steps 1–25)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note |
|---:|---|---|---|
| 1 | **Research 10** | Global: Action Unlock Discount ×1.3 | Starter Skill (Free); enables Field Research shop & GR0 chain |
| 2 | **Runecraft 10** | Global: Output ×1.3 | GR 0 unlock (1k g); activates **Runic Cauldron** |
| 3 | **Meditation 10** | **Global: XP ×1.4** | GR 0 unlock (3.5k g); biggest early Global XP spike |
| 4 | **Runecraft 20** | Runecraft: Elemental Rune Output ×1.5 | Sustains **Runic Cauldron** Hearth+Crucible (×3→×13 XP) |
| 5 | **Attunement 10** | Global: Spell Damage ×1.4 | GR 0 unlock (250g); scales Arcane Pulse & feeds Essences |
| 6 | **Alchemy 10** | Global: Sale Price ×1.3 | **GR 1** (10k g); unlocks **Wisp Elixir** (Lv 9, ×1.15 XP) |
| 7 | **Sigilry 10** | Sigilry: Harmonization +10 | **GR 1** (3 quests, 4k g); kills Sigilry backfire stun |
| 8 | **Runecraft 30** | Sigilry: Output ×2 | Feeds Sigilry crafting output |
| 9 | **Meditation 20** | Meditation: Output ×1.7 | Material sustain & output stepping stone |
| 10 | **Academy 10** | Global: Action Unlock Discount ×1.4 | **GR 2** (10 quests, 2.3M g); cheapest Skill (2.8B unlock gold) + **Self-Study** |
| 11 | **Scavenging 10** | Global: Combat Drop Rate ×1.25 | **GR 2** (2.3M g); requires conquered Locations |
| 12 | **Appraisal 10** | Global: Sale Price ×1.4 | **GR 2** (2.3M g); fast AL rate (+2%/AL) item sink |
| 13 | **Academy 20** | Self-Study Build Rate +10% | Stepping stone to next tier milestone |
| 14 | **Academy 30** | **Alchemy: XP ×2** | Prereq multiplier before Alchemy 20→70 |
| 15 | **Chronomancy 10** | **Global: Action Rate ×1.3** | **GR 3** (17 quests, 24M g); unlocks **Era Stability** & **Warp Tokens** |
| 16 | **Summoning 10** | Global: Souls per Battle ×1.2 | GR 0 unlock (3k g); starts 6-Spirit **Anchoring** & early passives |
| 17 | **Scavenging 20** | Scavenging: Mysterious Artifact Drop ×1.2 | Stepping stone to next tier milestone |
| 18 | **Scavenging 30** | Runecraft: Output ×2 | Material sustain & output stepping stone |
| 19 | **Sigilry 20** | Sigilry: Output ×1.8 | Material sustain & output stepping stone |
| 20 | **Research 20** | Insight Chance +10% | Stepping stone to next tier milestone |
| 21 | **Research 30** | Runecraft: Output ×2 | Doubles Runecraft output for Cauldron & Tomes |
| 22 | **Sigilry 30** | Alchemy: Output ×2 | Material sustain & output stepping stone |
| 23 | **Runecraft 40** | Global: Action Unlock Discount ×1.2 | Reduces high-tier Action Unlock Gold |
| 24 | **Chronomancy 20** | Chronomancy: Action Rate ×2 | Self/cross-skill XP/Rate accelerator |
| 25 | **Meditation 30** | Research: Output ×2 | Feeds Research Documents for all crafting skills |

#### Phase 2 — Guild Ranks 4–5 & Mid-Game Engines (Steps 26–60)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note |
|---:|---|---|---|
| 26 | **Sigilry 40** | Global: Spell Damage ×1.3 | Stepping stone to next tier milestone |
| 27 | **Chronomancy 30** | **Research: XP ×2** | Prereq multiplier before Research 40→70 |
| 28 | **Attunement 20** | Attunement: Output ×1.8 | Material sustain & output stepping stone |
| 29 | **Mercantile 10** | Global: Sale Price ×1.4 | **GR 4** (24 quests, 50M g); unlocks 32-node Mercantile Tree & Bazaar |
| 30 | **Research 40** | Global: Output ×1.2 | Boosts cross-skill material production |
| 31 | **Mercantile 20** | Mercantile: Output ×1.2 | Material sustain & output stepping stone |
| 32 | **Mercantile 30** | **Summoning: XP ×2** | Prereq multiplier before Summoning 30→100 |
| 33 | **Summoning 20** | Combat: Arcane Pulse Flat Damage +20 | Early flat **Arcane Pulse** DPS spike for Conquest |
| 34 | **Attunement 30** | Summoning: Spirit Slot Gold Discount ×2 | Cuts Spirit Slot Gold cost before Summoning push |
| 35 | **Diplomacy 10** | Global: Spell Damage ×1.3 | **GR 5** (31 quests, 230M g); unlocks global Enemy HP reduction & Spillover |
| 36 | **Diplomacy 20** | Diplomacy: Enemy DPS Reduction +10% | Stepping stone to next tier milestone |
| 37 | **Scavenging 40** | Global: Output ×1.2 | Boosts cross-skill material production |
| 38 | **Diplomacy 30** | **Runecraft: XP ×2** | Prereq multiplier before Runecraft 40→100 |
| 39 | **Runecraft 50** | Runecraft: Chromatic Rune Chance +6% | Boosts Chromatic Runes for Sigilry |
| 40 | **Academy 40** | Global: Output ×1.2 | Boosts cross-skill material production |
| 41 | **Academy 50** | Academy: Wizard XP Gain ×2 | Stepping stone to next tier milestone |
| 42 | **Scavenging 50** | Scavenging: Output ×2 | Material sustain & output stepping stone |
| 43 | **Appraisal 20** | Appraisal: Output ×2 | Material sustain & output stepping stone |
| 44 | **Appraisal 30** | **Meditation: XP ×2** | Prereq multiplier before Meditation 40→70 |
| 45 | **Scavenging 60** | Meditation: Action Rate ×2 | Self/cross-skill XP/Rate accelerator |
| 46 | **Meditation 40** | Global: Action Unlock Discount ×1.3 | Reduces high-tier Action Unlock Gold |
| 47 | **Meditation 50** | Meditation: Action Rate ×1.6 | Self/cross-skill XP/Rate accelerator |
| 48 | **Meditation 60** | **Academy: XP ×2** | Prereq before Academy mid-game push |
| 49 | **Academy 60** | **Sigilry: XP ×2** | Prereq multiplier before Sigilry 50→100 |
| 50 | **Academy 70** | **Global: XP ×1.3** | Fastest Lv 70 Global XP (113.8M NG0 XP + Self-Study) |
| 51 | **Sigilry 50** | Sigilry: Action Rate ×1.5 | Self/cross-skill XP/Rate accelerator |
| 52 | **Meditation 70** | **Global: Action Rate ×1.2** | Cheap zero-input Global Rate multiplier (`N=8`) |
| 53 | **Chronomancy 40** | Global: Action Unlock Discount ×1.2 | Reduces high-tier Action Unlock Gold |
| 54 | **Research 50** | Research: Output ×1.7 | Material sustain & output stepping stone |
| 55 | **Alchemy 20** | Alchemy: Output ×2 | Material sustain & output stepping stone |
| 56 | **Research 60** | **Global: Echo Chance +10%** | Universal Archmage XP + Output multiplier via **Echo** |
| 57 | **Chronomancy 50** | **Global: Echo Chance +6%** | Stacks **Echo** with Research 60 + Era Stability |
| 58 | **Sigilry 60** | Meditation: Output ×2 | Material sustain & output stepping stone |
| 59 | **Summoning 30** | Attunement: Output ×2 | Material sustain & output stepping stone |
| 60 | **Summoning 40** | Global: Output ×1.2 | Boosts cross-skill material production |

#### Phase 3 — Global Lv 70 Stack & Lv 80–90 Prep (Steps 61–95)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note |
|---:|---|---|---|
| 61 | **Mercantile 40** | Global: Sale Price ×1.4 | Accelerates Gold & Bazaar income |
| 62 | **Diplomacy 40** | Global: Action Unlock Discount ×1.2 | Reduces high-tier Action Unlock Gold |
| 63 | **Diplomacy 50** | Runecraft: Chromatic Rune Chance +6% | Stepping stone to next tier milestone |
| 64 | **Diplomacy 60** | **Scavenging: XP ×2** | Prereq multiplier before Scavenging 50→100 |
| 65 | **Diplomacy 70** | **Global: XP ×1.4** | **Single largest Global XP milestone in the game** |
| 66 | **Sigilry 70** | **Global: XP ×1.2** | Global XP snowball |
| 67 | **Research 70** | **Global: XP ×1.2** | Global XP snowball |
| 68 | **Mercantile 50** | Mercantile: Output ×1.8 | Material sustain & output stepping stone |
| 69 | **Appraisal 40** | Global: Action Unlock Discount ×1.3 | Reduces high-tier Action Unlock Gold |
| 70 | **Appraisal 50** | Appraisal: Action Rate ×1.6 | Self/cross-skill XP/Rate accelerator |
| 71 | **Appraisal 60** | **Attunement: XP ×2** | Prereq multiplier before Attunement 40→100 |
| 72 | **Attunement 40** | Global: Barrier +20 | Stepping stone to next tier milestone |
| 73 | **Runecraft 60** | Attunement: Output ×2 | Material sustain & output stepping stone |
| 74 | **Runecraft 70** | Global: Resource Preservation +4% | Reduces input burn across crafting skills |
| 75 | **Appraisal 70** | **Global: XP ×1.2** | Global XP snowball |
| 76 | **Chronomancy 60** | Sigilry: Output ×2 | Material sustain & output stepping stone |
| 77 | **Chronomancy 70** | **Global: XP ×1.3** | Global XP snowball |
| 78 | **Meditation 80** | Meditation: Transcendent Stone Chance ×1.2 | Stepping stone to next tier milestone |
| 79 | **Sigilry 80** | Global: Combat Drop Rate ×1.2 | Stepping stone to next tier milestone |
| 80 | **Alchemy 30** | Summoning: Spirit Slot Item Discount ×2 | Cuts Spirit Slot Item cost for Summoning |
| 81 | **Alchemy 40** | Global: Action Unlock Discount ×1.2 | Reduces high-tier Action Unlock Gold |
| 82 | **Alchemy 50** | Alchemy: Resource Preservation +10% | Material sustain & output stepping stone |
| 83 | **Alchemy 60** | **Mercantile: XP ×2** | Unlocks **Greater Wisp Elixir** (Lv 58, ×1.25 XP) + Mercantile XP |
| 84 | **Summoning 50** | Attunement: Mana Pool ×3 | Solves Attunement Mana Pool bottleneck |
| 85 | **Scavenging 70** | Global: Action Unlock Discount ×1.3 | Reduces high-tier Action Unlock Gold |
| 86 | **Scavenging 80** | Scavenging: Action Rate ×1.6 | Self/cross-skill XP/Rate accelerator |
| 87 | **Scavenging 90** | **Mercantile: XP ×2** | Prereq multiplier right before Mercantile 80→100 |
| 88 | **Mercantile 60** | Research: Output ×2 | Material sustain & output stepping stone |
| 89 | **Mercantile 70** | Global: Action Unlock Discount ×1.2 | Reduces high-tier Action Unlock Gold |
| 90 | **Academy 80** | Academy: Action Rate ×1.5 | Self/cross-skill XP/Rate accelerator |
| 91 | **Attunement 50** | Attunement: Action Rate ×1.6 | Self/cross-skill XP/Rate accelerator |
| 92 | **Runecraft 80** | Runecraft: Resource Preservation +10% | Material sustain & output stepping stone |
| 93 | **Sigilry 90** | **Diplomacy: XP ×2** | 1 of 3 Diplomacy XP Lv 90 multipliers |
| 94 | **Academy 90** | Scavenging: Output ×2 | Material sustain & output stepping stone |
| 95 | **Mercantile 80** | Mercantile: Action Rate ×1.6 | Self/cross-skill XP/Rate accelerator |

#### Phase 4 — Lv 100 Global XP Sprint & 100% Completion Cleanup (Steps 96–130)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note |
|---:|---|---|---|
| 96 | **Summoning 60** | **Scavenging: XP ×2** | Stacks with Diplomacy 60 for Scavenging XP |
| 97 | **Mercantile 90** | **Diplomacy: XP ×2** | 1 of 3 Diplomacy XP Lv 90 multipliers |
| 98 | **Mercantile 100** | **Global: XP ×1.3** | First Lv 100 Global XP (boosted by Alchemy 60 + Scavenging 90) |
| 99 | **Meditation 90** | Chronomancy: Output ×2 | Material sustain & output stepping stone |
| 100 | **Attunement 60** | **Chronomancy: XP ×2** | Prereq multiplier before Chronomancy 60→100 |
| 101 | **Attunement 70** | Global: Action Unlock Discount ×1.3 | Reduces high-tier Action Unlock Gold |
| 102 | **Runecraft 90** | **Chronomancy: XP ×2** | Self/cross-skill XP/Rate accelerator |
| 103 | **Runecraft 100** | **Global: XP ×1.3** | Lowest total XP Skill (102.5M NG0); priority Lv 100 Global XP |
| 104 | **Chronomancy 80** | Chronomancy: Potency +10% | Stepping stone to next tier milestone |
| 105 | **Summoning 70** | Global: Spell Damage ×1.2 | Stepping stone to next tier milestone |
| 106 | **Summoning 80** | Summoning: Action Rate ×1.3 | Self/cross-skill XP/Rate accelerator |
| 107 | **Summoning 90** | **Summoning: XP ×1.2** | Self/cross-skill XP/Rate accelerator |
| 108 | **Summoning 100** | **Global: XP ×1.2** | 6-Spirit Anchoring Lv 100 Global XP |
| 109 | **Meditation 100** | Global: Spell Damage ×1.2 | Final 100% Completion Log cleanup |
| 110 | **Research 80** | Research: Action Rate ×1.5 | Self/cross-skill XP/Rate accelerator |
| 111 | **Sigilry 100** | Global: Output ×1.3 | Boosts cross-skill material production |
| 112 | **Scavenging 100** | Global: Sale Price ×1.3 | 2nd highest total XP (593.7M NG0), non-XP reward — saved for last |
| 113 | **Chronomancy 90** | **Appraisal: XP ×2** | Prereq multiplier before Appraisal 80→100 |
| 114 | **Research 90** | **Attunement: XP ×2** | Prereq multiplier right before Attunement 80→100 sprint |
| 115 | **Attunement 80** | Attunement: Mana Cost -10% (flat across NG) | Stepping stone to next tier milestone |
| 116 | **Attunement 90** | Mercantile: Output ×2 | Material sustain & output stepping stone |
| 117 | **Attunement 100** | **Global: XP ×1.2** | Highest unlock gold (708.8B) & total XP (691.1M) — Lv 100 Global XP |
| 118 | **Alchemy 70** | Global: Resource Preservation +4% | Reduces input burn across crafting skills |
| 119 | **Alchemy 80** | Alchemy: Action Rate ×1.5 | Self/cross-skill XP/Rate accelerator |
| 120 | **Alchemy 90** | **Diplomacy: XP ×2** | 1 of 3 Diplomacy XP Lv 90 multipliers |
| 121 | **Alchemy 100** | **Global: XP ×1.3** | Lv 100 Global XP before final non-XP cleanup |
| 122 | **Chronomancy 100** | Global: Output ×1.2 | Boosts cross-skill material production |
| 123 | **Research 100** | Global: Spell Damage ×1.3 | Final 100% Completion Log cleanup |
| 124 | **Academy 100** | Global: Spell Damage ×1.2 | Final 100% Completion Log cleanup |
| 125 | **Appraisal 80** | Appraisal: Resource Preservation +10% | Material sustain & output stepping stone |
| 126 | **Appraisal 90** | Academy: Wizard XP Gain ×2 | Stepping stone to next tier milestone |
| 127 | **Appraisal 100** | Global: Output ×1.3 | Boosts cross-skill material production |
| 128 | **Diplomacy 80** | Diplomacy: Tribute Cost Reduction +10% | All 3 Diplomacy XP Lv 90s (Sig/Alc/Mrc) now active |
| 129 | **Diplomacy 90** | Appraisal: Output ×2 | Material sustain & output stepping stone |
| 130 | **Diplomacy 100** | Global: Barrier +20 | Final 100% Completion Log cleanup |

---

## 3. New Game+ (NG+) — Optimal Milestone Route

- **Scaling**: ×1.5 milestone delta (scale = 3)
- **Astral Web**: 0 → 10 shards earned (1 per 10% CL)
- **Simulated Time to 100% Completion Log**: **27.03 h** *(Reference route: 51.2 h — **−24.17 h / −47.2%** faster)*

### New Game+ (NG+) — 13×10 Skill Milestone Grid

| Level | Research | Attunement | Runecraft | Summoning | Meditation | Sigilry | Alchemy | Academy | Scavenging | Appraisal | Chronomancy | Mercantile | Diplomacy |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | 1 | 4 | 2 | 15 | 3 | 7 | 5 | 8 | 9 | 10 | 12 | 27 | 51 |
| 20 | 23 | 26 | 6 | 47 | 16 | 14 | 54 | 19 | 11 | 28 | 21 | 42 | 61 |
| 30 | 24 | 50 | 13 | 52 | 30 | 18 | 75 | 25 | 17 | 29 | 22 | 46 | 63 |
| 40 | 39 | 72 | 20 | 53 | 31 | 37 | 76 | 34 | 56 | 55 | 45 | 62 | 64 |
| 50 | 43 | 81 | 41 | 80 | 32 | 40 | 77 | 35 | 57 | 69 | 48 | 79 | 65 |
| 60 | 44 | 82 | 73 | 85 | 33 | 49 | 78 | 36 | 58 | 70 | 83 | 89 | 66 |
| 70 | 68 | 105 | 74 | 107 | 59 | 60 | 99 | 38 | 86 | 71 | 84 | 90 | 67 |
| 80 | 103 | 117 | 92 | 108 | 91 | 93 | 114 | 94 | 87 | 123 | 102 | 95 | 119 |
| 90 | 104 | 118 | 101 | 109 | 100 | 96 | 115 | 122 | 88 | 126 | 113 | 97 | 124 |
| 100 | 121 | 120 | 106 | 110 | 112 | 111 | 116 | 127 | 130 | 128 | 125 | 98 | 129 |

### New Game+ (NG+) — Ordered 1 → 130 Route (Phased)

#### Phase 1 — Foundation & Guild Ranks 0–3 (Steps 1–25)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |
|---:|---|---|---|---|
| 1 | **Research 10** | Global: Action Unlock Discount ×1.45 | Starter Skill (Free); enables Field Research shop & GR0 chain | 1-sock: **Meditation** *(3pc Stone farm)* |
| 2 | **Runecraft 10** | Global: Output ×1.45 | GR 0 unlock (1k g); activates **Runic Cauldron** | 1-sock: **Meditation** *(3pc Stone farm)* |
| 3 | **Meditation 10** | **Global: XP ×1.6** | GR 0 unlock (3.5k g); biggest early Global XP spike | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 4 | **Attunement 10** | Global: Spell Damage ×1.6 | GR 0 unlock (250g); scales Arcane Pulse & feeds Essences | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 5 | **Alchemy 10** | Global: Sale Price ×1.45 | **GR 1** (10k g); unlocks **Wisp Elixir** (Lv 9, ×1.15 XP) | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 6 | **Runecraft 20** | Runecraft: Elemental Rune Output ×1.75 | Sustains **Runic Cauldron** Hearth+Crucible (×3→×13 XP) | 1-sock: **Meditation** *(3pc Stone farm)* |
| 7 | **Sigilry 10** | Sigilry: Harmonization +15 (NG+1 cap) | **GR 1** (3 quests, 4k g); kills Sigilry backfire stun | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 8 | **Academy 10** | Global: Action Unlock Discount ×1.6 | **GR 2** (10 quests, 2.3M g); cheapest Skill (2.8B unlock gold) + **Self-Study** | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 9 | **Scavenging 10** | Global: Combat Drop Rate ×1.375 | **GR 2** (2.3M g); requires conquered Locations | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 10 | **Appraisal 10** | Global: Sale Price ×1.6 | **GR 2** (2.3M g); fast AL rate (+2%/AL) item sink | 1-sock: **Scavenging** |
| 11 | **Scavenging 20** | Scavenging: Mysterious Artifact Drop ×1.3 | Stepping stone to next tier milestone | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 12 | **Chronomancy 10** | **Global: Action Rate ×1.45** | **GR 3** (17 quests, 24M g); unlocks **Era Stability** & **Warp Tokens** | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 13 | **Runecraft 30** | Sigilry: Output ×2.5 | Feeds Sigilry crafting output | 1-sock: **Sigilry** *(2pc -50% Diff)* |
| 14 | **Sigilry 20** | Sigilry: Output ×2.2 | Material sustain & output stepping stone | 1-sock: **Meditation** *(3pc Stone farm)* |
| 15 | **Summoning 10** | Global: Souls per Battle ×1.3 | GR 0 unlock (3k g); starts 6-Spirit **Anchoring** & early passives | 1-sock: **Meditation** *(3pc Stone farm)* |
| 16 | **Meditation 20** | Meditation: Output ×2.05 | Material sustain & output stepping stone | 1-sock: **Scavenging** |
| 17 | **Scavenging 30** | Runecraft: Output ×2.5 | Material sustain & output stepping stone | 1-sock: **Sigilry** *(2pc -50% Diff)* |
| 18 | **Sigilry 30** | Alchemy: Output ×2.5 | Material sustain & output stepping stone | 1-sock: **Academy** |
| 19 | **Academy 20** | Self-Study Build Rate +15% | Stepping stone to next tier milestone | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 20 | **Runecraft 40** | Global: Action Unlock Discount ×1.3 | Reduces high-tier Action Unlock Gold | 1-sock: **Chronomancy** *(3pc ×5 Stability)* |
| 21 | **Chronomancy 20** | Chronomancy: Action Rate ×2.5 | Self/cross-skill XP/Rate accelerator | 1-sock: **Research** *(Field Research / Epiphanies)* |
| 22 | **Chronomancy 30** | **Research: XP ×2.5** | Prereq multiplier before Research 40→70 | 1-sock: **Research** *(Field Research / Epiphanies)* |
| 23 | **Research 20** | Insight Chance +15% | Stepping stone to next tier milestone | 1-sock: **Academy** |
| 24 | **Research 30** | Runecraft: Output ×2.5 | Doubles Runecraft output for Cauldron & Tomes | 1-sock: **Academy** |
| 25 | **Academy 30** | **Alchemy: XP ×2.5** | Prereq multiplier before Alchemy 20→70 | 1-sock: **Attunement** |

#### Phase 2 — Guild Ranks 4–5 & Mid-Game Engines (Steps 26–60)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |
|---:|---|---|---|---|
| 26 | **Attunement 20** | Attunement: Output ×2.2 | Material sustain & output stepping stone | 1-sock: **Appraisal** |
| 27 | **Mercantile 10** | Global: Sale Price ×1.6 | **GR 4** (24 quests, 50M g); unlocks 32-node Mercantile Tree & Bazaar | 1-sock: **Appraisal** |
| 28 | **Appraisal 20** | Appraisal: Output ×2.5 | Material sustain & output stepping stone | 1-sock: **Meditation** *(3pc Stone farm)* |
| 29 | **Appraisal 30** | **Meditation: XP ×2.5** | Prereq multiplier before Meditation 40→70 | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 30 | **Meditation 30** | Research: Output ×2.5 | Feeds Research Documents for all crafting skills | 2-sock (`0.9/0.1`): **Academy** |
| 31 | **Meditation 40** | Global: Action Unlock Discount ×1.45 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Academy** |
| 32 | **Meditation 50** | Meditation: Action Rate ×1.9 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Academy** |
| 33 | **Meditation 60** | **Academy: XP ×2.5** | Prereq before Academy mid-game push | 2-sock (`0.9/0.1`): **Academy** |
| 34 | **Academy 40** | Global: Output ×1.3 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 35 | **Academy 50** | Academy: Wizard XP Gain ×2.5 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 36 | **Academy 60** | **Sigilry: XP ×2.5** | Prereq multiplier before Sigilry 50→100 | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 37 | **Sigilry 40** | Global: Spell Damage ×1.45 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Academy** |
| 38 | **Academy 70** | **Global: XP ×1.45** | Fastest Lv 70 Global XP (113.8M NG0 XP + Self-Study) | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 39 | **Research 40** | Global: Output ×1.3 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 40 | **Sigilry 50** | Sigilry: Action Rate ×1.75 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 41 | **Runecraft 50** | Runecraft: Chromatic Rune Chance +9% | Boosts Chromatic Runes for Sigilry | 2-sock (`0.9/0.1`): **Mercantile** |
| 42 | **Mercantile 20** | Mercantile: Output ×1.3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 43 | **Research 50** | Research: Output ×2.05 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 44 | **Research 60** | **Global: Echo Chance +15%** | Universal Archmage XP + Output multiplier via **Echo** | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 45 | **Chronomancy 40** | Global: Action Unlock Discount ×1.3 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Mercantile** |
| 46 | **Mercantile 30** | **Summoning: XP ×2.5** | Prereq multiplier before Summoning 30→100 | 2-sock (`0.9/0.1`): **Summoning** |
| 47 | **Summoning 20** | Combat: Arcane Pulse Flat Damage +30 | Early flat **Arcane Pulse** DPS spike for Conquest | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 48 | **Chronomancy 50** | **Global: Echo Chance +9%** | Stacks **Echo** with Research 60 + Era Stability | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 49 | **Sigilry 60** | Meditation: Output ×2.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Attunement** |
| 50 | **Attunement 30** | Summoning: Spirit Slot Gold Discount ×2.5 | Cuts Spirit Slot Gold cost before Summoning push | 2-sock (`0.9/0.1`): **Summoning** |
| 51 | **Diplomacy 10** | Global: Spell Damage ×1.45 | **GR 5** (31 quests, 230M g); unlocks global Enemy HP reduction & Spillover | 2-sock (`0.9/0.1`): **Summoning** |
| 52 | **Summoning 30** | Attunement: Output ×2.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Alchemy** |
| 53 | **Summoning 40** | Global: Output ×1.3 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Alchemy** |
| 54 | **Alchemy 20** | Alchemy: Output ×2.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Appraisal** |
| 55 | **Appraisal 40** | Global: Action Unlock Discount ×1.45 | ~40% CL → unlock **Astral Web `Continuous Learning`** (online XP Carryover!) | 2-sock (`0.9/0.1`): **Scavenging** |
| 56 | **Scavenging 40** | Global: Output ×1.3 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 57 | **Scavenging 50** | Scavenging: Output ×2.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 58 | **Scavenging 60** | Meditation: Action Rate ×2.5 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 59 | **Meditation 70** | **Global: Action Rate ×1.3** | Cheap zero-input Global Rate multiplier (`N=8`) | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 60 | **Sigilry 70** | **Global: XP ×1.3** | Global XP snowball | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |

#### Phase 3 — Global Lv 70 Stack & Lv 80–90 Prep (Steps 61–95)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |
|---:|---|---|---|---|
| 61 | **Diplomacy 20** | Diplomacy: Enemy DPS Reduction +15% | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Mercantile** |
| 62 | **Mercantile 40** | Global: Sale Price ×1.6 | Accelerates Gold & Bazaar income | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 63 | **Diplomacy 30** | **Runecraft: XP ×2.5** | Prereq multiplier before Runecraft 40→100 | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 64 | **Diplomacy 40** | Global: Action Unlock Discount ×1.3 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 65 | **Diplomacy 50** | Runecraft: Chromatic Rune Chance +9% | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 66 | **Diplomacy 60** | **Scavenging: XP ×2.5** | Prereq multiplier before Scavenging 50→100 | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 67 | **Diplomacy 70** | **Global: XP ×1.6** | **Single largest Global XP milestone in the game** | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 68 | **Research 70** | **Global: XP ×1.3** | Global XP snowball | 2-sock (`0.9/0.1`): **Appraisal** |
| 69 | **Appraisal 50** | Appraisal: Action Rate ×1.9 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Attunement** |
| 70 | **Appraisal 60** | **Attunement: XP ×2.5** | Prereq multiplier before Attunement 40→100 | 2-sock (`0.9/0.1`): **Attunement** |
| 71 | **Appraisal 70** | **Global: XP ×1.3** | Global XP snowball | 2-sock (`0.9/0.1`): **Attunement** |
| 72 | **Attunement 40** | Global: Barrier +30 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 73 | **Runecraft 60** | Attunement: Output ×2.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Alchemy** |
| 74 | **Runecraft 70** | Global: Resource Preservation +6% | Reduces input burn across crafting skills | 2-sock (`0.9/0.1`): **Alchemy** |
| 75 | **Alchemy 30** | Summoning: Spirit Slot Item Discount ×2.5 | Cuts Spirit Slot Item cost for Summoning | 2-sock (`0.9/0.1`): **Mercantile** |
| 76 | **Alchemy 40** | Global: Action Unlock Discount ×1.3 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Mercantile** |
| 77 | **Alchemy 50** | Alchemy: Resource Preservation +15% | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Mercantile** |
| 78 | **Alchemy 60** | **Mercantile: XP ×2.5** | Unlocks **Greater Wisp Elixir** (Lv 58, ×1.25 XP) + Mercantile XP | 2-sock (`0.9/0.1`): **Mercantile** |
| 79 | **Mercantile 50** | Mercantile: Output ×2.2 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Summoning** |
| 80 | **Summoning 50** | Attunement: Mana Pool ×4 | Solves Attunement Mana Pool bottleneck | 2-sock (`0.9/0.1`): **Attunement** |
| 81 | **Attunement 50** | Attunement: Action Rate ×1.9 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 82 | **Attunement 60** | **Chronomancy: XP ×2.5** | Prereq multiplier before Chronomancy 60→100 | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 83 | **Chronomancy 60** | Sigilry: Output ×2.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Summoning** |
| 84 | **Chronomancy 70** | **Global: XP ×1.45** | Global XP snowball | 2-sock (`0.9/0.1`): **Summoning** |
| 85 | **Summoning 60** | **Scavenging: XP ×2.5** | Stacks with Diplomacy 60 for Scavenging XP | 2-sock (`0.9/0.1`): **Scavenging** |
| 86 | **Scavenging 70** | Global: Action Unlock Discount ×1.45 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Mercantile** |
| 87 | **Scavenging 80** | Scavenging: Action Rate ×1.9 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Mercantile** |
| 88 | **Scavenging 90** | **Mercantile: XP ×2.5** | Prereq multiplier right before Mercantile 80→100 | 2-sock (`0.9/0.1`): **Mercantile** |
| 89 | **Mercantile 60** | Research: Output ×2.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 90 | **Mercantile 70** | Global: Action Unlock Discount ×1.3 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 91 | **Meditation 80** | Meditation: Transcendent Stone Chance ×1.3 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 92 | **Runecraft 80** | Runecraft: Resource Preservation +15% | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 93 | **Sigilry 80** | Global: Combat Drop Rate ×1.3 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Academy** |
| 94 | **Academy 80** | Academy: Action Rate ×1.75 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Mercantile** |
| 95 | **Mercantile 80** | Mercantile: Action Rate ×1.9 | ~70% CL → unlock **Astral Web `Finish Line`** (×2 XP at AL ≥ 96!) | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |

#### Phase 4 — Lv 100 Global XP Sprint & 100% Completion Cleanup (Steps 96–130)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |
|---:|---|---|---|---|
| 96 | **Sigilry 90** | **Diplomacy: XP ×2.5** | 1 of 3 Diplomacy XP Lv 90 multipliers | 2-sock (`0.9/0.1`): **Mercantile** |
| 97 | **Mercantile 90** | **Diplomacy: XP ×2.5** | 1 of 3 Diplomacy XP Lv 90 multipliers | 2-sock (`0.9/0.1`): **Alchemy** |
| 98 | **Mercantile 100** | **Global: XP ×1.45** | First Lv 100 Global XP (boosted by Alchemy 60 + Scavenging 90) | 2-sock (`0.9/0.1`): **Alchemy** |
| 99 | **Alchemy 70** | Global: Resource Preservation +6% | Reduces input burn across crafting skills | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 100 | **Meditation 90** | Chronomancy: Output ×2.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 101 | **Runecraft 90** | **Chronomancy: XP ×2.5** | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 102 | **Chronomancy 80** | Chronomancy: Potency +15% | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 103 | **Research 80** | Research: Action Rate ×1.75 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Attunement** |
| 104 | **Research 90** | **Attunement: XP ×2.5** | Prereq multiplier right before Attunement 80→100 sprint | 2-sock (`0.9/0.1`): **Attunement** |
| 105 | **Attunement 70** | Global: Action Unlock Discount ×1.45 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 106 | **Runecraft 100** | **Global: XP ×1.45** | Lowest total XP Skill (102.5M NG0); priority Lv 100 Global XP | 2-sock (`0.9/0.1`): **Summoning** |
| 107 | **Summoning 70** | Global: Spell Damage ×1.3 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 108 | **Summoning 80** | Summoning: Action Rate ×1.45 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 109 | **Summoning 90** | **Summoning: XP ×1.3** | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 110 | **Summoning 100** | **Global: XP ×1.3** | 6-Spirit Anchoring Lv 100 Global XP | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 111 | **Sigilry 100** | Global: Output ×1.45 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 112 | **Meditation 100** | Global: Spell Damage ×1.3 | Final 100% Completion Log cleanup | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 113 | **Chronomancy 90** | **Appraisal: XP ×2.5** | Prereq multiplier before Appraisal 80→100 | 2-sock (`0.9/0.1`): **Alchemy** |
| 114 | **Alchemy 80** | Alchemy: Action Rate ×1.75 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Attunement** |
| 115 | **Alchemy 90** | **Diplomacy: XP ×2.5** | 1 of 3 Diplomacy XP Lv 90 multipliers | 2-sock (`0.9/0.1`): **Attunement** |
| 116 | **Alchemy 100** | **Global: XP ×1.45** | Lv 100 Global XP before final non-XP cleanup | 2-sock (`0.9/0.1`): **Attunement** |
| 117 | **Attunement 80** | Attunement: Mana Cost -10% (flat across NG) | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 118 | **Attunement 90** | Mercantile: Output ×2.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 119 | **Diplomacy 80** | Diplomacy: Tribute Cost Reduction +15% | All 3 Diplomacy XP Lv 90s (Sig/Alc/Mrc) now active | 2-sock (`0.9/0.1`): **Attunement** |
| 120 | **Attunement 100** | **Global: XP ×1.3** | Highest unlock gold (708.8B) & total XP (691.1M) — Lv 100 Global XP | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 121 | **Research 100** | Global: Spell Damage ×1.45 | Final 100% Completion Log cleanup | 2-sock (`0.9/0.1`): **Academy** |
| 122 | **Academy 90** | Scavenging: Output ×2.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Appraisal** |
| 123 | **Appraisal 80** | Appraisal: Resource Preservation +15% | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 124 | **Diplomacy 90** | Appraisal: Output ×2.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 125 | **Chronomancy 100** | Global: Output ×1.3 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Appraisal** |
| 126 | **Appraisal 90** | Academy: Wizard XP Gain ×2.5 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Academy** |
| 127 | **Academy 100** | Global: Spell Damage ×1.3 | Final 100% Completion Log cleanup | 2-sock (`0.9/0.1`): **Appraisal** |
| 128 | **Appraisal 100** | Global: Output ×1.45 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 129 | **Diplomacy 100** | Global: Barrier +30 | Final 100% Completion Log cleanup | 2-sock (`0.9/0.1`): **Scavenging** |
| 130 | **Scavenging 100** | Global: Sale Price ×1.45 | 2nd highest total XP (593.7M NG0), non-XP reward — saved for last | Any upcoming Skill (calibration) |

---

## 4. New Game++ (NG++) — Optimal Milestone Route

- **Scaling**: ×2.0 milestone delta (scale = 4)
- **Astral Web**: 10 shards mirrored from Base NG+1 at step 1
- **Simulated Time to 100% Completion Log**: **21.39 h** *(Reference route: 47.43 h — **−26.04 h / −54.9%** faster)*

### New Game++ (NG++) — 13×10 Skill Milestone Grid

| Level | Research | Attunement | Runecraft | Summoning | Meditation | Sigilry | Alchemy | Academy | Scavenging | Appraisal | Chronomancy | Mercantile | Diplomacy |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | 1 | 5 | 2 | 16 | 3 | 7 | 6 | 8 | 9 | 10 | 12 | 24 | 42 |
| 20 | 18 | 23 | 4 | 55 | 14 | 15 | 60 | 20 | 11 | 25 | 22 | 53 | 43 |
| 30 | 30 | 41 | 13 | 56 | 27 | 19 | 73 | 33 | 17 | 26 | 29 | 54 | 45 |
| 40 | 39 | 72 | 21 | 59 | 28 | 37 | 74 | 34 | 44 | 68 | 57 | 63 | 62 |
| 50 | 50 | 82 | 48 | 81 | 31 | 40 | 75 | 35 | 46 | 69 | 58 | 77 | 64 |
| 60 | 51 | 83 | 79 | 89 | 32 | 52 | 76 | 36 | 47 | 70 | 84 | 78 | 65 |
| 70 | 67 | 103 | 80 | 105 | 49 | 61 | 112 | 38 | 90 | 71 | 85 | 93 | 66 |
| 80 | 101 | 116 | 87 | 106 | 86 | 88 | 113 | 123 | 91 | 119 | 100 | 95 | 121 |
| 90 | 102 | 117 | 99 | 107 | 96 | 94 | 114 | 124 | 92 | 126 | 110 | 97 | 122 |
| 100 | 120 | 118 | 104 | 108 | 111 | 109 | 115 | 129 | 130 | 127 | 125 | 98 | 128 |

### New Game++ (NG++) — Ordered 1 → 130 Route (Phased)

#### Phase 1 — Foundation & Guild Ranks 0–3 (Steps 1–25)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |
|---:|---|---|---|---|
| 1 | **Research 10** | Global: Action Unlock Discount ×1.6 | Starter Skill (Free); enables Field Research shop & GR0 chain | 1-sock: **Meditation** *(3pc Stone farm)* |
| 2 | **Runecraft 10** | Global: Output ×1.6 | GR 0 unlock (1k g); activates **Runic Cauldron** | 1-sock: **Meditation** *(3pc Stone farm)* |
| 3 | **Meditation 10** | **Global: XP ×1.8** | GR 0 unlock (3.5k g); biggest early Global XP spike | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 4 | **Runecraft 20** | Runecraft: Elemental Rune Output ×2 | Sustains **Runic Cauldron** Hearth+Crucible (×3→×13 XP) | 1-sock: **Meditation** *(3pc Stone farm)* |
| 5 | **Attunement 10** | Global: Spell Damage ×1.8 | GR 0 unlock (250g); scales Arcane Pulse & feeds Essences | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 6 | **Alchemy 10** | Global: Sale Price ×1.6 | **GR 1** (10k g); unlocks **Wisp Elixir** (Lv 9, ×1.15 XP) | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 7 | **Sigilry 10** | Sigilry: Harmonization +15 (NG+1 cap) | **GR 1** (3 quests, 4k g); kills Sigilry backfire stun | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 8 | **Academy 10** | Global: Action Unlock Discount ×1.8 | **GR 2** (10 quests, 2.3M g); cheapest Skill (2.8B unlock gold) + **Self-Study** | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 9 | **Scavenging 10** | Global: Combat Drop Rate ×1.5 | **GR 2** (2.3M g); requires conquered Locations | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 10 | **Appraisal 10** | Global: Sale Price ×1.8 | **GR 2** (2.3M g); fast AL rate (+2%/AL) item sink | 1-sock: **Scavenging** |
| 11 | **Scavenging 20** | Scavenging: Mysterious Artifact Drop ×1.4 | Stepping stone to next tier milestone | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 12 | **Chronomancy 10** | **Global: Action Rate ×1.6** | **GR 3** (17 quests, 24M g); unlocks **Era Stability** & **Warp Tokens** | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 13 | **Runecraft 30** | Sigilry: Output ×3 | Feeds Sigilry crafting output | 1-sock: **Meditation** *(3pc Stone farm)* |
| 14 | **Meditation 20** | Meditation: Output ×2.4 | Material sustain & output stepping stone | 1-sock: **Sigilry** *(2pc -50% Diff)* |
| 15 | **Sigilry 20** | Sigilry: Output ×2.6 | Material sustain & output stepping stone | 1-sock: **Scavenging** |
| 16 | **Summoning 10** | Global: Souls per Battle ×1.4 | GR 0 unlock (3k g); starts 6-Spirit **Anchoring** & early passives | 1-sock: **Scavenging** |
| 17 | **Scavenging 30** | Runecraft: Output ×3 | Material sustain & output stepping stone | 1-sock: **Research** *(Field Research / Epiphanies)* |
| 18 | **Research 20** | Insight Chance +20% | Stepping stone to next tier milestone | 1-sock: **Sigilry** *(2pc -50% Diff)* |
| 19 | **Sigilry 30** | Alchemy: Output ×3 | Material sustain & output stepping stone | 1-sock: **Academy** |
| 20 | **Academy 20** | Self-Study Build Rate +20% | Stepping stone to next tier milestone | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 21 | **Runecraft 40** | Global: Action Unlock Discount ×1.4 | Reduces high-tier Action Unlock Gold | 1-sock: **Chronomancy** *(3pc ×5 Stability)* |
| 22 | **Chronomancy 20** | Chronomancy: Action Rate ×3 | Self/cross-skill XP/Rate accelerator | 1-sock: **Attunement** |
| 23 | **Attunement 20** | Attunement: Output ×2.6 | Material sustain & output stepping stone | 1-sock: **Appraisal** |
| 24 | **Mercantile 10** | Global: Sale Price ×1.8 | **GR 4** (24 quests, 50M g); unlocks 32-node Mercantile Tree & Bazaar | 1-sock: **Appraisal** |
| 25 | **Appraisal 20** | Appraisal: Output ×3 | Material sustain & output stepping stone | 1-sock: **Meditation** *(3pc Stone farm)* |

#### Phase 2 — Guild Ranks 4–5 & Mid-Game Engines (Steps 26–60)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |
|---:|---|---|---|---|
| 26 | **Appraisal 30** | **Meditation: XP ×3** | Prereq multiplier before Meditation 40→70 | 1-sock: **Meditation** *(3pc Stone farm)* |
| 27 | **Meditation 30** | Research: Output ×3 | Feeds Research Documents for all crafting skills | 1-sock: **Chronomancy** *(3pc ×5 Stability)* |
| 28 | **Meditation 40** | Global: Action Unlock Discount ×1.6 | Reduces high-tier Action Unlock Gold | 1-sock: **Chronomancy** *(3pc ×5 Stability)* |
| 29 | **Chronomancy 30** | **Research: XP ×3** | Prereq multiplier before Research 40→70 | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 30 | **Research 30** | Runecraft: Output ×3 | Doubles Runecraft output for Cauldron & Tomes | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 31 | **Meditation 50** | Meditation: Action Rate ×2.2 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Academy** |
| 32 | **Meditation 60** | **Academy: XP ×3** | Prereq before Academy mid-game push | 2-sock (`0.9/0.1`): **Academy** |
| 33 | **Academy 30** | **Alchemy: XP ×3** | Prereq multiplier before Alchemy 20→70 | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 34 | **Academy 40** | Global: Output ×1.4 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 35 | **Academy 50** | Academy: Wizard XP Gain ×3 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 36 | **Academy 60** | **Sigilry: XP ×3** | Prereq multiplier before Sigilry 50→100 | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 37 | **Sigilry 40** | Global: Spell Damage ×1.6 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Academy** |
| 38 | **Academy 70** | **Global: XP ×1.6** | Fastest Lv 70 Global XP (113.8M NG0 XP + Self-Study) | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 39 | **Research 40** | Global: Output ×1.4 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 40 | **Sigilry 50** | Sigilry: Action Rate ×2 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Attunement** |
| 41 | **Attunement 30** | Summoning: Spirit Slot Gold Discount ×3 | Cuts Spirit Slot Gold cost before Summoning push | 2-sock (`0.9/0.1`): **Scavenging** |
| 42 | **Diplomacy 10** | Global: Spell Damage ×1.6 | **GR 5** (31 quests, 230M g); unlocks global Enemy HP reduction & Spillover | 2-sock (`0.9/0.1`): **Scavenging** |
| 43 | **Diplomacy 20** | Diplomacy: Enemy DPS Reduction +20% | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Scavenging** |
| 44 | **Scavenging 40** | Global: Output ×1.4 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 45 | **Diplomacy 30** | **Runecraft: XP ×3** | Prereq multiplier before Runecraft 40→100 | 2-sock (`0.9/0.1`): **Scavenging** |
| 46 | **Scavenging 50** | Scavenging: Output ×3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 47 | **Scavenging 60** | Meditation: Action Rate ×3 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 48 | **Runecraft 50** | Runecraft: Chromatic Rune Chance +12% | Boosts Chromatic Runes for Sigilry | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 49 | **Meditation 70** | **Global: Action Rate ×1.4** | Cheap zero-input Global Rate multiplier (`N=8`) | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 50 | **Research 50** | Research: Output ×2.4 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 51 | **Research 60** | **Global: Echo Chance +20%** | Universal Archmage XP + Output multiplier via **Echo** | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 52 | **Sigilry 60** | Meditation: Output ×3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Mercantile** |
| 53 | **Mercantile 20** | Mercantile: Output ×1.4 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Summoning** |
| 54 | **Mercantile 30** | **Summoning: XP ×3** | Prereq multiplier before Summoning 30→100 | 2-sock (`0.9/0.1`): **Summoning** |
| 55 | **Summoning 20** | Combat: Arcane Pulse Flat Damage +40 | Early flat **Arcane Pulse** DPS spike for Conquest | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 56 | **Summoning 30** | Attunement: Output ×3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 57 | **Chronomancy 40** | Global: Action Unlock Discount ×1.4 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Summoning** |
| 58 | **Chronomancy 50** | **Global: Echo Chance +12%** | Stacks **Echo** with Research 60 + Era Stability | 2-sock (`0.9/0.1`): **Summoning** |
| 59 | **Summoning 40** | Global: Output ×1.4 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Alchemy** |
| 60 | **Alchemy 20** | Alchemy: Output ×3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |

#### Phase 3 — Global Lv 70 Stack & Lv 80–90 Prep (Steps 61–95)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |
|---:|---|---|---|---|
| 61 | **Sigilry 70** | **Global: XP ×1.4** | Global XP snowball | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 62 | **Diplomacy 40** | Global: Action Unlock Discount ×1.4 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Mercantile** |
| 63 | **Mercantile 40** | Global: Sale Price ×1.8 | Accelerates Gold & Bazaar income | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 64 | **Diplomacy 50** | Runecraft: Chromatic Rune Chance +12% | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 65 | **Diplomacy 60** | **Scavenging: XP ×3** | Prereq multiplier before Scavenging 50→100 | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 66 | **Diplomacy 70** | **Global: XP ×1.8** | **Single largest Global XP milestone in the game** | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 67 | **Research 70** | **Global: XP ×1.4** | Global XP snowball | 2-sock (`0.9/0.1`): **Appraisal** |
| 68 | **Appraisal 40** | Global: Action Unlock Discount ×1.6 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Attunement** |
| 69 | **Appraisal 50** | Appraisal: Action Rate ×2.2 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Attunement** |
| 70 | **Appraisal 60** | **Attunement: XP ×3** | Prereq multiplier before Attunement 40→100 | 2-sock (`0.9/0.1`): **Attunement** |
| 71 | **Appraisal 70** | **Global: XP ×1.4** | Global XP snowball | 2-sock (`0.9/0.1`): **Attunement** |
| 72 | **Attunement 40** | Global: Barrier +40 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Alchemy** |
| 73 | **Alchemy 30** | Summoning: Spirit Slot Item Discount ×3 | Cuts Spirit Slot Item cost for Summoning | 2-sock (`0.9/0.1`): **Mercantile** |
| 74 | **Alchemy 40** | Global: Action Unlock Discount ×1.4 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Mercantile** |
| 75 | **Alchemy 50** | Alchemy: Resource Preservation +20% | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Mercantile** |
| 76 | **Alchemy 60** | **Mercantile: XP ×3** | Unlocks **Greater Wisp Elixir** (Lv 58, ×1.25 XP) + Mercantile XP | 2-sock (`0.9/0.1`): **Mercantile** |
| 77 | **Mercantile 50** | Mercantile: Output ×2.6 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 78 | **Mercantile 60** | Research: Output ×3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 79 | **Runecraft 60** | Attunement: Output ×3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Summoning** |
| 80 | **Runecraft 70** | Global: Resource Preservation +8% | Reduces input burn across crafting skills | 2-sock (`0.9/0.1`): **Summoning** |
| 81 | **Summoning 50** | Attunement: Mana Pool ×5 | Solves Attunement Mana Pool bottleneck | 2-sock (`0.9/0.1`): **Attunement** |
| 82 | **Attunement 50** | Attunement: Action Rate ×2.2 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 83 | **Attunement 60** | **Chronomancy: XP ×3** | Prereq multiplier before Chronomancy 60→100 | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 84 | **Chronomancy 60** | Sigilry: Output ×3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 85 | **Chronomancy 70** | **Global: XP ×1.6** | Global XP snowball | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 86 | **Meditation 80** | Meditation: Transcendent Stone Chance ×1.4 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 87 | **Runecraft 80** | Runecraft: Resource Preservation +20% | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 88 | **Sigilry 80** | Global: Combat Drop Rate ×1.4 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Summoning** |
| 89 | **Summoning 60** | **Scavenging: XP ×3** | Stacks with Diplomacy 60 for Scavenging XP | 2-sock (`0.9/0.1`): **Scavenging** |
| 90 | **Scavenging 70** | Global: Action Unlock Discount ×1.6 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Mercantile** |
| 91 | **Scavenging 80** | Scavenging: Action Rate ×2.2 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Mercantile** |
| 92 | **Scavenging 90** | **Mercantile: XP ×3** | Prereq multiplier right before Mercantile 80→100 | 2-sock (`0.9/0.1`): **Mercantile** |
| 93 | **Mercantile 70** | Global: Action Unlock Discount ×1.4 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 94 | **Sigilry 90** | **Diplomacy: XP ×3** | 1 of 3 Diplomacy XP Lv 90 multipliers | 2-sock (`0.9/0.1`): **Mercantile** |
| 95 | **Mercantile 80** | Mercantile: Action Rate ×2.2 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |

#### Phase 4 — Lv 100 Global XP Sprint & 100% Completion Cleanup (Steps 96–130)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |
|---:|---|---|---|---|
| 96 | **Meditation 90** | Chronomancy: Output ×3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Mercantile** |
| 97 | **Mercantile 90** | **Diplomacy: XP ×3** | 1 of 3 Diplomacy XP Lv 90 multipliers | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 98 | **Mercantile 100** | **Global: XP ×1.6** | First Lv 100 Global XP (boosted by Alchemy 60 + Scavenging 90) | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 99 | **Runecraft 90** | **Chronomancy: XP ×3** | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 100 | **Chronomancy 80** | Chronomancy: Potency +20% | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 101 | **Research 80** | Research: Action Rate ×2 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Attunement** |
| 102 | **Research 90** | **Attunement: XP ×3** | Prereq multiplier right before Attunement 80→100 sprint | 2-sock (`0.9/0.1`): **Attunement** |
| 103 | **Attunement 70** | Global: Action Unlock Discount ×1.6 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 104 | **Runecraft 100** | **Global: XP ×1.6** | Lowest total XP Skill (102.5M NG0); priority Lv 100 Global XP | 2-sock (`0.9/0.1`): **Summoning** |
| 105 | **Summoning 70** | Global: Spell Damage ×1.4 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 106 | **Summoning 80** | Summoning: Action Rate ×1.6 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 107 | **Summoning 90** | **Summoning: XP ×1.4** | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 108 | **Summoning 100** | **Global: XP ×1.4** | 6-Spirit Anchoring Lv 100 Global XP | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 109 | **Sigilry 100** | Global: Output ×1.6 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 110 | **Chronomancy 90** | **Appraisal: XP ×3** | Prereq multiplier before Appraisal 80→100 | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 111 | **Meditation 100** | Global: Spell Damage ×1.4 | Final 100% Completion Log cleanup | 2-sock (`0.9/0.1`): **Alchemy** |
| 112 | **Alchemy 70** | Global: Resource Preservation +8% | Reduces input burn across crafting skills | 2-sock (`0.9/0.1`): **Attunement** |
| 113 | **Alchemy 80** | Alchemy: Action Rate ×2 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Attunement** |
| 114 | **Alchemy 90** | **Diplomacy: XP ×3** | 1 of 3 Diplomacy XP Lv 90 multipliers | 2-sock (`0.9/0.1`): **Attunement** |
| 115 | **Alchemy 100** | **Global: XP ×1.6** | Lv 100 Global XP before final non-XP cleanup | 2-sock (`0.9/0.1`): **Attunement** |
| 116 | **Attunement 80** | Attunement: Mana Cost -10% (flat across NG) | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Appraisal** |
| 117 | **Attunement 90** | Mercantile: Output ×3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Appraisal** |
| 118 | **Attunement 100** | **Global: XP ×1.4** | Highest unlock gold (708.8B) & total XP (691.1M) — Lv 100 Global XP | 2-sock (`0.9/0.1`): **Appraisal** |
| 119 | **Appraisal 80** | Appraisal: Resource Preservation +20% | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 120 | **Research 100** | Global: Spell Damage ×1.6 | Final 100% Completion Log cleanup | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 121 | **Diplomacy 80** | Diplomacy: Tribute Cost Reduction +20% | All 3 Diplomacy XP Lv 90s (Sig/Alc/Mrc) now active | 2-sock (`0.9/0.1`): **Academy** |
| 122 | **Diplomacy 90** | Appraisal: Output ×3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Academy** |
| 123 | **Academy 80** | Academy: Action Rate ×2 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 124 | **Academy 90** | Scavenging: Output ×3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 125 | **Chronomancy 100** | Global: Output ×1.4 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Appraisal** |
| 126 | **Appraisal 90** | Academy: Wizard XP Gain ×3 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 127 | **Appraisal 100** | Global: Output ×1.6 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 128 | **Diplomacy 100** | Global: Barrier +40 | Final 100% Completion Log cleanup | 2-sock (`0.9/0.1`): **Academy** |
| 129 | **Academy 100** | Global: Spell Damage ×1.4 | Final 100% Completion Log cleanup | 2-sock (`0.9/0.1`): **Scavenging** |
| 130 | **Scavenging 100** | Global: Sale Price ×1.6 | 2nd highest total XP (593.7M NG0), non-XP reward — saved for last | Any upcoming Skill (calibration) |

---

## 5. New Game+++ (NG+++) — Optimal Milestone Route

- **Scaling**: ×2.5 milestone delta (scale = 5)
- **Astral Web**: 10 shards mirrored from Base NG+1 at step 1
- **Simulated Time to 100% Completion Log**: **17.58 h** *(Reference route: 48.68 h — **−31.1 h / −63.89%** faster)*

### New Game+++ (NG+++) — 13×10 Skill Milestone Grid

| Level | Research | Attunement | Runecraft | Summoning | Meditation | Sigilry | Alchemy | Academy | Scavenging | Appraisal | Chronomancy | Mercantile | Diplomacy |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | 1 | 5 | 2 | 16 | 3 | 7 | 6 | 8 | 9 | 10 | 12 | 29 | 42 |
| 20 | 18 | 27 | 4 | 55 | 14 | 15 | 57 | 20 | 11 | 28 | 23 | 53 | 43 |
| 30 | 25 | 41 | 13 | 56 | 19 | 21 | 73 | 34 | 17 | 30 | 24 | 54 | 44 |
| 40 | 26 | 66 | 22 | 60 | 31 | 38 | 74 | 35 | 46 | 62 | 58 | 63 | 67 |
| 50 | 50 | 83 | 45 | 85 | 32 | 40 | 75 | 36 | 47 | 64 | 59 | 77 | 68 |
| 60 | 51 | 96 | 79 | 86 | 33 | 52 | 76 | 37 | 48 | 65 | 81 | 78 | 69 |
| 70 | 71 | 102 | 80 | 104 | 49 | 61 | 108 | 39 | 87 | 72 | 82 | 90 | 70 |
| 80 | 100 | 116 | 91 | 105 | 84 | 92 | 113 | 123 | 88 | 121 | 99 | 93 | 117 |
| 90 | 101 | 118 | 98 | 106 | 109 | 94 | 114 | 124 | 89 | 126 | 112 | 95 | 119 |
| 100 | 122 | 120 | 103 | 107 | 110 | 111 | 115 | 125 | 130 | 127 | 128 | 97 | 129 |

### New Game+++ (NG+++) — Ordered 1 → 130 Route (Phased)

#### Phase 1 — Foundation & Guild Ranks 0–3 (Steps 1–25)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |
|---:|---|---|---|---|
| 1 | **Research 10** | Global: Action Unlock Discount ×1.75 | Starter Skill (Free); enables Field Research shop & GR0 chain | 1-sock: **Meditation** *(3pc Stone farm)* |
| 2 | **Runecraft 10** | Global: Output ×1.75 | GR 0 unlock (1k g); activates **Runic Cauldron** | 1-sock: **Meditation** *(3pc Stone farm)* |
| 3 | **Meditation 10** | **Global: XP ×2** | GR 0 unlock (3.5k g); biggest early Global XP spike | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 4 | **Runecraft 20** | Runecraft: Elemental Rune Output ×2.25 | Sustains **Runic Cauldron** Hearth+Crucible (×3→×13 XP) | 1-sock: **Meditation** *(3pc Stone farm)* |
| 5 | **Attunement 10** | Global: Spell Damage ×2 | GR 0 unlock (250g); scales Arcane Pulse & feeds Essences | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 6 | **Alchemy 10** | Global: Sale Price ×1.75 | **GR 1** (10k g); unlocks **Wisp Elixir** (Lv 9, ×1.15 XP) | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 7 | **Sigilry 10** | Sigilry: Harmonization +15 (NG+1 cap) | **GR 1** (3 quests, 4k g); kills Sigilry backfire stun | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 8 | **Academy 10** | Global: Action Unlock Discount ×2 | **GR 2** (10 quests, 2.3M g); cheapest Skill (2.8B unlock gold) + **Self-Study** | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 9 | **Scavenging 10** | Global: Combat Drop Rate ×1.625 | **GR 2** (2.3M g); requires conquered Locations | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 10 | **Appraisal 10** | Global: Sale Price ×2 | **GR 2** (2.3M g); fast AL rate (+2%/AL) item sink | 1-sock: **Scavenging** |
| 11 | **Scavenging 20** | Scavenging: Mysterious Artifact Drop ×1.5 | Stepping stone to next tier milestone | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 12 | **Chronomancy 10** | **Global: Action Rate ×1.75** | **GR 3** (17 quests, 24M g); unlocks **Era Stability** & **Warp Tokens** | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 13 | **Runecraft 30** | Sigilry: Output ×3.5 | Feeds Sigilry crafting output | 1-sock: **Meditation** *(3pc Stone farm)* |
| 14 | **Meditation 20** | Meditation: Output ×2.75 | Material sustain & output stepping stone | 1-sock: **Sigilry** *(2pc -50% Diff)* |
| 15 | **Sigilry 20** | Sigilry: Output ×3 | Material sustain & output stepping stone | 1-sock: **Scavenging** |
| 16 | **Summoning 10** | Global: Souls per Battle ×1.5 | GR 0 unlock (3k g); starts 6-Spirit **Anchoring** & early passives | 1-sock: **Scavenging** |
| 17 | **Scavenging 30** | Runecraft: Output ×3.5 | Material sustain & output stepping stone | 1-sock: **Research** *(Field Research / Epiphanies)* |
| 18 | **Research 20** | Insight Chance +25% | Stepping stone to next tier milestone | 1-sock: **Meditation** *(3pc Stone farm)* |
| 19 | **Meditation 30** | Research: Output ×3.5 | Feeds Research Documents for all crafting skills | 1-sock: **Academy** |
| 20 | **Academy 20** | Self-Study Build Rate +25% | Stepping stone to next tier milestone | 1-sock: **Sigilry** *(2pc -50% Diff)* |
| 21 | **Sigilry 30** | Alchemy: Output ×3.5 | Material sustain & output stepping stone | 1-sock: **Runecraft** *(3pc ×3 Chromatic)* |
| 22 | **Runecraft 40** | Global: Action Unlock Discount ×1.5 | Reduces high-tier Action Unlock Gold | 1-sock: **Chronomancy** *(3pc ×5 Stability)* |
| 23 | **Chronomancy 20** | Chronomancy: Action Rate ×3.5 | Self/cross-skill XP/Rate accelerator | 1-sock: **Research** *(Field Research / Epiphanies)* |
| 24 | **Chronomancy 30** | **Research: XP ×3.5** | Prereq multiplier before Research 40→70 | 1-sock: **Research** *(Field Research / Epiphanies)* |
| 25 | **Research 30** | Runecraft: Output ×3.5 | Doubles Runecraft output for Cauldron & Tomes | 1-sock: **Attunement** |

#### Phase 2 — Guild Ranks 4–5 & Mid-Game Engines (Steps 26–60)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |
|---:|---|---|---|---|
| 26 | **Research 40** | Global: Output ×1.5 | Boosts cross-skill material production | 1-sock: **Attunement** |
| 27 | **Attunement 20** | Attunement: Output ×3 | Material sustain & output stepping stone | 1-sock: **Appraisal** |
| 28 | **Appraisal 20** | Appraisal: Output ×3.5 | Material sustain & output stepping stone | 1-sock: **Meditation** *(3pc Stone farm)* |
| 29 | **Mercantile 10** | Global: Sale Price ×2 | **GR 4** (24 quests, 50M g); unlocks 32-node Mercantile Tree & Bazaar | 2-sock (`0.9/0.1`): **Appraisal** |
| 30 | **Appraisal 30** | **Meditation: XP ×3.5** | Prereq multiplier before Meditation 40→70 | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 31 | **Meditation 40** | Global: Action Unlock Discount ×1.75 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Academy** |
| 32 | **Meditation 50** | Meditation: Action Rate ×2.5 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Academy** |
| 33 | **Meditation 60** | **Academy: XP ×3.5** | Prereq before Academy mid-game push | 2-sock (`0.9/0.1`): **Academy** |
| 34 | **Academy 30** | **Alchemy: XP ×3.5** | Prereq multiplier before Alchemy 20→70 | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 35 | **Academy 40** | Global: Output ×1.5 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 36 | **Academy 50** | Academy: Wizard XP Gain ×3.5 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 37 | **Academy 60** | **Sigilry: XP ×3.5** | Prereq multiplier before Sigilry 50→100 | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 38 | **Sigilry 40** | Global: Spell Damage ×1.75 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Academy** |
| 39 | **Academy 70** | **Global: XP ×1.75** | Fastest Lv 70 Global XP (113.8M NG0 XP + Self-Study) | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 40 | **Sigilry 50** | Sigilry: Action Rate ×2.25 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Attunement** |
| 41 | **Attunement 30** | Summoning: Spirit Slot Gold Discount ×3.5 | Cuts Spirit Slot Gold cost before Summoning push | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 42 | **Diplomacy 10** | Global: Spell Damage ×1.75 | **GR 5** (31 quests, 230M g); unlocks global Enemy HP reduction & Spillover | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 43 | **Diplomacy 20** | Diplomacy: Enemy DPS Reduction +25% | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 44 | **Diplomacy 30** | **Runecraft: XP ×3.5** | Prereq multiplier before Runecraft 40→100 | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 45 | **Runecraft 50** | Runecraft: Chromatic Rune Chance +15% | Boosts Chromatic Runes for Sigilry | 2-sock (`0.9/0.1`): **Scavenging** |
| 46 | **Scavenging 40** | Global: Output ×1.5 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 47 | **Scavenging 50** | Scavenging: Output ×3.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 48 | **Scavenging 60** | Meditation: Action Rate ×3.5 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 49 | **Meditation 70** | **Global: Action Rate ×1.5** | Cheap zero-input Global Rate multiplier (`N=8`) | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 50 | **Research 50** | Research: Output ×2.75 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 51 | **Research 60** | **Global: Echo Chance +25%** | Universal Archmage XP + Output multiplier via **Echo** | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 52 | **Sigilry 60** | Meditation: Output ×3.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Mercantile** |
| 53 | **Mercantile 20** | Mercantile: Output ×1.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Summoning** |
| 54 | **Mercantile 30** | **Summoning: XP ×3.5** | Prereq multiplier before Summoning 30→100 | 2-sock (`0.9/0.1`): **Summoning** |
| 55 | **Summoning 20** | Combat: Arcane Pulse Flat Damage +50 | Early flat **Arcane Pulse** DPS spike for Conquest | 2-sock (`0.9/0.1`): **Alchemy** |
| 56 | **Summoning 30** | Attunement: Output ×3.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Alchemy** |
| 57 | **Alchemy 20** | Alchemy: Output ×3.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 58 | **Chronomancy 40** | Global: Action Unlock Discount ×1.5 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Summoning** |
| 59 | **Chronomancy 50** | **Global: Echo Chance +15%** | Stacks **Echo** with Research 60 + Era Stability | 2-sock (`0.9/0.1`): **Summoning** |
| 60 | **Summoning 40** | Global: Output ×1.5 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |

#### Phase 3 — Global Lv 70 Stack & Lv 80–90 Prep (Steps 61–95)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |
|---:|---|---|---|---|
| 61 | **Sigilry 70** | **Global: XP ×1.5** | Global XP snowball | 2-sock (`0.9/0.1`): **Appraisal** |
| 62 | **Appraisal 40** | Global: Action Unlock Discount ×1.75 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Mercantile** |
| 63 | **Mercantile 40** | Global: Sale Price ×2 | Accelerates Gold & Bazaar income | 2-sock (`0.9/0.1`): **Appraisal** |
| 64 | **Appraisal 50** | Appraisal: Action Rate ×2.5 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Attunement** |
| 65 | **Appraisal 60** | **Attunement: XP ×3.5** | Prereq multiplier before Attunement 40→100 | 2-sock (`0.9/0.1`): **Attunement** |
| 66 | **Attunement 40** | Global: Barrier +50 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 67 | **Diplomacy 40** | Global: Action Unlock Discount ×1.5 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 68 | **Diplomacy 50** | Runecraft: Chromatic Rune Chance +15% | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 69 | **Diplomacy 60** | **Scavenging: XP ×3.5** | Prereq multiplier before Scavenging 50→100 | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 70 | **Diplomacy 70** | **Global: XP ×2** | **Single largest Global XP milestone in the game** | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 71 | **Research 70** | **Global: XP ×1.5** | Global XP snowball | 2-sock (`0.9/0.1`): **Appraisal** |
| 72 | **Appraisal 70** | **Global: XP ×1.5** | Global XP snowball | 2-sock (`0.9/0.1`): **Alchemy** |
| 73 | **Alchemy 30** | Summoning: Spirit Slot Item Discount ×3.5 | Cuts Spirit Slot Item cost for Summoning | 2-sock (`0.9/0.1`): **Mercantile** |
| 74 | **Alchemy 40** | Global: Action Unlock Discount ×1.5 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Mercantile** |
| 75 | **Alchemy 50** | Alchemy: Resource Preservation +25% | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Mercantile** |
| 76 | **Alchemy 60** | **Mercantile: XP ×3.5** | Unlocks **Greater Wisp Elixir** (Lv 58, ×1.25 XP) + Mercantile XP | 2-sock (`0.9/0.1`): **Mercantile** |
| 77 | **Mercantile 50** | Mercantile: Output ×3 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 78 | **Mercantile 60** | Research: Output ×3.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 79 | **Runecraft 60** | Attunement: Output ×3.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 80 | **Runecraft 70** | Global: Resource Preservation +10% | Reduces input burn across crafting skills | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 81 | **Chronomancy 60** | Sigilry: Output ×3.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Attunement** |
| 82 | **Chronomancy 70** | **Global: XP ×1.75** | Global XP snowball | 2-sock (`0.9/0.1`): **Attunement** |
| 83 | **Attunement 50** | Attunement: Action Rate ×2.5 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 84 | **Meditation 80** | Meditation: Transcendent Stone Chance ×1.5 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Summoning** |
| 85 | **Summoning 50** | Attunement: Mana Pool ×6 | Solves Attunement Mana Pool bottleneck | 2-sock (`0.9/0.1`): **Scavenging** |
| 86 | **Summoning 60** | **Scavenging: XP ×3.5** | Stacks with Diplomacy 60 for Scavenging XP | 2-sock (`0.9/0.1`): **Scavenging** |
| 87 | **Scavenging 70** | Global: Action Unlock Discount ×1.75 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Mercantile** |
| 88 | **Scavenging 80** | Scavenging: Action Rate ×2.5 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Mercantile** |
| 89 | **Scavenging 90** | **Mercantile: XP ×3.5** | Prereq multiplier right before Mercantile 80→100 | 2-sock (`0.9/0.1`): **Mercantile** |
| 90 | **Mercantile 70** | Global: Action Unlock Discount ×1.5 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 91 | **Runecraft 80** | Runecraft: Resource Preservation +25% | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 92 | **Sigilry 80** | Global: Combat Drop Rate ×1.5 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Mercantile** |
| 93 | **Mercantile 80** | Mercantile: Action Rate ×2.5 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 94 | **Sigilry 90** | **Diplomacy: XP ×3.5** | 1 of 3 Diplomacy XP Lv 90 multipliers | 2-sock (`0.9/0.1`): **Mercantile** |
| 95 | **Mercantile 90** | **Diplomacy: XP ×3.5** | 1 of 3 Diplomacy XP Lv 90 multipliers | 2-sock (`0.9/0.1`): **Attunement** |

#### Phase 4 — Lv 100 Global XP Sprint & 100% Completion Cleanup (Steps 96–130)

| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |
|---:|---|---|---|---|
| 96 | **Attunement 60** | **Chronomancy: XP ×3.5** | Prereq multiplier before Chronomancy 60→100 | 2-sock (`0.9/0.1`): **Mercantile** |
| 97 | **Mercantile 100** | **Global: XP ×1.75** | First Lv 100 Global XP (boosted by Alchemy 60 + Scavenging 90) | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 98 | **Runecraft 90** | **Chronomancy: XP ×3.5** | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 99 | **Chronomancy 80** | Chronomancy: Potency +25% | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 100 | **Research 80** | Research: Action Rate ×2.25 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Attunement** |
| 101 | **Research 90** | **Attunement: XP ×3.5** | Prereq multiplier right before Attunement 80→100 sprint | 2-sock (`0.9/0.1`): **Attunement** |
| 102 | **Attunement 70** | Global: Action Unlock Discount ×1.75 | Reduces high-tier Action Unlock Gold | 2-sock (`0.9/0.1`): **Runecraft** *(3pc ×3 Chromatic)* |
| 103 | **Runecraft 100** | **Global: XP ×1.75** | Lowest total XP Skill (102.5M NG0); priority Lv 100 Global XP | 2-sock (`0.9/0.1`): **Summoning** |
| 104 | **Summoning 70** | Global: Spell Damage ×1.5 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Alchemy** |
| 105 | **Summoning 80** | Summoning: Action Rate ×1.75 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Alchemy** |
| 106 | **Summoning 90** | **Summoning: XP ×1.5** | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Alchemy** |
| 107 | **Summoning 100** | **Global: XP ×1.5** | 6-Spirit Anchoring Lv 100 Global XP | 2-sock (`0.9/0.1`): **Alchemy** |
| 108 | **Alchemy 70** | Global: Resource Preservation +10% | Reduces input burn across crafting skills | 2-sock (`0.9/0.1`): **Meditation** *(3pc Stone farm)* |
| 109 | **Meditation 90** | Chronomancy: Output ×3.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 110 | **Meditation 100** | Global: Spell Damage ×1.5 | Final 100% Completion Log cleanup | 2-sock (`0.9/0.1`): **Sigilry** *(2pc -50% Diff)* |
| 111 | **Sigilry 100** | Global: Output ×1.75 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 112 | **Chronomancy 90** | **Appraisal: XP ×3.5** | Prereq multiplier before Appraisal 80→100 | 2-sock (`0.9/0.1`): **Alchemy** |
| 113 | **Alchemy 80** | Alchemy: Action Rate ×2.25 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Attunement** |
| 114 | **Alchemy 90** | **Diplomacy: XP ×3.5** | 1 of 3 Diplomacy XP Lv 90 multipliers | 2-sock (`0.9/0.1`): **Attunement** |
| 115 | **Alchemy 100** | **Global: XP ×1.75** | Lv 100 Global XP before final non-XP cleanup | 2-sock (`0.9/0.1`): **Attunement** |
| 116 | **Attunement 80** | Attunement: Mana Cost -10% (flat across NG) | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 117 | **Diplomacy 80** | Diplomacy: Tribute Cost Reduction +25% | All 3 Diplomacy XP Lv 90s (Sig/Alc/Mrc) now active | 2-sock (`0.9/0.1`): **Attunement** |
| 118 | **Attunement 90** | Mercantile: Output ×3.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 119 | **Diplomacy 90** | Appraisal: Output ×3.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Attunement** |
| 120 | **Attunement 100** | **Global: XP ×1.5** | Highest unlock gold (708.8B) & total XP (691.1M) — Lv 100 Global XP | 2-sock (`0.9/0.1`): **Appraisal** |
| 121 | **Appraisal 80** | Appraisal: Resource Preservation +25% | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Research** *(Field Research / Epiphanies)* |
| 122 | **Research 100** | Global: Spell Damage ×1.75 | Final 100% Completion Log cleanup | 2-sock (`0.9/0.1`): **Academy** |
| 123 | **Academy 80** | Academy: Action Rate ×2.25 | Self/cross-skill XP/Rate accelerator | 2-sock (`0.9/0.1`): **Appraisal** |
| 124 | **Academy 90** | Scavenging: Output ×3.5 | Material sustain & output stepping stone | 2-sock (`0.9/0.1`): **Appraisal** |
| 125 | **Academy 100** | Global: Spell Damage ×1.5 | Final 100% Completion Log cleanup | 2-sock (`0.9/0.1`): **Appraisal** |
| 126 | **Appraisal 90** | Academy: Wizard XP Gain ×3.5 | Stepping stone to next tier milestone | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 127 | **Appraisal 100** | Global: Output ×1.75 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Chronomancy** *(3pc ×5 Stability)* |
| 128 | **Chronomancy 100** | Global: Output ×1.5 | Boosts cross-skill material production | 2-sock (`0.9/0.1`): **Diplomacy** *(2pc Free Gold Tributes)* |
| 129 | **Diplomacy 100** | Global: Barrier +50 | Final 100% Completion Log cleanup | 2-sock (`0.9/0.1`): **Scavenging** |
| 130 | **Scavenging 100** | Global: Sale Price ×1.75 | 2nd highest total XP (593.7M NG0), non-XP reward — saved for last | Any upcoming Skill (calibration) |

---

## 6. Comparison vs. the 4 Reference Screenshots

### 6.1 Filling the Missing NG Early/Mid Game (Steps 1–76)

The reference **New Game** screenshot begins at Step 77 (`Appraisal 50`) with Steps 1–76 untracked. Our exact v3.2.6 NG solver establishes the optimal 1–76 blueprint:

1. **Steps 1–12 (GR 0–2 Core Foundation)**: `Research 10 → Runecraft 10 → Meditation 10 → Runecraft 20 → Attunement 10 → Alchemy 10 → Sigilry 10 → Runecraft 30 → Meditation 20 → Academy 10 → Scavenging 10 → Appraisal 10`. Immediately establishes Action Unlock Discounts, Global Output + **Runic Cauldron** Hearth/Crucible sustain, Global XP, **Wisp Elixir**, and zero-backfire **Harmonization**.
2. **Steps 13–34 (Early-Mid Cross-Skill Chain & GR 3–4)**: Unlock **Chronomancy 10** (Step 15) and **Summoning 10** (Step 16), push **Academy 20–30** (`Alchemy XP ×2`), **Research 20–30** (`Runecraft Output ×2`), **Sigilry 20–30** (`Alchemy Output ×2`), **Chronomancy 20–30** (`Research XP ×2` *before* pushing Research 40–70!), and unlock **Mercantile 10–30** (`Summoning XP ×2`) right at GR 4.
3. **Steps 35–67 (GR 5 Diplomacy Rush & Full Lv 70 Global Stack)**: Hit **GR 5 → Diplomacy 10–30** (`Runecraft XP ×2`) at Steps 35–38, push **Academy 40–70** (`Global XP ×1.3`, `Sigilry XP ×2`) by Step 50, **Meditation 40–70** (`Global Rate ×1.2`) by Step 52, **Research 50–70** (`+10% Echo` + `Global XP ×1.2`) by Step 67, and **Diplomacy 40–70** (`Global XP ×1.4` — largest in the game) by Step 65!
4. **Steps 77–130 Alignment & Improvements over Reference NG**: Like the reference NG player, our route leaves **Diplomacy 80–100** for Steps **128–130** (after stacking all three Diplomacy XP Lv 90s: Sigilry 90, Alchemy 90, Mercantile 90). However, our solver brings **Mercantile 100** (Step 98) and **Runecraft 100** (Step 103) forward by 12–15 steps to harvest their `Global XP ×1.3` milestones *before* grinding **Research 80–100**, **Appraisal 80–100**, **Alchemy 80–100**, and **Attunement 80–100**.

### 6.2 Biggest Speedups Across NG+, NG++, and NG+++

| Key Milestone | NG+1 (Ref → Opt) | NG+2 (Ref → Opt) | NG+3 (Ref → Opt) | Why This Saves Massive Time |
|---|---:|---:|---:|---|
| Academy 70 (Global XP ×1.45–1.75) | 57 → **38** (-19) | 61 → **38** (-23) | 62 → **39** (-23) | 2nd lowest total XP (113.8M), cheapest unlock gold (2.8B), passive Self-Study; accelerates every subsequent decade. |
| Diplomacy 70 (Global XP ×1.6–2.0 — largest in game) | 79 → **67** (-12) | 80 → **66** (-14) | 73 → **70** (-3) | Single largest Global XP milestone in the game (`×1.6`→`×2.0`); pulling it 3–14 steps earlier slashes every Lv 60–100 grind. |
| Chronomancy 30 (Research XP ×2.5–3.5) | 49 → **22** (-27) | 40 → **29** (-11) | 42 → **24** (-18) | Unlocks `×2.5`–`×3.5` Research XP *before* pushing Research 40→70 instead of after. |
| Meditation 70 (Global Rate ×1.3–1.5) | 55 → **59** (+4) | 60 → **49** (-11) | 56 → **49** (-7) | Only 8 actions (`N=8`), zero inputs, boosted by `Beginner's Mind` in NG+2/NG+3; multiplies Global Rate early. |
| Sigilry 70 (Global XP ×1.3–1.5) | 75 → **60** (-15) | 68 → **61** (-7) | 69 → **61** (-8) | Fast early-mid Global XP once Academy 60 (`Sigilry XP`) & Runecraft 30 are online. |
| Research 60 (Global Echo +15%–25%) | 60 → **44** (-16) | 57 → **51** (-6) | 63 → **51** (-12) | Adds universal Archmage **Echo** (`+15%`→`+25%`) 6–16 steps earlier, compounding XP and material output simultaneously. |
| Alchemy 60 (Greater Wisp Elixir + Mercantile XP) | 87 → **78** (-9) | 84 → **76** (-8) | 86 → **76** (-10) | Unlocks **Greater Wisp Elixir** (`×1.25 XP`, applies to Archmage + Animus) and `Mercantile XP` before Mercantile 60→100. |
| Scavenging 90 (Mercantile XP ×2.5–3.5) | 110 → **88** (-22) | 106 → **92** (-14) | 110 → **89** (-21) | Feeds `×2.5`–`×3.5` Mercantile XP directly into the `Mercantile 80→100` sprint. |
| Mercantile 100 (First Lv 100 Global XP ×1.45–1.75) | 112 → **98** (-14) | 110 → **98** (-12) | 113 → **97** (-16) | Cheapest fast Lv 100 Global XP (`N=10`, double-buffed by Alchemy 60 + Scavenging 90) — fuels all remaining Lv 90→100 grinds. |
| Diplomacy 100 (Saved until all 3 Diplomacy XP Lv 90s) | 130 → **129** (-1) | 130 → **128** (-2) | 129 → **129** (0) | Stacking Sigilry 90 + Alchemy 90 + Mercantile 90 gives `×8` (NG) up to `×42.875` (NG+3) Diplomacy XP! |

### 6.3 Notes on the Reference Spreadsheets

- **Canonical terminology**: The reference images use translated labels (`Sigilcraft`, `Search`, `Trading`, `decade effects`, `Mage XP`) corresponding to **Sigilry**, **Scavenging**, **Mercantile**, **Skill Milestones**, and **Wizard** XP in [GLOSSARY.md](../../GLOSSARY.md).
- **NG++ Reference Sheet Typos**: The original NG++ image contains two duplicate step numbers (`57` listed for both Research 60 and Research 70; `64` listed for both Appraisal 60 and Appraisal 70, omitting `62` and `66`). For benchmarking in [scripts/optimize-milestone-route.mjs](../../scripts/optimize-milestone-route.mjs), those ties were strictly disambiguated while preserving exact monotonicity.
- **Why Speedup Grows From NG+ (−47.2%) → NG++ (−54.9%) → NG+++ (−63.9%)**: Because v3.2.6 `ParManager` amplifies late-tier Action XP requirements exponentially across NG tiers while milestone multipliers grow linearly (`×2.0 → ×3.5`), every suboptimal delay of a major Global XP/Rate/Echo or cross-skill XP milestone (`Academy 70`, `Diplomacy 70`, `Chronomancy 30`, `Research 60`, `Mercantile 100`) compounds dramatically harder in NG++ and NG+++ than in NG+.
