import { describe, expect, it } from "vitest";
import { getCatalog } from "./catalog";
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
		timestamp: 1765040000000,
		activeGameMode: "standard",
		player: { gold: 2_000_000, guildMarks: 60 },
		...overrides,
	};
}

describe("Specialized Skills #21 (Appraisal, Mercantile, Scavenging, Diplomacy) via Companion Session", () => {
	const catalog = getCatalog();

	it("evaluates Appraisal 11 Study actions and 64 Identify Mysterious Artifacts -> Curio/Unique pools", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		const codexApp = session.getAppraisalData();
		expect(codexApp.isCodexMode).toBe(true);
		expect(codexApp.studyActions).toHaveLength(11);
		expect(codexApp.identifyAction.id).toBe(1101);
		expect(codexApp.artifacts).toHaveLength(64);
		expect(codexApp.studyActions[0].candidateItemIds.length).toBeGreaterThan(5);

		// Save-loaded: Appraisal actions leveled so Appraisal Skill Lv >= 15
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
					inventory: { items: [[20001, 4]] },
				}),
			),
		);

		const app = session.getAppraisalData();
		expect(app.isCodexMode).toBe(false);
		expect(app.appraisalSkillLevel).toBeGreaterThanOrEqual(15);
		const clearingArt = app.artifacts.find((a) => a.locationId === 1)!;
		expect(clearingArt.unlocked).toBe(true);
		expect(clearingArt.ownedArtifactQty).toBe(4);
		expect(clearingArt.curioId).toBe(21001);
		expect(clearingArt.uniqueArtifactPool.length).toBeGreaterThan(0);
	});

	it("evaluates Mercantile 10 Funding actions (4 bands, Seal output, Commodity Swaps) & 32-node Tree", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		const codexMerc = session.getMercantileData();
		expect(codexMerc.fundingActions).toHaveLength(10);
		expect(codexMerc.treeNodes).toHaveLength(32);
		expect(codexMerc.fundingActions[0].bands).toHaveLength(4);
		expect(codexMerc.fundingActions[0].commoditySwaps.length).toBe(4);
		expect(codexMerc.rowLevelGates).toEqual([1, 10, 20, 35, 50, 65, 80, 95]);

		// Save-loaded: Mercantile Funding action 970 at AL 55 (band 2: minActionLevel 50)
		// Mercantile Node 4 (Lv 4 -> +40% swap chance) + Node 6 (Lv 4 -> +10% swap chance = 50%, maxTier 4)
		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 14] },
					actionUnlock: { unlockedActions: [970] },
					xp: {
						actionExperience: [{ actionId: 970, actionLevel: 55, experience: 0 }],
					},
					mercantile: {
						purchasedNodes: { "1": 2, "4": 4, "6": 4 },
					},
					inventory: { items: [[1351, 500]] },
				}),
			),
		);

		const merc = session.getMercantileData();
		expect(merc.ownedMerchantSeals).toBe(500);
		expect(merc.commoditySwapChance).toBeCloseTo(0.5, 5);
		expect(merc.commoditySwapMaxTier).toBe(4);

		const fundRes = merc.fundingActions.find((f) => f.action.id === 970)!;
		expect(fundRes.activeBandIndex).toBe(2); // AL 55 -> AL 50+ band
		expect(fundRes.sealOutput.effectiveValue).toBeGreaterThanOrEqual(
			Math.max(1, merc.mercantileSkillLevel),
		);

		const node1 = merc.treeNodes.find((n) => n.id === 1)!;
		expect(node1.rank).toBe(2);
		expect(node1.unlocked).toBe(true);
		expect(node1.nextSealCost).toBe(node1.sealCostByLevel[2]);
	});

	it("evaluates Scavenging artifact drop chance (Guild Shop, AL 100 x1.5, adjacent conquered searches, Lens of Fortune) and adjacent XP synergy", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		// Conquered loc 1 (Verdant Clearing, adjacent 100, 200, 300) and loc 100 (Ember Fields)
		// Scavenging levels: loc 1 = AL 100 (x1.1 loc scaling * x1.5 AL100!), loc 100 = AL 30 -> adjSum for loc 1 = 30 (+30% XP!)
		// Guild Shop #22 (Mysterious Artifact Chance +5% x2 = +10% additive on 2651)
		// Astral Web 61046 (Artifact Stockpiles +10) & Lens of Fortune (1215) equipped
		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 12] },
					map: {
						locationProgress: [
							{ locationId: 1, victories: 10, conquered: true },
							{ locationId: 100, victories: 51, conquered: true },
						],
					},
					xp: {
						locationExperience: [
							{ skillId: 12, locationId: 1, actionLevel: 100, experience: 0 },
							{ skillId: 12, locationId: 100, actionLevel: 30, experience: 0 },
						],
					},
					guildShop: { purchases: { "22": 2 } },
					worldEngine: { allocated: [61046] },
					battle: { loadout: { skillingArtifactId: 1215 } },
				}),
			),
		);

		const scav = session.getScavengingData();
		expect(scav.locations).toHaveLength(64);
		expect(scav.stockpileAllowance).toBe(11);
		expect(scav.lensOfFortuneEquipped).toBe(true);

		const clearing = scav.locations.find((l) => l.location.id === 1)!;
		expect(clearing.conquered).toBe(true);
		expect(clearing.unlocked).toBe(true);
		expect(clearing.scavLevel).toBe(100);
		expect(clearing.adjacentLevelSum).toBe(30); // loc 100 = 30, loc 200 = 0 (unleveled), loc 300 = 0
		expect(clearing.xpBreakdown.factors.some((f) => f.id === "scavenging:adjSynergy:1")).toBe(
			true,
		);
		// Base artifactDropChance (0.001) * (1 + 0.10 Guild Shop #22) * 1.1 (loc Lv 100) * 1.5 (AL 100 bonus)
		expect(clearing.artifactChance.effectiveValue).toBeCloseTo(0.001 * 1.1 * 1.1 * 1.5, 6);
		// Adjacent conquered neighbor is Ember Fields (100)
		expect(clearing.adjacentConqueredSearches.map((a) => a.locationId)).toEqual([100]);

		// Unconquered loc 200 is locked for Scavenging
		const loc200 = scav.locations.find((l) => l.location.id === 200)!;
		expect(loc200.conquered).toBe(false);
		expect(loc200.unlocked).toBe(false);
	});

	it("evaluates Diplomacy tribute reductions (Gold & optional Item), hex range, Spillover tiers, and Enemy DPS/HP reductions", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		// Conquered loc 1 (accessible neighbors: 100, 200, 300); Diplomacy Range Lv 1 extends 1 hex beyond accessible -> reaches 104 (Molten Cavern, adj to 101.. which is adj to 100!)
		// Diplomacy location 104 (Molten Cavern, has additionalItem 600 x129) at Lv 40 -> 40 * 0.005 = 20% tribute reduction, floor(40/2)*0.01 = 20% loc DPS reduction
		// Shop Spillover Lv 2 -> 50% at dist 1, 10% at dist 2; VIP 5 (104) -> 5% at dist 3
		// Astral Web 61022 (Frontier Diplomacy x1.5 XP on unconquered tiles)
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
						diplomacyRangeLevel: 1,
						diplomacySpilloverLevel: 2,
					},
					worldEngine: { allocated: [61022] },
					iap: { purchasedPacks: [104] },
				}),
			),
		);

		const dip = session.getDiplomacyData();
		expect(dip.locations).toHaveLength(64);
		expect(dip.rangeLevel).toBe(1);
		expect(dip.globalEnemyHpReduction).toBeGreaterThan(0);
		expect(dip.spilloverTiers.filter((t) => t.active)).toHaveLength(3); // 50%, 10%, 5%

		const molten = dip.locations.find((l) => l.location.id === 104)!;
		expect(molten.inRange).toBe(true); // hex distance 1 from accessible 100!
		expect(molten.unlocked).toBe(true);
		expect(molten.tributeReduction.effectiveValue).toBeCloseTo(0.2, 5);
		expect(molten.effectiveGoldTribute).toBe(
			Math.max(1, Math.round(molten.baseGoldTribute * 0.8)),
		);
		expect(molten.additionalItemTribute).not.toBeNull();
		expect(molten.additionalItemTribute!.itemId).toBe(600);
		expect(molten.additionalItemTribute!.effectiveAmount).toBe(
			Math.max(1, Math.round(molten.additionalItemTribute!.baseAmount * 0.8)),
		);
		// Molten Cavern is unconquered & a Dungeon -> Frontier Diplomacy (61022) & Dungeon x2 XP both apply!
		expect(molten.xpBreakdown.factors.some((f) => f.id === "2930:astral:61022")).toBe(true);
		expect(molten.xpBreakdown.factors.some((f) => f.id === "diplomacy:dungeonXp")).toBe(true);
		// Enemy DPS reduction >= 20% (loc Lv 40) + Diplomacy Lv 10 milestone (+10% 2623) = 30%
		expect(molten.enemyDpsReduction).toBeCloseTo(0.3, 5);
	});
});
