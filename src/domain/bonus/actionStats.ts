import type { Catalog } from "../catalog";
import { ACTION_IDS, BONUS_IDS, ITEM_IDS, SKILL_IDS } from "../ids";
import { clamp, combineBreakdown } from "../stationBreakdown";
import type {
	ActionDef,
	ActionStats,
	ActionStatsOptions,
	ActorScope,
	BonusFactor,
	EvaluatedSave,
	SkillDef,
	StatBreakdown,
} from "../types";
import {
	type BonusEngine,
	createBaseBreakdown,
	getUsableInventoryQty,
	isSkillScopedBonusId,
} from "./engine";
import { computeFieldResearchState, getActiveSkillElixir } from "./helpers";
import { getBonusEngine } from "./sources";

type ActiveElixir = ReturnType<typeof getActiveSkillElixir>;
type NonAllActor = Exclude<ActorScope, "all">;

function projectActionLevelBonuses(
	action: ActionDef,
	skill: SkillDef | undefined,
	actionLevel: number,
): Map<number, BonusFactor[]> {
	const projected = new Map<number, BonusFactor[]>();
	for (const alb of skill?.actionLevelBonuses ?? []) {
		const steps = Math.floor(actionLevel / alb.interval);
		if (steps <= 0) continue;
		// Scavenging Location Level output (+1% / 5 Lv) applies multiplicatively in ScavengingManager
		const isScavLocOutput =
			action.skillId === SKILL_IDS.SCAVENGING && alb.bonusId === BONUS_IDS.SKILL_OUTPUT;
		const isMult = isScavLocOutput || alb.channel === "multiplicative";
		const value = isScavLocOutput
			? 1 + steps * alb.value
			: alb.channel === "multiplicative"
				? Math.pow(alb.value, steps)
				: steps * alb.value;
		const list = projected.get(alb.bonusId) ?? [];
		list.push({
			id: `${alb.bonusId}:al:${action.id}:${alb.interval}`,
			bonusId: alb.bonusId,
			label: isScavLocOutput
				? `Location Lv ${actionLevel} Output`
				: `Action Lv ${actionLevel} Bonus`,
			sourceCategory: "actionLevel",
			channel: isMult ? "multiplicative" : "additive",
			value,
			actorScope: "all",
			skillId: isSkillScopedBonusId(alb.bonusId) ? action.skillId : undefined,
		});
		projected.set(alb.bonusId, list);
	}
	return projected;
}

