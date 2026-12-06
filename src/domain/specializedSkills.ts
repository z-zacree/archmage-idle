import {
	type BonusEngine,
	buildBonusEngine,
	createBaseBreakdown,
	evaluateActionStats,
} from "./bonusEngine";
import type { Catalog } from "./catalog";
import type {
	BonusFactor,
	ChronomancyData,
	ChronomancyEraView,
	ChronomancyStabilizeView,
	ChronomancyWarpView,
	EvaluatedSave,
	MeditationConceptGroup,
	MeditationData,
	SigilryActionView,
	SigilryData,
	SigilryOutcomeTier,
	SigilryOutcomeView,
	SigilryShape,
	SigilryShapeGroup,
	SigilrySubstrate,
	SpiritSlotView,
	SpiritView,
	StatBreakdown,
	SummoningData,
} from "./types";

const SIGILRY_SHAPES: readonly { shape: SigilryShape; label: string }[] = [
	{ shape: "circle", label: "Circle" },
	{ shape: "triangle", label: "Triangle" },
	{ shape: "square", label: "Square" },
	{ shape: "pentagon", label: "Pentagon" },
	{ shape: "hexagon", label: "Hexagon" },
];

export const SIGILRY_SUBSTRATES: readonly { id: SigilrySubstrate; label: string }[] = [
	{ id: "paper", label: "Paper" },
	{ id: "stone", label: "Stone" },
	{ id: "bone", label: "Bone" },
	{ id: "essence", label: "Essence" },
];

const CHRONO_ERAS: readonly { id: number; name: string }[] = [
	{ id: 1, name: "Present" },
	{ id: 2, name: "Past" },
	{ id: 3, name: "Future" },
	{ id: 4, name: "Void" },
];

const WARP_TARGET_LABELS: Record<number, string> = {
	800: "Combat Speed",
	801: "Bazaar Speed",
	802: "Academy Speed",
	803: "Warp Token Craft",
	804: "Combat + Bazaar + Academy",
};

const STABILIZE_TARGET_ERAS: Record<number, number[]> = {
	805: [1],
	806: [2],
	807: [3],
	808: [4],
	809: [1, 2],
	810: [3, 4],
	811: [1, 4],
	812: [2, 3],
	813: [1, 2, 3, 4],
};

function clamp(v: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, v));
}

function formatSpiritBonus(value: number, mode: string, format: string | null): string {
	if (mode === "multiplicative" || format === "multiplier") {
		return `×${Number(value.toFixed(3))}`;
	}
	if (format === "percent") {
		return `+${Number((value * 100).toFixed(2))}%`;
	}
	return `+${Number(value.toFixed(2))}`;
}

function classifySigilOutcomeTier(itemId: number, actionUniqueId: number): SigilryOutcomeTier {
	if (itemId >= 1030 && itemId <= 1034) return "cracked";
	if (itemId >= 1040 && itemId <= 1043) return "inert";
	if (itemId >= 1000 && itemId <= 1004) return "perfect";
	if (itemId === actionUniqueId) return "unique";
	return "utility";
}

