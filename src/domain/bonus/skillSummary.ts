import type { Catalog } from "../catalog";
import { BONUS_IDS, DEFAULT_WORLD_ID, SKILL_IDS } from "../ids";
import type { EffectiveMilestone, EvaluatedSave, SkillBonusSummary } from "../types";
import { BonusEngine, formatBonusValue, isSkillScopedBonusId } from "./engine";
import {
	computeActiveCauldronState,
	computeFieldResearchState,
	getActiveSkillElixir,
	resolveMilestone,
} from "./helpers";
import { getBonusEngine } from "./sources";

export function evaluateSkillBonusSummary(
	catalog: Catalog,
	save: EvaluatedSave | null,
	skillId: number,
): SkillBonusSummary {
	const skill = catalog.skillById.get(skillId);
	if (!skill) throw new Error(`Unknown skillId: ${skillId}`);

	const engine = save ? getBonusEngine(catalog, save) : new BonusEngine(catalog, DEFAULT_WORLD_ID);

	const sourceSkillId = engine.getMilestoneSourceSkillId(skillId);
	const sourceSkill = catalog.skillById.get(sourceSkillId) ?? skill;
	const swappedWithSkillId = sourceSkillId !== skillId ? sourceSkillId : null;
	const skillState = save?.skills.get(skillId) ?? null;
	const ngPlusTier = save?.ngPlusTier ?? 0;

	const milestones: EffectiveMilestone[] = sourceSkill.milestones.map((ms) => {
		const { meta, channel, effectiveValue, targetSkillId } = resolveMilestone(
			engine,
			ms,
			skillId,
			ngPlusTier,
		);
		const targetPrefix =
			targetSkillId != null && isSkillScopedBonusId(ms.bonusId)
				? `${catalog.skillById.get(targetSkillId)?.name ?? `Skill ${targetSkillId}`} `
				: "";
		return {
			level: ms.level,
			bonusId: ms.bonusId,
			rawValue: ms.value,
			effectiveValue,
			channel,
			targetSkillId,
			unlocked: Boolean(skillState?.unlocked && skillState.level >= ms.level),
			sourceSkillId,
			swappedFromSkillName: swappedWithSkillId != null ? sourceSkill.name : null,
			label: `${targetPrefix}${meta.name}`,
			formattedValue: formatBonusValue(effectiveValue, meta.format, channel),
		};
	});

	const activeElixirRaw = save ? getActiveSkillElixir(catalog, save, skillId, engine) : null;
	const activeElixir = activeElixirRaw
		? {
				itemId: activeElixirRaw.itemId,
				name: activeElixirRaw.name,
				bonusType: activeElixirRaw.bonusType,
				bonusValue: activeElixirRaw.effectiveValue,
				ownedQty: activeElixirRaw.ownedQty,
			}
		: null;

	const fieldResearch: SkillBonusSummary["fieldResearch"] =
		skillId === SKILL_IDS.RESEARCH ? computeFieldResearchState(save) : null;

	let mana: SkillBonusSummary["mana"] = null;
	if (skillId === SKILL_IDS.ATTUNEMENT) {
		const attLevel = save ? (save.skills.get(SKILL_IDS.ATTUNEMENT)?.level ?? 1) : 1;
		const poolBd = engine.evaluateGlobal(BONUS_IDS.ATTUNEMENT_MANA_REDUCTION, "archmage");
		const regenBd = engine.evaluateGlobal(BONUS_IDS.MANA_REGEN, "archmage");
		const pulseBd = engine.evaluateGlobal(BONUS_IDS.ARCANE_PULSE_FLAT_DMG, "archmage");
		mana = {
			currentMana: Number(save?.raw.mana?.currentMana ?? 100 * attLevel),
			maxMana: {
				...poolBd,
				label: "Max Mana Pool",
				baseValue: 100 * attLevel,
				effectiveValue: Math.max(1, Math.floor(100 * attLevel * poolBd.effectiveValue)),
				unit: "mana",
			},
			manaRegen: {
				...regenBd,
				label: "Mana Regen / sec",
				baseValue: attLevel,
				effectiveValue: attLevel * regenBd.effectiveValue,
				unit: "flat",
			},
			arcanePulseFlatDamage: {
				...pulseBd,
				label: "Arcane Pulse Flat Damage",
				unit: "flat",
			},
		};
	}

	const cauldronState = computeActiveCauldronState(catalog, save);
	const cauldronBuffLabel = cauldronState.buff
		? cauldronState.buff.channel === "multiplicative"
			? `${cauldronState.buff.name} ×${(1 + cauldronState.delta).toFixed(2)}`
			: `${cauldronState.buff.name} +${(cauldronState.delta * 100).toFixed(1)}%`
		: null;

	return {
		skillId,
		swappedWithSkillId,
		milestones,
		activeElixir,
		fieldResearch,
		mana,
		cauldron: {
			active: cauldronState.active,
			element: cauldronState.element,
			tier: cauldronState.tier,
			hearthEnabled: cauldronState.hearthEnabled,
			crucibleEnabled: cauldronState.crucibleEnabled,
			magnitudeMultiplier: cauldronState.magnitudeMultiplier,
			buffLabel: cauldronBuffLabel,
		},
	};
}