function evaluateRateAndCompression(
	catalog: Catalog,
	save: EvaluatedSave,
	engine: BonusEngine,
	action: ActionDef,
	actor: NonAllActor,
	actionLevel: number,
	projected: Map<number, BonusFactor[]>,
	elixir: ActiveElixir,
) {
	const baseTimeSec = action.actionTimeMs / 1000;
	const globalRateBd = engine.evaluateGlobal(BONUS_IDS.GLOBAL_RATE, actor);
	const skillRateBd = engine.evaluateSkill(
		action.skillId,
		BONUS_IDS.SKILL_RATE,
		actor,
		projected.get(BONUS_IDS.SKILL_RATE) ?? [],
	);
	const extraRateFactors: BonusFactor[] = [];

	const currentLoc =
		save.raw.map?.currentLocationId != null
			? catalog.locationById.get(save.raw.map.currentLocationId)
			: undefined;
	const stageElement = save.simulatedStageElement ?? currentLoc?.element;
	const elemSynergyUnlocked = save.raw.shop?.attunementElementalSynergyPurchased === true;
	const elemSynergyBonus = engine.evaluateGlobal(
		BONUS_IDS.ATTUNEMENT_ELEM_SYNERGY,
		actor,
	).effectiveValue;
	const isElementMatch =
		action.skillId === SKILL_IDS.ATTUNEMENT &&
		elemSynergyUnlocked &&
		stageElement != null &&
		stageElement === action.category;
	const isElementMismatch =
		action.skillId === SKILL_IDS.ATTUNEMENT &&
		stageElement != null &&
		stageElement !== "neutral" &&
		stageElement !== action.category;

	if (action.skillId === SKILL_IDS.SCAVENGING) {
		const locRateMult = 1 + Math.min(0.25, Math.max(0, actionLevel - 1) * 0.005);
		if (locRateMult > 1) {
			extraRateFactors.push({
				id: `${BONUS_IDS.SKILL_RATE}:scavLocRate:${actionLevel}`,
				bonusId: BONUS_IDS.SKILL_RATE,
				label: `Location Lv ${actionLevel} Rate`,
				sourceCategory: "actionLevel",
				channel: "multiplicative",
				value: locRateMult,
				actorScope: "all",
			});
		}
	}
	if (isElementMatch && stageElement) {
		const synRate = 1 + 0.25 + elemSynergyBonus;
		extraRateFactors.push({
			id: "2870:attunement:synergyRate",
			bonusId: BONUS_IDS.ATTUNEMENT_ELEM_SYNERGY,
			label: `Elemental Synergy (${stageElement})`,
			sourceCategory: "attunement",
			channel: "multiplicative",
			value: synRate,
			actorScope: actor,
		});
	}
	if (elixir && elixir.bonusType === "rate") {
		extraRateFactors.push({
			id: `${BONUS_IDS.GLOBAL_RATE}:elixir:${elixir.itemId}`,
			bonusId: BONUS_IDS.GLOBAL_RATE,
			label: `Elixir: ${elixir.name}`,
			sourceCategory: "elixir",
			channel: "multiplicative",
			value: elixir.effectiveValue,
			actorScope: actor,
		});
	}

	const preFloorRateBd = combineBreakdown(
		"Action Rate",
		1,
		[globalRateBd, skillRateBd],
		extraRateFactors,
		"multiplier",
	);
	let effectiveRate = Math.max(0.1, preFloorRateBd.effectiveValue);
	const postFloorFactors = [...preFloorRateBd.factors];
	let postMult = preFloorRateBd.multiplicativeProduct;

	const warpSuppressed =
		save.raw.shop?.warpControlPurchased === true &&
		save.raw.chronomancy?.warpControlEnabled === true;
	const warpStock = getUsableInventoryQty(save, ITEM_IDS.WARP_TOKEN);
	if (
		actor === "archmage" &&
		action.category !== "warp" &&
		!(action.skillId === SKILL_IDS.APPRAISAL && action.category === "study") &&
		!warpSuppressed &&
		warpStock > 0
	) {
		const warpIncrease = engine.evaluateGlobal(BONUS_IDS.FAST_FORWARD, actor).effectiveValue;
		const warpMult = 1.5 + warpIncrease;
		effectiveRate *= warpMult;
		postMult *= warpMult;
		postFloorFactors.push({
			id: `${BONUS_IDS.FAST_FORWARD}:warpToken`,
			bonusId: BONUS_IDS.FAST_FORWARD,
			label: "Warp Token",
			sourceCategory: "chronomancy",
			channel: "multiplicative",
			value: warpMult,
			actorScope: "archmage",
		});
	}

	const fr = action.skillId === SKILL_IDS.RESEARCH ? computeFieldResearchState(save) : null;
	if (fr && fr.rateMultiplier > 1) {
		effectiveRate *= fr.rateMultiplier;
		postMult *= fr.rateMultiplier;
		postFloorFactors.push({
			id: "2948:fieldResearch",
			bonusId: 2948,
			label: `Field Research (Rate ${fr.spendRate})`,
			sourceCategory: "research",
			channel: "multiplicative",
			value: fr.rateMultiplier,
			actorScope: actor,
		});
	}

	const rate: StatBreakdown = {
		label: "Action Rate",
		baseValue: 1,
		effectiveValue: effectiveRate,
		multiplicativeProduct: postMult,
		additiveSum: preFloorRateBd.additiveSum,
		combinedMultiplier: effectiveRate,
		factors: postFloorFactors,
		unit: "multiplier",
		note: preFloorRateBd.effectiveValue < 0.1 ? "Floored at ×0.10" : undefined,
	};

	const rawDurationMs = action.actionTimeMs / effectiveRate;
	const isCompressed = rawDurationMs < 50;
	const durationMs = isCompressed ? 50 : Math.floor(rawDurationMs);
	const compression = isCompressed ? 50 / rawDurationMs : 1;

	const duration: StatBreakdown = {
		label: "Action Time",
		baseValue: baseTimeSec,
		effectiveValue: durationMs / 1000,
		multiplicativeProduct: rate.multiplicativeProduct,
		additiveSum: rate.additiveSum,
		combinedMultiplier: effectiveRate,
		factors: rate.factors,
		unit: "seconds",
		note: isCompressed
			? `50 ms floor · ×${compression.toFixed(2)} Compression batching`
			: undefined,
	};

	return {
		rate,
		duration,
		durationMs,
		rawDurationMs,
		compression,
		currentLoc,
		stageElement,
		elemSynergyBonus,
		isElementMatch,
		isElementMismatch,
	};
}

