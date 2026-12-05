# Glossary

Canonical domain vocabulary for **Archmage Idle** (v3.0.10, **Standard / Normal mode**; Turbo mode is out of scope). Use these terms consistently across design docs, issues, calculators, and tests.

## Core Progression & Engine Terms

- **Action**: A repeatable task belonging to one of the 13 Skills (223 active definitions in `definitions-3.0.10.json`, plus location-based tasks for Scavenging and Diplomacy).
- **Action Level (AL)**: Per-action mastery level (`1..100`). Every `+1` Action Level grants `1` Skill Point toward its parent Skill and activates Action Level Bonuses.
- **Action Level Bonus**: Dynamic bonus projected from `actionLevelBonuses` at evaluation time (not permanently stored on `BonusManager`), scaling per interval (e.g., every 1, 2, 5, 10, 20, 50, 90, 95, or 100 AL).
- **Action XP Spillover**: Gold Shop unlock (`ACTION_XP_SPILLOVER`, Guild Rank 11) that redirects `20%` of effective XP from a capped Action (`AL >= 100`, or `>= 99` with VIP+ 5) to the lowest-level unlocked action in the same skill. Applies to all skills except Diplomacy and Summoning.
- **Actor Scope**: Visibility tag (`"all"`, `"archmage"`, or `"animus"`) attached to every bonus factor (`Cd`). Determines whether a bonus applies to the player's Archmage, the Animus engine, or both.
- **Channel**: How a bonus factor combines inside a bonus container (`pt`). `"multiplicative"` factors multiply together ($M = \prod f$); `"additive"` factors sum together ($S = \sum f$). Base-1 bonuses evaluate as $\text{base} \cdot M \cdot (1 + S)$; base-0 bonuses evaluate as $S \cdot M$.
- **Completion Log**: Percentage tracker (`0..100%`) aggregating Skills, Combat/Map conquest, Guild (quests + wizards), Items discovered, and (in NG+1+) Animus component ranks. Drives Academy Wizard XP ($10^{\text{completion}\%}$), Animus Socket 1 unlock (`20%`), World Engine Shard awards (every `10%`), and NG+ / World completion (`100%`).
- **Compression (Speed Compression)**: When effective action duration (`actionTimeMs / rate`) falls below the `50 ms` minimum action time floor, duration clamps to `50 ms` and excess speed converts into a compression multiplier $C > 1$ (batching multiple physical completions, XP, outputs, and costs into a single 50 ms tick).
- **Echo**: Chance (`[0, 1]`, bonus `2420`) for a successful Archmage action completion to immediately repeat once. Consumes inputs/Mana/Souls again (with independent Preservation), does **not** consume an extra Elixir or Warp Token, cannot chain, and never triggers for Animus or `IDENTIFY_ARTIFACT`.
- **Managed Action**: The single active skill action slot controlled by the Archmage (shared mutually exclusively across standard Skills, Scavenging, Diplomacy, and Appraisal Study).
- **PAR**: The game's internal 101-tier (`0..100`) balance curve engine (`ParManager`) modeling expected player rate, XP, output, gold/sec, combat stats, and harmonization across progression. Drives unlock costs, XP requirements, Sigilry difficulty, Attunement mana costs, Epiphany concept costs, and Soul drops.
- **Resource Preservation**: Chance (capped at `95%` base, raised up to `100%` by `PRESERVE_CAP_INCREASE`) to retain consumed action inputs on completion. Under compression $C > 1$, uses $1 - C(1 - p)$.
- **Save-One**: Inventory lock (`saveOne` per item or global `saveOneForAllItems`) reserving `1` unit of a stack from consumption, selling, quests, forging, or Bazaar sales. Automatically enabled on first acquisition of any Sigil or Aspect.
- **Skill**: One of 13 player disciplines (`Research`, `Runecrafting`, `Alchemy`, `Meditation`, `Summoning`, `Chronomancy`, `Sigilry`, `Scavenging`, `Appraisal`, `Mercantile`, `Attunement`, `Diplomacy`, `Academy`).
- **Skill Level**: Parent discipline level (`1..100`), derived strictly from cumulative Skill Points earned by Action Levels (or Location Levels). Unlocks Actions (alongside Gold) and triggers Skill Milestones every 10 levels.
- **Skill Milestone**: Permanent bonus unlocked at Skill Levels `10, 20, ..., 100` (10 per skill, 130 total). Scaled by NG+ tier and swappable between skill pairs in Altered Worlds.
- **Skill Point (SP)**: Unit granted on each `+1` Action Level (or Location Level) for experience-tracked actions (`99` SP max per action).
- **XP Carryover**: Ability for excess XP past `experienceToNextLevel` to carry into subsequent levels in one completion. **Always active offline**; **disabled online** (excess XP discarded, max +1 level/drop) unless Astral Web `Continuous Learning` (`LEVEL_XP_CARRYOVER`, `61024`) is allocated.

