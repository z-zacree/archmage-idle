import {
	type BonusEngine,
	buildBonusEngine,
	createBaseBreakdown,
	evaluateActionStats,
} from "./bonusEngine";
import type { Catalog } from "./catalog";
import { getLocationStatus } from "./locations";
import type {
	AppraisalData,
	BonusFactor,
	DiplomacyData,
	EvaluatedSave,
	LocationDef,
	MercantileData,
	ScavengingData,
	StatBreakdown,
} from "./types";

export const MERCANTILE_ROW_LEVEL_GATES = [1, 10, 20, 35, 50, 65, 80, 95] as const;

function clamp(v: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, v));
}

function combineMultiplicative(
	label: string,
	baseValue: number,
	parts: StatBreakdown[],
	extraFactors: BonusFactor[],
	unit: StatBreakdown["unit"],
	note?: string,
): StatBreakdown {
	const factors: BonusFactor[] = [];
	let multProd = 1;
	let addSum = 0;
	let combined = 1;

	for (const part of parts) {
		for (const f of part.factors) factors.push(f);
		multProd *= part.multiplicativeProduct;
		addSum += part.additiveSum;
		combined *= part.combinedMultiplier;
	}
	for (const f of extraFactors) {
		factors.push(f);
		if (f.channel === "multiplicative") {
			multProd *= f.value;
			combined *= f.value;
		} else {
			addSum += f.value;
			combined *= 1 + f.value;
		}
	}

	return {
		label,
		baseValue,
		effectiveValue: baseValue * combined,
		multiplicativeProduct: multProd,
		additiveSum: addSum,
		combinedMultiplier: combined,
		factors,
		unit,
		note,
	};
}

function computeLocationsWithinHops(
	catalog: Catalog,
	seeds: Iterable<number>,
	maxHops: number,
): Set<number> {
	const visited = new Set<number>();
	const queue: [number, number][] = [];
	for (const id of seeds) {
		if (!visited.has(id)) {
			visited.add(id);
			queue.push([id, 0]);
		}
	}
	while (queue.length > 0) {
		const [curId, depth] = queue.shift()!;
		if (depth >= maxHops) continue;
		const loc = catalog.locationById.get(curId);
		if (!loc) continue;
		for (const adjId of loc.adjacentIds) {
			if (!visited.has(adjId)) {
				visited.add(adjId);
				queue.push([adjId, depth + 1]);
			}
		}
	}
	return visited;
}

export function evaluateAppraisalData(
	catalog: Catalog,
	save: EvaluatedSave | null,
	prebuiltEngine?: BonusEngine,
): AppraisalData {
	const engine = save ? (prebuiltEngine ?? buildBonusEngine(catalog, save)) : undefined;
	const appraisalState = save?.skills.get(13);
	const appraisalSkillLevel = appraisalState?.unlocked ? appraisalState.level : 1;

	const identifyAction = catalog.actionById.get(1101)!;
	const identifyStats = evaluateActionStats(catalog, save, 1101, {}, engine);
	const outcomeLevelRed = engine ? engine.evaluateGlobal(2700, "archmage").effectiveValue : 0;
	const secondOutcomeThreshold = Math.max(1, 5 - outcomeLevelRed);

	const studyActions = (catalog.actionsBySkillId.get(13) ?? [])
		.filter((a) => a.category === "study")
		.map((action) => ({
			action,
			stats: evaluateActionStats(catalog, save, action.id, {}, engine),
			candidateItemIds: action.studyCandidates ?? [],
		}));

	const artifacts = catalog.locations
		.filter((loc): loc is LocationDef & { mysteriousArtifactId: number } =>
			loc.mysteriousArtifactId != null,
		)
		.sort((a, b) => (a.artifactLevel ?? 1) - (b.artifactLevel ?? 1) || a.id - b.id)
		.map((loc) => {
			const artifactLevel = loc.artifactLevel ?? 1;
			const unlocked = save
				? Boolean(appraisalState?.unlocked && appraisalSkillLevel >= artifactLevel)
				: artifactLevel <= 1;
			return {
				locationId: loc.id,
				locationName: loc.name,
				element: loc.element,
				mysteriousArtifactId: loc.mysteriousArtifactId,
				artifactLevel,
				curioId: loc.curioId,
				uniqueArtifactPool: loc.uniqueArtifactPool,
				unlocked,
				ownedArtifactQty: save ? (save.inventory.get(loc.mysteriousArtifactId) ?? 0) : null,
			};
		});

	return {
		isCodexMode: save === null,
		appraisalSkillLevel,
		identifyAction,
		identifyStats,
		secondOutcomeThreshold,
		studyActions,
		artifacts,
	};
}

