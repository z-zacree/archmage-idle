#!/usr/bin/env node
/**
 * Extracts the Archmage Idle static Catalog from Steam's app.asar into
 * src/data/catalog-<version>.json.
 *
 *   node scripts/extract-catalog.mjs [--asar "<app.asar>"] [--out "<file.json>"] [--check] [--if-available]
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_ASAR =
  'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Archmage Idle\\resources\\app.asar';

function parseArgs(argv) {
  const args = { asar: DEFAULT_ASAR, out: null, check: false, ifAvailable: false };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--asar' && argv[i + 1]) args.asar = argv[++i];
    else if (argv[i] === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (argv[i] === '--check') args.check = true;
    else if (argv[i] === '--if-available') args.ifAvailable = true;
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

/** Evaluate the engine part of the game bundle in a sandbox and return its registries. */
function loadEngine(code) {
  const marker = 'setAllTickSectionsMuted:';
  const markerIdx = code.indexOf(marker);
  const cut = markerIdx >= 0 ? code.indexOf('}});', markerIdx) + 4 : -1;
  if (markerIdx < 0 || cut < 4) {
    throw new Error(
      'Engine boundary marker not found: the game bundle layout changed. Update loadEngine() in extract-catalog.mjs.',
    );
  }
  let head = code.slice(0, cut);
  const imports = [...head.matchAll(/import\{([^}]+)\}from"[^"]+";/g)];
  if (imports.length === 0) throw new Error('Engine bundle imports not found');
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

  // Semantic aliases mapped to v3.2.6 GameRoot bundle identifiers
  const symbols = {
    j: 'D',
    skills: 'ei',
    palettes: 'FPe',
    actions: 'qE',
    items: 'ho',
    locations: 'FZ',
    milestones: 'M9',
    actionLevelBonuses: 'WZ',
    scavArtifacts: 'Lu',
    itemTransforms: 'oV',
    commoditySwaps: 'UBe',
    skillUnlockCurve: 'Au',
    concepts: 'h8',
    mercantileTree: 'b$',
    mercantileValueFn: 'VBe',
    astralLayout: 'S7',
    astralDefs: 'gPe',
    alteredWorlds: 'yPe',
    sigilPassives: 'Z$',
    sigilScalingMap: '$Ye',
    sigilScalingDef: 'ZYe',
    diplomacyTributeFn: 'i6e',
    scavXpFn: 'TBe',
    scavDropTableFn: 'YH',
    scavBaseQtyFn: 'XH',
    sigilryConfig: 'JZ',
    aspectCounts: 'Xqe',
    wizards: 'aV',
    wizardSpells: 'Wqe',
    spiritSlots: 'or',
    spirits: 'Pc',
    tomes: 'GYe',
    elixirs: 'See',
    potions: 'E9e',
    tonics: 'I9e',
    guildShop: 'kee',
    shopMaterials: 'Tp',
    skillUnlocks: 'Pg',
    cauldronBuffs: 'g3',
    bonusDefs: 'wu',
    vipRanks: 'JI',
    runeTierMap: '_Qe',
    warpSpec: 'dFe',
    enemyHpFn: 'w8',
    enemyDmgFn: 'qp',
    saveSchema: 'Tq',
  };
  const exportBlock = Object.entries(symbols)
    .map(([alias, sym]) => `__E__[${JSON.stringify(alias)}] = ${sym};`)
    .join('\n');
  vm.runInNewContext(head + '\n' + exportBlock, sandbox, { timeout: 20000 });
  return sandbox.__E__;
}

