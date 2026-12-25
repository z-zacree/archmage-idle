import { describe, expect, it } from "vitest";
import { evaluateActionStats, evaluateSkillBonusSummary } from "./bonusEngine";
import { getCatalog } from "./catalog";
import { SKILL_IDS } from "./ids";
import { evaluateLocationStats, getActiveTonicSummary } from "./locations";
import { evaluateSaveState } from "./saveEvaluator";
import type { DecodedSave } from "./saveTypes";
import {
	applySimulationOverrides,
	computeCauldronConfigPreview,
	EMPTY_SIMULATION_OVERRIDES,
	getActivePotionSummary,
	getDefaultCauldronConfig,
	getDefaultCombatStageElement,
	getDefaultPotionId,
	getDefaultSkillElixirId,
	getDefaultTonicId,
	getEffectiveCombatStageElement,
} from "./simulationOverrides";
import { evaluateDiplomacyData, evaluateScavengingData } from "./skills";

function makeBaseSave(): ReturnType<typeof evaluateSaveState> {
	const catalog = getCatalog();
	const raw: DecodedSave = {
		version: 17,
		gameVersion: "3.2.6",
		timestamp: 1765000000000,
		activeGameMode: "standard",
		unlock: { unlockedSkills: [1, 3, 12, 15, 16] },
		actionUnlock: { unlockedActions: [1, 200, 1200] },
		xp: {
			actionExperience: [
				{ actionId: 1, actionLevel: 20, experience: 0 },
				{ actionId: 1200, actionLevel: 20, experience: 0 },
			],
		},
		elixirs: {
			selectedElixirs: {
				"1": 866, // Elder Scholar Elixir (yield x1.25)
			},
		},
		cauldron: {
			unlocked: true,
			burningEnabled: true,
			hearthUnlocked: true,
			crucibleUnlocked: false,
			hearthEnabled: true,
			crucibleEnabled: false,
			currentElement: "ice",
			currentTier: 2, // T3
		},
		inventory: {
			items: [[866, 10]], // owns 10 Elder Scholar, 0 Primordial Ember (871)
			totalFound: [[866, 10]],
		},
		map: {
			locationProgress: [{ locationId: 1, victories: 10, conquered: true }],
		},
	};
	return evaluateSaveState(raw, catalog);
}

