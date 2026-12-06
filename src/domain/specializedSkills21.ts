import {
	type BonusEngine,
	MERCANTILE_SPECS,
	buildBonusEngine,
	createBaseBreakdown,
	evaluateActionStats,
} from "./bonusEngine";
import type { Catalog } from "./catalog";
import { getLocationStatus } from "./locations";
import { clamp, combineBreakdown, getLocationSkillLevel } from "./stationBreakdown";
import type {
	AppraisalData,
	BonusFactor,
	DiplomacyData,
	DiplomacyPrimaryTributeView,
	EvaluatedSave,
	LocationDef,
	MercantileData,
	MercantileTreeNodeView,
	ScavengingData,
	ScavengingDropEntryView,
	StatBreakdown,
} from "./types";

export const MERCANTILE_ROW_LEVEL_GATES = [1, 10, 20, 35, 50, 65, 80, 95] as const;

const SKILL_IDS = {
	SCAVENGING: 12,
	APPRAISAL: 13,
	MERCANTILE: 14,
	DIPLOMACY: 16,
} as const;

const ACTION_IDS = {
	IDENTIFY_ARTIFACT: 1101,
	STUDY_ARTIFACTS: 1110,
	DIPLOMACY_NEGOTIATE: 1300,
	SCAVENGING_SEARCH: 1350,
} as const;

const ITEM_IDS = {
	GOLD_SENTINEL: -1,
	SAGES_MONOCLE: 1212,
	LENS_OF_FORTUNE: 1215,
	RELIC_OF_PRESERVATION: 1219,
	MERCHANT_SEAL: 1351,
} as const;

const MERCANTILE_NODE_IDS = {
	COMMODITY_SWAP: 4,
	BETTER_COUNTERPARTIES: 6,
} as const;

const BONUS_IDS = {
	MERCANTILE_UPGRADE_DISCOUNT: 2052,
	SKILL_XP: 2071,
	MERCANTILE_SEAL_OUTPUT: 2103,
	TRIBUTE_REDUCTION: 2104,
	SCAVENGING_MATERIAL_QTY: 2601,
	DIPLOMACY_GLOBAL_DPS_RED: 2623,
	ARTIFACT_DROP_RATE: 2651,
	APPRAISAL_OUTCOME_LEVEL_RED: 2700,
	COMMODITY_SWAP_QTY: 2876,
	CURIO_STUDY_XP: 2915,
	ARTIFACT_STOCKPILES: 2917,
	EFFICIENT_TRIBUTE: 2921,
	NEIGHBORING_RELICS: 2922,
	FRONTIER_DIPLOMACY: 2930,
	EMPOWERED_ARTIFACTS: 2942,
} as const;

const IAP_VIP5_PACK_ID = 104;

