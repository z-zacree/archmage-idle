# Archmage Idle — Game Mechanics Documentation (v3.0.10, Standard Mode)

> **Scope**: This documentation captures the complete mechanics, mathematical formulas, inter-system dependencies, and save/catalog schemas of **Archmage Idle v3.0.10** in **Standard (Normal) mode** (including NG+1+ / Animus / World Engine). **Turbo mode is explicitly excluded** per project scope.
>
> **Sources Verified**: Extracted directly from the installed Steam client (`resources/app.asar` → `GameRoot-Bo1iHiSd.js`, `WorldEngineView-8UQAqNg6.js`), static game catalog (`definitions-3.0.10.json`), and a live v3.0.10 save (`schema: 17`). See [GLOSSARY.md](../../GLOSSARY.md) for canonical terminology.

---

## Document Index

| Document | Contents |
|---|---|
| [GLOSSARY.md](../../GLOSSARY.md) | Canonical domain terms across core loop, combat, skills, endgame, and save data |
| [core-engine-and-formulas.md](./core-engine-and-formulas.md) | 15-system tick loop, bonus aggregation (`pt`/channels/actor scoping), XP/AL/Skill leveling, 50 ms compression, Echo, Preservation, PAR 101-tier curve, Offline Gains vs Online quirks |
| [combat-wizards-and-progression-gates.md](./combat-wizards-and-progression-gates.md) | Combat state machine, Arcane Pulse & Barrier Strain, Loadouts (Artifacts, Potions, Tonics, Elixirs, Aspects, Tomes), 64-hex Map & 15 Dungeons, 24 Wizards & 4 Roles, Guild Ranks/Quests/Shop, Gold Shop, Inventory |
| [skills-and-stations.md](./skills-and-stations.md) | Deep dive on all 13 Skills + Runic Cauldron & Bazaar: inputs, outputs, formulas, Action Level rules, Skill Milestones, and cross-skill dependencies |
| [endgame-and-save-schema.md](./endgame-and-save-schema.md) | Chronomancy (Eras, Warps, Warp Tokens), Animus (Cores, Modules, Sets, Resonance, Scheduler), World Engine (Completion Log, NG+, Altered Worlds, 60-node Astral Web), and `AT1:` Save Schema v17 + recomputation pipeline |

---

## 1. The Big Picture: How Archmage Idle Actually Works

At its core, **Archmage Idle** is a **multi-layered parallel engine** rather than a single-action idle game. Every frame, **15 subsystems tick concurrently**:

1. **One Active Archmage Managed Action** (mutually exclusive across standard Skills, Scavenging, Diplomacy, and Appraisal Study — plus Dual/Passive Brewing when doing Alchemy).
2. **Parallel Background Loops** running simultaneously at zero opportunity cost once fed/primed:
   - **Combat** (auto-battling the selected map tile continuously for Souls, Essences, Materials, Reagents, Market Goods, Dungeon Boss Drops, Conquest, and Wizard unlocks)
   - **Bazaar** (up to 4 Stalls converting surplus items into Gold via Prestige & Auction Interest)
   - **Runic Cauldron** (burning Runes + Hearth Fuel + Crucible Catalysts for up to `+200%` XP, `+30%` Preserve, `+100%` Output, or `+100%` Action Rate while any skill runs)
   - **Academy Self-Study** (after 18 min of active Lecture builds `100×`, decays over 6+ hours while passively leveling 6–14 Wizards and Academy)
   - **Summoning Passive Anchoring** (free Spirit XP every 5 min to all 6 slotted Spirits)
   - **Mana Regeneration** (refills Attunement casting pool continuously and auto-resumes OOM-paused Attunement)
   - **Animus** *(NG+1+)* (runs 1 Primary + up to 2 Auxiliary skill Cores in parallel with independent Resonance, Set Bonuses, and even multiplicative Chronomancy Warps)

