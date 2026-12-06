import type { Catalog } from "./catalog";
import {
	type BonusEngine,
	buildBonusEngine,
	evaluateActionStats,
	evaluateSkillBonusSummary,
} from "./bonusEngine";
import { evaluateLocationStats } from "./locations";
import {
	evaluateChronomancyData,
	evaluateMeditationData,
	evaluateSigilryData,
	evaluateSummoningData,
} from "./specializedSkills";
import {
	evaluateAppraisalData,
	evaluateDiplomacyData,
	evaluateMercantileData,
	evaluateScavengingData,
} from "./specializedSkills21";
import type { DecodedSave } from "./saveTypes";
import type {
	ActionStats,
	ActionStatsOptions,
	AppraisalData,
	ChronomancyData,
	CompletionBreakdown,
	DiplomacyData,
	EvaluatedSave,
	LocationStats,
	MeditationData,
	MercantileData,
	ReconstructedSkillState,
	SaveSnapshot,
	SaveSnapshotSummary,
	ScavengingData,
	SigilryData,
	SkillBonusSummary,
	SnapshotDiff,
	SummoningData,
} from "./types";

export const AT1_PREFIX = "AT1:";
export const AT1_XOR_KEY = "ArchmageTycoon2026xK9";
export const MAX_SNAPSHOTS = 20;
const STORAGE_KEY = "archmage-idle-companion:v1:session";

export type SaveDecodeErrorCode =
	| "EMPTY_INPUT"
	| "INVALID_FORMAT"
	| "INVALID_BASE64"
	| "INVALID_JSON"
	| "UNSUPPORTED_TURBO_MODE";

export class SaveDecodeError extends Error {
	readonly code: SaveDecodeErrorCode;

	constructor(code: SaveDecodeErrorCode, message: string) {
		super(message);
		this.name = "SaveDecodeError";
		this.code = code;
	}
}

export interface StorageAdapter {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
}

interface PersistedSessionData {
	activeSnapshotId: string | null;
	snapshots: SaveSnapshot[];
}

function escapeNonAscii(str: string): string {
	return str.replace(/[\u0100-\uFFFF]/g, (ch) => {
		return "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0");
	});
}

function xorLatin1(input: string, key = AT1_XOR_KEY): string {
	let out = "";
	const kLen = key.length;
	for (let i = 0; i < input.length; i++) {
		out += String.fromCharCode((input.charCodeAt(i) & 0xff) ^ key.charCodeAt(i % kLen));
	}
	return out;
}

function toBase64(binary: string): string {
	if (typeof globalThis.btoa === "function") return globalThis.btoa(binary);
	return Buffer.from(binary, "binary").toString("base64");
}

function fromBase64(b64: string): string {
	const cleaned = b64.replace(/\s+/g, "");
	if (!cleaned || !/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.length % 4 !== 0) {
		throw new SaveDecodeError(
			"INVALID_BASE64",
			"Save payload is not valid Base64. Make sure you copied the full AT1: save export.",
		);
	}
	try {
		if (typeof globalThis.atob === "function") return globalThis.atob(cleaned);
		return Buffer.from(cleaned, "base64").toString("binary");
	} catch {
		throw new SaveDecodeError("INVALID_BASE64", "Failed to decode Base64 AT1: payload.");
	}
}

function expandCloudKeys(node: unknown, dict: string[]): unknown {
	if (Array.isArray(node)) return node.map((v) => expandCloudKeys(v, dict));
	if (node !== null && typeof node === "object") {
		const out: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
			let realKey = k;
			if (k.startsWith("_") && k.length > 1) {
				const idx = parseInt(k.slice(1), 36);
				if (Number.isInteger(idx) && idx >= 0 && idx < dict.length) {
					realKey = dict[idx];
				}
			}
			out[realKey] = expandCloudKeys(v, dict);
		}
		return out;
	}
	return node;
}

export function encodeSaveString(payload: Record<string, unknown> | DecodedSave): string {
	const json = escapeNonAscii(JSON.stringify(payload));
	return AT1_PREFIX + toBase64(xorLatin1(json));
}

