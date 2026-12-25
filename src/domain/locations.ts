import {
	type BonusEngine,
	computeDiplomacyEnemyDpsReduction,
	computeDiplomacyEnemyHpReduction,
	createBaseBreakdown,
	getArtifactStrength,
	getBonusEngine,
	getUsableInventoryQty,
} from "./bonusEngine";
import type { Catalog } from "./catalog";
import { BONUS_IDS, ITEM_IDS, SKILL_IDS } from "./ids";
import { combineBreakdown } from "./stationBreakdown";
import type {
	BonusFactor,
	EvaluatedSave,
	LocationDef,
	LocationDropStats,
	LocationRegion,
	LocationRegionFilter,
	LocationStats,
	LocationStatus,
	LocationsFilterOptions,
	StatBreakdown,
} from "./types";

export const LOCATION_REGIONS: readonly { id: LocationRegion; label: string }[] = [
	{ id: "neutral", label: "Neutral" },
	{ id: "fire", label: "Fire" },
	{ id: "ice", label: "Ice" },
	{ id: "lightning", label: "Lightning" },
];

export const LOCATION_REGION_TABS: readonly { id: LocationRegionFilter; label: string }[] = [
	{ id: "all", label: "All Regions" },
	...LOCATION_REGIONS,
];

/** Exact combat loot normalization constants from GameRoot (Tie, $7e, qQe, lV, Md.lootRetryChance). */
export const COMBAT_DROP_NORM_MIN = 0.1;
export const COMBAT_DROP_NORM_MAX = 0.5;
export const COMBAT_DROP_NORM_FACTOR = 0.8;
export const DRAGON_SCALE_DROP_QTY_MULT = 0.75;
export const TRANSCENDENT_EYE_BASE_RETRY_CHANCE = 0.1;

export function normalizeOverflowDropChance(baseChance: number, ngPlusRank: number): number {
	if (baseChance < COMBAT_DROP_NORM_MIN && ngPlusRank < 6) return baseChance;
	return Math.max(
		COMBAT_DROP_NORM_MIN,
		Math.min(baseChance * COMBAT_DROP_NORM_FACTOR, COMBAT_DROP_NORM_MAX),
	);
}

function formatPctNote(val: number): string {
	return `${Number((val * 100).toFixed(1))}%`;
}

