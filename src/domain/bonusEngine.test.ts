import { describe, expect, it } from "vitest";
import { getCatalog } from "./catalog";
import type { DecodedSave } from "./saveTypes";
import { evaluateSaveState } from "./session";
import { SPECIALIZED_SKILL_EVALUATORS } from "./skills";
import { combineBreakdown } from "./stationBreakdown";
import { makeSave as makeBaseSave } from "./testHelpers";
import {
	BonusContainer,
	BonusEngine,
	buildBonusEngine,
	computeEffectiveSkillUnlockGold,
	evaluateActionStats,
	evaluateSkillBonusSummary,
} from "./bonusEngine";

const catalog = getCatalog();

function makeSave(overrides: Partial<DecodedSave> = {}): DecodedSave {
	return makeBaseSave({
		player: { gold: 100000, guildMarks: 100 },
		unlock: { unlockedSkills: [1, 3, 5, 15, 17] },
		actionUnlock: { unlockedActions: [1, 2, 200, 410, 1200, 1414] },
		xp: {
			actionExperience: [],
			locationExperience: [],
		},
		inventory: {
			items: [],
			totalFound: [],
		},
		map: {
			currentLocationId: 1,
			locationProgress: [{ locationId: 1, victories: 10, conquered: true }],
		},
		...overrides,
	});
}

/**
 * Helper to create actionExperience entries that yield a high Skill Level for a skill
 * (each tracked action at AL 100 yields 99 SP; all actions at AL 100 => Skill Level 100).
 */
function maxSkillActions(skillId: number, actionLevel = 100): { actionId: number; actionLevel: number; experience: number }[] {
	if (skillId === 8) {
		return catalog.spirits.map((sp) => ({
			actionId: sp.backendActionId,
			actionLevel,
			experience: 0,
		}));
	}
	const acts = (catalog.actionsBySkillId.get(skillId) ?? []).filter(
		(a) => !a.excludeFromExperience,
	);
	return acts.map((a) => ({ actionId: a.id, actionLevel, experience: 0 }));
}

describe("BonusContainer & Channel Algebra (#18)", () => {
	it("evaluates baseValue !== 0 as baseValue * M * (1 + S) and baseValue === 0 as S * M", () => {
		const multContainer = new BonusContainer(2001, "Experience", 1);
		multContainer.register({
			id: "2001:srcA",
			bonusId: 2001,
			label: "Source A",
			sourceCategory: "milestone",
			channel: "multiplicative",
			value: 1.5,
			actorScope: "all",
		});
		multContainer.register({
			id: "2001:srcB",
			bonusId: 2001,
			label: "Source B",
			sourceCategory: "concept",
			channel: "multiplicative",
			value: 1.2,
			actorScope: "all",
		});
		multContainer.register({
			id: "2001:guild",
			bonusId: 2001,
			label: "Guild Shop",
			sourceCategory: "guildShop",
			channel: "additive",
			value: 0.1,
			actorScope: "all",
		});

		const res = multContainer.evaluate("archmage");
		// 1 * (1.5 * 1.2) * (1 + 0.1) = 1.8 * 1.1 = 1.98
		expect(res.multiplicativeProduct).toBeCloseTo(1.8, 6);
		expect(res.additiveSum).toBeCloseTo(0.1, 6);
		expect(res.effectiveValue).toBeCloseTo(1.98, 6);
		expect(res.factors).toHaveLength(3);

		// baseValue === 0 => S * M
		const zeroContainer = new BonusContainer(2420, "Echo Chance", 0);
		zeroContainer.register({
			id: "2420:a",
			bonusId: 2420,
			label: "Era Stability",
			sourceCategory: "chronomancy",
			channel: "additive",
			value: 0.15,
			actorScope: "all",
		});
		zeroContainer.register({
			id: "2420:b",
			bonusId: 2420,
			label: "Watch",
			sourceCategory: "artifact",
			channel: "additive",
			value: 0.05,
			actorScope: "all",
		});
		zeroContainer.register({
			id: "2420:m",
			bonusId: 2420,
			label: "Amplifier",
			sourceCategory: "other",
			channel: "multiplicative",
			value: 1.2,
			actorScope: "all",
		});
		const zeroRes = zeroContainer.evaluate("archmage");
		// (0.15 + 0.05) * 1.2 = 0.24
		expect(zeroRes.effectiveValue).toBeCloseTo(0.24, 6);
	});

	it("replaces factors with the same identity and filters strictly by Actor Scope", () => {
		const container = new BonusContainer(2012, "Output", 1);
		container.register({
			id: "2012:dup",
			bonusId: 2012,
			label: "First",
			sourceCategory: "test",
			channel: "multiplicative",
			value: 2.0,
			actorScope: "all",
		});
		container.register({
			id: "2012:dup",
			bonusId: 2012,
			label: "Replaced",
			sourceCategory: "test",
			channel: "multiplicative",
			value: 1.5,
			actorScope: "all",
		});
		container.register({
			id: "2012:animusOnly",
			bonusId: 2012,
			label: "Animus Augment",
			sourceCategory: "iap",
			channel: "multiplicative",
			value: 1.1,
			actorScope: "animus",
		});
		container.register({
			id: "2012:archmageOnly",
			bonusId: 2012,
			label: "Archmage Buff",
			sourceCategory: "test",
			channel: "multiplicative",
			value: 1.2,
			actorScope: "archmage",
		});

		const arch = container.evaluate("archmage");
		expect(arch.factors.map((f) => f.label)).toEqual(["Replaced", "Archmage Buff"]);
		expect(arch.effectiveValue).toBeCloseTo(1.5 * 1.2, 6);

		const animus = container.evaluate("animus");
		expect(animus.factors.map((f) => f.label)).toEqual(["Replaced", "Animus Augment"]);
		expect(animus.effectiveValue).toBeCloseTo(1.5 * 1.1, 6);
	});

	it("aliases GOLD_GAIN (2010) and SALE_PRICE_BONUS (2050) onto the same container", () => {
		const engine = new BonusEngine(catalog);
		engine.registerGlobal({
			id: "2010:test",
			bonusId: 2010,
			label: "Gold Bonus",
			sourceCategory: "test",
			channel: "multiplicative",
			value: 1.25,
			actorScope: "all",
		});
		engine.registerGlobal({
			id: "2050:test",
			bonusId: 2050,
			label: "Sale Bonus",
			sourceCategory: "test",
			channel: "multiplicative",
			value: 1.2,
			actorScope: "all",
		});
		expect(engine.evaluateGlobal(2050, "archmage").effectiveValue).toBeCloseTo(1.5, 6);
		expect(engine.evaluateGlobal(2010, "archmage").effectiveValue).toBeCloseTo(1.5, 6);
	});
});

