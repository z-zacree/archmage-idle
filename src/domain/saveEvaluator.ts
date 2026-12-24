import type { Catalog } from "./catalog";
import { DEFAULT_WORLD_ID, SKILL_IDS } from "./ids";
import { readMapEntries, SaveDecodeError } from "./saveCodec";
import type { DecodedSave } from "./saveTypes";
import { clamp } from "./stationBreakdown";
import type { CompletionBreakdown, EvaluatedSave, ReconstructedSkillState } from "./types";

export const GUILD_RANK_QUEST_THRESHOLDS = [
	0, 3, 10, 17, 24, 31, 38, 45, 52, 59, 66, 73, 80,
] as const;

const LOCATION_SKILL_ID_SET = new Set<number>([SKILL_IDS.SCAVENGING, SKILL_IDS.DIPLOMACY]);

export function computeLocationsWithinHops(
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

/** Exact Skill Points -> Skill Level curve (E8e = 1.5, CUe = 0.5). */
export function computeSkillLevelFromPoints(
	totalSkillPoints: number,
	trackedActionCount: number,
): {
	level: number;
	skillPoints: number;
	skillPointsIntoLevel: number;
	skillPointsForNextLevel: number;
	maxSkillPoints: number;
} {
	const n = Math.max(1, trackedActionCount);
	const maxSkillPoints = 99 * n;
	const clamped = clamp(Math.floor(totalSkillPoints), 0, maxSkillPoints);

	let cumulative = 0;
	for (let u = 1; u <= 98; u++) {
		const h = 99 * n * (u / 100) ** 1.5;
		const req = Math.max(1, Math.round(h - cumulative));
		if (clamped < cumulative + req) {
			return {
				level: u,
				skillPoints: clamped,
				skillPointsIntoLevel: clamped - cumulative,
				skillPointsForNextLevel: req,
				maxSkillPoints,
			};
		}
		cumulative += req;
	}

	const req99 = Math.max(1, Math.round(0.5 * n));
	if (clamped < cumulative + req99 && clamped < maxSkillPoints) {
		return {
			level: 99,
			skillPoints: clamped,
			skillPointsIntoLevel: clamped - cumulative,
			skillPointsForNextLevel: req99,
			maxSkillPoints,
		};
	}

	return {
		level: 100,
		skillPoints: clamped,
		skillPointsIntoLevel: req99,
		skillPointsForNextLevel: req99,
		maxSkillPoints,
	};
}

export function computeGuildRankFromQuests(completedQuestsCount: number): number {
	for (let rank = GUILD_RANK_QUEST_THRESHOLDS.length - 1; rank >= 0; rank--) {
		if (completedQuestsCount >= GUILD_RANK_QUEST_THRESHOLDS[rank]) return rank;
	}
	return 0;
}

/**
 * Normalizes both `${skillId}:${locationId}` and reversed `${locationId}:${skillId}`
 * keys into canonical `${skillId}:${locationId}` once at ingestion time.
 */
function normalizeLocationLevelKey(
	rawKey: string,
	entry: { skillId?: number; locationId?: number },
): string {
	if (typeof entry.skillId === "number" && typeof entry.locationId === "number") {
		return `${entry.skillId}:${entry.locationId}`;
	}
	const parts = rawKey.split(":");
	if (parts.length === 2) {
		const a = Number(parts[0]);
		const b = Number(parts[1]);
		if (!LOCATION_SKILL_ID_SET.has(a) && LOCATION_SKILL_ID_SET.has(b)) {
			return `${b}:${a}`;
		}
	}
	return rawKey;
}

/** Extracts the numeric major version from a semver-like string (e.g. "3.2.6" -> 3). */
export function parseMajorVersion(version: string): number | null {
	const match = version.trim().match(/^v?(\d+)(?:\.\d+){0,2}(?:[-+].*)?$/i);
	if (!match) return null;
	const major = Number.parseInt(match[1], 10);
	return Number.isSafeInteger(major) ? major : null;
}

export function evaluateSaveState(save: DecodedSave, catalog: Catalog): EvaluatedSave {
	const activeGameMode = save.activeGameMode ?? "standard";
	const ngMatch = activeGameMode.match(/ng_plus_(\d+)/i);
	const ngPlusTier = ngMatch ? parseInt(ngMatch[1], 10) || 0 : 0;
	const activeWorldId = Number(save.worldEngine?.attempt?.worldId ?? DEFAULT_WORLD_ID);
	const version = String(save.gameVersion ?? save.appVersion ?? "unknown");
	const saveMajor = parseMajorVersion(version);
	const catalogMajor = parseMajorVersion(catalog.version);
	if (saveMajor !== null && catalogMajor !== null && saveMajor !== catalogMajor) {
		throw new SaveDecodeError(
			"INCOMPATIBLE_MAJOR_VERSION",
			`Save file is from game version v${version}, which has a major version difference from bundled Catalog v${catalog.version} (only v${catalogMajor}.x saves are supported).`,
		);
	}
	const versionMismatch = version !== catalog.version;

	const gold = Number(save.player?.gold ?? 0);
	const guildMarks = Number(save.player?.guildMarks ?? 0);

	const actionLevels = new Map<number, number>();
	const actionExperience = new Map<number, number>();
	for (const [k, v] of readMapEntries(save.xp?.actionExperience, "actionId")) {
		const id = Number(k);
		if (Number.isFinite(id) && v && typeof v === "object") {
			actionLevels.set(id, clamp(Math.floor(Number(v.actionLevel ?? 1)), 1, 100));
			actionExperience.set(id, Math.max(0, Math.floor(Number(v.experience ?? 0))));
		}
	}

	const locationLevels = new Map<string, number>();
	for (const [k, v] of readMapEntries(
		save.xp?.locationExperience,
		(entry) => `${entry.skillId}:${entry.locationId}`,
	)) {
		if (v && typeof v === "object") {
			const canonicalKey = normalizeLocationLevelKey(k, v);
			locationLevels.set(canonicalKey, clamp(Math.floor(Number(v.actionLevel ?? 1)), 1, 100));
		}
	}

	const unlockedSkillsSet = new Set<number>(save.unlock?.unlockedSkills ?? [SKILL_IDS.RESEARCH]);
	unlockedSkillsSet.add(SKILL_IDS.RESEARCH);
	const unlockedActions = new Set<number>(save.actionUnlock?.unlockedActions ?? []);
	for (const act of catalog.actions) {
		if (
			act.progressionLevel <= 1 &&
			unlockedSkillsSet.has(act.skillId) &&
			!act.hiddenFromActionLists
		) {
			unlockedActions.add(act.id);
		}
	}

	const inventory = new Map<number, number>();
	const saveOneForAllItems = Boolean(save.inventory?.saveOneForAllItems);
	const saveOneItems = new Set<number>();
	for (const entry of save.inventory?.items ?? []) {
		if (!Array.isArray(entry) || entry.length < 2) continue;
		const id = Number(entry[0]);
		const qty = Number(entry[1] ?? 0);
		if (Number.isFinite(id) && qty > 0) {
			inventory.set(id, qty);
			if (entry[2] === 1 || saveOneForAllItems) saveOneItems.add(id);
		}
	}
	const discoveredItems = new Set<number>();
	for (const [k, qty] of readMapEntries(save.inventory?.totalFound)) {
		const id = Number(k);
		if (Number.isFinite(id) && Number(qty ?? 0) > 0) discoveredItems.add(id);
	}
	for (const id of inventory.keys()) discoveredItems.add(id);

	const conqueredLocations = new Set<number>();
	const locationVictories = new Map<number, number>();
	const claimedFirstTimeRewards = new Set<number>();
	const claimedConqueredRewards = new Set<number>();
	for (const [k, prog] of readMapEntries(save.map?.locationProgress, "locationId")) {
		const locId = Number(k);
		if (!Number.isFinite(locId) || !prog || typeof prog !== "object") continue;
		const victories = Number(prog.victories ?? 0);
		locationVictories.set(locId, victories);
		const locDef = catalog.locationById.get(locId);
		if (prog.conquered || (locDef && victories >= locDef.conquestRequired)) {
			conqueredLocations.add(locId);
		}
		if (prog.firstTimeRewardClaimed || victories > 0) claimedFirstTimeRewards.add(locId);
		if (prog.conqueredRewardClaimed) claimedConqueredRewards.add(locId);
	}

	const accessibleLocations = computeLocationsWithinHops(catalog, [1, ...conqueredLocations], 1);

	// Recompute all 13 Skills strictly from Action / Location Levels
	const skills = new Map<number, ReconstructedSkillState>();
	let totalTrackedLevelsSum = 0;
	let totalTrackedSlotsCount = 0;

	for (const skill of catalog.skills) {
		let earnedSp = 0;
		let trackedCount = 0;
		let trackedLevelsSum = 0;

		if (LOCATION_SKILL_ID_SET.has(skill.id)) {
			trackedCount = catalog.locations.length;
			for (const loc of catalog.locations) {
				const lv = locationLevels.get(`${skill.id}:${loc.id}`) ?? 1;
				earnedSp += Math.max(0, lv - 1);
				trackedLevelsSum += lv;
			}
			totalTrackedSlotsCount += trackedCount;
		} else if (skill.id === SKILL_IDS.SUMMONING) {
			trackedCount = catalog.spirits.length;
			for (const sp of catalog.spirits) {
				const lv = actionLevels.get(sp.backendActionId) ?? 1;
				earnedSp += Math.max(0, lv - 1);
				trackedLevelsSum += lv;
			}
			totalTrackedSlotsCount += trackedCount;
		} else {
			const trackedActions = (catalog.actionsBySkillId.get(skill.id) ?? []).filter(
				(a) => !a.excludeFromExperience,
			);
			trackedCount = Math.max(1, trackedActions.length);
			for (const a of trackedActions) {
				const lv = actionLevels.get(a.id) ?? 1;
				earnedSp += Math.max(0, lv - 1);
				trackedLevelsSum += lv;
			}
			totalTrackedSlotsCount += trackedCount;
		}

		const computed = computeSkillLevelFromPoints(earnedSp, trackedCount);
		const unlocked = unlockedSkillsSet.has(skill.id);
		if (unlocked) totalTrackedLevelsSum += trackedLevelsSum;

		skills.set(skill.id, {
			skillId: skill.id,
			unlocked,
			level: computed.level,
			skillPoints: computed.skillPoints,
			skillPointsIntoLevel: computed.skillPointsIntoLevel,
			skillPointsForNextLevel: computed.skillPointsForNextLevel,
			maxSkillPoints: computed.maxSkillPoints,
			milestonesUnlocked: unlocked ? Math.floor(computed.level / 10) : 0,
			trackedActionCount: trackedCount,
		});
	}

	const slottedSpiritIds = new Set<number>();
	for (const [, rawSpiritId] of readMapEntries(save.spirits?.selectedSpirits)) {
		const sid = Number(rawSpiritId);
		if (Number.isFinite(sid) && sid > 0) slottedSpiritIds.add(sid);
	}
	const summoningUnlocked = unlockedSkillsSet.has(SKILL_IDS.SUMMONING);
	const unlockedSpirits = new Set<number>(
		catalog.spirits
			.filter(
				(sp) =>
					unlockedActions.has(sp.backendActionId) ||
					(summoningUnlocked && sp.progressionLevel <= 1) ||
					(actionLevels.get(sp.backendActionId) ?? 1) > 1 ||
					slottedSpiritIds.has(sp.id),
			)
			.map((sp) => sp.id),
	);

	const conceptLevels = new Map<number, number>();
	for (const [k, v] of readMapEntries(save.conceptUpgrades?.upgrades)) {
		const n = Number(v ?? 0);
		if (n > 0) conceptLevels.set(Number(k), n);
	}

	const mercantileLevels = new Map<number, number>();
	for (const [k, v] of readMapEntries(save.mercantile?.purchasedNodes)) {
		if (typeof v === "number" && Number.isFinite(v) && v > 0) {
			mercantileLevels.set(Number(k), v);
		}
	}

	const eraLevels: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
	for (const [k, v] of readMapEntries(save.chronomancy?.eras, "id")) {
		const eraId = Number(k);
		if (eraId >= 1 && eraId <= 4 && v && typeof v === "object") {
			eraLevels[eraId] = clamp(Math.floor(Number(v.level ?? 0)), 0, 100);
		}
	}
	const totalEraStability = eraLevels[1] + eraLevels[2] + eraLevels[3] + eraLevels[4];

	const completion = computeCompletionLog(
		save,
		catalog,
		skills,
		totalTrackedLevelsSum,
		totalTrackedSlotsCount,
		conqueredLocations.size,
		discoveredItems.size,
		ngPlusTier,
	);

	return {
		raw: save,
		version,
		saveSchema: Number(save.version ?? 17),
		activeGameMode,
		ngPlusTier,
		activeWorldId,
		versionMismatch,
		gold,
		guildMarks,
		guildRank: completion.guildRank,
		skills,
		actionLevels,
		actionExperience,
		locationLevels,
		unlockedActions,
		inventory,
		discoveredItems,
		saveOneItems,
		saveOneForAllItems,
		conqueredLocations,
		locationVictories,
		claimedFirstTimeRewards,
		claimedConqueredRewards,
		accessibleLocations,
		unlockedSpirits,
		conceptLevels,
		mercantileLevels,
		eraLevels,
		totalEraStability,
		completion: completion.breakdown,
	};
}

function computeCompletionLog(
	save: DecodedSave,
	catalog: Catalog,
	skills: Map<number, ReconstructedSkillState>,
	totalTrackedLevelsSum: number,
	totalTrackedSlotsCount: number,
	conqueredCount: number,
	discoveredCount: number,
	ngPlusTier: number,
): { guildRank: number; breakdown: CompletionBreakdown } {
	let sumSkillLevels = 0;
	let unlockedSkillsCount = 0;
	for (const st of skills.values()) {
		if (st.unlocked) {
			sumSkillLevels += st.level;
			unlockedSkillsCount += 1;
		}
	}
	const skillLevelFrac = sumSkillLevels / (catalog.skills.length * 100);
	const actionLevelFrac =
		totalTrackedSlotsCount > 0 ? totalTrackedLevelsSum / (totalTrackedSlotsCount * 100) : 0;
	const skillsPercent = ((skillLevelFrac + actionLevelFrac) / 2) * 100;
	const mapPercent = (conqueredCount / Math.max(1, catalog.locations.length)) * 100;

	const completedQuestsCount = readMapEntries(save.quests?.quests).filter(
		([, quest]) => quest.status === "completed",
	).length;
	const guildRank = computeGuildRankFromQuests(completedQuestsCount);
	let unlockedWizardsCount = 0;
	let sumWizardLevels = 0;
	for (const [, wp] of readMapEntries(save.wizards?.wizards, "wizardId")) {
		if (wp && typeof wp === "object" && wp.isUnlocked) {
			unlockedWizardsCount += 1;
			sumWizardLevels += clamp(Number(wp.level ?? 1), 1, 100);
		}
	}
	const guildPercent =
		((Math.min(1, completedQuestsCount / 111) +
			unlockedWizardsCount / Math.max(1, catalog.wizards.length) +
			sumWizardLevels / (Math.max(1, catalog.wizards.length) * 100)) /
			3) *
		100;

	const totalCountedItems = catalog.items.filter((i) => !i.isLegacy).length;
	const itemsPercent =
		(Math.min(discoveredCount, totalCountedItems) / Math.max(1, totalCountedItems)) * 100;

	const baseTotal =
		skillsPercent * 0.4 + mapPercent * 0.2 + guildPercent * 0.2 + itemsPercent * 0.2;

	let animusPercent: number | null = null;
	let totalPercent = baseTotal;
	if (ngPlusTier >= 1) {
		let rankSum = 0;
		for (const [, r] of readMapEntries(save.animus?.componentRanks)) {
			rankSum += clamp(Number(r ?? 0), 0, 3);
		}
		animusPercent = (rankSum / 117) * 100;
		totalPercent = baseTotal * 0.8 + animusPercent * 0.2;
	}

	return {
		guildRank,
		breakdown: {
			totalPercent: Number(totalPercent.toFixed(5)),
			skillsPercent: Number(skillsPercent.toFixed(5)),
			mapPercent: Number(mapPercent.toFixed(5)),
			guildPercent: Number(guildPercent.toFixed(5)),
			itemsPercent: Number(itemsPercent.toFixed(5)),
			animusPercent: animusPercent == null ? null : Number(animusPercent.toFixed(2)),
			isNgPlus: ngPlusTier >= 1,
			ngPlusTier,
			conqueredLocations: conqueredCount,
			discoveredItems: discoveredCount,
			totalItems: totalCountedItems,
			unlockedSkills: unlockedSkillsCount,
			sumSkillLevels,
		},
	};
}
