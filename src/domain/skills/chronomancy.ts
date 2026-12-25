import {
	computeEraStabilityBonuses,
	createBaseBreakdown,
	evaluateActionStats,
	getBonusEngine,
} from "../bonusEngine";
import type { Catalog } from "../catalog";
import { BONUS_IDS, ITEM_IDS, SKILL_IDS } from "../ids";
import { asFactorMultiplier, clamp, combineBreakdown } from "../stationBreakdown";
import type {
	ChronomancyData,
	ChronomancyEraView,
	ChronomancyStabilizeView,
	ChronomancyWarpView,
	EvaluatedSave,
	StatBreakdown,
} from "../types";

const CHRONO_ERAS: readonly { id: number; name: string }[] = [
	{ id: 1, name: "Present" },
	{ id: 2, name: "Past" },
	{ id: 3, name: "Future" },
	{ id: 4, name: "Void" },
];

const WARP_TARGET_LABELS: Record<number, string> = {
	800: "Combat Speed",
	801: "Bazaar Speed",
	802: "Academy Speed",
	803: "Warp Token Craft",
	804: "Combat + Bazaar + Academy",
};

const STABILIZE_TARGET_ERAS: Record<number, number[]> = {
	805: [1],
	806: [2],
	807: [3],
	808: [4],
	809: [1, 2],
	810: [3, 4],
	811: [1, 4],
	812: [2, 3],
	813: [1, 2, 3, 4],
};