function evaluateCoreActionOutputs(
	engine: BonusEngine,
	action: ActionDef,
	actor: NonAllActor,
	actionLevel: number,
	projected: Map<number, BonusFactor[]>,
	elixir: ActiveElixir,
	compression: number,
	isElementMismatch: boolean,
) {
	const baseXp = action.baseXp ?? 0;

	// Action XP
	const globalXpBd = engine.evaluateGlobal(BONUS_IDS.GLOBAL_XP, actor);
	const skillXpBd = engine.evaluateSkill(
		action.skillId,
		BONUS_IDS.SKILL_XP,
		actor,
		projected.get(BONUS_IDS.SKILL_XP) ?? [],
	);
	const xpParts: StatBreakdown[] = [globalXpBd, skillXpBd];
	const extraXpFactors: BonusFactor[] = [];

	if (actionLevel > 95) {
		const finishLineBd = engine.evaluateGlobal(BONUS_IDS.FINISH_LINE, actor);
		if (finishLineBd.effectiveValue !== 1) xpParts.push(finishLineBd);
	}
	if (elixir && elixir.bonusType === "xpGain") {
		extraXpFactors.push({
			id: `${BONUS_IDS.GLOBAL_XP}:elixir:${elixir.itemId}`,
			bonusId: BONUS_IDS.GLOBAL_XP,
			label: `Elixir: ${elixir.name}`,
			sourceCategory: "elixir",
			channel: "multiplicative",
			value: elixir.effectiveValue,
			actorScope: actor,
		});
	}
	if (compression > 1) {
		extraXpFactors.push({
			id: "compression:xp",
			bonusId: BONUS_IDS.GLOBAL_XP,
			label: `50 ms Compression (×${compression.toFixed(2)})`,
			sourceCategory: "compression",
			channel: "multiplicative",
			value: compression,
			actorScope: actor,
		});
	}
	const rawXpBd = combineBreakdown("Action XP", baseXp, xpParts, extraXpFactors, "xp");
	const xp: StatBreakdown = {
		...rawXpBd,
		effectiveValue: baseXp > 0 ? Math.floor(rawXpBd.effectiveValue) : 0,
	};

	// Output Multiplier
	const globalOutBd = engine.evaluateGlobal(BONUS_IDS.GLOBAL_OUTPUT, actor);
	const skillOutBd = engine.evaluateSkill(
		action.skillId,
		BONUS_IDS.SKILL_OUTPUT,
		actor,
		projected.get(BONUS_IDS.SKILL_OUTPUT) ?? [],
	);
	const outParts: StatBreakdown[] = [globalOutBd, skillOutBd];
	const extraOutFactors: BonusFactor[] = [];

	if (action.skillId === SKILL_IDS.RUNECRAFT && action.category !== "tomes") {
		const runeOutBd = engine.evaluateGlobal(BONUS_IDS.RUNE_OUTPUT, actor);
		if (runeOutBd.factors.length > 0) outParts.push(runeOutBd);
	}
	if (isElementMismatch) {
		const mismatchBd = engine.evaluateGlobal(BONUS_IDS.ELEMENT_MISMATCH, actor);
		if (mismatchBd.factors.length > 0) outParts.push(mismatchBd);
	}
	if (elixir && elixir.bonusType === "yield") {
		extraOutFactors.push({
			id: `${BONUS_IDS.GLOBAL_OUTPUT}:elixir:${elixir.itemId}`,
			bonusId: BONUS_IDS.GLOBAL_OUTPUT,
			label: `Elixir: ${elixir.name}`,
			sourceCategory: "elixir",
			channel: "multiplicative",
			value: elixir.effectiveValue,
			actorScope: actor,
		});
	}
	if (compression > 1) {
		extraOutFactors.push({
			id: "compression:output",
			bonusId: BONUS_IDS.GLOBAL_OUTPUT,
			label: `50 ms Compression (×${compression.toFixed(2)})`,
			sourceCategory: "compression",
			channel: "multiplicative",
			value: compression,
			actorScope: actor,
		});
	}
	const rawOutBd = combineBreakdown(
		"Output Multiplier",
		1,
		outParts,
		extraOutFactors,
		"multiplier",
	);
	const output: StatBreakdown = {
		...rawOutBd,
		effectiveValue: Math.max(1, rawOutBd.effectiveValue),
		note: rawOutBd.effectiveValue < 1 ? "Floored at ×1.00" : undefined,
	};

	// Resource Preservation (capped at min(1, 0.95 + bonus(2041)))
	const capIncrease = engine.evaluateGlobal(BONUS_IDS.PRESERVE_CAP, actor).effectiveValue;
	const preserveCap = Math.min(1, 0.95 + capIncrease);
	const globalPreserveBd = engine.evaluateGlobal(BONUS_IDS.GLOBAL_PRESERVE, actor);
	const skillPreserveBd = engine.evaluateSkill(
		action.skillId,
		BONUS_IDS.SKILL_PRESERVE,
		actor,
		projected.get(BONUS_IDS.SKILL_PRESERVE) ?? [],
	);
	const preserveFactors = [...globalPreserveBd.factors, ...skillPreserveBd.factors];
	let rawPreserve = globalPreserveBd.effectiveValue + skillPreserveBd.effectiveValue;
	if (elixir && elixir.bonusType === "preserve") {
		rawPreserve += elixir.effectiveValue;
		preserveFactors.push({
			id: `${BONUS_IDS.GLOBAL_PRESERVE}:elixir:${elixir.itemId}`,
			bonusId: BONUS_IDS.GLOBAL_PRESERVE,
			label: `Elixir: ${elixir.name}`,
			sourceCategory: "elixir",
			channel: "additive",
			value: elixir.effectiveValue,
			actorScope: actor,
		});
	}
	const preserve: StatBreakdown = {
		label: "Resource Preservation",
		baseValue: 0,
		effectiveValue: clamp(rawPreserve, 0, preserveCap),
		multiplicativeProduct:
			globalPreserveBd.multiplicativeProduct * skillPreserveBd.multiplicativeProduct,
		additiveSum: rawPreserve,
		combinedMultiplier: 1,
		factors: preserveFactors,
		unit: "percent",
		note:
			rawPreserve > preserveCap
				? `Capped at ${(preserveCap * 100).toFixed(0)}% (raw ${(rawPreserve * 100).toFixed(1)}%)`
				: `Cap: ${(preserveCap * 100).toFixed(0)}%`,
	};

	// Echo Chance (0 for Animus & Identify Artifact)
	const echoBd = engine.evaluateGlobal(BONUS_IDS.ECHO_CHANCE, actor);
	const echoDisabled = actor === "animus" || action.id === ACTION_IDS.IDENTIFY_ARTIFACT;
	const echo: StatBreakdown = {
		...echoBd,
		label: "Echo Chance",
		baseValue: 0,
		effectiveValue: echoDisabled ? 0 : clamp(echoBd.effectiveValue, 0, 1),
		factors: echoDisabled ? [] : echoBd.factors,
		unit: "percent",
		note: echoDisabled
			? actor === "animus"
				? "Disabled for Animus"
				: "Disabled for Identify Artifact"
			: echoBd.effectiveValue > 1
				? "Clamped at 100%"
				: undefined,
	};

	return { xp, output, preserve, preserveCap, echo };
}

