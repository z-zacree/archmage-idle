import {
	computeMercantileNodeValue,
	createBaseBreakdown,
	evaluateActionStats,
	formatBonusValue,
	getBonusEngine,
} from "../bonusEngine";
import type { Catalog } from "../catalog";
import { BONUS_IDS, ITEM_IDS, MERCANTILE_NODE_IDS, SKILL_IDS } from "../ids";
import { asFactorMultiplier, combineBreakdown } from "../stationBreakdown";
import type {
	BonusFactor,
	EvaluatedSave,
	MercantileData,
	MercantileNodeDef,
	MercantileTreeNodeView,
	StatBreakdown,
} from "../types";

export const MERCANTILE_ROW_LEVEL_GATES = [1, 10, 20, 35, 50, 65, 80, 95] as const;

function formatMercantileNodeEffect(
	node: MercantileNodeDef,
	rank: number,
	mercantileStrength: number,
	bonusFormat: string | null,
): string | null {
	if (node.id === MERCANTILE_NODE_IDS.COMMODITY_SWAP) {
		return rank > 0 ? `+${rank * 10}% Commodity Swap` : "Unlocks Commodity Swaps (+10%/lv)";
	}
	if (node.id === MERCANTILE_NODE_IDS.BETTER_COUNTERPARTIES) {
		if (rank <= 0) return "Tier 1 (Lv 1-3 unlock T2-T4, Lv 4 +10% Swap)";
		const tier = Math.min(4, 1 + rank);
		return rank >= 4 ? `Swap Tier ${tier} · +10% Swap` : `Swap Tier ${tier}`;
	}
	const computed = computeMercantileNodeValue(node, rank, mercantileStrength);
	if (!computed) return null;
	if (computed.channel === "additive" && node.bonusId === BONUS_IDS.BAZAAR_PRESTIGE_CAP) {
		return `+${Number(computed.value.toFixed(2))}`;
	}
	return formatBonusValue(computed.value, bonusFormat, computed.channel);
}

