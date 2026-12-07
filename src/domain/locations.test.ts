import { describe, expect, it } from "vitest";
import { getCatalog } from "./catalog";
import {
	countLocationsByRegion,
	evaluateLocationStats,
	filterLocations,
	groupLocationsByRegion,
} from "./locations";
import type { DecodedSave } from "./saveTypes";
import {
	createCompanionSession,
	encodeSaveString,
	type StorageAdapter,
} from "./session";

function createMemoryStorage(): StorageAdapter {
	const store = new Map<string, string>();
	return {
		getItem: (k) => store.get(k) ?? null,
		setItem: (k, v) => {
			store.set(k, v);
		},
		removeItem: (k) => {
			store.delete(k);
		},
	};
}

function makeSave(overrides: Partial<DecodedSave> = {}): DecodedSave {
	return {
		version: 17,
		gameVersion: "3.0.10",
		timestamp: 1765020000000,
		activeGameMode: "standard",
		player: { gold: 50000, guildMarks: 25 },
		...overrides,
	};
}

describe("Locations & Drop Tables (#19)", () => {
	const catalog = getCatalog();

	it("groups all 64 locations and 15 dungeons cleanly by region sorted by difficulty", () => {
		const counts = countLocationsByRegion(catalog.locations);
		expect(counts).toEqual({
			all: 64,
			neutral: 1,
			fire: 21,
			ice: 21,
			lightning: 21,
		});

		const groups = groupLocationsByRegion(catalog.locations);
		expect(groups.map((g) => g.region)).toEqual(["neutral", "fire", "ice", "lightning"]);
		expect(groups.flatMap((g) => g.locations)).toHaveLength(64);
		expect(catalog.locations.filter((l) => l.isDungeon)).toHaveLength(15);

		// Each region is sorted ascending by difficulty
		for (const group of groups) {
			for (let i = 1; i < group.locations.length; i++) {
				expect(group.locations[i].difficulty).toBeGreaterThanOrEqual(
					group.locations[i - 1].difficulty,
				);
			}
		}
	});

	it("filters by region, dungeonsOnly, status (conquered/accessible/locked), and location or dropped-item search", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);
		const active = session.importSave(
			encodeSaveString(
				makeSave({
					map: {
						currentLocationId: 100,
						locationProgress: [
							{ locationId: 1, victories: 10, conquered: true },
							{ locationId: 100, victories: 12, conquered: false },
						],
					},
				}),
			),
		);

		// Dungeons only across all regions -> 15 dungeons
		const allDungeons = filterLocations(
			catalog,
			{ region: "all", dungeonsOnly: true, status: "all", search: "" },
			active,
		);
		expect(allDungeons).toHaveLength(15);

		// Fire dungeons -> 5
		const fireDungeons = filterLocations(
			catalog,
			{ region: "fire", dungeonsOnly: true, status: "all", search: "" },
			active,
		);
		expect(fireDungeons).toHaveLength(5);
		expect(fireDungeons[0].id).toBe(104);

		// Status filters: loc 1 conquered; neighbors 100, 200, 300 accessible (not conquered); remaining 60 locked
		const conquered = filterLocations(
			catalog,
			{ region: "all", dungeonsOnly: false, status: "conquered", search: "" },
			active,
		);
		expect(conquered.map((l) => l.id)).toEqual([1]);

		const accessible = filterLocations(
			catalog,
			{ region: "all", dungeonsOnly: false, status: "accessible", search: "" },
			active,
		);
		expect(accessible.map((l) => l.id).sort((a, b) => a - b)).toEqual([100, 200, 300]);

		const locked = filterLocations(
			catalog,
			{ region: "all", dungeonsOnly: false, status: "locked", search: "" },
			active,
		);
		expect(locked).toHaveLength(60);

		// Search by dropped Item name ("Ember Shard", item 1300) matches Molten Cavern (104)
		const byDroppedItem = filterLocations(
			catalog,
			{ region: "all", dungeonsOnly: false, status: "all", search: "ember shard" },
			active,
		);
		expect(byDroppedItem.some((l) => l.id === 104)).toBe(true);

		// Search by enemy name ("Cavern Lord") matches Molten Cavern (104)
		const byEnemy = filterLocations(
			catalog,
			{ region: "all", dungeonsOnly: false, status: "all", search: "cavern lord" },
			active,
		);
		expect(byEnemy.map((l) => l.id)).toEqual([104]);
	});

	it("returns pure Codex Base Values when no save is loaded", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);
		const clearing = session.evaluate((c, s) => evaluateLocationStats(c, s, 1));
		expect(clearing.isCodexMode).toBe(true);
		expect(clearing.status).toBe("accessible");
		expect(clearing.victories).toBe(0);
		expect(clearing.conquestRequired).toBe(10);
		expect(clearing.enemyHp.effectiveValue).toBe(10);
		expect(clearing.enemyDps.effectiveValue).toBe(1);
		expect(clearing.souls.effectiveValue).toBe(13);
		expect(clearing.drops).toHaveLength(1);
		expect(clearing.drops[0].chance.effectiveValue).toBe(1);
		expect(clearing.drops[0].quantity.effectiveValue).toBe(1);

		const molten = session.evaluate((c, s) => evaluateLocationStats(c, s, 104));
		expect(molten.status).toBe("locked");
		expect(molten.souls.effectiveValue).toBe(28);
		expect(molten.enemyHp.effectiveValue).toBe(1951);
		expect(molten.drops.some((d) => d.itemId === 1300)).toBe(true);
	});

	it("evaluates live Effective Value drop chance, drop quantity, Souls, Tonic, elemental Astral nodes, and Diplomacy HP/DPS reductions via Companion Session", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		// Build a save with:
		// - Diplomacy unlocked with location 204 at Diplomacy level 20 (10% DPS reduction -> floor(20/2)*0.01)
		// - Active Tonic 775 (Quickening Tonic: x2.0 Souls, x1.5 Drop Chance, x1.75 Drop Qty) with qty 10
		// - Astral Web: 61061 (Ice Spoils x1.25 qty), 61062 (Lightning Souls x1.1), 61064 (Richer Spoils x1.1 qty)
		// - Concepts: 3033 Treasure Sense Lv 2 (x1.10 Combat Drop Rate on 2011) & 3020 Soul Siphon Lv 2 (x1.10 Souls on 2032)
		// - Sigil 1060 (Neutral Damping): +5% Enemy Damage Reduction (2520) & x1.07 Souls (2032)
		const diplomacyLocs = catalog.locations.map((l) => ({
			skillId: 16,
			locationId: l.id,
			actionLevel: l.id === 204 ? 20 : 10,
			experience: 0,
		}));

		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 16] },
					xp: {
						locationExperience: diplomacyLocs,
					},
					map: {
						currentLocationId: 104,
						locationProgress: [
							{
								locationId: 1,
								victories: 10,
								conquered: true,
								firstTimeRewardClaimed: true,
								conqueredRewardClaimed: false,
							},
							{ locationId: 104, victories: 30, conquered: false },
							{
								locationId: 204,
								victories: 5,
								conquered: false,
								firstTimeRewardClaimed: true,
								conqueredRewardClaimed: false,
							},
							{
								locationId: 304,
								victories: 75,
								conquered: true,
								firstTimeRewardClaimed: true,
								conqueredRewardClaimed: true,
							},
						],
					},
					conceptUpgrades: {
						upgrades: {
							"3033": 2, // x1.10 Combat Drop Rate (2011)
							"3020": 2, // x1.10 Souls from Combat (2032)
						},
					},
					worldEngine: {
						allocated: [61061, 61062, 61064],
					},
					inventory: {
						items: [
							[775, 10], // Quickening Tonic
							[1060, 1], // Sigil of Neutral Damping (+5% Enemy Dmg Red, x1.07 Souls)
						],
					},
					battle: {
						loadout: {
							tonicId: 775,
						},
					},
				}),
			),
		);

		// 1. Ice Dungeon (204 Crystal Caves): Ice Spoils (x1.25) + Richer Spoils (x1.1) + Quickening Tonic (x1.75 qty, x1.5 chance, x2.0 souls)
		// Plus Diplomacy loc Lv 20 (-10% DPS) & Sigil 1060 (-5% Enemy Dmg) -> base * 0.95 * 0.90!
		const crystal = session.evaluate((c, s) => evaluateLocationStats(c, s, 204));
		expect(crystal.isCodexMode).toBe(false);
		expect(crystal.victories).toBe(5);
		expect(crystal.activeTonic?.itemId).toBe(775);
		expect(crystal.diplomacyLevel).toBe(20);

		const rawCrystal = catalog.locationById.get(204)!;
		// Diplomacy global skill level (> Lv 10) reduces Enemy Max HP across all locations
		expect(crystal.enemyHp.effectiveValue).toBeLessThan(rawCrystal.baseEnemyHp ?? 0);
		expect(crystal.enemyHp.factors[0]?.sourceCategory).toBe("diplomacy");
		// Enemy DPS = base * (1 - 0.047 scaled Zee Sigil 1060 on 2520) * (1 - (0.10 locDip + 0.10 Diplomacy Lv 10 milestone 2623))
		expect(crystal.enemyDps.effectiveValue).toBeCloseTo(
			(rawCrystal.baseEnemyDmg ?? 0) * (1 - 0.094 * 0.5) * 0.8,
			2,
		);
		expect(crystal.firstTimeRewardClaimed).toBe(true);
		expect(crystal.conqueredRewardClaimed).toBe(false);

		// Drop chance multiplier = 1.10 (Concept 3033) * 1.5 (Tonic) = 1.65
		// Drop qty multiplier = 1.1 (Richer Spoils) * 1.25 (Ice Spoils) * 1.75 (Tonic) = 2.40625
		const firstDrop = crystal.drops[0];
		expect(firstDrop.chance.effectiveValue).toBeCloseTo(
			Math.min(1, firstDrop.baseChance * 1.1 * 1.5),
			5,
		);
		expect(firstDrop.quantity.effectiveValue).toBeCloseTo(
			firstDrop.baseAmount * 1.1 * 1.25 * 1.75,
			4,
		);
		expect(firstDrop.chance.factors.some((f) => f.sourceCategory === "tonic")).toBe(true);
		expect(firstDrop.quantity.factors.some((f) => f.id === "2911:astral:61061")).toBe(true);

		// 2. Lightning Dungeon (304 Thunder Hollow): Lightning Souls (x1.1) * Concept 3020 (x1.1) * Sigil 1060 scaled (1 + 0.07*0.15 = 1.0105) * Tonic (x2.0)
		// Uses unfloored rawBaseSouls before final Math.floor to avoid Dungeon off-by-1 drift.
		const thunder = session.evaluate((c, s) => evaluateLocationStats(c, s, 304));
		expect(thunder.status).toBe("conquered");
		const rawThunder = catalog.locationById.get(304)!;
		expect(thunder.souls.effectiveValue).toBe(
			Math.floor(rawThunder.rawBaseSouls * 1.1 * (1 + 0.07 * 0.15) * 1.1 * 2.0),
		);
		expect(thunder.souls.factors.some((f) => f.id === "2912:astral:61062")).toBe(true);
		expect(thunder.drops[0].quantity.factors.some((f) => f.id === "2911:astral:61061")).toBe(
			false,
		);

		// 3. Drop-chance overflow (>100%) on Verdant Clearing (base chance 1.0 * 1.65 = 1.65):
		// Caps chance at 1.0 (100%) and rolls the x1.65 excess into effective quantity!
		const clearing = session.evaluate((c, s) => evaluateLocationStats(c, s, 1));
		expect(clearing.status).toBe("conquered");
		expect(clearing.drops[0].isOverflow).toBe(true);
		expect(clearing.drops[0].chance.effectiveValue).toBe(1);
		expect(clearing.drops[0].quantity.effectiveValue).toBeCloseTo(1 * 1.1 * 1.75 * 1.65, 4);

		// Verify pure evaluateLocationStats matches session.getLocationStats and respects tonicToggleEnabled === false
		const direct = evaluateLocationStats(catalog, session.getActiveSave(), 304);
		expect(direct.souls.effectiveValue).toBe(thunder.souls.effectiveValue);
		expect(thunder.conqueredRewardClaimed).toBe(true);

		session.importSave(
			encodeSaveString(
				makeSave({
					timestamp: 1765020060000,
					inventory: { items: [[775, 10]] },
					battle: { tonicToggleEnabled: false, loadout: { tonicId: 775 } },
				}),
			),
		);
		const tonicDisabled = session.evaluate((c, s) => evaluateLocationStats(c, s, 304));
		expect(tonicDisabled.activeTonic).toBeNull();
		expect(tonicDisabled.souls.effectiveValue).toBe(rawThunder.baseSouls);
	});
});