export function decodeSaveString(rawInput: string): DecodedSave {
	const trimmed = rawInput.trim();
	if (!trimmed) {
		throw new SaveDecodeError(
			"EMPTY_INPUT",
			"Save input is empty. Paste an AT1: save string or drop a .txt save export.",
		);
	}

	let jsonText: string;
	if (trimmed.startsWith(AT1_PREFIX)) {
		const binary = fromBase64(trimmed.slice(AT1_PREFIX.length));
		jsonText = xorLatin1(binary);
	} else if (trimmed.startsWith("{")) {
		jsonText = trimmed;
	} else {
		throw new SaveDecodeError(
			"INVALID_FORMAT",
			'Unrecognized save format. Archmage Idle save exports start with "AT1:".',
		);
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(jsonText);
	} catch {
		throw new SaveDecodeError(
			"INVALID_JSON",
			"Corrupted or truncated save JSON. Please export a fresh save from Archmage Idle.",
		);
	}

	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		throw new SaveDecodeError("INVALID_JSON", "Save payload must decode to a JSON object.");
	}

	let obj = parsed as Record<string, unknown>;
	if (obj.c === 1 && Array.isArray(obj.k) && obj.d && typeof obj.d === "object") {
		obj = expandCloudKeys(obj.d, obj.k as string[]) as Record<string, unknown>;
	}

	const mode = typeof obj.activeGameMode === "string" ? obj.activeGameMode : "standard";
	if (mode.toLowerCase().startsWith("turbo")) {
		throw new SaveDecodeError(
			"UNSUPPORTED_TURBO_MODE",
			"Turbo mode saves are not supported yet — Standard mode only.",
		);
	}

	const timestamp =
		typeof obj.timestamp === "number" && Number.isFinite(obj.timestamp)
			? obj.timestamp
			: Date.now();

	return {
		...obj,
		timestamp,
		activeGameMode: mode,
	} as DecodedSave;
}