export function evaluateMercantileData(
	catalog: Catalog,
	save: EvaluatedSave | null,
	prebuiltEngine?: BonusEngine,
): MercantileData {
	const engine = save ? (prebuiltEngine ?? buildBonusEngine(catalog, save)) : undefined;
	const mercState = save?.skills.get(14);
	const mercantileSkillLevel = mercState?.unlocked ? mercState.level : 1;
	const ownedMerchantSeals = save ? (save.inventory.get(1351) ?? 0) : null;

	const node4Rank = save ? (save.mercantileLevels.get(4) ?? 0) : 0;
	const node6Rank = save ? (save.mercantileLevels.get(6) ?? 0) : 0;
	const commoditySwapChance = save
		? Math.min(0.5, node4Rank * 0.1 + (node6Rank >= 4 ? 0.1 : 0))
		: 0;
	const commoditySwapMaxTier = save ? (node4Rank > 0 ? Math.max(1, node6Rank) : 0) : 4;

	const upgradeDiscount = engine
		? engine.evaluateGlobal(2052, "archmage")
		: createBaseBreakdown("Mercantile Upgrade Discount", 1, "multiplier");
	const tradeProfitBd = engine
		? engine.evaluateGlobal(2103, "archmage")
		: createBaseBreakdown("Mercantile Seal Output", 0, "percent");

	const fundingActions = (catalog.actionsBySkillId.get(14) ?? [])
		.filter((a) => !a.hiddenFromActionLists)
		.map((action) => {
			const stats = evaluateActionStats(catalog, save, action.id, {}, engine);
			const bands = action.requirementBands ?? [];
			let activeBandIndex = 0;
			for (let i = 0; i < bands.length; i++) {
				if (stats.actionLevel >= bands[i].minActionLevel) activeBandIndex = i;
			}

			const baseSealAmt = action.itemOutputs.find((o) => o.itemId === 1351)?.amount ?? 1;
			let sealOutput: StatBreakdown;
			if (!save) {
				sealOutput = createBaseBreakdown("Merchant Seals / Completion", baseSealAmt, "flat");
			} else {
				const extraFactors: BonusFactor[] = [
					{
						id: `mercantile:skillLv:${action.id}`,
						bonusId: 2103,
						label: `Mercantile Skill Lv ${mercantileSkillLevel}`,
						sourceCategory: "skill",
						channel: "multiplicative",
						value: Math.max(1, mercantileSkillLevel),
						actorScope: "all",
					},
				];
				const profitPart: StatBreakdown = {
					...tradeProfitBd,
					combinedMultiplier: 1 + tradeProfitBd.effectiveValue,
				};
				const rawSeals = combineMultiplicative(
					"Merchant Seals / Completion",
					baseSealAmt,
					[stats.output, profitPart],
					extraFactors,
					"flat",
				);
				sealOutput = {
					...rawSeals,
					effectiveValue: Math.max(1, Math.floor(rawSeals.effectiveValue)),
				};
			}

			const rawSwaps = action.commoditySwaps ?? [];
			const totalWeight = rawSwaps.reduce((s, w) => s + w.weight, 0) || 1;
			const commoditySwaps = rawSwaps.map((sw) => ({
				itemId: sw.itemId,
				amount: sw.amount,
				weight: sw.weight,
				chance: sw.weight / totalWeight,
				minTier: sw.minTier,
				unlocked: save ? commoditySwapMaxTier >= sw.minTier : true,
			}));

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

	const treeNodes = catalog.mercantileTree.map((node) => {
		const rank = save ? (save.mercantileLevels.get(node.id) ?? 0) : 0;
		const requiredSkillLevel = MERCANTILE_ROW_LEVEL_GATES[node.row - 1] ?? 1;
		let unlocked: boolean;
		if (!save) {
			unlocked = node.row === 1;
		} else if (!mercState?.unlocked || mercantileSkillLevel < requiredSkillLevel) {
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
			unlocked = neighbors.some((nid) => nid != null && (save.mercantileLevels.get(nid) ?? 0) >= 2);
		}
		const discountedCosts = node.sealCostByLevel.map((c) => Math.max(1, Math.floor(c / discountDiv)));
		const nextSealCost = rank < node.maxLevel ? (discountedCosts[rank] ?? null) : null;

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
		};
	});

	return {
		isCodexMode: save === null,
		mercantileSkillLevel,
		ownedMerchantSeals,
		commoditySwapChance,
		commoditySwapMaxTier,
		upgradeDiscount,
		fundingActions,
		treeNodes,
		rowLevelGates: MERCANTILE_ROW_LEVEL_GATES,
	};
}

export function evaluateScavengingData(
	catalog: Catalog,
	save: EvaluatedSave | null,
	prebuiltEngine?: BonusEngine,
): ScavengingData {
	const engine = save ? (prebuiltEngine ?? buildBonusEngine(catalog, save)) : undefined;
	const scavState = save?.skills.get(12);
	const scavengingSkillLevel = scavState?.unlocked ? scavState.level : 1;
	const stockpileAllowance =
		1 + (engine ? Math.round(engine.evaluateGlobal(2917, "archmage").effectiveValue) : 0);
	const lensOfFortuneEquipped = save?.raw.battle?.loadout?.skillingArtifactId === 1215;

	const artRateBd = engine ? engine.evaluateGlobal(2651, "archmage") : null;
	const matQtyBd = engine ? engine.evaluateGlobal(2601, "archmage") : null;
	const adjArtMult = engine ? engine.evaluateGlobal(2922, "archmage").effectiveValue : 1;

	const locations = catalog.locations.map((loc) => {
		const conquered = save ? save.conqueredLocations.has(loc.id) : loc.id === 1;
		const unlocked = save ? Boolean(scavState?.unlocked && conquered) : loc.id === 1;
		const scavLevel = save ? (save.locationLevels.get(`12:${loc.id}`) ?? 1) : 1;
		const stats = evaluateActionStats(catalog, save, 1350, { actionLevel: scavLevel }, engine);

		let adjacentLevelSum = 0;
		const adjacentConqueredSearches: ScavengingData["locations"][number]["adjacentConqueredSearches"] =
			[];
		for (const adjId of loc.adjacentIds) {
			const adjLoc = catalog.locationById.get(adjId);
			if (!adjLoc) continue;
			if (save) {
				adjacentLevelSum += save.locationLevels.get(`12:${adjId}`) ?? 0;
				if (save.conqueredLocations.has(adjId)) {
					const baseAdjChance = adjLoc.artifactDropChance;
					const effAdjChance = clamp(
						baseAdjChance * (artRateBd?.effectiveValue ?? 1) * adjArtMult,
						0,
						1,
					);
					adjacentConqueredSearches.push({
						locationId: adjLoc.id,
						locationName: adjLoc.name,
						mysteriousArtifactId: adjLoc.mysteriousArtifactId,
						artifactDropChance: effAdjChance,
					});
				}
			}
		}

		let xpBreakdown: StatBreakdown;
		let outputBreakdown: StatBreakdown;
		let artifactChance: StatBreakdown;

		if (!save || !artRateBd || !matQtyBd) {
			xpBreakdown = stats.xp;
			outputBreakdown = stats.output;
			artifactChance = createBaseBreakdown(
				"Mysterious Artifact Chance",
				loc.artifactDropChance,
				"percent",
			);
		} else {
			const xpExtra: BonusFactor[] =
				adjacentLevelSum > 0
					? [
							{
								id: `scavenging:adjSynergy:${loc.id}`,
								bonusId: 2071,
								label: `Adjacent Hex Synergy (ΣLv ${adjacentLevelSum})`,
								sourceCategory: "skill",
								channel: "multiplicative",
								value: 1 + adjacentLevelSum * 0.01,
								actorScope: "all",
							},
						]
					: [];
			const rawXp = combineMultiplicative(
				"Scavenging XP",
				stats.xp.baseValue,
				[stats.xp],
				xpExtra,
				"xp",
			);
			xpBreakdown = {
				...rawXp,
				effectiveValue: Math.floor(rawXp.effectiveValue),
			};

			outputBreakdown = combineMultiplicative(
				"Scavenging Material Output",
				1,
				[stats.output, matQtyBd],
				[],
				"multiplier",
			);

			const locScale = 1 + 0.1 * ((scavLevel - 1) / 99);
			const artExtra: BonusFactor[] = [];
			if (scavLevel > 1) {
				artExtra.push({
					id: `2651:scavLocLv:${loc.id}`,
					bonusId: 2651,
					label: `Location Lv ${scavLevel} Scaling`,
					sourceCategory: "actionLevel",
					channel: "multiplicative",
					value: locScale,
					actorScope: "all",
				});
			}
			if (scavLevel >= 100) {
				artExtra.push({
					id: `2651:scavAl100:${loc.id}`,
					bonusId: 2651,
					label: "Scavenging Lv 100 Bonus",
					sourceCategory: "actionLevel",
					channel: "multiplicative",
					value: 1.5,
					actorScope: "all",
				});
			}
			const rawArt = combineMultiplicative(
				"Mysterious Artifact Chance",
				loc.artifactDropChance,
				[artRateBd],
				artExtra,
				"percent",
			);
			artifactChance = {
				...rawArt,
				effectiveValue: clamp(rawArt.effectiveValue, 0, 1),
			};
		}

		return {
			location: loc,
			conquered,
			unlocked,
			scavLevel,
			stats,
			xpBreakdown,
			outputBreakdown,
			adjacentLevelSum,
			artifactChance,
			adjacentConqueredSearches,
			lensOfFortuneActive: Boolean(
				save && lensOfFortuneEquipped && adjacentConqueredSearches.length > 0,
			),
		};
	});

	return {
		isCodexMode: save === null,
		scavengingSkillLevel,
		stockpileAllowance,
		lensOfFortuneEquipped,
		locations,
	};
}

export function evaluateDiplomacyData(
	catalog: Catalog,
	save: EvaluatedSave | null,
	prebuiltEngine?: BonusEngine,
): DiplomacyData {
	const engine = save ? (prebuiltEngine ?? buildBonusEngine(catalog, save)) : undefined;
	const dipState = save?.skills.get(16);
	const diplomacySkillLevel = dipState?.unlocked ? dipState.level : 1;
	const diplomacyStrength = engine?.getSourceStrength("diplomacy") ?? 1;

	const rangeLevel = Number(save?.raw.shop?.diplomacyRangeLevel ?? 0);
	const spilloverLevel = Number(save?.raw.shop?.diplomacySpilloverLevel ?? 0);
	const hasVip5 = (save?.raw.iap?.purchasedPacks ?? []).includes(104);

	const spilloverTiers = [
		{ distance: 1, percent: 50, active: spilloverLevel >= 1, source: "Shop Spillover Lv 1" },
		{ distance: 2, percent: 10, active: spilloverLevel >= 2, source: "Shop Spillover Lv 2" },
		{ distance: 3, percent: 5, active: hasVip5, source: "VIP 5" },
	];

	const globalEnemyHpReduction =
		save && dipState?.unlocked && diplomacySkillLevel > 1
			? Math.min(0.5, (diplomacySkillLevel - 1) * (0.5 / 99) * diplomacyStrength)
			: 0;

	const seedLocations = new Set<number>();
	if (save) {
		for (const id of save.conqueredLocations) seedLocations.add(id);
		for (const id of save.accessibleLocations) seedLocations.add(id);
	} else {
		seedLocations.add(1);
	}
	const inRangeSet = computeLocationsWithinHops(catalog, seedLocations, Math.max(0, rangeLevel));

	const globalTributeRedBd = engine ? engine.evaluateGlobal(2104, "archmage") : null;
	const itemCostMult = engine ? engine.evaluateGlobal(2921, "archmage").effectiveValue : 1;
	const frontierXpBd = engine ? engine.evaluateGlobal(2930, "archmage") : null;
	const globalDipDpsRed = engine ? Math.max(0, engine.evaluateGlobal(2623, "archmage").effectiveValue) : 0;

	const locations = catalog.locations.map((loc) => {
		const status = getLocationStatus(loc.id, save);
		const inRange = inRangeSet.has(loc.id);
		const unlocked = save ? Boolean(dipState?.unlocked && inRange) : loc.id === 1;
		const diplomacyLevel = save ? (save.locationLevels.get(`16:${loc.id}`) ?? 1) : 1;
		const stats = evaluateActionStats(
			catalog,
			save,
			1300,
			{ actionLevel: diplomacyLevel },
			engine,
		);

		const baseGoldTribute = loc.diplomacyTribute?.amount ?? 0;
		const addItem = loc.diplomacyTribute?.additionalItem ?? null;

		let xpBreakdown: StatBreakdown;
		let tributeReduction: StatBreakdown;
		let effectiveGoldTribute = baseGoldTribute;
		let additionalItemTribute = addItem
			? { itemId: addItem.itemId, baseAmount: addItem.amount, effectiveAmount: addItem.amount }
			: null;
		let enemyDpsReduction = 0;

		if (!save || !globalTributeRedBd || !frontierXpBd) {
			xpBreakdown = loc.isDungeon
				? {
						...stats.xp,
						effectiveValue: Math.floor(stats.xp.effectiveValue * 2),
						note: "Dungeon grants ×2 base Diplomacy XP",
					}
				: stats.xp;
			tributeReduction = createBaseBreakdown("Tribute Reduction", 0, "percent");
		} else {
			const xpParts: StatBreakdown[] = [stats.xp];
			if (status !== "conquered" && frontierXpBd.factors.length > 0) {
				xpParts.push(frontierXpBd);
			}
			const xpExtra: BonusFactor[] = loc.isDungeon
				? [
						{
							id: "diplomacy:dungeonXp",
							bonusId: 2071,
							label: "Dungeon ×2 Diplomacy XP",
							sourceCategory: "skill",
							channel: "multiplicative",
							value: 2,
							actorScope: "all",
						},
					]
				: [];
			const rawXp = combineMultiplicative(
				"Diplomacy XP",
				stats.xp.baseValue,
				xpParts,
				xpExtra,
				"xp",
			);
			xpBreakdown = {
				...rawXp,
				effectiveValue: Math.floor(rawXp.effectiveValue),
			};

			const locTributeRed = diplomacyLevel * 0.005;
			const rawRed = Math.max(0, globalTributeRedBd.effectiveValue) + locTributeRed;
			const effRed = Math.min(0.99, rawRed);
			const redFactors: BonusFactor[] = [
				...globalTributeRedBd.factors,
				{
					id: `2104:dipLoc:${loc.id}`,
					bonusId: 2104,
					label: `Location Lv ${diplomacyLevel} Tribute Reduction`,
					sourceCategory: "actionLevel",
					channel: "additive",
					value: locTributeRed,
					actorScope: "all",
				},
			];
			tributeReduction = {
				label: "Tribute Reduction",
				baseValue: 0,
				effectiveValue: effRed,
				multiplicativeProduct: 1,
				additiveSum: effRed,
				combinedMultiplier: 1,
				factors: redFactors,
				unit: "percent",
				note: rawRed > 0.99 ? "Capped at 99%" : undefined,
			};

			effectiveGoldTribute =
				baseGoldTribute > 0 ? Math.max(1, Math.round(baseGoldTribute * (1 - effRed))) : 0;
			if (addItem) {
				additionalItemTribute = {
					itemId: addItem.itemId,
					baseAmount: addItem.amount,
					effectiveAmount: Math.max(
						1,
						Math.round(addItem.amount * (1 - effRed) * itemCostMult),
					),
				};
			}

			const locDpsRed =
				dipState?.unlocked && diplomacyLevel >= 2
					? Math.min(0.5, Math.floor(diplomacyLevel / 2) * 0.01 * diplomacyStrength)
					: 0;
			enemyDpsReduction = Math.min(0.95, locDpsRed + globalDipDpsRed);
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
			baseGoldTribute,
			effectiveGoldTribute,
			additionalItemTribute,
			enemyDpsReduction,
			globalEnemyHpReduction,
		};
	});

	return {
		isCodexMode: save === null,
		diplomacySkillLevel,
		rangeLevel,
		spilloverTiers,
		globalEnemyHpReduction,
		locations,
	};
}