**Progression is governed by two coupled engines**:
- **Skill Progression**: Leveling individual Actions (`1..100`) generates Skill Points (`1` SP per AL), which raise parent Skill Levels (`1..100`), unlocking new Actions and **130 Skill Milestones** (which cross-buff other skills, e.g., Research Lv30 boosts Runecrafting Output `×1.5`, Runecrafting Lv30 boosts Sigilry Output `×1.5`, Attunement Lv30 discounts Spirit slotting `×1.5`).
- **Combat & Map Progression**: Clearing and conquering the 64-hex Map unlocks elemental farming tiles, 15 Dungeons (for **Aspect** boss drops), Location-gated **Wizards**, **Scavenging** tiles (for **Mysterious Artifacts** → **Appraisal**), and Guild Quest objectives (which raise **Guild Rank `0..12`**, unlocking Wizards, Shop tiers, and Guild Shop upgrades).

---

## 2. Cross-System Interlink & Dependency Graph

```mermaid
flowchart TD
    %% Core Resource Generators
    Combat["Combat & 64-Hex Map<br/>(Parallel)"]
    Research["1. Research<br/>(Docs, Epiphanies, Field Research)"]
    Attunement["15. Attunement & Mana<br/>(Essences, Market Goods, +Pulse Dmg)"]

    %% Crafting & Refining
    Runecraft["3. Runecrafting<br/>(Runes, Chromatic Runes, Spell Tomes)"]
    Alchemy["5. Alchemy<br/>(Flasks, Tonics, Elixirs)"]
    Sigilry["10. Sigilry<br/>(38 Passive Sigils + Aspect Parts)"]

    %% Amplification Stations
    Cauldron["Runic Cauldron<br/>(Parallel: XP/Rate/Output/Preserve)"]
    Meditation["6. Meditation & 48 Concepts<br/>(Permanent Global & Skill Buffs)"]
    Summoning["8. Summoning & 42 Spirits<br/>(Permanent Multipliers)"]
    Chronomancy["9. Chronomancy<br/>(Era Echo/Cast Speed, Warps, Tokens)"]

    %% Discovery, Economy & Units
    Scavenging["12. Scavenging<br/>(Mysterious Artifacts & Mats)"]
    Appraisal["13. Appraisal<br/>(21 Unique Artifacts & Curios)"]
    Diplomacy["16. Diplomacy<br/>(Enemy HP & DPS Reduction)"]
    Mercantile["14. Mercantile<br/>(32-Node Tree & Commodity Swaps)"]
    Bazaar["Bazaar<br/>(Parallel Gold Engine)"]
    Academy["17. Academy & 24 Wizards<br/>(Lectures + 6h Passive Self-Study)"]
    Aspects["Aspects (5 Tiers)<br/>(x1.25 to x3.05 Combat Mult)"]
    Guild["Guild Ranks 0-12 & Shops<br/>(Unlocks, Slots, Caps, Modifiers)"]
    Endgame["NG+1+: Animus & World Engine<br/>(Parallel Cores + 60-Node Astral Web)"]

    %% Major Flows
    Research -->|"Docs"| Runecraft
    Research -->|"Docs"| Alchemy
    Research -->|"Docs (Paper)"| Sigilry
    Research -->|"Epiphanies"| Meditation
    Research -->|"Docs / Epiphanies"| Summoning

    Attunement -->|"Essences"| Runecraft
    Attunement -->|"Market Goods"| Bazaar
    Attunement -->|"Flat Pulse Dmg"| Combat

    Combat -->|"Reagents & Mats"| Alchemy
    Combat -->|"Souls"| Summoning
    Combat -->|"Bones / Mats"| Sigilry
    Combat -->|"Dungeon Boss Loot"| Aspects
    Combat -->|"Conquered Tiles"| Scavenging
    Combat -->|"Market Goods"| Bazaar
    Combat -->|"Location Wizards"| Academy

    Runecraft -->|"Runes"| Cauldron
    Runecraft -->|"Chromatic Runes"| Sigilry
    Runecraft -->|"Spell Tomes"| Combat
    Runecraft -->|"Spell Tomes (Skilling)"| Research

    Alchemy -->|"Flasks & Tonics"| Combat
    Alchemy -->|"Elixirs (XP/Rate/Yield/Preserve)"| Research

    Sigilry -->|"Passive Combat & Skill Buffs"| Combat
    Sigilry -->|"Cracked & Rare Sigils"| Aspects
    Aspects -->|"x1.25..x3.05 Dmg & Barrier"| Combat

    Scavenging -->|"Mysterious Artifacts"| Appraisal
    Appraisal -->|"12 Combat + 9 Skilling Artifacts"| Combat
    Appraisal -->|"Curios"| Bazaar

    Diplomacy -->|"Enemy HP & DPS Debuffs"| Combat
    Bazaar -->|"Gold"| Guild
    Guild -->|"Unlocks, Caps, Slots, Wizards"| Academy
    Bazaar -->|"Gold + Surplus Mats"| Mercantile
    Mercantile -->|"32 Permanent Buffs + Rare Swaps"| Chronomancy

    Academy -->|"Wizard Levels (Spells + Passives)"| Combat
    Meditation -->|"48 Permanent Upgrades"| Cauldron
    Summoning -->|"42 Permanent Spirit Buffs"| Bazaar
    Chronomancy -->|"Warp Speed & Era Echo/Cast Speed"| Combat
    Chronomancy -->|"Warp Tokens (x1.5 Speed)"| Research

    Cauldron -.->|"Up to x3 XP / x2 Rate / x2 Output / +30% Preserve"| Research
    Endgame -.->|"Parallel Cores + Astral Web + Swapped Milestones"| Combat
```

