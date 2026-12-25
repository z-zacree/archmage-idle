import { createBaseBreakdown, evaluateActionStats, getBonusEngine } from "../bonusEngine";
import type { Catalog } from "../catalog";
import { BONUS_IDS, ITEM_IDS } from "../ids";
import { clamp, combineBreakdown } from "../stationBreakdown";
import type {
	BonusFactor,
	EvaluatedSave,
	MeditationConceptGroup,
	MeditationData,
	StatBreakdown,
} from "../types";

export function evaluateMeditationData(
	catalog: Catalog,
	save: EvaluatedSave | null,
): MeditationData {
	const realSave = save?.isCodexSimulation ? null : save;
	const engine = realSave ? getBonusEngine(catalog, realSave) : undefined;

	let totalUpgradeRanks = 0;
	let maxUpgradeRanks = 0;

	const concepts: MeditationConceptGroup[] = catalog.concepts.map((concept) => {
		const actionId = concept.actionId ?? concept.id;
		const action = catalog.actionById.get(actionId);
		if (!action) {
			throw new Error(`Catalog missing Meditation concept action ${actionId}`);
		}
		const stats = evaluateActionStats(catalog, save, actionId);
		const conceptActionLevel = stats.actionLevel;

		const silverBase =
			action.itemOutputs.find((o) => o.itemId === ITEM_IDS.SILVER_STONE)?.chance ?? 0.05;
		const goldBase =
			action.itemOutputs.find((o) => o.itemId === ITEM_IDS.GOLD_STONE)?.chance ?? 0.01;

		let silverStoneChance: StatBreakdown;
		let goldStoneChance: StatBreakdown;

		if (!realSave || !engine) {
			silverStoneChance = createBaseBreakdown("Silver Stone Chance", silverBase, "percent");
			goldStoneChance = createBaseBreakdown("Gold Stone Chance", goldBase, "percent");
		} else {
			const alSteps = Math.floor(conceptActionLevel / 5);
			const alFactors: BonusFactor[] =
				alSteps > 0
					? [
							{
								id: `${BONUS_IDS.CONCEPT_STONE_CHANCE}:al:${actionId}`,
								bonusId: BONUS_IDS.CONCEPT_STONE_CHANCE,
								label: `Action Lv ${conceptActionLevel} Bonus`,
								sourceCategory: "actionLevel",
								channel: "additive",
								value: alSteps * 0.02,
								actorScope: "all",
							},
						]
					: [];

			const stoneBd = engine.evaluateGlobal(
				BONUS_IDS.CONCEPT_STONE_CHANCE,
				"archmage",
				alFactors,
			);

			const rawSilver = combineBreakdown("Silver Stone Chance", silverBase, [stoneBd], [], "percent");
			silverStoneChance = {
				...rawSilver,
				effectiveValue: clamp(rawSilver.effectiveValue, 0, 1),
			};

			const rawGold = combineBreakdown("Gold Stone Chance", goldBase, [stoneBd], [], "percent");
			goldStoneChance = {
				...rawGold,
				effectiveValue: clamp(rawGold.effectiveValue, 0, 1),
			};
		}

		const upgrades = concept.upgrades.map((u) => {
			const rank = realSave ? (realSave.conceptLevels.get(u.id) ?? 0) : 0;
			totalUpgradeRanks += rank;
			maxUpgradeRanks += u.maxLevel;
			const unlocked = realSave
				? stats.unlocked && conceptActionLevel >= u.requiredActionLevel
				: u.requiredActionLevel <= 1 && stats.unlocked;
			return {
				id: u.id,
				conceptId: concept.id,
				conceptName: concept.name,
				name: u.name,
				description: u.description,
				rank,
				maxLevel: u.maxLevel,
				requiredActionLevel: u.requiredActionLevel,
				conceptActionLevel,
				unlocked,
				stoneItemId: u.stoneItemId ?? ITEM_IDS.SILVER_STONE,
				baseStoneCost: u.baseStoneCost ?? 1,
				epiphanyItemId: u.epiphanyItemId ?? null,
				baseEpiphanyCost: u.baseEpiphanyCost ?? 0,
			};
		});

		return {
			conceptId: concept.id,
			name: concept.name,
			description: concept.description,
			action,
			stats,
			silverStoneChance,
			goldStoneChance,
			upgrades,
		};
	});

	const lockedCount =
		concepts.filter((c) => !c.stats.unlocked).length +
		concepts.reduce((sum, c) => sum + c.upgrades.filter((u) => !u.unlocked).length, 0);

	return {
		isCodexMode: realSave === null,
		concepts,
		totalUpgradeRanks,
		maxUpgradeRanks,
		lockedCount,
	};
}
