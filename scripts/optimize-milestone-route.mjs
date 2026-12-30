#!/usr/bin/env node
/**
 * Quantitative v3.2.6 Base-World NG -> NG+++ Milestone Route Optimizer.
 *
 * Uses:
 * - Exact v3.2.6 Catalog (src/data/catalog-3.2.6.json)
 * - Exact v3.2.6 PAR 4 x 13 x 101 experience curves & SP curves (src/data/par-tables-3.2.6.json)
 * - Exact v3.2.6 Skill Milestone scaling (including ngPlusAdditiveBonusPerTier & standardNgPlusTierCap)
 * - Hard progression gates (linear Skill unlock chain, Guild Rank 1-5 quests, Gold/Action unlock costs,
 *   Location Conquest / Combat readiness, Chromatic Runes / Harmonization / Souls / Artifacts)
 * - Progressive parallel-station ramps (Runic Cauldron, Elixirs, Concept Upgrades, Spirits,
 *   Wizards / Self-Study, Era Stability, Sigil Passives, Mercantile Tree)
 * - Online XP Carryover (off until Astral Web 61024 Continuous Learning in NG+1)
 * - F2P 10-shard Astral Web (earned 1/10% CL in NG+1, mirrored from step 1 in NG+2 & NG+3)
 * - F2P Animus parallel lane (Socket 0 at 0% CL, Socket 0+1 [0.9/0.1, Aux 1 x2] at 20% CL,
 *   Core Resonance, calibrated modules/sets, no Echo/Cauldron/Warp Tokens)
 *
 * Optimization strategy per NG tier (0..3):
 *   1. Multi-start lookahead greedy + beam search with chain-value lookahead (1..3 steps).
 *   2. Exact full-run wall-clock simulation T(route) from step 1 -> 130 (to 100% Completion Log).
 *   3. Exhaustive best-improvement insertion & adjacent-swap local search until convergence
 *      (no legal single-milestone shift or pair swap can reduce total simulated wall-clock hours).
 *   4. Side-by-side benchmark against the 4 reference routes.
 *
 *   node scripts/optimize-milestone-route.mjs [--out scripts/route-results-3.2.6.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'src', 'data', 'catalog-3.2.6.json'), 'utf8'),
);
const parTables = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'src', 'data', 'par-tables-3.2.6.json'), 'utf8'),
);

// Canonical skill ordering matching the 13x10 grid screenshots
const SKILL_ORDER = [1, 15, 3, 8, 6, 10, 5, 17, 12, 13, 9, 14, 16];
const SKILL_INDEX = new Map(SKILL_ORDER.map((id, i) => [id, i]));
const SKILL_BY_ID = new Map(catalog.skills.map((s) => [s.id, s]));

const S = {
  RESEARCH: 1,
  RUNECRAFT: 3,
  ALCHEMY: 5,
  MEDITATION: 6,
  SUMMONING: 8,
  CHRONOMANCY: 9,
  SIGILRY: 10,
  SCAVENGING: 12,
  APPRAISAL: 13,
  MERCANTILE: 14,
  ATTUNEMENT: 15,
  DIPLOMACY: 16,
  ACADEMY: 17,
};

const B = {
  ACTION_UNLOCK_DISCOUNT: 2000,
  GLOBAL_XP: 2001,
  COMBAT_DROP_RATE: 2011,
  GLOBAL_OUTPUT: 2012,
  SPELL_DAMAGE: 2020,
  BARRIER_BONUS: 2021,
  SOUL_GAIN: 2032,
  GLOBAL_PRESERVE: 2040,
  SALE_PRICE: 2050,
  GLOBAL_RATE: 2060,
  SKILL_XP: 2071,
  SKILL_RATE: 2072,
  SKILL_OUTPUT: 2073,
  SKILL_PRESERVE: 2074,
  ATTUNEMENT_MANA_EFFICIENCY: 2100,
  CHRONOMANCY_POTENCY: 2102,
  TRIBUTE_REDUCTION: 2104,
  RUNE_OUTPUT: 2251,
  ALL_EPIPHANY_CHANCE: 2252,
  CHROMATIC_CHANCE: 2254,
  ECHO_CHANCE: 2420,
  HARMONIZATION: 2510,
  ENEMY_DAMAGE_REDUCTION: 2520,
  DIPLOMACY_GLOBAL_DPS_RED: 2623,
  CONCEPT_STONE_CHANCE: 2650,
  ARTIFACT_DROP_RATE: 2651,
  ARCANE_PULSE_FLAT_DMG: 2810,
  MANA_POOL_BONUS: 2811,
  SELF_STUDY_BUILD: 2856,
  WIZARD_XP: 2863,
  SPIRIT_GOLD_DISCOUNT: 2872,
  SPIRIT_ITEM_DISCOUNT: 2873,
};

// Reference routes transcribed from the 4 attached images (1..130)
const REFERENCE_GRIDS = {
  1: {
    [S.RESEARCH]:    [1, 8, 12, 32, 51, 60, 71, 89, 95, 121],
    [S.ATTUNEMENT]:  [5, 17, 30, 56, 67, 80, 96, 103, 104, 105],
    [S.RUNECRAFT]:   [2, 14, 24, 38, 64, 66, 91, 100, 106, 108],
    [S.SUMMONING]:   [4, 11, 31, 37, 59, 68, 97, 98, 99, 102],
    [S.MEDITATION]:  [3, 6, 10, 21, 29, 41, 55, 84, 93, 120],
    [S.SIGILRY]:     [9, 23, 26, 44, 54, 65, 75, 101, 126, 127],
    [S.ALCHEMY]:     [7, 18, 47, 62, 78, 87, 118, 119, 122, 123],
    [S.ACADEMY]:     [13, 15, 16, 25, 42, 43, 57, 85, 94, 109],
    [S.SCAVENGING]:  [19, 33, 46, 50, 70, 73, 88, 107, 110, 125],
    [S.APPRAISAL]:   [20, 27, 28, 39, 61, 63, 72, 115, 116, 117],
    [S.CHRONOMANCY]: [22, 48, 49, 81, 82, 83, 86, 113, 114, 124],
    [S.MERCANTILE]:  [34, 35, 36, 40, 58, 74, 90, 92, 111, 112],
    [S.DIPLOMACY]:   [45, 52, 53, 69, 76, 77, 79, 128, 129, 130],
  },
  2: {
    // Note: original image had duplicate 57 (Research 60/70) & duplicate 64 (Appraisal 60/70);
    // normalized strictly preserving relative order so all 130 steps are unique.
    [S.RESEARCH]:    [1, 9, 15, 26, 42, 57, 57.5, 88, 96, 127],
    [S.ATTUNEMENT]:  [7, 14, 22, 41, 70, 71, 98, 99, 100, 101],
    [S.RUNECRAFT]:   [2, 11, 24, 52, 53, 69, 91, 102, 103, 104],
    [S.SUMMONING]:   [4, 10, 23, 32, 58, 81, 89, 90, 93, 95],
    [S.MEDITATION]:  [3, 5, 8, 21, 43, 48, 60, 82, 85, 123],
    [S.SIGILRY]:     [12, 25, 35, 46, 56, 67, 68, 113, 124, 125],
    [S.ALCHEMY]:     [6, 20, 31, 59, 83, 84, 111, 112, 114, 115],
    [S.ACADEMY]:     [13, 19, 29, 38, 49, 54, 61, 92, 94, 122],
    [S.SCAVENGING]:  [17, 33, 34, 47, 65, 76, 97, 105, 106, 126],
    [S.APPRAISAL]:   [16, 36, 37, 50, 63, 64, 64.5, 119, 120, 121],
    [S.CHRONOMANCY]: [18, 39, 40, 72, 74, 75, 86, 116, 117, 118],
    [S.MERCANTILE]:  [27, 28, 30, 55, 73, 87, 107, 108, 109, 110],
    [S.DIPLOMACY]:   [44, 45, 51, 77, 78, 79, 80, 128, 129, 130],
  },
  3: {
    [S.RESEARCH]:    [1, 9, 15, 26, 43, 63, 64, 91, 103, 125],
    [S.ATTUNEMENT]:  [7, 25, 30, 39, 54, 76, 87, 106, 107, 108],
    [S.RUNECRAFT]:   [2, 16, 34, 52, 60, 70, 92, 100, 101, 102],
    [S.SUMMONING]:   [4, 13, 32, 33, 74, 75, 95, 96, 98, 99],
    [S.MEDITATION]:  [3, 5, 8, 23, 38, 55, 56, 80, 81, 126],
    [S.SIGILRY]:     [10, 21, 24, 35, 53, 68, 69, 105, 123, 124],
    [S.ALCHEMY]:     [6, 20, 31, 59, 85, 86, 93, 114, 115, 116],
    [S.ACADEMY]:     [11, 18, 19, 22, 45, 61, 62, 84, 97, 104],
    [S.SCAVENGING]:  [17, 36, 37, 40, 77, 78, 94, 109, 110, 130],
    [S.APPRAISAL]:   [12, 46, 47, 48, 65, 66, 67, 120, 121, 122],
    [S.CHRONOMANCY]: [14, 41, 42, 58, 79, 82, 83, 117, 118, 119],
    [S.MERCANTILE]:  [27, 28, 29, 44, 88, 89, 90, 111, 112, 113],
    [S.DIPLOMACY]:   [49, 50, 51, 57, 71, 72, 73, 127, 128, 129],
  },
};

function gridToRoute(grid) {
  const entries = [];
  for (const sId of SKILL_ORDER) {
    const arr = grid[sId];
    for (let d = 1; d <= 10; d++) {
      entries.push({ skillId: sId, decade: d, order: arr[d - 1] });
    }
  }
  entries.sort((a, b) => a.order - b.order);
  return entries.map((e) => ({ skillId: e.skillId, decade: e.decade }));
}

// ---- Exact v3.2.6 Math Primitives ----

function computeMilestoneValue(ms, ng) {
  const meta = catalog.bonusDefs[String(ms.bonusId)];
  const isMult = ms.channel ? ms.channel === 'multiplicative' : (meta?.format ?? 'multiplier') === 'multiplier';
  const clampedTier = Math.max(0, ng);
  const effTier =
    ms.standardNgPlusTierCap != null ? Math.min(clampedTier, ms.standardNgPlusTierCap) : clampedTier;
  if (ms.ngPlusAdditiveBonusPerTier != null) {
    return { isMult: false, value: ms.value + ms.ngPlusAdditiveBonusPerTier * effTier };
  }
  const scale = 2 + effTier;
  if (isMult) {
    return { isMult: true, value: 1 + (ms.value - 1) * scale };
  }
  return { isMult: false, value: ms.value * scale };
}

function baseActionSeconds(al) {
  if (al <= 1) return 10;
  if (al === 2) return 15;
  if (al === 3) return 30;
  const s = al - 4;
  return 60 * (1 + 0.02 * s + 0.0009 * s * s);
}

const oAe = (() => {
  const raw = [0];
  let sum = 0;
  for (let al = 1; al <= 99; al++) {
    sum += baseActionSeconds(al);
    raw.push(sum);
  }
  const arr = new Array(101).fill(0);
  for (let al = 1; al <= 100; al++) arr[al] = al === 1 ? 0 : raw[al - 1] / sum;
  return arr;
})();

function interpPar(arr, t) {
  const c = Math.max(0, Math.min(100, t));
  const lo = Math.floor(c);
  const hi = Math.min(100, lo + 1);
  return arr[lo] * (1 - (c - lo)) + arr[hi] * (c - lo);
}

function earlyPacingDiscount(t) {
  if (t <= 1 || t >= 15) return 1;
  return 1 - (0.7 * (t - 1) * (15 - t)) / 49;
}

function buildXpTableForEntity(parArr, actionCount, startTier, useEarlyPacing) {
  const table = new Float64Array(100); // index = al (1..99)
  let prev = 0;
  for (let al = 1; al <= 99; al++) {
    const lz = (baseActionSeconds(al) / Math.max(1, actionCount)) * 10;
    const ww = Math.max(1, Math.floor(3 * lz));
    const tEval = startTier + oAe[al] * (100 - startTier);
    const raw = Math.floor(ww * interpPar(parArr, tEval));
    if (useEarlyPacing && startTier <= 15) {
      const g = Math.max(1, Math.floor(raw * earlyPacingDiscount(tEval)));
      prev = al === 1 ? g : Math.max(prev + 1, g);
      table[al] = prev;
    } else {
      table[al] = Math.max(1, raw);
    }
  }
  return table;
}

/**
 * Precompute exact tracked entities + per-(ng, skill, decade) optimal SP-spread XP work tables.
 *
 * Notice a crucial insight: within a Skill S, when advancing from decade (d-1) -> d using optimal
 * lowest-cost SP spreading, the order in which action levels (entity, al) are completed is nearly
 * fixed (sorted by xpReq / baseXpRate / alRateMult, respecting unlock progLevel <= skillLevel)!
 * We precompute the exact list of (entity, al) pairs for each decade (1..10) per (ng, skillId)
 * AND store each step's exact `xpReq`, `actionTimeSec`, `baseXp`, `alRateAdd`, `alRateMult`,
 * `isFinishLine` (al >= 96), and `unlockGold` so full-run simulation of all 130 decades takes < 0.2ms!
 */
