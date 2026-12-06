import { describe, expect, it } from "vitest";
import { getCatalog } from "./catalog";
import {
	evaluateChronomancyData,
	evaluateMeditationData,
	evaluateSigilryData,
	evaluateSummoningData,
} from "./skills";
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
		timestamp: 1765030000000,
		activeGameMode: "standard",
		player: { gold: 500000, guildMarks: 50 },
		...overrides,
	};
}

describe("Specialized Skills #20 (Meditation, Summoning, Sigilry, Chronomancy) via Companion Session", () => {
	const catalog = getCatalog();

	it("evaluates Meditation 8 Concept Actions & 48 Concept Upgrades with AL gates and Stone Drop chances", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		// Codex baseline: 8 concepts, 48 upgrades, AL gates 1/15/35/55/75/100
		const codexMed = session.evaluate(evaluateMeditationData);
		expect(codexMed.isCodexMode).toBe(true);
		expect(codexMed.concepts).toHaveLength(8);
		expect(codexMed.concepts.flatMap((c) => c.upgrades)).toHaveLength(48);
		expect(codexMed.concepts[0].upgrades.map((u) => u.requiredActionLevel)).toEqual([
			1, 15, 35, 55, 75, 100,
		]);
		expect(codexMed.concepts[0].silverStoneChance.effectiveValue).toBeCloseTo(0.05, 5);
		expect(codexMed.concepts[0].goldStoneChance.effectiveValue).toBeCloseTo(0.01, 5);

		// Save-loaded: Inquiry (500) at AL 40 -> unlocks AL 1, 15, 35 upgrades (3 unlocked, 3 locked)
		// Guild Shop #13 (Transcendent Stone Chance +5% x2 = +10% additive) + AL 40 (+16% = 8 steps * 2%)
		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 6] },
					actionUnlock: { unlockedActions: [500] },
					xp: {
						actionExperience: [{ actionId: 500, actionLevel: 40, experience: 0 }],
					},
					conceptUpgrades: {
						upgrades: { "3000": 5, "3001": 2 },
					},
					guildShop: { purchases: { "13": 2 } },
				}),
			),
		);

		const med = session.evaluate(evaluateMeditationData);
		expect(med.isCodexMode).toBe(false);
		expect(med.totalUpgradeRanks).toBe(7);
		const inquiry = med.concepts[0];
		expect(inquiry.upgrades.filter((u) => u.unlocked)).toHaveLength(3);
		expect(inquiry.upgrades[0].rank).toBe(5);
		expect(inquiry.upgrades[1].rank).toBe(2);
		expect(inquiry.upgrades[3].unlocked).toBe(false);
		expect(inquiry.silverStoneChance.effectiveValue).toBeGreaterThan(0.05);
		expect(inquiry.goldStoneChance.effectiveValue).toBeGreaterThan(0.01);
	});

	it("evaluates Summoning 6 Slots, 42 Spirits linear scaling (L-1)/99, permanent activation, and slotting discounts", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		const codexSum = session.evaluate(evaluateSummoningData);
		expect(codexSum.slots).toHaveLength(6);
		expect(codexSum.totalSpiritsCount).toBe(42);
		expect(codexSum.passiveCycleSeconds).toBe(300);

		// Spirit 1 (Glimmerfox, backend 701, additive max 25) unlocked at Lv 100 (unslotted!)
		// Spirit 4 (Resonance Moth, backend 704, mult max 1.3) unlocked at Lv 50.5 -> Lv 50 (progress = 49/99) and slotted in Slot 1
		// Concept 3021 (Spirit Slot Gold Cost Reduction Lv 4 -> x1.20) & Concept 3023 (Item Cost Reduction Lv 4 -> x1.20)
		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 8] },
					actionUnlock: { unlockedActions: [700, 701, 704] },
					xp: {
						actionExperience: [
							{ actionId: 701, actionLevel: 100, experience: 0 },
							{ actionId: 704, actionLevel: 50, experience: 0 },
						],
					},
					spirits: {
						selectedSpirits: { "1": 4 },
						unlockedSlotIds: [1, 2],
					},
					conceptUpgrades: {
						upgrades: { "3021": 4, "3023": 4 },
					},
				}),
			),
		);

		const sum = session.evaluate(evaluateSummoningData);
		expect(sum.unlockedSpiritsCount).toBe(2);
		expect(sum.slottedCount).toBe(1);
		expect(sum.slots[0].unlocked).toBe(true);
		expect(sum.slots[1].unlocked).toBe(true);
		expect(sum.slots[2].unlocked).toBe(false);

		const glimmerfox = sum.slots[0].spirits.find((s) => s.id === 1)!;
		expect(glimmerfox.unlocked).toBe(true);
		expect(glimmerfox.slotted).toBe(false);
		expect(glimmerfox.permanentlyActive).toBe(true);
		expect(glimmerfox.progress).toBe(1);
		expect(glimmerfox.currentBonusValue).toBeCloseTo(25, 4);

		const moth = sum.slots[0].spirits.find((s) => s.id === 4)!;
		expect(moth.slotted).toBe(true);
		expect(moth.progress).toBeCloseTo(49 / 99, 5);
		expect(moth.currentBonusValue).toBeCloseTo(1 + 0.3 * (49 / 99), 5);
		expect(moth.effectiveGoldCost).toBeLessThan(moth.baseGoldCost);
		expect(moth.effectiveItemCosts[0].amount).toBeLessThan(
			catalog.spirits.find((s) => s.id === 4)!.itemCosts[0].amount,
		);
	});

	it("evaluates Sigilry 5 Shapes × 4 Substrates with exact Harmonization, Success %, and Unowned Sigil Weight", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		const codexSig = session.evaluate(evaluateSigilryData);
		expect(codexSig.shapes).toHaveLength(5);
		expect(codexSig.shapes[0].shape).toBe("circle");
		expect(codexSig.shapes[0].actionsBySubstrate.paper.outcomes).toHaveLength(5);

		// Sigilry action 900 (Paper Circle, difficulty 107) at AL 50 + Concept 3027 (Harmonization Lv 5 = +10)
		// + Astral Web 61018 Steady Scribing (+5% Sigilry Success) + 61039 Missing Pieces (x2 unowned weight)
		// Own Cracked Circle (1030) and Inert Paper (1040) so Perfect/Unique/Utility are unowned and get x2 weight!
		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 10] },
					actionUnlock: { unlockedActions: [900] },
					xp: {
						actionExperience: [{ actionId: 900, actionLevel: 50, experience: 0 }],
					},
					conceptUpgrades: {
						upgrades: { "3027": 5 }, // +10 global Harmonization (2510)
					},
					worldEngine: {
						allocated: [61035, 61039], // +5% Sigilry success (2920), x2 unowned weight (2941)
					},
					inventory: {
						items: [
							[1030, 5],
							[1040, 2],
						],
					},
				}),
			),
		);

		const sig = session.evaluate(evaluateSigilryData);
		const paperCircle = sig.shapes[0].actionsBySubstrate.paper;
		// Harmonization = sigilrySkillLevel + AL(50) + globalHarmonization(10)
		const expectedHarm = sig.sigilrySkillLevel + 50 + 10;
		expect(paperCircle.harmonization.effectiveValue).toBe(expectedHarm);
		expect(paperCircle.harmonization.factors.some((f) => f.sourceCategory === "concept")).toBe(
			true,
		);

		// Success = clamp(clamp(harm / difficulty, 0, 1) + 0.05, 0, 1)
		const expectedSuccess = Math.min(
			1,
			Math.min(1, expectedHarm / paperCircle.difficulty) + 0.05,
		);
		expect(paperCircle.successRate.effectiveValue).toBeCloseTo(expectedSuccess, 5);

		// Unowned non-cracked/inert sigil (Perfect Circle 1000) gets boosted relative probability, and total sums to 1
		const perfect = paperCircle.outcomes.find((o) => o.itemId === 1000)!;
		expect(perfect.tier).toBe("perfect");
		expect(perfect.weightBoosted).toBe(true);
		expect(perfect.effectiveChance).toBeGreaterThan(perfect.baseChance);
		const sumProbs = paperCircle.outcomes.reduce((acc, o) => acc + o.effectiveChance, 0);
		expect(sumProbs).toBeCloseTo(1, 5);
	});

	it("evaluates Chronomancy 4-Era Timeline (S/400, Echo, Cast Speed), 5 Warp Actions, and 9 Stabilize Actions", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);

		const codexChrono = session.evaluate(evaluateChronomancyData);
		expect(codexChrono.eras).toHaveLength(4);
		expect(codexChrono.warpActions).toHaveLength(5);
		expect(codexChrono.stabilizeActions).toHaveLength(9);

		// Total Stability S = 101 (Present 50, Past 51, Future 0, Void 0)
		// Odd = 51 -> 51 * 0.0015 = 0.0765, * 1.2 (Resonant Timeline 61004) = 0.0918 Echo!
		// Even = 50 -> 50 * 0.0015 = 0.075 Cast Speed!
		// All 14 Chrono actions at AL 50 -> expRatio = (14 * 50) / 1400 = 0.5
		// Warp Combat (800): base 1.1..1.5 -> 1.1 + 0.4 * 0.5 = 1.3, * (1 + potency from AL 50 = +25%)
		const chronoActs = catalog.actions.filter((a) => a.skillId === 9);
		session.importSave(
			encodeSaveString(
				makeSave({
					unlock: { unlockedSkills: [1, 9] },
					actionUnlock: { unlockedActions: chronoActs.map((a) => a.id) },
					xp: {
						actionExperience: chronoActs.map((a) => ({
							actionId: a.id,
							actionLevel: 50,
							experience: 0,
						})),
					},
					chronomancy: {
						eras: [
							{ id: 1, level: 50, stabilityPoints: 0 },
							{ id: 2, level: 51, stabilityPoints: 0 },
							{ id: 3, level: 0, stabilityPoints: 0 },
							{ id: 4, level: 0, stabilityPoints: 0 },
						],
					},
					worldEngine: {
						allocated: [61004, 61014], // Resonant Timeline x1.2 Echo, Timeline Catch-Up x1.25 Least-Stable Stability
					},
				}),
			),
		);

		const chrono = session.evaluate(evaluateChronomancyData);
		expect(chrono.totalStability).toBe(101);
		expect(chrono.expRatio).toBeCloseTo(0.5, 5);
		expect(chrono.eraEchoBonus.effectiveValue).toBeCloseTo(51 * 0.0015 * 1.2, 5);
		expect(chrono.eraCastSpeedBonus.effectiveValue).toBeCloseTo(50 * 0.0015, 5);
		expect(chrono.eras[2].isLeastStable).toBe(true);
		expect(chrono.eras[3].isLeastStable).toBe(true);
		expect(chrono.eras[0].isLeastStable).toBe(false);

		const warpCombat = chrono.warpActions.find((w) => w.action.id === 800)!;
		expect(warpCombat.warpMultiplier).not.toBeNull();
		// (1.1 + 0.4 * 0.5) = 1.3, multiplied by (1 + potency >= 0.25 from AL 50)
		expect(warpCombat.warpMultiplier!.effectiveValue).toBeGreaterThanOrEqual(1.3 * 1.25 - 0.001);

		const forgeWarp = chrono.warpActions.find((w) => w.action.id === 803)!;
		expect(forgeWarp.warpMultiplier).toBeNull();

		const stabPresent = chrono.stabilizeActions.find((s) => s.action.id === 805)!;
		expect(stabPresent.timeCrystalCost).toBe(5);
		// Base (100 + 100 * 0.5) = 150, scaled by potency & output (Present is NOT least-stable)
		expect(stabPresent.stabilityPerCompletion.effectiveValue).toBeGreaterThanOrEqual(
			150 * 1.25 - 0.01,
		);
		expect(
			stabPresent.stabilityPerCompletion.factors.some((f) => f.id === "2256:astral:61014"),
		).toBe(false);

		// Future (807) IS least-stable (level 0) -> Timeline Catch-Up (61014, x1.25) applies!
		const stabFuture = chrono.stabilizeActions.find((s) => s.action.id === 807)!;
		expect(
			stabFuture.stabilityPerCompletion.factors.some((f) => f.id === "2256:astral:61014"),
		).toBe(true);
		expect(stabFuture.stabilityPerCompletion.effectiveValue).toBeCloseTo(
			stabPresent.stabilityPerCompletion.effectiveValue * 1.25,
			0,
		);
	});
});
