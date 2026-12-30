import type { Catalog } from "./catalog";
import {
	AT1_PREFIX,
	AT1_XOR_KEY,
	AT2_PREFIX,
	type DecodeSaveOptions,
	decodeSaveString,
	encodeSaveString,
	MAX_DECOMPRESSED_BYTES,
	MAX_SAVE_INPUT_CHARS,
	readMapEntries,
	SAVE_XOR_KEY,
	SaveDecodeError,
	type SaveDecodeErrorCode,
} from "./saveCodec";
import {
	computeGuildRankFromQuests,
	computeSkillLevelFromPoints,
	evaluateSaveState,
	GUILD_RANK_QUEST_THRESHOLDS,
	parseMajorVersion,
} from "./saveEvaluator";
import {
	computeSnapshotDiff,
	MAX_SNAPSHOTS,
	normalizeAccountPurchases,
	type PersistedSessionData,
	parsePersistedSession,
	STORAGE_KEY,
} from "./sessionStorage";
import type { EvaluatedSave, SaveSnapshot, SaveSnapshotSummary } from "./types";

export {
	AT1_PREFIX,
	AT1_XOR_KEY,
	AT2_PREFIX,
	computeGuildRankFromQuests,
	computeSkillLevelFromPoints,
	computeSnapshotDiff,
	type DecodeSaveOptions,
	decodeSaveString,
	encodeSaveString,
	evaluateSaveState,
	GUILD_RANK_QUEST_THRESHOLDS,
	MAX_DECOMPRESSED_BYTES,
	MAX_SAVE_INPUT_CHARS,
	MAX_SNAPSHOTS,
	normalizeAccountPurchases,
	parseMajorVersion,
	readMapEntries,
	SAVE_XOR_KEY,
	SaveDecodeError,
	type SaveDecodeErrorCode,
};

export class SnapshotLimitError extends Error {
	readonly code = "SNAPSHOT_LIMIT_REACHED" as const;

	constructor(
		message = `Snapshot limit reached (${MAX_SNAPSHOTS}/${MAX_SNAPSHOTS}). Delete an existing save before importing a new one.`,
	) {
		super(message);
		this.name = "SnapshotLimitError";
	}
}

export interface StorageAdapter {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
}

export interface CompanionSession {
	getActiveSave(): EvaluatedSave | null;
	getActiveSnapshotId(): string | null;
	getSnapshots(): SaveSnapshot[];
	getAccountPurchases(): readonly number[];
	getSavePurchasedPacks(): readonly number[];
	setAccountPurchases(packIds: readonly number[]): void;
	evaluate<T>(fn: (catalog: Catalog, save: EvaluatedSave | null) => T): T;
	importSave(rawInput: string, customName?: string): EvaluatedSave;
	restoreSnapshot(snapshotId: string): EvaluatedSave | null;
	renameSnapshot(snapshotId: string, name: string): void;
	deleteSnapshot(snapshotId: string): void;
	clearActiveSave(): void;
}