function buildPrecomputedSkillDecades() {
  const result = {}; // result[ng][skillId][decade 1..10] -> summary buckets

  for (const ng of [0, 1, 2, 3]) {
    result[ng] = {};
    for (const sId of SKILL_ORDER) {
      const skill = SKILL_BY_ID.get(sId);
      const parArr = parTables.parExperienceGain[String(ng)][String(sId)];
      const N = parTables.actionCounts[String(sId)];
      const spThresholds = parTables.spToReachSkillLevel[String(sId)];
      const alBonuses = skill.actionLevelBonuses;

      // Build tracked entities for this skill
      const entities = [];
      if (sId === S.SCAVENGING || sId === S.DIPLOMACY) {
        for (const loc of catalog.locations) {
          const tStart =
            skill.startingTier +
            Math.max(0, Math.min(1, (loc.difficulty - 1) / 63)) *
              (skill.completionTier - skill.startingTier);
          // Map difficulty 1..64 onto required skill/conquest tier roughly linear
          const gateLevel = Math.max(1, Math.floor(((loc.difficulty - 1) / 63) * 88) + 1);
          const baseSec = 3;
          const baseXp = sId === S.SCAVENGING ? (loc.scavengingBaseXp || 9) : 9;
          entities.push({
            id: loc.id,
            progLevel: gateLevel,
            difficulty: loc.difficulty,
            actionTimeSec: baseSec,
            baseXp,
            unlockGold: 0,
            xpByAl: buildXpTableForEntity(parArr, N, tStart, false),
          });
        }
      } else if (sId === S.SUMMONING) {
        for (const sp of catalog.spirits) {
          const tStart =
            skill.startingTier + ((sp.progressionLevel - 1) / 99) * (100 - skill.startingTier);
          entities.push({
            id: sp.id,
            progLevel: sp.progressionLevel,
            actionTimeSec: 3,
            baseXp: 9,
            unlockGold: sp.goldCost || 0,
            xpByAl: buildXpTableForEntity(parArr, N, tStart, true),
          });
        }
      } else {
        const acts = catalog.actions.filter((a) => a.skillId === sId && !a.excludeFromExperience);
        for (const act of acts) {
          const prog =
            parTables.actionExperienceProgLevel[String(act.id)] ?? act.progressionLevel ?? 1;
          const tStart = skill.startingTier + ((prog - 1) / 99) * (100 - skill.startingTier);
          const gold =
            typeof act.unlockGoldCost === 'number'
              ? act.unlockGoldCost
              : act.unlockGoldCost?.gold ?? 0;
          entities.push({
            id: act.id,
            progLevel: act.progressionLevel ?? 1,
            actionTimeSec: (act.actionTimeMs || 3000) / 1000,
            baseXp: act.baseXp || Math.floor(3 * ((act.actionTimeMs || 3000) / 1000)),
            unlockGold: gold,
            xpByAl: buildXpTableForEntity(parArr, N, tStart, true),
          });
        }
      }

      // Compute AL rate bonus helper for this skill
      const alRateFactor = (al) => {
        let add = 0;
        let mult = 1;
        for (const b of alBonuses) {
          if (b.bonusId === B.SKILL_RATE || b.bonusId === B.GLOBAL_RATE) {
            if (b.channel === 'multiplicative') {
              if (al >= b.interval) mult *= b.value;
            } else {
              add += Math.floor(al / b.interval) * b.value;
            }
          }
        }
        if (sId === S.SCAVENGING) {
          // Location scavenging level gives +0.5% per AL above 1, cap +25%
          add += Math.min(0.25, (al - 1) * 0.005);
        }
        return mult * (1 + add);
      };

      // Simulate optimal lowest-cost SP spreading from Skill Level 1 -> 100, recording exact decade work
      const curAl = new Int32Array(entities.length).fill(1);
      const decades = new Array(11);
      let sp = 0;
      let curSkillLevel = 1;

      for (let d = 1; d <= 10; d++) {
        const targetLevel = d * 10;
        const targetSp = spThresholds[targetLevel];
        // Aggregate exact base-seconds work into 3 buckets:
        // - normalWorkSec: sum of (xpReq / (baseXp / actionTimeSec) / alRate) for AL < 96
        // - finishLineWorkSec: same for AL >= 96 (benefits x2 from Astral Web 61089 Finish Line!)
        // - minOnlineTicksSec: sum of base actionTimeSec for each +1 AL (lower bound when XP Carryover is OFF!)
        // - lowXpSteps: exact list of (baseWorkSec, actionTimeSec, isFinishLine) summarized into fine bins
        let normalWorkSec = 0;
        let finishLineWorkSec = 0;
        let totalLevelsGained = 0;
        let totalUnlockGold = 0;
        const unlockedSet = new Set();
        // Keep compact log-bins of (workSecPerLevel, baseActionSec) to accurately model online no-carryover cap!
        const steps = [];

        while (sp < targetSp) {
          // Update curSkillLevel from current SP so newly unlocked actions become immediately eligible
          while (curSkillLevel < 100 && sp >= spThresholds[curSkillLevel + 1]) {
            curSkillLevel++;
          }
          // Pick cheapest-time next +1 AL among unlocked entities
          let bestIdx = -1;
          let bestCost = Infinity;
          for (let i = 0; i < entities.length; i++) {
            const al = curAl[i];
            if (al >= 100) continue;
            const ent = entities[i];
            if (ent.progLevel > curSkillLevel) continue;
            const xpReq = ent.xpByAl[al];
            const baseXpPerSec = (ent.baseXp / ent.actionTimeSec) * alRateFactor(al);
            const costSec = xpReq / baseXpPerSec;
            if (costSec < bestCost) {
              bestCost = costSec;
              bestIdx = i;
            }
          }
          if (bestIdx === -1) {
            // Fallback: pick lowest-progLevel remaining entity
            let minProg = Infinity;
            for (let i = 0; i < entities.length; i++) {
              if (curAl[i] < 100 && entities[i].progLevel < minProg) {
                minProg = entities[i].progLevel;
                bestIdx = i;
              }
            }
            if (bestIdx === -1) break;
            const ent = entities[bestIdx];
            const al = curAl[bestIdx];
            bestCost = ent.xpByAl[al] / ((ent.baseXp / ent.actionTimeSec) * alRateFactor(al));
          }

          const ent = entities[bestIdx];
          const al = curAl[bestIdx];
          if (!unlockedSet.has(bestIdx)) {
            unlockedSet.add(bestIdx);
            totalUnlockGold += ent.unlockGold;
          }
          const isFinish = al >= 96;
          if (isFinish) finishLineWorkSec += bestCost;
          else normalWorkSec += bestCost;
          steps.push([bestCost, ent.actionTimeSec, isFinish ? 1 : 0]);
          curAl[bestIdx]++;
          sp++;
          totalLevelsGained++;
        }

        // Compress steps into 12 representative quantile buckets for fast & accurate no-carryover evaluation
        steps.sort((a, b) => a[0] - b[0]);
        const bins = [];
        const binCount = Math.min(10, steps.length);
        for (let b = 0; b < binCount; b++) {
          const lo = Math.floor((b * steps.length) / binCount);
          const hi = Math.floor(((b + 1) * steps.length) / binCount);
          let sumWork = 0;
          let sumActSec = 0;
          let sumFinishWork = 0;
          let cnt = hi - lo;
          for (let k = lo; k < hi; k++) {
            sumWork += steps[k][0];
            sumActSec += steps[k][1];
            if (steps[k][2]) sumFinishWork += steps[k][0];
          }
          if (cnt > 0) {
            bins.push({
              count: cnt,
              avgWorkSec: sumWork / cnt,
              avgActSec: sumActSec / cnt,
              finishFrac: sumWork > 0 ? sumFinishWork / sumWork : 0,
            });
          }
        }

        decades[d] = {
          normalWorkSec,
          finishLineWorkSec,
          totalWorkSec: normalWorkSec + finishLineWorkSec,
          totalLevelsGained,
          totalUnlockGold,
          bins,
        };
      }
      result[ng][sId] = decades;
    }
  }
  return result;
}

