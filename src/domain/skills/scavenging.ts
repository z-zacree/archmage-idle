import {
	createBaseBreakdown,
	evaluateActionStats,
	getArtifactStrength,
	getBonusEngine,
} from "../bonusEngine";
import type { Catalog } from "../catalog";
import { ACTION_IDS, BONUS_IDS, ITEM_IDS, SKILL_IDS } from "../ids";
import { clamp, combineBreakdown } from "../stationBreakdown";
import type {
	BonusFactor,
	EvaluatedSave,
	ScavengingData,
	ScavengingDropEntryView,
	StatBreakdown,
} from "../types";

const NON_ARTIFACT_OUTPUT_SCALE = 0.2;
const STOCKPILE_PENALTY_BASE = 0.9;
const ADJACENT_ARTIFACT_BASE_SCALE = 0.25;

function computeStockpilePenalty(ownedQty: number, stockpileAllowance: number): number {
	const excess = Math.max(0, ownedQty - stockpileAllowance);
	return excess > 0 ? Math.pow(STOCKPILE_PENALTY_BASE, excess) : 1;
}

function computeDampedNonArtifactOutput(artifactOutputMult: number): number {
	return 1 + (Math.max(0, artifactOutputMult) - 1) * NON_ARTIFACT_OUTPUT_SCALE;
}

