# Archmage Idle Companion

Domain vocabulary for the Archmage Idle companion web app (Standard mode). Captures the shared language across the game's progression model and the companion tool's analysis, visualization, and save-tracking features.

## Companion Tool

**Catalog**:
The versioned static dataset extracted from the installed game client describing all **Skills**, **Actions**, **Items**, **Locations**, **Wizards**, **Spirits**, **Sigils**, and acquisition rules.
_Avoid_: Database, manifest, game dump

**Codex**:
The default, no-save-required encyclopedia experience allowing players to inspect all unlocked and locked **Catalog** entries, drop tables, and **Acquisition Graphs**.
_Avoid_: Wiki, guest mode, static view

**Save Snapshot**:
A decoded, timestamped import of a player's Standard-mode save file stored locally for current-state inspection or historical progress comparison.
_Avoid_: Profile, backup, save slot

**Acquisition Graph**:
A directed dependency graph centered on a target **Item**, tracing both its upstream acquisition sources (**Actions**, **Locations**, shops, transforms, and ingredient **Items**) and its downstream consumption uses.
_Avoid_: Crafting tree, recipe chart, drop graph

**Base Value**:
The unmodified rate, duration, drop chance, or quantity defined by the **Catalog** before any player bonuses apply.
_Avoid_: Raw stat, default value

**Effective Value**:
The live calculated value of a stat after applying all active **Bonus Factors** reconstructed from a **Save Snapshot**.
_Avoid_: Final stat, real value, computed value

**Stat Breakdown**:
The itemized list of **Base Value**, contributing **Bonus Factors** by **Channel**, combined multiplier, and **Effective Value** shown for any calculated stat.
_Avoid_: Tooltip math, formula popup

**Bonus Factor**:
A single named modifier registered by a game source (such as a **Wizard**, **Sigil**, **Skill Milestone**, or **Elixir**) onto a **Channel** with an **Actor Scope**.
_Avoid_: Buff, modifier entry

**Legacy Item**:
An **Item** present in the **Catalog** that has no valid acquisition path in the current game version.
_Avoid_: Broken item, orphan item, unused item

**Milestone Route**:
An ordered 130-step sequence of **Skill Milestones** (Levels 10 through 100 across all thirteen **Skills**), annotated with progression gates, optimizing wall-clock time to 100% **Completion Log** for a given run tier.
_Avoid_: Unlock route, decade order, leveling order

## Core Engine & Progression

**Skill**:
One of the thirteen core magical disciplines leveled by earning **Skill Points** from its **Actions** or **Locations**.
_Avoid_: Profession, mastery, class

**Action**:
A repeatable task within a **Skill** that consumes inputs or time and produces **Items**, currency, or progression state.
_Avoid_: Recipe, task, job

**Action Level**:
The individual mastery level of a single **Action** or **Location** within a **Skill**; each level grants one **Skill Point** and activates **Action Level Bonuses**.
_Avoid_: Mastery level, recipe level

**Skill Level**:
The parent level of a **Skill** derived strictly from cumulative **Skill Points**, unlocking **Actions** and **Skill Milestones**.
_Avoid_: Discipline level, total level

**Skill Point**:
A progression unit awarded whenever an experience-tracked **Action** or **Location** gains an **Action Level**.
_Avoid_: Mastery point, rank point

**Skill Milestone**:
A permanent **Bonus Factor** unlocked at fixed **Skill Level** intervals that often buffs a different **Skill** or combat stat.
_Avoid_: Perk, tier bonus

**Action Level Bonus**:
A dynamic **Bonus Factor** projected at evaluation time from an **Action**'s current **Action Level** rather than stored globally.
_Avoid_: Mastery perk

**Channel**:
The mathematical bucket—multiplicative or additive—through which **Bonus Factors** combine inside a stat.
_Avoid_: Bucket, layer, stack type

**Actor Scope**:
The target visibility of a **Bonus Factor**, determining whether it applies to the Archmage, the **Animus**, or both.
_Avoid_: Owner, target agent

**Compression**:
Batching of excess action speed beyond the minimum action duration floor into multiple completions per cycle.
_Avoid_: Overclock, tick batching, overflow speed

**Echo**:
A chance for a successful Archmage **Action** to immediately repeat once, re-consuming inputs and rolling **Resource Preservation** without consuming extra **Elixirs** or **Warp Tokens**.
_Avoid_: Double proc, crit craft, multicast

**Resource Preservation**:
The chance to retain consumed inputs upon completing an **Action**.
_Avoid_: Save chance, no-consume chance

**Action XP Spillover**:
A late-game mechanic redirecting a portion of experience earned by a capped **Action** to the lowest-level unlocked **Action** in the same **Skill**.
_Avoid_: Overflow XP

**XP Carryover**:
The preservation of excess experience past a level boundary into subsequent levels within a single completion; always active offline, gated online.
_Avoid_: Multi-leveling, rollover XP

**PAR**:
The game's internal tier-indexed balance model of expected player power used to derive unlock costs, experience requirements, difficulty, and resource scaling.
_Avoid_: Balance curve, difficulty scalar

**Completion Log**:
The overall progression percentage aggregating **Skills**, **Location** conquest, **Guild** progress, discovered **Items**, and (in NG+) **Animus** calibration.
_Avoid_: Total progress, mastery score

**Save-One**:
An inventory lock reserving a single unit of an **Item** stack from consumption, sale, quests, or forging.
_Avoid_: Lock item, favorite, protect

## Combat, Map & Wizards

**Location**:
One of the hex tiles on the world map where combat, **Scavenging**, and **Diplomacy** take place; includes standard tiles and **Dungeons**.
_Avoid_: Zone, stage, area, mob