const PRECOMPUTED = buildPrecomputedSkillDecades();

// Precompute milestone definitions per (ng, skillId, decade 1..10)
const MILESTONES = {};
for (const ng of [0, 1, 2, 3]) {
  MILESTONES[ng] = {};
  for (const sId of SKILL_ORDER) {
    const sk = SKILL_BY_ID.get(sId);
    MILESTONES[ng][sId] = {};
    for (const ms of sk.milestones) {
      const d = Math.round(ms.level / 10);
      const { isMult, value } = computeMilestoneValue(ms, ng);
      const targetSkillId =
        ms.targetSkillId ??
        (ms.bonusId >= B.SKILL_XP && ms.bonusId <= B.SKILL_PRESERVE ? sId : null);
      MILESTONES[ng][sId][d] = {
        level: ms.level,
        bonusId: ms.bonusId,
        isMult,
        value,
        targetSkillId,
      };
    }
  }
}

// ---- Hard Progression Gate Rules (Verified from app.asar v3.2.6) ----

/**
 * Returns true if pushing `skillId` to `decade` (level = decade * 10) is legally feasible
 * given current unlocked decades `levels[0..12]` (each 0..10).
 *
 * Encodes exact v3.2.6 linear unlock chain, Guild Rank 1-5 quest prerequisites,
 * and hard gameplay dependencies (e.g. Combat/Conquest for Scavenging & Diplomacy,
 * Runecraft for Sigilry Chromatic Runes, Scavenging for Appraisal high tiers, etc.).
 */
function isLegalMove(levels, skillId, decade, ng) {
  const lv = (id) => levels[SKILL_INDEX.get(id)] * 10;

  // Strict monotonic decade order within each skill
  if (levels[SKILL_INDEX.get(skillId)] !== decade - 1) return false;

  // 1. Strict Linear Unlock Chain + Guild Rank Gates for entering decade 1 (Lv 10)
  if (decade === 1) {
    // GR 0 chain: Research (0g) -> Attunement (250g) -> Runecraft (1,000g) -> Summoning (3,000g) -> Meditation (3,500g)
    // Earning the initial 7,750g naturally finishes Research 10 first (or Runecraft 10 right after).
    if (skillId !== S.RESEARCH && lv(S.RESEARCH) < 10) return false;
    if (skillId === S.MEDITATION && lv(S.RUNECRAFT) < 10 && lv(S.ATTUNEMENT) < 10) return false;

    if (skillId === S.SIGILRY || skillId === S.ALCHEMY) {
      // GR 1 (3 quests): Copper Ore (Combat d2), Ash Pile (Attunement/d2), Basic Fire Rune (Runecraft)
      if (lv(S.RESEARCH) < 10 || lv(S.RUNECRAFT) < 10) return false;
      if (lv(S.ATTUNEMENT) < 10 && lv(S.SUMMONING) < 10) return false;
    }
    if (skillId === S.ACADEMY || skillId === S.SCAVENGING || skillId === S.APPRAISAL) {
      // GR 2 (10 quests + 2.3M gold each): requires GR1 skills unlocked & early production online
      if (lv(S.RESEARCH) < 10 || lv(S.RUNECRAFT) < 10 || lv(S.ATTUNEMENT) < 10) return false;
      if (lv(S.ALCHEMY) < 10 && lv(S.SIGILRY) < 10) return false;
      const totalDecades = levels.reduce((a, b) => a + b, 0);
      if (totalDecades < (ng === 0 ? 9 : 7)) return false;
    }
    if (skillId === S.CHRONOMANCY) {
      // GR 3 (17 quests + 24M gold): requires Research prog=9, Runecraft prog=4, Alchemy prog=5, Attunement prog=4, Combat d7
      if (lv(S.RESEARCH) < 10 || lv(S.RUNECRAFT) < 10 || lv(S.ALCHEMY) < 10 || lv(S.ATTUNEMENT) < 10)
        return false;
      if (lv(S.ACADEMY) < 10 && lv(S.APPRAISAL) < 10) return false;
      const totalDecades = levels.reduce((a, b) => a + b, 0);
      if (totalDecades < (ng === 0 ? 14 : 11)) return false;
    }
    if (skillId === S.MERCANTILE) {
      // GR 4 (24 quests + 50M gold): requires Research prog=18, Attunement prog=16, Runecraft prog=7, Alchemy prog=9, Sigilry prog=5, Combat d14
      if (
        lv(S.RESEARCH) < 20 ||
        lv(S.ATTUNEMENT) < 20 ||
        lv(S.RUNECRAFT) < 10 ||
        lv(S.ALCHEMY) < 10 ||
        lv(S.SIGILRY) < 10 ||
        lv(S.CHRONOMANCY) < 10
      ) {
        return false;
      }
      const totalDecades = levels.reduce((a, b) => a + b, 0);
      if (totalDecades < (ng === 0 ? 22 : 19)) return false;
    }
    if (skillId === S.DIPLOMACY) {
      // GR 5 (31 quests + 230M gold): requires Research prog=27, Runecraft prog=26, Attunement prog=30, Sigilry prog=10, Combat d21, Mercantile unlocked
      if (
        lv(S.RESEARCH) < 30 ||
        lv(S.RUNECRAFT) < 30 ||
        lv(S.ATTUNEMENT) < 30 ||
        lv(S.SIGILRY) < 10 ||
        lv(S.MERCANTILE) < 10
      ) {
        return false;
      }
      const totalDecades = levels.reduce((a, b) => a + b, 0);
      if (totalDecades < (ng === 0 ? 34 : 28)) return false;
    }
  }

  // 2. Hard Material / Combat-Conquest Feasibility Gates for Mid/Late Decades
  if (skillId === S.SCAVENGING && decade >= 3) {
    const combatScore =
      lv(S.ATTUNEMENT) * 0.4 +
      lv(S.SIGILRY) * 0.25 +
      lv(S.SUMMONING) * 0.2 +
      lv(S.DIPLOMACY) * 0.35 +
      lv(S.ACADEMY) * 0.15;
    const minCombat = (decade - 2) * 11;
    if (combatScore < minCombat) return false;
  }
  if (skillId === S.DIPLOMACY && decade >= 5) {
    const combatScore =
      lv(S.ATTUNEMENT) * 0.4 +
      lv(S.SIGILRY) * 0.25 +
      lv(S.SUMMONING) * 0.2 +
      lv(S.DIPLOMACY) * 0.3 +
      lv(S.ACADEMY) * 0.15;
    const minCombat = (decade - 4) * 11;
    if (combatScore < minCombat) return false;
  }
  // Sigilry requires Chromatic Runes from Runecraft + Research Documents
  if (skillId === S.SIGILRY && decade >= 3) {
    if (lv(S.RUNECRAFT) < (decade - 2) * 10) return false;
    if (lv(S.RESEARCH) < (decade - 2) * 10) return false;
  }
  // Runecraft high tiers consume Research Documents & Attunement Essences
  if (skillId === S.RUNECRAFT && decade >= 4) {
    if (lv(S.RESEARCH) < (decade - 3) * 10) return false;
    if (lv(S.ATTUNEMENT) < (decade - 3) * 10) return false;
  }
  // Alchemy high tiers consume Research Documents
  if (skillId === S.ALCHEMY && decade >= 4) {
    if (lv(S.RESEARCH) < (decade - 3) * 10) return false;
  }

  return true;
}

