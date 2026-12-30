#!/usr/bin/env node
/**
 * Extracts exact Standard-mode PAR experience gain tables (4 NG tiers x 13 skills x 101 tiers),
 * action/location/spirit XP curves, and exact cross-verification checks from Steam's app.asar
 * into src/data/par-tables-<version>.json.
 *
 *   node scripts/extract-par-tables.mjs [--asar "<app.asar>"] [--out "<file.json>"]
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_ASAR =
  'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Archmage Idle\\resources\\app.asar';

function parseArgs(argv) {
  const args = { asar: DEFAULT_ASAR, out: null };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--asar' && argv[i + 1]) args.asar = argv[++i];
    else if (argv[i] === '--out' && argv[i + 1]) args.out = argv[++i];
  }
  return args;
}

function readAsar(asarPath) {
  const fd = fs.openSync(asarPath, 'r');
  try {
    const h = Buffer.alloc(16);
    fs.readSync(fd, h, 0, 16, 0);
    const base = 8 + h.readUInt32LE(4);
    const jsonLen = h.readUInt32LE(12);
    const jb = Buffer.alloc(jsonLen);
    fs.readSync(fd, jb, 0, jsonLen, 16);
    const header = JSON.parse(jb.toString('utf8'));
    const read = (e) => {
      const b = Buffer.alloc(e.size);
      fs.readSync(fd, b, 0, e.size, base + Number(e.offset));
      return b.toString('utf8');
    };
    const pkg = JSON.parse(read(header.files['package.json']));
    const assets = header.files.dist.files.assets.files;
    const name = Object.keys(assets).find((k) => /^GameRoot-.*\.js$/.test(k));
    if (!name) throw new Error('GameRoot-*.js not found in app.asar');
    return { version: pkg.version, code: read(assets[name]) };
  } finally {
    fs.closeSync(fd);
  }
}

function loadEngine(code) {
  const marker = 'setAllTickSectionsMuted:';
  const markerIdx = code.indexOf(marker);
  const cut = markerIdx >= 0 ? code.indexOf('}});', markerIdx) + 4 : -1;
  if (markerIdx < 0 || cut < 4) {
    throw new Error('Engine boundary marker not found in app.asar');
  }
  let head = code.slice(0, cut);
  const imports = [...head.matchAll(/import\{([^}]+)\}from"[^"]+";/g)];
  for (const imp of imports) {
    const mocks = imp[1]
      .split(',')
      .map((p) => (p.split(' as ')[1] || p).trim())
      .map((alias) =>
        alias === 'c'
          ? `const c = (s, p) => !p ? s : String(s).replace(/\\{(\\w+)\\}/g, (_, k) => p[k] !== undefined ? p[k] : '{' + k + '}');`
          : `const ${alias} = new Proxy(function(){}, { get: (t, p) => p === 'isNativePlatform' ? () => false : p === 'getPlatform' ? () => 'web' : () => ({}), apply: () => ({}) });`,
      )
      .join('\n');
    head = head.replace(imp[0], mocks);
  }

  const noop = () => {};
  const store = { getItem: () => null, setItem: noop, removeItem: noop };
  const sandbox = {
    console: { ...console, log: noop, warn: noop, info: noop, debug: noop },
    Math, Date, Map, Set, WeakMap, WeakSet, Array, Object, Number, String, Boolean, Symbol,
    Proxy, Reflect, RegExp, Error, TypeError, RangeError, JSON, Uint8Array, Int32Array,
    Float64Array, ArrayBuffer, Promise, parseInt, parseFloat, isNaN, isFinite,
    encodeURIComponent, decodeURIComponent, structuredClone,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    crypto: { randomUUID: () => '00000000-0000-0000-0000-000000000000' },
    window: {
      location: { href: 'http://localhost', search: '', hostname: 'example.com' },
      addEventListener: noop, removeEventListener: noop, localStorage: store,
      matchMedia: () => ({ matches: false, addEventListener: noop }),
    },
    document: { createElement: () => ({ style: {}, getContext: () => null }), addEventListener: noop, visibilityState: 'visible' },
    localStorage: store,
    navigator: { userAgent: 'node', language: 'en-US' },
    performance: { now: () => 0 },
    setTimeout: () => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop,
    requestAnimationFrame: () => 0, cancelAnimationFrame: noop,
    __E__: {},
  };
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;

  const symbols = {
    j: 'D',
    skills: 'ei',
    actions: 'qE',
    locations: 'FZ',
    spirits: 'Pc',
  };
  const exportBlock = Object.entries(symbols)
    .map(([alias, sym]) => `__E__[${JSON.stringify(alias)}] = ${sym};`)
    .join('\n');
  vm.runInNewContext(head + '\n' + exportBlock, sandbox, { timeout: 20000 });
  return sandbox.__E__;
}

/** Exact standalone copy of the game's base unscaled XP curve (AL 1..99). */
function baseActionSeconds(al) {
  if (al <= 1) return 10;
  if (al === 2) return 15;
  if (al === 3) return 30;
  const s = al - 4;
  return 60 * (1 + 0.02 * s + 0.0009 * s * s);
}