describe("1:1 Bonus Source Replay (#18)", () => {
	it("applies Skill Milestones with (2 + ngPlusTier) scaling, ngPlusAdditiveBonusPerTier, and Altered World swaps", () => {
		// Standard mode (ngPlusTier = 0), Research at Lv 100
		const stdSave = evaluateSaveState(
			makeSave({
				xp: { actionExperience: maxSkillActions(1, 100) },
			}),
			catalog,
		);
		expect(stdSave.skills.get(1)!.level).toBe(100);
		const stdEngine = buildBonusEngine(catalog, stdSave);

		// Research Lv10 raw 2000=1.15 -> 1 + 2 * 0.15 = 1.30
		expect(stdEngine.evaluateGlobal(2000, "archmage").effectiveValue).toBeCloseTo(1.3, 6);
		// Research Lv40 raw 2012=1.1 -> 1 + 2 * 0.1 = 1.20
		expect(stdEngine.evaluateGlobal(2012, "archmage").effectiveValue).toBeCloseTo(1.2, 6);
		// Research Lv60 raw 2420=0.1 with ngPlusAdditiveBonusPerTier=0.05 -> Standard = 0.1 + 0.05 * 0 = 0.10
		expect(stdEngine.evaluateGlobal(2420, "archmage").effectiveValue).toBeCloseTo(0.1, 6);
		// Research Lv30 cross-skill Runecraft Output (2073 @ 3) raw 1.5 -> 1 + 2 * 0.5 = 2.0
		expect(stdEngine.evaluateSkill(3, 2073, "archmage").effectiveValue).toBeCloseTo(2.0, 6);

		// NG+2 (ngPlusTier = 2) scales milestones by 2 + 2 = 4, and Lv60 Echo adds 0.05 * 2 = +0.10 => 0.20
		const ng2Save = evaluateSaveState(
			makeSave({
				activeGameMode: "standard_ng_plus_2",
				xp: { actionExperience: maxSkillActions(1, 100) },
			}),
			catalog,
		);
		const ng2Engine = buildBonusEngine(catalog, ng2Save);
		// Lv10: 1 + 4 * 0.15 = 1.60
		expect(ng2Engine.evaluateGlobal(2000, "archmage").effectiveValue).toBeCloseTo(1.6, 6);
		// Lv60 Echo: 0.10 + 2 * 0.05 = 0.20
		expect(ng2Engine.evaluateGlobal(2420, "archmage").effectiveValue).toBeCloseTo(0.2, 6);

		// Attunement Lv80 (-10% Mana Cost flat across NG tiers) & Sigilry Lv10 (+10 NG0, +15 NG1/NG2/NG3 via standardNgPlusTierCap: 1)
		const capStdSave = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [1, 10, 15] },
				xp: { actionExperience: [...maxSkillActions(10, 100), ...maxSkillActions(15, 100)] },
			}),
			catalog,
		);
		const capStdEngine = buildBonusEngine(catalog, capStdSave);
		expect(capStdEngine.evaluateGlobal(2100, "archmage").effectiveValue).toBeCloseTo(-0.1, 6);
		expect(capStdEngine.evaluateGlobal(2510, "archmage").effectiveValue).toBeCloseTo(10, 6);

		const capNg3Save = evaluateSaveState(
			makeSave({
				activeGameMode: "standard_ng_plus_3",
				unlock: { unlockedSkills: [1, 10, 15] },
				xp: { actionExperience: [...maxSkillActions(10, 100), ...maxSkillActions(15, 100)] },
			}),
			catalog,
		);
		const capNg3Engine = buildBonusEngine(catalog, capNg3Save);
		expect(capNg3Engine.evaluateGlobal(2100, "archmage").effectiveValue).toBeCloseTo(-0.1, 6);
		expect(capNg3Engine.evaluateGlobal(2510, "archmage").effectiveValue).toBeCloseTo(15, 6);

		// Altered World 60001 (War Market): swaps Research (1) <-> Diplomacy (16), and amplifies mercantile x2 & spirit x1.5
		const warMarketSave = evaluateSaveState(
			makeSave({
				activeGameMode: "standard_ng_plus_1",
				unlock: { unlockedSkills: [1, 16] },
				worldEngine: {
					attempt: {
						id: "a1",
						parentId: null,
						sequence: 1,
						worldId: 60001,
						definitionRevision: 1,
						startedAt: 1,
						endedAt: null,
						completion: 0,
						status: "active",
					},
				},
				// Research at Lv 100 (should get Diplomacy's milestones: Lv10 2020=1.15, Lv70 2001=1.2)
				xp: { actionExperience: maxSkillActions(1, 100) },
			}),
			catalog,
		);
		const wmEngine = buildBonusEngine(catalog, warMarketSave);
		// Research now holds Diplomacy's Lv10 Spell Damage (2020 raw 1.15, NG+1 => 1 + 3*0.15 = 1.45)
		expect(wmEngine.evaluateGlobal(2020, "archmage").effectiveValue).toBeCloseTo(1.45, 6);
		// Research does NOT have its normal Lv60 Echo milestone because Diplomacy has no Echo milestone
		expect(wmEngine.evaluateGlobal(2420, "archmage").effectiveValue).toBeCloseTo(0, 6);

		const wmSummary = evaluateSkillBonusSummary(catalog, warMarketSave, 1);
		expect(wmSummary.swappedWithSkillId).toBe(16);
		expect(wmSummary.milestones[0].swappedFromSkillName).toBe("Diplomacy");
	});

	it("aggregates Concept Upgrades, Mercantile Tree, Guild Shop (additive channel), Spirits, Wizards, Era Stability, Cauldron, Sigils, Artifacts, Aspects, Astral Web, VIP/IAP, and Attunement flat Pulse damage", () => {
		const save = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [1, 3, 5, 8, 15, 17] },
				actionUnlock: { unlockedActions: [1, 200, 410, 701, 704, 1200] },
				xp: {
					actionExperience: [
						// Attunement ALs to get Attunement Skill Level > 1 (all 36 actions at AL 20)
						...maxSkillActions(15, 20),
						// Spirit 1 (Glimmerfox, backendActionId 701, +25 flat Arcane Pulse) at AL 100 (NOT slotted!)
						{ actionId: 701, actionLevel: 100, experience: 0 },
						// Spirit 4 (Resonance Moth, backendActionId 704, x1.30 Sale Price) at AL 50 -> (49/99)*0.3
						{ actionId: 704, actionLevel: 50, experience: 0 },
					],
				},
				conceptUpgrades: {
					upgrades: {
						"3000": 4, // Studious Mind: +20% Research XP (x1.20)
						"3003": 5, // Deeper Practice: +5% Global XP (x1.05)
						"3008": 3, // Material Conservation: +3% Global Preserve
					},
				},
				mercantile: {
					purchasedNodes: {
						"30": 4, // Omnibus Patronage: x1.10 Global XP
						"7": 4, // Licensed Distilleries: +10% Alchemy Success
					},
				},
				guildShop: {
					purchases: {
						"6": 2, // Experience Gain +5% x2 = +10% ADDITIVE on 2001!
						"14": 2, // Action Rate +5% x2 = +10% ADDITIVE on 2060!
					},
				},
				wizards: {
					wizards: [
						// Valdris (1000) in manager role at Lv 1: +5% Global Rate (x1.05)
						[
							1000,
							{
								wizardId: 1000,
								isUnlocked: true,
								level: 1,
								xp: 0,
								xpToNextLevel: 100,
								currentRole: "manager",
							},
						],
						// Crystallis (1040) in commander role at Lv 50 -> passive Global XP is INACTIVE!
						[
							1040,
							{
								wizardId: 1040,
								isUnlocked: true,
								level: 50,
								xp: 0,
								xpToNextLevel: 100,
								currentRole: "commander",
							},
						],
					],
				},
				chronomancy: {
					eras: [
						{ id: 1, level: 50, stabilityPoints: 0 },
						{ id: 2, level: 51, stabilityPoints: 0 },
					], // Total S = 101 => odd=51 (51*0.0015 = 0.0765 Echo), even=50 (50*0.0015 = 0.075 Cast Speed)
				},
				cauldron: {
					unlocked: true,
					burningEnabled: true,
					hearthUnlocked: true,
					crucibleUnlocked: true,
					hearthEnabled: true,
					crucibleEnabled: true,
					currentElement: "fire",
					currentTier: 5, // T5 Fire with Hearth+Crucible (x4) => +200% = x3.00 Global XP!
				},
				inventory: {
					items: [
						[1004, 1], // Sigil of Transcendence: Experience x1.30
						[1002, 1], // Sigil of the Stable Square: +1.8% Preserve
						[850, 20], // Wisp Elixir (XP x1.1)
						[562, 50], // Field Research stock
					],
				},
				battle: {
					loadout: {
						skillingArtifactId: 1217, // Timekeeper's Watch: +5% Echo
						aspectId: 1454, // Aspect of the Hexagon: x3.0518
					},
				},
				worldEngine: {
					allocated: [
						61004, // Resonant Timeline: x1.2 Era Stability Echo
						61040, // Empowered Artifacts: x1.2 Skilling Artifact Strength
						61044, // Preservation Mastery: +1% Preserve Cap (95% -> 96%)
						61075, // Animus Output: x1.1 Animus-only Output
					],
				},
				iap: {
					purchasedPacks: [
						100, // VIP 1: 2000 x1.1, 2252 +0.1
						103, // VIP 4: 2001 x1.1, 2860 x2
						8, // Animus Augment: animus-only 2001 x1.1 & 2012 x1.1
					],
				},
			}),
			catalog,
		);

		const engine = buildBonusEngine(catalog, save);

		// 1. Global XP (2001) for Archmage:
		// Multiplicative: Concept 3003 (1.05) * Mercantile 30 (1.10) * Cauldron Fire T5 Hearth+Crucible (3.0) * Sigil 1004 scaled (1 + 0.30*0.1 = 1.03) * VIP4 (1.10)
		// Additive: Guild Shop #6 x2 (+0.10) -> (1 + 0.10) = 1.10
		// Crystallis is Commander so its passive does NOT apply!
		const xpArch = engine.evaluateGlobal(2001, "archmage");
		const expectedXpMult = 1.05 * 1.1 * 3.0 * 1.03 * 1.1;
		expect(xpArch.multiplicativeProduct).toBeCloseTo(expectedXpMult, 5);
		expect(xpArch.additiveSum).toBeCloseTo(0.1, 6);
		expect(xpArch.effectiveValue).toBeCloseTo(expectedXpMult * 1.1, 5);

		// Animus gets VIP Pack 8 (x1.1 XP) on top!
		const xpAnimus = engine.evaluateGlobal(2001, "animus");
		expect(xpAnimus.effectiveValue).toBeCloseTo(xpArch.effectiveValue * 1.1, 5);

		// 2. Output (2012): Animus gets 61075 (x1.1) * Pack 8 (x1.1) = 1.21; Archmage gets 1.0 (neither animus factor applies)
		expect(engine.evaluateGlobal(2012, "archmage").effectiveValue).toBeCloseTo(1.0, 6);
		expect(engine.evaluateGlobal(2012, "animus").effectiveValue).toBeCloseTo(1.21, 6);

		// 3. Global Rate (2060): Valdris manager Lv1 (x1.05) * (1 + Guild Shop #14 +0.10) = 1.155
		expect(engine.evaluateGlobal(2060, "archmage").effectiveValue).toBeCloseTo(1.05 * 1.1, 5);

		// 4. Research Skill XP (2071 @ 1): Concept 3000 Lv4 = x1.20
		expect(engine.evaluateSkill(1, 2071, "archmage").effectiveValue).toBeCloseTo(1.2, 6);

		// 5. Unlocked Spirit (Glimmerfox Lv 100, unslotted) + Attunement derived flat Arcane Pulse Damage (2810):
		const attLv = save.skills.get(15)!.level;
		expect(attLv).toBeGreaterThan(1);
		expect(engine.evaluateGlobal(2810, "archmage").effectiveValue).toBeCloseTo(
			25 + (attLv - 1),
			5,
		);

		// 6. Unlocked Spirit (Resonance Moth Lv 50): 1 + 0.30 * (49/99)
		expect(engine.evaluateGlobal(2050, "archmage").effectiveValue).toBeCloseTo(
			1 + 0.3 * (49 / 99),
			5,
		);

		// 7. Echo (2420): Era Stability (51 * 0.0015 * 1.2 = 0.0918) + Timekeeper's Watch (0.05 * 1.2 = 0.06) = 0.1518
		expect(engine.evaluateGlobal(2420, "archmage").effectiveValue).toBeCloseTo(
			51 * 0.0015 * 1.2 + 0.05 * 1.2,
			6,
		);

		// 8. Era Stability Wizard Spell Cast Speed (2421): 50 * 0.0015 = 0.075
		expect(engine.evaluateGlobal(2421, "archmage").effectiveValue).toBeCloseTo(0.075, 6);

		// 9. Preserve (2040): Concept 3008 (+0.03) + Sigil 1002 scaled (+0.018 * 0.3 = +0.0054) = 0.0354, Cap Increase (2041) = 0.01
		expect(engine.evaluateGlobal(2040, "archmage").effectiveValue).toBeCloseTo(
			0.03 + 0.018 * 0.3,
			6,
		);
		expect(engine.evaluateGlobal(2041, "archmage").effectiveValue).toBeCloseTo(0.01, 6);

		// 10. Equipped Aspect (1454): 3.0518 on 2900
		expect(engine.evaluateGlobal(2900, "archmage").effectiveValue).toBeCloseTo(3.0518, 4);

		// 11. Alchemy Success Rate (2862): Mercantile #7 Lv4 = +0.10
		expect(engine.evaluateGlobal(2862, "archmage").effectiveValue).toBeCloseTo(0.1, 6);
	});

	it("scales Altered World bonus source strengths (War Market mercantile x2 & spirit x1.5, Relic Exchange artifact x2 & aspect x1.2)", () => {
		const wmSave = evaluateSaveState(
			makeSave({
				activeGameMode: "standard_ng_plus_1",
				actionUnlock: { unlockedActions: [704] },
				xp: { actionExperience: [{ actionId: 704, actionLevel: 100, experience: 0 }] },
				mercantile: { purchasedNodes: { "30": 4 } }, // normally x1.10 Global XP => with x2 strength: x1.20
				worldEngine: {
					attempt: {
						id: "w1",
						parentId: null,
						sequence: 1,
						worldId: 60001,
						definitionRevision: 1,
						startedAt: 1,
						endedAt: null,
						completion: 0,
						status: "active",
					},
				},
			}),
			catalog,
		);
		const wmEngine = buildBonusEngine(catalog, wmSave);
		expect(wmEngine.evaluateGlobal(2001, "archmage").effectiveValue).toBeCloseTo(1.2, 6);
		// Resonance Moth Lv100 maxBonus 1.30 -> with x1.5 spirit strength: 1 + 0.30 * 1.5 = 1.45
		expect(wmEngine.evaluateGlobal(2050, "archmage").effectiveValue).toBeCloseTo(1.45, 6);
	});
});