describe("Elixir & Cauldron Simulation Overrides", () => {
	const catalog = getCatalog();

	it("returns exact baseSave reference when no overrides are active", () => {
		const save = makeBaseSave();
		expect(applySimulationOverrides(save, EMPTY_SIMULATION_OVERRIDES)).toBe(save);
		expect(applySimulationOverrides(null, EMPTY_SIMULATION_OVERRIDES)).toBeNull();
	});

	it("extracts default Cauldron and Elixir choices from a loaded save and defaults to Off/None in Codex mode", () => {
		const save = makeBaseSave();
		expect(getDefaultCauldronConfig(save)).toEqual({
			active: true,
			element: "ice",
			tier: 2,
			hearthEnabled: true,
			crucibleEnabled: false,
		});
		expect(getDefaultSkillElixirId(catalog, save, SKILL_IDS.RESEARCH)).toBe(866);
		expect(getDefaultSkillElixirId(catalog, save, SKILL_IDS.ATTUNEMENT)).toBeNull();

		expect(getDefaultCauldronConfig(null)).toEqual({
			active: false,
			element: "fire",
			tier: 0,
			hearthEnabled: false,
			crucibleEnabled: false,
		});
		expect(getDefaultSkillElixirId(catalog, null, SKILL_IDS.RESEARCH)).toBeNull();
	});

	it("allows simulating unowned Elixirs, clearing save Elixirs, and overriding Cauldron chambers/tiers in Save mode without mutating baseSave", () => {
		const baseSave = makeBaseSave();
		const baseSummary = evaluateSkillBonusSummary(catalog, baseSave, SKILL_IDS.RESEARCH);
		expect(baseSummary.activeElixir?.itemId).toBe(866);
		expect(baseSummary.cauldron.active).toBe(true);
		expect(baseSummary.cauldron.element).toBe("ice");
		expect(baseSummary.cauldron.tier).toBe(2);

		const baseAction = evaluateActionStats(catalog, baseSave, 1);

		// Override Research elixir to unowned Primordial Ember (871: x1.25 rate) and Cauldron to T6 Fire Hearth+Crucible (x3.00 XP)
		const overridden = applySimulationOverrides(baseSave, {
			elixirsBySkill: { [SKILL_IDS.RESEARCH]: 871 },
			cauldron: {
				active: true,
				element: "fire",
				tier: 5,
				hearthEnabled: true,
				crucibleEnabled: true,
			},
			tonicId: undefined,
		})!;

		const nextSummary = evaluateSkillBonusSummary(catalog, overridden, SKILL_IDS.RESEARCH);
		expect(nextSummary.activeElixir?.itemId).toBe(871);
		expect(nextSummary.activeElixir?.ownedQty).toBe(0);
		expect(nextSummary.cauldron.element).toBe("fire");
		expect(nextSummary.cauldron.tier).toBe(5);
		expect(nextSummary.cauldron.buffLabel).toBe("Experience ×3.00");

		const nextAction = evaluateActionStats(catalog, overridden, 1);
		// Faster action rate from Primordial Ember Elixir (x1.25)
		expect(nextAction.rate.effectiveValue).toBeCloseTo(baseAction.rate.effectiveValue * 1.25, 4);
		// XP multiplied by x3.00 from Fire T6 Hearth+Crucible Cauldron
		expect(nextAction.xp.factors.some((f) => f.sourceCategory === "cauldron")).toBe(true);
		// Base save remains untouched
		expect(baseSave.raw.elixirs?.selectedElixirs?.["1"]).toBe(866);
		expect(baseSave.raw.cauldron?.currentElement).toBe("ice");

		// Explicitly overriding Elixir to null removes save's equipped elixir
		const cleared = applySimulationOverrides(baseSave, {
			elixirsBySkill: { [SKILL_IDS.RESEARCH]: null },
			cauldron: {
				active: false,
				element: "ice",
				tier: 2,
				hearthEnabled: true,
				crucibleEnabled: false,
			},
			tonicId: undefined,
		})!;
		const clearedSummary = evaluateSkillBonusSummary(catalog, cleared, SKILL_IDS.RESEARCH);
		expect(clearedSummary.activeElixir).toBeNull();
		expect(clearedSummary.cauldron.active).toBe(false);
	});

	it("simulates Elixir and Cauldron in Codex mode across core and specialized skills while keeping isCodexMode true", () => {
		const codexSim = applySimulationOverrides(null, {
			elixirsBySkill: {
				[SKILL_IDS.RESEARCH]: 862, // Greater Wisp Elixir: x1.25 XP
				[SKILL_IDS.SCAVENGING]: 866, // Elder Scholar Elixir: x1.25 Output
			},
			cauldron: {
				active: true,
				element: "fire",
				tier: 5, // T6 Fire Hearth+Crucible: x3.00 XP
				hearthEnabled: true,
				crucibleEnabled: true,
			},
			tonicId: undefined,
		})!;

		// Core action: Research action 1 (base XP 10 -> 10 * 1.25 * 3 = 37)
		const researchStats = evaluateActionStats(catalog, codexSim, 1);
		expect(researchStats.isCodexMode).toBe(true);
		expect(researchStats.unlocked).toBe(true);
		expect(researchStats.xp.effectiveValue).toBe(Math.floor(researchStats.xp.baseValue * 1.25 * 3));

		// Specialized skill: Scavenging keeps isCodexMode = true & applies both Fire Cauldron XP and Elder Scholar Output
		const scavBase = evaluateScavengingData(catalog, null);
		const scavSim = evaluateScavengingData(catalog, codexSim);
		expect(scavSim.isCodexMode).toBe(true);
		expect(scavSim.locations[0].ownedArtifactQty).toBeNull();
		expect(scavSim.locations[0].xpBreakdown.effectiveValue).toBe(
			Math.floor(scavBase.locations[0].xpBreakdown.baseValue * 3),
		);
		expect(scavSim.locations[0].outputBreakdown.effectiveValue).toBeCloseTo(1.25, 4);

		// Specialized skill: Diplomacy applies global Fire Cauldron XP in Codex mode
		const dipBase = evaluateDiplomacyData(catalog, null);
		const dipSim = evaluateDiplomacyData(catalog, codexSim);
		expect(dipSim.isCodexMode).toBe(true);
		expect(dipSim.locations[0].xpBreakdown.effectiveValue).toBe(
			Math.floor(dipBase.locations[0].xpBreakdown.baseValue * 3),
		);
	});

	it("computes accurate cauldron buff previews across tiers and chambers", () => {
		expect(
			computeCauldronConfigPreview(catalog, {
				active: true,
				element: "fire",
				tier: 5,
				hearthEnabled: true,
				crucibleEnabled: true,
			}),
		).toEqual({ buffLabel: "Experience ×3.00", chambers: "Hearth+Crucible" });

		expect(
			computeCauldronConfigPreview(catalog, {
				active: false,
				element: "fire",
				tier: 5,
				hearthEnabled: true,
				crucibleEnabled: true,
			}).buffLabel,
		).toBeNull();
	});

	it("simulates Combat Tonics in both Save mode (including 0 owned) and Codex mode with Souls, Drop Chance overflow, and Drop Qty", () => {
		const baseSave = makeBaseSave();
		expect(getDefaultTonicId(catalog, baseSave)).toBeNull();
		expect(getDefaultTonicId(catalog, null)).toBeNull();

		// Save mode: simulate unowned Grandmaster Tonic (787: x2 Souls, x5 Chance, x2 Qty)
		const saveBaseLoc = evaluateLocationStats(catalog, baseSave, 1);
		const saveOverridden = applySimulationOverrides(baseSave, {
			elixirsBySkill: {},
			cauldron: null,
			tonicId: 787,
		})!;
		expect(getActiveTonicSummary(catalog, saveOverridden)).toEqual({
			itemId: 787,
			name: "Grandmaster Tonic",
			ownedQty: 0,
		});
		const saveTonicLoc = evaluateLocationStats(catalog, saveOverridden, 1);
		expect(saveTonicLoc.souls.effectiveValue).toBe(saveBaseLoc.souls.effectiveValue * 2);
		expect(saveTonicLoc.souls.factors.some((f) => f.sourceCategory === "tonic")).toBe(true);
		// Base save untouched
		expect(baseSave.raw.battle?.loadout?.tonicId).toBeUndefined();

		// Codex mode: simulate Soul Harvest Tonic (782: x5 Souls, x2 Chance, x2 Qty) while keeping isCodexMode true
		const codexBaseLoc = evaluateLocationStats(catalog, null, 1);
		const codexSim = applySimulationOverrides(null, {
			elixirsBySkill: {},
			cauldron: null,
			tonicId: 782,
		})!;
		const codexTonicLoc = evaluateLocationStats(catalog, codexSim, 1);
		expect(codexTonicLoc.isCodexMode).toBe(true);
		expect(codexTonicLoc.activeTonic?.itemId).toBe(782);
		expect(codexTonicLoc.souls.effectiveValue).toBe(
			Math.max(1, Math.floor(catalog.locationById.get(1)!.rawBaseSouls * 5)),
		);
		expect(codexTonicLoc.drops[0].quantity.effectiveValue).toBeGreaterThanOrEqual(
			codexBaseLoc.drops[0].quantity.effectiveValue * 2,
		);
	});

	it("simulates Combat Stage element, global Elixir, and Combat Flask overrides in Save and Codex modes", () => {
		const baseSave = makeBaseSave();
		// Base save has no currentLocationId -> default stage is neutral
		expect(getDefaultCombatStageElement(catalog, baseSave)).toBe("neutral");
		expect(getEffectiveCombatStageElement(catalog, baseSave)).toBe("neutral");
		expect(getDefaultPotionId(catalog, baseSave)).toBeNull();
		expect(getActivePotionSummary(catalog, baseSave)).toBeNull();

		// Codex simulation: Combat Stage = Fire enables Elemental Synergy (+25% rate, -25% mana) on Fire Attunement (1200)
		const codexBaseAtt = evaluateActionStats(catalog, null, 1200);
		const codexFireSim = applySimulationOverrides(null, {
			...EMPTY_SIMULATION_OVERRIDES,
			combatStageElement: "fire",
		})!;
		expect(getEffectiveCombatStageElement(catalog, codexFireSim)).toBe("fire");
		const codexFireAtt = evaluateActionStats(catalog, codexFireSim, 1200);
		expect(codexFireAtt.rate.effectiveValue).toBeCloseTo(codexBaseAtt.rate.effectiveValue * 1.25, 4);
		expect(codexFireAtt.manaCost!.effectiveValue).toBeCloseTo(
			codexBaseAtt.manaCost!.baseValue * 0.75,
			4,
		);
		expect(codexFireAtt.rate.factors.some((f) => f.id === "2870:attunement:synergyRate")).toBe(
			true,
		);

		// Global Elixir override applies across all skills without a per-skill override
		const globalElixirSim = applySimulationOverrides(baseSave, {
			...EMPTY_SIMULATION_OVERRIDES,
			globalElixirId: 871, // Primordial Ember Elixir (x1.25 rate)
		})!;
		const baseAtt = evaluateActionStats(catalog, baseSave, 1200);
		const simAtt = evaluateActionStats(catalog, globalElixirSim, 1200);
		expect(simAtt.rate.effectiveValue).toBeCloseTo(baseAtt.rate.effectiveValue * 1.25, 4);
		// Also replaces Research's save elixir (866) with global 871
		expect(
			evaluateSkillBonusSummary(catalog, globalElixirSim, SKILL_IDS.RESEARCH).activeElixir
				?.itemId,
		).toBe(871);

		// Flask (potion) override applies cleanly without mutating baseSave
		const flaskSim = applySimulationOverrides(baseSave, {
			...EMPTY_SIMULATION_OVERRIDES,
			potionId: 819, // Phoenixwrath Flask (x1.25 dmg, +25% cast)
		})!;
		expect(getActivePotionSummary(catalog, flaskSim)).toEqual({
			itemId: 819,
			name: "Phoenixwrath Flask",
			damageMultiplier: 1.25,
			wizardCastSpeedBonus: 0.25,
			ownedQty: 0,
		});
		expect(baseSave.raw.battle?.loadout?.potionId).toBeUndefined();

		// Combining Tonic + Flask preserves both loadout entries, and clearing global elixir via null removes save elixirs
		const combined = applySimulationOverrides(baseSave, {
			...EMPTY_SIMULATION_OVERRIDES,
			globalElixirId: null,
			elixirsBySkill: { [SKILL_IDS.ATTUNEMENT]: 871 },
			tonicId: 787,
			potionId: 819,
		})!;
		expect(
			evaluateSkillBonusSummary(catalog, combined, SKILL_IDS.RESEARCH).activeElixir,
		).toBeNull();
		expect(
			evaluateSkillBonusSummary(catalog, combined, SKILL_IDS.ATTUNEMENT).activeElixir?.itemId,
		).toBe(871);
		expect(getActiveTonicSummary(catalog, combined)?.itemId).toBe(787);
		expect(getActivePotionSummary(catalog, combined)?.itemId).toBe(819);

		// getDefaultCombatStageElement resolves currentLocationId element, and Save-One / autoPotionEnabled gate default flasks
		const stageAndFlaskSave = evaluateSaveState(
			{
				...baseSave.raw,
				map: { currentLocationId: 104 }, // Molten Cavern (fire)
				inventory: {
					items: [[819, 1]], // only 1 owned
					saveOneForAllItems: true,
				},
				battle: {
					autoPotionEnabled: true,
					loadout: { potionId: 819 },
				},
			},
			catalog,
		);
		expect(getDefaultCombatStageElement(catalog, stageAndFlaskSave)).toBe("fire");
		// Save-One reserves the single Flask so usable stock is 0 -> default is null
		expect(getDefaultPotionId(catalog, stageAndFlaskSave)).toBeNull();
	});
});