export function readMapEntries<K extends string | number, V>(
	raw: [K, V, ...unknown[]][] | V[] | Record<string, V> | undefined | null,
	key?: string | ((entry: Record<string, unknown>) => string | number),
): [string, V][] {
	if (!raw || typeof raw !== "object") return [];
	if (!Array.isArray(raw)) return Object.entries(raw);

	const entries: [string, V][] = [];

	for (const entry of raw) {
		if (Array.isArray(entry)) {
			if (entry.length >= 2) {
				entries.push([String(entry[0]), entry[1]]);
			}
			continue;
		}

		if (!entry || typeof entry !== "object" || key === undefined) {
			continue;
		}

		const record = entry as Record<string, unknown>;
		const id = typeof key === "function" ? key(record) : record[key];

		if (typeof id === "string" || typeof id === "number") {
			entries.push([String(id), entry]);
		}
	}

	return entries;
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
	const clamped = Math.max(0, Math.min(maxSkillPoints, Math.floor(totalSkillPoints)));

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

export const GUILD_RANK_QUEST_THRESHOLDS = [
	0, 3, 10, 17, 24, 31, 38, 45, 52, 59, 66, 73, 80,
] as const;

export function computeGuildRankFromQuests(completedQuestsCount: number): number {
	for (let rank = GUILD_RANK_QUEST_THRESHOLDS.length - 1; rank >= 0; rank--) {
		if (completedQuestsCount >= GUILD_RANK_QUEST_THRESHOLDS[rank]) return rank;
	}
	return 0;
}

export function evaluateSaveState(save: DecodedSave, catalog: Catalog): EvaluatedSave {
	const activeGameMode = save.activeGameMode ?? "standard";
	const ngMatch = activeGameMode.match(/ng_plus_(\d+)/i);
	const ngPlusTier = ngMatch ? parseInt(ngMatch[1], 10) || 0 : 0;
	const activeWorldId = Number(save.worldEngine?.attempt?.worldId ?? 60000);
	const version = String(save.gameVersion ?? save.appVersion ?? "unknown");
	const versionMismatch = version !== catalog.version;

	const gold = Number(save.player?.gold ?? 0);
	const guildMarks = Number(save.player?.guildMarks ?? 0);

	const actionLevels = new Map<number, number>();
	const actionExperience = new Map<number, number>();

	for (const [k, v] of readMapEntries(save.xp?.actionExperience, "actionId")) {
		const id = Number(k);
		if (Number.isFinite(id) && v && typeof v === "object") {
			actionLevels.set(
				id,
				Math.max(1, Math.min(100, Math.floor(Number(v.actionLevel ?? 1)))),
			);
			actionExperience.set(id, Math.max(0, Math.floor(Number(v.experience ?? 0))));
		}
	}

	const locationLevels = new Map<string, number>();
	for (const [k, v] of readMapEntries(
		save.xp?.locationExperience,
		(entry) => `${entry.skillId}:${entry.locationId}`,
	)) {
		if (v && typeof v === "object") {
			locationLevels.set(
				k,
				Math.max(1, Math.min(100, Math.floor(Number(v.actionLevel ?? 1)))),
			);
		}
	}

	const unlockedSkillsSet = new Set<number>(save.unlock?.unlockedSkills ?? [1]);
	unlockedSkillsSet.add(1);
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
			if (entry[2] === 1 || saveOneForAllItems) {
				saveOneItems.add(id);
			}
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
	for (const [k, prog] of readMapEntries(save.map?.locationProgress, "locationId")) {
		const locId = Number(k);
		if (!Number.isFinite(locId) || !prog || typeof prog !== "object") continue;
		const victories = Number(prog.victories ?? 0);
		locationVictories.set(locId, victories);
		const locDef = catalog.locationById.get(locId);
		if (prog.conquered || (locDef && victories >= locDef.conquestRequired)) {
			conqueredLocations.add(locId);
		}
	}

	const accessibleLocations = new Set<number>([1]);
	for (const locId of conqueredLocations) {
		accessibleLocations.add(locId);
		const loc = catalog.locationById.get(locId);
		if (loc) {
			for (const adj of loc.adjacentIds) accessibleLocations.add(adj);
		}
	}

	// Recompute all 13 Skills strictly from Action / Location Levels
	const skills = new Map<number, ReconstructedSkillState>();
	let totalTrackedLevelsSum = 0;
	let totalTrackedSlotsCount = 0;

	for (const skill of catalog.skills) {
		let earnedSp = 0;
		let trackedCount = 0;
		let trackedLevelsSum = 0;

		if (skill.id === 12 || skill.id === 16) {
			trackedCount = catalog.locations.length;
			for (const loc of catalog.locations) {
				const lv =
					locationLevels.get(`${skill.id}:${loc.id}`) ??
					locationLevels.get(`${loc.id}:${skill.id}`) ??
					1;
				earnedSp += Math.max(0, lv - 1);
				trackedLevelsSum += lv;
			}
			totalTrackedSlotsCount += trackedCount;
		} else if (skill.id === 8) {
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

	const unlockedSpirits = new Set<number>(
		catalog.spirits.filter((sp) => unlockedActions.has(sp.backendActionId)).map((sp) => sp.id),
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
			eraLevels[eraId] = Math.max(0, Math.min(100, Math.floor(Number(v.level ?? 0))));
		}
	}

	const totalEraStability = eraLevels[1] + eraLevels[2] + eraLevels[3] + eraLevels[4];

	// Completion Log exact weights (40% Skills, 20% Map, 20% Guild, 20% Items; NG+ 80% base + 20% Animus)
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
	const mapPercent = (conqueredLocations.size / Math.max(1, catalog.locations.length)) * 100;

	const completedQuestsCount = readMapEntries(save.quests?.quests).filter(
		([, quest]) => quest.status === "completed",
	).length;
	const guildRank = computeGuildRankFromQuests(completedQuestsCount);
	let unlockedWizardsCount = 0;
	let sumWizardLevels = 0;
	for (const [, wp] of readMapEntries(save.wizards?.wizards)) {
		if (wp && typeof wp === "object" && wp.isUnlocked) {
			unlockedWizardsCount += 1;
			sumWizardLevels += Math.max(1, Math.min(100, Number(wp.level ?? 1)));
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
		(Math.min(discoveredItems.size, totalCountedItems) / Math.max(1, totalCountedItems)) * 100;

	const baseTotal =
		skillsPercent * 0.4 + mapPercent * 0.2 + guildPercent * 0.2 + itemsPercent * 0.2;

	let animusPercent: number | null = null;
	let totalPercent = baseTotal;
	if (ngPlusTier >= 1) {
		let rankSum = 0;
		for (const [, r] of readMapEntries(save.animus?.componentRanks)) {
			rankSum += Math.max(0, Math.min(3, Number(r ?? 0)));
		}
		animusPercent = (rankSum / 117) * 100;
		totalPercent = baseTotal * 0.8 + animusPercent * 0.2;
	}

	const completion: CompletionBreakdown = {
		totalPercent: Number(totalPercent.toFixed(5)),
		skillsPercent: Number(skillsPercent.toFixed(5)),
		mapPercent: Number(mapPercent.toFixed(5)),
		guildPercent: Number(guildPercent.toFixed(5)),
		itemsPercent: Number(itemsPercent.toFixed(5)),
		animusPercent: animusPercent == null ? null : Number(animusPercent.toFixed(2)),
		isNgPlus: ngPlusTier >= 1,
		ngPlusTier,
		conqueredLocations: conqueredLocations.size,
		discoveredItems: discoveredItems.size,
		totalItems: totalCountedItems,
		unlockedSkills: unlockedSkillsCount,
		sumSkillLevels,
	};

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
		guildRank,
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
		accessibleLocations,
		unlockedSpirits,
		conceptLevels,
		mercantileLevels,
		eraLevels,
		totalEraStability,
		completion,
	};
}

export function computeSnapshotDiff(
	current: SaveSnapshotSummary,
	baseline: SaveSnapshotSummary,
): SnapshotDiff {
	return {
		completionPercentDelta: Number(
			(current.completionPercent - baseline.completionPercent).toFixed(2),
		),
		sumSkillLevelsDelta: current.sumSkillLevels - baseline.sumSkillLevels,
		conqueredLocationsDelta: current.conqueredLocations - baseline.conqueredLocations,
		goldDelta: current.gold - baseline.gold,
		ownedDistinctItemsDelta: current.ownedDistinctItems - baseline.ownedDistinctItems,
		totalItemUnitsDelta: current.totalItemUnits - baseline.totalItemUnits,
	};
}

function summarizeEvaluatedSave(evaluated: EvaluatedSave): SaveSnapshotSummary {
	let ownedDistinctItems = 0;
	let totalItemUnits = 0;
	for (const qty of evaluated.inventory.values()) {
		if (qty > 0) {
			ownedDistinctItems += 1;
			totalItemUnits += qty;
		}
	}
	return {
		completionPercent: evaluated.completion.totalPercent,
		sumSkillLevels: evaluated.completion.sumSkillLevels,
		conqueredLocations: evaluated.completion.conqueredLocations,
		gold: evaluated.gold,
		ownedDistinctItems,
		totalItemUnits,
		activeGameMode: evaluated.activeGameMode,
		gameVersion: evaluated.version,
	};
}

function formatDefaultSnapshotName(timestamp: number, completionPercent: number): string {
	const d = new Date(timestamp);
	const pad = (n: number) => String(n).padStart(2, "0");
	return `Save ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())} (${completionPercent.toFixed(1)}%)`;
}

export interface CompanionSession {
	getActiveSave(): EvaluatedSave | null;
	getActiveSnapshotId(): string | null;
	getSnapshots(): SaveSnapshot[];
	getActionStats(actionId: number, options?: ActionStatsOptions): ActionStats;
	getSkillBonusSummary(skillId: number): SkillBonusSummary;
	getLocationStats(locationId: number): LocationStats;
	getMeditationData(): MeditationData;
	getSummoningData(): SummoningData;
	getSigilryData(): SigilryData;
	getChronomancyData(): ChronomancyData;
	getAppraisalData(): AppraisalData;
	getMercantileData(): MercantileData;
	getScavengingData(): ScavengingData;
	getDiplomacyData(): DiplomacyData;
	importSave(rawInput: string, customName?: string): EvaluatedSave;
	restoreSnapshot(snapshotId: string): EvaluatedSave | null;
	renameSnapshot(snapshotId: string, name: string): void;
	deleteSnapshot(snapshotId: string): void;
	clearActiveSave(): void;
}

export function createCompanionSession(
	storage: StorageAdapter,
	catalog: Catalog,
): CompanionSession {
	const readPersisted = (): PersistedSessionData => {
		try {
			const raw = storage.getItem(STORAGE_KEY);
			if (!raw) return { activeSnapshotId: null, snapshots: [] };
			const parsed = JSON.parse(raw) as PersistedSessionData;
			if (!parsed || !Array.isArray(parsed.snapshots)) {
				return { activeSnapshotId: null, snapshots: [] };
			}
			return {
				activeSnapshotId: parsed.activeSnapshotId ?? null,
				snapshots: parsed.snapshots,
			};
		} catch {
			return { activeSnapshotId: null, snapshots: [] };
		}
	};

	const writePersisted = (data: PersistedSessionData) => {
		storage.setItem(STORAGE_KEY, JSON.stringify(data));
	};

	let state = readPersisted();
	let activeEvaluated: EvaluatedSave | null = null;
	let activeBonusEngine: BonusEngine | undefined;

	const setActiveEvaluated = (evaluated: EvaluatedSave | null) => {
		activeEvaluated = evaluated;
		activeBonusEngine = evaluated ? buildBonusEngine(catalog, evaluated) : undefined;
	};

	const hydrateActive = () => {
		if (!state.activeSnapshotId) {
			setActiveEvaluated(null);
			return;
		}
		const snap = state.snapshots.find((s) => s.id === state.activeSnapshotId);
		if (!snap) {
			state = { ...state, activeSnapshotId: null };
			setActiveEvaluated(null);
			return;
		}
		try {
			setActiveEvaluated(evaluateSaveState(decodeSaveString(snap.rawText), catalog));
		} catch {
			setActiveEvaluated(null);
		}
	};

	hydrateActive();

	return {
		getActiveSave: () => activeEvaluated,
		getActiveSnapshotId: () => state.activeSnapshotId,
		getSnapshots: () => state.snapshots,
		getActionStats: (actionId: number, options?: ActionStatsOptions) =>
			evaluateActionStats(catalog, activeEvaluated, actionId, options, activeBonusEngine),
		getSkillBonusSummary: (skillId: number) =>
			evaluateSkillBonusSummary(catalog, activeEvaluated, skillId, activeBonusEngine),
		getLocationStats: (locationId: number) =>
			evaluateLocationStats(catalog, activeEvaluated, locationId, activeBonusEngine),
		getMeditationData: () => evaluateMeditationData(catalog, activeEvaluated, activeBonusEngine),
		getSummoningData: () => evaluateSummoningData(catalog, activeEvaluated, activeBonusEngine),
		getSigilryData: () => evaluateSigilryData(catalog, activeEvaluated, activeBonusEngine),
		getChronomancyData: () =>
			evaluateChronomancyData(catalog, activeEvaluated, activeBonusEngine),
		getAppraisalData: () => evaluateAppraisalData(catalog, activeEvaluated, activeBonusEngine),
		getMercantileData: () =>
			evaluateMercantileData(catalog, activeEvaluated, activeBonusEngine),
		getScavengingData: () =>
			evaluateScavengingData(catalog, activeEvaluated, activeBonusEngine),
		getDiplomacyData: () => evaluateDiplomacyData(catalog, activeEvaluated, activeBonusEngine),

		importSave(rawInput: string, customName?: string): EvaluatedSave {
			const trimmed = rawInput.trim();
			const decoded = decodeSaveString(trimmed);
			const evaluated = evaluateSaveState(decoded, catalog);
			const summary = summarizeEvaluatedSave(evaluated);

			const existingIdx = state.snapshots.findIndex((s) => s.timestamp === decoded.timestamp);
			let snap: SaveSnapshot;
			let nextList: SaveSnapshot[];

			if (existingIdx >= 0) {
				const existing = state.snapshots[existingIdx];
				snap = {
					...existing,
					rawText: trimmed,
					importedAt: Date.now(),
					summary,
					name: customName?.trim() ? customName.trim() : existing.name,
				};
				nextList = [snap, ...state.snapshots.filter((_, idx) => idx !== existingIdx)].slice(
					0,
					MAX_SNAPSHOTS,
				);
			} else {
				snap = {
					id: `snap_${decoded.timestamp}_${Math.random().toString(36).slice(2, 7)}`,
					name:
						customName?.trim() ||
						formatDefaultSnapshotName(decoded.timestamp, summary.completionPercent),
					timestamp: decoded.timestamp,
					importedAt: Date.now(),
					rawText: trimmed,
					summary,
				};
				nextList = [snap, ...state.snapshots]
					.sort((a, b) => b.timestamp - a.timestamp)
					.slice(0, MAX_SNAPSHOTS);
			}

			state = { activeSnapshotId: snap.id, snapshots: nextList };
			setActiveEvaluated(evaluated);
			writePersisted(state);
			return evaluated;
		},

		restoreSnapshot(snapshotId: string): EvaluatedSave | null {
			const target = state.snapshots.find((s) => s.id === snapshotId);
			if (!target) return null;
			const evaluated = evaluateSaveState(decodeSaveString(target.rawText), catalog);
			state = { ...state, activeSnapshotId: target.id };
			setActiveEvaluated(evaluated);
			writePersisted(state);
			return evaluated;
		},

		renameSnapshot(snapshotId: string, name: string): void {
			const trimmed = name.trim();
			if (!trimmed) return;
			state = {
				...state,
				snapshots: state.snapshots.map((s) =>
					s.id === snapshotId ? { ...s, name: trimmed } : s,
				),
			};
			writePersisted(state);
		},

		deleteSnapshot(snapshotId: string): void {
			const nextActive =
				state.activeSnapshotId === snapshotId ? null : state.activeSnapshotId;
			state = {
				activeSnapshotId: nextActive,
				snapshots: state.snapshots.filter((s) => s.id !== snapshotId),
			};
			if (!nextActive) setActiveEvaluated(null);
			writePersisted(state);
		},

		clearActiveSave(): void {
			state = { ...state, activeSnapshotId: null };
			setActiveEvaluated(null);
			writePersisted(state);
		},
	};
}