function evaluateSkillSpecificStats(
	catalog: Catalog,
	save: EvaluatedSave,
	engine: BonusEngine,
	action: ActionDef,
	actor: NonAllActor,
	actionLevel: number,
	projected: Map<number, BonusFactor[]>,
	isElementMatch: boolean,
	elemSynergyBonus: number,
	currentLocElement: string | undefined,
) {
	// Alchemy Success Rate
	let successRate: StatBreakdown | null = null;
	if (action.successRate != null) {
		const alchLevel = save.skills.get(SKILL_IDS.ALCHEMY)?.level ?? 1;
		const alchSkillBonus = Math.max(0, alchLevel - 1) * 0.005;
		const extra: BonusFactor[] =
			alchSkillBonus > 0
				? [
						{
							id: `${BONUS_IDS.ALCHEMY_SUCCESS}:alchemy:skillLevel`,
							bonusId: BONUS_IDS.ALCHEMY_SUCCESS,
							label: `Alchemy Skill Lv ${alchLevel}`,
							sourceCategory: "skill",
							channel: "additive",
							value: alchSkillBonus,
							actorScope: actor,
						},
					]
				: [];
		const alchBd = engine.evaluateGlobal(BONUS_IDS.ALCHEMY_SUCCESS, actor, extra);
		const rawSuccess = action.successRate + alchBd.effectiveValue;
		successRate = {
			label: "Brew Success Rate",
			baseValue: action.successRate,
			effectiveValue: clamp(rawSuccess, 0, 1),
			multiplicativeProduct: alchBd.multiplicativeProduct,
			additiveSum: alchBd.effectiveValue,
			combinedMultiplier: 1,
			factors: alchBd.factors,
			unit: "percent",
			note: rawSuccess > 1 ? "Clamped at 100%" : undefined,
		};
	}

	// Attunement Mana Cost
	let manaCost: StatBreakdown | null = null;
	if (action.manaCost != null) {
		const extraManaFactors = [...(projected.get(BONUS_IDS.ATTUNEMENT_MANA_EFFICIENCY) ?? [])];
		if (isElementMatch && currentLocElement) {
			extraManaFactors.push({
				id: "2870:attunement:synergyMana",
				bonusId: BONUS_IDS.ATTUNEMENT_MANA_EFFICIENCY,
				label: `Elemental Synergy (${currentLocElement})`,
				sourceCategory: "attunement",
				channel: "additive",
				value: -(0.25 + elemSynergyBonus),
				actorScope: actor,
			});
		}
		const manaBd = engine.evaluateGlobal(
			BONUS_IDS.ATTUNEMENT_MANA_EFFICIENCY,
			actor,
			extraManaFactors,
		);
		const multiplier = Math.max(0, 1 + manaBd.effectiveValue);
		manaCost = {
			label: "Mana Cost",
			baseValue: action.manaCost,
			effectiveValue: Math.max(1, action.manaCost * multiplier),
			multiplicativeProduct: manaBd.multiplicativeProduct,
			additiveSum: manaBd.additiveSum,
			combinedMultiplier: multiplier,
			factors: manaBd.factors,
			unit: "mana",
			note: action.manaCost * multiplier < 1 ? "Floored at 1 Mana" : undefined,
		};
	}

	// Runecraft Chromatic Rune Chance
	let chromaticChance: StatBreakdown | null = null;
	if (action.chromaticRuneId != null) {
		const extraChrom = [...(projected.get(BONUS_IDS.CHROMATIC_CHANCE) ?? [])];
		const hasVipChrom =
			engine.evaluateGlobal(BONUS_IDS.VIP_PLUS_EARLY_CHROMATIC, actor).effectiveValue > 0;
		if (hasVipChrom && actionLevel < 20) {
			extraChrom.push({
				id: `${BONUS_IDS.CHROMATIC_CHANCE}:vipPlus1:early`,
				bonusId: BONUS_IDS.CHROMATIC_CHANCE,
				label: "VIP+ 1: Early Chromatic",
				sourceCategory: "vip",
				channel: "additive",
				value: 0.02,
				actorScope: actor,
			});
		}
		const baseChromBd = engine.evaluateGlobal(BONUS_IDS.CHROMATIC_CHANCE, actor, extraChrom);
		const vipMult = hasVipChrom ? 2 : 1;
		const chromFactors = [...baseChromBd.factors];
		if (hasVipChrom) {
			chromFactors.push({
				id: `${BONUS_IDS.CHROMATIC_CHANCE}:vipPlus1:double`,
				bonusId: BONUS_IDS.CHROMATIC_CHANCE,
				label: "VIP+ 1: Chromatic Crafting",
				sourceCategory: "vip",
				channel: "multiplicative",
				value: 2,
				actorScope: actor,
			});
		}
		chromaticChance = {
			label: "Chromatic Rune Chance",
			baseValue: 0,
			effectiveValue: Math.max(0, baseChromBd.effectiveValue) * vipMult,
			multiplicativeProduct: baseChromBd.multiplicativeProduct * vipMult,
			additiveSum: baseChromBd.additiveSum,
			combinedMultiplier: vipMult,
			factors: chromFactors,
			unit: "percent",
		};
	}

	// Academy Lecture Wizard XP
	let wizardXp: StatBreakdown | null = null;
	if (action.skillId === SKILL_IDS.ACADEMY) {
		const topicSkillId = action.id - ACTION_IDS.ACADEMY_LECTURE_OFFSET;
		const topicLevel = save.skills.get(topicSkillId)?.level ?? 1;
		const completionMult = Math.pow(10, save.completion.totalPercent / 100);
		const topicMult = 1 + topicLevel / 100;
		const wizXpBd = engine.evaluateGlobal(
			BONUS_IDS.WIZARD_XP,
			actor,
			projected.get(BONUS_IDS.WIZARD_XP) ?? [],
		);
		const combined = combineBreakdown(
			"Wizard XP",
			10,
			[wizXpBd],
			[
				{
					id: `${BONUS_IDS.WIZARD_XP}:academy:completion`,
					bonusId: BONUS_IDS.WIZARD_XP,
					label: `Completion Log (${save.completion.totalPercent.toFixed(1)}%)`,
					sourceCategory: "completion",
					channel: "multiplicative",
					value: completionMult,
					actorScope: actor,
				},
				{
					id: `${BONUS_IDS.WIZARD_XP}:academy:topic`,
					bonusId: BONUS_IDS.WIZARD_XP,
					label: `${catalog.skillById.get(topicSkillId)?.name ?? "Topic"} Lv ${topicLevel}`,
					sourceCategory: "skill",
					channel: "multiplicative",
					value: topicMult,
					actorScope: actor,
				},
			],
			"xp",
		);
		wizardXp = { ...combined, effectiveValue: Math.floor(combined.effectiveValue) };
	}

	return { successRate, manaCost, chromaticChance, wizardXp };
}