export function applyAccountPurchases(
	save: EvaluatedSave | null,
	accountPurchases: readonly number[],
): EvaluatedSave | null {
	if (!save || accountPurchases.length === 0) return save;
	const existing = save.raw.iap?.purchasedPacks ?? [];
	const merged = new Set<number>(existing);
	for (const id of accountPurchases) merged.add(id);
	if (merged.size === existing.length) return save;
	return {
		...save,
		raw: {
			...save.raw,
			iap: {
				...save.raw.iap,
				purchasedPacks: [...merged],
			},
		},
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

export function createCompanionSession(
	storage: StorageAdapter,
	catalog: Catalog,
): CompanionSession {
	const readPersisted = (): PersistedSessionData => {
		try {
			return parsePersistedSession(storage.getItem(STORAGE_KEY));
		} catch {
			return { activeSnapshotId: null, snapshots: [] };
		}
	};

	let state = readPersisted();
	let rawEvaluated: EvaluatedSave | null = null;
	let activeEvaluated: EvaluatedSave | null = null;

	const currentAccountPurchases = (): number[] => state.accountPurchases ?? [];

	const withAccountPurchases = (
		next: Omit<PersistedSessionData, "accountPurchases">,
		accountPurchases = currentAccountPurchases(),
	): PersistedSessionData => ({
		...next,
		...(accountPurchases.length > 0 ? { accountPurchases } : {}),
	});

	/**
	 * Atomic persistence commit: writes to storage FIRST so QuotaExceededError
	 * or storage faults never leave in-memory state diverged from persisted state.
	 */
	const commit = (
		nextState: PersistedSessionData,
		nextRaw: EvaluatedSave | null,
		nextEvaluated: EvaluatedSave | null,
	) => {
		storage.setItem(STORAGE_KEY, JSON.stringify(nextState));
		state = nextState;
		rawEvaluated = nextRaw;
		activeEvaluated = nextEvaluated;
	};

	const hydrateActive = () => {
		if (!state.activeSnapshotId) {
			rawEvaluated = null;
			activeEvaluated = null;
			return;
		}
		const snap = state.snapshots.find((s) => s.id === state.activeSnapshotId);
		if (!snap) {
			state = withAccountPurchases({ activeSnapshotId: null, snapshots: state.snapshots });
			rawEvaluated = null;
			activeEvaluated = null;
			try {
				storage.setItem(STORAGE_KEY, JSON.stringify(state));
			} catch {
				// Best-effort repair of dangling snapshot ID on startup
			}
			return;
		}
		try {
			rawEvaluated = evaluateSaveState(decodeSaveString(snap.rawText), catalog);
			activeEvaluated = applyAccountPurchases(rawEvaluated, currentAccountPurchases());
		} catch {
			rawEvaluated = null;
			activeEvaluated = null;
		}
	};

	hydrateActive();

	return {
		getActiveSave: () => activeEvaluated,
		getActiveSnapshotId: () => state.activeSnapshotId,
		getSnapshots: () => state.snapshots,
		getAccountPurchases: () => currentAccountPurchases(),
		getSavePurchasedPacks: () => rawEvaluated?.raw.iap?.purchasedPacks ?? [],
		setAccountPurchases(packIds: readonly number[]): void {
			const normalized = normalizeAccountPurchases(packIds);
			const nextState = withAccountPurchases(
				{ activeSnapshotId: state.activeSnapshotId, snapshots: state.snapshots },
				normalized,
			);
			const nextEvaluated = applyAccountPurchases(rawEvaluated, normalized);
			commit(nextState, rawEvaluated, nextEvaluated);
		},
		evaluate: <T,>(fn: (c: Catalog, save: EvaluatedSave | null) => T): T =>
			fn(catalog, activeEvaluated),

		importSave(rawInput: string, customName?: string): EvaluatedSave {
			const trimmed = rawInput.trim();
			const decoded = decodeSaveString(trimmed);
			const evaluatedRaw = evaluateSaveState(decoded, catalog);
			const evaluated = applyAccountPurchases(evaluatedRaw, currentAccountPurchases())!;
			const summary = summarizeEvaluatedSave(evaluatedRaw);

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
				nextList = [snap, ...state.snapshots.filter((_, idx) => idx !== existingIdx)].sort(
					(a, b) => b.timestamp - a.timestamp,
				);
			} else {
				if (state.snapshots.length >= MAX_SNAPSHOTS) {
					throw new SnapshotLimitError();
				}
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
				nextList = [snap, ...state.snapshots].sort((a, b) => b.timestamp - a.timestamp);
			}

			commit(
				withAccountPurchases({ activeSnapshotId: snap.id, snapshots: nextList }),
				evaluatedRaw,
				evaluated,
			);
			return evaluated;
		},

		restoreSnapshot(snapshotId: string): EvaluatedSave | null {
			const target = state.snapshots.find((s) => s.id === snapshotId);
			if (!target) return null;
			try {
				const evaluatedRaw = evaluateSaveState(decodeSaveString(target.rawText), catalog);
				const evaluated = applyAccountPurchases(evaluatedRaw, currentAccountPurchases())!;
				commit(
					withAccountPurchases({ activeSnapshotId: target.id, snapshots: state.snapshots }),
					evaluatedRaw,
					evaluated,
				);
				return evaluated;
			} catch {
				return null;
			}
		},

		renameSnapshot(snapshotId: string, name: string): void {
			const trimmed = name.trim();
			if (!trimmed) return;
			const nextState = withAccountPurchases({
				activeSnapshotId: state.activeSnapshotId,
				snapshots: state.snapshots.map((s) =>
					s.id === snapshotId ? { ...s, name: trimmed } : s,
				),
			});
			commit(nextState, rawEvaluated, activeEvaluated);
		},

		deleteSnapshot(snapshotId: string): void {
			const nextActive =
				state.activeSnapshotId === snapshotId ? null : state.activeSnapshotId;
			const nextState = withAccountPurchases({
				activeSnapshotId: nextActive,
				snapshots: state.snapshots.filter((s) => s.id !== snapshotId),
			});
			commit(nextState, nextActive ? rawEvaluated : null, nextActive ? activeEvaluated : null);
		},

		clearActiveSave(): void {
			commit(
				withAccountPurchases({ activeSnapshotId: null, snapshots: state.snapshots }),
				null,
				null,
			);
		},
	};
}