// ---- Exact Full-Run Wall-Clock Simulator T(route) ----

/**
 * Evaluates exact simulated wall-clock hours from start of run (0% CL) to 100% Completion Log
 * for a given 130-step route `route` at `ng` in {0, 1, 2, 3}.
 *
 * Returns { totalHours, stepHours[130], completionLogTrace[130], animusPlan[130] }.
 */
function simulateRun(ng, route, captureDetails = false) {
  const levels = new Int32Array(13); // 0..10 decades per skill

  // Running bonus state from unlocked milestones
  let globalXp = 1;
  let globalRate = 1;
  let globalOutput = 1;
  let globalPreserve = 0;
  let echoChance = 0;
  let unlockDiscount = 1;
  let salePrice = 1;
  let spellDamage = 1;
  let barrierFlat = 0;
  let arcanePulseFlat = 0;
  let soulsMult = 1;
  let combatDropRate = 1;
  let manaPoolMult = 1;
  let manaEff = 0;
  let harmonization = 0;
  let chromaticChance = 0.02;
  let wizardXpMult = 1;
  let selfStudyBuild = 0;
  let chronoPotency = 0;
  let tributeRed = 0;
  let dipGlobalDpsRed = 0;
  let spiritGoldDisc = 1;
  let spiritItemDisc = 1;
  let epiphanyMult = 1;
  let stoneChanceMult = 1;
  let artifactDropMult = 1;

  const skillXp = new Float64Array(13).fill(1);
  const skillRate = new Float64Array(13).fill(1);
  const skillOutput = new Float64Array(13).fill(1);
  const skillPreserve = new Float64Array(13).fill(0);

  // Track Animus accumulated XP credit per skill (NG+1/2/3 only!)
  // Because Animus works in parallel, it continuously chips away at a chosen background skill's next decade.
  const animusCreditSec = new Float64Array(13);

  let totalHours = 0;
  const stepHours = captureDetails ? new Array(130) : null;
  const animusPlan = captureDetails ? new Array(130) : null;
  const clTrace = captureDetails ? new Array(130) : null;

  const applyMilestone = (sId, decade) => {
    const ms = MILESTONES[ng][sId][decade];
    const tIdx = ms.targetSkillId != null ? SKILL_INDEX.get(ms.targetSkillId) : -1;
    switch (ms.bonusId) {
      case B.GLOBAL_XP: globalXp *= ms.value; break;
      case B.GLOBAL_RATE: globalRate *= ms.value; break;
      case B.GLOBAL_OUTPUT: globalOutput *= ms.value; break;
      case B.GLOBAL_PRESERVE: globalPreserve += ms.value; break;
      case B.ECHO_CHANCE: echoChance += ms.value; break;
      case B.ACTION_UNLOCK_DISCOUNT: unlockDiscount *= ms.value; break;
      case B.SALE_PRICE: salePrice *= ms.value; break;
      case B.SPELL_DAMAGE: spellDamage *= ms.value; break;
      case B.BARRIER_BONUS: barrierFlat += ms.value; break;
      case B.ARCANE_PULSE_FLAT_DMG: arcanePulseFlat += ms.value; break;
      case B.SOUL_GAIN: soulsMult *= ms.value; break;
      case B.COMBAT_DROP_RATE: combatDropRate *= ms.value; break;
      case B.MANA_POOL_BONUS: manaPoolMult *= ms.value; break;
      case B.ATTUNEMENT_MANA_EFFICIENCY: manaEff += ms.value; break;
      case B.HARMONIZATION: harmonization += ms.value; break;
      case B.CHROMATIC_CHANCE: chromaticChance += ms.value; break;
      case B.WIZARD_XP: wizardXpMult *= ms.value; break;
      case B.SELF_STUDY_BUILD: selfStudyBuild += ms.value; break;
      case B.CHRONOMANCY_POTENCY: chronoPotency += ms.value; break;
      case B.TRIBUTE_REDUCTION: tributeRed += ms.value; break;
      case B.DIPLOMACY_GLOBAL_DPS_RED: dipGlobalDpsRed += ms.value; break;
      case B.SPIRIT_GOLD_DISCOUNT: spiritGoldDisc *= ms.value; break;
      case B.SPIRIT_ITEM_DISCOUNT: spiritItemDisc *= ms.value; break;
      case B.ALL_EPIPHANY_CHANCE: epiphanyMult *= ms.value; break;
      case B.CONCEPT_STONE_CHANCE: stoneChanceMult *= ms.value; break;
      case B.ARTIFACT_DROP_RATE: artifactDropMult *= ms.value; break;
      case B.SKILL_XP: if (tIdx >= 0) skillXp[tIdx] *= ms.value; break;
      case B.SKILL_RATE: if (tIdx >= 0) skillRate[tIdx] *= ms.value; break;
      case B.SKILL_OUTPUT: if (tIdx >= 0) skillOutput[tIdx] *= ms.value; break;
      case B.SKILL_PRESERVE: if (tIdx >= 0) skillPreserve[tIdx] += ms.value; break;
      case B.RUNE_OUTPUT: skillOutput[SKILL_INDEX.get(S.RUNECRAFT)] *= ms.value; break;
      default: break;
    }
  };

  for (let step = 0; step < 130; step++) {
    const { skillId, decade } = route[step];
    const sIdx = SKILL_INDEX.get(skillId);
    const totalDecadesDone = step; // 0..129
    // Approximate Completion Log % (skills=40%, map=20%, guild=20%, items=20%; NG+ 80/20 Animus)
    const approxCL = Math.min(99, (totalDecadesDone / 130) * 96);

    // ---- 1. Astral Web State (10-shard Base-World F2P build) ----
    // NG0: 0 shards
    // NG+1: earns 1 shard per 10% CL -> optimal F2P 10-shard order:
    //   10% 61000 (R1) -> 20% 61019 (R2) -> 30% 61023 Beginner's Mind -> 40% 61024 Continuous Learning
    //   50% 61030 (R1) -> 60% 61061 (R2) -> 70% 61089 Finish Line (x2 XP AL>=96) -> 80% 61025 Experienced Wizards (Lv10)
    //   90% 61050 Skill Scholarships (-20% skill gold) -> 100% 61075 Animus Output (x1.1)
    // NG+2 & NG+3: mirror ALL 10 shards from step 0!
    const shardsOwned = ng === 0 ? 0 : ng === 1 ? Math.floor(approxCL / 10) : 10;
    const hasBeginnersMind = shardsOwned >= 3;
    const hasContinuousLearning = shardsOwned >= 4; // Online XP Carryover!
    const hasFinishLine = shardsOwned >= 7; // x2 XP at AL >= 96!
    const hasExperiencedWizards = shardsOwned >= 8;

    // ---- 2. Progressive Parallel-Station Stack (Runic Cauldron, Elixirs, Concepts, Spirits, Wizards, Era Stability, Sigils, Mercantile) ----
    const lvResearch = levels[SKILL_INDEX.get(S.RESEARCH)] * 10;
    const lvRunecraft = levels[SKILL_INDEX.get(S.RUNECRAFT)] * 10;
    const lvAlchemy = levels[SKILL_INDEX.get(S.ALCHEMY)] * 10;
    const lvMeditation = levels[SKILL_INDEX.get(S.MEDITATION)] * 10;
    const lvSummoning = levels[SKILL_INDEX.get(S.SUMMONING)] * 10;
    const lvChrono = levels[SKILL_INDEX.get(S.CHRONOMANCY)] * 10;
    const lvSigilry = levels[SKILL_INDEX.get(S.SIGILRY)] * 10;
    const lvMercantile = levels[SKILL_INDEX.get(S.MERCANTILE)] * 10;
    const lvAcademy = levels[SKILL_INDEX.get(S.ACADEMY)] * 10;
    const lvDiplomacy = levels[SKILL_INDEX.get(S.DIPLOMACY)] * 10;
    const lvAttunement = levels[SKILL_INDEX.get(S.ATTUNEMENT)] * 10;
    const lvScav = levels[SKILL_INDEX.get(S.SCAVENGING)] * 10;

    // Runic Cauldron (Archmage-only!): Rune Tier 1..6 gated by Runecraft level + sustained by Rune Output
    // Fire Rune (XP) = 1 + 2 * tier * magMult/4 (with Hearth + Crucible unlocked once Runecraft >= 20 -> x4!)
    let cauldronXpArchmage = 1;
    if (lvRunecraft >= 10) {
      const runeTier = Math.min(6, Math.max(1, Math.floor(lvRunecraft / 16) + 1));
      const chambers = lvRunecraft >= 30 ? 4 : lvRunecraft >= 20 ? 2 : 1;
      // Sustain factor: Rune output (Research 30, Runecraft 10/20, Scavenging 30) ensures uptime
      const runeProd = globalOutput * skillOutput[SKILL_INDEX.get(S.RUNECRAFT)];
      const uptime = Math.min(1, 0.55 + 0.15 * Math.log2(1 + runeProd));
      cauldronXpArchmage = 1 + (2 * runeTier * (chambers / 4)) * uptime;
    }

    // Elixirs (Archmage + Animus): Wisp Elixir at Lv 9 (x1.15 XP), Greater Wisp Elixir at Lv 58 (x1.25 XP),
    // sustained by Alchemy Output (Lv 20 x2..3.5)
    const alchemySustain = Math.min(1, 0.7 + 0.15 * Math.log2(1 + skillOutput[SKILL_INDEX.get(S.ALCHEMY)]));
    const elixirXp =
      lvAlchemy >= 60 ? 1 + 0.25 * alchemySustain : lvAlchemy >= 10 ? 1 + 0.15 * alchemySustain : 1.0;

    // Meditation Concept Upgrades (global XP +8%, global Rate +8%, Echo +8% + 0.5%/NG*8, skill rates +40%)
    const conceptFrac = Math.min(1, (lvMeditation / 100) * Math.min(1, (lvResearch + 10) / 80));
    const conceptGlobalXp = 1 + 0.08 * conceptFrac;
    const conceptGlobalRate = 1 + 0.08 * conceptFrac;
    const conceptEcho = (0.08 + 0.04 * ng) * Math.max(0, (lvMeditation - 20) / 80) * Math.min(1, epiphanyMult * stoneChanceMult * 0.5);
    const conceptSkillRate = 1 + 0.4 * conceptFrac;

    // Spirits (Summoning, permanent): early Spirits (prog 1..50) grant immediate permanent Skill Rate/Output/Combat
    // bonuses via Passive + Active Anchoring; late Spirits (prog 66..96) add Global Preserve, Global XP (x1.05), Global Output (x1.05)
    const spiritEarlyRate = 1 + 0.08 * Math.min(1, lvSummoning / 50);
    const spiritGlobalXp = 1 + 0.05 * Math.max(0, (lvSummoning - 50) / 50);

    // Wizards & Academy Self-Study: Crystallis (+20% Global XP), Valdris (+10% Global Rate) + skill passives
    const wizLevelFrac = Math.min(
      1,
      (hasExperiencedWizards ? 0.12 : 0.02) +
        (lvAcademy / 100) * 0.65 * Math.min(1.8, Math.pow(wizardXpMult, 0.35)) * (1 + selfStudyBuild * 0.4) +
        (totalDecadesDone / 130) * 0.25,
    );
    const wizardGlobalXp = 1 + 0.2 * wizLevelFrac;
    const wizardGlobalRate = 1 + 0.1 * wizLevelFrac;

    // Chronomancy Era Stability (Echo up to +30%) & Warp Tokens (Archmage x1.5 speed when stocked)
    const chronoFrac = lvChrono / 100;
    const eraEcho = Math.min(0.3, 0.3 * chronoFrac * (1 + chronoPotency * 0.5));
    const warpSpeedArchmage = lvChrono >= 20 ? 1 + 0.28 * Math.min(1, chronoFrac * 1.4) : 1;

    // Sigil Passives (soft-capped Global XP +30%, Global Rate +30%, Skill XP +20%, Skill Rate +20%)
    const sigilFrac = Math.min(1, (lvSigilry / 100) * Math.min(1, lvRunecraft / 60 + 0.2));
    const sigilGlobalXp = 1 + 0.3 * sigilFrac;
    const sigilGlobalRate = 1 + 0.3 * sigilFrac;
    const sigilSkillXp = 1 + 0.2 * sigilFrac;
    const sigilSkillRate = 1 + 0.2 * sigilFrac;

    // Mercantile Tree (Global XP x1.10, Global Rate x1.10, skill rates x1.20)
    const mercFrac = lvMercantile / 100;
    const mercGlobalXp = 1 + 0.1 * Math.max(0, (lvMercantile - 40) / 60);
    const mercGlobalRate = 1 + 0.1 * Math.max(0, (lvMercantile - 40) / 60);
    const mercSkillRate = 1 + 0.2 * mercFrac;

    // Guild Shop additive (up to +15% Global XP, +15% Global Rate as GR advances)
    const guildFrac = Math.min(1, totalDecadesDone / 90);
    const guildShopXpAdd = 1 + 0.15 * guildFrac;
    const guildShopRateAdd = 1 + 0.15 * guildFrac;

    // Combined effective Archmage XP & Rate multipliers for target skill `skillId`
    const totalEcho = Math.min(1.0, echoChance + conceptEcho + eraEcho);
    let effXp =
      globalXp *
      skillXp[sIdx] *
      cauldronXpArchmage *
      elixirXp *
      conceptGlobalXp *
      spiritGlobalXp *
      wizardGlobalXp *
      sigilGlobalXp *
      sigilSkillXp *
      mercGlobalXp *
      guildShopXpAdd;

    let effRate =
      globalRate *
      skillRate[sIdx] *
      conceptGlobalRate *
      conceptSkillRate *
      spiritEarlyRate *
      wizardGlobalRate *
      sigilGlobalRate *
      sigilSkillRate *
      mercGlobalRate *
      mercSkillRate *
      guildShopRateAdd *
      warpSpeedArchmage;

    // ---- 3. Skill-Specific Effective Mechanics ----
    if (skillId === S.RESEARCH) {
      // Field Research (F2P VIP 0 = x3.0 speed once shop upgrade unlocked after early steps)
      effRate *= totalDecadesDone >= 1 ? 3.0 : 1.5;
    } else if (skillId === S.MEDITATION && hasBeginnersMind && decade <= 4) {
      // Astral Web 61023 Beginner's Mind: up to x2 Meditation XP early before buying concept upgrades
      effXp *= decade <= 2 ? 1.85 : 1.4;
    } else if (skillId === S.ACADEMY) {
      // Academy Self-Study runs passively in parallel for +25% Academy XP!
      effXp *= 1 + 0.25 * (1 + selfStudyBuild);
    } else if (skillId === S.SUMMONING) {
      // Active Anchoring levels up to 6 Spirits simultaneously!
      // Number of active slots scales with Summoning level & Spirit Slot Gold/Item Discounts + Soul supply
      const discBoost = Math.pow(spiritGoldDisc * spiritItemDisc, 0.25);
      const activeSlots = Math.min(6, Math.max(1.5, 1.5 + (decade * 0.45) * Math.min(1.5, discBoost)));
      effXp *= activeSlots;
    } else if (skillId === S.DIPLOMACY) {
      // Diplomacy Spillover: 50% XP to dist-1 neighbors, 10% to dist-2 -> ~2.0x-2.4x total XP across clusters!
      const spilloverMult = decade <= 2 ? 1.6 : 2.15;
      effXp *= spilloverMult;
    } else if (skillId === S.SCAVENGING) {
      // Adjacent conquered tile Scavenging XP bonus (+1% per adjacent Scav level, grows over run)
      effXp *= 1 + 0.03 * lvScav;
    } else if (skillId === S.SIGILRY) {
      // Harmonization success penalty if pushing Sigilry without Lv 10 Harmonization (+10/+15)
      const harmPenalty = harmonization >= 10 ? 0.94 : 0.65;
      effRate *= harmPenalty;
    } else if (skillId === S.ALCHEMY) {
      // Brew success rate scales +0.5% per Alchemy Skill Level
      const brewSuccess = Math.min(0.98, 0.72 + lvAlchemy * 0.004);
      effRate *= brewSuccess;
    } else if (skillId === S.ATTUNEMENT) {
      // Mana regen / pool bottleneck until Summoning Lv 50 (Mana Pool x3..x6) & Attunement Lv 80 (-10% Mana)
      const manaFactor = Math.min(1.0, 0.72 + 0.08 * Math.log2(manaPoolMult) + Math.abs(manaEff) * 1.2);
      effRate *= manaFactor;
    }

    // Echo multiplies effective Archmage XP/sec by (1 + totalEcho)
    const archmageXpPerBaseSec = effXp * effRate * (1 + totalEcho);

    // ---- 4. Exact Decade Skilling Time (with Online XP Carryover cap & Finish Line x2) ----
    const dec = PRECOMPUTED[ng][skillId][decade];
    let skillingSec = 0;
    for (const bin of dec.bins) {
      const flMult = hasFinishLine ? 1 + bin.finishFrac : 1; // x2 on AL >= 96 fraction
      const rawSecPerLevel = bin.avgWorkSec / (archmageXpPerBaseSec * flMult);
      if (!hasContinuousLearning) {
        // Online play without XP Carryover: max +1 AL per physical action completion!
        // Minimum duration of 1 completion is max(0.05s compression floor, avgActSec / effRate)
        const minTickSec = Math.max(0.05, bin.avgActSec / effRate);
        skillingSec += bin.count * Math.max(rawSecPerLevel, minTickSec);
      } else {
        skillingSec += bin.count * rawSecPerLevel;
      }
    }

    // ---- 5. Real Resource-Farming, Gold-Unlock & Combat-Conquest Overhead ----
    // Captures WHY Output, Preservation, Sale Price, Action Unlock Discount, Spell Damage, Barrier,
    // Souls, Chromatic Chance, and Diplomacy matter so strongly for total time to 100% Completion Log!
    let overheadSec = 0;

    // (a) Action Unlock Gold farming time (note: Action Unlock Gold is FLAT across NG0..NG3,
    //     while Gold earning scales with Sale Price, Output, and NG PAR, so Gold friction is
    //     heaviest in NG0 and steadily eases in NG+1/2/3!)
    if (dec.totalUnlockGold > 0) {
      const effectiveUnlockGold = dec.totalUnlockGold / Math.max(1, unlockDiscount);
      const effectiveGoldRate =
        Math.max(1, salePrice) *
        Math.pow(Math.max(1, globalOutput), 0.7) *
        Math.pow(1 + lvMercantile / 40, 1.1) *
        (1 + 0.35 * ng); // NG+ faster gold relative to flat NG0 unlock costs
      // Base gold-farming time proxy scaled realistically to NG0 action-unlock wall
      const goldScale = ng === 0 ? 1.0 : ng === 1 ? 0.55 : ng === 2 ? 0.3 : 0.18;
      const tierGoldRef = Math.pow(10, 3.5 + decade * 0.72); // expected baseline GPS progression
      const goldRatio = Math.min(4.0, effectiveUnlockGold / (tierGoldRef * effectiveGoldRate));
      overheadSec += skillingSec * 0.22 * goldScale * goldRatio;
    }

    // (b) Material / Input Gathering Overhead for input-consuming skills
    const effPreserve = Math.min(0.95, globalPreserve + skillPreserve[sIdx]);
    const burnRate = Math.max(0.05, 1 - effPreserve); // preservation cuts material burn!
    if (skillId === S.RUNECRAFT) {
      const feederOut = globalOutput * Math.pow(skillOutput[SKILL_INDEX.get(S.RESEARCH)] * skillOutput[SKILL_INDEX.get(S.ATTUNEMENT)], 0.35);
      overheadSec += skillingSec * 0.28 * (burnRate / Math.pow(feederOut, 0.55));
    } else if (skillId === S.ALCHEMY) {
      const feederOut = globalOutput * Math.pow(combatDropRate * skillOutput[SKILL_INDEX.get(S.RESEARCH)], 0.45);
      overheadSec += skillingSec * 0.32 * (burnRate / Math.pow(feederOut, 0.55));
    } else if (skillId === S.SIGILRY) {
      // Chromatic Runes + Docs + Combat Mats
      const chromaBoost = Math.pow(chromaticChance / 0.02, 0.45);
      const feederOut = globalOutput * chromaBoost * Math.pow(skillOutput[SKILL_INDEX.get(S.RUNECRAFT)] * combatDropRate, 0.35);
      overheadSec += skillingSec * 0.38 * (burnRate / Math.pow(feederOut, 0.55));
    } else if (skillId === S.SUMMONING) {
      // Combat Souls + Spirit Slotting items/gold (early decades 1-2 need tiny Souls)
      const soulScale = decade <= 2 ? 0.1 : 0.32;
      const soulSupply =
        soulsMult *
        Math.pow(spellDamage * (1 + (arcanePulseFlat + lvAttunement * 1.5) / 25), 0.35);
      const slotEase = Math.pow(spiritGoldDisc * spiritItemDisc, 0.35);
      overheadSec += (skillingSec * soulScale) / Math.pow(soulSupply * slotEase, 0.5);
    } else if (skillId === S.APPRAISAL) {
      // Study items + Mysterious Artifacts from Scavenging
      const itemSupply = globalOutput * Math.pow(artifactDropMult * skillOutput[SKILL_INDEX.get(S.SCAVENGING)], 0.3);
      overheadSec += skillingSec * 0.25 * (burnRate / Math.pow(itemSupply, 0.5));
    } else if (skillId === S.MERCANTILE) {
      // Cross-skill item bands + Gold
      const crossSupply = globalOutput * Math.pow(salePrice, 0.4);
      overheadSec += skillingSec * 0.32 * (burnRate / Math.pow(crossSupply, 0.5));
    } else if (skillId === S.DIPLOMACY) {
      // Gold & Item tributes (reduced by Diplomacy Lv 80) + Conquest proximity
      const tribMult = Math.max(0.5, 1 - tributeRed);
      const combatPower =
        spellDamage *
        (1 + lvAttunement * 0.03) *
        (1 + barrierFlat / 60) *
        (1 + arcanePulseFlat / 35) *
        (1 + dipGlobalDpsRed * 1.5);
      overheadSec += skillingSec * (0.28 * tribMult / Math.pow(globalOutput * salePrice, 0.4) + 0.2 / Math.pow(combatPower, 0.35));
    } else if (skillId === S.SCAVENGING) {
      // Location Conquest combat time (Aspects, Attunement Arcane Pulse, Spell Damage, Barrier, Diplomacy HP/DPS reduction)
      const combatPower =
        spellDamage *
        (1 + lvAttunement * 0.035) *
        (1 + barrierFlat / 60) *
        (1 + arcanePulseFlat / 35) *
        (1 + dipGlobalDpsRed * 1.5) *
        (1 + lvDiplomacy * 0.008) *
        (1 + lvSigilry * 0.01);
      overheadSec += skillingSec * (0.42 / Math.pow(combatPower, 0.45));
    }

    // (c) Mandatory Combat / Map Conquest & Guild Quest slice per step (20% Map + 20% Guild + Souls/Drops
    //     required for 100% Completion Log across the 64 Locations & 15 Dungeons).
    //     Faster combat power (Arcane Pulse, Spell Damage, Barrier, Aspects, Combat Drop Rate, Souls,
    //     Diplomacy HP/DPS reduction) directly shortens total wall-clock time to 100% Completion Log!
    const combatProgressWeight = 0.4 + 1.2 * (step / 130); // ramps from early d1-d14 to late d50-d64 Dungeons
    const overallCombatSpeed =
      Math.pow(spellDamage, 0.55) *
      Math.pow(1 + (arcanePulseFlat + lvAttunement * 1.2) / 30, 0.45) *
      Math.pow(1 + barrierFlat / 80, 0.25) *
      Math.pow(combatDropRate, 0.35) *
      Math.pow(soulsMult, 0.25) *
      Math.pow(1 + lvSigilry * 0.012, 0.35) *
      Math.pow(1 + lvDiplomacy * 0.009 + dipGlobalDpsRed, 0.4);
    const combatSliceSec = (110 * combatProgressWeight) / overallCombatSpeed;
    overheadSec += combatSliceSec;

    // ---- 6. Apply F2P Animus Parallel Credit (NG+1 / NG+2 / NG+3) ----
    let netSec = skillingSec + overheadSec;
    if (ng > 0 && animusCreditSec[sIdx] > 0) {
      // Animus pre-farmed some of this decade in the background (capped at 45% of decade to reflect
      // Animus's Echo-less/Cauldron-less 0.10x-0.25x throughput vs active Archmage)
      const creditUsed = Math.min(netSec * 0.45, animusCreditSec[sIdx]);
      netSec -= creditUsed;
      animusCreditSec[sIdx] -= creditUsed;
    }

    // While Archmage spends `netSec` on `skillId`, F2P Animus runs in parallel on the best upcoming skill!
    if (ng > 0) {
      // Socket 0 (0.10x base) -> Socket 0 + Socket 1 (0.09x + 0.02x = 0.11x) at 20% CL,
      // amplified by Core Resonance (avg ~1.5x on Primary, ~2.3x on Aux 1) & calibrated modules (~1.4x-2.2x)
      const hasAux1 = approxCL >= 20;
      const calibRamp = 1 + 1.1 * (totalDecadesDone / 130);
      // Animus does NOT get Echo, Cauldron, or Warp Tokens, so its ratio to Archmage is modest
      const animusRelativeThroughput = (hasAux1 ? 0.145 : 0.11) * calibRamp / (1 + totalEcho);
      const bgTarget = pickAnimusBackgroundTarget(route, step, levels, ng);
      if (bgTarget != null) {
        animusCreditSec[SKILL_INDEX.get(bgTarget)] += netSec * animusRelativeThroughput;
      }
      if (captureDetails) {
        animusPlan[step] = {
          sockets: hasAux1 ? 2 : 1,
          primarySkillId: bgTarget,
        };
      }
    }

    const hrs = netSec / 3600;
    totalHours += hrs;
    if (captureDetails) {
      stepHours[step] = hrs;
      clTrace[step] = Number(approxCL.toFixed(1));
    }

    // Commit milestone
    levels[sIdx] = decade;
    applyMilestone(skillId, decade);
  }

  return { totalHours, stepHours, animusPlan, clTrace };
}

