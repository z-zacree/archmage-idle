# Core Engine & Mathematical Formulas (v3.0.10, Standard Mode)

This document specifies the exact simulation loop, bonus aggregation algebra, XP/leveling math, action execution rules, PAR balance engine, and offline simulation pipeline in **Archmage Idle v3.0.10** (Standard mode; Turbo mode omitted).

---

## 1. Frame Tick Architecture & Parallel Execution

`Backbone.tick(dt)` runs every frame (unless `worldEngine.isBusy()`). In Standard mode, **Arcane Inertia is completely disabled** (`elapsedMs = 0`, `multiplier = 1`).

### Time Deltas
Given frame delta `Pn.deltaTime` and world delta `s = Pn.worldDeltaTime`:
- **Active Skill / General World**: `s`
- **Combat**: `i = s * bonuses.combatSpeedMult.value` (`bonusId 2410`)
- **Bazaar Stalls**: `r = s * bonuses.bazaarSpeedMult.value` (`bonusId 2411`)
- **Academy Build / Self-Study Cycles**: `a = s * bonuses.academySpeedMult.value` (`bonusId 2412`)

### Exact Synchronous Execution Order (15 Subsystems)
1. `skills.tick(s)` — Active Archmage standard skill action. If `skillId === RESEARCH`, consumes Field Research before advancing progress. On Alchemy success, synchronously triggers Passive Brewing (`Dual Brewing`). *(Mutually exclusive with steps 5, 6, 7.)*
2. `battle.tick(i)` — **Parallel**. Advances combat preparation (`3,000 ms` base) or fighting loop.
3. `chronomancy.tick(deltaTime, s)` — **Parallel**. Refreshes `leastStableEraMask` every `60,000 ms` of real time.
4. `sigilry.tick(s)` — **Parallel**. Counts down backfire stun (`stunRemaining -= s`); at `0`, auto-resumes `pausedActionId` if no managed action is running.
5. `scavenging.tick(s)` — Active manager-driven Scavenging.
6. `diplomacy.tick(s)` — Active manager-driven Diplomacy.
7. `appraisal.tick(s)` — Active manager-driven Appraisal Study.
8. `bazaar.tick(r, s)` — **Parallel**. Stall sale timers use `r` (`bazaarSpeedMult`); Prestige decay and Auction Interest accrual use unboosted `s`.
9. `mana.tick(s)` — **Parallel**. Regenerates Mana continuously and auto-resumes OOM-paused Attunement actions once `currentMana >= effCost`.
10. `cauldron.tick(s)` — **Parallel**. Burns runes and drains Hearth/Crucible energy whenever **any** Archmage managed skill is active (`getActiveManagedSkillId() !== null`).
11. `spirits.tick(s)` — **Parallel**. Passive Anchoring: accumulates `passiveAnchoringElapsed += s`; every `300,000 ms` (5 min) grants free Spirit XP to all slotted Spirits.
12. `academy.tick(a, s)` — **Parallel**. During active Lecture: builds Self-Study using `a`. Outside Lecture: runs passive Self-Study cycles using `a`, while decaying multiplier linearly using unboosted `s`.
13. `animus.tick(s, deltaTime)` — **Parallel** *(NG+1+ only)*. Independent skill loop on its own time-share scheduler.
14. `ads.tick()` — Wall-clock (`Date.now()`) expiration check for +50% XP ad boost (disabled on Steam / Ad Remover).
15. `flyingThings.tick(deltaTime)` — Resolves flying reward baubles online (offline resolves immediately).

Every `5,000 ms`, `Backbone` also checks 100% Completion Log and syncs achievements.

---

## 2. Bonus System & Aggregation Algebra

### Bonus Containers (`pt`) & Channels
Every stat is represented by a `pt(baseValue)` container holding two channels:
- **Multiplicative Channel (`uX`)**: product $M = \prod f.\text{value}$ (identity `1`).
- **Additive Channel (`Vse`)**: sum $S = \sum f.\text{value}$ (identity `0`). *(There is no override channel; any channel `!== "multiplicative"` goes to additive.)*

Each registered factor (`Cd`) carries:
- `identity = bonusId + ":" + sourceKey` (re-registering replaces prior factor automatically).
- `actorScope ∈ { "all", "archmage", "animus" }` (default `"all"`). A factor applies to `actor` iff `actorScope === "all" || actorScope === actor`.

