# Skills & Auxiliary Stations Reference (v3.0.10, Standard Mode)

Exact formulas, inputs, outputs, Action-Level rules, and inter-system links for all 13 Skills (Chronomancy is covered in [endgame-and-save-schema.md](./endgame-and-save-schema.md)) plus the **Runic Cauldron** and **Bazaar**.

---

## 1. Research (`skillId: 1`)
- **Actions**: 12 `study` actions (`1–12`, Lv `1–95`, `2,000–18,000 ms`).
- **Outputs**:
  - `100%` Document (`556, 550, 557, 551, 552, 558, 553, 554, 559, 555, 560, 561`) + `10%` Paper Scrap (`570`).
  - **Epiphanies** (gated by Shop `EPIPHANY_UNLOCK` tiers 1–4): `Insight` `501` (`0.5%`, Action 1+), `Epiphany` `500` (`0.1%`, Action 2+), `Breakthrough` `502` (`0.02%`, Action 3+), `Eureka` `503` (`0.005%`, Action 4+).
  - **Stone Seeker**: `shop.getResearchStoneChance() * (actionTimeMs / 10000)` chance to drop `Silver Transcendent Stone` (`830`).
  - **Scholar's Quill (`1216`)**: `10% × skillingArtifactStrength` chance to also drop the prior Research tier's document.
- **Epiphany Pity Buildup**:
  - Every non-Research completion increments `epiphanyBuildupProgress[k] ∈ [0, 1]` by `(k === "insight" ? insightBuildup : 1) / actionsToCap`.
  - Effective drop chance: $P = (\text{scaledBase} + \text{progress}[k] \cdot \text{buildupCap}) \cdot (1 + \text{epiphanyChanceBonus})$. Resets `progress[k] = 0` on drop.
- **Field Research (`562`)**:
  - Generated on every non-Research completion: `pn((vipMastery ? 2 : 1) * fieldResearchGain * completions)`.
  - Spend rate slider `R ∈ [0, 10 * fieldResearchCapacity]`. When unlocked, `R > 0`, and stock `> 0`:
    $$\text{rateMult} = 1 + \text{maxBoost} \times \frac{R}{10} \quad (\text{maxBoost} = 2 \text{ Standard} \Rightarrow \mathbf{3\times},\; 5 \text{ VIP 1} \Rightarrow \mathbf{6\times})$$
- **Action-Level Rules**: `+1%` Research Output / 1 AL; `+2%` Epiphany Chance / 2 AL; `×1.25` Research Rate / 50 AL.
- **Key Milestones**: Lv10 `×1.15` Unlock Discount, Lv20 `+5%` Insight Chance, Lv30 `×1.5` Runecrafting Output, Lv40 `×1.1` Global Output, Lv50 `×1.35` Research Output, Lv60 `+10%` Echo, Lv70 `×1.1` Global XP, Lv80 `×1.25` Research Rate, Lv90 `×1.5` Attunement XP, Lv100 `×1.15` Spell Dmg.
- **Interlinks**: Root Document feeder for Runecrafting, Alchemy, Sigilry, Summoning, Mercantile; Epiphany feeder for 42/48 Meditation Concept Upgrades & Spirits.

---

## 2. Attunement & Mana (`skillId: 15`)
- **Mana Pool & Regeneration** (let $L = \text{Attunement Skill Level}$):
  $$\text{maxMana} = \max(1,\; \lfloor 100 \cdot L \cdot \text{manaPoolBonus} \rfloor), \qquad \text{regenRate} = L \cdot \text{manaRegen} \cdot M_{\text{animusManaRegen}}\;\text{mana/s}$$
- **Actions**: 36 casting actions (`1200–1251`: 12 Fire, 12 Ice, 12 Lightning; Mana cost `7` at Lv1 up to `762` at Lv99). Outputs **Elemental Essences** (`305, 310–317`) and **Market Goods** (`10100–10151`).
- **Mana Efficiency & Elemental Synergy**:
  - Effective mana cost: `max(1, baseManaCost * (1 + addSum * multProd))`.
  - Attunement AL gives `-2.5%` mana cost per 5 AL (up to `-50%` at AL 100); Lv80 milestone adds `-10%`.
  - **Elemental Synergy** (Shop unlock): When current combat map tile element matches the cast action's element, adds both a mana cost reduction and a casting rate multiplier (`attunementElemSynergy`, `2870`). When mismatched, Astral Web `Elemental Contrast` (`61038`) applies `×1.2` output (`attunementMismatchOutput`).