function build(version, E) {
  const { j } = E;
  j.par.setNgPlusTier?.(0);
  try { j.refreshDerivedGameData?.(); } catch { j.par.initializeSkillBonuses?.(); }
  j.map.initializeMap?.();
  j.xp.initializeSkillsAndExperience?.();
  try { j.quests.initializeQuests?.(); } catch { /* optional */ }

  const safe = (fn, fallback = null) => {
    try {
      const v = fn();
      return typeof v === 'number' && Number.isNaN(v) ? fallback : v;
    } catch { return fallback; }
  };
  const CHROMATIC_BY_TIER = [615, 616, 617, 618, 619, 623];

  const unlockBySkill = new Map(E.skillUnlocks.map((u) => [u.skillId, u]));
  const skills = Object.values(E.skills).sort((a, b) => a.id - b.id).map((s) => {
    const u = unlockBySkill.get(s.id);
    return {
      id: s.id, name: s.name, color: s.color, palette: E.palettes[s.id] ?? null,
      description: s.description, actionVerb: s.actionVerb,
      startingTier: s.startingTier, completionTier: s.completionTier,
      unlock: u ? {
        cost: u.cost, tier: u.tier, prerequisiteSkillId: u.prerequisiteSkillId ?? null,
        requiredGuildRank: u.requirements?.guildRank ?? null,
        listedGold: safe(() => j.shop.getSkillUnlockListedGold(s.id), u.cost),
        rawListedGold: safe(() => {
          if (j.shop.usesClassicListedGoldSkillUnlock(u)) return u.cost;
          const ratio = Math.min(1, Math.max(0, u.tier / 100));
          return u.cost * E.skillUnlockCurve(ratio, j.par) * Math.max(1e-9, j.par.parShopDiscount(u.tier));
        }, u.cost),
      } : null,
      milestones: (E.milestones.get(s.id)?.bonuses ?? []).map((b) => ({
        level: b.level, bonusId: b.bonusId, value: b.value,
        targetSkillId: b.targetSkillId ?? null, channel: b.channel ?? null,
        ngPlusAdditiveBonusPerTier: b.ngPlusAdditiveBonusPerTier ?? null,
        standardNgPlusTierCap: b.standardNgPlusTierCap ?? null,
      })),
      actionLevelBonuses: (E.actionLevelBonuses.get(s.id)?.bonuses ?? []).map((b) => ({
        bonusId: b.bonusId, value: b.value, interval: b.interval,
        channel: b.channel ?? 'additive', description: b.description ?? null,
      })),
    };
  });

  const actions = Object.values(E.actions).sort((a, b) => a.id - b.id).map((a) => {
    const sig = E.sigilryConfig[a.id] ?? null;
    let chromaticRuneId = null;
    if (a.skillId === 3 && a.category !== 'tomes' && a.itemOutputs?.length) {
      const tier = E.runeTierMap.get(a.itemOutputs[0].itemId);
      if (tier !== undefined) chromaticRuneId = CHROMATIC_BY_TIER[tier] ?? null;
    }
    return {
      id: a.id, skillId: a.skillId, name: a.name, description: a.description,
      progressionLevel: a.progressionLevel ?? 1, actionTimeMs: a.actionTimeMs ?? 3000,
      baseXp: safe(() => Math.floor(j.balance.getExperienceGainForAction((a.actionTimeMs ?? 3000) / 1000, a.skillId, a.category))),
      category: a.category ?? null, tier: a.tier ?? 0,
      hiddenFromActionLists: !!a.hiddenFromActionLists,
      excludeFromExperience: !!a.excludeFromExperience, peerGroup: a.peerGroup ?? null,
      unlockGoldCost: safe(() => j.actionUnlock.getEffectiveUnlockCost(a.id)) ?? (a.progressionLevel <= 1 ? 0 : null),
      goldCost: a.goldCost ?? null, manaCost: a.manaCost ?? null,
      successRate: a.successRate ?? null, instability: a.instability ?? null,
      backfireStunMs: a.backfireStunMs ?? null,
      itemInputs: (a.itemInputs ?? []).map((i) => ({
        itemId: i.itemId, amount: i.amount ?? i.baseAmount ?? 1, priorSkillId: i.priorSkillId ?? null,
      })),
      selectableInputs: (a.selectableInputs ?? []).map((i) => ({
        itemId: i.itemId, amount: i.amount ?? i.baseAmount ?? 1, outputMultiplier: i.outputMultiplier ?? 1,
      })),
      itemOutputs: (a.itemOutputs ?? []).map((o) => ({ itemId: o.itemId, chance: o.chance ?? 1, amount: o.amount ?? 1 })),
      failureOutputs: (a.failureOutputs ?? []).map((o) => ({ itemId: o.itemId, amount: o.amount ?? 1 })),
      requirementBands: a.requirementBands ?? null,
      sigilryConfig: sig,
      sigilryDifficulty: sig ? safe(() => j.sigilry.getActionScribingDifficulty(a.id)) : null,
      sigilryOutcomes: sig ? safe(() => j.sigilry.getActionOutcomeChances(a.id)) : null,
      chromaticRuneId,
      commoditySwaps: E.commoditySwaps[a.id] ?? null,
      studyCandidates: a.skillId === 13 && a.category === 'study' ? safe(() => j.appraisal.getStudyCandidateItemIds(a.id)) : null,
      warpSpec: E.warpSpec[a.id] ?? null,
    };
  });

  const locations = Object.values(E.locations).sort((a, b) => a.difficulty - b.difficulty || a.id - b.id).map((loc) => {
    const art = E.scavArtifacts.get(loc.id) ?? null;
    const baseSouls = safe(() => j.par.parSoulsPerEncounter(loc.difficulty, loc.id), 1);
    const rawBaseSouls = Number((baseSouls * (loc.isDungeon ? 1.5 : 1)).toFixed(6));
    const rawTribute = safe(() => E.diplomacyTributeFn(loc.id), null);
    const diplomacyTribute = rawTribute
      ? {
          itemId: rawTribute.itemId,
          amount: rawTribute.amount,
          ...(rawTribute.additionalItem
            ? {
                additionalItem: {
                  itemId: rawTribute.additionalItem.itemId,
                  amount: rawTribute.additionalItem.amount,
                },
              }
            : {}),
        }
      : null;
    return {
      id: loc.id, name: loc.name, description: loc.description, coords: loc.coords,
      element: loc.element ?? 'neutral', isDungeon: !!loc.isDungeon, difficulty: loc.difficulty,
      conquestRequired: loc.conquestRequired, enemyName: loc.enemyName ?? null,
      enemyHealthMultiplier: loc.enemyHealthMultiplier ?? 1,
      adjacentIds: safe(() => j.map.getAdjacentLocations(loc.id), loc.adjacentIds ?? []), abilityIds: loc.abilityIds ?? [],
      dropTable: (loc.dropTable ?? []).map((d) => ({ itemId: d.itemId, chance: d.chance, amount: d.amount ?? 1 })),
      scavengingDropTable: safe(() => E.scavDropTableFn(loc, j.par), []).map((d) => ({
        itemId: d.itemId,
        chance: d.chance,
        amount: E.scavBaseQtyFn(d),
      })),
      firstTimeReward: loc.firstTimeReward ?? null,
      conqueredReward: safe(() => j.map.getConqueredReward(loc.id)),
      baseSouls: Math.max(1, Math.floor(rawBaseSouls)),
      rawBaseSouls,
      baseEnemyHp: safe(() => Math.floor(E.enemyHpFn(loc.difficulty, loc.id) * (loc.isDungeon ? 1.5 : 1))),
      baseEnemyDmg: safe(() => Math.round(E.enemyDmgFn(loc.difficulty, loc.id) * 10) / 10),
      mysteriousArtifactId: art?.uidItemId ?? null, curioId: art?.identifiedGenericItemId ?? null,
      artifactLevel: art?.artifactLevel ?? null, uniqueArtifactPool: art?.uniquePool ?? [],
      artifactDropChance: safe(() => j.scavenging.getArtifactDropChanceForLocation(loc.id), 0),
      scavengingBaseXp: safe(() => E.scavXpFn(loc), 10),
      diplomacyTribute,
    };
  });

  const aspects = ['circle', 'triangle', 'square', 'pentagon', 'hexagon'].map((shape, idx) => {
    const cfg = j.aspects.getTierConfigByShape(shape);
    const n = E.aspectCounts[cfg.tierIndex];
    return {
      tier: cfg.tierIndex, shape, aspectItemId: cfg.aspectItemId,
      multiplier: Number((1.25 ** (idx + 1)).toFixed(4)),
      sigils: cfg.sigilItemIds.map((itemId, i, arr) => ({
        itemId,
        amount: i === 0 ? n.cracked : i === arr.length - 1 ? n.shapeUnique : n.actionUnique,
        role: i === 0 ? 'cracked' : i === arr.length - 1 ? 'shapeUnique' : 'actionUnique',
      })),
      dungeonDrops: cfg.dungeonLootItemIds.map((itemId, i) => ({ itemId, amount: 1, locationId: cfg.dungeonLocationIds[i] })),
    };
  });

  const spiritSlots = E.spiritSlots.map((s) => ({ id: s.id, name: s.name, description: s.description, color: s.color, unlockGoldCost: s.unlockGoldCost, spiritIds: s.spiritIds }));
  const spirits = E.spirits.map((s) => ({
    id: s.id, slotId: s.slotId, name: s.name, description: s.description,
    progressionLevel: s.progressionLevel, backendActionId: s.backendActionId, goldCost: s.goldCost,
    itemCosts: (s.itemCosts ?? []).map((c) => ({ itemId: c.itemId, amount: c.amount ?? c.baseAmount ?? 1 })),
    effectLabel: s.effectLabel, bonusId: s.bonusId, maxBonus: s.maxBonus, bonusMode: s.bonusMode,
    targetSkillId: s.bonusSkillId ?? s.targetSkillId ?? null,
  }));
  const wizards = Object.values(E.wizards).sort((a, b) => a.id - b.id).map((w) => ({
    id: w.id, name: w.name, title: w.title, description: w.description, type: w.type,
    element: w.element ?? 'neutral', unlockSource: w.unlockSource, unlockRequirement: w.unlockRequirement ?? null,
    growthExponent: w.growthExponent ?? 1, spellIds: w.spellIds ?? [],
  }));
  const wizardSpells = Object.values(E.wizardSpells).sort((a, b) => a.id - b.id).map((s) => ({
    id: s.id, name: s.name, description: s.description, type: s.type, element: s.element ?? null,
    baseCooldownMs: s.baseCooldownMs ?? null, baseDamage: s.baseDamage ?? null,
    bonusId: s.bonusEffect?.bonusId ?? s.bonusId ?? null,
    additionalBonusIds: Array.isArray(s.bonusEffect?.additionalBonusIds)
      ? s.bonusEffect.additionalBonusIds.map(Number)
      : [],
    targetSkillId: s.bonusEffect?.skillId ?? s.targetSkillId ?? null,
    baseBonusValue: s.bonusEffect?.baseValue ?? s.baseBonusValue ?? s.bonusValue ?? null,
    maxBonusMultiplier: s.bonusEffect?.maxMultiplier ?? s.maxBonusMultiplier ?? null,
    channel: s.bonusEffect?.channel ?? s.channel ?? null,
    scaling: s.scaling ?? null,
  }));
  const sigilPassives = Object.entries(E.sigilPassives).map(([id, p]) => ({
    itemId: Number(id), combatBonusId: p.combatBonusId, combatBonusValue: p.combatBonusValue,
    combatBonusDescription: p.combatBonusDescription, combatChannel: p.combatChannel ?? null,
    skillingBonusId: p.skillingBonusId, skillingBonusValue: p.skillingBonusValue,
    skillingBonusDescription: p.skillingBonusDescription, skillingChannel: p.skillingChannel ?? null,
    targetSkillId: p.skillingSkillId ?? p.targetSkillId ?? null,
  }));
  const sigilPassiveScaling = {
    default: { scale: E.sigilScalingDef.scale, cap: E.sigilScalingDef.cap },
    byBonusId: Object.fromEntries(
      [...E.sigilScalingMap.entries()].map(([bonusId, cfg]) => [
        String(bonusId),
        { scale: cfg.scale, cap: cfg.cap },
      ]),
    ),
  };
  const CONCEPT_AL_GATES = [1, 15, 35, 55, 75, 100];
  const concepts = E.concepts.map((c) => ({
    id: c.id, name: c.name, description: c.description, actionId: c.actionId ?? c.id,
    upgrades: (c.upgrades ?? []).map((u, idx) => ({
      id: u.id, name: u.name, description: u.description, maxLevel: u.maxPurchases ?? u.maxLevel ?? 8,
      requiredActionLevel: u.requiredExperience ?? u.requiredActionLevel ?? u.unlockActionLevel ?? CONCEPT_AL_GATES[idx] ?? 1,
      bonusId: u.bonusId, bonusPerLevel: u.bonusValuePerLevel ?? u.bonusPerLevel ?? u.valuePerLevel ?? u.value ?? null,
      channel: u.bonusChannel ?? u.channel ?? 'multiplicative', targetSkillId: u.skillId ?? u.targetSkillId ?? null,
      stoneItemId: u.costType === 'gold' ? 831 : 830,
      epiphanyItemId: u.epiphanyCostItemId ?? null,
      baseStoneCost: safe(() => j.conceptUpgrades.getUpgradeCost(u.id), 1),
      baseEpiphanyCost: u.epiphanyCostItemId ? safe(() => j.conceptUpgrades.getEpiphanyCost(u.id), 1) : 0,
    })),
  }));
  const mercantileTree = Object.values(E.mercantileTree).sort((a, b) => a.id - b.id).map((n) => {
    const bonusValues =
      n.bonusValueByLevel ??
      (n.bonusId != null
        ? Array.from({ length: n.maxLevel }, (_, idx) => safe(() => E.mercantileValueFn(n, idx + 1), null)).filter(
            (v) => v != null,
          )
        : null);
    return {
      id: n.id, row: n.row, col: n.col, name: n.name, description: n.description,
      maxLevel: n.maxLevel, sealCostByLevel: n.sealCostByLevel, bonusId: n.bonusId ?? null,
      bonusPerLevel: n.bonusValuePerLevel ?? n.bonusPerLevel ?? n.valuePerLevel ?? null,
      bonusValues: bonusValues && bonusValues.length > 0 ? bonusValues : null,
      channel: n.bonusChannel ?? n.channel ?? null,
      targetSkillId: n.skillId ?? n.targetSkillId ?? null,
    };
  });
  const astralWeb = E.astralLayout.map((n) => {
    const d = E.astralDefs[n.id] ?? {};
    return {
      id: n.id, q: n.q, r: n.r, ring: n.ring, index: n.index, category: n.category,
      name: d.name ?? n.name, description: d.description ?? n.description, effect: d.effect ?? null,
    };
  });
  const alteredWorlds = [...E.alteredWorlds.entries()].map(([id, w]) => ({ id: Number(id), key: w.key, pairs: w.pairs, strengths: w.strengths }));
  const elixirs = Object.values(E.elixirs).map((e) => ({
    id: e.id, name: e.name, description: e.description, applicableSkillIds: e.applicableSkillIds ?? [],
    bonusType: e.bonusType, bonusValue: e.bonusValue,
  }));
  const potions = Object.entries(E.potions).map(([id, p]) => ({ id: Number(id), damageMultiplier: p.damageMultiplier, wizardCastSpeedBonus: p.wizardCastSpeedBonus ?? 0 }));
  const tonics = Object.entries(E.tonics).map(([id, t]) => ({ id: Number(id), name: t.name, effects: t.effects ?? [] }));
  const tomes = Object.values(E.tomes).map((t) => ({
    itemId: t.itemId,
    elementType: t.elementType,
    progressionRank: t.progressionRank,
    arcanePulseMultiplier: t.arcanePulseMultiplier,
    wizardSpellDamageMultiplier: t.wizardSpellDamageMultiplier,
    wizardCastRateBonus: t.wizardCastRateBonus,
    skillingBonus: t.skillingBonus
      ? {
          bonusId: t.skillingBonus.bonusId,
          skillId: t.skillingBonus.skillId ?? null,
          bonusValue: t.skillingBonus.bonusValue,
          bonusDescription: t.skillingBonus.bonusDescription ?? '',
        }
      : null,
  }));
  const vipRanks = E.vipRanks.map((v) => ({
    id: v.id,
    tier: v.tier,
    name: v.name,
    storageSlots: v.storageSlots,
    bonusFactors: v.bonusFactors ?? [],
  }));
  const guildShopRegs = new Map();
  const origGuildReg = j.guildShop.registerBonus;
  j.guildShop.registerBonus = (id, bonusId, value, isAdditive, skillId) => {
    guildShopRegs.set(id, { bonusId, bonusValue: value, isAdditive: !!isAdditive, targetSkillId: skillId ?? null });
  };
  for (const g of E.guildShop) {
    safe(() => j.guildShop.applyPurchaseEffect(g.id), null);
  }
  j.guildShop.registerBonus = origGuildReg;

  const guildShop = E.guildShop.map((g) => {
    const reg = guildShopRegs.get(g.id);
    return {
      id: g.id, name: g.name, description: g.description, cost: g.cost, maxPurchases: g.maxPurchases,
      tier: g.tier, bonusId: reg?.bonusId ?? g.bonusId ?? null, bonusValue: reg?.bonusValue ?? g.bonusValue ?? null,
      targetSkillId: reg?.targetSkillId ?? g.targetSkillId ?? null, storageSlots: g.storageSlots ?? null,
    };
  });
  const shopMaterials = E.shopMaterials.map((s) => ({ itemId: s.itemId, name: s.name, description: s.description, baseCost: s.baseCost }));
  const itemTransforms = Object.values(E.itemTransforms).map((t) => ({
    inputItemId: t.inputItemId, outputItemId: t.outputItemId, outputAmount: t.outputAmount ?? 1,
    costGold: t.cost?.gold ?? 0, costItems: t.cost?.items ?? [],
  }));
  const cauldronBuffs = Object.entries(E.cauldronBuffs).map(([element, b]) => ({ element, bonusId: b.bonusId, name: b.name, channel: b.channel, bonusScale: b.bonusScale }));
  const bonusDefs = Object.fromEntries(Object.entries(E.bonusDefs).map(([id, b]) => [id, {
    id: Number(id), name: b.name, format: b.format ?? null, isRate: !!b.isRate, isGlobal: !!b.isGlobal,
    displayAsCostMultiplier: !!b.displayAsCostMultiplier,
  }]));
  if (!bonusDefs['2253']) {
    bonusDefs['2253'] = {
      id: 2253, name: 'Elixir Yield', format: 'multiplier', isRate: false, isGlobal: true,
      displayAsCostMultiplier: false,
    };
  }

  // Post-extraction schema assertions so silent 100%-null drift cannot recur
  const assertNonEmpty = (label, arr, pred) => {
    if (!arr.some(pred)) throw new Error(`Catalog extraction assertion failed: 0 populated entries for ${label}`);
  };
  assertNonEmpty('concepts.upgrades.bonusPerLevel', concepts.flatMap((c) => c.upgrades), (u) => u.bonusPerLevel != null);
  assertNonEmpty('mercantileTree.bonusValues', mercantileTree, (n) => Array.isArray(n.bonusValues) && n.bonusValues.length > 0);
  assertNonEmpty('guildShop.bonusId', guildShop, (g) => g.bonusId != null);
  assertNonEmpty('wizardSpells.bonusId', wizardSpells, (s) => s.bonusId != null);
  assertNonEmpty('wizardSpells.additionalBonusIds', wizardSpells, (s) => s.additionalBonusIds.length > 0);
  assertNonEmpty('spirits.targetSkillId', spirits, (s) => s.targetSkillId != null);
  assertNonEmpty('sigilPassives.targetSkillId', sigilPassives, (p) => p.targetSkillId != null);
  assertNonEmpty('tomes.skillingBonus', tomes, (t) => t.skillingBonus != null);
  assertNonEmpty('locations.scavengingDropTable (standard)', locations.filter((l) => !l.isDungeon), (l) => l.scavengingDropTable.length > 0);
  assertNonEmpty('locations.scavengingDropTable (dungeons)', locations.filter((l) => l.isDungeon), (l) => l.scavengingDropTable.length > 0);
  if (Object.keys(sigilPassiveScaling.byBonusId).length === 0) {
    throw new Error('Catalog extraction assertion failed: 0 entries for sigilPassiveScaling.byBonusId');
  }

  // ---- acquisition sources for every item ----
  const sources = new Map();
  const add = (itemId, src) => {
    if (!itemId) return;
    if (!sources.has(itemId)) sources.set(itemId, []);
    const list = sources.get(itemId);
    const key = JSON.stringify(src);
    if (!list.some((x) => JSON.stringify(x) === key)) list.push(src);
  };

  for (const act of actions) {
    for (const o of act.itemOutputs) add(o.itemId, { kind: 'action', actionId: act.id, skillId: act.skillId, chance: o.chance, amount: o.amount });
    for (const f of act.failureOutputs) add(f.itemId, { kind: 'action_failure', actionId: act.id, skillId: act.skillId, chance: act.successRate != null ? Number((1 - act.successRate).toFixed(4)) : 0.5, amount: f.amount });
    if (act.chromaticRuneId) add(act.chromaticRuneId, { kind: 'chromatic_proc', actionId: act.id, skillId: 3, chance: 0.02, amount: 1 });
    for (const o of act.sigilryOutcomes ?? []) add(o.itemId, { kind: 'sigilry', actionId: act.id, skillId: 10, chance: o.chance, amount: o.amount ?? 1 });
    if (act.commoditySwaps) {
      const total = act.commoditySwaps.reduce((a, s) => a + (s.weight || 0), 0);
      for (const s of act.commoditySwaps) add(s.itemId, { kind: 'commodity_swap', actionId: act.id, skillId: 14, chance: total > 0 ? s.weight / total : 0, amount: s.amount ?? 1, minTier: s.minTier ?? 1 });
    }
  }

  const research = actions.filter((a) => a.skillId === 1).sort((a, b) => a.progressionLevel - b.progressionLevel || a.id - b.id);
  const epiphanies = [[501, 0, 0.005], [500, 1, 0.001], [502, 2, 0.0002], [503, 3, 0.00005]];
  research.forEach((act, idx) => {
    add(570, { kind: 'action', actionId: act.id, skillId: 1, chance: 0.1, amount: 1, note: 'Bonus Paper Scrap drop' });
    for (const [itemId, minIdx, chance] of epiphanies) {
      if (idx >= minIdx) add(itemId, { kind: 'epiphany', actionId: act.id, skillId: 1, chance, amount: 1 });
    }
    add(830, { kind: 'stone_seeker', actionId: act.id, skillId: 1, chance: Number(((0.01 * act.actionTimeMs) / 10000).toFixed(5)), amount: 1 });
  });

  add(562, { kind: 'ubiquitous', label: 'Any Non-Research Action', detail: 'Generated on every non-Research completion once Field Research is unlocked.', chance: 1, amount: 1 });
  add(3, { kind: 'ubiquitous', label: 'All 64 Combat Locations', detail: 'Awarded on every combat victory (x1.5 in Dungeons).', chance: 1, amount: 1 });

  for (const loc of locations) {
    for (const d of loc.dropTable) {
      add(d.itemId, { kind: 'combat_drop', locationId: loc.id, difficulty: loc.difficulty, chance: d.chance, amount: d.amount });
    }
    for (const d of loc.scavengingDropTable) {
      add(d.itemId, { kind: 'scavenging', locationId: loc.id, difficulty: loc.difficulty, chance: d.chance, amount: d.amount });
    }
    if (loc.firstTimeReward?.itemId) add(loc.firstTimeReward.itemId, { kind: 'first_victory', locationId: loc.id, difficulty: loc.difficulty, chance: 1, amount: loc.firstTimeReward.amount });
    if (loc.conqueredReward?.itemId) add(loc.conqueredReward.itemId, { kind: 'conquest_reward', locationId: loc.id, difficulty: loc.difficulty, chance: 1, amount: loc.conqueredReward.amount });
    if (loc.mysteriousArtifactId) {
      add(loc.mysteriousArtifactId, { kind: 'scavenging_artifact', locationId: loc.id, difficulty: loc.difficulty, chance: loc.artifactDropChance, amount: 1 });
      if (loc.curioId) add(loc.curioId, { kind: 'appraisal_identify', inputItemId: loc.mysteriousArtifactId, locationId: loc.id, difficulty: loc.difficulty, artifactLevel: loc.artifactLevel, chance: 0.75, amount: 1 });
      for (const u of loc.uniqueArtifactPool) add(u, { kind: 'appraisal_identify', inputItemId: loc.mysteriousArtifactId, locationId: loc.id, difficulty: loc.difficulty, artifactLevel: loc.artifactLevel, chance: 0.25 / loc.uniqueArtifactPool.length, amount: 1 });
    }
  }
  for (const a of aspects) add(a.aspectItemId, { kind: 'aspect_forge', tier: a.tier, shape: a.shape, sigils: a.sigils, dungeonDrops: a.dungeonDrops, chance: 1, amount: 1 });
  for (const s of shopMaterials) add(s.itemId, { kind: 'gold_shop', goldCost: s.baseCost, chance: 1, amount: 1, label: 'Gold Shop' });
  for (const t of itemTransforms) add(t.outputItemId, { kind: 'item_transform', inputItemId: t.inputItemId, costGold: t.costGold, costItems: t.costItems, amount: t.outputAmount, chance: 1 });

  const items = Object.values(E.items).sort((a, b) => a.id - b.id).map((it) => {
    const acquisitionSources = sources.get(it.id) ?? [];
    return {
      id: it.id, name: it.name, rarity: it.rarity ?? 'common', category: it.category ?? 'material',
      description: it.description ?? '', stackable: !!it.stackable, sellValue: it.sellValue ?? 0,
      tier: it.tier ?? null, isLegacy: acquisitionSources.length === 0, acquisitionSources,
    };
  });

  return {
    version, saveSchema: E.saveSchema ?? 17, extractedAt: new Date().toISOString(),
    skills, actions, items, locations, wizards, wizardSpells, spiritSlots, spirits,
    sigilPassives, sigilPassiveScaling, aspects, concepts, mercantileTree, astralWeb, alteredWorlds,
    elixirs, potions, tonics, tomes, vipRanks, cauldronBuffs, guildShop, shopMaterials, itemTransforms, bonusDefs,
  };
}

