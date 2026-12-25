import {
	computeDiplomacyEnemyDpsReduction,
	computeDiplomacyEnemyHpReduction,
	createBaseBreakdown,
	evaluateActionStats,
	getBonusEngine,
} from "../bonusEngine";
import type { Catalog } from "../catalog";
import { ACTION_IDS, BONUS_IDS, IAP_PACK_IDS, ITEM_IDS, SKILL_IDS } from "../ids";
import { getLocationStatus } from "../locations";
import { computeLocationsWithinHops } from "../saveEvaluator";
import { combineBreakdown } from "../stationBreakdown";
import type {
	BonusFactor,
	DiplomacyData,
	DiplomacyPrimaryTributeView,
	EvaluatedSave,
	StatBreakdown,
} from "../types";

export function evaluateDiplomacyData(
	catalog: Catalog,
	save: EvaluatedSave | null,
): DiplomacyData {
	const realSave = save?.isCodexSimulation ? null : save;
	const engine = realSave ? getBonusEngine(catalog, realSave) : undefined;
	const dipState = realSave?.skills.get(SKILL_IDS.DIPLOMACY);
	const skillUnlocked = realSave ? Boolean(dipState?.unlocked) : true;
	const diplomacySkillLevel = dipState?.unlocked ? dipState.level : 1;

	const rangeLevel = Number(realSave?.raw.shop?.diplomacyRangeLevel ?? 0);
	const spilloverLevel = Number(realSave?.raw.shop?.diplomacySpilloverLevel ?? 0);
	const hasVip5 = (realSave?.raw.iap?.purchasedPacks ?? []).includes(IAP_PACK_IDS.VIP_5);

	const spilloverTiers = [
		{ distance: 1, percent: 50, active: spilloverLevel >= 1, source: "Shop Spillover Lv 1" },
		{ distance: 2, percent: 10, active: spilloverLevel >= 2, source: "Shop Spillover Lv 2" },
		{ distance: 3, percent: 5, active: hasVip5, source: "VIP 5" },
	];

	const globalEnemyHpReduction = computeDiplomacyEnemyHpReduction(realSave, engine);

	// accessibleLocations already includes conqueredLocations + loc 1
	const seedLocations = realSave ? realSave.accessibleLocations : [1];
	const inRangeSet = computeLocationsWithinHops(catalog, seedLocations, Math.max(0, rangeLevel));

	const itemCostMult = engine
		? engine.evaluateGlobal(BONUS_IDS.EFFICIENT_TRIBUTE, "archmage").effectiveValue
		: 1;
	const frontierXpBd = engine
		? engine.evaluateGlobal(BONUS_IDS.FRONTIER_DIPLOMACY, "archmage")
		: null;

	const locations = catalog.locations.map((loc) => {
		const status = getLocationStatus(loc.id, realSave);
		const inRange = inRangeSet.has(loc.id);
		const unlocked = realSave ? Boolean(skillUnlocked && inRange) : loc.id === 1;
		const diplomacyLevel = realSave
			? (realSave.locationLevels.get(`${SKILL_IDS.DIPLOMACY}:${loc.id}`) ?? 1)
			: 1;
		const stats = evaluateActionStats(catalog, save, ACTION_IDS.DIPLOMACY_NEGOTIATE, {
			actionLevel: diplomacyLevel,
		});

		const primaryItemId = loc.diplomacyTribute?.itemId ?? ITEM_IDS.GOLD_SENTINEL;
		const primaryIsGold = primaryItemId === ITEM_IDS.GOLD_SENTINEL;
		const basePrimaryAmount = loc.diplomacyTribute?.amount ?? 0;
		const addItem = loc.diplomacyTribute?.additionalItem ?? null;

		const dungeonXpFactor: BonusFactor[] = loc.isDungeon
			? [
					{
						id: "diplomacy:dungeonXp",
						bonusId: BONUS_IDS.SKILL_XP,
						label: "Dungeon ×2 Diplomacy XP",
						sourceCategory: "skill",
						channel: "multiplicative",
						value: 2,
						actorScope: "all",
					},
				]
			: [];

		let xpBreakdown: StatBreakdown;
		let tributeReduction: StatBreakdown;
		let primaryTribute: DiplomacyPrimaryTributeView = {
			itemId: primaryItemId,
			isGold: primaryIsGold,
			baseAmount: basePrimaryAmount,
			effectiveAmount: basePrimaryAmount,
		};
		let additionalItemTribute = addItem
			? { itemId: addItem.itemId, baseAmount: addItem.amount, effectiveAmount: addItem.amount }
			: null;
		let enemyDpsReduction = 0;

		const locBaseXp = Math.floor(10 + loc.difficulty * 2);

		if (!realSave || !engine || !frontierXpBd) {
			if (dungeonXpFactor.length > 0 || stats.xp.factors.length > 0) {
				const rawXp = combineBreakdown(
					"Diplomacy XP",
					locBaseXp,
					[stats.xp],
					dungeonXpFactor,
					"xp",
					dungeonXpFactor.length > 0 ? "Dungeon grants ×2 base Diplomacy XP" : undefined,
				);
				xpBreakdown = { ...rawXp, effectiveValue: Math.floor(rawXp.effectiveValue) };
			} else {
				xpBreakdown = createBaseBreakdown("Diplomacy XP", locBaseXp, "xp");
			}
			tributeReduction = createBaseBreakdown("Tribute Reduction", 0, "percent");
		} else {
			const xpParts: StatBreakdown[] = [stats.xp];
			if (status !== "conquered" && frontierXpBd.factors.length > 0) {
				xpParts.push(frontierXpBd);
			}
			const rawXp = combineBreakdown(
				"Diplomacy XP",
				locBaseXp,
				xpParts,
				dungeonXpFactor,
				"xp",
			);
			xpBreakdown = { ...rawXp, effectiveValue: Math.floor(rawXp.effectiveValue) };

			const locTributeRed = diplomacyLevel * 0.005;
			const tributeBd = engine.evaluateGlobal(BONUS_IDS.TRIBUTE_REDUCTION, "archmage", [
				{
					id: `${BONUS_IDS.TRIBUTE_REDUCTION}:dipLoc:${loc.id}`,
					bonusId: BONUS_IDS.TRIBUTE_REDUCTION,
					label: `Location Lv ${diplomacyLevel} Tribute Reduction`,
					sourceCategory: "actionLevel",
					channel: "additive",
					value: locTributeRed,
					actorScope: "all",
				},
			]);
			const rawRed = Math.max(0, tributeBd.effectiveValue);
			const effRed = Math.min(0.99, rawRed);
			tributeReduction = {
				...tributeBd,
				label: "Tribute Reduction",
				baseValue: 0,
				effectiveValue: effRed,
				additiveSum: effRed,
				unit: "percent",
				note: rawRed > 0.99 ? "Capped at 99%" : undefined,
			};

			const primaryMult = primaryIsGold ? 1 - effRed : (1 - effRed) * itemCostMult;
			primaryTribute = {
				itemId: primaryItemId,
				isGold: primaryIsGold,
				baseAmount: basePrimaryAmount,
				effectiveAmount:
					basePrimaryAmount > 0 ? Math.max(1, Math.floor(basePrimaryAmount * primaryMult)) : 0,
			};
			if (addItem) {
				additionalItemTribute = {
					itemId: addItem.itemId,
					baseAmount: addItem.amount,
					effectiveAmount: Math.max(
						1,
						Math.floor(addItem.amount * (1 - effRed) * itemCostMult),
					),
				};
			}

			enemyDpsReduction = computeDiplomacyEnemyDpsReduction(realSave, loc.id, engine).total;
		}

		return {
			location: loc,
			status,
			inRange,
			unlocked,
			diplomacyLevel,
			stats,
			xpBreakdown,
			tributeReduction,
			primaryTribute,
			additionalItemTribute,
			enemyDpsReduction,
		};
	});

	const lockedCount = locations.filter((l) => !l.unlocked).length;

	return {
		isCodexMode: realSave === null,
		skillUnlocked,
		diplomacySkillLevel,
		rangeLevel,
		spilloverTiers,
		globalEnemyHpReduction,
		locations,
		lockedCount,
	};
}