- **OOM Auto-Pause / Auto-Resume**: Running out of Mana pauses the action (`mana.pausedActionId`) and automatically resumes it once `currentMana >= effCost` (cancelled if the player manually starts another action).
- **Action-Level Rules**: `+2%` Rate / 2 AL; `-2.5%` Mana Cost / 5 AL; `×1.25` Output / 50 AL.
- **Key Milestones**: Lv30 `×1.5` Spirit Slot Gold Discount, Lv60 `×1.5` Chronomancy XP, Lv80 `-10%` Mana Cost, Lv90 `×1.5` Mercantile Output.
- **Interlinks**: Primary Essence supplier (Runecrafting/Alchemy/Mercantile), primary Market Good feeder (Bazaar), and grants `+(Attunement Level - 1)` flat Arcane Pulse combat damage.

---

## 3. Runecrafting (`skillId: 3`)
- **Actions**: 30 active actions:
  - **18 Elemental Runes** (`200–214, 220–222`: 6 tiers Basic/Strong/Area/Fast/Super/Mega × Fire/Ice/Lightning). Inputs: Research Documents + Elemental Essences. Outputs scaled additionally by `runecraftBonusChance`.
  - **12 Craftable Spell Tomes** (`category: "tomes"`: 4 Fire `320/323/326/329`, 4 Ice `621/624/627/630`, 4 Lightning `1022/1025/1028/1031`). Inputs: Research Docs + Shop Leather Bindings (`360–362`) + Runes (+ Major Lightning Essence for top tome). Outputs non-stackable Spell Tome + `1` Leather Scrap (`572`).
- **Chromatic Runes (`615–619, 623`)**: Proc bonus outputs during Runecrafting (no standalone recipes):
  $$c = \max\big(0,\; \text{Qo}(\text{chromaticRuneChance}, L) + (\text{vipChromatic} \land L < 20 ? 0.02 : 0)\big) \times (\text{vipChromatic} ? 2 : 1)$$
  Runecrafting AL grants `+2%` per 20 AL (starting AL 20 normally, AL 1 with VIP+ 1). Overflow above `100%` scales proc quantity.
- **Action-Level Rules**: `+1%` Rate / 1 AL; `+2%` Chromatic Chance / 20 AL; `×1.5` Output / 90 AL.
- **Key Milestones**: Lv30 `×1.5` Sigilry Output, Lv50 `+3%` Chromatic Chance, Lv60 `×1.5` Attunement Output, Lv90 `×1.5` Chronomancy XP.
- **Interlinks**: Feeds **Runic Cauldron** (all global buffs), **Sigilry** (Chromatic Runes), **Combat & Skilling Loadouts** (Spell Tomes), and **Mercantile**.

---

## 4. Alchemy (`skillId: 5`)
- **Actions**: 24 brewing actions across 3 categories: **8 Potions/Flasks** (`410–417`), **8 Tonics** (`430–437`), **8 Elixirs** (`450–457`).
  - Inputs: Shop Vials (`370`) + Research Documents + **Selectable Combat Reagents** (respecting `selectableInputAllowlists`).
  - Failure output: `Glass Shard` (`760`, scaled by output mult) + `25%` XP. Inputs are lost on failure unless Astral Web `Careful Failures` (`61056`) is allocated.
- **Success Rate Formula**:
  $$P_{\text{success}} = \text{clamp}\big(\text{action.successRate} + \text{bonuses.alchemySuccessRate} + b_C(\text{alchemySkillLevel}),\; 0,\; 1\big)$$
- **Dual Brewing (Passive Brewing)**: Gold Shop unlock lets the player select a second Alchemy action (`passiveBrewingActionId`) of a **different category**. Every successful active Alchemy completion (including Echo procs!) triggers the passive brew at **`10%` XP** (`2.5%` on fail).
- **Action-Level Rules**: `+1%` Preserve / 5 AL; `×2` Rate / 95 AL.
- **Interlinks**: Converts Combat Reagents + Research Docs + Gold (Vials) into Combat DPS/loot multipliers (Flasks/Tonics) and Skilling multipliers (Elixirs).

---