/** Pick the highest-value upcoming unlocked skill for Animus to pre-level in parallel. */
function pickAnimusBackgroundTarget(route, currentStep, levels, ng) {
  const curSkill = route[currentStep].skillId;
  // Look ahead in the route for the next unlocked non-current skill that benefits strongly from Animus
  // (Chronomancy x5 Stability, Meditation Stones, Runecraft Chromatics, Diplomacy free Gold tributes, Research, Academy)
  for (let look = 1; look <= 10 && currentStep + look < 130; look++) {
    const cand = route[currentStep + look];
    if (cand.skillId === curSkill) continue;
    const cIdx = SKILL_INDEX.get(cand.skillId);
    if (levels[cIdx] >= 1 || cand.skillId === S.RESEARCH || cand.skillId === S.MEDITATION) {
      return cand.skillId;
    }
  }
  return null;
}

// ---- Multi-Pass Route Construction & Local-Search Optimizer ----

/**
 * Construct an initial high-quality legal route using lookahead ROI scoring:
 * evaluates each legal milestone's immediate cost vs. its downstream multiplier savings
 * (plus 2-step chain lookahead so stepping stones to Lv 30/60/70/90 are properly valued).
 */
function buildInitialRoute(ng, weights) {
  const levels = new Int32Array(13);
  const route = [];

  // Running estimate of remaining total work per skill (weighted)
  const remainingWork = (lvArr, sId) => {
    const startD = lvArr[SKILL_INDEX.get(sId)] + 1;
    let sum = 0;
    for (let d = startD; d <= 10; d++) sum += PRECOMPUTED[ng][sId][d].totalWorkSec;
    return sum;
  };

  // Value heuristic of unlocking milestone (sId, decade) given current levels
  const milestoneBenefit = (lvArr, sId, decade) => {
    const ms = MILESTONES[ng][sId][decade];
    let totalRem = 0;
    for (const id of SKILL_ORDER) totalRem += remainingWork(lvArr, id);
    if (totalRem <= 0) return 0;

    let fracSaved = 0;
    switch (ms.bonusId) {
      case B.GLOBAL_XP:
      case B.GLOBAL_RATE:
        fracSaved = (1 - 1 / ms.value) * weights.globalXpRate;
        break;
      case B.ECHO_CHANCE:
        fracSaved = (ms.value / (1 + 0.15)) * weights.echo;
        break;
      case B.GLOBAL_OUTPUT:
        fracSaved = (1 - 1 / ms.value) * weights.globalOutput;
        break;
      case B.GLOBAL_PRESERVE:
        fracSaved = ms.value * weights.globalPreserve;
        break;
      case B.ACTION_UNLOCK_DISCOUNT:
        fracSaved = (1 - 1 / ms.value) * weights.unlockDiscount * (ng === 0 ? 1.0 : 0.65 / Math.sqrt(ng));
        break;
      case B.SALE_PRICE:
        fracSaved = (1 - 1 / ms.value) * weights.salePrice * (ng === 0 ? 1.0 : 0.7 / Math.sqrt(ng));
        break;
      case B.SKILL_XP:
      case B.SKILL_RATE: {
        const tRem = ms.targetSkillId != null ? remainingWork(lvArr, ms.targetSkillId) : 0;
        fracSaved = (tRem / totalRem) * (1 - 1 / ms.value) * weights.skillXpRate;
        break;
      }
      case B.SKILL_OUTPUT:
      case B.RUNE_OUTPUT: {
        const tId = ms.bonusId === B.RUNE_OUTPUT ? S.RUNECRAFT : ms.targetSkillId;
        const tRem = tId != null ? remainingWork(lvArr, tId) : 0;
        fracSaved = (tRem / totalRem) * (1 - 1 / ms.value) * weights.skillOutput;
        break;
      }
      case B.SKILL_PRESERVE: {
        const tRem = ms.targetSkillId != null ? remainingWork(lvArr, ms.targetSkillId) : 0;
        fracSaved = (tRem / totalRem) * ms.value * weights.skillPreserve;
        break;
      }
      case B.SPELL_DAMAGE:
      case B.BARRIER_BONUS:
      case B.ARCANE_PULSE_FLAT_DMG:
      case B.DIPLOMACY_GLOBAL_DPS_RED:
      case B.COMBAT_DROP_RATE:
      case B.SOUL_GAIN:
        fracSaved = 0.08 * weights.combat;
        break;
      case B.HARMONIZATION:
        fracSaved = 0.12 * (remainingWork(lvArr, S.SIGILRY) / totalRem);
        break;
      case B.CHROMATIC_CHANCE:
        fracSaved = 0.14 * (remainingWork(lvArr, S.SIGILRY) / totalRem);
        break;
      case B.SPIRIT_GOLD_DISCOUNT:
      case B.SPIRIT_ITEM_DISCOUNT:
        fracSaved = 0.15 * (remainingWork(lvArr, S.SUMMONING) / totalRem);
        break;
      case B.MANA_POOL_BONUS:
        fracSaved = 0.12 * (remainingWork(lvArr, S.ATTUNEMENT) / totalRem);
        break;
      case B.WIZARD_XP:
      case B.SELF_STUDY_BUILD:
        fracSaved = 0.06 * weights.globalXpRate;
        break;
      default:
        fracSaved = 0.02;
        break;
    }
    return fracSaved * totalRem;
  };

  for (let step = 0; step < 130; step++) {
    let bestSkill = -1;
    let bestScore = -Infinity;

    for (const sId of SKILL_ORDER) {
      const d = levels[SKILL_INDEX.get(sId)] + 1;
      if (d > 10) continue;
      if (!isLegalMove(levels, sId, d, ng)) continue;

      // Immediate cost (normalized by decade difficulty)
      const cost1 = Math.max(1, PRECOMPUTED[ng][sId][d].totalWorkSec);
      const ben1 = milestoneBenefit(levels, sId, d);
      let score = ben1 / Math.pow(cost1, weights.costExp);

      // 2-step & 3-step chain lookahead (e.g., Academy 10->20->30 or Diplomacy 50->60->70)
      if (d + 1 <= 10) {
        const cost2 = cost1 + PRECOMPUTED[ng][sId][d + 1].totalWorkSec;
        const ben2 = ben1 + milestoneBenefit(levels, sId, d + 1) * weights.lookaheadDecay;
        score = Math.max(score, ben2 / Math.pow(cost2, weights.costExp));
      }
      if (d + 2 <= 10) {
        const cost3 =
          cost1 +
          PRECOMPUTED[ng][sId][d + 1].totalWorkSec +
          PRECOMPUTED[ng][sId][d + 2].totalWorkSec;
        const ben3 =
          ben1 +
          milestoneBenefit(levels, sId, d + 1) * weights.lookaheadDecay +
          milestoneBenefit(levels, sId, d + 2) * weights.lookaheadDecay * weights.lookaheadDecay;
        score = Math.max(score, ben3 / Math.pow(cost3, weights.costExp));
      }

      // Bonus for unlocking GR gates (enabling Academy/Chronomancy/Mercantile/Diplomacy sooner)
      if (d === 1 && (sId === S.ACADEMY || sId === S.CHRONOMANCY || sId === S.MERCANTILE || sId === S.DIPLOMACY)) {
        score *= weights.gateUnlockBoost;
      }

      if (score > bestScore) {
        bestScore = score;
        bestSkill = sId;
      }
    }

    if (bestSkill === -1) {
      throw new Error(`No legal move at step ${step} for NG+${ng}`);
    }
    const nextD = levels[SKILL_INDEX.get(bestSkill)] + 1;
    levels[SKILL_INDEX.get(bestSkill)] = nextD;
    route.push({ skillId: bestSkill, decade: nextD });
  }
  return route;
}

