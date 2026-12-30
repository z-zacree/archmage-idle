import type { Catalog } from "../catalog";
import { BONUS_IDS, IAP_PACK_IDS, ITEM_IDS } from "../ids";
import { CAULDRON_TIER_BASE } from "../simulationOverrides";
import { clamp } from "../stationBreakdown";
import type { BonusChannel, EvaluatedSave, SkillMilestoneDef } from "../types";
import {
	type BonusEngine,
	computeMilestoneEffectiveValue,
	getUsableInventoryQty,
	isSkillScopedBonusId,
} from "./engine";

export function resolveMilestone(
	engine: BonusEngine,
	ms: SkillMilestoneDef,
	skillId: number,
	ngPlusTier: number,
) {
	const meta = engine.getBonusMeta(ms.bonusId);
	const isMult = ms.channel ? ms.channel === "multiplicative" : meta.format === "multiplier";
	const channel: BonusChannel = isMult ? "multiplicative" : "additive";
	const effectiveValue = computeMilestoneEffectiveValue(
		ms.value,
		isMult,
		ngPlusTier,
		ms.ngPlusAdditiveBonusPerTier,
		ms.standardNgPlusTierCap,
	);
	const targetSkillId = ms.targetSkillId ?? (isSkillScopedBonusId(ms.bonusId) ? skillId : null);
	return { meta, channel, effectiveValue, targetSkillId };
}

export function computeFieldResearchState(save: EvaluatedSave | null) {
	const unlocked = save?.raw.shop?.fieldResearchPurchased === true;
	const stock = save?.inventory.get(ITEM_IDS.FIELD_RESEARCH) ?? 0;
	const spendRate = Number(save?.raw.research?.fieldResearchSpendRate ?? 0);
	const hasVip1 = (save?.raw.iap?.purchasedPacks ?? []).includes(IAP_PACK_IDS.VIP_1);
	const maxBoost = hasVip1 ? 5 : 2;
	const rateMultiplier =
		unlocked && spendRate > 0 && stock > 0 ? 1 + maxBoost * (spendRate / 10) : 1;
	return { unlocked, stock, spendRate, maxBoost, rateMultiplier };
}

export function computeActiveCauldronState(catalog: Catalog, save: EvaluatedSave | null) {
	const raw = save?.raw.cauldron;
	const active = Boolean(raw?.unlocked && raw.burningEnabled && raw.currentElement);
	const tier = clamp(Math.floor(Number(raw?.currentTier ?? 0)), 0, 5);
	const hearthActive = active && Boolean(raw?.hearthEnabled && raw.hearthUnlocked !== false);
	const crucibleActive = active && Boolean(raw?.crucibleEnabled && raw.crucibleUnlocked !== false);
	const magnitudeMultiplier = (hearthActive ? 2 : 1) * (crucibleActive ? 2 : 1);
	const buff =
		active && raw?.currentElement
			? (catalog.cauldronBuffByElement.get(raw.currentElement) ?? null)
			: null;
	const delta = buff ? CAULDRON_TIER_BASE[tier] * buff.bonusScale * (magnitudeMultiplier / 4) : 0;
	const chambers =
		hearthActive && crucibleActive
			? "Hearth+Crucible"
			: hearthActive
				? "Hearth"
				: crucibleActive
					? "Crucible"
					: "Base";
	return {
		active,
		element: active ? (raw?.currentElement ?? null) : null,
		tier,
		hearthEnabled: Boolean(raw?.hearthEnabled),
		crucibleEnabled: Boolean(raw?.crucibleEnabled),
		magnitudeMultiplier,
		buff,
		delta,
		chambers,
	};
}

export function computeScaledElixirValue(
	elixir: { bonusType: string; bonusValue: number },
	engine: BonusEngine,
): number {
	const alchemyStrength = engine.getSourceStrength("alchemy");
	const elixirYield = engine.evaluateGlobal(BONUS_IDS.ELIXIR_YIELD, "archmage").effectiveValue;
	const totalElixirScale = alchemyStrength * elixirYield;
	const isPreserve = elixir.bonusType === "preserve";
	return isPreserve
		? elixir.bonusValue * totalElixirScale
		: 1 + (elixir.bonusValue - 1) * totalElixirScale;
}

export function getActiveSkillElixir(
	catalog: Catalog,
	save: EvaluatedSave,
	skillId: number,
	engine: BonusEngine,
): {
	itemId: number;
	name: string;
	bonusType: string;
	bonusValue: number;
	effectiveValue: number;
	ownedQty: number;
} | null {
	const hasPerSkillOverride = save.simulatedElixirSkillIds?.has(skillId) === true;
	const hasGlobalOverride = !hasPerSkillOverride && save.simulatedGlobalElixirId !== undefined;
	const selectedId = hasGlobalOverride
		? save.simulatedGlobalElixirId
		: save.raw.elixirs?.selectedElixirs?.[String(skillId)];
	if (selectedId == null) return null;
	const elixir = catalog.elixirById.get(selectedId);
	if (!elixir) return null;
	const ownedQty = save.inventory.get(elixir.id) ?? 0;
	const isSimulatedOverride = hasPerSkillOverride || hasGlobalOverride;
	if (!isSimulatedOverride && getUsableInventoryQty(save, elixir.id) <= 0) return null;

	const effectiveValue = computeScaledElixirValue(elixir, engine);
	return {
		itemId: elixir.id,
		name: elixir.name,
		bonusType: elixir.bonusType,
		bonusValue: elixir.bonusValue,
		effectiveValue,
		ownedQty,
	};
}
