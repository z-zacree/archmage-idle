import {
	type BonusEngine,
	buildBonusEngine,
	createBaseBreakdown,
	getUsableInventoryQty,
} from "./bonusEngine";
import type { Catalog } from "./catalog";
import type { SavedLocationProgress } from "./saveTypes";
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

function toRegion(element: string): LocationRegion {
	if (element === "fire" || element === "ice" || element === "lightning") return element;
	return "neutral";
}

function getActiveTonic(catalog: Catalog, save: EvaluatedSave, engine?: BonusEngine) {
	if (save.raw.battle?.tonicToggleEnabled === false) return null;
	const tonicId = save.raw.battle?.loadout?.tonicId;
	if (tonicId == null) return null;
	const tonic = catalog.tonics.find((t) => t.id === tonicId);
	if (!tonic) return null;
	const ownedQty = save.inventory.get(tonic.id) ?? 0;
	if (getUsableInventoryQty(save, tonic.id) <= 0) return null;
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

function findLocationProgress(
	save: EvaluatedSave,
	locationId: number,
): SavedLocationProgress | null {
	const list = save.raw.map?.locationProgress;
	if (!Array.isArray(list)) return null;
	for (const entry of list) {
		const prog = Array.isArray(entry) ? entry[1] : entry;
		if (prog && prog.locationId === locationId) return prog;
	}
	return null;
}

function combineMultiplicative(
	label: string,
	baseValue: number,
	parts: StatBreakdown[],
	extraFactors: BonusFactor[],
	unit: StatBreakdown["unit"],
	note?: string,
): StatBreakdown {
	const factors: BonusFactor[] = [];
	let multProd = 1;
	let combined = 1;
	let addSum = 0;

	for (const part of parts) {
		for (const f of part.factors) factors.push(f);
		multProd *= part.multiplicativeProduct;
		addSum += part.additiveSum;
		combined *= part.combinedMultiplier;
	}
	for (const f of extraFactors) {
		factors.push(f);
		if (f.channel === "multiplicative") {
			multProd *= f.value;
			combined *= f.value;
		} else {
			addSum += f.value;
			combined *= 1 + f.value;
		}
	}

	return {
		label,
		baseValue,
		effectiveValue: baseValue * combined,
		multiplicativeProduct: multProd,
		additiveSum: addSum,
		combinedMultiplier: combined,
		factors,
		unit,
		note,
	};
}

export function getLocationStatus(locationId: number, save: EvaluatedSave | null): LocationStatus {
	if (!save) return locationId === 1 ? "accessible" : "locked";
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

export function evaluateLocationStats(
	catalog: Catalog,
	save: EvaluatedSave | null,
	locationId: number,
	prebuiltEngine?: BonusEngine,
): LocationStats {
	const loc = catalog.locationById.get(locationId);
	if (!loc) throw new Error(`Unknown locationId: ${locationId}`);

	const status = getLocationStatus(loc.id, save);
	const baseHp = loc.baseEnemyHp ?? 0;
	const baseDmg = loc.baseEnemyDmg ?? 0;
	const dungeonNote = loc.isDungeon ? "Includes ×1.5 Dungeon base bonus" : undefined;

	if (!save) {
		const drops: LocationDropStats[] = loc.dropTable.map((entry) => ({
			itemId: entry.itemId,
			baseChance: entry.chance,
			baseAmount: entry.amount,
			chance: createBaseBreakdown("Drop Chance", entry.chance, "percent"),
			quantity: createBaseBreakdown("Drop Quantity", entry.amount, "flat"),
			isOverflow: false,
		}));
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
			souls: createBaseBreakdown("Souls / Victory", loc.baseSouls, "flat", dungeonNote),
			drops,
			activeTonic: null,
			firstTimeReward: loc.firstTimeReward,
			firstTimeRewardClaimed: false,
			conqueredReward: loc.id === 1 ? null : loc.conqueredReward,
			conqueredRewardClaimed: false,
		};
	}

	const engine = prebuiltEngine ?? buildBonusEngine(catalog, save);
	const victories = save.locationVictories.get(loc.id) ?? 0;
	const progress = findLocationProgress(save, loc.id);
	const firstTimeRewardClaimed =
		loc.firstTimeReward != null &&
		(progress?.firstTimeRewardClaimed ?? victories >= 1);
	const conqueredRewardClaimed =
		loc.id !== 1 &&
		loc.conqueredReward != null &&
		(progress?.conqueredRewardClaimed ?? status === "conquered");
	const conquestPercent = Math.min(100, (victories / Math.max(1, loc.conquestRequired)) * 100);
	const diplomacyState = save.skills.get(16);
	const diplomacySkillLevel = diplomacyState?.unlocked ? diplomacyState.level : 1;
	const diplomacyLevel = save.locationLevels.get(`16:${loc.id}`) ?? 1;
	const diplomacyStrength = engine.getSourceStrength("diplomacy");

	// Enemy Max HP: global Diplomacy skill level reduces up to 50%
	const globalHpReduction =
		diplomacyState?.unlocked && diplomacySkillLevel > 1
			? Math.min(0.5, (diplomacySkillLevel - 1) * (0.5 / 99) * diplomacyStrength)
			: 0;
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
	const rawHp = combineMultiplicative("Enemy Max HP", baseHp, [], hpFactors, "flat", dungeonNote);
	const enemyHp: StatBreakdown = {
		...rawHp,
		effectiveValue: Math.max(1, Math.floor(rawHp.effectiveValue)),
	};

	// Enemy Attack DPS: qp * (1 - eff(2520)) * (1 - min(0.95, aQ(locLevel) + eff(2623)))
	const dmgRed2520 = engine.evaluateGlobal(2520, "archmage");
	const dmgRed2623 = engine.evaluateGlobal(2623, "archmage");
	const enemyDmgRed = Math.min(0.95, Math.max(0, dmgRed2520.effectiveValue));
	const locDipDpsRed =
		diplomacyState?.unlocked && diplomacyLevel >= 2
			? Math.min(0.5, Math.floor(diplomacyLevel / 2) * 0.01 * diplomacyStrength)
			: 0;
	const totalDipDpsRed = Math.min(0.95, locDipDpsRed + Math.max(0, dmgRed2623.effectiveValue));

	const dpsFactors: BonusFactor[] = [];
	if (enemyDmgRed > 0) {
		const sources = dmgRed2520.factors.map((f) => f.label).join(", ");
		dpsFactors.push({
			id: "2520:enemyDamageReduction",
			bonusId: 2520,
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
			bonusId: 2623,
			label: `${parts.join(" + ")} DPS Reduction`,
			sourceCategory: "diplomacy",
			channel: "multiplicative",
			value: 1 - totalDipDpsRed,
			actorScope: "all",
		});
	}
	const rawDps = combineMultiplicative("Enemy Attack DPS", baseDmg, [], dpsFactors, "flat");
	const enemyDps: StatBreakdown = {
		...rawDps,
		effectiveValue: Number(rawDps.effectiveValue.toFixed(2)),
	};

	const tonic = getActiveTonic(catalog, save, engine);

	// Souls per Victory: 2032 * (lightning ? 2912 : 1) * tonic("combatSoulDrops")
	const soulParts: StatBreakdown[] = [engine.evaluateGlobal(2032, "archmage")];
	if (toRegion(loc.element) === "lightning") {
		const lightningSouls = engine.evaluateGlobal(2912, "archmage");
		if (lightningSouls.factors.length > 0) soulParts.push(lightningSouls);
	}
	const rawSouls = combineMultiplicative(
		"Souls / Victory",
		loc.baseSouls,
		soulParts,
		makeTonicFactor(tonic, "combatSoulDrops", 2032),
		"flat",
		dungeonNote,
	);
	const souls: StatBreakdown = {
		...rawSouls,
		effectiveValue: Math.max(1, Math.floor(rawSouls.effectiveValue)),
	};

	// Drop Chance (2011 * tonic) & Drop Quantity (2939 * ice 2911 * tonic)
	const dropChanceParts: StatBreakdown[] = [engine.evaluateGlobal(2011, "archmage")];
	const dropChanceExtra = makeTonicFactor(tonic, "combatDropChance", 2011);

	const dropQtyParts: StatBreakdown[] = [engine.evaluateGlobal(2939, "archmage")];
	if (toRegion(loc.element) === "ice") {
		const iceSpoils = engine.evaluateGlobal(2911, "archmage");
		if (iceSpoils.factors.length > 0) dropQtyParts.push(iceSpoils);
	}
	const dropQtyExtra = makeTonicFactor(tonic, "combatDropQuantity", 2939);

	const drops: LocationDropStats[] = loc.dropTable.map((entry) => {
		const rawChanceBd = combineMultiplicative(
			"Drop Chance",
			entry.chance,
			dropChanceParts,
			dropChanceExtra,
			"percent",
		);
		const isOverflow = rawChanceBd.effectiveValue > 1;
		const overflowMult = isOverflow ? rawChanceBd.effectiveValue : 1;
		const chance: StatBreakdown = isOverflow
			? {
					...rawChanceBd,
					effectiveValue: 1,
					note: `Capped at 100% — excess ×${overflowMult.toFixed(2)} rolls into Drop Quantity`,
				}
			: rawChanceBd;

		const qtyExtras = isOverflow
			? [
					...dropQtyExtra,
					{
						id: `2011:overflow:${entry.itemId}`,
						bonusId: 2011,
						label: "Drop Chance Overflow (>100%)",
						sourceCategory: "overflow",
						channel: "multiplicative" as const,
						value: overflowMult,
						actorScope: "all" as const,
					},
				]
			: dropQtyExtra;

		const quantity = combineMultiplicative(
			"Drop Quantity",
			entry.amount,
			dropQtyParts,
			qtyExtras,
			"flat",
		);

		return {
			itemId: entry.itemId,
			baseChance: entry.chance,
			baseAmount: entry.amount,
			chance,
			quantity,
			isOverflow,
		};
	});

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