function buildCumulativeAlProgress() {
  const raw = [0];
  let sum = 0;
  for (let al = 1; al <= 99; al++) {
    sum += baseActionSeconds(al);
    raw.push(sum);
  }
  const oAe = new Array(101).fill(0);
  for (let al = 1; al <= 100; al++) {
    oAe[al] = al === 1 ? 0 : raw[al - 1] / sum;
  }
  return oAe;
}

function interpPar(arr, t) {
  const clamped = Math.max(0, Math.min(100, t));
  const lo = Math.floor(clamped);
  const hi = Math.min(100, lo + 1);
  const frac = clamped - lo;
  return arr[lo] * (1 - frac) + arr[hi] * frac;
}

function earlyPacingDiscount(t) {
  const N7 = 15;
  const NPe = 0.7;
  const Cje = Math.pow((N7 - 1) / 2, 2); // 49
  if (t <= 1 || t >= N7) return 1;
  return 1 - (NPe * (t - 1) * (N7 - t)) / Cje;
}

function computeActionXpFormula(parArr, actionCount, startTier, al, oAe, useEarlyPacing = true) {
  const evalAt = (level) => {
    const lz = (baseActionSeconds(level) / Math.max(1, actionCount)) * 10;
    const ww = Math.max(1, Math.floor(3 * lz));
    const tEval = startTier + oAe[level] * (100 - startTier);
    const raw = Math.floor(ww * interpPar(parArr, tEval));
    return { raw, tEval };
  };
  if (useEarlyPacing && startTier <= 15) {
    let prev = 0;
    for (let h = 1; h <= al; h++) {
      const { raw, tEval } = evalAt(h);
      const g = Math.max(1, Math.floor(raw * earlyPacingDiscount(tEval)));
      prev = h === 1 ? g : Math.max(prev + 1, g);
    }
    return prev;
  }
  return Math.max(1, evalAt(al).raw);
}

