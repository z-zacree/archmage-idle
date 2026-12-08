import type { Catalog } from "../catalog";
import { SKILL_IDS } from "../ids";
import type { EvaluatedSave } from "../types";
import { evaluateAppraisalData } from "./appraisal";
import { evaluateChronomancyData } from "./chronomancy";
import { evaluateDiplomacyData } from "./diplomacy";
import { evaluateMeditationData } from "./meditation";
import { evaluateMercantileData, MERCANTILE_ROW_LEVEL_GATES } from "./mercantile";
import { evaluateScavengingData } from "./scavenging";
import { evaluateSigilryData, SIGILRY_SUBSTRATES } from "./sigilry";
import { evaluateSummoningData } from "./summoning";

export {
	evaluateAppraisalData,
	evaluateChronomancyData,
	evaluateDiplomacyData,
	evaluateMeditationData,
	evaluateMercantileData,
	evaluateScavengingData,
	evaluateSigilryData,
	evaluateSummoningData,
	MERCANTILE_ROW_LEVEL_GATES,
	SIGILRY_SUBSTRATES,
};

export type SpecializedSkillEvaluator = (
	catalog: Catalog,
	save: EvaluatedSave | null,
) => { lockedCount: number };

export const SPECIALIZED_SKILL_EVALUATORS: Partial<Record<number, SpecializedSkillEvaluator>> = {
	[SKILL_IDS.MEDITATION]: evaluateMeditationData,
	[SKILL_IDS.SUMMONING]: evaluateSummoningData,
	[SKILL_IDS.CHRONOMANCY]: evaluateChronomancyData,
	[SKILL_IDS.SIGILRY]: evaluateSigilryData,
	[SKILL_IDS.SCAVENGING]: evaluateScavengingData,
	[SKILL_IDS.APPRAISAL]: evaluateAppraisalData,
	[SKILL_IDS.MERCANTILE]: evaluateMercantileData,
	[SKILL_IDS.DIPLOMACY]: evaluateDiplomacyData,
};
