# Combat, Map, Wizards, Gear & Progression Gates (v3.0.10, Standard Mode)

This document details Combat math, Loadout gear (Artifacts, Potions, Tonics, Elixirs, Aspects, Tomes), the 64-hex Map & 15 Dungeons, the 24 Wizards, Guild Ranks/Quests/Shop, Gold Shop upgrades, and Inventory rules.

---

## 1. Combat System

Combat runs **continuously in parallel** with skilling, ticked by `battle.tick(dt * combatSpeedMult)`.

### Two-Phase Combat State Machine
1. **Preparation Phase (`preparing`)**:
   - Base duration: `3,000 ms × bonuses.combatPreparationDuration.value` (Astral Web `Quick Preparation` `61002` = `×0.9`).
   - On reaching `0`: transitions to `fighting`, latches `eyeEligible` (Transcendent Eye `1220` must be equipped at fight start AND end), and consumes 1 Potion (if auto-potion enabled) and 1 Tonic (if enabled) from inventory.
2. **Fighting Phase (`fighting`)**:
   - Player attacks with **Arcane Pulse** + **Commander** spell(s) + **Acolyte** spell(s) + **Spell Tome** spell(s).
   - Enemy attacks with basic attacks + Enemy Abilities.
   - **Victory**: Awards Souls, drop table rolls, conquest count (`+1`), clears consumed Potion/Tonic effects, and starts the next preparation phase.

### Exact Combat Formulas

#### Enemy Max HP & Basic Attack
- **Enemy Max HP**:
  $$\text{EnemyHP} = \left\lfloor \text{cS}(\text{difficulty}, \text{locId}) \times (\text{isDungeon} \;?\; 1.5 : 1) \times \big(1 - \text{diplomacy.getGlobalHealthReduction}(\text{locId})\big) \right\rfloor$$
- **Enemy Basic Attack** (base cooldown `1,000 ms`):
  $$\text{EnemyDmg} = \text{qp}(\text{difficulty}, \text{locId}) \times \big(1 - \text{eff}(\text{ENEMY\_DAMAGE\_REDUCTION})\big) \times \big(1 - \text{diplomacy.getTotalDpsReduction}(\text{locId})\big)$$
- **Enemy Abilities & Passives**:
  - Active ability cooldown: `round(baseCooldownMs * (1 + eff(ENEMY_ABILITY_COOLDOWN_INCREASE)))`.
  - Enemy passive debuffs can include: `negateSigil` (strips combat Sigil passive factors from relevant bonuses), `negateTome`, `negateArtifact`, `commanderCooldownIncrease`, `acolyteCooldownIncrease`, `commanderDamageReduction`, `acolyteDamageReduction`, `tomeDamageReduction`, `artifactDamageReduction`.

#### Player Max Barrier & Barrier Strain
- **Player Max Barrier**:
  $$\text{BarrierMax} = \text{round}\!\Big(\big(100 + \text{eff}(\text{BARRIER\_BONUS})\big) \times \text{barrierMultiplier} \times \text{aspectCombatMultiplier}\Big)$$
- **Barrier Strain (`SV`)**:
  - Threshold $e = \text{strainThreshold}$: default **`0.50`** (`50%` Barrier); `0.40` (`40%`) with `Aegis of the Ancients` (`1208`); halved (`×0.5`) by Astral Web `Deep Reserves` (`61063`).
  - Floor $c_u = \mathbf{0.10}$ (`10%`). Let $t = \text{playerBarrier} / \text{BarrierMax}$:
    $$\text{barrierDpsMult} = \begin{cases} 1 & t \ge e \\ 0.10 & t \le 0.10 \\ 0.10 + \frac{t - 0.10}{e - 0.10} \times 0.90 & 0.10 < t < e \end{cases}$$

#### Archmage Arcane Pulse
- **Base Cooldown**: `1,000 ms`, sped up by `1 + eff(ARCANE_PULSE_CAST_SPEED)` during combat.
- **Effective Damage**:
  $$\text{PulseDmg} = \Big((\text{totalSpellDamage} \cdot \text{dmgMult}) + \text{eff}(\text{ARCANE\_PULSE\_FLAT\_DAMAGE})\Big) \times \text{eff}(\text{SPELL\_DAMAGE\_MULTIPLIER}) \times M_{\text{aspect}} \times M_{\text{potion}} \times \text{barrierDpsMult} \times M_{\text{artifactPulse}}$$
  *(Attunement skill level grants `+(attunementLevel - 1)` to `ARCANE_PULSE_FLAT_DAMAGE`.)*