function getArtifactStrength(engine: BonusEngine | undefined): number {
	if (!engine) return 1;
	return (
		engine.evaluateGlobal(BONUS_IDS.EMPOWERED_ARTIFACTS, "archmage").effectiveValue *
		engine.getSourceStrength("artifact")
	);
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
	for (let head = 0; head < queue.length; head++) {
		const [curId, depth] = queue[head];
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

function formatMercantileEffect(
	nodeId: number,
	rank: number,
	mercantileStrength: number,
	bonusFormat: string | null,
): string | null {
	if (nodeId === MERCANTILE_NODE_IDS.COMMODITY_SWAP) {
		return rank > 0 ? `+${rank * 10}% Commodity Swap` : "Unlocks Commodity Swaps (+10%/lv)";
	}
	if (nodeId === MERCANTILE_NODE_IDS.BETTER_COUNTERPARTIES) {
		if (rank <= 0) return "Tier 1 (Lv 1–3 unlock T2–T4, Lv 4 +10% Swap)";
		const tier = Math.min(4, 1 + rank);
		return rank >= 4 ? `Swap Tier ${tier} · +10% Swap` : `Swap Tier ${tier}`;
	}
	const spec = MERCANTILE_SPECS[nodeId];
	if (!spec) return null;
	const delta = spec.perLevel * rank * mercantileStrength;
	if (spec.channel === "multiplicative") {
		return `×${Number((1 + delta).toFixed(3))}`;
	}
	if (bonusFormat === "flat" || spec.bonusId === 2740) {
		return `+${Number(delta.toFixed(2))}`;
	}
	return `+${Number((delta * 100).toFixed(1))}%`;
}

export function evaluateAppraisalData(
	catalog: Catalog,
	save: EvaluatedSave | null,
	prebuiltEngine?: BonusEngine,
): AppraisalData {
	const engine = save ? (prebuiltEngine ?? buildBonusEngine(catalog, save)) : undefined;
	const appraisalState = save?.skills.get(SKILL_IDS.APPRAISAL);
	const skillUnlocked = save ? Boolean(appraisalState?.unlocked) : true;
	const appraisalSkillLevel = appraisalState?.unlocked ? appraisalState.level : 1;

	const identifyAction = catalog.actionById.get(ACTION_IDS.IDENTIFY_ARTIFACT);
	if (!identifyAction) {
		throw new Error(`Catalog missing Appraisal Identify action ${ACTION_IDS.IDENTIFY_ARTIFACT}`);
	}
	const identifyStats = evaluateActionStats(
		catalog,
		save,
		ACTION_IDS.IDENTIFY_ARTIFACT,
		{},
		engine,
	);
	const outcomeLevelRed = engine
		? engine.evaluateGlobal(BONUS_IDS.APPRAISAL_OUTCOME_LEVEL_RED, "archmage").effectiveValue
		: 0;
	const secondOutcomeThreshold = Math.max(1, 5 - outcomeLevelRed);

	const curioStudyXpBonus = engine
		? engine.evaluateGlobal(BONUS_IDS.CURIO_STUDY_XP, "archmage")
		: createBaseBreakdown("Curio Study XP", 1, "multiplier");
	const artifactStrength = getArtifactStrength(engine);
	const equippedSkillingArtifactId = save?.raw.battle?.loadout?.skillingArtifactId ?? null;
	const sagesMonocleActive = Boolean(
		save && equippedSkillingArtifactId === ITEM_IDS.SAGES_MONOCLE,
	);
	const sagesMonocleXpBonus = sagesMonocleActive ? 0.25 * artifactStrength : 0;
	const relicOfPreservationActive = Boolean(
		save && equippedSkillingArtifactId === ITEM_IDS.RELIC_OF_PRESERVATION,
	);
	const relicOfPreservationXpBonus = relicOfPreservationActive ? 0.25 * artifactStrength : 0;

	const studyActions = (catalog.actionsBySkillId.get(SKILL_IDS.APPRAISAL) ?? [])
		.filter((a) => a.category === "study")
		.map((action) => {
			const baseStats = evaluateActionStats(catalog, save, action.id, {}, engine);
			const isCurioStudy = action.id === ACTION_IDS.STUDY_ARTIFACTS;
			let stats = baseStats;

			if (save && isCurioStudy) {
				const extraParts: StatBreakdown[] = [baseStats.xp];
				if (curioStudyXpBonus.factors.length > 0) {
					extraParts.push(curioStudyXpBonus);
				}
				const extraFactors: BonusFactor[] = [];
				if (sagesMonocleActive) {
					extraFactors.push({
						id: `appraisal:sagesMonocle:${action.id}`,
						bonusId: BONUS_IDS.CURIO_STUDY_XP,
						label: "Artifact: Sage's Monocle (Curio Study)",
						sourceCategory: "artifact",
						channel: "multiplicative",
						value: 1 + sagesMonocleXpBonus,
						actorScope: "all",
					});
				}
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
			const unlocked = save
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
				ownedArtifactQty: save ? (save.inventory.get(loc.mysteriousArtifactId) ?? 0) : null,
			};
		});

	return {
		isCodexMode: save === null,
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
	};
}

export function evaluateMercantileData(
	catalog: Catalog,
	save: EvaluatedSave | null,
	prebuiltEngine?: BonusEngine,
): MercantileData {
	const engine = save ? (prebuiltEngine ?? buildBonusEngine(catalog, save)) : undefined;
	const mercState = save?.skills.get(SKILL_IDS.MERCANTILE);
	const skillUnlocked = save ? Boolean(mercState?.unlocked) : true;
	const mercantileSkillLevel = mercState?.unlocked ? mercState.level : 1;
	const ownedMerchantSeals = save ? (save.inventory.get(ITEM_IDS.MERCHANT_SEAL) ?? 0) : null;

	const node4Rank = save ? (save.mercantileLevels.get(MERCANTILE_NODE_IDS.COMMODITY_SWAP) ?? 0) : 0;
	const node6Rank = save
		? (save.mercantileLevels.get(MERCANTILE_NODE_IDS.BETTER_COUNTERPARTIES) ?? 0)
		: 0;
	const commoditySwapMaxTier = save ? (node4Rank > 0 ? Math.min(4, 1 + node6Rank) : 0) : 4;
	const commoditySwapChance =
		save && node4Rank > 0 ? Math.min(0.5, node4Rank * 0.1 + (node6Rank >= 4 ? 0.1 : 0)) : 0;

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
			const stats = evaluateActionStats(catalog, save, action.id, {}, engine);
			const bands = action.requirementBands ?? [];
			let activeBandIndex = 0;
			for (let i = 0; i < bands.length; i++) {
				if (stats.actionLevel >= bands[i].minActionLevel) activeBandIndex = i;
			}

			const baseSealAmt =
				action.itemOutputs.find((o) => o.itemId === ITEM_IDS.MERCHANT_SEAL)?.amount ?? 1;
			let sealOutput: StatBreakdown;
			if (!save) {
				sealOutput = createBaseBreakdown("Merchant Seals / Completion", baseSealAmt, "flat");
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
				const profitPart: StatBreakdown = {
					...tradeProfitBd,
					combinedMultiplier: 1 + tradeProfitBd.effectiveValue,
				};
				const rawSeals = combineBreakdown(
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
			const eligibleSwaps =
				save && commoditySwapMaxTier > 0
					? rawSwaps.filter((w) => w.minTier <= commoditySwapMaxTier)
					: rawSwaps;
			const denomWeight = eligibleSwaps.reduce((s, w) => s + w.weight, 0) || 1;
			const fullWeight = rawSwaps.reduce((s, w) => s + w.weight, 0) || 1;
			const commoditySwaps = rawSwaps.map((sw) => {
				const unlocked = save ? commoditySwapMaxTier >= sw.minTier : true;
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
		const rank = save ? (save.mercantileLevels.get(node.id) ?? 0) : 0;
		const requiredSkillLevel = MERCANTILE_ROW_LEVEL_GATES[node.row - 1] ?? 1;
		let unlocked: boolean;
		if (!save) {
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
			unlocked = neighbors.some((nid) => nid != null && (save.mercantileLevels.get(nid) ?? 0) >= 2);
		}
		const discountedCosts = node.sealCostByLevel.map((c) => Math.max(1, Math.floor(c / discountDiv)));
		const nextSealCost = rank < node.maxLevel ? (discountedCosts[rank] ?? null) : null;
		const spec = MERCANTILE_SPECS[node.id];
		const bonusFormat = spec ? (catalog.bonusDefs[String(spec.bonusId)]?.format ?? null) : null;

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
				rank > 0 ? formatMercantileEffect(node.id, rank, mercantileStrength, bonusFormat) : null,
			maxEffectLabel: formatMercantileEffect(
				node.id,
				node.maxLevel,
				mercantileStrength,
				bonusFormat,
			),
		};
	});

	return {
		isCodexMode: save === null,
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
	};
}

export function evaluateScavengingData(
	catalog: Catalog,
	save: EvaluatedSave | null,
	prebuiltEngine?: BonusEngine,
): ScavengingData {
	const engine = save ? (prebuiltEngine ?? buildBonusEngine(catalog, save)) : undefined;
	const scavState = save?.skills.get(SKILL_IDS.SCAVENGING);
	const skillUnlocked = save ? Boolean(scavState?.unlocked) : true;
	const scavengingSkillLevel = scavState?.unlocked ? scavState.level : 1;
	const stockpileAllowance =
		1 + (engine ? Math.round(engine.evaluateGlobal(BONUS_IDS.ARTIFACT_STOCKPILES, "archmage").effectiveValue) : 0);
	const lensOfFortuneEquipped =
		save?.raw.battle?.loadout?.skillingArtifactId === ITEM_IDS.LENS_OF_FORTUNE;
	const artifactStrength = getArtifactStrength(engine);
	const lensOfFortuneExtraChance = lensOfFortuneEquipped ? 0.15 * artifactStrength : 0;

	const artRateBd = engine ? engine.evaluateGlobal(BONUS_IDS.ARTIFACT_DROP_RATE, "archmage") : null;
	const matQtyBd = engine
		? engine.evaluateGlobal(BONUS_IDS.SCAVENGING_MATERIAL_QTY, "archmage")
		: null;
	const adjArtMult = engine
		? engine.evaluateGlobal(BONUS_IDS.NEIGHBORING_RELICS, "archmage").effectiveValue
		: 1;

	const locations = catalog.locations.map((loc) => {
		const conquered = save ? save.conqueredLocations.has(loc.id) : loc.id === 1;
		const unlocked = save ? Boolean(skillUnlocked && conquered) : loc.id === 1;
		const scavLevel = save ? (getLocationSkillLevel(save, SKILL_IDS.SCAVENGING, loc.id) ?? 1) : 1;
		const stats = evaluateActionStats(
			catalog,
			save,
			ACTION_IDS.SCAVENGING_SEARCH,
			{ actionLevel: scavLevel },
			engine,
		);

		let adjacentLevelSum = 0;
		const adjacentConqueredSearches: ScavengingData["locations"][number]["adjacentConqueredSearches"] =
			[];
		for (const adjId of loc.adjacentIds) {
			const adjLoc = catalog.locationById.get(adjId);
			if (!adjLoc) continue;
			if (save) {
				adjacentLevelSum += getLocationSkillLevel(save, SKILL_IDS.SCAVENGING, adjId) ?? 0;
				if (save.conqueredLocations.has(adjId)) {
					const effAdjChance = clamp(
						adjLoc.artifactDropChance * (artRateBd?.effectiveValue ?? 1) * adjArtMult,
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

		const adjacentXpSynergyPct = adjacentLevelSum * 0.01;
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
								bonusId: BONUS_IDS.SKILL_XP,
								label: `Adjacent Location Synergy (ΣLv ${adjacentLevelSum})`,
								sourceCategory: "skill",
								channel: "multiplicative",
								value: 1 + adjacentXpSynergyPct,
								actorScope: "all",
							},
						]
					: [];
			const rawXp = combineBreakdown(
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

			outputBreakdown = combineBreakdown(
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
					bonusId: BONUS_IDS.ARTIFACT_DROP_RATE,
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
					bonusId: BONUS_IDS.ARTIFACT_DROP_RATE,
					label: "Scavenging Lv 100 Bonus",
					sourceCategory: "actionLevel",
					channel: "multiplicative",
					value: 1.5,
					actorScope: "all",
				});
			}
			const rawArt = combineBreakdown(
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

		// Dungeons do not drop combat boss materials during Scavenging
		const materialDrops: ScavengingDropEntryView[] = loc.isDungeon
			? []
			: loc.dropTable.map((d) => ({
					itemId: d.itemId,
					chance: d.chance,
					baseAmount: d.amount,
					effectiveAmount: Number((d.amount * outputBreakdown.effectiveValue).toFixed(2)),
				}));

		const ownedArtifactQty =
			save && loc.mysteriousArtifactId != null
				? (save.inventory.get(loc.mysteriousArtifactId) ?? 0)
				: null;
		const overStockpileCap = ownedArtifactQty !== null && ownedArtifactQty >= stockpileAllowance;

		return {
			location: loc,
			conquered,
			unlocked,
			scavLevel,
			stats,
			xpBreakdown,
			outputBreakdown,
			adjacentLevelSum,
			adjacentXpSynergyPct,
			materialDrops,
			artifactChance,
			ownedArtifactQty,
			overStockpileCap,
			adjacentConqueredSearches,
			lensOfFortuneActive: Boolean(
				save && lensOfFortuneEquipped && adjacentConqueredSearches.length > 0,
			),
			lensOfFortuneExtraChance,
		};
	});

	return {
		isCodexMode: save === null,
		skillUnlocked,
		scavengingSkillLevel,
		stockpileAllowance,
		lensOfFortuneEquipped,
		lensOfFortuneExtraChance,
		locations,
	};
}

export function evaluateDiplomacyData(
	catalog: Catalog,
	save: EvaluatedSave | null,
	prebuiltEngine?: BonusEngine,
): DiplomacyData {
	const engine = save ? (prebuiltEngine ?? buildBonusEngine(catalog, save)) : undefined;
	const dipState = save?.skills.get(SKILL_IDS.DIPLOMACY);
	const skillUnlocked = save ? Boolean(dipState?.unlocked) : true;
	const diplomacySkillLevel = dipState?.unlocked ? dipState.level : 1;
	const diplomacyStrength = engine?.getSourceStrength("diplomacy") ?? 1;

	const rangeLevel = Number(save?.raw.shop?.diplomacyRangeLevel ?? 0);
	const spilloverLevel = Number(save?.raw.shop?.diplomacySpilloverLevel ?? 0);
	const hasVip5 = (save?.raw.iap?.purchasedPacks ?? []).includes(IAP_VIP5_PACK_ID);

	const spilloverTiers = [
		{ distance: 1, percent: 50, active: spilloverLevel >= 1, source: "Shop Spillover Lv 1" },
		{ distance: 2, percent: 10, active: spilloverLevel >= 2, source: "Shop Spillover Lv 2" },
		{ distance: 3, percent: 5, active: hasVip5, source: "VIP 5" },
	];

	const globalEnemyHpReduction =
		save && skillUnlocked && diplomacySkillLevel > 1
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

	const globalTributeRedBd = engine
		? engine.evaluateGlobal(BONUS_IDS.TRIBUTE_REDUCTION, "archmage")
		: null;
	const itemCostMult = engine
		? engine.evaluateGlobal(BONUS_IDS.EFFICIENT_TRIBUTE, "archmage").effectiveValue
		: 1;
	const frontierXpBd = engine
		? engine.evaluateGlobal(BONUS_IDS.FRONTIER_DIPLOMACY, "archmage")
		: null;
	const globalDipDpsRed = engine
		? Math.max(0, engine.evaluateGlobal(BONUS_IDS.DIPLOMACY_GLOBAL_DPS_RED, "archmage").effectiveValue)
		: 0;

	const locations = catalog.locations.map((loc) => {
		const status = getLocationStatus(loc.id, save);
		const inRange = inRangeSet.has(loc.id);
		const unlocked = save ? Boolean(skillUnlocked && inRange) : loc.id === 1;
		const diplomacyLevel = save ? (getLocationSkillLevel(save, SKILL_IDS.DIPLOMACY, loc.id) ?? 1) : 1;
		const stats = evaluateActionStats(
			catalog,
			save,
			ACTION_IDS.DIPLOMACY_NEGOTIATE,
			{ actionLevel: diplomacyLevel },
			engine,
		);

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

		if (!save || !globalTributeRedBd || !frontierXpBd) {
			if (dungeonXpFactor.length > 0) {
				const rawXp = combineBreakdown(
					"Diplomacy XP",
					stats.xp.baseValue,
					[stats.xp],
					dungeonXpFactor,
					"xp",
					"Dungeon grants ×2 base Diplomacy XP",
				);
				xpBreakdown = {
					...rawXp,
					effectiveValue: Math.floor(rawXp.effectiveValue),
				};
			} else {
				xpBreakdown = stats.xp;
			}
			tributeReduction = createBaseBreakdown("Tribute Reduction", 0, "percent");
		} else {
			const xpParts: StatBreakdown[] = [stats.xp];
			if (status !== "conquered" && frontierXpBd.factors.length > 0) {
				xpParts.push(frontierXpBd);
			}
			const rawXp = combineBreakdown(
				"Diplomacy XP",
				stats.xp.baseValue,
				xpParts,
				dungeonXpFactor,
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
					bonusId: BONUS_IDS.TRIBUTE_REDUCTION,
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

			const primaryMult = primaryIsGold ? 1 - effRed : (1 - effRed) * itemCostMult;
			primaryTribute = {
				itemId: primaryItemId,
				isGold: primaryIsGold,
				baseAmount: basePrimaryAmount,
				effectiveAmount:
					basePrimaryAmount > 0 ? Math.max(1, Math.round(basePrimaryAmount * primaryMult)) : 0,
			};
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
				skillUnlocked && diplomacyLevel >= 2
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
			primaryTribute,
			additionalItemTribute,
			enemyDpsReduction,
		};
	});

	return {
		isCodexMode: save === null,
		skillUnlocked,
		diplomacySkillLevel,
		rangeLevel,
		spilloverTiers,
		globalEnemyHpReduction,
		locations,
	};
}