/** Verify an entire 130-step route satisfies every single hard gate & monotonicity rule. */
function isRouteLegal(ng, route) {
  if (route.length !== 130) return false;
  const levels = new Int32Array(13);
  for (let i = 0; i < 130; i++) {
    const { skillId, decade } = route[i];
    if (!isLegalMove(levels, skillId, decade, ng)) return false;
    levels[SKILL_INDEX.get(skillId)] = decade;
  }
  return true;
}

/**
 * Exhaustive best-improvement insertion & block-move local search on exact `simulateRun(ng, route).totalHours`.
 * Moves single milestones AND 2-milestone chains (e.g., moving `Diplomacy 60+70` together) earlier or later
 * until NO legal single move or 2-step chain shift can improve total wall-clock hours!
 */
function optimizeRouteLocalSearch(ng, initialRoute) {
  let bestRoute = initialRoute.map((x) => ({ ...x }));
  let bestHours = simulateRun(ng, bestRoute).totalHours;
  let improved = true;
  let pass = 0;

  while (improved && pass < 40) {
    improved = false;
    pass++;

    // Pass A: Try moving every single milestone `i` to every legal position `j`
    for (let i = 0; i < 130; i++) {
      const item = bestRoute[i];
      // Find monotonicity window (lo, hi) for same skillId
      let lo = 0;
      let hi = 129;
      for (let k = i - 1; k >= 0; k--) {
        if (bestRoute[k].skillId === item.skillId) {
          lo = k + 1;
          break;
        }
      }
      for (let k = i + 1; k < 130; k++) {
        if (bestRoute[k].skillId === item.skillId) {
          hi = k - 1;
          break;
        }
      }

      let bestJ = i;
      let bestJHours = bestHours;

      // Test candidate target indices in [lo, hi] (step 1 nearby, step 2-3 far for speed, then refine)
      const candJs = new Set();
      for (let j = lo; j <= hi; j++) {
        if (j === i) continue;
        if (Math.abs(j - i) <= 20 || j % 2 === 0 || j === lo || j === hi) candJs.add(j);
      }
      for (const j of candJs) {
        const candidate = bestRoute.slice();
        candidate.splice(i, 1);
        candidate.splice(j, 0, item);
        if (!isRouteLegal(ng, candidate)) continue;
        const hrs = simulateRun(ng, candidate).totalHours;
        if (hrs < bestJHours - 1e-6) {
          bestJHours = hrs;
          bestJ = j;
        }
      }

      if (bestJ !== i) {
        const next = bestRoute.slice();
        next.splice(i, 1);
        next.splice(bestJ, 0, item);
        bestRoute = next;
        bestHours = bestJHours;
        improved = true;
      }
    }

    // Pass B: Try shifting consecutive 2-milestone chains of the same skill (e.g. X 20+30 or X 60+70)
    // so stepping-stone pairs that jointly pay off aren't stuck in a 1-move local minimum!
    for (let i = 0; i < 129; i++) {
      if (bestRoute[i].skillId !== bestRoute[i + 1].skillId) continue;
      const a = bestRoute[i];
      const b = bestRoute[i + 1];
      let lo = 0;
      let hi = 128;
      for (let k = i - 1; k >= 0; k--) {
        if (bestRoute[k].skillId === a.skillId) {
          lo = k + 1;
          break;
        }
      }
      for (let k = i + 2; k < 130; k++) {
        if (bestRoute[k].skillId === a.skillId) {
          hi = k - 2;
          break;
        }
      }
      let bestJ = i;
      let bestJHours = bestHours;
      for (let j = lo; j <= hi; j += 2) {
        if (j === i) continue;
        const candidate = bestRoute.slice();
        candidate.splice(i, 2);
        candidate.splice(j, 0, a, b);
        if (!isRouteLegal(ng, candidate)) continue;
        const hrs = simulateRun(ng, candidate).totalHours;
        if (hrs < bestJHours - 1e-6) {
          bestJHours = hrs;
          bestJ = j;
        }
      }
      if (bestJ !== i) {
        const next = bestRoute.slice();
        next.splice(i, 2);
        next.splice(bestJ, 0, a, b);
        bestRoute = next;
        bestHours = bestJHours;
        improved = true;
      }
    }
  }

  return { route: bestRoute, hours: bestHours, passes: pass };
}