## Combat, Map & Wizards Terms

- **Acolyte**: Exclusive combat role for **1 Minor Wizard**; casts combat spell(s) and grants Acolyte Burst Damage and Spell Cast Speed. (Save JSON retains legacy loadout key `apprenticeId`.)
- **Arcane Pulse**: The Archmage's basic combat attack (base cooldown `1000 ms`), scaled by Attunement skill level (`+(level - 1)` flat damage), Spell Damage Multiplier, Aspect, Potion, and Barrier Strain.
- **Aspect**: Equippable endgame combat multiplier (`1450..1454`, one per Sigil shape: Circle `×1.25` through Hexagon `×3.05`) forged from Cracked/Unique Sigils + 3 Elemental Dungeon boss drops. Multiplies Arcane Pulse damage, Wizard spell damage, and Player Max Barrier.
- **Assistant / Manager**: Unlimited non-combat Wizard roles (Manager = Major Wizards, Assistant = Minor Wizards; default role on unlock). Activates all `passive_noncombat` wizard spells.
- **Barrier & Barrier Strain**: Player's combat health pool (base `100`). When remaining Barrier falls below the strain threshold (`50%` default; `40%` with Aegis of the Ancients; halved by Astral Web `Deep Reserves`), player DPS degrades linearly down to a `10%` floor at `<= 10%` Barrier.
- **Commander**: Exclusive combat role for **1 Major Wizard**; casts combat spell(s) and grants Commander Burst Damage and Spell Cast Speed.
- **Conquest**: Reaching `conquestRequired` victories on a hex Map Location (`10` to `240`). Unlocks adjacent hexes, Scavenging on that tile, location-gated Wizards, and the Conquered Reward (`3×` First Victory Reward).
- **Dungeon**: One of 15 special Map Locations (5 per elemental region: IDs `*04, *08, *12, *16, *20`) with `1.5×` enemy HP/Souls, `2×` Diplomacy XP, and unique boss drops required to forge Aspects.
- **Guild Rank**: Progression tier (`0..12`, plus Grandmaster) determined by total completed Guild Quests. Gates Shops, Wizards, and Guild Shop tiers (`0..4`).
- **Loadout**: Active equipped combat & skilling gear: Commander, Acolyte, Spell Tome, Combat Artifact, Aspect, Potion (Flask), Tonic, plus Skilling Tome and Skilling Artifact (auto-swappable per skill via Auto-Loadouts).

## Skills & Auxiliary Stations Terms