function combineBreakdown(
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

export function evaluateMeditationData(
	catalog: Catalog,
	save: EvaluatedSave | null,
	prebuiltEngine?: BonusEngine,
): MeditationData {
	const engine = save ? (prebuiltEngine ?? buildBonusEngine(catalog, save)) : undefined;

	let totalUpgradeRanks = 0;
	let maxUpgradeRanks = 0;

	const concepts: MeditationConceptGroup[] = catalog.concepts.map((concept) => {
		const actionId = concept.actionId ?? concept.id;
		const action = catalog.actionById.get(actionId)!;
		const stats = evaluateActionStats(catalog, save, actionId, {}, engine);
		const conceptActionLevel = stats.actionLevel;

		const silverBase = action.itemOutputs.find((o) => o.itemId === 830)?.chance ?? 0.05;
		const goldBase = action.itemOutputs.find((o) => o.itemId === 831)?.chance ?? 0.01;

		let silverStoneChance: StatBreakdown;
		let goldStoneChance: StatBreakdown;

		if (!save || !engine) {
			silverStoneChance = createBaseBreakdown("Silver Stone Chance", silverBase, "percent");
			goldStoneChance = createBaseBreakdown("Gold Stone Chance", goldBase, "percent");
		} else {
			const alSteps = Math.floor(conceptActionLevel / 5);
			const alFactors: BonusFactor[] =
				alSteps > 0
					? [
							{
								id: `2650:al:${actionId}`,
								bonusId: 2650,
								label: `Action Lv ${conceptActionLevel} Bonus`,
								sourceCategory: "actionLevel",
								channel: "additive",
								value: alSteps * 0.02,
								actorScope: "all",
							},
						]
					: [];

			// Evaluate 2650 with AL steps inside the additive channel (no over-compounding, no Research-only Stone Seeker 2853)
			const stoneBd = engine.evaluateGlobal(2650, "archmage", alFactors);

			const rawSilver = combineBreakdown(
				"Silver Stone Chance",
				silverBase,
				[stoneBd],
				[],
				"percent",
			);
			silverStoneChance = {
				...rawSilver,
				effectiveValue: clamp(rawSilver.effectiveValue, 0, 1),
			};

			const rawGold = combineBreakdown(
				"Gold Stone Chance",
				goldBase,
				[stoneBd],
				[],
				"percent",
			);
			goldStoneChance = {
				...rawGold,
				effectiveValue: clamp(rawGold.effectiveValue, 0, 1),
			};
		}

		const upgrades = concept.upgrades.map((u) => {
			const rank = save ? (save.conceptLevels.get(u.id) ?? 0) : 0;
			totalUpgradeRanks += rank;
			maxUpgradeRanks += u.maxLevel;
			const unlocked = save
				? stats.unlocked && conceptActionLevel >= u.requiredActionLevel
				: u.requiredActionLevel <= 1 && stats.unlocked;
			return {
				id: u.id,
				conceptId: concept.id,
				conceptName: concept.name,
				name: u.name,
				description: u.description,
				rank,
				maxLevel: u.maxLevel,
				requiredActionLevel: u.requiredActionLevel,
				conceptActionLevel,
				unlocked,
				stoneItemId: u.stoneItemId ?? 830,
				baseStoneCost: u.baseStoneCost ?? 1,
				epiphanyItemId: u.epiphanyItemId ?? null,
				baseEpiphanyCost: u.baseEpiphanyCost ?? 0,
			};
		});

		return {
			conceptId: concept.id,
			name: concept.name,
			description: concept.description,
			action,
			stats,
			silverStoneChance,
			goldStoneChance,
			upgrades,
		};
	});

	return {
		isCodexMode: save === null,
		concepts,
		totalUpgradeRanks,
		maxUpgradeRanks,
	};
}

export function evaluateSummoningData(
	catalog: Catalog,
	save: EvaluatedSave | null,
	prebuiltEngine?: BonusEngine,
): SummoningData {
	const engine = save ? (prebuiltEngine ?? buildBonusEngine(catalog, save)) : undefined;
	const anchoringStats = evaluateActionStats(catalog, save, 700, {}, engine);
	const spiritStrength = engine?.getSourceStrength("spirit") ?? 1;

	const passiveAnchorXpMultiplier = engine
		? engine.evaluateGlobal(2914, "archmage")
		: createBaseBreakdown("Passive Anchoring XP", 1, "multiplier");
	const goldDiscount = engine
		? engine.evaluateGlobal(2872, "archmage")
		: createBaseBreakdown("Spirit Slotting Gold Discount", 1, "multiplier");
	const itemDiscount = engine
		? engine.evaluateGlobal(2873, "archmage")
		: createBaseBreakdown("Spirit Slotting Item Discount", 1, "multiplier");

	const selectedMap = save?.raw.spirits?.selectedSpirits ?? {};
	const unlockedSlotIds = new Set<number>(save?.raw.spirits?.unlockedSlotIds ?? [1]);
	unlockedSlotIds.add(1);

	const spiritById = new Map(catalog.spirits.map((s) => [s.id, s]));
	let slottedCount = 0;
	let activeSoulCostPerCycle = 0;
	let unlockedSpiritsCount = 0;

	const slots: SpiritSlotView[] = catalog.spiritSlots.map((slot, idx) => {
		const prevSlotId = idx > 0 ? catalog.spiritSlots[idx - 1].id : null;
		const prevHasSlotted = prevSlotId != null && selectedMap[String(prevSlotId)] != null;
		const slotUnlocked = save
			? unlockedSlotIds.has(slot.id) || prevHasSlotted
			: slot.id === 1;
		const selectedSpiritId = save ? (selectedMap[String(slot.id)] ?? null) : null;
		if (selectedSpiritId != null) slottedCount += 1;

		const spirits: SpiritView[] = slot.spiritIds
			.map((id) => spiritById.get(id))
			.filter((sp): sp is NonNullable<typeof sp> => sp != null)
			.map((sp) => {
				const unlocked = save ? save.unlockedSpirits.has(sp.id) : sp.progressionLevel <= 1;
				if (save && unlocked) unlockedSpiritsCount += 1;
				const slotted = selectedSpiritId === sp.id;
				const level = save ? (save.actionLevels.get(sp.backendActionId) ?? 1) : 1;
				const progress = clamp((level - 1) / 99, 0, 1);

				if (save && slotted && level < 100) {
					activeSoulCostPerCycle += Math.max(1, Math.round(sp.progressionLevel * 4));
				}

				const isMult = sp.bonusMode === "multiplicative";
				const maxBonusValue = isMult
					? 1 + (sp.maxBonus - 1) * spiritStrength
					: sp.maxBonus * spiritStrength;
				const currentBonusValue = isMult
					? 1 + (sp.maxBonus - 1) * progress * spiritStrength
					: sp.maxBonus * progress * spiritStrength;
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
					permanentlyActive: Boolean(save && unlocked),
					slotted,
					level,
					progress,
					currentBonusValue,
					maxBonusValue,
					currentBonusLabel: formatSpiritBonus(currentBonusValue, sp.bonusMode, defFormat),
					maxBonusLabel: formatSpiritBonus(maxBonusValue, sp.bonusMode, defFormat),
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

	return {
		isCodexMode: save === null,
		anchoringStats,
		passiveCycleSeconds: 300,
		passiveAnchorXpMultiplier,
		slottedCount,
		activeSoulCostPerCycle,
		goldDiscount,
		itemDiscount,
		unlockedSpiritsCount,
		totalSpiritsCount: catalog.spirits.length,
		slots,
	};
}

export function evaluateSigilryData(
	catalog: Catalog,
	save: EvaluatedSave | null,
	prebuiltEngine?: BonusEngine,
): SigilryData {
	const engine = save ? (prebuiltEngine ?? buildBonusEngine(catalog, save)) : undefined;
	const sigilrySkillLevel = save ? (save.skills.get(10)?.level ?? 1) : 1;
	const globalHarmonization = engine
		? engine.evaluateGlobal(2510, "archmage")
		: createBaseBreakdown("Global Harmonization", 0, "flat");
	const sigilrySuccessBonus = engine ? engine.evaluateGlobal(2920, "archmage") : null;
	const unownedWeightMult = engine ? engine.evaluateGlobal(2941, "archmage").effectiveValue : 1;

	const sigilryActions = (catalog.actionsBySkillId.get(10) ?? []).filter(
		(a) => a.sigilryConfig != null,
	);
	const byKey = new Map<string, (typeof sigilryActions)[number]>();
	for (const act of sigilryActions) {
		const cfg = act.sigilryConfig!;
		byKey.set(`${cfg.shape}:${cfg.substrate}`, act);
	}

	const shapes: SigilryShapeGroup[] = SIGILRY_SHAPES.map(({ shape, label }) => {
		const actionsBySubstrate = {} as Record<SigilrySubstrate, SigilryActionView>;

		for (const { id: substrate } of SIGILRY_SUBSTRATES) {
			const action = byKey.get(`${shape}:${substrate}`)!;
			const cfg = action.sigilryConfig!;
			const stats = evaluateActionStats(catalog, save, action.id, {}, engine);
			const difficulty = action.sigilryDifficulty ?? 100;

			let harmonization: StatBreakdown;
			let successRate: StatBreakdown;

			if (!save) {
				const baseHarm = 2; // Sigilry Lv 1 + Action Lv 1
				harmonization = createBaseBreakdown("Harmonization", baseHarm, "flat");
				const baseSuccess = clamp(baseHarm / Math.max(1, difficulty), 0, 1);
				successRate = createBaseBreakdown("Scribing Success Rate", baseSuccess, "percent");
			} else {
				const harmFactors: BonusFactor[] = [
					{
						id: "2510:sigilry:skillLevel",
						bonusId: 2510,
						label: `Sigilry Skill Lv ${sigilrySkillLevel}`,
						sourceCategory: "skill",
						channel: "additive",
						value: sigilrySkillLevel,
						actorScope: "all",
					},
					{
						id: `2510:sigilry:actionLevel:${action.id}`,
						bonusId: 2510,
						label: `Action Lv ${stats.actionLevel}`,
						sourceCategory: "actionLevel",
						channel: "additive",
						value: stats.actionLevel,
						actorScope: "all",
					},
					...globalHarmonization.factors,
				];
				const totalHarm =
					sigilrySkillLevel + stats.actionLevel + globalHarmonization.effectiveValue;
				harmonization = {
					label: "Harmonization",
					baseValue: 0,
					effectiveValue: totalHarm,
					multiplicativeProduct: globalHarmonization.multiplicativeProduct,
					additiveSum: totalHarm,
					combinedMultiplier: 1,
					factors: harmFactors,
					unit: "flat",
				};

				const baseSuccess = clamp(totalHarm / Math.max(1, difficulty), 0, 1);
				const bonusSuccess = sigilrySuccessBonus?.effectiveValue ?? 0;
				const effSuccess = clamp(baseSuccess + bonusSuccess, 0, 1);
				successRate = {
					label: "Scribing Success Rate",
					baseValue: baseSuccess,
					effectiveValue: effSuccess,
					multiplicativeProduct: 1,
					additiveSum: bonusSuccess,
					combinedMultiplier: 1,
					factors: sigilrySuccessBonus?.factors ?? [],
					unit: "percent",
					note: `Harmonization ${Math.round(totalHarm)} / Difficulty ${difficulty}`,
				};
			}

			const rawOutcomes = action.sigilryOutcomes ?? [];
			const weighted = rawOutcomes.map((o) => {
				const tier = classifySigilOutcomeTier(o.itemId, cfg.actionUniqueId);
				const ownedQty = save ? (save.inventory.get(o.itemId) ?? 0) : null;
				const discovered = save ? save.discoveredItems.has(o.itemId) : false;
				const eligibleForUnownedBoost =
					save != null &&
					unownedWeightMult > 1 &&
					tier !== "cracked" &&
					tier !== "inert" &&
					(ownedQty ?? 0) === 0;
				const weight = o.chance * (eligibleForUnownedBoost ? unownedWeightMult : 1);
				return {
					itemId: o.itemId,
					tier,
					baseChance: o.chance,
					amount: o.amount,
					ownedQty,
					discovered,
					weightBoosted: eligibleForUnownedBoost,
					weight,
				};
			});
			const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0) || 1;
			const outcomes: SigilryOutcomeView[] = weighted.map((w) => ({
				itemId: w.itemId,
				tier: w.tier,
				baseChance: w.baseChance,
				effectiveChance: w.weight / totalWeight,
				amount: w.amount,
				ownedQty: w.ownedQty,
				discovered: w.discovered,
				weightBoosted: w.weightBoosted,
			}));

			actionsBySubstrate[substrate] = {
				action,
				shape,
				substrate,
				stats,
				difficulty,
				harmonization,
				successRate,
				backfireStunMs: action.backfireStunMs ?? 2000,
				goldCost: action.goldCost ?? 0,
				outcomes,
			};
		}

		return { shape, label, actionsBySubstrate };
	});

	return {
		isCodexMode: save === null,
		sigilrySkillLevel,
		globalHarmonization,
		shapes,
	};
}

export function evaluateChronomancyData(
	catalog: Catalog,
	save: EvaluatedSave | null,
	prebuiltEngine?: BonusEngine,
): ChronomancyData {
	const engine = save ? (prebuiltEngine ?? buildBonusEngine(catalog, save)) : undefined;
	const chronoActions = catalog.actionsBySkillId.get(9) ?? [];

	const rawLevels = CHRONO_ERAS.map((e) => (save ? (save.eraLevels[e.id] ?? 0) : 0));
	const minEraLevel = Math.min(...rawLevels);
	const eras: ChronomancyEraView[] = CHRONO_ERAS.map((e, idx) => ({
		id: e.id,
		name: e.name,
		level: rawLevels[idx],
		maxLevel: 100,
		isLeastStable: rawLevels[idx] === minEraLevel,
	}));
	const totalStability = rawLevels.reduce((s, lv) => s + lv, 0);

	let expRatio = 0;
	if (save) {
		const sumAl = chronoActions.reduce((s, a) => s + (save.actionLevels.get(a.id) ?? 1), 0);
		expRatio = clamp(sumAl / (Math.max(1, chronoActions.length) * 100), 0, 1);
	}

	const eraEchoMultBd = engine ? engine.evaluateGlobal(2934, "archmage") : null;
	const oddLevels = Math.ceil(totalStability / 2);
	const evenLevels = Math.floor(totalStability / 2);
	const baseEcho = Math.min(oddLevels * 0.0015, 0.3);
	const baseCastSpeed = Math.min(evenLevels * 0.0015, 0.3);

	const eraEchoBonus: StatBreakdown =
		!save || !eraEchoMultBd
			? createBaseBreakdown("Era Stability Echo", 0, "percent")
			: {
					label: "Era Stability Echo",
					baseValue: baseEcho,
					effectiveValue: baseEcho * eraEchoMultBd.effectiveValue,
					multiplicativeProduct: eraEchoMultBd.multiplicativeProduct,
					additiveSum: eraEchoMultBd.additiveSum,
					combinedMultiplier: eraEchoMultBd.combinedMultiplier,
					factors: eraEchoMultBd.factors,
					unit: "percent",
					note: `${oddLevels} odd Stability levels × 0.15% (cap 30% base)`,
				};

	const eraCastSpeedBonus: StatBreakdown = !save
		? createBaseBreakdown("Era Wizard Cast Speed", 0, "percent")
		: {
				...createBaseBreakdown("Era Wizard Cast Speed", baseCastSpeed, "percent"),
				note: `${evenLevels} even Stability levels × 0.15% (cap 30%)`,
			};

	const globalPotency = engine
		? engine.evaluateGlobal(2102, "archmage")
		: createBaseBreakdown("Chronomancy Potency", 0, "percent");
	const stabilityProdBd = engine
		? engine.evaluateGlobal(2255, "archmage")
		: createBaseBreakdown("Stability Production", 1, "multiplier");
	const catchUpBd = engine
		? engine.evaluateGlobal(2256, "archmage")
		: createBaseBreakdown("Timeline Catch-Up", 1, "multiplier");

	const warpActions: ChronomancyWarpView[] = chronoActions
		.filter((a) => a.category === "warp")
		.map((action) => {
			const stats = evaluateActionStats(catalog, save, action.id, {}, engine);
			const targetLabel = WARP_TARGET_LABELS[action.id] ?? "Warp";
			if (!action.warpSpec) {
				return { action, stats, targetLabel, warpMultiplier: null };
			}
			const { baseMult, maxMult } = action.warpSpec;
			if (!save) {
				return {
					action,
					stats,
					targetLabel,
					warpMultiplier: createBaseBreakdown(targetLabel, baseMult, "multiplier"),
				};
			}
			const scaledBase = baseMult + (maxMult - baseMult) * expRatio;
			const alPotency = stats.actionLevel * 0.005;
			const totalPotency = globalPotency.effectiveValue + alPotency;
			const potencyFactors: BonusFactor[] = [
				...globalPotency.factors,
				{
					id: `2102:al:${action.id}`,
					bonusId: 2102,
					label: `Action Lv ${stats.actionLevel} Potency`,
					sourceCategory: "actionLevel",
					channel: "additive",
					value: alPotency,
					actorScope: "all",
				},
			];
			const warpMultiplier: StatBreakdown = {
				label: targetLabel,
				baseValue: scaledBase,
				effectiveValue: scaledBase * (1 + totalPotency),
				multiplicativeProduct: 1,
				additiveSum: totalPotency,
				combinedMultiplier: 1 + totalPotency,
				factors: potencyFactors,
				unit: "multiplier",
				note: `Range ×${baseMult}–×${maxMult} at ${(expRatio * 100).toFixed(1)}% Chrono AL`,
			};
			return { action, stats, targetLabel, warpMultiplier };
		});

	const stabilizeActions: ChronomancyStabilizeView[] = chronoActions
		.filter((a) => a.category === "stabilize")
		.map((action) => {
			const stats = evaluateActionStats(catalog, save, action.id, {}, engine);
			const targetEraIds = STABILIZE_TARGET_ERAS[action.id] ?? [1];
			const targetEraLabels = targetEraIds.map(
				(id) => CHRONO_ERAS.find((e) => e.id === id)?.name ?? `Era ${id}`,
			);
			const timeCrystalCost = action.itemInputs.find((i) => i.itemId === 881)?.amount ?? 0;

			if (!save) {
				return {
					action,
					stats,
					targetEraIds,
					targetEraLabels,
					timeCrystalCost,
					stabilityPerCompletion: createBaseBreakdown("Stability / Completion", 100, "flat"),
				};
			}

			const baseStab = 100 + 100 * expRatio;
			const alPotency = stats.actionLevel * 0.005;
			const potencyWithAl = engine
				? engine.evaluateGlobal(2102, "archmage", [
						{
							id: `2102:al:${action.id}`,
							bonusId: 2102,
							label: `Action Lv ${stats.actionLevel} Potency`,
							sourceCategory: "actionLevel",
							channel: "additive",
							value: alPotency,
							actorScope: "all",
						},
					])
				: createBaseBreakdown("Chronomancy Potency", alPotency, "percent");
			const potencyPart: StatBreakdown = {
				...potencyWithAl,
				combinedMultiplier: 1 + potencyWithAl.effectiveValue,
			};

			const targetsLeastStable = targetEraIds.some(
				(eraId) => eras.find((e) => e.id === eraId)?.isLeastStable,
			);
			const stabParts = [stats.output, stabilityProdBd, potencyPart];
			if (targetsLeastStable && catchUpBd.factors.length > 0) {
				stabParts.push(catchUpBd);
			}
			const combined = combineBreakdown(
				"Stability / Completion",
				baseStab,
				stabParts,
				[],
				"flat",
				targetEraIds.length > 1
					? `Split evenly across ${targetEraIds.length} eras`
					: undefined,
			);
			return {
				action,
				stats,
				targetEraIds,
				targetEraLabels,
				timeCrystalCost,
				stabilityPerCompletion: {
					...combined,
					effectiveValue: Number(combined.effectiveValue.toFixed(1)),
				},
			};
		});

	return {
		isCodexMode: save === null,
		eras,
		totalStability,
		maxStability: 400,
		expRatio,
		eraEchoBonus,
		eraCastSpeedBonus,
		potency: globalPotency,
		warpActions,
		stabilizeActions,
	};
}