### Exact Evaluation Formula
For a given `actor` (`"archmage"` or `"animus"`):
$$\text{value}(\text{actor}) = \begin{cases} S \cdot M & \text{if } \text{baseValue} = 0 \\ \text{baseValue} \cdot M \cdot (1 + S) & \text{if } \text{baseValue} \neq 0 \end{cases}$$

- **Alias Note**: `GOLD_GAIN` (`2010`) and `SALE_PRICE_BONUS` (`2050`) reference the exact same `pt(1)` instance (`bonuses.salePriceBonus`).
- **Guild Shop Channel Nuance**: Guild Shop +5% upgrades register on the `"additive"` channel of `pt(1)` bonuses, so 2 ranks sum to `+10%` (`1 + 0.05 + 0.05`) inside `(1 + S)`, then multiply with multiplicative factors $M$.

### Three Scoping Layers
1. **Global Bonuses (`BonusManager`)**: ~115 `pt` instances.
2. **Per-Skill Bonuses (`SkillRegistry`)**: Every skill has 4 dedicated `pt` containers:
   - `SKILL_BONUS_EXPERIENCE` (`2071`, base `1`)
   - `SKILL_BONUS_RATE` (`2072`, base `1`)
   - `SKILL_BONUS_OUTPUT` (`2073`, base `1`)
   - `SKILL_BONUS_PRESERVE` (`2074`, base `0`)
3. **Action-Level Projections (`Qo` / `Vi`)**: Action Level Bonuses (`actionLevelBonuses` in `definitions-3.0.10.json`) are **never** stored permanently on `BonusManager`; they are projected dynamically onto the `pt` value at evaluation time using the current action's `actionLevel`.

### Core Bonus Categories, Bases, Floors & Caps

| Stat | Global ID (Base) | Per-Skill ID (Base) | Effective Formula | Floor / Cap |
|---|---|---|---|---|
| **Action XP** | `2001` (`1`) | `2071` (`1`) | `global * skill * finishLine * earlyConcept * elixir` | No cap |
| **Action Rate** | `2060` (`1`) | `2072` (`1`) | `max(0.1, global * skill * locSynergy * elixir) * warpToken * fieldResearch` | Rate floor `0.1`; duration floor `50 ms` |
| **Output Mult** | `2012` (`1`) | `2073` (`1`) | `max(1, global * skill * specialMults * elixir)` | Floor `1` |
| **Preserve** | `2040` (`0`) | `2074` (`0`) | `clamp(global + skill + elixir, 0, min(1, 0.95 + preserveCapIncrease))` | `[0, 0.95 + bonus(2041)]`, hard cap `1.0` |
| **Echo** | `2420` (`0`) | — | `clamp(echoChance, 0, 1)` | `[0, 1]` |
| **Unlock/Shop Discounts** | `2000`, `2925`, `2051`, `2052` (`1`) | — | `max(1, floor(baseCost / discount))` *(except `SKILL_UNLOCK_COST` multiplies)* | Min cost `1` |
| **Finish Line XP** | `2919` (`1`) | — | Active iff `actionLevel > 95` (levels 96–99) | — |
| **XP Carryover** | `2940` (`0`) | — | `> 0` enables online multi-level XP carryover | Boolean flag |
| **Enemy Dmg Red.** | `2520` (`0`) | — | `[0, 0.9]` in PAR; reduces enemy basic attack damage | — |

---

## 3. XP, Action Levels, Skill Points & Skill Levels

### Action XP per Completion
1. **Standard Skills**:
   $$\text{baseXP} = \left\lfloor a_{7e} \cdot \frac{\text{actionTimeMs}}{1000} \cdot j_{Je}(\text{skillId}, \text{category}) \right\rfloor$$
   - **Failed Alchemy / Sigilry Backfire**: `0.25 × baseXP`.
   - **Passive Brewing (Dual Brewing)**: `floor(0.10 × baseXP)` on success; `floor(0.025 × baseXP)` on failure.
   - **Effective XP**:
     $$\text{effectiveXP} = \left\lfloor \text{baseXP} \cdot C_{\text{comp}} \cdot M_{\text{preservedArt}} \cdot M_{\text{elixir}} \cdot \text{Qo}(\text{globalXP}) \cdot \text{Qo}(\text{skillXP}, L) \cdot M_{\text{finishLine}}(L) \cdot M_{\text{earlyConcept}} \right\rfloor$$
     - `finishLine(L)`: `bonuses.finishLineXp` if `L > 95`, else `1`.
     - `earlyConcept` *(Meditation only)*: `1 + (earlyConceptXp - 1) * max(0, 1 - conceptPurchases / 10)`.
