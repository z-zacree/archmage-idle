import type { Catalog } from "./catalog";
import {
	AT1_PREFIX,
	AT1_XOR_KEY,
	decodeSaveString,
	encodeSaveString,
	readMapEntries,
	SaveDecodeError,
	type SaveDecodeErrorCode,
} from "./saveCodec";
import {
	computeGuildRankFromQuests,
	computeSkillLevelFromPoints,
	evaluateSaveState,
	GUILD_RANK_QUEST_THRESHOLDS,
} from "./saveEvaluator";
import type { EvaluatedSave, SaveSnapshot, SaveSnapshotSummary, SnapshotDiff } from "./types";

export {
	AT1_PREFIX,
	AT1_XOR_KEY,
	computeGuildRankFromQuests,
	computeSkillLevelFromPoints,
	decodeSaveString,
	encodeSaveString,
	evaluateSaveState,
	GUILD_RANK_QUEST_THRESHOLDS,
	readMapEntries,
	SaveDecodeError,
	type SaveDecodeErrorCode,
};

export const MAX_SNAPSHOTS = 20;
const STORAGE_KEY = "archmage-idle-companion:v1:session";

export interface StorageAdapter {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
}

interface PersistedSessionData {
	activeSnapshotId: string | null;
	snapshots: SaveSnapshot[];
}

export interface CompanionSession {
	getActiveSave(): EvaluatedSave | null;
	getActiveSnapshotId(): string | null;
	getSnapshots(): SaveSnapshot[];
	evaluate<T>(fn: (catalog: Catalog, save: EvaluatedSave | null) => T): T;
	importSave(rawInput: string, customName?: string): EvaluatedSave;
	restoreSnapshot(snapshotId: string): EvaluatedSave | null;
	renameSnapshot(snapshotId: string, name: string): void;
	deleteSnapshot(snapshotId: string): void;
	clearActiveSave(): void;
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

function isValidSnapshot(value: unknown): value is SaveSnapshot {
	if (!value || typeof value !== "object") return false;
	const s = value as Record<string, unknown>;
	return (
		typeof s.id === "string" &&
		typeof s.name === "string" &&
		typeof s.timestamp === "number" &&
		typeof s.importedAt === "number" &&
		typeof s.rawText === "string" &&
		s.summary !== null &&
		typeof s.summary === "object"
	);
}

export function createCompanionSession(
	storage: StorageAdapter,
	catalog: Catalog,
): CompanionSession {
	const readPersisted = (): PersistedSessionData => {
		try {
			const raw = storage.getItem(STORAGE_KEY);
			if (!raw) return { activeSnapshotId: null, snapshots: [] };
			const parsed = JSON.parse(raw) as unknown;
			if (!parsed || typeof parsed !== "object") {
				return { activeSnapshotId: null, snapshots: [] };
			}
			const obj = parsed as Record<string, unknown>;
			if (!Array.isArray(obj.snapshots)) {
				return { activeSnapshotId: null, snapshots: [] };
			}
			const snapshots = obj.snapshots.filter(isValidSnapshot);
			const activeSnapshotId =
				typeof obj.activeSnapshotId === "string" ? obj.activeSnapshotId : null;
			return { activeSnapshotId, snapshots };
		} catch {
			return { activeSnapshotId: null, snapshots: [] };
		}
	};

	let state = readPersisted();
	let activeEvaluated: EvaluatedSave | null = null;

	/**
	 * Atomic persistence commit: writes to storage FIRST so QuotaExceededError
	 * or storage faults never leave in-memory state diverged from persisted state.
	 */
	const commit = (nextState: PersistedSessionData, nextEvaluated: EvaluatedSave | null) => {
		storage.setItem(STORAGE_KEY, JSON.stringify(nextState));
		state = nextState;
		activeEvaluated = nextEvaluated;
	};

	const hydrateActive = () => {
		if (!state.activeSnapshotId) {
			activeEvaluated = null;
			return;
		}
		const snap = state.snapshots.find((s) => s.id === state.activeSnapshotId);
		if (!snap) {
			state = { ...state, activeSnapshotId: null };
			activeEvaluated = null;
			try {
				storage.setItem(STORAGE_KEY, JSON.stringify(state));
			} catch {
				// Best-effort repair of dangling snapshot ID on startup
			}
			return;
		}
		try {
			activeEvaluated = evaluateSaveState(decodeSaveString(snap.rawText), catalog);
		} catch {
			activeEvaluated = null;
		}
	};

	hydrateActive();

	return {
		getActiveSave: () => activeEvaluated,
		getActiveSnapshotId: () => state.activeSnapshotId,
		getSnapshots: () => state.snapshots,
		evaluate: <T,>(fn: (c: Catalog, save: EvaluatedSave | null) => T): T =>
			fn(catalog, activeEvaluated),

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
				nextList = [snap, ...state.snapshots.filter((_, idx) => idx !== existingIdx)]
					.sort((a, b) => b.timestamp - a.timestamp)
					.slice(0, MAX_SNAPSHOTS);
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

			commit({ activeSnapshotId: snap.id, snapshots: nextList }, evaluated);
			return evaluated;
		},

		restoreSnapshot(snapshotId: string): EvaluatedSave | null {
			const target = state.snapshots.find((s) => s.id === snapshotId);
			if (!target) return null;
			try {
				const evaluated = evaluateSaveState(decodeSaveString(target.rawText), catalog);
				commit({ ...state, activeSnapshotId: target.id }, evaluated);
				return evaluated;
			} catch {
				return null;
			}
		},

		renameSnapshot(snapshotId: string, name: string): void {
			const trimmed = name.trim();
			if (!trimmed) return;
			const nextState: PersistedSessionData = {
				...state,
				snapshots: state.snapshots.map((s) =>
					s.id === snapshotId ? { ...s, name: trimmed } : s,
				),
			};
			commit(nextState, activeEvaluated);
		},

		deleteSnapshot(snapshotId: string): void {
			const nextActive =
				state.activeSnapshotId === snapshotId ? null : state.activeSnapshotId;
			const nextState: PersistedSessionData = {
				activeSnapshotId: nextActive,
				snapshots: state.snapshots.filter((s) => s.id !== snapshotId),
			};
			commit(nextState, nextActive ? activeEvaluated : null);
		},

		clearActiveSave(): void {
			commit({ ...state, activeSnapshotId: null }, null);
		},
	};
}
