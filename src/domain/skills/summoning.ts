import {
	computeSpiritBonusValue,
	createBaseBreakdown,
	evaluateActionStats,
	formatBonusValue,
	getBonusEngine,
} from "../bonusEngine";
import type { Catalog } from "../catalog";
import { BONUS_IDS } from "../ids";
import type { EvaluatedSave, SpiritSlotView, SpiritView, SummoningData } from "../types";

const ANCHORING_ACTION_ID = 700;

export function evaluateSummoningData(
	catalog: Catalog,
	save: EvaluatedSave | null,
): SummoningData {
	const realSave = save?.isCodexSimulation ? null : save;
	const engine = realSave ? getBonusEngine(catalog, realSave) : undefined;
	const anchoringStats = evaluateActionStats(catalog, save, ANCHORING_ACTION_ID);
	const spiritStrength = engine?.getSourceStrength("spirit") ?? 1;

	const passiveAnchorXpMultiplier = engine
		? engine.evaluateGlobal(2914, "archmage")
		: createBaseBreakdown("Passive Anchoring XP", 1, "multiplier");
	const goldDiscount = engine
		? engine.evaluateGlobal(BONUS_IDS.SPIRIT_GOLD_DISCOUNT, "archmage")
		: createBaseBreakdown("Spirit Slotting Gold Discount", 1, "multiplier");
	const itemDiscount = engine
		? engine.evaluateGlobal(BONUS_IDS.SPIRIT_ITEM_DISCOUNT, "archmage")
		: createBaseBreakdown("Spirit Slotting Item Discount", 1, "multiplier");

	const selectedMap = realSave?.raw.spirits?.selectedSpirits ?? {};
	const unlockedSlotIds = new Set<number>(realSave?.raw.spirits?.unlockedSlotIds ?? [1]);
	unlockedSlotIds.add(1);

	let slottedCount = 0;
	let activeSoulCostPerCycle = 0;
	let unlockedSpiritsCount = 0;

	const slots: SpiritSlotView[] = catalog.spiritSlots.map((slot, idx) => {
		const prevSlotId = idx > 0 ? catalog.spiritSlots[idx - 1].id : null;
		const prevHasSlotted = prevSlotId != null && selectedMap[String(prevSlotId)] != null;
		const slotUnlocked = realSave
			? unlockedSlotIds.has(slot.id) || prevHasSlotted
			: slot.id === 1;
		const selectedSpiritId = realSave ? (selectedMap[String(slot.id)] ?? null) : null;
		if (selectedSpiritId != null) slottedCount += 1;

		const spirits: SpiritView[] = slot.spiritIds
			.map((id) => catalog.spiritById.get(id))
			.filter((sp): sp is NonNullable<typeof sp> => sp != null)
			.map((sp) => {
				const unlocked = realSave ? realSave.unlockedSpirits.has(sp.id) : sp.progressionLevel <= 1;
				if (realSave && unlocked) unlockedSpiritsCount += 1;
				const slotted = selectedSpiritId === sp.id;
				const level = realSave ? (realSave.actionLevels.get(sp.backendActionId) ?? 1) : 1;

				if (realSave && slotted && level < 100) {
					activeSoulCostPerCycle += Math.max(1, Math.round(sp.progressionLevel * 4));
				}

				const { progress, value: currentBonusValue } = computeSpiritBonusValue(
					sp,
					level,
					spiritStrength,
				);
				const { value: maxBonusValue } = computeSpiritBonusValue(sp, 100, spiritStrength);
				const defFormat = catalog.bonusDefs[String(sp.bonusId)]?.format ?? null;

				const goldDiv = Math.max(1, goldDiscount.effectiveValue);
				const itemDiv = Math.max(1, itemDiscount.effectiveValue);

				return {
					id: sp.id,
					slotId: slot.id,
					name: sp.name,
					description: sp.description,
					effectLabel: sp.effectLabel,
					progressionLevel: sp.progressionLevel,
					backendActionId: sp.backendActionId,
					bonusId: sp.bonusId,
					bonusMode: sp.bonusMode,
					unlocked,
					permanentlyActive: Boolean(realSave && unlocked),
					slotted,
					level,
					progress,
					currentBonusValue,
					maxBonusValue,
					currentBonusLabel: formatBonusValue(currentBonusValue, defFormat, sp.bonusMode),
					maxBonusLabel: formatBonusValue(maxBonusValue, defFormat, sp.bonusMode),
					baseGoldCost: sp.goldCost,
					effectiveGoldCost: Math.max(1, Math.floor(sp.goldCost / goldDiv)),
					effectiveItemCosts: sp.itemCosts.map((c) => ({
						itemId: c.itemId,
						amount: Math.max(1, Math.floor(c.amount / itemDiv)),
					})),
				};
			});

		return {
			id: slot.id,
			name: slot.name,
			description: slot.description,
			color: slot.color,
			unlockGoldCost: slot.unlockGoldCost,
			unlocked: slotUnlocked,
			selectedSpiritId,
			spirits,
		};
	});

	const totalSpiritsCount = catalog.spirits.length;

	return {
		isCodexMode: realSave === null,
		anchoringStats,
		passiveCycleSeconds: 300,
		passiveAnchorXpMultiplier,
		slottedCount,
		activeSoulCostPerCycle,
		goldDiscount,
		itemDiscount,
		unlockedSpiritsCount,
		totalSpiritsCount,
		lockedCount: totalSpiritsCount - unlockedSpiritsCount,
		slots,
	};
}
