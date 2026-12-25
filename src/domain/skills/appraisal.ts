import {
	createBaseBreakdown,
	evaluateActionStats,
	getArtifactStrength,
	getBonusEngine,
} from "../bonusEngine";
import type { Catalog } from "../catalog";
import { ACTION_IDS, BONUS_IDS, ITEM_IDS, SKILL_IDS } from "../ids";
import { combineBreakdown } from "../stationBreakdown";
import type {
	AppraisalData,
	BonusFactor,
	EvaluatedSave,
	LocationDef,
	StatBreakdown,
} from "../types";

export function evaluateAppraisalData(
	catalog: Catalog,
	save: EvaluatedSave | null,
): AppraisalData {
	const realSave = save?.isCodexSimulation ? null : save;
	const engine = realSave ? getBonusEngine(catalog, realSave) : undefined;
	const appraisalState = realSave?.skills.get(SKILL_IDS.APPRAISAL);
	const skillUnlocked = realSave ? Boolean(appraisalState?.unlocked) : true;
	const appraisalSkillLevel = appraisalState?.unlocked ? appraisalState.level : 1;

	const identifyAction = catalog.actionById.get(ACTION_IDS.IDENTIFY_ARTIFACT);
	if (!identifyAction) {
		throw new Error(`Catalog missing Appraisal Identify action ${ACTION_IDS.IDENTIFY_ARTIFACT}`);
	}
	const identifyStats = evaluateActionStats(catalog, save, ACTION_IDS.IDENTIFY_ARTIFACT);
	const outcomeLevelRed = engine
		? engine.evaluateGlobal(BONUS_IDS.APPRAISAL_OUTCOME_LEVEL_RED, "archmage").effectiveValue
		: 0;
	const secondOutcomeThreshold = Math.max(1, 5 - outcomeLevelRed);

	const curioStudyXpBonus = engine
		? engine.evaluateGlobal(BONUS_IDS.CURIO_STUDY_XP, "archmage")
		: createBaseBreakdown("Curio Study XP", 1, "multiplier");
	const artifactStrength = getArtifactStrength(engine);
	const equippedSkillingArtifactId = realSave?.raw.battle?.loadout?.skillingArtifactId ?? null;
	const sagesMonocleActive = Boolean(
		realSave && equippedSkillingArtifactId === ITEM_IDS.SAGES_MONOCLE,
	);
	const sagesMonocleXpBonus = sagesMonocleActive ? 0.25 * artifactStrength : 0;
	const relicOfPreservationActive = Boolean(
		realSave && equippedSkillingArtifactId === ITEM_IDS.RELIC_OF_PRESERVATION,
	);
	const relicOfPreservationXpBonus = relicOfPreservationActive ? 0.25 * artifactStrength : 0;

	const studyActions = (catalog.actionsBySkillId.get(SKILL_IDS.APPRAISAL) ?? [])
		.filter((a) => a.category === "study")
		.map((action) => {
			const baseStats = evaluateActionStats(catalog, save, action.id);
			const isCurioStudy = action.id === ACTION_IDS.STUDY_ARTIFACTS;
			let stats = baseStats;

			if (realSave && isCurioStudy) {
				const extraParts: StatBreakdown[] = [baseStats.xp];
				if (curioStudyXpBonus.factors.length > 0) extraParts.push(curioStudyXpBonus);
				const extraFactors: BonusFactor[] = sagesMonocleActive
					? [
							{
								id: `appraisal:sagesMonocle:${action.id}`,
								bonusId: BONUS_IDS.CURIO_STUDY_XP,
								label: "Artifact: Sage's Monocle (Curio Study)",
								sourceCategory: "artifact",
								channel: "multiplicative",
								value: 1 + sagesMonocleXpBonus,
								actorScope: "all",
							},
						]
					: [];
				if (extraParts.length > 1 || extraFactors.length > 0) {
					const rawXp = combineBreakdown(
						"Study Artifacts XP",
						baseStats.xp.baseValue,
						extraParts,
						extraFactors,
						"xp",
					);
					stats = {
						...baseStats,
						xp: {
							...rawXp,
							effectiveValue:
								baseStats.xp.baseValue > 0 ? Math.floor(rawXp.effectiveValue) : 0,
						},
					};
				}
			}

			return {
				action,
				stats,
				candidateItemIds: action.studyCandidates ?? [],
				isCurioStudy,
			};
		});

	const artifacts = catalog.locations
		.filter((loc): loc is LocationDef & { mysteriousArtifactId: number } =>
			loc.mysteriousArtifactId != null,
		)
		.sort((a, b) => (a.artifactLevel ?? 1) - (b.artifactLevel ?? 1) || a.id - b.id)
		.map((loc) => {
			const artifactLevel = loc.artifactLevel ?? 1;
			const unlocked = realSave
				? Boolean(skillUnlocked && appraisalSkillLevel >= artifactLevel)
				: artifactLevel <= 1;
			return {
				locationId: loc.id,
				locationName: loc.name,
				mysteriousArtifactId: loc.mysteriousArtifactId,
				artifactLevel,
				curioId: loc.curioId,
				uniqueArtifactPool: loc.uniqueArtifactPool,
				unlocked,
				ownedArtifactQty: realSave
					? (realSave.inventory.get(loc.mysteriousArtifactId) ?? 0)
					: null,
			};
		});

	const lockedCount =
		studyActions.filter((a) => !a.stats.unlocked).length +
		artifacts.filter((a) => !a.unlocked).length;

	return {
		isCodexMode: realSave === null,
		skillUnlocked,
		appraisalSkillLevel,
		identifyAction,
		identifyStats,
		secondOutcomeThreshold,
		curioStudyXpBonus,
		sagesMonocleActive,
		sagesMonocleXpBonus,
		relicOfPreservationActive,
		relicOfPreservationXpBonus,
		studyActions,
		artifacts,
		lockedCount,
	};
}