#### Wizard & Tome Spells
- Active fight cast speed multiplier: `(1 + potionWizardCastSpeedBonus) * bonuses.wizardSpellSpeed.value`.
- Individual spell cooldowns also scale with `SPELL_CAST_SPEED`, `WIZARD_SPELL_CAST_SPEED` (Chronomancy Eras), Commander/Acolyte cast speed, and Combat Artifacts (`Swift Learner's Charm`), minus enemy cooldown passives.
- Spell damage scales with `SPELL_DAMAGE_MULTIPLIER`, `aspectCombatMultiplier`, `potionDmgMult`, `COMMANDER_BURST_DAMAGE` / `ACOLYTE_BURST_DAMAGE` (`1.0× → 4.25×` linearly from Lv 1 to Lv 100), `tomeSpellDamageMult`, and Combat Artifacts.

---

## 2. Loadout Slots & Complete Gear Catalogues

### Equipment & Consumable Slots
- **Combat Slots**: `Commander` (1 Major Wizard), `Acolyte` (1 Minor Wizard; legacy save key `apprenticeId`), `Spell Tome` (33 crafted tomes: Fire `700–711`, Ice `721–731`, Lightning `742–751`; no tier cap), `Combat Artifact` (`1200–1211`), `Aspect` (`1450–1454`), `Potion / Flask` (`800–819`, 1/fight), `Tonic` (`770–787`, 1/fight).
- **Skilling Slots**: `Skilling Tome` (any `spellTome`), `Skilling Artifact` (`1212–1220`). Can be auto-swapped per skill via **Auto-Loadouts** (Gold Shop unlock).
- **Passive Inventory Slots (No Equip Needed)**: All owned **Sigils** automatically grant Combat & Skilling passives (scaled & capped per `bonusId`).

### 12 Combat Artifacts (`1200–1211`, from Appraisal)
| ID | Name | Effect |
|---:|---|---|
| `1200` | Warrior's Badge | Major Wizard (Commander) damage `×1.36` |
| `1201` | Apprentice's Sash | Minor Wizard (Acolyte) damage `×1.45` |
| `1202` | Ember Crown | `+2%` Wizard damage per combat second equipped, up to `+25%` (resets each fight) |
| `1203` | Novice Ember Ring | `+30%` Wizard damage while enemy HP `< 50%` |
| `1204` | Frost Circlet | Each combat role's first Wizard cast per fight deals `+50%` damage |
| `1205` | Novice Frost Ring | `+30%` Wizard damage while enemy HP `>= 50%` |
| `1206` | Storm Gauntlet | Every 4th Wizard cast echoes for `50%` damage |
| `1207` | Novice Storm Band | `+25%` Wizard damage while player Barrier `< 50%` |
| `1208` | Aegis of the Ancients | Barrier Strain begins below `40%` instead of `50%` |
| `1209` | Swift Learner's Charm | Each Acolyte cast grants `+5%` Acolyte cast speed, up to `+40%` (resets each fight) |
| `1210` | Chromatic Orb | Every 4 Wizard casts empower next Arcane Pulse by `+50%` damage (max 1 charge) |
| `1211` | Primordial Relic | All Wizard damage `×1.20` |

### 9 Skilling Artifacts (`1212–1220`, from Appraisal)
*(Scaled by `bonuses.skillingArtifactStrength.value`, e.g., Astral Web `Empowered Artifacts` `×1.2`.)*
| ID | Name | Effect |
|---:|---|---|
| `1212` | Sage's Monocle | Studying Location Curios grants `+25%` Appraisal Action XP |
| `1213` | Harvester's Pendant | Actions producing Essence have `10%` chance for an extra batch |
| `1214` | Crafter's Compass | `+5%` Chromatic Rune chance (`2254`) |
| `1215` | Lens of Fortune | Each conquered neighbor gives `15%` chance for an extra Artifact search when Scavenging |
| `1216` | Scholar's Quill | Research has `10%` chance to also drop documents from the preceding Research tier |
| `1217` | Timekeeper's Watch | `+5%` Echo chance (`2420`) |
| `1218` | Experience Medallion | Active/Animus Lectures grant `+20%` Wizard XP to lowest-level class members |
| `1219` | Relic of Preservation | Successful actions that preserve inputs grant `+25%` Action XP |
| `1220` | Transcendent Eye | Each missing combat loot type has `10%` chance to reroll once (must stay equipped start-to-end) |

