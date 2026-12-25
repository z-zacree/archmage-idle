import { createBaseBreakdown, evaluateActionStats, getBonusEngine } from "../bonusEngine";
import type { Catalog } from "../catalog";
import { BONUS_IDS, SKILL_IDS } from "../ids";
import { clamp } from "../stationBreakdown";
import type {
	BonusFactor,
	EvaluatedSave,
	SigilryActionView,
	SigilryData,
	SigilryOutcomeTier,
	SigilryOutcomeView,
	SigilryShape,
	SigilryShapeGroup,
	SigilrySubstrate,
	StatBreakdown,
} from "../types";

const SIGILRY_SHAPES: readonly { shape: SigilryShape; label: string }[] = [
	{ shape: "circle", label: "Circle" },
	{ shape: "triangle", label: "Triangle" },
	{ shape: "square", label: "Square" },
	{ shape: "pentagon", label: "Pentagon" },
	{ shape: "hexagon", label: "Hexagon" },
];

export const SIGILRY_SUBSTRATES: readonly { id: SigilrySubstrate; label: string }[] = [
	{ id: "paper", label: "Paper" },
	{ id: "stone", label: "Stone" },
	{ id: "bone", label: "Bone" },
	{ id: "essence", label: "Essence" },
];

function classifySigilOutcomeTier(itemId: number, actionUniqueId: number): SigilryOutcomeTier {
	if (itemId >= 1030 && itemId <= 1034) return "cracked";
	if (itemId >= 1040 && itemId <= 1043) return "inert";
	if (itemId >= 1000 && itemId <= 1004) return "perfect";
	if (itemId === actionUniqueId) return "unique";
	return "utility";
}