## 5. Runic Cauldron (Parallel Buff Station)
- **Active Condition**: Runs in parallel whenever `unlocked && burningEnabled && skills.getActiveManagedSkillId() !== null`. Stops after finishing the current rune if skilling stops.
- **Rune Selection**: Scans the active skill's `skillElementPriority` (excluding `ice` for non-input skills and `lightning` for non-output skills), picking the **highest-tier allowed rune** (`T5` Mega down to `T0` Basic) with sufficient stock.
- **Burn Cycle & Rune Cost**:
  - Cycle duration: `10,000 ms × bonuses.cauldronSustain.value` (`2860`).
  - Runes consumed per cycle (`T0..T5`): `[1, 2, 3, 5, 10, 15]`.
  - Tier base values (`T0..T5`): `[0.10, 0.20, 0.35, 0.50, 0.75, 1.00]`.
- **Hearth & Crucible Magnitude Scaling**:
  - Base buff without Hearth/Crucible is `tierBonus * bonusScale / 4`.
  - **Hearth** (burns `fuelAllowlist`, drains `hearthDrain(tier) * hearthEnergyDrain`): multiplies buff by **`×2`**.
  - **Crucible** (burns `catalystAllowlist`, drains `crucibleDrain(tier) * crucibleEnergyDrain`): multiplies buff by **`×2`**.
  - **Combined (`M_mag = 4`)**: cancels the `/ 4`, yielding full `tierBonus * bonusScale`!
  - **Combustion Efficiency** (4 Shop tiers): scales item energy yield per fuel/catalyst item.
- **4 Elemental Buffs (`XC`)**:

| Element | Bonus Target | Channel | `bonusScale` | Base Only (T0 → T5) | Hearth + Crucible `×4` (T0 → T5) |
|---|---|---|---:|---|---|
| **Fire** | `EXPERIENCE_GAIN` | Multiplicative | `2.0` | `+5% → +50%` | **`+20% → +200%` (3× XP)** |
| **Ice** | `PRESERVE_RESOURCES` | Additive | `0.3` | `+0.75% → +7.5%` | **`+3% → +30%` Preserve** |
| **Lightning** | `OUTPUT_MULTIPLIER` | Multiplicative | `1.0` | `+2.5% → +25%` | **`+10% → +100%` (2× Output)** |
| **Chromatic** | `GLOBAL_ACTION_RATE` | Multiplicative | `1.0` | `+2.5% → +25%` | **`+10% → +100%` (2× Rate)** |

---

## 6. Meditation & Concept Upgrades (`skillId: 6`)
- **Actions**: 8 Concepts (`500–507`, `5,000 ms` each): `Inquiry` (Lv1), `Craft` (Lv10), `Battle` (Lv20), `Binding` (Lv30), `Wards` (Lv45), `Discovery` (Lv60), `Commerce` (Lv75), `Authority` (Lv90).
- **Drops**: `5%` `Silver Transcendent Stone` (`830`) and `1%` `Gold Transcendent Stone` (`831`), scaled by `TRANSCENDENT_STONE_DROP_CHANCE (2650)`.
- **48 Concept Upgrades (`3000–3047`)**: 6 per Concept, max **8 ranks** each.
  - **AL Unlock Gates** (identical for every Concept): Action Levels **`1, 15, 35, 55, 75, 100`**.
  - **Costs**: Alternating Silver/Gold Transcendent Stones (`mVe(par, balance, id, rank)`) + escalating **Epiphany items** on 42 of 48 upgrades (`Insight → Epiphany → Breakthrough → Eureka`; exact cost = `parEpiphanyCost(tier, itemId) * rank`).
  - **Effects**: Permanent `+5%/lv` skill XP/Rate across all skills, Global XP (`3003`), Global Rate (`3005`), Output (`3041`), Preserve (`3008`), Chromatic Chance (`3009`), Spell Dmg (`3013`), Barrier (`3014`/`3017`), Mana Regen (`3015`), Spirit Discounts (`3021`/`3023`), Echo (`3028`), Harmonization (`3027`), Sale Price (`3036`/`3037`), Shop Discount (`3038`), Bazaar Speed/Prestige (`3039`/`3040`), Enemy Dmg Red. (`3044`), Self-Study Speed (`3047`).