export function evaluateChronomancyData(
	catalog: Catalog,
	save: EvaluatedSave | null,
): ChronomancyData {
	const realSave = save?.isCodexSimulation ? null : save;
	const engine = realSave ? getBonusEngine(catalog, realSave) : undefined;
	const chronoActions = catalog.actionsBySkillId.get(SKILL_IDS.CHRONOMANCY) ?? [];

	const rawLevels = CHRONO_ERAS.map((e) => (realSave ? (realSave.eraLevels[e.id] ?? 0) : 0));
	const minEraLevel = Math.min(...rawLevels);
	const eras: ChronomancyEraView[] = CHRONO_ERAS.map((e, idx) => ({
		id: e.id,
		name: e.name,
		level: rawLevels[idx],
		maxLevel: 100,
		isLeastStable: rawLevels[idx] === minEraLevel,
	}));
	const totalStability = realSave ? realSave.totalEraStability : 0;

	let expRatio = 0;
	if (realSave) {
		const sumAl = chronoActions.reduce((s, a) => s + (realSave.actionLevels.get(a.id) ?? 1), 0);
		expRatio = clamp(sumAl / (Math.max(1, chronoActions.length) * 100), 0, 1);
	}

	const eraEchoMultBd = engine
		? engine.evaluateGlobal(BONUS_IDS.RESONANT_TIMELINE, "archmage")
		: null;
	const { oddLevels, evenLevels, castSpeedBonus } = computeEraStabilityBonuses(
		totalStability,
		eraEchoMultBd?.effectiveValue ?? 1,
	);
	const baseEcho = Math.min(oddLevels * 0.0015, 0.3);

	const eraEchoBonus: StatBreakdown =
		!realSave || !eraEchoMultBd
			? createBaseBreakdown("Era Stability Echo", 0, "percent")
			: {
					label: "Era Stability Echo",
					baseValue: baseEcho,
					effectiveValue: baseEcho * eraEchoMultBd.effectiveValue,
					multiplicativeProduct: eraEchoMultBd.multiplicativeProduct,
					additiveSum: eraEchoMultBd.additiveSum,
					combinedMultiplier: eraEchoMultBd.combinedMultiplier,
					factors: eraEchoMultBd.factors,
					unit: "percent",
					note: `${oddLevels} odd Stability levels × 0.15% (cap 30% base)`,
				};

	const eraCastSpeedBonus: StatBreakdown = !realSave
		? createBaseBreakdown("Era Wizard Cast Speed", 0, "percent")
		: {
				...createBaseBreakdown("Era Wizard Cast Speed", castSpeedBonus, "percent"),
				note: `${evenLevels} even Stability levels × 0.15% (cap 30%)`,
			};

	const globalPotency = engine
		? engine.evaluateGlobal(BONUS_IDS.CHRONOMANCY_POTENCY, "archmage")
		: createBaseBreakdown("Chronomancy Potency", 0, "percent");
	const stabilityProdBd = engine
		? engine.evaluateGlobal(BONUS_IDS.STABILITY_PRODUCTION, "archmage")
		: createBaseBreakdown("Stability Production", 1, "multiplier");
	const catchUpBd = engine
		? engine.evaluateGlobal(BONUS_IDS.TIMELINE_CATCHUP, "archmage")
		: createBaseBreakdown("Timeline Catch-Up", 1, "multiplier");

	const makePotencyWithAl = (actionId: number, actionLevel: number): StatBreakdown => {
		const alPotency = actionLevel * 0.005;
		return engine
			? engine.evaluateGlobal(BONUS_IDS.CHRONOMANCY_POTENCY, "archmage", [
					{
						id: `${BONUS_IDS.CHRONOMANCY_POTENCY}:al:${actionId}`,
						bonusId: BONUS_IDS.CHRONOMANCY_POTENCY,
						label: `Action Lv ${actionLevel} Potency`,
						sourceCategory: "actionLevel",
						channel: "additive",
						value: alPotency,
						actorScope: "all",
					},
				])
			: createBaseBreakdown("Chronomancy Potency", alPotency, "percent");
	};

	const warpActions: ChronomancyWarpView[] = chronoActions
		.filter((a) => a.category === "warp")
		.map((action) => {
			const stats = evaluateActionStats(catalog, save, action.id);
			const targetLabel = WARP_TARGET_LABELS[action.id] ?? "Warp";
			if (!action.warpSpec) {
				return { action, stats, targetLabel, warpMultiplier: null };
			}
			const { baseMult, maxMult } = action.warpSpec;
			if (!realSave) {
				return {
					action,
					stats,
					targetLabel,
					warpMultiplier: createBaseBreakdown(targetLabel, baseMult, "multiplier"),
				};
			}
			const scaledBase = baseMult + (maxMult - baseMult) * expRatio;
			const potencyWithAl = makePotencyWithAl(action.id, stats.actionLevel);
			const warpMultiplier = combineBreakdown(
				targetLabel,
				scaledBase,
				[asFactorMultiplier(potencyWithAl)],
				[],
				"multiplier",
				`Range ×${baseMult}-×${maxMult} at ${(expRatio * 100).toFixed(1)}% Chrono AL`,
			);
			return { action, stats, targetLabel, warpMultiplier };
		});

	const stabilizeActions: ChronomancyStabilizeView[] = chronoActions
		.filter((a) => a.category === "stabilize")
		.map((action) => {
			const stats = evaluateActionStats(catalog, save, action.id);
			const targetEraIds = STABILIZE_TARGET_ERAS[action.id] ?? [1];
			const targetEraLabels = targetEraIds.map(
				(id) => CHRONO_ERAS.find((e) => e.id === id)?.name ?? `Era ${id}`,
			);
			const timeCrystalCost =
				action.itemInputs.find((i) => i.itemId === ITEM_IDS.TIME_CRYSTAL)?.amount ?? 0;

			if (!realSave) {
				const stabilityPerCompletion =
					stats.output.factors.length > 0
						? {
								...combineBreakdown(
									"Stability / Completion",
									100,
									[stats.output],
									[],
									"flat",
									targetEraIds.length > 1
										? `Split evenly across ${targetEraIds.length} eras`
										: undefined,
								),
								effectiveValue: Number((100 * stats.output.effectiveValue).toFixed(1)),
							}
						: createBaseBreakdown("Stability / Completion", 100, "flat");
				return {
					action,
					stats,
					targetEraIds,
					targetEraLabels,
					timeCrystalCost,
					stabilityPerCompletion,
				};
			}

			const baseStab = 100 + 100 * expRatio;
			const potencyPart = asFactorMultiplier(makePotencyWithAl(action.id, stats.actionLevel));
			const targetsLeastStable = targetEraIds.some(
				(eraId) => eras.find((e) => e.id === eraId)?.isLeastStable,
			);
			const stabParts = [stats.output, stabilityProdBd, potencyPart];
			if (targetsLeastStable && catchUpBd.factors.length > 0) {
				stabParts.push(catchUpBd);
			}
			const combined = combineBreakdown(
				"Stability / Completion",
				baseStab,
				stabParts,
				[],
				"flat",
				targetEraIds.length > 1
					? `Split evenly across ${targetEraIds.length} eras`
					: undefined,
			);
			return {
				action,
				stats,
				targetEraIds,
				targetEraLabels,
				timeCrystalCost,
				stabilityPerCompletion: {
					...combined,
					effectiveValue: Number(combined.effectiveValue.toFixed(1)),
				},
			};
		});

	const lockedCount =
		warpActions.filter((a) => !a.stats.unlocked).length +
		stabilizeActions.filter((a) => !a.stats.unlocked).length;

	return {
		isCodexMode: realSave === null,
		eras,
		totalStability,
		maxStability: 400,
		expRatio,
		eraEchoBonus,
		eraCastSpeedBonus,
		potency: globalPotency,
		warpActions,
		stabilizeActions,
		lockedCount,
	};
}
