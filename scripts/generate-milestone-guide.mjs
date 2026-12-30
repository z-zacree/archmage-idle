#!/usr/bin/env node
/**
 * Generates docs/guides/optimal-milestone-route.md from scripts/route-results-3.2.6.json
 * and src/data/catalog-3.2.6.json with 100% verified v3.2.6 milestone values, 13x10 grids,
 * phased 1->130 annotated tables, F2P 10-shard Astral Web order, and reference comparisons.
 *
 *   node scripts/generate-milestone-guide.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'src', 'data', 'catalog-3.2.6.json'), 'utf8'),
);
const results = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'scripts', 'route-results-3.2.6.json'), 'utf8'),
);

const SKILL_ORDER = [1, 15, 3, 8, 6, 10, 5, 17, 12, 13, 9, 14, 16];
const SKILL_BY_ID = new Map(catalog.skills.map((s) => [s.id, s]));
const SHORT_NAME = {
  1: 'Res', 15: 'Att', 3: 'Run', 8: 'Sum', 6: 'Med', 10: 'Sig', 5: 'Alc',
  17: 'Aca', 12: 'Scv', 13: 'App', 9: 'Chr', 14: 'Mrc', 16: 'Dip',
};

const TIER_META = [
  { ng: 0, title: 'New Game (NG)', multLabel: '×1.0 milestone baseline (scale = 2)', shards: '0 shards (Base NG)' },
  { ng: 1, title: 'New Game+ (NG+)', multLabel: '×1.5 milestone delta (scale = 3)', shards: '0 → 10 shards earned (1 per 10% CL)' },
  { ng: 2, title: 'New Game++ (NG++)', multLabel: '×2.0 milestone delta (scale = 4)', shards: '10 shards mirrored from Base NG+1 at step 1' },
  { ng: 3, title: 'New Game+++ (NG+++)', multLabel: '×2.5 milestone delta (scale = 5)', shards: '10 shards mirrored from Base NG+1 at step 1' },
];

const REFERENCE_GRIDS = {
  1: {
    1: [1, 8, 12, 32, 51, 60, 71, 89, 95, 121],
    15: [5, 17, 30, 56, 67, 80, 96, 103, 104, 105],
    3: [2, 14, 24, 38, 64, 66, 91, 100, 106, 108],
    8: [4, 11, 31, 37, 59, 68, 97, 98, 99, 102],
    6: [3, 6, 10, 21, 29, 41, 55, 84, 93, 120],
    10: [9, 23, 26, 44, 54, 65, 75, 101, 126, 127],
    5: [7, 18, 47, 62, 78, 87, 118, 119, 122, 123],
    17: [13, 15, 16, 25, 42, 43, 57, 85, 94, 109],
    12: [19, 33, 46, 50, 70, 73, 88, 107, 110, 125],
    13: [20, 27, 28, 39, 61, 63, 72, 115, 116, 117],
    9: [22, 48, 49, 81, 82, 83, 86, 113, 114, 124],
    14: [34, 35, 36, 40, 58, 74, 90, 92, 111, 112],
    16: [45, 52, 53, 69, 76, 77, 79, 128, 129, 130],
  },
  2: {
    1: [1, 9, 15, 26, 42, 57, 57, 88, 96, 127],
    15: [7, 14, 22, 41, 70, 71, 98, 99, 100, 101],
    3: [2, 11, 24, 52, 53, 69, 91, 102, 103, 104],
    8: [4, 10, 23, 32, 58, 81, 89, 90, 93, 95],
    6: [3, 5, 8, 21, 43, 48, 60, 82, 85, 123],
    10: [12, 25, 35, 46, 56, 67, 68, 113, 124, 125],
    5: [6, 20, 31, 59, 83, 84, 111, 112, 114, 115],
    17: [13, 19, 29, 38, 49, 54, 61, 92, 94, 122],
    12: [17, 33, 34, 47, 65, 76, 97, 105, 106, 126],
    13: [16, 36, 37, 50, 63, 64, 64, 119, 120, 121],
    9: [18, 39, 40, 72, 74, 75, 86, 116, 117, 118],
    14: [27, 28, 30, 55, 73, 87, 107, 108, 109, 110],
    16: [44, 45, 51, 77, 78, 79, 80, 128, 129, 130],
  },
  3: {
    1: [1, 9, 15, 26, 43, 63, 64, 91, 103, 125],
    15: [7, 25, 30, 39, 54, 76, 87, 106, 107, 108],
    3: [2, 16, 34, 52, 60, 70, 92, 100, 101, 102],
    8: [4, 13, 32, 33, 74, 75, 95, 96, 98, 99],
    6: [3, 5, 8, 23, 38, 55, 56, 80, 81, 126],
    10: [10, 21, 24, 35, 53, 68, 69, 105, 123, 124],
    5: [6, 20, 31, 59, 85, 86, 93, 114, 115, 116],
    17: [11, 18, 19, 22, 45, 61, 62, 84, 97, 104],
    12: [17, 36, 37, 40, 77, 78, 94, 109, 110, 130],
    13: [12, 46, 47, 48, 65, 66, 67, 120, 121, 122],
    9: [14, 41, 42, 58, 79, 82, 83, 117, 118, 119],
    14: [27, 28, 29, 44, 88, 89, 90, 111, 112, 113],
    16: [49, 50, 51, 57, 71, 72, 73, 127, 128, 129],
  },
};

function fmtVal(ms) {
  const def = catalog.bonusDefs[String(ms.bonusId)];
  const fmt = def?.format ?? (ms.isMult ? 'multiplier' : 'flat');
  if (ms.isMult || fmt === 'multiplier') {
    return `×${Number(ms.value.toFixed(3))}`;
  }
  if (fmt === 'percent') {
    const pct = Number((ms.value * 100).toFixed(2));
    return `${pct >= 0 ? '+' : ''}${pct}%`;
  }
  const v = Number(ms.value.toFixed(2));
  return `${v >= 0 ? '+' : ''}${v}`;
}

function describeMilestone(ms) {
  const v = fmtVal(ms);
  const tName = ms.targetSkillId ? SKILL_BY_ID.get(ms.targetSkillId)?.name : null;
  switch (ms.bonusId) {
    case 2000: return `Global: Action Unlock Discount ${v}`;
    case 2001: return `**Global: XP ${v}**`;
    case 2011: return `Global: Combat Drop Rate ${v}`;
    case 2012: return `Global: Output ${v}`;
    case 2020: return `Global: Spell Damage ${v}`;
    case 2021: return `Global: Barrier ${v}`;
    case 2032: return `Global: Souls per Battle ${v}`;
    case 2040: return `Global: Resource Preservation ${v}`;
    case 2050: return `Global: Sale Price ${v}`;
    case 2060: return `**Global: Action Rate ${v}**`;
    case 2071: return `**${tName}: XP ${v}**`;
    case 2072: return `${tName}: Action Rate ${v}`;
    case 2073: return `${tName}: Output ${v}`;
    case 2074: return `${tName}: Resource Preservation ${v}`;
    case 2100: return `Attunement: Mana Cost ${v} (flat across NG)`;
    case 2102: return `Chronomancy: Potency ${v}`;
    case 2104: return `Diplomacy: Tribute Cost Reduction ${v}`;
    case 2251: return `Runecraft: Elemental Rune Output ${v}`;
    case 2252: return `Research: Epiphany/Insight Chance ${v}`;
    case 2254: return `Runecraft: Chromatic Rune Chance ${v}`;
    case 2420: return `**Global: Echo Chance ${v}**`;
    case 2510: return `Sigilry: Harmonization ${v}${ms.value === 15 ? ' (NG+1 cap)' : ''}`;
    case 2623: return `Diplomacy: Enemy DPS Reduction ${v}`;
    case 2650: return `Meditation: Transcendent Stone Chance ${v}`;
    case 2651: return `Scavenging: Mysterious Artifact Drop ${v}`;
    case 2810: return `Combat: Arcane Pulse Flat Damage ${v}`;
    case 2811: return `Attunement: Mana Pool ${v}`;
    case 2856: return `Academy: Self-Study Build Rate ${v}`;
    case 2863: return `Academy: Wizard XP Gain ${v}`;
    case 2872: return `Summoning: Spirit Slot Gold Discount ${v}`;
    case 2873: return `Summoning: Spirit Slot Item Discount ${v}`;
    default: {
      const def = catalog.bonusDefs[String(ms.bonusId)];
      return `${def?.name ?? `Bonus ${ms.bonusId}`} ${v}`;
    }
  }
}

function getGateAndNote(st, ng) {
  const { skillId, level, milestone: ms } = st;
  const notes = [];

  // Hard Unlock Gates at Level 10
  if (level === 10) {
    if (skillId === 1) notes.push('Starter Skill (Free); enables Field Research shop & GR0 chain');
    else if (skillId === 15) notes.push('GR 0 unlock (250g); scales Arcane Pulse & feeds Essences');
    else if (skillId === 3) notes.push('GR 0 unlock (1k g); activates **Runic Cauldron**');
    else if (skillId === 8) notes.push('GR 0 unlock (3k g); starts 6-Spirit **Anchoring** & early passives');
    else if (skillId === 6) notes.push('GR 0 unlock (3.5k g); biggest early Global XP spike');
    else if (skillId === 10) notes.push('**GR 1** (3 quests, 4k g); kills Sigilry backfire stun');
    else if (skillId === 5) notes.push('**GR 1** (10k g); unlocks **Wisp Elixir** (Lv 9, ×1.15 XP)');
    else if (skillId === 17) notes.push('**GR 2** (10 quests, 2.3M g); cheapest Skill (2.8B unlock gold) + **Self-Study**');
    else if (skillId === 12) notes.push('**GR 2** (2.3M g); requires conquered Locations');
    else if (skillId === 13) notes.push('**GR 2** (2.3M g); fast AL rate (+2%/AL) item sink');
    else if (skillId === 9) notes.push('**GR 3** (17 quests, 24M g); unlocks **Era Stability** & **Warp Tokens**');
    else if (skillId === 14) notes.push('**GR 4** (24 quests, 50M g); unlocks 32-node Mercantile Tree & Bazaar');
    else if (skillId === 16) notes.push('**GR 5** (31 quests, 230M g); unlocks global Enemy HP reduction & Spillover');
  }

  // Key mechanical / cross-skill highlights
  if (skillId === 3 && level === 20) notes.push('Sustains **Runic Cauldron** Hearth+Crucible (×3→×13 XP)');
  if (skillId === 3 && level === 30) notes.push('Feeds Sigilry crafting output');
  if (skillId === 3 && level === 50) notes.push('Boosts Chromatic Runes for Sigilry');
  if (skillId === 3 && level === 100) notes.push('Lowest total XP Skill (102.5M NG0); priority Lv 100 Global XP');
  if (skillId === 1 && level === 30) notes.push('Doubles Runecraft output for Cauldron & Tomes');
  if (skillId === 1 && level === 60) notes.push('Universal Archmage XP + Output multiplier via **Echo**');
  if (skillId === 1 && level === 90) notes.push('Prereq multiplier right before Attunement 80→100 sprint');
  if (skillId === 6 && level === 30) notes.push('Feeds Research Documents for all crafting skills');
  if (skillId === 6 && level === 60) notes.push('Prereq before Academy mid-game push');
  if (skillId === 6 && level === 70) notes.push('Cheap zero-input Global Rate multiplier (`N=8`)');
  if (skillId === 17 && level === 30) notes.push('Prereq multiplier before Alchemy 20→70');
  if (skillId === 17 && level === 60) notes.push('Prereq multiplier before Sigilry 50→100');
  if (skillId === 17 && level === 70) notes.push('Fastest Lv 70 Global XP (113.8M NG0 XP + Self-Study)');
  if (skillId === 13 && level === 30) notes.push('Prereq multiplier before Meditation 40→70');
  if (skillId === 13 && level === 60) notes.push('Prereq multiplier before Attunement 40→100');
  if (skillId === 9 && level === 30) notes.push('Prereq multiplier before Research 40→70');
  if (skillId === 9 && level === 50) notes.push('Stacks **Echo** with Research 60 + Era Stability');
  if (skillId === 9 && level === 90) notes.push('Prereq multiplier before Appraisal 80→100');
  if (skillId === 14 && level === 30) notes.push('Prereq multiplier before Summoning 30→100');
  if (skillId === 14 && level === 100) notes.push('First Lv 100 Global XP (boosted by Alchemy 60 + Scavenging 90)');
  if (skillId === 16 && level === 30) notes.push('Prereq multiplier before Runecraft 40→100');
  if (skillId === 16 && level === 60) notes.push('Prereq multiplier before Scavenging 50→100');
  if (skillId === 16 && level === 70) notes.push('**Single largest Global XP milestone in the game**');
  if (skillId === 16 && level === 80) notes.push('All 3 Diplomacy XP Lv 90s (Sig/Alc/Mrc) now active');
  if (skillId === 5 && level === 60) notes.push('Unlocks **Greater Wisp Elixir** (Lv 58, ×1.25 XP) + Mercantile XP');
  if (skillId === 5 && level === 90) notes.push('1 of 3 Diplomacy XP Lv 90 multipliers');
  if (skillId === 5 && level === 100) notes.push('Lv 100 Global XP before final non-XP cleanup');
  if (skillId === 10 && level === 90) notes.push('1 of 3 Diplomacy XP Lv 90 multipliers');
  if (skillId === 14 && level === 90) notes.push('1 of 3 Diplomacy XP Lv 90 multipliers');
  if (skillId === 12 && level === 90) notes.push('Prereq multiplier right before Mercantile 80→100');
  if (skillId === 12 && level === 100) notes.push('2nd highest total XP (593.7M NG0), non-XP reward — saved for last');
  if (skillId === 8 && level === 20) notes.push('Early flat **Arcane Pulse** DPS spike for Conquest');
  if (skillId === 8 && level === 50) notes.push('Solves Attunement Mana Pool bottleneck');
  if (skillId === 8 && level === 60) notes.push('Stacks with Diplomacy 60 for Scavenging XP');
  if (skillId === 8 && level === 100) notes.push('6-Spirit Anchoring Lv 100 Global XP');
  if (skillId === 15 && level === 30) notes.push('Cuts Spirit Slot Gold cost before Summoning push');
  if (skillId === 15 && level === 60) notes.push('Prereq multiplier before Chronomancy 60→100');
  if (skillId === 15 && level === 100) notes.push('Highest unlock gold (708.8B) & total XP (691.1M) — Lv 100 Global XP');
  if (skillId === 5 && level === 30) notes.push('Cuts Spirit Slot Item cost for Summoning');
  if (ng === 1 && st.step === 55) notes.push('~40% CL → unlock **Astral Web `Continuous Learning`** (online XP Carryover!)');
  if (ng === 1 && st.step === 95) notes.push('~70% CL → unlock **Astral Web `Finish Line`** (×2 XP at AL ≥ 96!)');

  if (notes.length === 0) {
    if (ms.bonusId === 2001) notes.push('Global XP snowball');
    else if (ms.bonusId === 2060) notes.push('Global Rate snowball');
    else if (ms.bonusId === 2000) notes.push('Reduces high-tier Action Unlock Gold');
    else if (ms.bonusId === 2012) notes.push('Boosts cross-skill material production');
    else if (ms.bonusId === 2040) notes.push('Reduces input burn across crafting skills');
    else if (ms.bonusId === 2050) notes.push('Accelerates Gold & Bazaar income');
    else if (ms.bonusId === 2071 || ms.bonusId === 2072) notes.push('Self/cross-skill XP/Rate accelerator');
    else if (ms.bonusId === 2073 || ms.bonusId === 2074) notes.push('Material sustain & output stepping stone');
    else if (level === 100) notes.push('Final 100% Completion Log cleanup');
    else notes.push('Stepping stone to next tier milestone');
  }
  return notes.join('; ');
}

function getAnimusNote(st, ng) {
  if (ng === 0) return '—';
  const a = st.animus;
  if (!a || !a.primarySkillId) return 'Any upcoming Skill (calibration)';
  const pName = SKILL_BY_ID.get(a.primarySkillId)?.name ?? '';
  const sock = a.sockets >= 2 ? '2-sock (`0.9/0.1`)' : '1-sock';
  const setTip =
    a.primarySkillId === 9 ? ' *(3pc ×5 Stability)*'
      : a.primarySkillId === 6 ? ' *(3pc Stone farm)*'
        : a.primarySkillId === 3 ? ' *(3pc ×3 Chromatic)*'
          : a.primarySkillId === 10 ? ' *(2pc -50% Diff)*'
            : a.primarySkillId === 16 ? ' *(2pc Free Gold Tributes)*'
              : a.primarySkillId === 1 ? ' *(Field Research / Epiphanies)*'
                : '';
  return `${sock}: **${pName}**${setTip}`;
}

function renderGrid(grid) {
  const headers = ['Level', ...SKILL_ORDER.map((id) => SKILL_BY_ID.get(id).name)];
  const lines = [
    `| ${headers.join(' | ')} |`,
    `|---:|${SKILL_ORDER.map(() => '---:').join('|')}|`,
  ];
  for (let d = 0; d < 10; d++) {
    const lv = (d + 1) * 10;
    const row = [String(lv), ...SKILL_ORDER.map((id) => String(grid[id][d]))];
    lines.push(`| ${row.join(' | ')} |`);
  }
  return lines.join('\n');
}

function renderPhasedTable(tierData, ng) {
  const phases = [
    { name: 'Phase 1 — Foundation & Guild Ranks 0–3 (Steps 1–25)', lo: 1, hi: 25 },
    { name: 'Phase 2 — Guild Ranks 4–5 & Mid-Game Engines (Steps 26–60)', lo: 26, hi: 60 },
    { name: 'Phase 3 — Global Lv 70 Stack & Lv 80–90 Prep (Steps 61–95)', lo: 61, hi: 95 },
    { name: 'Phase 4 — Lv 100 Global XP Sprint & 100% Completion Cleanup (Steps 96–130)', lo: 96, hi: 130 },
  ];

  const blocks = [];
  for (const ph of phases) {
    blocks.push(`#### ${ph.name}\n`);
    if (ng === 0) {
      blocks.push('| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note |');
      blocks.push('|---:|---|---|---|');
    } else {
      blocks.push('| Step | Skill & Level | Skill Milestone Effect | Gate / Strategic Note | Animus Parallel Lane |');
      blocks.push('|---:|---|---|---|---|');
    }
    for (const st of tierData.steps) {
      if (st.step < ph.lo || st.step > ph.hi) continue;
      const sk = `**${st.skillName} ${st.level}**`;
      const eff = describeMilestone(st.milestone);
      const note = getGateAndNote(st, ng);
      if (ng === 0) {
        blocks.push(`| ${st.step} | ${sk} | ${eff} | ${note} |`);
      } else {
        blocks.push(`| ${st.step} | ${sk} | ${eff} | ${note} | ${getAnimusNote(st, ng)} |`);
      }
    }
    blocks.push('');
  }
  return blocks.join('\n');
}

function renderRefComparison() {
  const keyMoves = [
    { label: 'Academy 70 (Global XP ×1.45–1.75)', sId: 17, d: 7 },
    { label: 'Diplomacy 70 (Global XP ×1.6–2.0 — largest in game)', sId: 16, d: 7 },
    { label: 'Chronomancy 30 (Research XP ×2.5–3.5)', sId: 9, d: 3 },
    { label: 'Meditation 70 (Global Rate ×1.3–1.5)', sId: 6, d: 7 },
    { label: 'Sigilry 70 (Global XP ×1.3–1.5)', sId: 10, d: 7 },
    { label: 'Research 60 (Global Echo +15%–25%)', sId: 1, d: 6 },
    { label: 'Alchemy 60 (Greater Wisp Elixir + Mercantile XP)', sId: 5, d: 6 },
    { label: 'Scavenging 90 (Mercantile XP ×2.5–3.5)', sId: 12, d: 9 },
    { label: 'Mercantile 100 (First Lv 100 Global XP ×1.45–1.75)', sId: 14, d: 10 },
    { label: 'Diplomacy 100 (Saved until all 3 Diplomacy XP Lv 90s)', sId: 16, d: 10 },
  ];

  const lines = [
    '| Key Milestone | NG+1 (Ref → Opt) | NG+2 (Ref → Opt) | NG+3 (Ref → Opt) | Why This Saves Massive Time |',
    '|---|---:|---:|---:|---|',
  ];
  const reasons = {
    '17:7': '2nd lowest total XP (113.8M), cheapest unlock gold (2.8B), passive Self-Study; accelerates every subsequent decade.',
    '16:7': 'Single largest Global XP milestone in the game (`×1.6`→`×2.0`); pulling it 3–14 steps earlier slashes every Lv 60–100 grind.',
    '9:3': 'Unlocks `×2.5`–`×3.5` Research XP *before* pushing Research 40→70 instead of after.',
    '6:7': 'Only 8 actions (`N=8`), zero inputs, boosted by `Beginner\'s Mind` in NG+2/NG+3; multiplies Global Rate early.',
    '10:7': 'Fast early-mid Global XP once Academy 60 (`Sigilry XP`) & Runecraft 30 are online.',
    '1:6': 'Adds universal Archmage **Echo** (`+15%`→`+25%`) 6–16 steps earlier, compounding XP and material output simultaneously.',
    '5:6': 'Unlocks **Greater Wisp Elixir** (`×1.25 XP`, applies to Archmage + Animus) and `Mercantile XP` before Mercantile 60→100.',
    '12:9': 'Feeds `×2.5`–`×3.5` Mercantile XP directly into the `Mercantile 80→100` sprint.',
    '14:10': 'Cheapest fast Lv 100 Global XP (`N=10`, double-buffed by Alchemy 60 + Scavenging 90) — fuels all remaining Lv 90→100 grinds.',
    '16:10': 'Stacking Sigilry 90 + Alchemy 90 + Mercantile 90 gives `×8` (NG) up to `×42.875` (NG+3) Diplomacy XP!',
  };

  for (const km of keyMoves) {
    const cells = [1, 2, 3].map((ng) => {
      const refStep = REFERENCE_GRIDS[ng][km.sId][km.d - 1];
      const optStep = results[ng].grid[km.sId][km.d - 1];
      const delta = optStep - refStep;
      const sign = delta > 0 ? `+${delta}` : `${delta}`;
      return `${refStep} → **${optStep}** (${sign})`;
    });
    lines.push(`| ${km.label} | ${cells.join(' | ')} | ${reasons[`${km.sId}:${km.d}`]} |`);
  }
  return lines.join('\n');
}

function buildDoc() {
  const r0 = results[0];
  const r1 = results[1];
  const r2 = results[2];
  const r3 = results[3];

  const doc = `# Archmage Idle (v3.2.6) — Optimal Milestone Routes (NG → NG+++)

Mathematically optimized **Milestone Routes** for **Standard Mode, Base World** from **New Game (NG)** through **New Game+++ (NG+++)**, minimizing total wall-clock time to **100% Completion Log** per run.

All domain terms follow [GLOSSARY.md](../../GLOSSARY.md). Every route is computed reproducibly by [scripts/optimize-milestone-route.mjs](../../scripts/optimize-milestone-route.mjs) using exact v3.2.6 **PAR** experience tables extracted from \`app.asar\` by [scripts/extract-par-tables.mjs](../../scripts/extract-par-tables.mjs) into [src/data/par-tables-3.2.6.json](../../src/data/par-tables-3.2.6.json).

---

## 1. Executive Summary & Methodology

### Benchmark Summary (Simulated Wall-Clock Time to 100% Completion Log)

| Run Tier | Milestone Scaling | Optimized Route | Reference Route | Time Saved | Notes |
|---|---|---:|---:|---:|---|
| **NG** | \`×1.0\` (\`scale = 2\`) | **${r0.optimizedHours} h** | *(steps 1–76 missing)* | — | Fills in complete NG steps 1–130 |
| **NG+** | \`×1.5\` (\`scale = 3\`) | **${r1.optimizedHours} h** | ${r1.refBenchmark.hours} h | **−${r1.refBenchmark.savedHours} h (−${r1.refBenchmark.savedPct}%)** | Earns 10 **Astral Shards** (1 per 10% CL) + 2-socket **Animus** |
| **NG++** | \`×2.0\` (\`scale = 4\`) | **${r2.optimizedHours} h** | ${r2.refBenchmark.hours} h | **−${r2.refBenchmark.savedHours} h (−${r2.refBenchmark.savedPct}%)** | Mirrors 10-shard **Astral Web** from Step 1 |
| **NG+++** | \`×2.5\` (\`scale = 5\`) | **${r3.optimizedHours} h** | ${r3.refBenchmark.hours} h | **−${r3.refBenchmark.savedHours} h (−${r3.refBenchmark.savedPct}%)** | Mirrors 10-shard **Astral Web** from Step 1; \`122×\` late PAR XP |

> *Note on absolute hours*: Simulated hours represent active wall-clock time under uniform F2P station uptime assumptions; their primary purpose is comparing exact relative speedups between route orderings on the same v3.2.6 engine model.

### Modeling Assumptions (v3.2.6 Standard Mode, Base World)

- **F2P Baseline (VIP 0, no IAP)**: Standard \`×3.0\` **Field Research** boost, **1 → 2 Animus sockets** in NG+1/2/3 (\`Socket 0\` at 0% CL; \`Socket 1\` at 20% CL with exact \`0.9 / 0.1\` time-slice weights and \`×2.0\` Aux 1 speed, no **Echo**, no **Runic Cauldron**, no **Warp Tokens**).
- **Exact v3.2.6 PAR XP Curves**: Extracted \`4 × 13 × 101\` \`ParManager.parExperienceGain\` curves with both \`ngPlusTier\` and \`ngPlusRank\` set to \`0..3\`, early-tier pacing discount \`Eje(t)\` (\`startTier ≤ 15\`, up to \`70%\` discount at \`t = 8\`), and exact \`u^1.5\` **Skill Point** thresholds (cross-verified across 624 Action/Location/Spirit XP samples to \`≤ 0.61%\` max interpolation error).
- **Exact v3.2.6 Skill Milestone Scaling**:
  - Standard multiplicative: \`1 + (raw - 1) × (2 + tier)\`; standard additive: \`raw × (2 + tier)\`.
  - **Research Lv 60** (\`Echo\`): \`0.10 + 0.05 × tier\` → \`+10% / +15% / +20% / +25%\`.
  - **Attunement Lv 80** (\`Mana Cost\`): flat \`-10%\` across NG0–NG+3.
  - **Sigilry Lv 10** (\`Harmonization\`): \`standardNgPlusTierCap: 1\` → \`+10\` (NG), \`+15\` (NG+/NG++/NG+++).
- **Optimal Within-Skill SP Spreading**: Always farm the lowest-cost unlocked **Actions**, **Locations**, or **Spirits** first to hit **Skill Milestones** Lv 10–80 cheaply, deferring expensive AL 80–100 grinds until Lv 90–100 cleanup.
- **Online XP Carryover**: Disabled (max \`+1 AL\` per physical completion) throughout NG and early NG+1 until allocating **Astral Web** \`61024 Continuous Learning\` at 40% **Completion Log** in NG+1 (active from Step 1 in NG+2 and NG+3).
- **Progressive Station Stack**: Models progressive ramps for **Runic Cauldron** (\`×3→×13\` Archmage XP with **Hearth** + **Crucible**), **Elixirs** (**Wisp** at Alchemy 9, **Greater Wisp** at Alchemy 58), **Concept Upgrades**, **Spirits** (6-slot **Anchoring**), **Wizards** / **Self-Study**, **Era Stability**, **Sigil Passives**, **Mercantile** tree, and **Combat / Conquest** completion time.

### Why NG → NG+++ Routes Shift Mechanically in v3.2.6

1. **PAR Action XP Explodes While Action Unlock Gold Stays Flat**: Because \`ParManager\` recalculates expected XP gain from scaled NG+ milestones, late-tier Action XP climbs sharply (\`~5.9×\` in NG+1, \`~29×\` in NG+2, \`~122×\` in NG+3 for high-AL actions), whereas Action Unlock Gold stays locked to NG0 PAR gold. Result: **Gold & Action Unlock Discounts matter most in NG**, while **stacking every Global XP / Rate / Echo & Cross-Skill XP milestone before Lv 80–100 grinds becomes overwhelmingly dominant in NG+1 → NG+3**.
2. **Direct Base-World Astral Web Mirroring**: Only NG+1 earns **Astral Shards** (10 from Base NG+1; NG+2/NG+3 mirror your NG+1 build read-only). Starting NG+2 and NG+3 with \`Continuous Learning\`, \`Beginner's Mind\`, \`Finish Line\`, and \`Experienced Wizards\` eliminates early online no-carryover bottlenecks and slashes AL 96–100 cleanup time in half.
3. **Animus Parallel Pre-Leveling (NG+1/2/3)**: Even without **Echo** or **Runic Cauldron**, F2P **Animus** runs continuously in the background with **Core Resonance** (up to \`×3.0\` XP) and high-leverage 3-piece Skill Sets—especially **Chronomancy** (\`×5\` Stability → feeds Archmage **Echo**), **Meditation** (\`×4\` Stone drops), **Runecraft** (\`×3\` Chromatic proc chance), **Sigilry** (\`-50%\` Difficulty), and **Diplomacy** (free Gold tributes).

### F2P 10-Shard Astral Web Build Order (Base NG+1 → Mirrored to NG+2 & NG+3)

Every **Astral Web** node costs **1 Astral Shard** and requires hex-adjacency to an allocated node (or Ring 1). Base NG+1 awards 1 shard per 10% **Completion Log**:

| Shard # | Earned At | Node ID & Name | Ring | Hex Path | Why This Order |
|---:|---:|---|---:|---|---|
| 1 | 10% CL | \`61000\` Ring 1 Root (Research/Meditation sector) | R1 | Start | Opens shortest path to \`Beginner's Mind\` & \`Continuous Learning\` |
| 2 | 20% CL | \`61019\` Bridge Node | R2 | \`61000 → 61019\` | Stepping stone to Ring 3/4 |
| 3 | 30% CL | \`61023\` **Beginner's Mind** | R3 | \`→ 61023\` | Up to \`×2.0\` Meditation XP before Concept purchases (huge for NG+2/3 opener!) |
| 4 | 40% CL | \`61024\` **Continuous Learning** | R4 | \`→ 61024\` | **Unlocks online XP Carryover** — removes the 1-AL/completion online cap permanently |
| 5 | 50% CL | \`61030\` Ring 1 Root (Academy/Finish Line sector) | R1 | Start | Opens shortest path to \`Finish Line\` & \`Experienced Wizards\` |
| 6 | 60% CL | \`61061\` Bridge Node | R2 | \`61030 → 61061\` | Stepping stone to Ring 3/4 |
| 7 | 70% CL | \`61089\` **Finish Line** | R3 | \`→ 61089\` | **\`×2.0\` Action XP at AL ≥ 96** for both Archmage & **Animus** (cuts Lv 90→100 grinds in half!) |
| 8 | 80% CL | \`61025\` **Experienced Wizards** | R4 | \`→ 61025\` | **Wizards** start at Lv 10 in NG+2/NG+3 — instant passive buffs & skips early Academy grind |
| 9 | 90% CL | \`61050\` **Skill Scholarships** | R2 | \`61000 → 61050\` | \`-20%\` Skill unlock Gold cost (shaves 46M off Diplomacy's 230M unlock & speeds GR 2–5) |
| 10 | 100% CL | \`61075\` **Animus Output** *(or \`61079\` Easier Calibration)* | R1/R2 | R1 \`61075\` | Immediate permanent **Animus** throughput boost from Step 1 of NG+2 & NG+3 |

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

${TIER_META.map((tm) => {
  const td = results[tm.ng];
  return `## ${tm.ng + 2}. ${tm.title} — Optimal Milestone Route

- **Scaling**: ${tm.multLabel}
- **Astral Web**: ${tm.shards}
- **Simulated Time to 100% Completion Log**: **${td.optimizedHours} h**${
    td.refBenchmark
      ? ` *(Reference route: ${td.refBenchmark.hours} h — **−${td.refBenchmark.savedHours} h / −${td.refBenchmark.savedPct}%** faster)*`
      : ' *(Complete Steps 1–130, filling in the missing NG steps 1–76)*'
  }

### ${tm.title} — 13×10 Skill Milestone Grid

${renderGrid(td.grid)}

### ${tm.title} — Ordered 1 → 130 Route (Phased)

${renderPhasedTable(td, tm.ng)}`;
}).join('\n---\n\n')}
---

## 6. Comparison vs. the 4 Reference Screenshots

### 6.1 Filling the Missing NG Early/Mid Game (Steps 1–76)

The reference **New Game** screenshot begins at Step 77 (\`Appraisal 50\`) with Steps 1–76 untracked. Our exact v3.2.6 NG solver establishes the optimal 1–76 blueprint:

1. **Steps 1–12 (GR 0–2 Core Foundation)**: \`Research 10 → Runecraft 10 → Meditation 10 → Runecraft 20 → Attunement 10 → Alchemy 10 → Sigilry 10 → Runecraft 30 → Meditation 20 → Academy 10 → Scavenging 10 → Appraisal 10\`. Immediately establishes Action Unlock Discounts, Global Output + **Runic Cauldron** Hearth/Crucible sustain, Global XP, **Wisp Elixir**, and zero-backfire **Harmonization**.
2. **Steps 13–34 (Early-Mid Cross-Skill Chain & GR 3–4)**: Unlock **Chronomancy 10** (Step 15) and **Summoning 10** (Step 16), push **Academy 20–30** (\`Alchemy XP ×2\`), **Research 20–30** (\`Runecraft Output ×2\`), **Sigilry 20–30** (\`Alchemy Output ×2\`), **Chronomancy 20–30** (\`Research XP ×2\` *before* pushing Research 40–70!), and unlock **Mercantile 10–30** (\`Summoning XP ×2\`) right at GR 4.
3. **Steps 35–67 (GR 5 Diplomacy Rush & Full Lv 70 Global Stack)**: Hit **GR 5 → Diplomacy 10–30** (\`Runecraft XP ×2\`) at Steps 35–38, push **Academy 40–70** (\`Global XP ×1.3\`, \`Sigilry XP ×2\`) by Step 50, **Meditation 40–70** (\`Global Rate ×1.2\`) by Step 52, **Research 50–70** (\`+10% Echo\` + \`Global XP ×1.2\`) by Step 67, and **Diplomacy 40–70** (\`Global XP ×1.4\` — largest in the game) by Step 65!
4. **Steps 77–130 Alignment & Improvements over Reference NG**: Like the reference NG player, our route leaves **Diplomacy 80–100** for Steps **128–130** (after stacking all three Diplomacy XP Lv 90s: Sigilry 90, Alchemy 90, Mercantile 90). However, our solver brings **Mercantile 100** (Step 98) and **Runecraft 100** (Step 103) forward by 12–15 steps to harvest their \`Global XP ×1.3\` milestones *before* grinding **Research 80–100**, **Appraisal 80–100**, **Alchemy 80–100**, and **Attunement 80–100**.

### 6.2 Biggest Speedups Across NG+, NG++, and NG+++

${renderRefComparison()}

### 6.3 Notes on the Reference Spreadsheets

- **Canonical terminology**: The reference images use translated labels (\`Sigilcraft\`, \`Search\`, \`Trading\`, \`decade effects\`, \`Mage XP\`) corresponding to **Sigilry**, **Scavenging**, **Mercantile**, **Skill Milestones**, and **Wizard** XP in [GLOSSARY.md](../../GLOSSARY.md).
- **NG++ Reference Sheet Typos**: The original NG++ image contains two duplicate step numbers (\`57\` listed for both Research 60 and Research 70; \`64\` listed for both Appraisal 60 and Appraisal 70, omitting \`62\` and \`66\`). For benchmarking in [scripts/optimize-milestone-route.mjs](../../scripts/optimize-milestone-route.mjs), those ties were strictly disambiguated while preserving exact monotonicity.
- **Why Speedup Grows From NG+ (−47.2%) → NG++ (−54.9%) → NG+++ (−63.9%)**: Because v3.2.6 \`ParManager\` amplifies late-tier Action XP requirements exponentially across NG tiers while milestone multipliers grow linearly (\`×2.0 → ×3.5\`), every suboptimal delay of a major Global XP/Rate/Echo or cross-skill XP milestone (\`Academy 70\`, \`Diplomacy 70\`, \`Chronomancy 30\`, \`Research 60\`, \`Mercantile 100\`) compounds dramatically harder in NG++ and NG+++ than in NG+.
`;

  const outPath = path.join(repoRoot, 'docs', 'guides', 'optimal-milestone-route.md');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, doc, 'utf8');
  console.log(`Generated ${outPath} (${doc.split('\n').length} lines)`);
}

buildDoc();