function computeLocationDropStats(
	entry: { itemId: number; chance: number; amount: number },
	dropChanceParts: StatBreakdown[],
	dropChanceExtra: BonusFactor[],
	dropQtyParts: StatBreakdown[],
	dropQtyExtra: BonusFactor[],
	ngPlusRank: number,
	retryChance: number,
): LocationDropStats {
	const rawChanceBd = combineBreakdown(
		"Drop Chance",
		entry.chance,
		dropChanceParts,
		dropChanceExtra,
		"percent",
	);
	const rawChance = Math.max(0, rawChanceBd.effectiveValue);

	const dragonScaleFactor: BonusFactor[] =
		entry.itemId === ITEM_IDS.DRAGON_SCALE
			? [
					{
						id: `2939:dragonScale:${entry.itemId}`,
						bonusId: BONUS_IDS.RICHER_SPOILS,
						label: "Dragon Scale Drop Penalty",
						sourceCategory: "skill",
						channel: "multiplicative",
						value: DRAGON_SCALE_DROP_QTY_MULT,
						actorScope: "all",
					},
				]
			: [];

	const preOverflowQtyBd = combineBreakdown(
		"Drop Quantity",
		entry.amount,
		dropQtyParts,
		[...dropQtyExtra, ...dragonScaleFactor],
		"flat",
	);
	const effectiveQtyMult = Math.max(0, preOverflowQtyBd.combinedMultiplier);

	const isOverflow = rawChance > COMBAT_DROP_NORM_MAX;
	const preRetryChance = isOverflow
		? normalizeOverflowDropChance(entry.chance, ngPlusRank)
		: rawChance;
	const preRetryExpectedPerVictory = Math.max(0, rawChance * entry.amount * effectiveQtyMult);
	const preRetryExpectedOnSuccess = isOverflow
		? preRetryChance > 0
			? preRetryExpectedPerVictory / preRetryChance
			: 0
		: Math.max(0, entry.amount * effectiveQtyMult);
	const overflowQtyMult = isOverflow && preRetryChance > 0 ? rawChance / preRetryChance : 1;

	let finalChance = preRetryChance;
	let finalExpectedOnSuccess = preRetryExpectedOnSuccess;
	let retryFactor: BonusFactor | null = null;

	if (retryChance > 0) {
		let zeroOnSuccessProb: number;
		if (isOverflow) {
			zeroOnSuccessProb = Math.max(0, 1 - preRetryExpectedOnSuccess);
		} else {
			const floorMult = Math.floor(effectiveQtyMult);
			const fracMult = effectiveQtyMult - floorMult;
			zeroOnSuccessProb =
				(1 - fracMult) * (Math.floor(entry.amount * floorMult) <= 0 ? 1 : 0) +
				fracMult * (Math.floor(entry.amount * (floorMult + 1)) <= 0 ? 1 : 0);
		}
		const missProb = 1 - preRetryChance * (1 - zeroOnSuccessProb);
		const retryMult = 1 + retryChance * missProb;
		finalChance = (1 - missProb) * retryMult;
		const finalExpectedPerVictory = preRetryExpectedPerVictory * retryMult;
		finalExpectedOnSuccess = finalChance > 0 ? finalExpectedPerVictory / finalChance : 0;

		if (retryMult !== 1) {
			retryFactor = {
				id: `2011:artifact:${ITEM_IDS.TRANSCENDENT_EYE}:${entry.itemId}`,
				bonusId: BONUS_IDS.COMBAT_DROP_RATE,
				label: "Transcendent Eye (Loot Retry)",
				sourceCategory: "artifact",
				channel: "multiplicative",
				value: retryMult,
				actorScope: "archmage",
			};
		}
	}

	const chanceNotes: string[] = [];
	if (isOverflow) {
		chanceNotes.push(
			`Normalized above 50% (${formatPctNote(rawChance)} → ${formatPctNote(preRetryChance)}) — ×${Number(overflowQtyMult.toFixed(2))} rolls into Drop Quantity to preserve expected loot.`,
		);
	}
	if (retryChance > 0) {
		chanceNotes.push(
			`Includes Transcendent Eye (${formatPctNote(retryChance)} retry on miss${isOverflow ? ` → ${formatPctNote(finalChance)}` : ""}).`,
		);
	}

	const chanceWithRetry = retryFactor
		? combineBreakdown(
				"Drop Chance",
				entry.chance,
				dropChanceParts,
				[...dropChanceExtra, retryFactor],
				"percent",
			)
		: rawChanceBd;

	const chance: StatBreakdown = {
		...chanceWithRetry,
		effectiveValue: finalChance,
		note: chanceNotes.length > 0 ? chanceNotes.join(" ") : undefined,
	};

	const qtyExtras: BonusFactor[] = [
		...dropQtyExtra,
		...dragonScaleFactor,
		...(isOverflow
			? [
					{
						id: `2011:overflow:${entry.itemId}`,
						bonusId: BONUS_IDS.COMBAT_DROP_RATE,
						label: "Drop Chance Normalization (>50%)",
						sourceCategory: "overflow",
						channel: "multiplicative" as const,
						value: overflowQtyMult,
						actorScope: "all" as const,
					},
				]
			: []),
	];
	const rawQuantity = combineBreakdown("Drop Quantity", entry.amount, dropQtyParts, qtyExtras, "flat");
	const qtyNote =
		isOverflow && Math.abs(finalExpectedOnSuccess - Math.round(finalExpectedOnSuccess)) > 1e-6
			? `Stochastically rolls ${Math.floor(finalExpectedOnSuccess)}–${Math.ceil(finalExpectedOnSuccess)} per drop (in-game badge shows ×${Math.max(1, Math.floor(finalExpectedOnSuccess))}).`
			: undefined;
	const quantity: StatBreakdown = {
		...rawQuantity,
		effectiveValue: finalExpectedOnSuccess,
		note: qtyNote,
	};

	return {
		itemId: entry.itemId,
		baseChance: entry.chance,
		baseAmount: entry.amount,
		chance,
		quantity,
		isOverflow,
	};
}

