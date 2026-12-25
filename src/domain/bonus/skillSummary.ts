import type { Catalog } from "../catalog";
import { BONUS_IDS, DEFAULT_WORLD_ID, SKILL_IDS } from "../ids";
import type { EffectiveMilestone, EvaluatedSave, SkillBonusSummary, SkillDef } from "../types";
import { BonusEngine, formatBonusValue, isSkillScopedBonusId } from "./engine";
import {
	computeActiveCauldronState,
	computeFieldResearchState,
	getActiveSkillElixir,
	resolveMilestone,
} from "./helpers";
import { getBonusEngine } from "./sources";

const NICE_GOLD_MANTISSAS = [
	10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 30, 35, 40, 45, 50, 60, 70, 80,
	90, 100,
] as const;

/**
 * Matches `app.asar`'s `Qb` / `Q8e(n, "nearest")` shop gold rounding.
 */
export function roundShopGold(n: number): number {
	if (n <= 0) return 1;
	if (n < 10) return Math.max(1, Math.round(n));
	const pow = 10 ** Math.floor(Math.log10(n));
	const scaled = (n / pow) * 10;
	let best: number = NICE_GOLD_MANTISSAS[0];
	let bestDiff = Math.abs(best - scaled);
	for (const candidate of NICE_GOLD_MANTISSAS) {
		const diff = Math.abs(candidate - scaled);
		if (diff < bestDiff) {
			bestDiff = diff;
			best = candidate;
		}
	}
	return Number(((best / 10) * pow).toPrecision(12));
}

/**
 * Returns the skill unlock gold cost:
 * - In Codex mode (`save === null`), returns the raw catalog `listedGold`.
 * - In Save mode, applies `ShopManager.getSkillUnlockGoldCost`:
 *   `SHOP_DISCOUNT (2051)` divides `rawListedGold` with `roundShopGold` for all
 *   lockable skills except Attunement (`15`), then `SKILL_UNLOCK_COST (2925)`
 *   multiplies and floors (min 1).
 */
export function computeEffectiveSkillUnlockGold(
	catalog: Catalog,
	save: EvaluatedSave | null,
	skill: SkillDef,
): number {
	const unlock = skill.unlock;
	if (!unlock) return 0;
	if (!save) return unlock.listedGold;

	const engine = getBonusEngine(catalog, save);
	const shopDiscount = Math.max(
		1e-9,
		engine.evaluateGlobal(BONUS_IDS.SHOP_DISCOUNT, "archmage").effectiveValue,
	);
	const skillUnlockCost = engine.evaluateGlobal(
		BONUS_IDS.SKILL_UNLOCK_COST,
		"archmage",
	).effectiveValue;

	const baseGold =
		skill.id === SKILL_IDS.ATTUNEMENT
			? unlock.listedGold
			: roundShopGold(Math.floor(unlock.rawListedGold / shopDiscount));

	return baseGold === 0 ? 0 : Math.max(1, Math.floor(baseGold * skillUnlockCost));
}

const CODEX_SKILL_SUMMARY_KEY: object = {};
const skillSummaryCache = new WeakMap<Catalog, WeakMap<object, Map<number, SkillBonusSummary>>>();

export function evaluateSkillBonusSummary(
	catalog: Catalog,
	save: EvaluatedSave | null,
	skillId: number,
): SkillBonusSummary {
	let bySave = skillSummaryCache.get(catalog);
	if (!bySave) {
		bySave = new WeakMap();
		skillSummaryCache.set(catalog, bySave);
	}
	const saveKey: object = save ?? CODEX_SKILL_SUMMARY_KEY;
	let bySkill = bySave.get(saveKey);
	if (!bySkill) {
		bySkill = new Map();
		bySave.set(saveKey, bySkill);
	}
	const cached = bySkill.get(skillId);
	if (cached) return cached;

	const computed = computeSkillBonusSummary(catalog, save, skillId);
	bySkill.set(skillId, computed);
	return computed;
}

function computeSkillBonusSummary(
	catalog: Catalog,
	save: EvaluatedSave | null,
	skillId: number,
): SkillBonusSummary {
	const skill = catalog.skillById.get(skillId);
	if (!skill) throw new Error(`Unknown skillId: ${skillId}`);

	const realSave = save?.isCodexSimulation ? null : save;
	const engine = save ? getBonusEngine(catalog, save) : new BonusEngine(catalog, DEFAULT_WORLD_ID);

	const sourceSkillId = engine.getMilestoneSourceSkillId(skillId);
	const sourceSkill = catalog.skillById.get(sourceSkillId) ?? skill;
	const swappedWithSkillId = sourceSkillId !== skillId ? sourceSkillId : null;
	const skillState = realSave?.skills.get(skillId) ?? null;
	const ngPlusTier = realSave?.ngPlusTier ?? 0;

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
		skillId === SKILL_IDS.RESEARCH ? computeFieldResearchState(realSave) : null;

	let mana: SkillBonusSummary["mana"] = null;
	if (skillId === SKILL_IDS.ATTUNEMENT) {
		const attLevel = realSave ? (realSave.skills.get(SKILL_IDS.ATTUNEMENT)?.level ?? 1) : 1;
		const poolBd = engine.evaluateGlobal(BONUS_IDS.MANA_POOL_BONUS, "archmage");
		const regenBd = engine.evaluateGlobal(BONUS_IDS.MANA_REGEN, "archmage");
		const pulseBd = engine.evaluateGlobal(BONUS_IDS.ARCANE_PULSE_FLAT_DMG, "archmage");
		mana = {
			currentMana: Number(realSave?.raw.mana?.currentMana ?? 100 * attLevel),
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
