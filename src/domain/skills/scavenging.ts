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

export function evaluateScavengingData(
	catalog: Catalog,
	save: EvaluatedSave | null,
): ScavengingData {
	const engine = save ? getBonusEngine(catalog, save) : undefined;
	const scavState = save?.skills.get(SKILL_IDS.SCAVENGING);
	const skillUnlocked = save ? Boolean(scavState?.unlocked) : true;
	const scavengingSkillLevel = scavState?.unlocked ? scavState.level : 1;
	const stockpileAllowance =
		1 +
		(engine
			? Math.round(engine.evaluateGlobal(BONUS_IDS.ARTIFACT_STOCKPILES, "archmage").effectiveValue)
			: 0);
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
		const scavLevel = save ? (save.locationLevels.get(`${SKILL_IDS.SCAVENGING}:${loc.id}`) ?? 1) : 1;
		const stats = evaluateActionStats(catalog, save, ACTION_IDS.SCAVENGING_SEARCH, {
			actionLevel: scavLevel,
		});

		let adjacentLevelSum = 0;
		const adjacentConqueredSearches: ScavengingData["locations"][number]["adjacentConqueredSearches"] =
			[];
		for (const adjId of loc.adjacentIds) {
			const adjLoc = catalog.locationById.get(adjId);
			if (!adjLoc) continue;
			if (save) {
				adjacentLevelSum += save.locationLevels.get(`${SKILL_IDS.SCAVENGING}:${adjId}`) ?? 0;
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

		const locBaseXp = loc.scavengingBaseXp;
		const adjacentXpSynergyPct = adjacentLevelSum * 0.01;
		let xpBreakdown: StatBreakdown;
		let outputBreakdown: StatBreakdown;
		let artifactChance: StatBreakdown;

		if (!save || !artRateBd || !matQtyBd) {
			xpBreakdown = createBaseBreakdown("Scavenging XP", locBaseXp, "xp");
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
			const rawXp = combineBreakdown("Scavenging XP", locBaseXp, [stats.xp], xpExtra, "xp");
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

	const lockedCount = locations.filter((l) => !l.unlocked).length;

	return {
		isCodexMode: save === null,
		skillUnlocked,
		scavengingSkillLevel,
		stockpileAllowance,
		lensOfFortuneEquipped,
		lensOfFortuneExtraChance,
		locations,
		lockedCount,
	};
}