function toRegion(element: string): LocationRegion {
	if (element === "fire" || element === "ice" || element === "lightning") return element;
	return "neutral";
}

function getActiveTonic(catalog: Catalog, save: EvaluatedSave, engine?: BonusEngine) {
	if (save.raw.battle?.tonicToggleEnabled === false) return null;
	const tonicId = save.raw.battle?.loadout?.tonicId;
	if (tonicId == null) return null;
	const tonic = catalog.tonicById.get(tonicId);
	if (!tonic) return null;
	const ownedQty = save.inventory.get(tonic.id) ?? 0;
	const isSimulated = save.simulatedTonic === true;
	if (!isSimulated && getUsableInventoryQty(save, tonic.id) <= 0) return null;
	const alchemyStrength = engine?.getSourceStrength("alchemy") ?? 1;
	const multiplierFor = (effectType: string): number => {
		const eff = tonic.effects.find((e) => e.type === effectType);
		if (!eff || eff.value === 1) return 1;
		return 1 + (eff.value - 1) * alchemyStrength;
	};
	return {
		itemId: tonic.id,
		name: tonic.name,
		ownedQty,
		multiplierFor,
	};
}

export function getActiveTonicSummary(
	catalog: Catalog,
	save: EvaluatedSave | null,
): LocationStats["activeTonic"] {
	if (!save) return null;
	const tonic = getActiveTonic(catalog, save);
	return tonic ? { itemId: tonic.itemId, name: tonic.name, ownedQty: tonic.ownedQty } : null;
}

function makeTonicFactor(
	tonic: NonNullable<ReturnType<typeof getActiveTonic>> | null,
	effectType: string,
	bonusId: number,
): BonusFactor[] {
	if (!tonic) return [];
	const mult = tonic.multiplierFor(effectType);
	if (mult === 1) return [];
	return [
		{
			id: `${bonusId}:tonic:${tonic.itemId}`,
			bonusId,
			label: `Tonic: ${tonic.name}`,
			sourceCategory: "tonic",
			channel: "multiplicative",
			value: mult,
			actorScope: "all",
		},
	];
}

export function getLocationStatus(locationId: number, save: EvaluatedSave | null): LocationStatus {
	if (!save || save.isCodexSimulation) return locationId === 1 ? "accessible" : "locked";
	if (save.conqueredLocations.has(locationId)) return "conquered";
	if (save.accessibleLocations.has(locationId)) return "accessible";
	return "locked";
}

export function countLocationsByRegion(
	locations: readonly LocationDef[],
): Record<LocationRegionFilter, number> {
	const counts: Record<LocationRegionFilter, number> = {
		all: locations.length,
		neutral: 0,
		fire: 0,
		ice: 0,
		lightning: 0,
	};
	for (const loc of locations) {
		counts[toRegion(loc.element)] += 1;
	}
	return counts;
}

export function filterLocations(
	catalog: Catalog,
	options: LocationsFilterOptions,
	save: EvaluatedSave | null,
): LocationDef[] {
	const query = options.search.trim().toLowerCase();

	return catalog.locations.filter((loc) => {
		if (options.region !== "all" && toRegion(loc.element) !== options.region) return false;
		if (options.dungeonsOnly && !loc.isDungeon) return false;
		if (
			save !== null &&
			options.status !== "all" &&
			getLocationStatus(loc.id, save) !== options.status
		) {
			return false;
		}
		if (!query) return true;

		if (loc.name.toLowerCase().includes(query)) return true;
		if (loc.enemyName?.toLowerCase().includes(query)) return true;
		if (loc.description.toLowerCase().includes(query)) return true;

		for (const drop of loc.dropTable) {
			const item = catalog.itemById.get(drop.itemId);
			if (item && item.name.toLowerCase().includes(query)) return true;
		}
		if (loc.firstTimeReward) {
			const item = catalog.itemById.get(loc.firstTimeReward.itemId);
			if (item && item.name.toLowerCase().includes(query)) return true;
		}
		if (loc.conqueredReward) {
			const item = catalog.itemById.get(loc.conqueredReward.itemId);
			if (item && item.name.toLowerCase().includes(query)) return true;
		}
		return false;
	});
}