const CODEX_ACTION_KEY: object = {};
const actionStatsCache = new WeakMap<Catalog, WeakMap<object, Map<string, ActionStats>>>();

export function evaluateActionStats(
	catalog: Catalog,
	save: EvaluatedSave | null,
	actionId: number,
	options: ActionStatsOptions = {},
): ActionStats {
	let bySave = actionStatsCache.get(catalog);
	if (!bySave) {
		bySave = new WeakMap();
		actionStatsCache.set(catalog, bySave);
	}
	const saveKey: object = save ?? CODEX_ACTION_KEY;
	let byKey = bySave.get(saveKey);
	if (!byKey) {
		byKey = new Map();
		bySave.set(saveKey, byKey);
	}
	const cacheKey = `${actionId}:${options.actor ?? "archmage"}:${options.actionLevel ?? ""}`;
	const cached = byKey.get(cacheKey);
	if (cached) return cached;

	const computed = computeActionStats(catalog, save, actionId, options);
	byKey.set(cacheKey, computed);
	return computed;
}

function computeActionStats(
	catalog: Catalog,
	save: EvaluatedSave | null,
	actionId: number,
	options: ActionStatsOptions = {},
): ActionStats {
	const action = catalog.actionById.get(actionId);
	if (!action) throw new Error(`Unknown actionId: ${actionId}`);
	const skill = catalog.skillById.get(action.skillId);
	const actor = options.actor ?? "archmage";
	const baseTimeSec = action.actionTimeMs / 1000;
	const baseXp = action.baseXp ?? 0;
	const preserveApplicable =
		action.id !== ACTION_IDS.IDENTIFY_ARTIFACT &&
		(action.itemInputs.length > 0 ||
			action.selectableInputs.length > 0 ||
			(action.requirementBands?.length ?? 0) > 0);

	if (!save) {
		return {
			actionId: action.id,
			skillId: action.skillId,
			actor,
			isCodexMode: true,
			actionLevel: options.actionLevel ?? 1,
			unlocked: action.progressionLevel <= 1,
			rate: createBaseBreakdown("Action Rate", 1, "multiplier"),
			duration: createBaseBreakdown("Action Time", baseTimeSec, "seconds"),
			durationMs: action.actionTimeMs,
			rawDurationMs: action.actionTimeMs,
			compression: 1,
			xp: createBaseBreakdown("Action XP", baseXp, "xp"),
			output: createBaseBreakdown("Output Multiplier", 1, "multiplier"),
			preserve: createBaseBreakdown("Resource Preservation", 0, "percent"),
			preserveCap: 0.95,
			preserveApplicable,
			echo: createBaseBreakdown("Echo Chance", 0, "percent"),
			successRate:
				action.successRate != null
					? createBaseBreakdown("Brew Success Rate", action.successRate, "percent")
					: null,
			manaCost:
				action.manaCost != null
					? createBaseBreakdown("Mana Cost", action.manaCost, "mana")
					: null,
			chromaticChance:
				action.chromaticRuneId != null
					? createBaseBreakdown("Chromatic Rune Chance", 0, "percent")
					: null,
			wizardXp:
				action.skillId === SKILL_IDS.ACADEMY
					? createBaseBreakdown("Wizard XP", 10, "xp")
					: null,
		};
	}

	if (save.isCodexSimulation) {
		const engine = getBonusEngine(catalog, save);
		const elixir = getActiveSkillElixir(catalog, save, action.skillId, engine);
		const emptyProjected = new Map<number, BonusFactor[]>();
		const rateRes = evaluateRateAndCompression(
			catalog,
			save,
			engine,
			action,
			actor,
			options.actionLevel ?? 1,
			emptyProjected,
			elixir,
		);
		const coreRes = evaluateCoreActionOutputs(
			engine,
			action,
			actor,
			options.actionLevel ?? 1,
			emptyProjected,
			elixir,
			rateRes.compression,
			rateRes.isElementMismatch,
		);
		let codexManaCost: StatBreakdown | null = null;
		if (action.manaCost != null) {
			if (rateRes.isElementMatch && rateRes.stageElement) {
				const synManaDelta = -(0.25 + rateRes.elemSynergyBonus);
				const multiplier = Math.max(0, 1 + synManaDelta);
				codexManaCost = {
					label: "Mana Cost",
					baseValue: action.manaCost,
					effectiveValue: Math.max(1, action.manaCost * multiplier),
					multiplicativeProduct: 1,
					additiveSum: synManaDelta,
					combinedMultiplier: multiplier,
					factors: [
						{
							id: "2870:attunement:synergyMana",
							bonusId: BONUS_IDS.ATTUNEMENT_MANA_EFFICIENCY,
							label: `Elemental Synergy (${rateRes.stageElement})`,
							sourceCategory: "attunement",
							channel: "additive",
							value: synManaDelta,
							actorScope: actor,
						},
					],
					unit: "mana",
					note: action.manaCost * multiplier < 1 ? "Floored at 1 Mana" : undefined,
				};
			} else {
				codexManaCost = createBaseBreakdown("Mana Cost", action.manaCost, "mana");
			}
		}
		return {
			actionId: action.id,
			skillId: action.skillId,
			actor,
			isCodexMode: true,
			actionLevel: options.actionLevel ?? 1,
			unlocked: action.progressionLevel <= 1,
			rate: rateRes.rate,
			duration: rateRes.duration,
			durationMs: rateRes.durationMs,
			rawDurationMs: rateRes.rawDurationMs,
			compression: rateRes.compression,
			xp: coreRes.xp,
			output: coreRes.output,
			preserve: coreRes.preserve,
			preserveCap: coreRes.preserveCap,
			preserveApplicable,
			echo: coreRes.echo,
			successRate:
				action.successRate != null
					? createBaseBreakdown("Brew Success Rate", action.successRate, "percent")
					: null,
			manaCost: codexManaCost,
			chromaticChance:
				action.chromaticRuneId != null
					? createBaseBreakdown("Chromatic Rune Chance", 0, "percent")
					: null,
			wizardXp:
				action.skillId === SKILL_IDS.ACADEMY
					? createBaseBreakdown("Wizard XP", 10, "xp")
					: null,
		};
	}

	const engine = getBonusEngine(catalog, save);
	const actionLevel = clamp(
		Math.floor(options.actionLevel ?? save.actionLevels.get(action.id) ?? 1),
		1,
		100,
	);
	const skillUnlocked = save.skills.get(action.skillId)?.unlocked ?? false;
	const unlocked =
		skillUnlocked && (save.unlockedActions.has(action.id) || action.progressionLevel <= 1);

	const projected = projectActionLevelBonuses(action, skill, actionLevel);
	const elixir = getActiveSkillElixir(catalog, save, action.skillId, engine);

	const rateRes = evaluateRateAndCompression(
		catalog,
		save,
		engine,
		action,
		actor,
		actionLevel,
		projected,
		elixir,
	);
	const coreRes = evaluateCoreActionOutputs(
		engine,
		action,
		actor,
		actionLevel,
		projected,
		elixir,
		rateRes.compression,
		rateRes.isElementMismatch,
	);
	const specificRes = evaluateSkillSpecificStats(
		catalog,
		save,
		engine,
		action,
		actor,
		actionLevel,
		projected,
		rateRes.isElementMatch,
		rateRes.elemSynergyBonus,
		rateRes.stageElement,
	);

	return {
		actionId: action.id,
		skillId: action.skillId,
		actor,
		isCodexMode: false,
		actionLevel,
		unlocked,
		rate: rateRes.rate,
		duration: rateRes.duration,
		durationMs: rateRes.durationMs,
		rawDurationMs: rateRes.rawDurationMs,
		compression: rateRes.compression,
		xp: coreRes.xp,
		output: coreRes.output,
		preserve: coreRes.preserve,
		preserveCap: coreRes.preserveCap,
		preserveApplicable,
		echo: coreRes.echo,
		successRate: specificRes.successRate,
		manaCost: specificRes.manaCost,
		chromaticChance: specificRes.chromaticChance,
		wizardXp: specificRes.wizardXp,
	};
}