- **Action-Level Rules**: `+1%` Rate / 1 AL; `+2%` Stone Chance / 5 AL; `×1.5` Output / 90 AL.
- **Key Milestones**: Lv10 `×1.2` Global XP, Lv30 `×1.5` Research Output, Lv40 `×1.15` Unlock Discount, Lv60 `×1.5` Academy XP, Lv70 `×1.1` Global Rate, Lv90 `×1.5` Chronomancy Output, Lv100 `×1.1` Spell Dmg.

---

## 7. Summoning & Spirits (`skillId: 8`)
- **Structure**: **6 Slots**, **42 Spirits** (backend actions `701–742`, progression Lv `1–99`). Slot 1 starts open; Slot `s+1` unlocks automatically once Slot `s` has an unlocked Spirit slotted.
- **Critical Rule — Permanent Activation**: **Every UNLOCKED Spirit grants its bonus permanently** regardless of whether it is currently slotted! Slotting is only required to **gain XP** and unlock the next slot.
- **Bonus Scaling**: Let $p = \text{clamp}((L - 1) / 99, 0, 1)$:
  - Multiplicative: `1 + (maxBonus - 1) * p * Yn("spirit")`
  - Additive: `maxBonus * p * Yn("spirit")`
  *(Zero bonus at Lv 1; full `maxBonus` at Lv 100. Astral Web `Awakened Spirits` `61026` starts spirits at Lv 5.)*
- **Slotting Cost**: Paid each time you change a slot to a different spirit: `max(1, floor(goldCost / spiritSlottingGoldDiscount))` and `max(1, floor(itemAmount / spiritSlottingItemDiscount))`.
- **Active vs. Passive Anchoring**:
  - **Active Anchoring (`700`, `3,000 ms` base)**: Costs Souls summed across all slotted spirits with `AL < 100` (scaled by `parSoulRate * 4`); grants full `anchorXp` simultaneously to **all slotted spirits** (up to 6 at once).
  - **Passive Anchoring (Parallel)**: Runs continuously while `>= 1` spirit is slotted at **`0` Soul cost**. Every **`300,000 ms` (5 min = 100× slower than active)**, grants `anchorBaseXP * passiveAnchorXp` to every slotted spirit.
- **Action-Level Rules**: None (replaced by Spirit linear scaling). Milestones include Lv30 `×1.5` Attunement Output, Lv50 `×2` Mana Pool, Lv60 `×1.5` Scavenging XP.

---

## 8. Sigilry (`skillId: 10`)
- **Actions**: 20 Scribing actions (`900–919`): **5 Shapes** (`circle, triangle, square, pentagon, hexagon`) × **4 Substrates** (`paper` Docs, `stone` Ore/Chromatic Runes, `bone` Combat Mats, `essence` Chromatic Runes + Combat Mats), Lv `1–95`, `4,000–8,000 ms`, plus Gold cost.
- **Harmonization & Success Formula**:
  $$\text{Harmonization}(a) = L_{\text{sigilry}} + \text{AL}_a + \text{globalHarmonization}$$
  $$P_{\text{success}} = \text{clamp}\!\left(\text{clamp}\!\left(\frac{\text{Harmonization}}{\text{PAR\_Difficulty}}, 0, 1\right) + \text{sigilrySuccessChance},\; 0,\; 1\right)$$
- **Backfire Stun**: Failure grants `25%` XP and pauses Sigilry for `backfireStunMs` (`2,000–4,000 ms`), auto-resuming when `stunRemaining` reaches `0`.
- **5 Outcome Tiers per Action**: Cracked Shape (`~75–97%`), Inert Substrate (`~2–16%`), Substrate Utility Sigil (`~1–8%`: Insight/Preservation/Neutral Damping/Haste), Perfect Shape (`~0.024–0.187%`), Unique Shape×Substrate Rare (`~0.010–0.075%`). Unowned non-cracked/inert sigils get weight multiplied by `bonuses.unownedSigilWeight.value` (`×2` via Astral Web `Missing Pieces` `61039`).
- **Dual Passives & Aspects**: Every one of the 38 Sigils grants **both** a passive Combat bonus and a passive Skilling bonus just by sitting in Inventory (capped/scaled via `sigilScaling`, auto-protected by Save-One). Cracked + 4 action-uniques + shape-unique per shape are required to forge the 5 Combat **Aspects**.
- **Action-Level Rules**: `+1.5%` Rate / 1 AL; `+1` Harmonization / 1 AL; `×1.75` Output / 95 AL.

---