export interface LocationRegionGroup {
	region: LocationRegion;
	label: string;
	locations: LocationDef[];
}

export function groupLocationsByRegion(locations: readonly LocationDef[]): LocationRegionGroup[] {
	const byRegion = new Map<LocationRegion, LocationDef[]>([
		["neutral", []],
		["fire", []],
		["ice", []],
		["lightning", []],
	]);
	for (const loc of locations) {
		byRegion.get(toRegion(loc.element))?.push(loc);
	}

	const groups: LocationRegionGroup[] = [];
	for (const { id, label } of LOCATION_REGIONS) {
		const list = byRegion.get(id) ?? [];
		if (list.length === 0) continue;
		list.sort((a, b) => a.difficulty - b.difficulty || a.id - b.id);
		groups.push({ region: id, label, locations: list });
	}
	return groups;
}

const CODEX_LOCATION_KEY: object = {};
const locationStatsCache = new WeakMap<Catalog, WeakMap<object, Map<number, LocationStats>>>();

export function evaluateLocationStats(
	catalog: Catalog,
	save: EvaluatedSave | null,
	locationId: number,
): LocationStats {
	let bySave = locationStatsCache.get(catalog);
	if (!bySave) {
		bySave = new WeakMap();
		locationStatsCache.set(catalog, bySave);
	}
	const saveKey: object = save ?? CODEX_LOCATION_KEY;
	let byLoc = bySave.get(saveKey);
	if (!byLoc) {
		byLoc = new Map();
		bySave.set(saveKey, byLoc);
	}
	const cached = byLoc.get(locationId);
	if (cached) return cached;

	const computed = computeLocationStats(catalog, save, locationId);
	byLoc.set(locationId, computed);
	return computed;
}