const args = parseArgs(process.argv);
if (!fs.existsSync(args.asar)) {
  if (args.ifAvailable) {
    console.log(`Skipping catalog ${args.check ? 'check' : 'extract'}: app.asar not found at ${args.asar}`);
    process.exit(0);
  }
  console.error(`app.asar not found at ${args.asar}`);
  process.exit(1);
}
const { version, code } = readAsar(args.asar);
const catalog = build(version, loadEngine(code));
const out = args.out ?? path.join(repoRoot, 'src', 'data', `catalog-${version}.json`);

if (args.check) {
  if (!fs.existsSync(out)) {
    console.error(`Catalog check failed: expected ${out} does not exist. Run "npm run extract:catalog".`);
    process.exit(1);
  }
  const existing = JSON.parse(fs.readFileSync(out, 'utf8'));
  const normalize = (obj) => JSON.stringify({ ...obj, extractedAt: null });
  if (normalize(catalog) !== normalize(existing)) {
    const allKeys = new Set([...Object.keys(catalog), ...Object.keys(existing)]);
    const diffKeys = [...allKeys].filter(
      (k) => k !== 'extractedAt' && JSON.stringify(catalog[k]) !== JSON.stringify(existing[k]),
    );
    console.error(
      `Catalog check failed: ${path.relative(repoRoot, out)} is out of date with scripts/extract-catalog.mjs (changed sections: ${diffKeys.join(', ')}). Run "npm run extract:catalog".`,
    );
    process.exit(1);
  }
  console.log(`Catalog check passed: v${version} matches ${path.relative(repoRoot, out)}`);
  process.exit(0);
}

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(catalog));
const legacy = catalog.items.filter((i) => i.isLegacy);
console.log(`Wrote ${out}: v${version}, ${catalog.items.length} items (${legacy.length} legacy), ${catalog.actions.length} actions, ${catalog.locations.length} locations`);