## 9. Scavenging (`skillId: 12`) & Diplomacy (`skillId: 16`)
Both are manager-driven skills tracked via per-location `locationExperience` (`1..100` per map hex).

### Scavenging
- **Base Time**: `10,000 ms`. Requires target map tile to be **conquered**. Location Level grants a supplemental rate multiplier `1 + min(0.25, max(0, L - 1) * 0.005)` (`+0.5%/Lv` across Lv 2–51, capped at `×1.25`).
- **Per-Location Base XP & Adjacent XP Synergy**: Base location XP is `TBe(loc) = floor(10 + KH(loc) * 0.9)` (where `KH(loc)` maps location difficulty onto `1..100`). Every map Location initializes to Lv `1` (even unconquered tiles), so `baseScavXp = floor(TBe(loc) * (1 + 0.01 * sum(scavLevel of all adjacent hexes)))` before XP multipliers (`floor(baseScavXp * xpMult)` then `floor(* compression)`).
- **Outputs & Derived Drop Table**:
  - **Artifact Output Multiplier**: `globalOutput * skillOutput * (1 + floor(L / 5) * 0.01) * yieldElixir * compression` (`×1.20` Location Level output at Lv 100, multiplicative).
  - **Non-Artifact (Material) Output Multiplier**: `(1 + (max(0, artifactOutputMult) - 1) * 0.2) * scavengingMaterialOutput` (`20%` of bonus Artifact Output Multiplier, then multiplied by `scavengingMaterialOutput`).
  - **Scavenging Drop Table (`YH` / `XH`)**: Separate from Combat drops; runs on **all 64 Locations including Dungeons**, filtering out only **Souls** (`3`) and the 15 legendary **Dungeon** boss Aspect materials (`1300–1304, 1310–1314, 1320–1324`). Each item receives a deterministic hash-derived chance in `5%–50%` and a PAR-budgeted integer base quantity scaled by the Non-Artifact Output Multiplier (`max(1, round(baseQty * nonArtifactOutputMult))`).
  - **Mysterious Artifacts**: Penalty-free stockpile allowance = `1 + artifactStockpileAllowance` (`+10` via Astral Web `61046`); excess above cap penalizes drop chance by `0.9 ^ max(0, owned - allowance)`. Location artifact rate scales `1.0× → 1.1×` (Lv 1→100), and Scavenging AL 100 grants `×1.5`.
  - **Adjacent Conquered Searches**: Every conquered neighbor rolls an independent artifact drop at `25%` of that neighbor's base rate, multiplied by the current Location's artifact drop-rate multiplier, `adjacentArtifactChance`, and the neighbor's own stockpile penalty (`0.9 ^ max(0, neighborOwned - allowance)`); `Lens of Fortune` (`1215`) adds a second `15% × artifactStrength` roll per conquered neighbor, yielding combined chance `h * (1 + extra * (1 - h))`.
- **Action-Level Rules**: `+0.5%` Rate / Lv (Lv 2–51, cap `+25%`); `+1%` Output / 5 AL (multiplicative); `×1.5` Mysterious Artifact Drop Rate / 100 AL.

### Diplomacy
- **Base Time**: `8,000 ms`. Auto-stops at Location Level 100.
- **Range**: At Shop Range Lv 0, requires conquered or accessible tile; at Range Lv 1–2, any tile within geometric hex distance `<= range` of any conquered/accessible tile.
- **Tribute Cost**: Raw base Gold (+ optional item) from `G9e(locId)`, reduced by `r = min(0.99, diplomacyTributeReduction + 0.005 * locLevel)` and **floored** (`max(1, floor(base * max(0.01, 1 - r) * itemCostMult))`, where `diplomacyItemCost` applies to non-Gold items only).
- **XP & Hex Spillover**: Base location XP is `KX(loc) = floor(10 + loc.difficulty * 2)`; Dungeons grant **`2×`** base XP; unconquered tiles multiply by `frontierDiplomacyXp` (`×1.5` via Astral Web `61022`). Spillover radiates XP to surrounding hexes: **`50%`** at distance 1 (Shop Lv1), **`10%`** at distance 2 (Shop Lv2), **`5%`** at distance 3 (VIP 5).
- **Combat Weakening**: Per-location level reduces that tile's Enemy DPS (`aQ(locLevel)`), combined with global `diplomacyExperienceReduction`; Diplomacy **Skill Level** reduces **Enemy Max HP** globally across the entire map!
- **Action-Level Rules**: `+1%` Rate / 2 AL; `+0.5%` Tribute Reduction / 1 AL.

