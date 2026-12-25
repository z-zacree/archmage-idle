import { describe, expect, it } from "vitest";
import { getCatalog } from "./catalog";
import {
	countLocationsByRegion,
	evaluateLocationStats,
	filterLocations,
	groupLocationsByRegion,
	normalizeOverflowDropChance,
} from "./locations";
import type { DecodedSave } from "./saveTypes";
import { createCompanionSession, encodeSaveString } from "./session";
import { createMemoryStorage, makeSave as makeBaseSave } from "./testHelpers";

function makeSave(overrides: Partial<DecodedSave> = {}): DecodedSave {
	return makeBaseSave({
		timestamp: 1765020000000,
		player: { gold: 50000, guildMarks: 25 },
		...overrides,
	});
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
		// Verdant Clearing base 100% x1 normalizes above 50% to 50% x2 in-game (preserving expected 1.0/kill)
		expect(clearing.drops[0].baseChance).toBe(1);
		expect(clearing.drops[0].baseAmount).toBe(1);
		expect(clearing.drops[0].isOverflow).toBe(true);
		expect(clearing.drops[0].chance.effectiveValue).toBeCloseTo(0.5, 6);
		expect(clearing.drops[0].quantity.effectiveValue).toBeCloseTo(2, 6);

		// Ember Fields base 50% x2 is at (not above) the 50% threshold -> not normalized
		const emberCodex = session.evaluate((c, s) => evaluateLocationStats(c, s, 100));
		expect(emberCodex.drops[0].isOverflow).toBe(false);
		expect(emberCodex.drops[0].chance.effectiveValue).toBeCloseTo(0.5, 6);
		expect(emberCodex.drops[0].quantity.effectiveValue).toBeCloseTo(2, 6);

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

		// 3. Drop-chance normalization (>50%) on Verdant Clearing (base chance 1.0 * 1.65 = 1.65):
		// Normalizes chance to min(1.0 * 0.8, 0.5) = 0.5 (50%) and rolls (1.65 / 0.5) = x3.3 into quantity!
		const clearing = session.evaluate((c, s) => evaluateLocationStats(c, s, 1));
		expect(clearing.status).toBe("conquered");
		expect(clearing.drops[0].isOverflow).toBe(true);
		expect(clearing.drops[0].chance.effectiveValue).toBeCloseTo(0.5, 6);
		expect(clearing.drops[0].quantity.effectiveValue).toBeCloseTo(
			1 * 1.1 * 1.75 * (1.65 / 0.5),
			4,
		);
		// Expected items per victory is strictly preserved: chance * qty === rawChance * baseAmount * qtyMult
		expect(
			clearing.drops[0].chance.effectiveValue * clearing.drops[0].quantity.effectiveValue,
		).toBeCloseTo(1.65 * 1 * 1.1 * 1.75, 5);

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

	it("matches in-game >50% combat drop normalization, Dragon Scale x0.75 penalty, NG+6 floor, and Transcendent Eye retry", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		// 1. Ember Fields (loc 100) with x1.875 drop chance (Concept 3033 Lv 5 = x1.25 * Quickening Tonic x1.5)
		// and x1.75 drop quantity (Quickening Tonic): matches in-game 40% x8, 32% x4, 24% x4, 24% x4!
		session.importSave(
			encodeSaveString(
				makeSave({
					conceptUpgrades: {
						upgrades: {
							"3033": 5, // Treasure Sense Lv 5 -> x1.25 Combat Drop Rate (2011)
						},
					},
					inventory: {
						items: [[775, 10]], // Quickening Tonic: x1.5 Drop Chance, x1.75 Drop Qty
					},
					battle: {
						loadout: {
							tonicId: 775,
						},
					},
				}),
			),
		);

		const ember = session.evaluate((c, s) => evaluateLocationStats(c, s, 100));
		const byItem = new Map(ember.drops.map((d) => [d.itemId, d]));

		// Minor Fire Essence (310): base 50% x2 -> raw 93.75% > 50% -> normalized 40%, qty 8.203125 (in-game floor x8)
		const fireEssence = byItem.get(310)!;
		expect(fireEssence.isOverflow).toBe(true);
		expect(fireEssence.chance.effectiveValue).toBeCloseTo(0.4, 6);
		expect(fireEssence.quantity.effectiveValue).toBeCloseTo((0.5 * 1.875 * 2 * 1.75) / 0.4, 6);
		expect(Math.floor(fireEssence.quantity.effectiveValue)).toBe(8);

		// Copper Ore (300): base 40% x1 -> raw 75% > 50% -> normalized 32%, qty 4.1015625 (in-game floor x4)
		const copperOre = byItem.get(300)!;
		expect(copperOre.isOverflow).toBe(true);
		expect(copperOre.chance.effectiveValue).toBeCloseTo(0.32, 6);
		expect(copperOre.quantity.effectiveValue).toBeCloseTo((0.4 * 1.875 * 1 * 1.75) / 0.32, 6);
		expect(Math.floor(copperOre.quantity.effectiveValue)).toBe(4);

		// Bones (371) & Ash Pile (10100): base 30% x1 -> raw 56.25% > 50% -> normalized 24%, qty 4.1015625 (in-game floor x4)
		for (const itemId of [371, 10100]) {
			const drop = byItem.get(itemId)!;
			expect(drop.isOverflow).toBe(true);
			expect(drop.chance.effectiveValue).toBeCloseTo(0.24, 6);
			expect(drop.quantity.effectiveValue).toBeCloseTo((0.3 * 1.875 * 1 * 1.75) / 0.24, 6);
			expect(Math.floor(drop.quantity.effectiveValue)).toBe(4);
		}

		// 2. Low baseChance (<10%) normalization keeps baseChance below NG+6, floors at 10% at NG+6+
		expect(normalizeOverflowDropChance(0.05, 0)).toBeCloseTo(0.05, 6);
		expect(normalizeOverflowDropChance(0.05, 5)).toBeCloseTo(0.05, 6);
		expect(normalizeOverflowDropChance(0.05, 6)).toBeCloseTo(0.1, 6);
		expect(normalizeOverflowDropChance(0.11, 0)).toBeCloseTo(0.1, 6);
		expect(normalizeOverflowDropChance(0.8, 0)).toBeCloseTo(0.5, 6);

		// 3. Dragon Scale (381) applies x0.75 drop quantity multiplier (lV)
		// Hellfire Ridge (113): base 100% x2 Dragon Scale -> at 1x bonuses: 50% chance, qty = 2 * 0.75 * (1 / 0.5) = 3.0
		const hellfireCodex = evaluateLocationStats(catalog, null, 113);
		const dragonScaleHellfire = hellfireCodex.drops.find((d) => d.itemId === 381)!;
		expect(dragonScaleHellfire.isOverflow).toBe(true);
		expect(dragonScaleHellfire.chance.effectiveValue).toBeCloseTo(0.5, 6);
		expect(dragonScaleHellfire.quantity.effectiveValue).toBeCloseTo(3, 6);

		// Blazing Cliffs (110): base ~27.6% x1 Dragon Scale -> non-overflow, qty = 0.75
		const blazingCodex = evaluateLocationStats(catalog, null, 110);
		const dragonScaleBlazing = blazingCodex.drops.find((d) => d.itemId === 381)!;
		expect(dragonScaleBlazing.isOverflow).toBe(false);
		expect(dragonScaleBlazing.quantity.effectiveValue).toBeCloseTo(0.75, 6);

		// 4. Transcendent Eye (1220) loot retry + Empowered Artifacts (61040: x1.2 on 2942) -> 12% retry on miss
		session.importSave(
			encodeSaveString(
				makeSave({
					timestamp: 1765020120000,
					worldEngine: {
						allocated: [61040], // Empowered Artifacts: x1.2 Skilling Artifact Strength (2942)
					},
					inventory: {
						items: [[1220, 1]],
					},
					battle: {
						loadout: {
							skillingArtifactId: 1220, // Transcendent Eye: 10% base * 1.2 = 12% loot retry
						},
					},
				}),
			),
		);

		// Ember Fields Minor Fire Essence (base 50% x2, non-overflow, qtyMult 1 -> zeroOnSuccessProb = 0):
		// missProb = 0.5, retryMult = 1 + 0.12 * 0.5 = 1.06 -> chance = 0.5 * 1.06 = 0.53, qty = 2
		const emberRetry = session.evaluate((c, s) => evaluateLocationStats(c, s, 100));
		const fireEssenceRetry = emberRetry.drops.find((d) => d.itemId === 310)!;
		expect(fireEssenceRetry.isOverflow).toBe(false);
		expect(fireEssenceRetry.chance.effectiveValue).toBeCloseTo(0.53, 6);
		expect(fireEssenceRetry.quantity.effectiveValue).toBeCloseTo(2, 6);
		expect(fireEssenceRetry.chance.factors.some((f) => f.sourceCategory === "artifact")).toBe(
			true,
		);

		// Blazing Cliffs Dragon Scale (baseChance p, amount 1, qtyMult 0.75 -> zeroOnSuccessProb = 0.25):
		// missProb = 1 - p * 0.75, retryMult = 1 + 0.12 * missProb
		// finalChance = (p * 0.75) * retryMult, finalQty = 1.0
		const blazingRetry = session.evaluate((c, s) => evaluateLocationStats(c, s, 110));
		const dsRetry = blazingRetry.drops.find((d) => d.itemId === 381)!;
		const p = dsRetry.baseChance;
		const missProb = 1 - p * 0.75;
		const retryMult = 1 + 0.12 * missProb;
		expect(dsRetry.chance.effectiveValue).toBeCloseTo(p * 0.75 * retryMult, 6);
		expect(dsRetry.quantity.effectiveValue).toBeCloseTo(1, 6);
	});
});