export function evaluateScavengingData(
	catalog: Catalog,
	save: EvaluatedSave | null,
): ScavengingData {
	const realSave = save?.isCodexSimulation ? null : save;
	const engine = realSave ? getBonusEngine(catalog, realSave) : undefined;
	const scavState = realSave?.skills.get(SKILL_IDS.SCAVENGING);
	const skillUnlocked = realSave ? Boolean(scavState?.unlocked) : true;
	const scavengingSkillLevel = scavState?.unlocked ? scavState.level : 1;
	const stockpileAllowance =
		1 +
		(engine
			? Math.round(engine.evaluateGlobal(BONUS_IDS.ARTIFACT_STOCKPILES, "archmage").effectiveValue)
			: 0);
	const lensOfFortuneEquipped =
		realSave?.raw.battle?.loadout?.skillingArtifactId === ITEM_IDS.LENS_OF_FORTUNE;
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
		const conquered = realSave ? realSave.conqueredLocations.has(loc.id) : loc.id === 1;
		const unlocked = realSave ? Boolean(skillUnlocked && conquered) : loc.id === 1;
		const scavLevel = realSave
			? (realSave.locationLevels.get(`${SKILL_IDS.SCAVENGING}:${loc.id}`) ?? 1)
			: 1;
		const stats = evaluateActionStats(catalog, save, ACTION_IDS.SCAVENGING_SEARCH, {
			actionLevel: scavLevel,
		});

		const locScale = 1 + 0.1 * ((scavLevel - 1) / 99);
		const al100ArtifactMult = scavLevel >= 100 ? 1.5 : 1;
		const currentTileArtMult = (artRateBd?.effectiveValue ?? 1) * locScale * al100ArtifactMult;

		const ownedArtifactQty =
			realSave && loc.mysteriousArtifactId != null
				? (realSave.inventory.get(loc.mysteriousArtifactId) ?? 0)
				: null;
		const stockpileExcess =
			ownedArtifactQty !== null ? Math.max(0, ownedArtifactQty - stockpileAllowance) : 0;
		const overStockpileCap = stockpileExcess > 0;
		const stockpilePenalty =
			ownedArtifactQty !== null ? computeStockpilePenalty(ownedArtifactQty, stockpileAllowance) : 1;

		let adjacentLevelSum = 0;
		const adjacentConqueredSearches: ScavengingData["locations"][number]["adjacentConqueredSearches"] =
			[];
		for (const adjId of loc.adjacentIds) {
			const adjLoc = catalog.locationById.get(adjId);
			if (!adjLoc) continue;
			if (realSave) {
				// Every Location initializes to Lv 1 in-game; save export omits Lv 1 / 0-XP entries
				adjacentLevelSum += realSave.locationLevels.get(`${SKILL_IDS.SCAVENGING}:${adjId}`) ?? 1;
				if (realSave.conqueredLocations.has(adjId)) {
					const neighborOwned =
						adjLoc.mysteriousArtifactId != null
							? (realSave.inventory.get(adjLoc.mysteriousArtifactId) ?? 0)
							: 0;
					const neighborPenalty = computeStockpilePenalty(neighborOwned, stockpileAllowance);
					const singleRollChance = clamp(
						adjLoc.artifactDropChance *
							ADJACENT_ARTIFACT_BASE_SCALE *
							currentTileArtMult *
							adjArtMult *
							neighborPenalty,
						0,
						1,
					);
					const effAdjChance = clamp(
						singleRollChance * (1 + lensOfFortuneExtraChance * (1 - singleRollChance)),
						0,
						1,
					);
					adjacentConqueredSearches.push({
						locationId: adjLoc.id,
						locationName: adjLoc.name,
						mysteriousArtifactId: adjLoc.mysteriousArtifactId,
						artifactDropChance: effAdjChance,
						ownedArtifactQty: neighborOwned,
						overStockpileCap: neighborOwned > stockpileAllowance,
					});
				}
			}
		}
		adjacentConqueredSearches.sort((a, b) => a.locationName.localeCompare(b.locationName));

		const locBaseXp = loc.scavengingBaseXp;
		const adjacentXpSynergyPct = adjacentLevelSum * 0.01;
		let xpBreakdown: StatBreakdown;
		let outputBreakdown: StatBreakdown;
		let materialOutputBreakdown: StatBreakdown;
		let artifactChance: StatBreakdown;

		if (!realSave || !artRateBd || !matQtyBd) {
			if (stats.xp.factors.length > 0) {
				const rawXp = combineBreakdown("Scavenging XP", locBaseXp, [stats.xp], [], "xp");
				const preCompressionXpMult =
					stats.compression > 0
						? stats.xp.combinedMultiplier / stats.compression
						: stats.xp.combinedMultiplier;
				const singleCompletionXp = Math.floor(locBaseXp * preCompressionXpMult);
				xpBreakdown = {
					...rawXp,
					effectiveValue: Math.floor(singleCompletionXp * stats.compression),
				};
			} else {
				xpBreakdown = createBaseBreakdown("Scavenging XP", locBaseXp, "xp");
			}
			if (stats.output.factors.length > 0) {
				outputBreakdown = {
					...stats.output,
					label: "Artifact Output Multiplier",
				};
				const dampedOutput = computeDampedNonArtifactOutput(outputBreakdown.effectiveValue);
				const matOutExtra: BonusFactor[] =
					dampedOutput !== 1
						? [
								{
									id: `scavenging:dampedOutput:${loc.id}`,
									bonusId: BONUS_IDS.GLOBAL_OUTPUT,
									label: `Damped Output (20% of ×${outputBreakdown.effectiveValue.toFixed(2)})`,
									sourceCategory: "skill",
									channel: "multiplicative",
									value: dampedOutput,
									actorScope: "all",
								},
							]
						: [];
				materialOutputBreakdown = combineBreakdown(
					"Material Output Multiplier",
					1,
					[],
					matOutExtra,
					"multiplier",
					"Non-artifact drops gain 20% of bonus Artifact Output Multiplier, then multiply by Scavenging Material Output",
				);
			} else {
				outputBreakdown = createBaseBreakdown("Artifact Output Multiplier", 1, "multiplier");
				materialOutputBreakdown = createBaseBreakdown(
					"Material Output Multiplier",
					1,
					"multiplier",
				);
			}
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
			const rawXp = combineBreakdown("Scavenging XP", locBaseXp, [stats.xp], xpExtra, "xp");
			// Match game flooring: floor(baseLocXp * (1 + adjSynergy)) -> floor(* xpMult) -> floor(* compression)
			const baseWithSynergy = Math.floor(locBaseXp * (1 + adjacentXpSynergyPct));
			const preCompressionXpMult =
				stats.compression > 0 ? stats.xp.combinedMultiplier / stats.compression : stats.xp.combinedMultiplier;
			const singleCompletionXp = Math.floor(baseWithSynergy * preCompressionXpMult);
			xpBreakdown = {
				...rawXp,
				effectiveValue: Math.floor(singleCompletionXp * stats.compression),
			};

			outputBreakdown = {
				...stats.output,
				label: "Artifact Output Multiplier",
			};

			const dampedOutput = computeDampedNonArtifactOutput(outputBreakdown.effectiveValue);
			const matOutExtra: BonusFactor[] =
				dampedOutput !== 1
					? [
							{
								id: `scavenging:dampedOutput:${loc.id}`,
								bonusId: BONUS_IDS.GLOBAL_OUTPUT,
								label: `Damped Output (20% of ×${outputBreakdown.effectiveValue.toFixed(2)})`,
								sourceCategory: "skill",
								channel: "multiplicative",
								value: dampedOutput,
								actorScope: "all",
							},
						]
					: [];
			materialOutputBreakdown = combineBreakdown(
				"Material Output Multiplier",
				1,
				[matQtyBd],
				matOutExtra,
				"multiplier",
				"Non-artifact drops gain 20% of bonus Artifact Output Multiplier, then multiply by Scavenging Material Output",
			);

			const artExtra: BonusFactor[] = [];
			if (scavLevel > 1) {
				artExtra.push({
					id: `${BONUS_IDS.ARTIFACT_DROP_RATE}:scavLocLv:${loc.id}`,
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
					id: `${BONUS_IDS.ARTIFACT_DROP_RATE}:scavAl100:${loc.id}`,
					bonusId: BONUS_IDS.ARTIFACT_DROP_RATE,
					label: "Scavenging Lv 100 Bonus",
					sourceCategory: "actionLevel",
					channel: "multiplicative",
					value: 1.5,
					actorScope: "all",
				});
			}
			if (overStockpileCap) {
				artExtra.push({
					id: `${BONUS_IDS.ARTIFACT_DROP_RATE}:stockpilePenalty:${loc.id}`,
					bonusId: BONUS_IDS.ARTIFACT_DROP_RATE,
					label: `Stockpile Penalty (${ownedArtifactQty} owned / ${stockpileAllowance} cap, 0.9^${stockpileExcess})`,
					sourceCategory: "skill",
					channel: "multiplicative",
					value: stockpilePenalty,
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

		// All Locations (including Dungeons) roll their derived scavengingDropTable;
		// only Souls and Dungeon boss Aspect materials are excluded by the game.
		const materialDrops: ScavengingDropEntryView[] = loc.scavengingDropTable.map((d) => ({
			itemId: d.itemId,
			chance: d.chance,
			baseAmount: d.amount,
			effectiveAmount:
				realSave || materialOutputBreakdown.factors.length > 0
					? Math.max(1, Math.round(d.amount * materialOutputBreakdown.effectiveValue))
					: d.amount,
		}));

		return {
			location: loc,
			conquered,
			unlocked,
			scavLevel,
			stats,
			xpBreakdown,
			outputBreakdown,
			materialOutputBreakdown,
			adjacentLevelSum,
			adjacentXpSynergyPct,
			materialDrops,
			artifactChance,
			ownedArtifactQty,
			overStockpileCap,
			adjacentConqueredSearches,
			lensOfFortuneActive: Boolean(
				realSave && lensOfFortuneEquipped && adjacentConqueredSearches.length > 0,
			),
			lensOfFortuneExtraChance,
		};
	});

	const lockedCount = locations.filter((l) => !l.unlocked).length;

	return {
		isCodexMode: realSave === null,
		skillUnlocked,
		scavengingSkillLevel,
		stockpileAllowance,
		lensOfFortuneEquipped,
		lensOfFortuneExtraChance,
		locations,
		lockedCount,
	};
}