2. **Scavenging Location XP**: `floor(baseLocXP * (1 + 0.01 * sumAdjacentScavLevels))` × multipliers.
3. **Diplomacy Location XP**: `baseLocXP * (isDungeon ? 2 : 1)` × `(unconquered ? frontierDiplomacyXp : 1)` × multipliers.
4. **Appraisal Study XP**: `max(1, floor(C9e(itemTier, actionTier) * 0.5))` × Curio/Preservation artifact bonuses × multipliers.

### XP Required per Action Level (`1..100`)
- **Action Level Cap**: `100` (`experience` clamps to `0` at 100).
- **Base Time-To-Level Curve** (`YUe(L, actionCount)`):
  - $L = 1$: `10 s` | $L = 2$: `15 s` | $L = 3$: `30 s`
  - $L \ge 4$ ($t = L - 4$): $60 \cdot (1 + 0.02 t + 0.0009 t^2)$ seconds
  - Normalized across skill action count $N$: $\text{baseSec}(L, N) = \text{rawSec}(L) \cdot \frac{10}{\max(1, N)}$.
- **Tier Mapping (`u1`)**:
  $$\text{startTier} = s_{\text{skill}} + \frac{\text{progressionLevel} - 1}{99}(c_{\text{skill}} - s_{\text{skill}})$$
- **PAR-Scaled XP Requirement**:
  $$\text{xpReq}(L) = \left\lfloor \text{baseXP\_Req}(L, N) \cdot \text{par.parExperienceGain}\big(\text{skillId},\; \text{wv}(L, 100, \text{startTier})\big) \right\rfloor$$
  where `wv` maps cumulative base-time fraction at level $L$ across `[startTier, 100]` and `parExperienceGain = parExperienceMultiplier * parRate`. Actions with `startTier <= 15` receive an additional strictly-increasing early-game smoothing curve.

### Critical Mechanic: Online vs. Offline XP Carryover
- **Standard Online Play (without `LEVEL_XP_CARRYOVER`)**: When `experience >= experienceToNextLevel`, the engine sets **`experience = 0; actionLevel += 1`**. All excess XP beyond the threshold is **discarded**, and an action can gain at most **1 level per completion**!
- **Offline Play OR with Astral Web `Continuous Learning` (`61024`)**: Excess XP carries over across multiple level-ups in a loop (`while experience >= req && actionLevel < 100`).
- **Implication for Optimizers**: High-compression or bulk-XP farming on low-level actions loses massive XP online prior to NG+ `Continuous Learning`, whereas offline simulation preserves 100% of XP.

### Action Levels → Skill Points → Skill Levels (`1..100`)
- Every `+1` Action Level (or Location Level) on an experience-tracked action grants **`1` Skill Point** (`99` SP max per action; total `A = 99 * N` for a skill with $N$ tracked actions/locations; Summoning uses `N = 42` spirits).
- **Skill Points Required per Skill Level** (`E8e = 1.5`, `CUe = 0.5`):
  - For skill level $u = 1 \dots 98$ (level $u \to u + 1$):
    $$h(u) = 99 N \cdot \left(\frac{u}{100}\right)^{1.5}, \qquad p_u = \max\!\left(1,\; \text{round}\!\left(h(u) - \sum_{k=1}^{u-1} p_k\right)\right)$$
  - For level $99 \to 100$: $p_{99} = \max(1,\; \text{round}(0.5 \cdot N))$.
- **Derived Attunement Combat Bonus**: Every Attunement Skill Level above 1 permanently registers `+(attunementLevel - 1)` flat `ARCANE_PULSE_FLAT_DAMAGE` (`2810`).