### 8 Potions (Flasks), 8 Tonics & 8 Elixirs (from Alchemy)
- **Potions (1/fight, default auto-use priority high→low)**:
  - `800` Pale Marrow (`×1.10` dmg) | `801` Beasthide (`×1.10`, `+10%` cast spd) | `802` Glimmercap (`×1.15`, `+10%`) | `803` Titanbone (`×1.15`, `+15%`) | `804` Blackfang (`×1.20`, `+15%`) | `805` Prismatic Heart (`×1.20`, `+20%`) | `816` Greater Might (`×1.25`, `+20%`) | `819` Phoenixwrath (`×1.25`, `+25%`).
- **Tonics (1/fight, default auto-use priority high→low)**:
  - `770` Essence (`×1.5` Souls) | `771` Shard (`×1.5` Drop Chance) | `772` Seeker's (`×1.5` Drop Qty) | `773` Gambler's (`×1.3` all 3) | `774` Hoarder's (`×1.25` Souls/Qty, `×2.0` Chance) | `775` Quickening (`×2.0` Souls, `×1.5` Chance, `×1.75` Qty) | `782` Soul Harvest (`×5.0` Souls, `×2.0` Chance/Qty) | `787` Grandmaster (`×2.0` Souls/Qty, `×5.0` Chance).
- **Elixirs (equipped per skill, consumed `1`/physical completion)**:
  - `850` Wisp (`×1.10` XP) | `854` Ember (`×1.10` Rate) | `858` Scholar (`×1.10` Yield) | `862` Greater Wisp (`×1.25` XP) | `863` Titan (`+10%` Preserve) | `866` Elder Scholar (`×1.25` Yield) | `871` Primordial Ember (`×1.25` Rate) | `873` Primordial Titan (`+20%` Preserve). *(Preserve elixirs require input-consuming skills; Yield elixirs require item-producing skills.)*

### 5 Forged Aspects (`1450–1454`, Major Combat Multiplier)
Each Aspect multiplies **Arcane Pulse damage**, **Wizard spell damage**, AND **Player Max Barrier** by $1.25^n$ (scaled further in Relic Exchange Altered World). Forging consumes **6 Sigils** (Cracked + 4 action-uniques + shape-unique) AND **all 3 Elemental Dungeon boss drops** of that tier (Save-One respected):

| Tier | Item ID | Aspect | Mult | Sigil Requirements (Cracked / Each of 4 Uniques / Shape-Unique) | 3 Elemental Dungeons Required |
|---:|---:|---|---:|---|---|
| 1 | `1450` | Aspect of the Circle | `×1.25` | `10 / 2 / 1` | Molten Cavern (`104`), Crystal Caves (`204`), Thunder Hollow (`304`) |
| 2 | `1451` | Aspect of the Triangle | `×1.56` | `8 / 3 / 1` | Volcanic Depths (`108`), Frozen Temple (`208`), Stormcaller's Sanctum (`308`) |
| 3 | `1452` | Aspect of the Square | `×1.95` | `10 / 4 / 2` | Firelord's Sanctum (`112`), Frostbound Crypt (`212`), Tempest Tower (`312`) |
| 4 | `1453` | Aspect of the Pentagon | `×2.44` | `12 / 5 / 2` | Phoenix's Nest (`116`), Frostwyrm's Lair (`216`), Thundergod's Arena (`316`) |
| 5 | `1454` | Aspect of the Hexagon | `×3.05` | `15 / 4 / 3` | Inferno Citadel (`120`), Glacial Fortress (`220`), Tempest Spire (`320`) |

---

## 3. The 64-Hex Map, Conquest & Loot Multipliers

- **Structure**: Axial hex grid `(q, r)` with geometric 6-neighbor adjacency (`s = -q - r`).
  - **Neutral Start (1)**: `1` Verdant Clearing `(0, 0)`, difficulty `1`, conquest `10`.
  - **Fire Region (21)**: IDs `100–120`, difficulties `2, 5, 8, ..., 62`.
  - **Ice Region (21)**: IDs `200–220`, difficulties `3, 6, 9, ..., 63`.
  - **Lightning Region (21)**: IDs `300–320`, difficulties `4, 7, 10, ..., 64`.