function computeLocationStats(
	catalog: Catalog,
	save: EvaluatedSave | null,
	locationId: number,
): LocationStats {
	const loc = catalog.locationById.get(locationId);
	if (!loc) throw new Error(`Unknown locationId: ${locationId}`);

	const status = getLocationStatus(loc.id, save);
	const baseHp = loc.baseEnemyHp ?? 0;
	const baseDmg = loc.baseEnemyDmg ?? 0;
	const dungeonNote = loc.isDungeon ? "Includes ×1.5 Dungeon base bonus" : undefined;

	if (!save || save.isCodexSimulation) {
		const tonic = save ? getActiveTonic(catalog, save) : null;
		const soulExtra = makeTonicFactor(tonic, "combatSoulDrops", BONUS_IDS.SOUL_GAIN);
		const souls: StatBreakdown =
			soulExtra.length > 0
				? (() => {
						const rawSouls = combineBreakdown(
							"Souls / Victory",
							loc.rawBaseSouls,
							[],
							soulExtra,
							"flat",
							dungeonNote,
						);
						return {
							...rawSouls,
							effectiveValue: Math.max(1, Math.floor(rawSouls.effectiveValue)),
						};
					})()
				: createBaseBreakdown("Souls / Victory", loc.baseSouls, "flat", dungeonNote);

		const dropChanceExtra = makeTonicFactor(
			tonic,
			"combatDropChance",
			BONUS_IDS.COMBAT_DROP_RATE,
		);
		const dropQtyExtra = makeTonicFactor(tonic, "combatDropQuantity", BONUS_IDS.RICHER_SPOILS);

		const drops: LocationDropStats[] = loc.dropTable.map((entry) =>
			computeLocationDropStats(entry, [], dropChanceExtra, [], dropQtyExtra, 0, 0),
		);

		return {
			locationId: loc.id,
			isCodexMode: true,
			status,
			victories: 0,
			conquestRequired: loc.conquestRequired,
			conquestPercent: 0,
			diplomacyLevel: 1,
			enemyHp: createBaseBreakdown("Enemy Max HP", baseHp, "flat", dungeonNote),
			enemyDps: createBaseBreakdown("Enemy Attack DPS", baseDmg, "flat"),
			souls,
			drops,
			activeTonic: tonic
				? { itemId: tonic.itemId, name: tonic.name, ownedQty: tonic.ownedQty }
				: null,
			firstTimeReward: loc.firstTimeReward,
			firstTimeRewardClaimed: false,
			conqueredReward: loc.id === 1 ? null : loc.conqueredReward,
			conqueredRewardClaimed: false,
		};
	}

	const engine = getBonusEngine(catalog, save);
	const victories = save.locationVictories.get(loc.id) ?? 0;
	const firstTimeRewardClaimed =
		loc.firstTimeReward != null && save.claimedFirstTimeRewards.has(loc.id);
	const conqueredRewardClaimed =
		loc.id !== 1 &&
		loc.conqueredReward != null &&
		(save.claimedConqueredRewards.has(loc.id) || status === "conquered");
	const conquestPercent = Math.min(100, (victories / Math.max(1, loc.conquestRequired)) * 100);
	const diplomacyState = save.skills.get(SKILL_IDS.DIPLOMACY);
	const diplomacySkillLevel = diplomacyState?.unlocked ? diplomacyState.level : 1;
	const diplomacyLevel = save.locationLevels.get(`${SKILL_IDS.DIPLOMACY}:${loc.id}`) ?? 1;

	// Enemy Max HP: global Diplomacy skill level reduces up to 50%
	const globalHpReduction = computeDiplomacyEnemyHpReduction(save, engine);
	const hpFactors: BonusFactor[] =
		globalHpReduction > 0
			? [
					{
						id: "diplomacy:globalHp",
						bonusId: 0,
						label: `Diplomacy Lv ${diplomacySkillLevel} HP Reduction`,
						sourceCategory: "diplomacy",
						channel: "multiplicative",
						value: 1 - globalHpReduction,
						actorScope: "all",
					},
				]
			: [];
	const rawHp = combineBreakdown("Enemy Max HP", baseHp, [], hpFactors, "flat", dungeonNote);
	const enemyHp: StatBreakdown = {
		...rawHp,
		effectiveValue: Math.max(1, Math.floor(rawHp.effectiveValue)),
	};

	// Enemy Attack DPS: qp * (1 - eff(2520)) * (1 - min(0.95, aQ(locLevel) + eff(2623)))
	const dmgRed2520 = engine.evaluateGlobal(BONUS_IDS.ENEMY_DAMAGE_REDUCTION, "archmage");
	const dmgRed2623 = engine.evaluateGlobal(BONUS_IDS.DIPLOMACY_GLOBAL_DPS_RED, "archmage");
	const enemyDmgRed = Math.min(0.95, Math.max(0, dmgRed2520.effectiveValue));
	const { locDpsRed: locDipDpsRed, total: totalDipDpsRed } = computeDiplomacyEnemyDpsReduction(
		save,
		loc.id,
		engine,
	);

	const dpsFactors: BonusFactor[] = [];
	if (enemyDmgRed > 0) {
		const sources = dmgRed2520.factors.map((f) => f.label).join(", ");
		dpsFactors.push({
			id: "2520:enemyDamageReduction",
			bonusId: BONUS_IDS.ENEMY_DAMAGE_REDUCTION,
			label: sources || "Enemy Damage Reduction",
			sourceCategory: dmgRed2520.factors[0]?.sourceCategory ?? "sigil",
			channel: "multiplicative",
			value: 1 - enemyDmgRed,
			actorScope: "all",
		});
	}
	if (totalDipDpsRed > 0) {
		const parts: string[] = [];
		if (locDipDpsRed > 0) parts.push(`Diplomacy Loc Lv ${diplomacyLevel}`);
		if (dmgRed2623.factors.length > 0) {
			parts.push(...dmgRed2623.factors.map((f) => f.label));
		}
		dpsFactors.push({
			id: `2623:diplomacyDps:${loc.id}`,
			bonusId: BONUS_IDS.DIPLOMACY_GLOBAL_DPS_RED,
			label: `${parts.join(" + ")} DPS Reduction`,
			sourceCategory: "diplomacy",
			channel: "multiplicative",
			value: 1 - totalDipDpsRed,
			actorScope: "all",
		});
	}
	const rawDps = combineBreakdown("Enemy Attack DPS", baseDmg, [], dpsFactors, "flat");
	const enemyDps: StatBreakdown = {
		...rawDps,
		effectiveValue: Number(rawDps.effectiveValue.toFixed(2)),
	};

	const tonic = getActiveTonic(catalog, save, engine);

	// Souls per Victory: 2032 * (lightning ? 2912 : 1) * tonic("combatSoulDrops")
	const soulParts: StatBreakdown[] = [engine.evaluateGlobal(BONUS_IDS.SOUL_GAIN, "archmage")];
	if (toRegion(loc.element) === "lightning") {
		const lightningSouls = engine.evaluateGlobal(BONUS_IDS.LIGHTNING_SOULS, "archmage");
		if (lightningSouls.factors.length > 0) soulParts.push(lightningSouls);
	}
	const rawSouls = combineBreakdown(
		"Souls / Victory",
		loc.rawBaseSouls,
		soulParts,
		makeTonicFactor(tonic, "combatSoulDrops", BONUS_IDS.SOUL_GAIN),
		"flat",
		dungeonNote,
	);
	const souls: StatBreakdown = {
		...rawSouls,
		effectiveValue: Math.max(1, Math.floor(rawSouls.effectiveValue)),
	};

	// Drop Chance (2011 * tonic) & Drop Quantity (2939 * ice 2911 * tonic)
	const dropChanceParts: StatBreakdown[] = [
		engine.evaluateGlobal(BONUS_IDS.COMBAT_DROP_RATE, "archmage"),
	];
	const dropChanceExtra = makeTonicFactor(tonic, "combatDropChance", BONUS_IDS.COMBAT_DROP_RATE);

	const dropQtyParts: StatBreakdown[] = [
		engine.evaluateGlobal(BONUS_IDS.RICHER_SPOILS, "archmage"),
	];
	if (toRegion(loc.element) === "ice") {
		const iceSpoils = engine.evaluateGlobal(BONUS_IDS.ICE_SPOILS, "archmage");
		if (iceSpoils.factors.length > 0) dropQtyParts.push(iceSpoils);
	}
	const dropQtyExtra = makeTonicFactor(tonic, "combatDropQuantity", BONUS_IDS.RICHER_SPOILS);
	const retryChance =
		save.raw.battle?.loadout?.skillingArtifactId === ITEM_IDS.TRANSCENDENT_EYE
			? TRANSCENDENT_EYE_BASE_RETRY_CHANCE * getArtifactStrength(engine)
			: 0;

	const drops: LocationDropStats[] = loc.dropTable.map((entry) =>
		computeLocationDropStats(
			entry,
			dropChanceParts,
			dropChanceExtra,
			dropQtyParts,
			dropQtyExtra,
			save.ngPlusTier,
			retryChance,
		),
	);

	return {
		locationId: loc.id,
		isCodexMode: false,
		status,
		victories,
		conquestRequired: loc.conquestRequired,
		conquestPercent,
		diplomacyLevel,
		enemyHp,
		enemyDps,
		souls,
		drops,
		activeTonic: tonic
			? { itemId: tonic.itemId, name: tonic.name, ownedQty: tonic.ownedQty }
			: null,
		firstTimeReward: loc.firstTimeReward,
		firstTimeRewardClaimed,
		conqueredReward: loc.id === 1 ? null : loc.conqueredReward,
		conqueredRewardClaimed,
	};
}