---

## 10. Appraisal (`skillId: 13`)
- **Mode A — Identify Artifact (`1101`, `30,000 ms`)**: Consumes 1 Mysterious Artifact from Scavenging (level-gated by Appraisal Skill Level; second-outcome overlevel threshold `5 - appraisalOutcomeLevelReduction`). Produces either one of the **21 Unique Artifacts** (`1200–1220`) or a **Location Curio** (`21xxx`). Does **not** trigger Echo or Preservation.
- **Mode B — Study Items (11 Manager-Driven Actions: `1100, 1102–1111`, Lv `1–95`, `3.0–4.5 s`)**: Consumes items from category allowlists (`Materials, Market, Mixology, Reagents, Precursors, Flasks, Tonics, Elixirs, Sigils, Artifacts, Spell Tomes`) strictly as an **Appraisal XP sink** (grants no gold/items).
  - Boosted by `Sage's Monocle` (`+25%` Curio Study XP), `Relic of Preservation` (`+25%` XP when preserved), and Astral Web `Curio Study` (`×1.1`). Supports Preservation and online Echo (no offline Echo).
- **Action-Level Rules**: **`+2%` Rate / 1 AL** (fastest AL rate scaling in game); `+1%` Preserve / 20 AL; `×1.25` Rate / 50 AL.
- **Key Milestones**: Lv10 `×1.2` Sale Price, Lv20 `×1.5` Appraisal Output, Lv30 `×1.5` Meditation XP, Lv60 `×1.5` Attunement XP, Lv90 `×1.5` Wizard XP, Lv100 `×1.15` Global Output.

---

## 11. Mercantile (`skillId: 14`) & Bazaar (Parallel Gold Engine)

### Mercantile (v3.0.10 Funding + 32-Node Skill Tree)
*(Legacy `BARTER_*` and `ROUTE_*` actions are retired in v3.0.10.)*
- **10 Funding Actions (`970–979`, Lv `1–95`, `15–30 s`, outputting `1–4` base Merchant Seals `1351`)**:
  - Output multiplies by `max(1, mercantileSkillLevel) * (1 + mercantileTradeProfit) * outputMult`.
  - Each action has **4 cost bands** at `AL 1, 25, 50, 75` consuming Gold + 1–2 discipline items.
- **Commodity Swaps**: Enabled by Tree Node 4 (`+10%/lv`, max 40%) + Node 6 Lv 4 (`+10%` → **50% max chance**; unlocks Swap Tiers `1..4`). Each eligible rare item rolls independently, returning Chromatic Runes, Epiphanies, Rare Sigils, Transcendent Stones, and Market Treasures (doubled by Astral Web `61059`).
- **32-Node Skill Tree (`8 Rows × 4 Cols`, max Lv `4` each, paid in Merchant Seals `/ mercantileUpgradeDiscount`)**:
  - Row Skill Level Gates: `1, 10, 20, 35, 50, 65, 80, 95`. Rows 2–8 require an orthogonally adjacent node at **`Lv >= 2`**.
  - High-impact nodes (at Lv 4): R1 Unlock Discount `×1.1`, Sale Price `×1.1`, Commodity Swap `+40%`; R2 Shop Discount `×1.1`, Counterparties T4, Alchemy Success `+10%`, Chromatic `+10%`; R3 Artifact Drop `×1.1`, Epiphany `+10%`, Rare Sigil `+10%`, Time Crystal `×1.1`; R4 Stone Chance `×1.1`, Chronomancy Potency `+10%`, **Bazaar Prestige Cap `+2.0`**; R5–R7 `×1.2` skill XP/Rate/Output & `×1.4` Mana Regen; **R8: `×3.0` Stability Production, `×1.1` Global XP, `×1.1` Global Rate, `×1.1` Global Output**.
- **Action-Level Rules**: `+1%` Output / 2 AL; `+20%` Preserve threshold at AL 90.