- **15 Dungeons**: IDs `*04, *08, *12, *16, *20` in each elemental region (`enemyHealthMultiplier = 1.5`, `1.5×` Souls, `2×` Diplomacy XP, Aspect boss loot).
- **Accessibility & Conquest**: A tile is accessible iff it is Verdant Clearing or adjacent to at least one **conquered** tile. Reaching `conquestRequired` (`10` to `240` victories) conquers the tile, unlocking neighbors, Scavenging on that tile, location-gated Wizards, and the **Conquered Reward** (`3×` the First Victory Reward; Verdant Clearing has no Conquered Reward).
- **Loot & Soul Multipliers**:
  - **Drop Chance**: `bonuses.lootDropRate.value * tonicMult("combatDropChance")`.
  - **Drop Quantity**: `bonuses.combatDropQuantity.value * (loc.element === "ice" ? iceCombatDropQuantity : 1) * tonicMult("combatDropQuantity")` (+ `swiftVictoryQuantity` & `Transcendent Eye` reroll).
  - **Souls per Victory**:
    $$\text{Souls} = \left\lfloor \text{parSoulsPerEncounter}(\text{diff}, \text{locId}) \times \text{soulGain} \times (\text{isDungeon} ? 1.5 : 1) \times \text{tonicMult}(\text{"combatSoulDrops"}) \times (\text{loc.element} === \text{"lightning"} ? \text{lightningCombatSouls} : 1) \right\rfloor$$

---

## 4. The 24 Wizards & Role System