**Dungeon**:
A high-health elemental **Location** that drops unique boss materials required to forge **Aspects**.
_Avoid_: Boss node, raid

**Conquest**:
Reaching the required victory count on a **Location**, unlocking adjacent **Locations**, **Scavenging** on that tile, and location-gated rewards or **Wizards**.
_Avoid_: Clear, completion, mastery

**Barrier**:
The player's combat health pool; dropping below its strain threshold triggers **Barrier Strain**, degrading player combat damage.
_Avoid_: HP, shield, health

**Arcane Pulse**:
The Archmage's baseline combat attack, scaled by Attunement **Skill Level** and combat multipliers.
_Avoid_: Basic attack, auto-attack

**Wizard**:
An unlockable Major or Minor ally assigned to either a combat role (**Commander** or **Acolyte**) or a non-combat passive role (Manager or Assistant).
_Avoid_: Hero, companion, minion

**Commander**:
The single Major **Wizard** assigned to cast spells and boost burst damage in combat.
_Avoid_: Leader, main mage

**Acolyte**:
The single Minor **Wizard** assigned to cast spells and boost burst damage in combat.
_Avoid_: Apprentice, sidekick

**Aspect**:
An equippable combat multiplier forged from **Sigils** and elemental **Dungeon** boss drops that scales player damage and **Barrier**.
_Avoid_: Emblem, crest, combat relic

**Guild Rank**:
A progression tier determined by completed Guild Quests that gates **Wizards**, shop upgrades, and Guild Shop tiers.
_Avoid_: Reputation, guild level

## Skills & Parallel Stations

**Epiphany Buildup**:
A pity counter incremented by non-Research completions that raises Research Epiphany drop chances until an Epiphany drops.
_Avoid_: Bad luck protection, pity bar

**Field Research**:
A consumable document generated by non-Research completions and spent during Research to multiply Research speed.
_Avoid_: Research fuel, study boost

**Runic Cauldron**:
A parallel station that burns Runes while any Archmage **Skill** is active to grant an elemental skilling buff, amplified by its **Hearth** and **Crucible**.
_Avoid_: Furnace, burner

**Hearth**:
The fuel-burning chamber of the **Runic Cauldron** that amplifies the active Rune buff while fueled.
_Avoid_: Fuel slot

**Crucible**:
The catalyst-burning chamber of the **Runic Cauldron** that amplifies the active Rune buff while catalyzed.
_Avoid_: Catalyst slot

**Concept Upgrade**:
A permanent upgrade unlocked by Meditation **Action Level** and purchased with Transcendent Stones and Epiphany **Items**.
_Avoid_: Meditation perk, concept node

**Spirit**:
An unlockable Summoning entity whose bonus is permanently active once unlocked and scales with its level via **Anchoring**.
_Avoid_: Pet, familiar, summon

**Anchoring**:
The Summoning process that grants experience to all slotted **Spirits** simultaneously, either actively (spending Souls) or passively in the background.
_Avoid_: Spirit training

**Harmonization**:
The Sigilry mastery stat compared against scribing difficulty to determine scribing success rate and avoid backfire stun.
_Avoid_: Sigil accuracy, stability

**Sigil Passive**:
An automatic combat or skilling **Bonus Factor** granted simply by owning a Sigil **Item** in inventory.
_Avoid_: Sigil equip bonus

**Diplomacy Spillover**:
A mechanic radiating a fraction of Diplomacy experience to nearby **Locations** by hex distance.
_Avoid_: Neighbor XP

**Dual Brewing**:
An Alchemy upgrade allowing a second recipe from a different brewing category to complete passively alongside each active brew.
_Avoid_: Passive brewing, double alchemy

**Elixir**:
A per-**Skill** consumable brewed in Alchemy and consumed on each physical completion to boost experience, rate, output, or **Resource Preservation**.
_Avoid_: Skilling potion, tonic

**Bazaar**:
A parallel gold-generation station operating stalls that sell eligible **Items** at markups amplified by decaying Prestige and Auction Interest.
_Avoid_: Market, auction house, shop

**Commodity Swap**:
A Mercantile bonus proc on Funding **Actions** that awards rare cross-skill **Items** alongside Merchant Seals.
_Avoid_: Bonus loot, trade proc

**Self-Study**:
The Academy's parallel passive mode built up by active Lectures and decaying over time while training enrolled **Wizards** and Academy.
_Avoid_: Passive lectures, study momentum

## Endgame & Meta-Progression

**Era Stability**:
Cumulative levels across the four Chronomancy Eras that grant permanent **Echo** chance and **Wizard** spell cast speed.
_Avoid_: Timeline level, era points

**Warp Token**:
A Chronomancy consumable automatically spent on eligible Archmage **Actions** for bonus action speed unless suppressed by Warp Control.
_Avoid_: Speed token, time token

**Animus**:
The NG+ parallel automation engine that executes **Skill** **Actions** independently across Core sockets using calibrated Components, Skill Sets, and Core Resonance.
_Avoid_: Bot, automator, second queue

**World Engine**:
The NG+ meta-progression system governing the **Astral Web**, **Altered Worlds**, and run resets.
_Avoid_: Prestige system, ascension

**Altered World**:
An NG+ scenario that swaps **Skill Milestone** tables between paired **Skills** and amplifies specific bonus sources.
_Avoid_: Variant world, challenge run

**Astral Web**:
The four-ring hex passive skill tree in the **World Engine**, unlocked with Astral Shards earned from **Completion Log** thresholds and world clears.
_Avoid_: Prestige tree, constellation tree