export function evaluateMercantileData(
	catalog: Catalog,
	save: EvaluatedSave | null,
): MercantileData {
	const realSave = save?.isCodexSimulation ? null : save;
	const engine = realSave ? getBonusEngine(catalog, realSave) : undefined;
	const mercState = realSave?.skills.get(SKILL_IDS.MERCANTILE);
	const skillUnlocked = realSave ? Boolean(mercState?.unlocked) : true;
	const mercantileSkillLevel = mercState?.unlocked ? mercState.level : 1;
	const ownedMerchantSeals = realSave ? (realSave.inventory.get(ITEM_IDS.MERCHANT_SEAL) ?? 0) : null;

	const node4Rank = realSave
		? (realSave.mercantileLevels.get(MERCANTILE_NODE_IDS.COMMODITY_SWAP) ?? 0)
		: 0;
	const node6Rank = realSave
		? (realSave.mercantileLevels.get(MERCANTILE_NODE_IDS.BETTER_COUNTERPARTIES) ?? 0)
		: 0;
	const commoditySwapMaxTier = realSave ? (node4Rank > 0 ? Math.min(4, 1 + node6Rank) : 0) : 4;
	const commoditySwapChance =
		realSave && node4Rank > 0 ? Math.min(0.5, node4Rank * 0.1 + (node6Rank >= 4 ? 0.1 : 0)) : 0;

	const upgradeDiscount = engine
		? engine.evaluateGlobal(BONUS_IDS.MERCANTILE_UPGRADE_DISCOUNT, "archmage")
		: createBaseBreakdown("Mercantile Upgrade Discount", 1, "multiplier");
	const tradeProfitBd = engine
		? engine.evaluateGlobal(BONUS_IDS.MERCANTILE_SEAL_OUTPUT, "archmage")
		: createBaseBreakdown("Mercantile Seal Output", 0, "percent");
	const commoditySwapQty = engine
		? engine.evaluateGlobal(BONUS_IDS.COMMODITY_SWAP_QTY, "archmage")
		: createBaseBreakdown("Commodity Swap Quantity", 1, "multiplier");
	const swapQtyMult = Math.max(1, commoditySwapQty.effectiveValue);

	const fundingActions = (catalog.actionsBySkillId.get(SKILL_IDS.MERCANTILE) ?? [])
		.filter((a) => !a.hiddenFromActionLists)
		.map((action) => {
			const stats = evaluateActionStats(catalog, save, action.id);
			const bands = action.requirementBands ?? [];
			let activeBandIndex = 0;
			for (let i = 0; i < bands.length; i++) {
				if (stats.actionLevel >= bands[i].minActionLevel) activeBandIndex = i;
			}

			const baseSealAmt =
				action.itemOutputs.find((o) => o.itemId === ITEM_IDS.MERCHANT_SEAL)?.amount ?? 1;
			let sealOutput: StatBreakdown;
			if (!realSave) {
				if (stats.output.factors.length > 0) {
					const rawSeals = combineBreakdown(
						"Merchant Seals / Completion",
						baseSealAmt,
						[stats.output],
						[],
						"flat",
					);
					sealOutput = {
						...rawSeals,
						effectiveValue: Math.max(1, Math.floor(rawSeals.effectiveValue)),
					};
				} else {
					sealOutput = createBaseBreakdown(
						"Merchant Seals / Completion",
						baseSealAmt,
						"flat",
					);
				}
			} else {
				const extraFactors: BonusFactor[] = [
					{
						id: `mercantile:skillLv:${action.id}`,
						bonusId: BONUS_IDS.MERCANTILE_SEAL_OUTPUT,
						label: `Mercantile Skill Lv ${mercantileSkillLevel}`,
						sourceCategory: "skill",
						channel: "multiplicative",
						value: Math.max(1, mercantileSkillLevel),
						actorScope: "all",
					},
				];
				const rawSeals = combineBreakdown(
					"Merchant Seals / Completion",
					baseSealAmt,
					[stats.output, asFactorMultiplier(tradeProfitBd)],
					extraFactors,
					"flat",
				);
				sealOutput = {
					...rawSeals,
					effectiveValue: Math.max(1, Math.floor(rawSeals.effectiveValue)),
				};
			}

			const rawSwaps = action.commoditySwaps ?? [];
			const eligibleSwaps =
				save && commoditySwapMaxTier > 0
					? rawSwaps.filter((w) => w.minTier <= commoditySwapMaxTier)
					: rawSwaps;
			const denomWeight = eligibleSwaps.reduce((s, w) => s + w.weight, 0) || 1;
			const fullWeight = rawSwaps.reduce((s, w) => s + w.weight, 0) || 1;
			const commoditySwaps = rawSwaps.map((sw) => {
				const unlocked = realSave ? commoditySwapMaxTier >= sw.minTier : true;
				const weightBase = save && commoditySwapMaxTier > 0 ? denomWeight : fullWeight;
				return {
					itemId: sw.itemId,
					baseAmount: sw.amount,
					effectiveAmount: Math.max(1, Math.round(sw.amount * swapQtyMult)),
					chance: unlocked ? sw.weight / weightBase : sw.weight / fullWeight,
					minTier: sw.minTier,
					unlocked,
				};
			});

			return {
				action,
				stats,
				sealOutput,
				activeBandIndex,
				bands,
				commoditySwaps,
			};
		});

	const nodeByPos = new Map<string, number>();
	for (const n of catalog.mercantileTree) {
		nodeByPos.set(`${n.row}:${n.col}`, n.id);
	}
	const discountDiv = Math.max(1, upgradeDiscount.effectiveValue);
	const mercantileStrength = engine?.getSourceStrength("mercantile") ?? 1;

	const treeNodes: MercantileTreeNodeView[] = catalog.mercantileTree.map((node) => {
		const rank = realSave ? (realSave.mercantileLevels.get(node.id) ?? 0) : 0;
		const requiredSkillLevel = MERCANTILE_ROW_LEVEL_GATES[node.row - 1] ?? 1;
		let unlocked: boolean;
		if (!realSave) {
			unlocked = node.row === 1;
		} else if (!skillUnlocked || mercantileSkillLevel < requiredSkillLevel) {
			unlocked = false;
		} else if (node.row === 1) {
			unlocked = true;
		} else {
			const neighbors = [
				nodeByPos.get(`${node.row - 1}:${node.col}`),
				nodeByPos.get(`${node.row + 1}:${node.col}`),
				nodeByPos.get(`${node.row}:${node.col - 1}`),
				nodeByPos.get(`${node.row}:${node.col + 1}`),
			];
			unlocked = neighbors.some(
				(nid) => nid != null && (realSave.mercantileLevels.get(nid) ?? 0) >= 2,
			);
		}
		const discountedCosts = node.sealCostByLevel.map((c) =>
			Math.max(1, Math.floor(c / discountDiv)),
		);
		const nextSealCost = rank < node.maxLevel ? (discountedCosts[rank] ?? null) : null;
		const bonusFormat =
			node.bonusId != null ? (catalog.bonusDefs[String(node.bonusId)]?.format ?? null) : null;

		return {
			id: node.id,
			row: node.row,
			col: node.col,
			name: node.name,
			description: node.description,
			rank,
			maxLevel: node.maxLevel,
			requiredSkillLevel,
			unlocked,
			sealCostByLevel: discountedCosts,
			nextSealCost,
			activeEffectLabel:
				rank > 0
					? formatMercantileNodeEffect(node, rank, mercantileStrength, bonusFormat)
					: null,
			maxEffectLabel: formatMercantileNodeEffect(
				node,
				node.maxLevel,
				mercantileStrength,
				bonusFormat,
			),
		};
	});

	const lockedCount =
		fundingActions.filter((a) => !a.stats.unlocked).length +
		treeNodes.filter((n) => !n.unlocked && n.rank === 0).length;

	return {
		isCodexMode: realSave === null,
		skillUnlocked,
		mercantileSkillLevel,
		sealItemId: ITEM_IDS.MERCHANT_SEAL,
		ownedMerchantSeals,
		commoditySwapChance,
		commoditySwapMaxTier,
		commoditySwapQty,
		upgradeDiscount,
		fundingActions,
		treeNodes,
		rowLevelGates: MERCANTILE_ROW_LEVEL_GATES,
		lockedCount,
	};
}
