import { describe, expect, it } from "vitest";
import { getCatalog } from "./catalog";
import {
	evaluateAppraisalData,
	evaluateDiplomacyData,
	evaluateMercantileData,
	evaluateScavengingData,
} from "./skills";
import type { DecodedSave } from "./saveTypes";
import { createCompanionSession, encodeSaveString } from "./session";
import { createMemoryStorage, makeSave as makeBaseSave } from "./testHelpers";

function makeSave(overrides: Partial<DecodedSave> = {}): DecodedSave {
	return makeBaseSave({
		timestamp: 1765040000000,
		player: { gold: 2_000_000, guildMarks: 60 },
		...overrides,
	});
}

describe("Specialized Skills #21 (Appraisal, Mercantile, Scavenging, Diplomacy) via Companion Session", () => {
	const catalog = getCatalog();

	it("evaluates Appraisal 11 Study actions (including Curio Study 2915 & Sage's Monocle 1212), Outcome Threshold 2700, and 64 Identify Mysterious Artifacts", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		const codexApp = session.evaluate(evaluateAppraisalData);
		expect(codexApp.isCodexMode).toBe(true);
		expect(codexApp.studyActions).toHaveLength(11);
		expect(codexApp.identifyAction.id).toBe(1101);
		expect(codexApp.artifacts).toHaveLength(64);
		expect(codexApp.secondOutcomeThreshold).toBe(5);
		expect(codexApp.studyActions[0].candidateItemIds.length).toBeGreaterThan(5);

		// Save-loaded: Appraisal Lv >= 15, Astral Web 61017 (-1 outcome threshold), 61020 (Curio Study x1.1),
		// 61040 (Empowered Artifacts x1.2), Sage's Monocle (1212 -> +25% * 1.2 = +30% Curio Study XP)
		const appActs = catalog.actions.filter((a) => a.skillId === 13);
		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 13] },
					actionUnlock: { unlockedActions: appActs.map((a) => a.id) },
					xp: {
						actionExperience: appActs.map((a) => ({
							actionId: a.id,
							actionLevel: 25,
							experience: 0,
						})),
					},
					worldEngine: { allocated: [61017, 61020, 61040] },
					battle: { loadout: { skillingArtifactId: 1212 } },
					inventory: { items: [[20001, 4]] },
				}),
			),
		);

		const app = session.evaluate(evaluateAppraisalData);
		expect(app.isCodexMode).toBe(false);
		expect(app.appraisalSkillLevel).toBeGreaterThanOrEqual(15);
		expect(app.secondOutcomeThreshold).toBe(4); // 5 - 1 from 61017
		expect(app.curioStudyXpBonus.effectiveValue).toBeCloseTo(1.1, 5);
		expect(app.sagesMonocleActive).toBe(true);
		expect(app.sagesMonocleXpBonus).toBeCloseTo(0.25 * 1.2, 5);

		const studyArtifacts = app.studyActions.find((s) => s.action.id === 1110)!;
		expect(studyArtifacts.isCurioStudy).toBe(true);
		expect(studyArtifacts.stats.xp.factors.some((f) => f.bonusId === 2915)).toBe(true);
		expect(
			studyArtifacts.stats.xp.factors.some((f) => f.id === "appraisal:sagesMonocle:1110"),
		).toBe(true);

		const clearingArt = app.artifacts.find((a) => a.locationId === 1)!;
		expect(clearingArt.unlocked).toBe(true);
		expect(clearingArt.ownedArtifactQty).toBe(4);
		expect(clearingArt.curioId).toBe(21001);
		expect(clearingArt.uniqueArtifactPool.length).toBeGreaterThan(0);
	});

	it("evaluates Mercantile 10 Funding actions (4 bands, Seal output, Commodity Swaps, 2876 Qty, Node 6 tiers) & 32-node Tree with adjacency & effects", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		const codexMerc = session.evaluate(evaluateMercantileData);
		expect(codexMerc.fundingActions).toHaveLength(10);
		expect(codexMerc.treeNodes).toHaveLength(32);
		expect(codexMerc.fundingActions[0].bands).toHaveLength(4);
		expect(codexMerc.fundingActions[0].commoditySwaps.length).toBe(4);
		expect(codexMerc.rowLevelGates).toEqual([1, 10, 20, 35, 50, 65, 80, 95]);

		// Verify Node 6 swap tier progression: Node 4 Lv 1 + Node 6 Lv 1 -> Tier 2, +10% swap chance
		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 14] },
					mercantile: { purchasedNodes: { "4": 1, "6": 1 } },
				}),
			),
		);
		const midMerc = session.evaluate(evaluateMercantileData);
		expect(midMerc.commoditySwapMaxTier).toBe(2);
		expect(midMerc.commoditySwapChance).toBeCloseTo(0.1, 5);

		// Verify Node 6 Lv 4 without Node 4 gives 0% chance & Tier 0
		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 14] },
					mercantile: { purchasedNodes: { "6": 4 } },
				}),
			),
		);
		const gatedMerc = session.evaluate(evaluateMercantileData);
		expect(gatedMerc.commoditySwapMaxTier).toBe(0);
		expect(gatedMerc.commoditySwapChance).toBe(0);

		// Full save: AL 55 (band 2: AL 50+), Mercantile Lv >= 10 (unlocks Row 2 when orthogonal Row 1 neighbor >= Lv 2),
		// Node 1 Lv 2 (unlocks Row 2 Col 1 Node 5), Node 4 Lv 4 + Node 6 Lv 4 (50% swap, T4),
		// Astral Web 61059 (2876 Double Commodity Receipts x2)
		const mercActs = catalog.actions.filter((a) => a.skillId === 14 && !a.hiddenFromActionLists);
		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 14] },
					actionUnlock: { unlockedActions: mercActs.map((a) => a.id) },
					xp: {
						actionExperience: mercActs.map((a) => ({
							actionId: a.id,
							actionLevel: a.id === 970 ? 55 : 20,
							experience: 0,
						})),
					},
					mercantile: {
						purchasedNodes: { "1": 2, "4": 4, "6": 4 },
					},
					worldEngine: { allocated: [61059] },
					inventory: { items: [[1351, 500]] },
				}),
			),
		);

		const merc = session.evaluate(evaluateMercantileData);
		expect(merc.ownedMerchantSeals).toBe(500);
		expect(merc.commoditySwapChance).toBeCloseTo(0.5, 5);
		expect(merc.commoditySwapMaxTier).toBe(4);
		expect(merc.commoditySwapQty.effectiveValue).toBeCloseTo(2, 5);

		const fundRes = merc.fundingActions.find((f) => f.action.id === 970)!;
		expect(fundRes.activeBandIndex).toBe(2); // AL 55 -> AL 50+ band
		expect(fundRes.sealOutput.effectiveValue).toBeGreaterThanOrEqual(
			Math.max(1, merc.mercantileSkillLevel),
		);
		// Commodity Swap effectiveAmount is doubled by 61059 (2876)
		expect(fundRes.commoditySwaps[0].effectiveAmount).toBe(
			fundRes.commoditySwaps[0].baseAmount * 2,
		);

		const node1 = merc.treeNodes.find((n) => n.id === 1)!;
		expect(node1.rank).toBe(2);
		expect(node1.unlocked).toBe(true);
		expect(node1.activeEffectLabel).toBe("×1.049");
		expect(node1.maxEffectLabel).toBe("×1.1");
		expect(node1.nextSealCost).toBe(node1.sealCostByLevel[2]);

		// Row 2 Col 1 (Node 5) is orthogonally adjacent to Row 1 Col 1 (Node 1, Lv 2) -> unlocked!
		const node5 = merc.treeNodes.find((n) => n.id === 5)!;
		expect(node5.unlocked).toBe(true);
		// Row 2 Col 3 (Node 7) has no adjacent Lv >= 2 neighbor (Node 3 is Lv 0, Node 6 is Col 2 Lv 4! Wait: 6 IS adjacent to 7!)
		// Row 3 Col 1 (Node 9) requires Lv 20 AND adjacent Lv >= 2 (Node 5 is Lv 0) -> locked!
		const node9 = merc.treeNodes.find((n) => n.id === 9)!;
		expect(node9.unlocked).toBe(false);
	});

	it("evaluates Scavenging drop tables, Dungeon drops, rate/output damping, stockpile penalties, adjacent searches, and Lens of Fortune", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		// Conquered loc 1 (Verdant Clearing, Lv 100), loc 100 (Ember Fields, Lv 30),
		// loc 104 (Molten Cavern Dungeon), and loc 110 (Blazing Cliffs, Lv 87)
		// Astral Web: 61032 (2601 Material Qty x1.1), 61036 (2922 Neighboring Relics x1.25),
		// 61040 (2942 Empowered Artifacts x1.2), 61046 (2917 Artifact Stockpiles +10 -> allowance 11)
		// Lens of Fortune (1215) equipped -> 15% * 1.2 = 18% extra roll per conquered adjacent Location
		// Inventory: 13 copies of Clearing artifact (20001 -> 2 over cap 11 -> 0.9^2 penalty),
		//            14 copies of Ember Fields artifact (20100 -> 3 over cap 11 -> 0.9^3 penalty),
		//            11 copies of Blazing Cliffs artifact (20110 -> at cap 11 -> NO penalty)
		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 12] },
					map: {
						locationProgress: [
							{ locationId: 1, victories: 10, conquered: true },
							{ locationId: 100, victories: 51, conquered: true },
							{ locationId: 104, victories: 69, conquered: true },
							{ locationId: 110, victories: 100, conquered: true },
						],
					},
					xp: {
						locationExperience: [
							{ skillId: 12, locationId: 1, actionLevel: 100, experience: 0 },
							{ skillId: 12, locationId: 100, actionLevel: 30, experience: 0 },
							{ skillId: 12, locationId: 110, actionLevel: 87, experience: 0 },
						],
					},
					guildShop: { purchases: { "22": 2 } },
					worldEngine: { allocated: [61032, 61036, 61040, 61046] },
					battle: { loadout: { skillingArtifactId: 1215 } },
					inventory: {
						items: [
							[20001, 13],
							[20100, 14],
							[20110, 11],
						],
					},
				}),
			),
		);

		const scav = session.evaluate(evaluateScavengingData);
		expect(scav.locations).toHaveLength(64);
		expect(scav.stockpileAllowance).toBe(11);
		expect(scav.lensOfFortuneEquipped).toBe(true);
		expect(scav.lensOfFortuneExtraChance).toBeCloseTo(0.15 * 1.2, 6);

		const clearing = scav.locations.find((l) => l.location.id === 1)!;
		expect(clearing.conquered).toBe(true);
		expect(clearing.unlocked).toBe(true);
		expect(clearing.scavLevel).toBe(100);
		// Adjacent hexes of loc 1: 100 (Lv 30) + 200 (default Lv 1) + 300 (default Lv 1) = 32
		expect(clearing.adjacentLevelSum).toBe(32);
		expect(clearing.adjacentXpSynergyPct).toBeCloseTo(0.32, 5);
		expect(clearing.ownedArtifactQty).toBe(13);
		expect(clearing.overStockpileCap).toBe(true);
		// Location Level Rate bonus BC(100) = 1.25 -> duration 10,000 / 1.25 = 8,000 ms
		expect(clearing.stats.rate.effectiveValue).toBeCloseTo(1.25, 6);
		expect(clearing.stats.durationMs).toBe(8000);
		// Per-location Scavenging base XP matches extracted TBe(loc) (Loc 1 = 10)
		expect(clearing.xpBreakdown.baseValue).toBe(clearing.location.scavengingBaseXp);
		expect(clearing.xpBreakdown.baseValue).toBe(10);
		expect(clearing.xpBreakdown.factors.some((f) => f.id === "scavenging:adjSynergy:1")).toBe(
			true,
		);
		// Base artifactDropChance (0.001) * 1.1 (Guild Shop #22) * 1.1 (loc Lv 100) * 1.5 (AL 100) * 0.9^2 (2 over cap)
		expect(clearing.artifactChance.effectiveValue).toBeCloseTo(
			0.001 * 1.1 * 1.1 * 1.5 * 0.9 ** 2,
			6,
		);
		// Adjacent conquered neighbor is Ember Fields (100):
		// base * 0.25 * currentTileArtMult (1.1 * 1.1 * 1.5) * 1.25 (2922) * 0.9^3 (3 over cap), plus Lens of Fortune extra roll
		expect(clearing.adjacentConqueredSearches.map((a) => a.locationId)).toEqual([100]);
		const emberBaseArt = catalog.locationById.get(100)!.artifactDropChance;
		const singleAdjRoll = emberBaseArt * 0.25 * (1.1 * 1.1 * 1.5) * 1.25 * 0.9 ** 3;
		const expectedAdjChance = singleAdjRoll * (1 + 0.15 * 1.2 * (1 - singleAdjRoll));
		expect(clearing.adjacentConqueredSearches[0].artifactDropChance).toBeCloseTo(
			expectedAdjChance,
			6,
		);
		expect(clearing.adjacentConqueredSearches[0].ownedArtifactQty).toBe(14);
		expect(clearing.adjacentConqueredSearches[0].overStockpileCap).toBe(true);

		// Artifact Output (1.20 from Lv 100) is separate from Material Output (damped 20% -> 1.04, then * 1.1 from 2601)
		expect(clearing.outputBreakdown.effectiveValue).toBeCloseTo(1.2, 6);
		expect(clearing.outputBreakdown.factors.some((f) => f.bonusId === 2601)).toBe(false);
		expect(clearing.materialOutputBreakdown.factors.some((f) => f.bonusId === 2601)).toBe(true);
		expect(clearing.materialOutputBreakdown.effectiveValue).toBeCloseTo(
			(1 + (1.2 - 1) * 0.2) * 1.1,
			6,
		);
		expect(clearing.materialDrops.length).toBeGreaterThan(0);

		// Blazing Cliffs (110, Lv 87): derived Scavenging drop table (not Combat dropTable), exact cap (11/11 -> no penalty)
		const blazing = scav.locations.find((l) => l.location.id === 110)!;
		expect(blazing.ownedArtifactQty).toBe(11);
		expect(blazing.overStockpileCap).toBe(false);
		const majorFire = blazing.materialDrops.find((d) => d.itemId === 311)!;
		expect(majorFire.chance).toBeCloseTo(0.48, 6);
		expect(majorFire.baseAmount).toBe(2);
		const phoenixAsh = blazing.materialDrops.find((d) => d.itemId === 10108)!;
		expect(phoenixAsh.chance).toBeCloseTo(0.11, 6);
		expect(phoenixAsh.baseAmount).toBe(31);
		// Blazing Cliffs Lv 87 hits the +25% Location Level Rate cap
		expect(blazing.stats.rate.effectiveValue).toBeCloseTo(1.25, 6);

		// Dungeon (104 Molten Cavern) yields non-boss Scavenging material drops, excluding boss Aspect drop (1300) and Souls (3)
		const molten = scav.locations.find((l) => l.location.id === 104)!;
		expect(molten.materialDrops.length).toBeGreaterThan(0);
		expect(molten.materialDrops.some((d) => d.itemId === 310)).toBe(true);
		expect(molten.materialDrops.some((d) => d.itemId === 1300)).toBe(false);
		expect(molten.materialDrops.some((d) => d.itemId === 3)).toBe(false);

		// Unconquered loc 200 is locked for Scavenging
		const loc200 = scav.locations.find((l) => l.location.id === 200)!;
		expect(loc200.conquered).toBe(false);
		expect(loc200.unlocked).toBe(false);
	});

	it("evaluates Diplomacy Gold and non-Gold primary tributes (Souls/Time Crystal + 2921 Efficient Tribute), hex range, Spillover tiers, and Enemy DPS/HP reductions", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		// Codex mode models Dungeon x2 Diplomacy XP as an explicit BonusFactor
		const codexDip = session.evaluate(evaluateDiplomacyData);
		const codexMolten = codexDip.locations.find((l) => l.location.id === 104)!;
		expect(codexMolten.xpBreakdown.factors.some((f) => f.id === "diplomacy:dungeonXp")).toBe(
			true,
		);
		expect(codexMolten.xpBreakdown.combinedMultiplier).toBe(2);

		// Save-loaded:
		// Conquered loc 1 (accessible: 100, 200, 300); Diplomacy Range Lv 2 reaches 104 (dist 2 from 100) and 202 (Icicle Forest, dist 1 from 200, Souls primary tribute!)
		// Diplomacy loc 104 at Lv 40 -> 20% tribute reduction, 20% loc DPS reduction
		// Astral Web 61022 (Frontier Diplomacy x1.5 XP), 61047 (Efficient Tribute 2921 x0.9 item cost)
		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 16] },
					map: {
						locationProgress: [{ locationId: 1, victories: 10, conquered: true }],
					},
					xp: {
						locationExperience: catalog.locations.map((l) => ({
							skillId: 16,
							locationId: l.id,
							actionLevel: l.id === 104 ? 40 : 10,
							experience: 0,
						})),
					},
					shop: {
						diplomacyRangeLevel: 2,
						diplomacySpilloverLevel: 2,
					},
					worldEngine: { allocated: [61022, 61047] },
					iap: { purchasedPacks: [104] },
				}),
			),
		);

		const dip = session.evaluate(evaluateDiplomacyData);
		expect(dip.locations).toHaveLength(64);
		expect(dip.rangeLevel).toBe(2);
		expect(dip.globalEnemyHpReduction).toBeCloseTo(
			Math.min(0.5, (dip.diplomacySkillLevel - 1) * (0.5 / 99)),
			6,
		);
		expect(dip.spilloverTiers.filter((t) => t.active)).toHaveLength(3); // 50%, 10%, 5%

		const molten = dip.locations.find((l) => l.location.id === 104)!;
		expect(molten.inRange).toBe(true);
		expect(molten.unlocked).toBe(true);
		expect(molten.tributeReduction.effectiveValue).toBeCloseTo(0.2, 5);
		expect(molten.primaryTribute.isGold).toBe(true);
		expect(molten.primaryTribute.effectiveAmount).toBe(
			Math.max(1, Math.floor(molten.primaryTribute.baseAmount * 0.8)),
		);
		expect(molten.additionalItemTribute).not.toBeNull();
		expect(molten.additionalItemTribute!.itemId).toBe(600);
		// Additional item tribute reflects both 20% tribute reduction AND 0.9x Efficient Tribute (2921) with Math.floor
		expect(molten.additionalItemTribute!.effectiveAmount).toBe(
			Math.max(1, Math.floor(molten.additionalItemTribute!.baseAmount * 0.8 * 0.9)),
		);
		// Per-location Diplomacy base XP: floor(10 + diff * 2) -> Molten Cavern (diff 14) = 38, Dungeon x2 => 76 before Frontier Diplomacy
		expect(molten.xpBreakdown.baseValue).toBe(Math.floor(10 + molten.location.difficulty * 2));
		// Molten Cavern is unconquered & a Dungeon -> Frontier Diplomacy (61022) & Dungeon x2 XP both apply
		expect(molten.xpBreakdown.factors.some((f) => f.id === "2930:astral:61022")).toBe(true);
		expect(molten.xpBreakdown.factors.some((f) => f.id === "diplomacy:dungeonXp")).toBe(true);
		// Enemy DPS reduction = 20% (loc Lv 40) + Diplomacy Lv 20 milestone (+10% 2623) = 30%
		expect(molten.enemyDpsReduction).toBeCloseTo(0.3, 5);

		// Non-Gold Primary Tribute location: Icicle Forest (202) uses Souls (itemId 3, raw base 53)
		const icicle = dip.locations.find((l) => l.location.id === 202)!;
		expect(icicle.primaryTribute.isGold).toBe(false);
		expect(icicle.primaryTribute.itemId).toBe(3);
		expect(icicle.primaryTribute.baseAmount).toBe(53);
		// Lv 10 -> 5% tribute reduction, plus 0.9x Efficient Tribute (2921) on non-Gold primary tribute
		expect(icicle.primaryTribute.effectiveAmount).toBe(
			Math.max(1, Math.floor(53 * 0.95 * 0.9)),
		);
	});
});