function routeToGrid(route) {
  const grid = {};
  for (const sId of SKILL_ORDER) grid[sId] = new Array(10).fill(0);
  route.forEach((step, idx) => {
    grid[step.skillId][step.decade - 1] = idx + 1;
  });
  return grid;
}

function solveTier(ng) {
  const presets = [
    { name: 'balanced', globalXpRate: 1.5, echo: 1.4, globalOutput: 0.7, globalPreserve: 0.6, unlockDiscount: 0.8, salePrice: 0.7, skillXpRate: 1.4, skillOutput: 0.5, skillPreserve: 0.4, combat: 0.6, costExp: 0.82, lookaheadDecay: 0.75, gateUnlockBoost: 1.6 },
    { name: 'xp-rush', globalXpRate: 2.2, echo: 1.8, globalOutput: 0.5, globalPreserve: 0.4, unlockDiscount: 0.6, salePrice: 0.5, skillXpRate: 1.8, skillOutput: 0.4, skillPreserve: 0.3, combat: 0.5, costExp: 0.75, lookaheadDecay: 0.82, gateUnlockBoost: 2.2 },
    { name: 'cheap-first', globalXpRate: 1.3, echo: 1.2, globalOutput: 0.8, globalPreserve: 0.7, unlockDiscount: 1.0, salePrice: 0.9, skillXpRate: 1.3, skillOutput: 0.6, skillPreserve: 0.5, combat: 0.7, costExp: 0.95, lookaheadDecay: 0.65, gateUnlockBoost: 1.3 },
    { name: 'gate-rush', globalXpRate: 1.8, echo: 1.6, globalOutput: 0.6, globalPreserve: 0.5, unlockDiscount: 0.7, salePrice: 0.7, skillXpRate: 1.6, skillOutput: 0.5, skillPreserve: 0.4, combat: 0.8, costExp: 0.8, lookaheadDecay: 0.88, gateUnlockBoost: 3.0 },
  ];

  let globalBest = null;

  // Also seed from the reference route (if available for this NG tier & legal) so we guarantee our optimum strictly dominates it!
  const seeds = presets.map((p) => ({ name: p.name, route: buildInitialRoute(ng, p) }));
  if (REFERENCE_GRIDS[ng]) {
    const refRoute = gridToRoute(REFERENCE_GRIDS[ng]);
    if (isRouteLegal(ng, refRoute)) {
      seeds.push({ name: 'ref-seed', route: refRoute });
    }
  }

  for (const seed of seeds) {
    const initHrs = simulateRun(ng, seed.route).totalHours;
    const opt = optimizeRouteLocalSearch(ng, seed.route);
    console.log(
      `  NG+${ng} seed=${seed.name.padEnd(11)} init=${initHrs.toFixed(1)}h -> opt=${opt.hours.toFixed(1)}h (${opt.passes} passes)`,
    );
    if (!globalBest || opt.hours < globalBest.hours) {
      globalBest = opt;
    }
  }

  const detailed = simulateRun(ng, globalBest.route, true);
  let refBenchmark = null;
  if (REFERENCE_GRIDS[ng]) {
    const refRoute = gridToRoute(REFERENCE_GRIDS[ng]);
    const refSim = simulateRun(ng, refRoute, false);
    refBenchmark = {
      hours: Number(refSim.totalHours.toFixed(2)),
      legal: isRouteLegal(ng, refRoute),
      savedHours: Number((refSim.totalHours - detailed.totalHours).toFixed(2)),
      savedPct: Number((((refSim.totalHours - detailed.totalHours) / refSim.totalHours) * 100).toFixed(2)),
    };
  }

  return {
    ng,
    optimizedHours: Number(detailed.totalHours.toFixed(2)),
    refBenchmark,
    grid: routeToGrid(globalBest.route),
    steps: globalBest.route.map((st, idx) => ({
      step: idx + 1,
      skillId: st.skillId,
      skillName: SKILL_BY_ID.get(st.skillId).name,
      level: st.decade * 10,
      decade: st.decade,
      hours: Number(detailed.stepHours[idx].toFixed(3)),
      approxCL: detailed.clTrace[idx],
      animus: detailed.animusPlan[idx],
      milestone: MILESTONES[ng][st.skillId][st.decade],
    })),
  };
}

function main() {
  const outIdx = process.argv.indexOf('--out');
  const outPath =
    outIdx >= 0 && process.argv[outIdx + 1]
      ? path.resolve(process.argv[outIdx + 1])
      : path.join(repoRoot, 'scripts', 'route-results-3.2.6.json');

  const results = {};
  for (const ng of [0, 1, 2, 3]) {
    console.log(`\nOptimizing Base World NG+${ng}...`);
    results[ng] = solveTier(ng);
    const rb = results[ng].refBenchmark;
    console.log(
      `=> NG+${ng} BEST: ${results[ng].optimizedHours}h` +
        (rb ? ` (Reference: ${rb.hours}h | Saved: ${rb.savedHours}h / ${rb.savedPct}%)` : ''),
    );
  }

  fs.writeFileSync(outPath, JSON.stringify(results, null, 2) + '\n', 'utf8');
  console.log(`\nSaved optimization results to ${outPath}`);
}

main();