---

## 3. Master Input / Output / Buff Matrix

| System | Primary Inputs Consumed | Primary Outputs Produced | Direct Progression Contribution |
|---|---|---|---|
| **Combat (Parallel)** | Time, optional Flasks (1/fight), optional Tonics (1/fight) | Souls, Elemental Essences, Ores/Mats, Reagents, Market Goods, Dungeon Drops | Unlocks map hexes, Scavenging tiles, Location Wizards, Aspect mats, Alchemy reagents, and Souls for Summoning |
| **Research (1)** | Time (+ optional Field Research for `3×–6×` speed) | 12 Document tiers, Paper Scrap, 4 Epiphany tiers (with pity buildup), Silver Stones (via Stone Seeker) | Root document supplier for Runecrafting, Alchemy, Sigilry, Summoning, Mercantile; Epiphanies gate 42/48 Concept Upgrades |
| **Attunement (15)** | Mana (regenerated passively at `Level × manaRegen/s`) | 9 Elemental Essences, 48 Market Goods | Primary Essence + Bazaar Market Good feeder; grants `+(Level - 1)` flat Arcane Pulse damage to Combat |
| **Runecrafting (3)** | Research Docs + Essences (+ Shop Leather Bindings for Tomes) | 18 Elemental Runes, 6 Chromatic Runes (proc), 12 Spell Tomes, Leather Scrap | Feeds Cauldron (all global buffs), Sigilry (Chromatic Runes), Combat (Spell Tomes), and Skilling Loadouts |
| **Alchemy (5)** | Vials (Shop) + Research Docs + Combat Reagents | 8 Combat Flasks, 8 Combat Tonics, 8 Skill Elixirs (+ Glass Shards on fail) | Multiplies Combat DPS/drops/Souls and Skilling XP/Rate/Output/Preserve; Dual Brewing trains 2 categories at once |
| **Runic Cauldron (Parallel)** | Runes + Hearth Fuel + Crucible Catalysts | Sustained buff while skilling (`Fire` XP, `Ice` Preserve, `Lightning` Output, `Chromatic` Rate) | Largest active skilling multiplier in the game (up to `3×` XP, `2×` Rate, `2×` Output, or `+30%` Preserve at Mega + Hearth + Crucible) |
| **Meditation (6)** | Time (and Silver/Gold Stones + Epiphanies to buy upgrades) | Silver & Gold Transcendent Stones → 48 Concept Upgrades | Permanent backbone buffs across all 13 skills, Combat, Bazaar, Shop discounts, and Echo |
| **Summoning (8)** | Souls (Active Anchor) + Gold/Cross-skill items (Slotting) | 42 permanently active Spirits across 6 slots | Permanent bonuses across every stat (e.g., `×4` Shop Discount, `×2.5` Mana Pool, `×1.5` Wizard XP, `+25` Harmonization) |
| **Chronomancy (9)** | Time (Warps) / Time Crystals (Stabilize) | Time Crystals, Warp Tokens (`×1.5` action rate), Era Stability (up to `+30%` Echo & `+30%` Wizard Cast Speed) | Accelerates Combat/Bazaar/Academy while active; raises global Echo and Wizard Cast Speed permanently |
| **Sigilry (10)** | Gold + Docs / Chromatic Runes / Combat Mats | 38 Sigils (passive Combat + Skilling buffs) + Aspect ingredients | Passive inventory bonuses across Combat/Skilling + mandatory ingredient for all 5 Combat Aspects (`×1.25..×3.05`) |
| **Scavenging (12)** | Time on conquered map tiles | Location Materials + Mysterious Artifacts (primary + conquered neighbors) | Only source of Mysterious Artifacts (→ Appraisal) and passive material replenishment |
| **Appraisal (13)** | Mysterious Artifacts (Identify) or any category items (Study) | 12 Combat Artifacts, 9 Skilling Artifacts, Curios (sell/study) | Unlocks transformative Combat & Skilling Artifacts (e.g., Transcendent Eye, Scholar's Quill, Chromatic Orb, Relic of Preservation) |
| **Mercantile (14)** | Gold + cross-skill items (4 AL bands per Funding action) | Merchant Seals → 32-node Skill Tree + Commodity Swaps | High-leverage endgame buffs (`×3` Stability, `+2.0` Bazaar Prestige cap, `+10%` Chromatic/Epiphany/Rare Sigil, Global XP/Rate/Output) |
| **Bazaar (Parallel)** | Market Goods (or toggled items) | Gold (scaled by Sale Type markup `0.9×–10×` / Auction Interest × `(1 + Prestige)` × Sale Price) | Primary Gold engine funding Action Unlocks, Shop upgrades, Bank Slots, Wizard Level Cap Licenses, Sigilry, Diplomacy, and Mercantile |
| **Diplomacy (16)** | Gold + optional Tribute items (within hex range) | Per-location Enemy DPS reduction + Global Enemy HP & DPS reduction | Directly nerfs hard Combat walls & Dungeons; hex spillover levels neighbors at `50% / 10% / 5%` |
| **Academy (17)** | Time (18 min active build → 6h+ passive Self-Study) | Wizard XP for 6–14 class Wizards + Academy Skill XP | Scales all 24 Wizards (Lv 1→100): `4.25×` Commander/Acolyte Burst + Cast Speed + 24 global non-combat passives |
| **Animus *(NG+1+)*** | Shared Inventory/Gold/Mana/Souls; non-consuming Calibration | Parallel skill execution across 1 Primary + 2 Auxiliary Cores + 13 Skill Sets | Runs a second (and third/fourth) skill loop permanently in parallel; stacks Chronomancy Warps multiplicatively; adds 20% of NG+ Completion Log |
| **World Engine *(NG+1+)*** | Completion Log % (every 10% = 1 Astral Shard) & 100% World Clears | 60-node Astral Web passives + 5 Altered Worlds + NG+ Milestone Scaling | Permanent meta-buffs (`Continuous Learning` XP carryover, `Lv10` starting Wizards, `Lv5` starting Spirits, `96%` preserve cap, `2×` Finish Line XP) |

---

## 4. Progression Stages & Typical Bottlenecks

1. **Early Game (Guild Ranks 0–4, Tiers 0–25)**:
   - *Loop*: Research → Attunement → Runecrafting → Combat (Verdant Clearing → early Fire/Ice/Lightning hexes) → Bazaar (Stalls 1–2) → Summoning & Meditation.
   - *Key Gates*: Bank Slots (storage full halts active skilling), unlocking Combat/Wizards/Core Skills, reaching Guild Rank 2–4 for early Wizards, building Bazaar Gold flow, unlocking Epiphany tiers 1–4.
2. **Mid Game (Guild Ranks 5–8, Tiers 25–60)**:
   - *Loop*: Runic Cauldron (Hearth + Crucible) comes online; Alchemy Dual Brewing fuels Flasks/Tonics/Elixirs; Academy 18-min Lecture → 6h Self-Study cycle levels Wizards behind Level Cap Licenses; Scavenging → Appraisal unlocks all 21 Unique Artifacts; Sigilry + Dungeons `*04/*08/*12` forge Aspects 1–3; Chronomancy stabilizes Eras for Echo & Cast Speed.
   - *Key Gates*: Wizard Level Cap Licenses (gold), Epiphany/Breakthrough bottlenecks for Concept Upgrades, Harmonization vs Sigilry difficulty, Combat DPS/Barrier walls requiring Diplomacy + Aspects + Tomes + Alchemy Flasks.
3. **Late Game / 100% Completion Push (Guild Ranks 9–12, Tiers 60–100)**:
   - *Loop*: Mercantile Funding unlocks 32-node tree (especially Row 8 Global buffs & `×3` Stability); Diplomacy Range + Spillover weakens T4/T5 Dungeons for Aspects 4–5; Action XP Spillover (`20%` from Lv100 actions) and 50 ms Compression finish remaining Skill Levels & Action Levels; Completion Log reaches 100% (pushing Academy Wizard XP toward `10×`).
   - *Key Gates*: Online XP truncation (without NG+ `Continuous Learning`, high-compression bursts online waste XP unless done offline!), rare Sigil / Curio / Artifact discovery for the 20% Items Completion pillar, Lv100 Wizard grind.
4. **Endgame / NG+1+ & World Engine**:
   - *Loop*: Animus unlocks (Socket 0 immediately, Socket 1 at 20% Completion Log); calibrate 39 Components to Rank 3 (non-consuming inventory thresholds — planning inventory peaks matters!); push Completion Log in 10% increments to farm Astral Shards for the 60-node Astral Web; clear all 5 Altered Worlds per roster cycle adapting to swapped Skill Milestones and amplified bonus sources.

---

## 5. High-Value Insights for Building an All-in-One Companion Tool

These engine realities (verified directly in the source code) are prime candidates for ideation in the next development phase:

1. **Save-Driven State Reconstruction**: Save files (`AT1:` Base64+XOR, Schema v17) do **not** store computed bonus totals, effective action rates, combat DPS, or Completion Log %. An external tool must replay the game's bonus registration + `recomputeSkillProgressFromActionLevels` pipeline using `definitions-3.0.10.json` to match in-game stats 1:1.
2. **Parallel Optimization Opportunities**: Because Combat, Bazaar, Cauldron, Academy Self-Study, Spirits Passive Anchoring, and Animus run simultaneously, idle-efficiency leaks are huge and easily diagnosable from a save (e.g., decayed Academy Self-Study multiplier, empty Spirit slots, idle Cauldron / depleted Hearth or Crucible, unequipped Auto-Loadout Skilling Tome/Artifact, unspent Skill/Concept/Mercantile upgrades, unclaimed Conquest rewards).
3. **Online vs. Offline Discrepancy**: Online completions discard excess XP on level-up (max `+1` AL per drop) unless `LEVEL_XP_CARRYOVER` is active, whereas offline sessions always carry over XP across multiple levels — and offline never blocks on full inventory. A simulator/planner must model both modes accurately.
4. **Epiphany Pity & Field Research Timing**: Non-research completions charge Epiphany buildup (`0..1`) and generate Field Research; switching to Research at capped pity / full Field Research maximizes Epiphany/hr, while letting Field Research hit `0` offline triggers an engine quirk that drops the entire offline Research batch to `1×` speed.
5. **Cross-System Dependency Planners**:
   - **Aspect Forge Tracker**: Maps exact Cracked/Unique Sigils + 3 Elemental Dungeon drops needed per Aspect tier (`×1.25 → ×3.05`).
   - **Combat Breakpoint Simulator**: Evaluates exact DPS (Arcane Pulse + Commander + Acolyte + Tome + Combat Artifact + Aspect + Potion + Barrier Strain) vs Enemy HP/ATK/Abilities/Passives (`negateSigil`/`negateTome`/`negateArtifact`) + Diplomacy debuffs.
   - **Altered World & Astral Web Planner (NG+)**: Evaluates milestone-swap impact per Altered World (`60001..60005`), Animus 2pc/3pc Set combinations + Core Resonance cycling, non-consuming Animus Calibration checklists, and optimal 60-node Astral Web paths.
   - **Completion Log Bottleneck Analyzer**: Breaks down exact remaining % across the 4 (Standard) or 5 (NG+) Completion Log pillars and surfaces fastest %/hour gains.