describe("Dynamic Action Stats, Compression, Caps, Alchemy & Attunement (#18)", () => {
	it("returns pure Base Values in Codex mode (save === null)", () => {
		const stats = evaluateActionStats(catalog, null, 1); // Study Basics: 2000ms, 6 baseXp
		expect(stats.isCodexMode).toBe(true);
		expect(stats.rate.effectiveValue).toBe(1);
		expect(stats.durationMs).toBe(2000);
		expect(stats.compression).toBe(1);
		expect(stats.xp.baseValue).toBe(6);
		expect(stats.xp.effectiveValue).toBe(6);
		expect(stats.output.effectiveValue).toBe(1);
		expect(stats.preserve.effectiveValue).toBe(0);
		expect(stats.echo.effectiveValue).toBe(0);

		const flask = evaluateActionStats(catalog, null, 410); // Pale Marrow Flask: successRate 0.2
		expect(flask.successRate?.baseValue).toBeCloseTo(0.2, 6);
		expect(flask.successRate?.effectiveValue).toBeCloseTo(0.2, 6);

		const ember = evaluateActionStats(catalog, null, 1200); // Ember Spark: manaCost 7
		expect(ember.manaCost?.baseValue).toBe(7);
		expect(ember.manaCost?.effectiveValue).toBe(7);
	});

	it("projects dynamic Action Level Bonuses, Elixirs (including yield), Field Research, Finish Line XP, and 50 ms Compression", () => {
		const save = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [1] },
				actionUnlock: { unlockedActions: [1] },
				xp: {
					actionExperience: [{ actionId: 1, actionLevel: 96, experience: 0 }],
				},
				shop: {
					fieldResearchPurchased: true,
				},
				research: {
					fieldResearchSpendRate: 10, // full rate
				},
				elixirs: {
					selectedElixirs: { "1": 866 }, // Elder Scholar Elixir: bonusType='yield', bonusValue=1.25
				},
				inventory: {
					items: [
						[562, 100], // Field Research stock
						[866, 25], // Elder Scholar Elixir stock
						[882, 50], // Warp Tokens stock
					],
				},
				worldEngine: {
					allocated: [61089], // Finish Line XP x2 (AL > 95)
				},
				iap: {
					purchasedPacks: [100], // VIP 1 => Field Research maxBoost = 5 => x6.0 rate!
				},
			}),
			catalog,
		);

		// Study Basics (id 1): baseTime 2000ms, AL 96
		// AL bonuses on Research: +1% output/1 AL (+96% add => 1.96), x1.25 rate / 50 AL (floor(96/50)=1 => x1.25)
		// Rate = 1.25 (AL) * 1.5 (Warp Token) * 6.0 (Field Research VIP1) = 11.25
		// Output = 1.96 (AL) * 1.25 (Elder Scholar 'yield' elixir) = 2.45
		// XP = floor(6 * 2.0 (Finish Line at AL 96)) = 12
		const stats96 = evaluateActionStats(catalog, save, 1);
		expect(stats96.rate.effectiveValue).toBeCloseTo(1.25 * 1.5 * 6.0, 5);
		expect(stats96.durationMs).toBe(Math.floor(2000 / (1.25 * 1.5 * 6.0)));
		expect(stats96.compression).toBe(1);
		expect(stats96.output.effectiveValue).toBeCloseTo(1.96 * 1.25, 5);
		expect(stats96.xp.effectiveValue).toBe(12);

		// At AL 95, Finish Line XP (AL > 95) must NOT apply!
		const stats95 = evaluateActionStats(catalog, save, 1, { actionLevel: 95 });
		expect(stats95.xp.effectiveValue).toBe(6);

		// Trigger 50 ms Compression: push rate > 40x on a 2000ms action (2000 / 50 = 40)
		const turboFastSave = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [1] },
				actionUnlock: { unlockedActions: [1] },
				xp: { actionExperience: [{ actionId: 1, actionLevel: 100, experience: 0 }] },
				shop: { fieldResearchPurchased: true },
				research: { fieldResearchSpendRate: 10 },
				cauldron: {
					unlocked: true,
					burningEnabled: true,
					hearthUnlocked: true,
					crucibleUnlocked: true,
					hearthEnabled: true,
					crucibleEnabled: true,
					currentElement: "chromatic",
					currentTier: 5, // x2.0 global rate
				},
				conceptUpgrades: { upgrades: { "3005": 8 } }, // +40% global rate
				guildShop: { purchases: { "14": 2 } }, // +10% additive global rate
				elixirs: { selectedElixirs: { "1": 871 } }, // Primordial Ember: x1.25 rate
				inventory: {
					items: [
						[562, 100],
						[871, 20],
						[882, 50],
						[1001, 1], // Sigil x1.30 rate
						[1021, 1], // Sigil x1.30 rate
						[1025, 1], // Sigil x1.30 rate
						[1029, 1], // Sigil x1.30 rate
					],
				},
				iap: { purchasedPacks: [100, 104] }, // VIP1 (x6 FR) + VIP5 (x1.1 rate)
			}),
			catalog,
		);
		const compressed = evaluateActionStats(catalog, turboFastSave, 1);
		expect(compressed.rawDurationMs).toBeLessThan(50);
		expect(compressed.durationMs).toBe(50);
		expect(compressed.compression).toBeCloseTo(50 / compressed.rawDurationMs, 5);
		expect(compressed.compression).toBeGreaterThan(1);
		// Both XP and Output scale by compression (AL 100 gives +100% = x2 output before compression)!
		expect(compressed.xp.effectiveValue).toBeGreaterThan(6);
		expect(compressed.output.factors.some((f) => f.id === "compression:output")).toBe(true);
		expect(compressed.output.effectiveValue).toBeCloseTo(2 * compressed.compression, 4);
	});

	it("enforces Resource Preservation cap (0.95 + capIncrease, max 1.0), Echo clamp [0, 1], Alchemy success rate, and Attunement mana reductions", () => {
		// Stack huge preserve: Ice Cauldron T5 x4 (+0.30) + Primordial Titan Elixir (+0.20) + Concept 3008 Lv8 (+0.08) + Sigils + Alchemy AL 100 (+0.20) + Alchemy Lv50/Lv70 milestones
		const highPreserveSave = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [3, 5, 15] },
				actionUnlock: { unlockedActions: [410, 1200] },
				xp: {
					actionExperience: [
						...maxSkillActions(5, 100), // Alchemy Lv 100 -> Lv50 +0.10 skill preserve, Lv70 +0.04 global preserve, AL 100 -> +0.20 preserve
						...maxSkillActions(3, 100), // Runecraft Lv 100 -> Lv70 +0.04 global preserve
					],
				},
				conceptUpgrades: { upgrades: { "3008": 8 } }, // +0.08 global preserve
				mercantile: { purchasedNodes: { "7": 4 } }, // +0.10 Alchemy success
				cauldron: {
					unlocked: true,
					burningEnabled: true,
					hearthUnlocked: true,
					crucibleUnlocked: true,
					hearthEnabled: true,
					crucibleEnabled: true,
					currentElement: "ice",
					currentTier: 5, // +0.30 global preserve
				},
				elixirs: { selectedElixirs: { "5": 873 } }, // +0.20 preserve
				inventory: {
					items: [
						[873, 10],
						[1027, 1], // +0.03 preserve
						[1086, 1], // +0.028 preserve
					],
				},
			}),
			catalog,
		);

		const flask95 = evaluateActionStats(catalog, highPreserveSave, 410);
		// Total raw preserve > 1.0, must cap at 0.95!
		expect(flask95.preserveCap).toBeCloseTo(0.95, 6);
		expect(flask95.preserve.effectiveValue).toBeCloseTo(0.95, 6);

		// With Astral Web 61044 (+1% preserve cap), cap raises to 0.96!
		const saveWithCap = evaluateSaveState(
			makeSave({
				...highPreserveSave.raw,
				worldEngine: { allocated: [61044, 61031] }, // +1% cap, +5% alchemy success
			}),
			catalog,
		);
		const flask96 = evaluateActionStats(catalog, saveWithCap, 410);
		expect(flask96.preserveCap).toBeCloseTo(0.96, 6);
		expect(flask96.preserve.effectiveValue).toBeCloseTo(0.96, 6);

		// Alchemy success rate: base 0.20 + Mercantile #7 (+0.10) + Astral 61031 (+0.05) + Alchemy skill level bonus
		expect(flask96.successRate).not.toBeNull();
		expect(flask96.successRate!.effectiveValue).toBeGreaterThan(0.35);
		expect(flask96.successRate!.effectiveValue).toBeLessThanOrEqual(1);

		// Echo: Animus always gets 0 even when Archmage has Echo > 0
		const echoSave = evaluateSaveState(
			makeSave({
				chronomancy: { eras: [{ id: 1, level: 100, stabilityPoints: 0 }] }, // 50 odd => +0.075 Echo
			}),
			catalog,
		);
		expect(evaluateActionStats(catalog, echoSave, 1, { actor: "archmage" }).echo.effectiveValue).toBeGreaterThan(0);
		expect(evaluateActionStats(catalog, echoSave, 1, { actor: "animus" }).echo.effectiveValue).toBe(0);

		// Attunement Mana Cost reduction: Ember Spark (1200, base 7) at AL 100 (-50% mana cost)
		const attSave = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [15] },
				actionUnlock: { unlockedActions: [1200] },
				xp: { actionExperience: [{ actionId: 1200, actionLevel: 100, experience: 0 }] },
			}),
			catalog,
		);
		const ember100 = evaluateActionStats(catalog, attSave, 1200);
		expect(ember100.manaCost).not.toBeNull();
		// 7 * (1 - 0.5) = 3.5
		expect(ember100.manaCost!.effectiveValue).toBeCloseTo(3.5, 5);
	});

	it("applies Potent Elixirs (3011), Experience Medallion (1218), Skilling Tome registration, and does not leak Spell Tome into global 2869/2022", () => {
		const save = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [1, 15, 17] },
				actionUnlock: { unlockedActions: [1, 1200, 1414] },
				conceptUpgrades: { upgrades: { "3011": 4 } }, // Potent Elixirs Lv 4 => x1.20 elixir strength
				elixirs: { selectedElixirs: { "1": 850 } }, // Wisp Elixir: base x1.10 -> 1 + 0.10 * 1.20 = x1.12
				inventory: { items: [[850, 10]] },
				battle: {
					loadout: {
						skillingArtifactId: 1218, // Experience Medallion: +20% Wizard XP on 2863
						skillingTomeId: 721, // Ice Manual: Attunement Output x1.25 (2073 @ 15)
						spellTomeId: 745, // Tempest Compendium: combat slot must NOT leak into global 2869 or 2022
					},
				},
			}),
			catalog,
		);

		const engine = buildBonusEngine(catalog, save);
		// Spell Tome does not register into global 2869 or 2022
		expect(engine.evaluateGlobal(2869, "archmage").effectiveValue).toBeCloseTo(1, 5);
		expect(engine.evaluateGlobal(2022, "archmage").effectiveValue).toBeCloseTo(0, 5);
		// Skilling Tome 721 registers Attunement Output x1.25 on 2073 @ 15
		expect(engine.evaluateSkill(15, 2073, "archmage").effectiveValue).toBeCloseTo(1.25, 5);

		// Potent Elixirs scales Wisp Elixir from 1.10 to 1.12
		const study = evaluateActionStats(catalog, save, 1);
		const elixirFactor = study.xp.factors.find((f) => f.sourceCategory === "elixir");
		expect(elixirFactor).toBeDefined();
		expect(elixirFactor!.value).toBeCloseTo(1.12, 5);

		// Experience Medallion (1218) grants +20% additive on Wizard XP (2863) for Academy lectures
		const lecture = evaluateActionStats(catalog, save, 1414);
		expect(lecture.wizardXp).not.toBeNull();
		const artFactor = lecture.wizardXp!.factors.find((f) => f.id === "2863:artifact:1218");
		expect(artFactor).toBeDefined();
		expect(artFactor!.value).toBeCloseTo(0.2, 5);
	});

	it("groups, scales, and caps Sigil Passives (AJe + Zee), registers Wizard additionalBonusIds without Commander/Acolyte 2022 leak, and applies Attunement Elemental Synergy", () => {
		const allSigilItems: [number, number][] = catalog.sigilPassives.map((s) => [s.itemId, 1]);
		const save = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [1, 15] },
				actionUnlock: { unlockedActions: [1220, 1200] },
				shop: { attunementElementalSynergyPurchased: true },
				map: {
					currentLocationId: 202, // Icicle Forest (ice)
					locationProgress: [{ locationId: 1, victories: 10, conquered: true }],
				},
				xp: {
					actionExperience: [{ actionId: 1220, actionLevel: 59, experience: 0 }], // -27.5% AL mana reduction
				},
				inventory: { items: allSigilItems },
				wizards: {
					wizards: [
						// Miravel (1001, manager) has bonusId 2252 + additionalBonusIds [2850, 2851, 2852]
						[
							1001,
							{
								wizardId: 1001,
								isUnlocked: true,
								level: 30,
								xp: 0,
								xpToNextLevel: 100,
								currentRole: "manager",
							},
						],
						// Voltaris (1002, commander) registers 2867 burstForce ONLY, NOT 2022 cast speed
						[
							1002,
							{
								wizardId: 1002,
								isUnlocked: true,
								level: 30,
								xp: 0,
								xpToNextLevel: 100,
								currentRole: "commander",
							},
						],
					],
				},
				worldEngine: { allocated: [61038] }, // Elemental Contrast (2932): x1.2 mismatched output
			}),
			catalog,
		);

		const engine = buildBonusEngine(catalog, save);

		// All 38 sigils owned -> Global Rate (2060) scales by 0.1 (raw sum 1.77 -> x1.177), Spell Damage (2020) scales by 0.3 (1.2634), Enemy Dmg Red (2520) = min(0.05, 0.094*0.5 = 0.047)
		expect(engine.evaluateGlobal(2060, "archmage").effectiveValue).toBeCloseTo(1.177, 5);
		expect(engine.evaluateGlobal(2020, "archmage").effectiveValue).toBeCloseTo(1.2634, 4);
		expect(engine.evaluateGlobal(2520, "archmage").effectiveValue).toBeCloseTo(0.047, 5);

		// In Echo Workshop (60003, sigil x1.25), Spell Damage (2020: 0.2634 * 1.25 = 0.32925) and Enemy Dmg Red (2520: 0.047 * 1.25 = 0.05875) both hit their hard caps (0.30 and 0.05)!
		const echoSave = evaluateSaveState(
			makeSave({
				activeGameMode: "standard_ng_plus_1",
				inventory: { items: allSigilItems },
				worldEngine: {
					attempt: {
						id: "echo1",
						parentId: null,
						sequence: 1,
						worldId: 60003,
						definitionRevision: 1,
						startedAt: 1,
						endedAt: null,
						completion: 0,
						status: "active",
					},
				},
			}),
			catalog,
		);
		const echoEngine = buildBonusEngine(catalog, echoSave);
		expect(echoEngine.evaluateGlobal(2020, "archmage").effectiveValue).toBeCloseTo(1.3, 5);
		expect(echoEngine.evaluateGlobal(2520, "archmage").effectiveValue).toBeCloseTo(0.05, 5);
		// Default base values for Crit Damage (2024) and Starting Levels (2946, 2947)
		expect(engine.getBonusMeta(2024).baseValue).toBe(1.5);
		expect(engine.getBonusMeta(2946).baseValue).toBe(1);
		expect(engine.getBonusMeta(2947).baseValue).toBe(1);

		// Miravel registers across all 4 Epiphany bonus IDs identically
		const mir2252 = engine.evaluateGlobal(2252, "archmage").effectiveValue;
		expect(mir2252).toBeGreaterThan(0.05);
		expect(engine.evaluateGlobal(2850, "archmage").effectiveValue).toBeCloseTo(mir2252, 6);
		expect(engine.evaluateGlobal(2851, "archmage").effectiveValue).toBeCloseTo(mir2252, 6);
		expect(engine.evaluateGlobal(2852, "archmage").effectiveValue).toBeCloseTo(mir2252, 6);

		// Commander Voltaris does NOT register 2022 cast speed (only sigil passives are on 2022)
		const cast2022 = engine.evaluateGlobal(2022, "archmage");
		expect(cast2022.factors.some((f) => f.sourceCategory === "wizard")).toBe(false);

		// Attunement Ice Frost Wisp (1220, base 14 mana, AL 59 = -27.5%) on Ice location 202 -> -25% synergy => 14 * 0.475 = 6.65 mana & x1.25 synergy rate
		const frostWisp = evaluateActionStats(catalog, save, 1220);
		expect(frostWisp.manaCost!.effectiveValue).toBeCloseTo(6.65, 5);
		expect(frostWisp.rate.factors.find((f) => f.id === "2870:attunement:synergyRate")?.value).toBeCloseTo(1.25, 5);

		// Mismatched Fire Ember Spark (1200) on Ice location 202 gets Elemental Contrast (x1.2 output) and no synergy
		const emberSpark = evaluateActionStats(catalog, save, 1200);
		expect(emberSpark.rate.factors.some((f) => f.id === "2870:attunement:synergyRate")).toBe(false);
		expect(emberSpark.output.factors.some((f) => f.bonusId === 2932)).toBe(true);
	});

	it("keeps raw listedGold in Codex mode and applies Shop Discount + Skill Scholarships in Save mode", () => {
		const attunement = catalog.skillById.get(15)!;
		const meditation = catalog.skillById.get(6)!;
		const mercantile = catalog.skillById.get(14)!;
		const diplomacy = catalog.skillById.get(16)!;
		const research = catalog.skillById.get(1)!;

		// Codex mode (save === null): always returns raw catalog listedGold (0 for starter Research)
		expect(computeEffectiveSkillUnlockGold(catalog, null, research)).toBe(0);
		expect(computeEffectiveSkillUnlockGold(catalog, null, attunement)).toBe(250);
		expect(computeEffectiveSkillUnlockGold(catalog, null, meditation)).toBe(3_500);
		expect(computeEffectiveSkillUnlockGold(catalog, null, mercantile)).toBe(50_000_000);
		expect(computeEffectiveSkillUnlockGold(catalog, null, diplomacy)).toBe(230_000_000);

		// Save mode with no discounts: matches listedGold across all 12 lockable skills
		const plainSave = evaluateSaveState(makeSave(), catalog);
		for (const skill of catalog.skills) {
			expect(computeEffectiveSkillUnlockGold(catalog, plainSave, skill)).toBe(
				skill.unlock?.listedGold ?? 0,
			);
		}

		// Save mode with Shop Discount 2051 = x1.20 (Concept Upgrade 3038 Lv 4):
		// Mercantile uses unrounded rawListedGold (~52.237M / 1.2 -> 45M, not 40M); Attunement ignores 2051
		const disc120Save = evaluateSaveState(
			makeSave({ conceptUpgrades: { upgrades: { "3038": 4 } } }),
			catalog,
		);
		expect(computeEffectiveSkillUnlockGold(catalog, disc120Save, attunement)).toBe(250);
		expect(computeEffectiveSkillUnlockGold(catalog, disc120Save, mercantile)).toBe(45_000_000);

		// Save mode with Shop Discount 2051 = x1.25 (3038 Lv 5) + Skill Scholarships 2925 = x0.8 (Astral Web 61050):
		// Attunement skips 2051 -> floor(250 * 0.8) = 200
		// Meditation: roundShopGold(floor(3500 / 1.25)) = 3000 -> floor(3000 * 0.8) = 2400
		// Diplomacy: roundShopGold(floor(230047060.63 / 1.25)) = 180_000_000 -> floor(180M * 0.8) = 144_000_000
		const combinedSave = evaluateSaveState(
			makeSave({
				conceptUpgrades: { upgrades: { "3038": 5 } },
				worldEngine: { allocated: [61050] },
			}),
			catalog,
		);
		expect(computeEffectiveSkillUnlockGold(catalog, combinedSave, attunement)).toBe(200);
		expect(computeEffectiveSkillUnlockGold(catalog, combinedSave, meditation)).toBe(2_400);
		expect(computeEffectiveSkillUnlockGold(catalog, combinedSave, diplomacy)).toBe(144_000_000);
	});

	it("preserves percent unit in BonusEngine and keeps combineBreakdown algebra consistent across multiple additive buckets", () => {
		const engine = buildBonusEngine(catalog, evaluateSaveState(makeSave(), catalog));

		// Empty and populated percent-formatted bonuses must report unit: "percent" (not "flat")
		expect(engine.evaluateGlobal(2040).unit).toBe("percent");
		expect(engine.evaluateGlobal(2100).unit).toBe("percent");
		expect(engine.evaluateGlobal(2420).unit).toBe("percent");
		engine.registerGlobal({
			id: "test:echo",
			bonusId: 2420,
			label: "Test Echo",
			sourceCategory: "skill",
			channel: "additive",
			value: 0.15,
			actorScope: "all",
		});
		const echoEval = engine.evaluateGlobal(2420);
		expect(echoEval.unit).toBe("percent");
		expect(echoEval.effectiveValue).toBeCloseTo(0.15, 6);

		// Combining two independent +50% additive buckets multiplies them to x2.25 and maintains multProd * (1 + addSum) === combinedMultiplier
		const partA = new BonusContainer(2001, "Global", 1, "multiplier");
		partA.register({
			id: "a",
			bonusId: 2001,
			label: "Part A",
			sourceCategory: "skill",
			channel: "additive",
			value: 0.5,
			actorScope: "all",
		});
		const partB = new BonusContainer(2071, "Skill", 1, "multiplier");
		partB.register({
			id: "b",
			bonusId: 2071,
			label: "Part B",
			sourceCategory: "skill",
			channel: "additive",
			value: 0.5,
			actorScope: "all",
		});
		const merged = combineBreakdown("Combined XP", 10, [partA.evaluate(), partB.evaluate()], [], "xp");
		expect(merged.combinedMultiplier).toBeCloseTo(2.25, 6);
		expect(merged.effectiveValue).toBeCloseTo(22.5, 6);
		expect(merged.multiplicativeProduct * (1 + merged.additiveSum)).toBeCloseTo(
			merged.combinedMultiplier,
			6,
		);
		expect(merged.multiplicativeProduct).toBeCloseTo(2.25, 6);
		expect(merged.additiveSum).toBe(0);
	});

	it("exposes consistent lockedCount on every specialized skill domain view model", () => {
		const save = evaluateSaveState(
			makeSave({ unlock: { unlockedSkills: [1, 6, 8, 9, 10, 12, 13, 14, 16] } }),
			catalog,
		);
		const evaluators = Object.values(SPECIALIZED_SKILL_EVALUATORS);
		expect(evaluators).toHaveLength(8);
		for (const evaluator of evaluators) {
			if (!evaluator) continue;
			expect(evaluator(catalog, null).lockedCount).toBeGreaterThanOrEqual(0);
			expect(evaluator(catalog, save).lockedCount).toBeGreaterThanOrEqual(0);
		}
	});

	it("applies Remove Ads + XP Boost (packId 1) as x1.5 multiplicative Global Experience Gain for all actors", () => {
		const save = evaluateSaveState(
			makeSave({
				iap: { purchasedPacks: [1, 103] }, // Remove Ads (x1.5 XP) + VIP 4 (x1.1 XP)
			}),
			catalog,
		);
		const engine = buildBonusEngine(catalog, save);
		const archmageXp = engine.evaluateGlobal(2001, "archmage");
		expect(archmageXp.effectiveValue).toBeCloseTo(1.5 * 1.1, 5);
		expect(archmageXp.factors.some((f) => f.id === "2001:iap:ad_remover")).toBe(true);
		expect(engine.evaluateGlobal(2001, "animus").effectiveValue).toBeCloseTo(1.5 * 1.1, 5);
	});
});