### Skill Milestones & Action XP Spillover
- **Skill Milestones**: 10 per skill at Skill Levels `10, 20, ..., 100` (130 total). In Standard mode (`ngPlusTier = 0`), multiplicative milestones scale as `1 + 2 * (raw - 1)` and additive milestones as `2 * raw` (see [endgame-and-save-schema.md](./endgame-and-save-schema.md#3-world-engine--ng--astral-web) for NG+ scaling and Altered World swaps).
- **Action XP Spillover** (Gold Shop unlock, Guild Rank 11): For all skills except **Diplomacy** and **Summoning**, once an action hits `AL >= 100` (or `AL >= 99` with VIP+ 5), **`20%`** of its effective XP redirects non-recursively to the lowest-level unlocked action (`< 100`) in the same skill (or lowest conquered tile for Scavenging).

---

## 4. Action Execution, Compression, Echo & Preservation

### Effective Duration & 50 ms Compression
- **Minimum Action Time**: `50 ms` (`minimumActionTimeMs: 50`).
- Given effective rate $R$:
  $$\text{rawMs} = \frac{\text{actionTimeMs}}{R}$$
  - If $\text{rawMs} \ge 50$: `durationMs = floor(rawMs)`, compression $C = 1$.
  - If $\text{rawMs} < 50$: `durationMs = 50`, compression $C = \frac{50}{\text{rawMs}} > 1$.
- **Batching under Compression ($C > 1$)**:
  - Physical completions per tick: $r = \max(1, \text{pn}(C))$ where $\text{pn}(x) = \lfloor x \rfloor + (\text{rand}() < \text{frac}(x) ? 1 : 0)$ (stochastic rounding).
  - Warp Tokens consumed = $r$; Elixirs consumed = $r$; XP and outputs multiply by $C$.
  - **Online Overshoot**: `skills.tick` resets `progressMs = 0` upon completion — frame overshoot is not carried into the next online cycle.

### Resource Preservation (including Compression & Containers)
- Effective preservation chance:
  $$p = \min\!\left(\min(1,\; 0.95 + \text{preserveCapIncrease}),\; \max(0,\; \text{globalPreserve} + \text{skillPreserve} + \text{elixirPreserve})\right)$$
- **Under Compression (`l2`)**:
  $$h = l_2(p, C) = \begin{cases} p & C \le 1 \\ 1 - C(1 - p) & C > 1 \end{cases}$$
  - If $h > 0$: inputs are preserved with probability $h$ (consume 0 vs 1).
  - If $h < 0$: consumes $1 + \lfloor -h \rfloor + \text{Bernoulli}((-h) \bmod 1)$ input sets.
- **Exceptions**:
  - `IDENTIFY_ARTIFACT` and zero-cost actions cannot preserve.
  - Failed Alchemy brews cannot preserve inputs unless Astral Web `Careful Failures` (`61056`) is allocated.
  - **VIP+ 3 Container Preservation**: Vials (`370`) and Leather Bindings (`360–362`) receive `+75` percentage points (capped at `100%`) on a correlated roll with regular inputs.

### Echo Rules
- Trigger chance: `clamp(bonuses.echoChance.value, 0, 1)`. Excluded on `IDENTIFY_ARTIFACT` and **never** triggers for Animus or on failed actions.
- **Consumes** normal inputs, Mana, or Anchor Souls again (aborts silently if unaffordable); rolls Resource Preservation independently.
- **Does NOT consume** an extra Elixir or Warp Token (reuses parent Elixir).
- **Cannot chain** (`allowEcho: false`).
- **Triggers side effects**: increments Research Field Research & Epiphany buildup, AND triggers Alchemy Passive Brewing a second time!

### Storage Full Blocking
- Online, before starting/restarting an Archmage `skills` action, if `inventory.items.size >= maxSlots`, the action halts (`storageBlockedActionId` saved) until a slot frees up or an item is sold, which automatically resumes the blocked action.
- Offline play ignores full storage (`ignoreFullInventory: true`, force-adds items).

---

## 5. PAR 101-Tier Balance Engine

`ParManager` models expected player stats across tiers `0..100` (piecewise-linear interpolation). It aggregates expected bonuses from Skill Milestones, Concept Upgrades, Mercantile Tree, Aspects, Sigil Passives, Spirits, Wizards, Chronomancy Eras, and the Ad/XP ramp (`1.0 → 1.5` across tiers `25–35`).

Key game values computed dynamically from PAR:
1. **Action Unlock Gold Costs**: `progressionLevel <= 1` actions are free (`CREATE_EMBER_CODEX` hardcoded to `1,000` gold). Others evaluate at $s = 100 \cdot (\text{progLv} / 100)^{1.2}$ using PAR gold/sec × target unlock seconds × `parActionUnlockCost(s)`, then divided by `bonuses.actionUnlockCost.value`. Actions unlock strictly sequentially by `(progressionLevel, id)` per skill/peerGroup.
2. **Skill Unlock Prerequisites**: Research (`1`) starts unlocked. Prerequisite chain: `Research → Attunement → Runecrafting → Summoning → Meditation` (other 8 skills have no skill prerequisite, only Gold / Guild Rank gates in the Shop).
3. **Skill Starting & Completion Tiers**:
   - `0 → 90`: Research, Runecraft, Meditation, Summoning
   - `0 → 95`: Sigilry, Attunement | `1 → 95`: Alchemy
   - `9 → 95`: Scavenging, Appraisal, Academy
   - `18 → 95`: Chronomancy | `27 → 95`: Mercantile | `36 → 95`: Diplomacy
4. **Input & Cost Scaling**: Skill-sourced inputs scale with prior skill PAR output × `(1 + parEchoChance)`; Attunement mana costs calibrate to PAR Mana Regen & Rate at `min(tier + 5, 99)`; Epiphany Concept costs calibrate to 30 min of PAR Research; Sigilry Difficulty tracks PAR Harmonization; Souls/Encounter scale with PAR Soul Rate × target combat duration.

---

## 6. Offline Gains Simulation Pipeline

Offline periods (`>= 1,000 ms`, capped by user setting: `noLimit`, `24h` default, `1h`, or `disabled`; Time Warps bypass the cap) are **not** ticked frame-by-frame. They execute a closed-form / piecewise-analytical pipeline in this exact order:

1. **Wrappers active**: `chronomancy.leastStableEraMask` frozen; **XP Carryover forced ON**; flying baubles resolved immediately.
2. `sigilry.tick(t)` clears any active backfire stun and resumes paused Sigilry.
3. `mana.resumePausedActionOffline(t)` waits just enough time to regen Mana if an Attunement action was OOM-paused, leaving `u <= t` for active actions.
4. **Active Skill (`applyOfflineActions(u)`)**:
   - Splits `u` across up to 4 constant-rate timing regimes: `(Warp+RateElixir) → (Warp) → (RateElixir) → (Base)`.
   - Binary-searches input capacity with preservation (`getPreserveAdjustedCompletionCapacity`); caps Attunement by `floor(mana/cost) + floor(byTime * min(1, regen * actionSec / cost))`; accounts analytically for Sigilry expected stun time.
   - Deterministic successes (`floor(B * successRate)`) and deterministic Echo (`floor(successes * echoChance)`, capped by remaining inputs).
   - **Research Field Research Quirk**: `research.applyOfflineResearchProgress(e)` deducts Field Research first, then `getOfflineActionTiming` checks if remaining stock `> 0`. If Field Research completely ran out during the offline period, the entire offline Research timing falls back to unboosted `1×` speed!
5. **Combat (`applyOfflineCombat(t * combatSpeedMult)`)**: **Parallel**. Steps through consumable segments (`min(potionUses, tonicUses)`), auto-switching potions/tonics per priority when stacks empty.
6. **Bazaar (`t * bazaarSpeedMult`, `t`)**: **Parallel**. One prestige decay, auction interest accrual, then `floor((acc + e) / tickRate)` batch sales per stall.
7. **Cauldron (`t`)**: **Parallel**. Batches rune burns & Hearth/Crucible drain (up to 500k switches). Runs *after* active actions, so if active skilling ran out of inputs mid-offline, Cauldron only finishes the current rune.
8. **Academy (`t * academySpeedMult`, `t`)**: **Parallel**. Builds active lecture or integrates Self-Study with average multiplier `(startMult + endMult) / 2`.
9. **Scavenging / Diplomacy / Appraisal Study**: Piecewise Warp/Elixir timing. Scavenging & Diplomacy support deterministic offline Echo; **Appraisal Study does NOT proc Echo offline**.
10. **Spirits Passive Anchoring (`spirits.tick(t)`)**: **Parallel**. Grants `floor((elapsed + t) / 300000)` cycles.
11. **Animus (`t`)** *(NG+1+)*: **Parallel**. Distributes `t` via water-filling scheduler across enabled Core sockets.
12. **Mana (`regenerateOffline(t)`)**: Runs if neither Archmage nor Animus used Attunement.

### Summary of Online vs. Offline Differences
| Behavior | Online | Offline |
|---|---|---|
| **XP Carryover on Level-Up** | Discards excess XP (max +1 AL/drop) unless `LEVEL_XP_CARRYOVER` unlocked | **Always carries over** across multiple Action Levels |
| **Mid-Period Stat Updates** | Immediate on every level-up / milestone | Snapshotted once before applying bulk rewards |
| **Full Storage** | Halts active Archmage skill action | Ignored (force-adds items) |
| **Appraisal Study Echo** | Active | **Disabled** |
| **Least-Stable Era Mask** | Refreshes every 60 s | Frozen for entire period |
| **Field Research Depletion** | Boosts until stock hits `0`, then `1×` | If stock hits `0` during offline, entire batch runs at `1×` |