### Bazaar (Parallel)
- **4 Stalls** (Stalls 1–3 Gold Shop; Stall 4 VIP 2), ticked by `dt * bazaarSpeedMult`.
- **5 Sale Types**:
  | Type | Tick Rate | Base Qty | Markup | Prestige Gen | Notes |
  |---|---:|---:|---:|---:|---|
  | `standard` | `5,000 ms` | `1` | `2×` | `+0.05` | Default unlocked |
  | `showroom` | `25,000 ms` | `1` | `5×` | `+0.50` | Best Prestige generator |
  | `auction` | `10,000 ms` | `1` | `max(1, interest) × auctionSaleValue` | `+0.10` | Resets `interest = 0` on sale |
  | `backroom` | `50,000 ms` | `1` | `10×` | `0` | Highest flat markup |
  | `liquidation` | `1,000 ms` | `50` | `0.9×` | `0` | Requires explicit item opt-in |
- **Prestige**: Cap `1.0 + bazaarPrestigeCap` (`3.0` with Mercantile Node 16). Decays continuously at `prestige^1.2 * 0.05 / s`.
- **Sale Gold Formula**:
  $$\text{qty} = \min(\text{sellable},\; \lfloor \text{baseQty} \cdot \text{bulkSaleMult} \rfloor)$$
  $$\text{gold} = \text{sellValue} \cdot \text{qty} \cdot \text{typeMarkup} \cdot (\text{isMarket} ? Y_b : 1) \cdot (1 + \text{prestige}) \cdot \text{salePriceBonus} \cdot (\text{isTome} ? \text{tomeSaleValue} : 1)$$

---

## 12. Academy (`skillId: 17`)
- **Actions**: 12 Lecture actions (`1400–1415`, `10,000 ms` base, one per other skill topic).
- **Active Build → Passive Self-Study Loop**:
  - **Active Lecture**: Accumulates `activeTimeAccumulatedMs += dt * academySpeedMult * (1 + academyStudyRate)`. Builds `selfStudyMultiplier` **quadratically** over **`18 min` (`1,080,000 ms`)**:
    $$\text{selfStudyMultiplier} = 1 + 99 \cdot \min\!\left(1,\; \frac{\text{activeTimeMs}}{1{,}080{,}000}\right)^2 \in [1,\; 100]$$
  - **Passive Self-Study (Parallel)**: Upon switching to any other skill, runs passively until `selfStudyMultiplier` decays linearly back to `1×` over:
    $$T_{\text{decay}} = \frac{6\text{ hours}}{\max(0.05,\; 1 - \text{clamp}(\text{selfStudyDecayReduction}, 0, 0.95))}$$
    Advances Self-Study cycles at `dt * academySpeedMult * (selfStudyMultiplier / 100)`, awarding **`50%` Wizard XP** (`E4 = 0.5`) and **`25%` Academy Action XP** (`C4 = 0.25`) scaled by `selfStudyMultiplier / 100`.
- **Exact Wizard XP Formula** (for each wizard $w$ in class, `6` base seats + `2–4` Shop + `4` VIP 3):
  $$\text{XP}(w) = \left\lfloor 10 \times 10^{\text{completion}\%/100} \times \left(1 + \frac{L_{\text{topic}}}{100}\right) \times M_{\text{wizXp}} \times M_{\text{elem}}(w) \times M_{\text{chrom}}(w) \times M_{\text{pet}}(w) \times M_{\text{medallion}}(w) \times s \right\rfloor$$
  - $10^{\text{completion}\%/100}$: **`1×` at 0% → `10×` at 100% Completion Log!**
  - $M_{\text{elem}}(w) = \mathbf{1.5}$ if current map location's element matches wizard's element (or non-elemental tile for chromatic wizards).
  - $M_{\text{pet}}(w) = 1.20 \times \text{teachersPetXp}$ for Teacher's Pet favorites.
  - $M_{\text{medallion}}(w) = 1 + 0.20 \times \text{artifactStrength}$ (active/Animus lectures only) for lowest-level class members when `Experience Medallion` (`1218`) is equipped.
  - Combat-assigned wizards (`commander`/`acolyte`) cannot attend unless VIP 3 (`Remote Education`) is owned.
- **Action-Level Rules**: `+2%` Rate / 2 AL; `+5%` Study Rate / 10 AL; `×1.25` Wizard XP / 50 AL.
- **Key Milestones**: Lv10 `×1.2` Unlock Discount, Lv30 `×1.5` Alchemy XP, Lv50 `×1.5` Wizard XP, Lv60 `×1.5` Sigilry XP, Lv90 `×1.5` Scavenging Output, Lv100 `×1.1` Spell Dmg.