### Roles (4 Roles Total)
- **Major Wizards (12)**:
  - `commander` (**1 exclusive slot**): Casts combat spell(s); registers `COMMANDER_BURST_DAMAGE` (`2867`, `1.0× → 4.25×` linearly Lv 1→100). *(Does not register global `SPELL_CAST_SPEED` `2022` on `BonusManager`.)*
  - `manager` (**unlimited, default role**): Activates all `passive_noncombat` spells (including `additionalBonusIds`, e.g., Miravel's `+5%` across all 4 Epiphany bonus IDs `2252, 2850, 2851, 2852`).
- **Minor Wizards (12)**:
  - `acolyte` (**1 exclusive slot**): Casts combat spell(s); registers `ACOLYTE_BURST_DAMAGE` (`2868`, `1.0× → 4.25×`). *(Does not register global `SPELL_CAST_SPEED` `2022` on `BonusManager`.)*
  - `assistant` (**unlimited, default role**): Activates all `passive_noncombat` spells.

### Leveling & Cap
- **Cap**: `min(100, 10 + 10 * levelCapLicenseLevel)` (base 10; 9 Gold Shop licenses raise cap by `+10` each up to 100; Animus Academy 3pc set allows up to 102).
- **XP Curve**: Anchored in log-quadratic space at 3 target times (Lv 2: `60 s`, Lv 50: `1800 s`, Lv 100: `7200 s`) scaled by PAR Wizard XP rate and `XP_REQUIREMENT_MULTIPLIER = 2` (e.g., Lv 1→2 = `180`, Lv 3→4 = `228`, Lv 30→31 = `4,680`). XP banks up to current cap; leveling up is manual (`levelUpWizard` / `levelUpAllWizards`).

### Complete Wizard Roster
**Major Wizards (12)**:
| ID | Name | Unlock | Growth | Passive Non-Combat Bonus(es) (Base → Max Mult) |
|---:|---|---|---:|---|
| `1000` | Valdris | Loc `1` (Verdant Clearing) | `1.0` | Action Rate `+5%` (`×2`) |
| `1001` | Miravel | Guild Rank 2 | `1.2` | All Epiphany Chances `+5%` (`×2`) |
| `1002` | Voltaris | Guild Rank 5 | `2.2` | Alchemy XP `+10%` (`×4`), Alchemy Rate `+5%` (`×4`) |
| `1003` | Glaciana | Guild Rank 7 | `2.8` | Meditation XP `+10%` (`×4`), Meditation Rate `+5%` (`×4`) |
| `1004` | Chromius | Guild Rank 9 | `3.0` | Global Output `+2%` (`×5`) |
| `1005` | Temporus | Guild Rank 10 | `3.2` | Chronomancy XP `+10%` (`×4`) |
| `1006` | Bindicus | Guild Rank 11 | `3.5` | Harmonization `+5` (`×10`) |
| `1040` | Crystallis | Loc `204` (Crystal Caves) | `1.4` | Global XP `+5%` (`×4`) |
| `1041` | Nihilus | Loc `208` (Frozen Temple) | `1.8` | Research Output `+10%` (`×4`) |
| `1042` | Sylvanus | Loc `312` (Tempest Tower) | `2.5` | Scavenging XP `+10%` (`×4`) |
| `1043` | Arachnia | Loc `108` (Volcanic Depths) | `1.6` | Alchemy Rate `+5%` (`×4`), Preserve `+1%` (`×10`) |
| `1044` | Deepforge | Loc `310` (Arc Canyon) | `2.0` | Global Output `+2%` (`×5`) |

**Minor Wizards (12)**:
| ID | Name | Unlock | Growth | Passive Non-Combat Bonus(es) (Base → Max Mult) |
|---:|---|---|---:|---|
| `1020` | Pyra | Loc `101` (Scorched Earth) | `1.0` | Elemental Rune Output `+5%` (`×5`) |
| `1021` | Cryon | Loc `204` (Crystal Caves) | `1.8` | Essence Gain `+10%` (`×5`) |
| `1022` | Zappy | Loc `301` (Thunderclap Hills) | `1.2` | Attunement XP `+10%` (`×4`) |
| `1023` | Ignis | Guild Rank 2 | `1.4` | Research XP `+10%` (`×4`) |
| `1024` | Obscura | Guild Rank 4 | `2.5` | Appraisal XP `+10%` (`×4`), Appraisal Rate `+5%` (`×4`) |
| `1025` | Frostine | Guild Rank 6 | `3.2` | Attunement XP `+10%` (`×4`) |
| `1026` | Finder | Guild Rank 8 | `3.5` | Mysterious Artifact Drop Rate `×1.10` (`×5`) |
| `1060` | Lumina | Loc `305` (Lightning Ridge) | `2.2` | Sale Price `+1%` (`×10`) |
| `1061` | Murkveil | Loc `309` (Thunderpeak Mtns) | `3.0` | Wizard XP `+5%` (`×4`), Mana Regen `+10%` (`×4`) |
| `1062` | Granite | Loc `209` (Avalanche Pass) | `2.8` | Runecrafting Rate `+5%` (`×4`) |
| `1063` | Glimmer | Loc `205` (Blizzard Peaks) | `2.0` | Scavenging Output `+5%` (`×6`) |
| `1064` | Hex | Loc `203` (Frost Hollow) | `1.6` | Attunement Rate `+5%` (`×4`) |

---

## 5. Guild Ranks, Quests, Guild Shop & Gold Shop

### Guild Ranks & Quests
- **111 Quests across Ranks 0–12** (3 sequential tutorial quests `0..2`, plus 9 quests per rank `r*1000..r*1000+8` for Ranks 1–12; Grandmaster awarded upon high total completion).
- Quests require objectives (sticky once met) and/or item turn-ins (consumed on completion, respecting Save-One). Rewards grant **Guild Marks** + optional items, and raising Guild Rank unlocks Guild-gated Wizards, Shop upgrades, and Guild Shop tiers.

### Guild Shop (13 Items across 5 Tiers, Paid in Guild Marks)
- **Storage Slots** (IDs `1, 2, 10, 20, 30` across Tiers 0–4): 3 ranks each = **+15 slots** max.
- **Permanent Additive Bonuses** (2 ranks each, base cost `50` Marks scaled per rank):
  - Tier 1: `4` Spell Damage `+5%/rk` (`2020`), `6` Experience Gain `+5%/rk` (`2001`).
  - Tier 2: `13` Transcendent Stone Chance `+5%/rk` (`2650`), `14` Action Rate `+5%/rk` (`2060`).
  - Tier 3: `22` Mysterious Artifact Chance `+5%/rk` (`2651`), `23` Start Combat Barrier `+5/rk` (`2021`).
  - Tier 4: `32` Appraisal Rate `+5%/rk` (`2072`), `33` Wizard Spell Speed `+5%/rk` (`2655`).

### Gold Shop Catalogue
Tier-scaled prices divide by `bonuses.shopDiscount.value` (`2051`) and scale by PAR gold/sec × `parShopDiscount(tier)`:
- **Bank Slots**: Infinite (`+1` inventory slot; starts at `14` base slots; cost ramps with purchased count up to `400 - 14 = 386` then plateaus on the PAR curve).
- **Dual Brewing** (Max 1): Enables passive Alchemy brew of a second category at `10%` XP on every active brew success.
- **Epiphany Unlocks** (4 tiers): Unlocks Insight (unscaled), Epiphany, Breakthrough, Eureka (`1.1×` scaled) drops from Research.
- **Stone Seeker** (Guild Rank 7 gate): Grants additive `RESEARCH_STONE_CHANCE` (`2853`) for Silver Transcendent Stones during Research.
- **Diplomacy Range** (2 ranks: 50k @ T36, 200k @ T45) & **Diplomacy Spillover** (2 ranks: 100k @ T40 for 50% dist-1; 500k @ T54 for 10% dist-2).
- **Action XP Spillover** (Max 1, Guild Rank 11, 500k @ T90; `0.05×` cost with VIP+ 5): 20% XP spillover from Lv100 actions.
- **Mechanic Unlocks (Max 1 each)**: `FIELD_RESEARCH`, `ATTUNEMENT_ELEMENTAL_SYNERGY`, `AUTO_LOADOUTS`, `BAZAAR_ITEM_TOGGLES` (`×bazaarShopCost`), `WARP_CONTROL`.
- **Academy Upgrades**:
  - **Level Cap License** (9 ranks: 65k @ T9 → 2M @ T72): `+10` Wizard level cap per rank (`10 → 100`).
  - **Expanded Classroom (`CLASS_SIZE`)** (2 ranks, Guild Rank 6: 200k @ T22, 500k @ T36): `+2` class seats per rank (`6 → 10` base, `+4` VIP 3).
  - **Teacher's Pet** (2 ranks, Guild Rank 5: 65k @ T9, 130k @ T18): `1 / 2` favorite students (`+20%` Wizard XP × `teachersPetXp`).
  - **Lecture Efficiency** (3 ranks: 75k @ T9, 200k @ T18, 500k @ T27): `+5%` additive `WIZARD_XP_GAIN` per rank (`+15%` total).
- **Cauldron**: Sequential unlocks `CAULDRON → HEARTH → CRUCIBLE`, plus **Combustion Efficiency** (4 ranks, Guild Rank 2).
- **Bazaar** (`×bazaarShopCost`): Stalls 1–3 (Stall 1 grants 100 Scorched Wood; Stall 4 is VIP 2), Sale Types (`showroom`, `auction`, `backroom`, `liquidation`), Targets (`lowestValue`, `highestValue`, `lowestQuantity`), and Bulk Sale Slider ranks.
- **Screens, Skills & Materials**: `COMBAT` & `WIZARDS` screens (unscaled), lockable Skills (`×skillUnlockCost`), and unlimited bulk Materials (Vials `370`, Leather Bindings `360–362` scaled by `leatherBindingShopCost`, etc.).

---

## 6. Inventory, Save-One & Special Resources

- **Storage Capacity**: `14` base + Gold Shop Bank Slots + Guild Shop Storage Slots (`+15` max) + VIP ranks (`+3`/rank) + Bank Slot Tokens (`1400`). One slot per distinct `itemId`.
- **Save-One**: Reserves `1` unit from consumption, direct selling, Bazaar sales, quests, forging, elixirs, potions, tonics, and item transforms. Automatically enabled upon first acquisition of any `sigil` or `aspect`.
- **Sell Value Multiplier**:
  $$\text{SaleMult}(id, \text{mode}) = \text{salePriceBonus} \times (\text{isTome} ? \text{tomeSaleValue} : 1) \times (\text{mode} === \text{"direct"} ? \text{directSaleValue} : 1)$$
- **Currencies & Special Items**:
  - `Gold` & `Guild Marks` live on `player` (`resources.amounts` `[5, 0], [6, 0]` is legacy/unused in live saves).
  - `Souls` (`3`, sell `0.1`), `Mana Crystal` (`5`, sell `29`), and `Void Shard` (`6`, sell `49`) live as normal stackable items in `inventory.items`.