function main() {
  const args = parseArgs(process.argv);
  const { version, code } = readAsar(args.asar);
  const E = loadEngine(code);
  const { j } = E;

  j.map.initializeMap?.();
  j.xp.initializeSkillsAndExperience?.();
  try { j.quests.initializeQuests?.(); } catch { /* optional */ }

  const skillIds = Object.values(E.skills).map((s) => s.id).sort((a, b) => a - b);
  const actions = Object.values(E.actions).sort((a, b) => a.id - b.id);
  const locations = Object.values(E.locations).sort((a, b) => a.difficulty - b.difficulty || a.id - b.id);
  const spirits = Object.values(E.spirits).sort((a, b) => a.id - b.id);
  const oAe = buildCumulativeAlProgress();

  // Tracked experience action counts per skill
  const actionCounts = {};
  const actionExperienceProgLevel = {};
  for (const sId of skillIds) {
    if (sId === 12 || sId === 16) {
      actionCounts[sId] = locations.length;
    } else if (sId === 8) {
      actionCounts[sId] = spirits.length;
    } else {
      const tracked = actions.filter((a) => a.skillId === sId && !a.excludeFromExperience);
      actionCounts[sId] = tracked.length;
      for (const a of tracked) {
        const expProg = a.experienceProgressionLevel ?? a.progressionLevel ?? 1;
        if (expProg !== (a.progressionLevel ?? 1)) {
          actionExperienceProgLevel[a.id] = expProg;
        }
      }
    }
  }

  // Exact SP cumulative thresholds per skill (level 1..100)
  const spToReachSkillLevel = {};
  for (const sId of skillIds) {
    const N = actionCounts[sId];
    const thresholds = [0, 0]; // index = skillLevel (1 -> 0 SP)
    let cum = 0;
    for (let u = 1; u <= 99; u++) {
      let need;
      if (u === 99) {
        need = Math.round(0.5 * N);
      } else {
        const hCurr = 99 * N * Math.pow(u / 100, 1.5);
        const hPrev = 99 * N * Math.pow((u - 1) / 100, 1.5);
        need = Math.max(1, Math.round(hCurr - hPrev));
      }
      cum += need;
      thresholds.push(cum);
    }
    spToReachSkillLevel[sId] = thresholds;
  }

  const parExperienceGain = {};
  const parGlobalXp = {};
  const parGoldGain = {};
  let maxRelErr = 0;
  let checkedCount = 0;

  for (const ng of [0, 1, 2, 3]) {
    j.par.setNgPlusTier(ng);
    j.par.setNgPlusRank?.(ng);
    try { j.refreshDerivedGameData?.(); } catch { j.par.initializeSkillBonuses?.(); }
    j.balance.initializeTables?.();

    parExperienceGain[ng] = {};
    parGlobalXp[ng] = [];
    parGoldGain[ng] = [];
    for (let t = 0; t <= 100; t++) {
      parGlobalXp[ng].push(Number((j.par.parExperienceMultiplier?.(t) ?? 1).toFixed(6)));
      parGoldGain[ng].push(Number((j.par.parSalePrice?.(t) ?? 1).toFixed(6)));
    }

    for (const sId of skillIds) {
      const arr = [];
      for (let t = 0; t <= 100; t++) {
        arr.push(Number(j.par.parExperienceGain(sId, t).toFixed(8)));
      }
      parExperienceGain[ng][sId] = arr;

      // Cross-verify exact integer XP against live BalanceManager for sample actions/locations
      const skill = E.skills[sId];
      if (sId === 12 || sId === 16) {
        for (const loc of [locations[0], locations[31], locations[63]]) {
          const t0 = skill.startingTier;
          const tc = skill.completionTier;
          const tStart = t0 + Math.max(0, Math.min(1, (loc.difficulty - 1) / 63)) * (tc - t0);
          for (const al of [1, 20, 50, 99]) {
            const actual = j.balance.getLocationExperienceRequiredForLevel?.(sId, loc.difficulty, al);
            if (typeof actual === 'number' && Number.isFinite(actual)) {
              const pred = computeActionXpFormula(arr, actionCounts[sId], tStart, al, oAe, false);
              checkedCount++;
              const rel = Math.abs(actual - pred) / Math.max(1, actual);
              if (rel > maxRelErr) maxRelErr = rel;
            }
          }
        }
      } else if (sId === 8) {
        for (const sp of [spirits[0], spirits[20], spirits[41]]) {
          const t0 = skill.startingTier;
          const tStart = t0 + ((sp.progressionLevel - 1) / 99) * (100 - t0);
          for (const al of [1, 20, 50, 99]) {
            const actual = j.balance.getExperienceRequiredForActionLevel?.(sId, al, sp.progressionLevel);
            if (typeof actual === 'number' && Number.isFinite(actual)) {
              const pred = computeActionXpFormula(arr, actionCounts[sId], tStart, al, oAe, true);
              checkedCount++;
              const rel = Math.abs(actual - pred) / Math.max(1, actual);
              if (rel > maxRelErr) maxRelErr = rel;
            }
          }
        }
      } else {
        const tracked = actions.filter((a) => a.skillId === sId && !a.excludeFromExperience);
        const samples = [tracked[0], tracked[Math.floor(tracked.length / 2)], tracked[tracked.length - 1]];
        for (const act of samples) {
          const prog = act.experienceProgressionLevel ?? act.progressionLevel ?? 1;
          const t0 = skill.startingTier;
          const tStart = t0 + ((prog - 1) / 99) * (100 - t0);
          for (const al of [1, 20, 50, 99]) {
            const actual = j.balance.getExperienceRequiredForActionLevel?.(sId, al, prog);
            if (typeof actual === 'number' && Number.isFinite(actual)) {
              const pred = computeActionXpFormula(arr, actionCounts[sId], tStart, al, oAe, true);
              checkedCount++;
              const rel = Math.abs(actual - pred) / Math.max(1, actual);
              if (rel > maxRelErr) maxRelErr = rel;
            }
          }
        }
      }
    }
  }

  const outPath = args.out ?? path.join(repoRoot, 'src', 'data', `par-tables-${version}.json`);
  const payload = {
    version,
    tiers: [0, 1, 2, 3],
    actionCounts,
    actionExperienceProgLevel,
    spToReachSkillLevel,
    parExperienceGain,
    parGoldGain,
  };
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(
    `Wrote ${outPath}: v${version}, 4 NG tiers x ${skillIds.length} skills x 101 PAR points (verified ${checkedCount} XP samples, maxRelErr=${(maxRelErr * 100).toFixed(4)}%)`,
  );
}

main();