- **Anchoring (Active & Passive)**: Summoning mechanic granting XP simultaneously to all slotted Spirits (up to 6). Active Anchoring (`actionId 700`) spends Souls every `3 s` base; Passive Anchoring runs continuously in the background for `0` Souls every `300 s` (`5 min`).
- **Bazaar**: Parallel gold-generation station with up to 4 Stalls selling eligible items (`market` goods by default; expanded via Shop toggles) across 5 Sale Types (`standard`, `showroom`, `auction`, `backroom`, `liquidation`), amplified by decaying **Prestige**, **Auction Interest**, and **Bulk Sale Multiplier**.
- **Commodity Swap**: Mercantile Funding bonus proc (unlocked/upgraded by Mercantile Tree Nodes 4 & 6, up to 50% chance across Tiers 1–4) awarding rare cross-skill goods alongside Merchant Seals.
- **Concept Upgrade**: One of 48 permanent upgrades (`3000..3047`, 6 per Meditation Concept, max 8 ranks each) unlocked by Concept Action Level (`1, 15, 35, 55, 75, 100`) and purchased with Silver/Gold Transcendent Stones and Epiphany items.
- **Diplomacy Spillover**: Gold Shop / VIP mechanic radiating `50%` (distance 1), `10%` (distance 2), and `5%` (distance 3, VIP 5) of Diplomacy XP to nearby map tiles.
- **Dual Brewing (Passive Brewing)**: Gold Shop unlock allowing a second Alchemy recipe (of a different category: Potions / Tonics / Elixirs) to trigger alongside each successful active Alchemy brew at `10%` XP.
- **Elixir**: Per-skill consumable equipped in `elixirs.selectedElixirs` and consumed `1` per physical completion (`8` types granting `xpGain`, `rate`, `yield`, or `preserve`).
- **Epiphany Buildup**: Research pity counter (`0..1` per tier: Insight, Epiphany, Breakthrough, Eureka) incremented by every non-Research completion and reset to `0` when that Epiphany item drops.
- **Field Research**: Item (`562`) generated by non-Research completions and spent during Research (`0..10+/s`) to multiply Research speed up to `3×` (Standard) or `6×` (VIP 1).
- **Harmonization**: Sigilry stat (`Sigilry Level + Action Level + global bonus`) compared against PAR Scribing Difficulty to determine scribing success chance and avoid Backfire Stun.
- **Hearth & Crucible**: Add-on chambers of the **Runic Cauldron**. Burning Runes gives an elemental buff (`fire` XP, `ice` Preserve, `lightning` Output, `chromatic` Action Rate) at `1/4` scale; keeping the Hearth (fuel items) and Crucible (catalyst items) fed each multiply that buff by `×2` (up to `×4` combined).
- **Self-Study**: Academy's parallel passive training mode. Active Lectures build `selfStudyMultiplier` quadratically (`1× → 100×` over 18 min); leaving the Lecture runs passive Self-Study cycles (at `50%` Wizard XP and `25%` Academy Action XP) while `selfStudyMultiplier` decays linearly back to `1×` over `6 hours` (extended by decay reduction).
- **Sigil Passive**: Automatic passive Combat and Skilling bonuses granted simply by owning Sigils in Inventory (no equipment slot required), scaled and capped per `bonusId` via `sigilScaling`.
- **Spirit**: One of 42 Summoning entities across 6 slots. All **unlocked** Spirits grant their scaled bonus permanently (`0%` at Lv 1 → `100%` of `maxBonus` at Lv 100); **slotting** is only required to level them and unlock the next slot.

## Endgame & Meta-Progression Terms

- **Altered World**: One of 5 NG+ World Engine scenarios (`60001..60005`) that swap Skill Milestone tables between two pairs of skills and amplify specific bonus sources (e.g., `mercantile: 2.0`, `artifact: 2.0`).
- **Animus**: NG+1+ parallel automation engine running independently alongside the Archmage. Uses up to 3 **Core Sockets** (1 Primary + 2 Auxiliary), 13 skill **Cores**, 39 calibratable **Components** (6 module slots/core with 2pc/3pc Skill Set bonuses), **Core Resonance** (up to `3×` XP), and a water-filling time-share scheduler.
- **Astral Web**: 60-node, 4-ring hex passive skill tree (`61000..61089`) in the World Engine, purchased with **Astral Shards** earned from NG+1 Completion Log thresholds (`1` per `10%`), World first clears (`+1` each), and VIP+ packs.
- **Era Stability**: Cumulative levels (`0..400`) across the 4 Chronomancy Eras (`Present`, `Past`, `Future`, `Void`). Odd levels grant Echo Chance (up to `+30%` base); even levels grant Wizard Spell Cast Speed (up to `+30%` base).
- **Warp Action & Warp Token**: Chronomancy Warp actions accelerate parallel systems (`Combat`, `Bazaar`, `Academy`, or `All`) while active and produce Time Crystals / Warp Tokens (`882`). Warp Tokens are automatically spent (`1`/completion unless **Warp Control** is toggled on) on non-warp Archmage actions for `×1.5` base action speed.
- **World Engine**: Meta-progression system unlocked in NG+1 (`standard_ng_plus_1`) governing the Astral Web, Altered Worlds roster cycles, and run resets.