export function evaluateSigilryData(catalog: Catalog, save: EvaluatedSave | null): SigilryData {
	const realSave = save?.isCodexSimulation ? null : save;
	const engine = realSave ? getBonusEngine(catalog, realSave) : undefined;
	const sigilrySkillLevel = realSave ? (realSave.skills.get(SKILL_IDS.SIGILRY)?.level ?? 1) : 1;
	const globalHarmonization = engine
		? engine.evaluateGlobal(BONUS_IDS.HARMONIZATION, "archmage")
		: createBaseBreakdown("Global Harmonization", 0, "flat");
	const sigilrySuccessBonus = engine
		? engine.evaluateGlobal(BONUS_IDS.STEADY_SCRIBING, "archmage")
		: null;
	const unownedWeightMult = engine
		? engine.evaluateGlobal(BONUS_IDS.MISSING_PIECES, "archmage").effectiveValue
		: 1;

	const sigilryActions = (catalog.actionsBySkillId.get(SKILL_IDS.SIGILRY) ?? []).filter(
		(a) => a.sigilryConfig != null,
	);
	const byKey = new Map<string, (typeof sigilryActions)[number]>();
	for (const act of sigilryActions) {
		if (act.sigilryConfig) {
			byKey.set(`${act.sigilryConfig.shape}:${act.sigilryConfig.substrate}`, act);
		}
	}

	const shapes: SigilryShapeGroup[] = SIGILRY_SHAPES.map(({ shape, label }) => {
		const buildSubstrateAction = (substrate: SigilrySubstrate): SigilryActionView => {
			const action = byKey.get(`${shape}:${substrate}`);
			if (!action || !action.sigilryConfig) {
				throw new Error(`Catalog missing Sigilry action for ${shape}:${substrate}`);
			}
			const cfg = action.sigilryConfig;
			const stats = evaluateActionStats(catalog, save, action.id);
			const difficulty = action.sigilryDifficulty ?? 100;

			let harmonization: StatBreakdown;
			let successRate: StatBreakdown;

			if (!realSave || !engine) {
				const baseHarm = 2; // Sigilry Lv 1 + Action Lv 1
				harmonization = createBaseBreakdown("Harmonization", baseHarm, "flat");
				const baseSuccess = clamp(baseHarm / Math.max(1, difficulty), 0, 1);
				successRate = createBaseBreakdown("Scribing Success Rate", baseSuccess, "percent");
			} else {
				const harmExtra: BonusFactor[] = [
					{
						id: `${BONUS_IDS.HARMONIZATION}:sigilry:skillLevel`,
						bonusId: BONUS_IDS.HARMONIZATION,
						label: `Sigilry Skill Lv ${sigilrySkillLevel}`,
						sourceCategory: "skill",
						channel: "additive",
						value: sigilrySkillLevel,
						actorScope: "all",
					},
					{
						id: `${BONUS_IDS.HARMONIZATION}:sigilry:actionLevel:${action.id}`,
						bonusId: BONUS_IDS.HARMONIZATION,
						label: `Action Lv ${stats.actionLevel}`,
						sourceCategory: "actionLevel",
						channel: "additive",
						value: stats.actionLevel,
						actorScope: "all",
					},
				];
				const harmBd = engine.evaluateGlobal(BONUS_IDS.HARMONIZATION, "archmage", harmExtra);
				harmonization = {
					...harmBd,
					label: "Harmonization",
					unit: "flat",
				};

				const baseSuccess = clamp(harmonization.effectiveValue / Math.max(1, difficulty), 0, 1);
				const bonusSuccess = sigilrySuccessBonus?.effectiveValue ?? 0;
				const effSuccess = clamp(baseSuccess + bonusSuccess, 0, 1);
				successRate = {
					label: "Scribing Success Rate",
					baseValue: baseSuccess,
					effectiveValue: effSuccess,
					multiplicativeProduct: sigilrySuccessBonus?.multiplicativeProduct ?? 1,
					additiveSum: bonusSuccess,
					combinedMultiplier: 1,
					factors: sigilrySuccessBonus?.factors ?? [],
					unit: "percent",
					note: `Harmonization ${Math.round(harmonization.effectiveValue)} / Difficulty ${difficulty}`,
				};
			}

			const rawOutcomes = action.sigilryOutcomes ?? [];
			const weighted = rawOutcomes.map((o) => {
				const tier = classifySigilOutcomeTier(o.itemId, cfg.actionUniqueId);
				const ownedQty = realSave ? (realSave.inventory.get(o.itemId) ?? 0) : null;
				const discovered = realSave ? realSave.discoveredItems.has(o.itemId) : false;
				const eligibleForUnownedBoost =
					realSave != null &&
					unownedWeightMult > 1 &&
					tier !== "cracked" &&
					tier !== "inert" &&
					(ownedQty ?? 0) === 0;
				const weight = o.chance * (eligibleForUnownedBoost ? unownedWeightMult : 1);
				return {
					itemId: o.itemId,
					tier,
					baseChance: o.chance,
					amount: o.amount,
					ownedQty,
					discovered,
					weightBoosted: eligibleForUnownedBoost,
					weight,
				};
			});
			const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0) || 1;
			const outcomes: SigilryOutcomeView[] = weighted.map((w) => ({
				itemId: w.itemId,
				tier: w.tier,
				baseChance: w.baseChance,
				effectiveChance: w.weight / totalWeight,
				amount: w.amount,
				ownedQty: w.ownedQty,
				discovered: w.discovered,
				weightBoosted: w.weightBoosted,
			}));

			return {
				action,
				shape,
				substrate,
				stats,
				difficulty,
				harmonization,
				successRate,
				backfireStunMs: action.backfireStunMs ?? 2000,
				goldCost: action.goldCost ?? 0,
				outcomes,
			};
		};

		const actionsBySubstrate: Record<SigilrySubstrate, SigilryActionView> = {
			paper: buildSubstrateAction("paper"),
			stone: buildSubstrateAction("stone"),
			bone: buildSubstrateAction("bone"),
			essence: buildSubstrateAction("essence"),
		};

		return { shape, label, actionsBySubstrate };
	});

	let lockedCount = 0;
	for (const shape of shapes) {
		for (const act of Object.values(shape.actionsBySubstrate)) {
			if (!act.stats.unlocked) lockedCount += 1;
		}
	}

	return {
		isCodexMode: realSave === null,
		sigilrySkillLevel,
		globalHarmonization,
		shapes,
		lockedCount,
	};
}
