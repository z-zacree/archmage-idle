import { createContext, createSignal, useContext } from "solid-js";
import type { JSX } from "@solidjs/web";
import type { Catalog } from "../domain/catalog";
import { type CompanionSession, getLoadedRuntime } from "../domain/catalogLoader";
import type { StorageAdapter } from "../domain/session";
import { parsePersistedSession, STORAGE_KEY } from "../domain/sessionStorage";
import type { EvaluatedSave, SaveSnapshot } from "../domain/types";

export interface SessionContextValue {
	readonly catalog: Catalog;
	activeSave: () => EvaluatedSave | null;
	activeSnapshotId: () => string | null;
	snapshots: () => SaveSnapshot[];
	importDialogOpen: () => boolean;
	setImportDialogOpen: (open: boolean) => void;
	dismissedMismatchKey: () => string | null;
	dismissVersionMismatch: () => void;
	importSaveText: (
		rawText: string,
		customName?: string,
	) => { ok: true } | { ok: false; error: string; code?: "SNAPSHOT_LIMIT_REACHED" };
	restoreSnapshot: (snapshotId: string) => void;
	renameSnapshot: (snapshotId: string, name: string) => void;
	deleteSnapshot: (snapshotId: string) => void;
	clearActiveSave: () => void;
	/** Reactive helper returning owned item count when a Save Snapshot is loaded, or null in Codex mode. */
	ownedQty: (itemId: number) => number | null;
	/** Reactive helper running any pure domain evaluator against `(catalog, activeSave())`. */
	evaluate: <T>(fn: (catalog: Catalog, save: EvaluatedSave | null) => T) => T;
}

const SessionContext = createContext<SessionContextValue>();

function getBrowserStorage(): StorageAdapter {
	if (typeof window !== "undefined" && window.localStorage) {
		return window.localStorage;
	}
	const mem = new Map<string, string>();
	return {
		getItem: (k) => mem.get(k) ?? null,
		setItem: (k, v) => {
			mem.set(k, v);
		},
		removeItem: (k) => {
			mem.delete(k);
		},
	};
}

const CODEX_EVAL_KEY: object = {};

export function SessionProvider(props: { children?: JSX.Element }) {
	const storage = getBrowserStorage();
	const evalCacheBySave = new WeakMap<object, WeakMap<(...args: never[]) => unknown, unknown>>();

	let backingSession: CompanionSession | null = null;
	const ensureSession = (): CompanionSession => {
		if (backingSession) return backingSession;
		const runtime = getLoadedRuntime();
		if (!runtime) {
			throw new Error("Catalog runtime must be loaded before creating CompanionSession");
		}
		backingSession = runtime.createCompanionSession(storage, runtime.catalog);
		return backingSession;
	};

	const initialRuntime = getLoadedRuntime();
	let initialActiveSave: EvaluatedSave | null = null;
	let initialActiveId: string | null = null;
	let initialSnapshots: SaveSnapshot[] = [];

	if (initialRuntime) {
		const session = ensureSession();
		initialActiveSave = session.getActiveSave();
		initialActiveId = session.getActiveSnapshotId();
		initialSnapshots = session.getSnapshots();
	} else {
		try {
			const persisted = parsePersistedSession(storage.getItem(STORAGE_KEY));
			initialSnapshots = persisted.snapshots;
		} catch {
			initialSnapshots = [];
		}
	}

	const [activeSave, setActiveSave] = createSignal<EvaluatedSave | null>(initialActiveSave);
	const [activeSnapshotId, setActiveSnapshotId] = createSignal<string | null>(initialActiveId);
	const [snapshots, setSnapshots] = createSignal<SaveSnapshot[]>(initialSnapshots);
	const [importDialogOpen, setImportDialogOpen] = createSignal(false);
	const [dismissedMismatchKey, setDismissedMismatchKey] = createSignal<string | null>(null);

	const syncFromSession = () => {
		const session = ensureSession();
		setActiveSave(session.getActiveSave());
		setActiveSnapshotId(session.getActiveSnapshotId());
		setSnapshots([...session.getSnapshots()]);
	};

	const getCatalogOrThrow = (): Catalog => {
		const runtime = getLoadedRuntime();
		if (!runtime) {
			throw new Error("Catalog accessed before loadCatalogRuntime() completed");
		}
		return runtime.catalog;
	};

	const value: SessionContextValue = {
		get catalog(): Catalog {
			return getCatalogOrThrow();
		},
		activeSave,
		activeSnapshotId,
		snapshots,
		importDialogOpen,
		setImportDialogOpen,
		dismissedMismatchKey,
		dismissVersionMismatch: () => {
			const cur = activeSave();
			if (cur) setDismissedMismatchKey(`${cur.raw.timestamp}:${cur.version}`);
		},
		importSaveText: (rawText: string, customName?: string) => {
			const runtime = getLoadedRuntime();
			if (!runtime) {
				return { ok: false, error: "Catalog is still loading. Please try again." };
			}
			try {
				ensureSession().importSave(rawText, customName);
				syncFromSession();
				setDismissedMismatchKey(null);
				return { ok: true };
			} catch (err) {
				if (err instanceof runtime.SnapshotLimitError) {
					return { ok: false, error: err.message, code: err.code };
				}
				const message =
					err instanceof runtime.SaveDecodeError
						? err.message
						: err instanceof Error
							? err.message
							: "Failed to decode save payload.";
				return { ok: false, error: message };
			}
		},
		restoreSnapshot: (snapshotId: string) => {
			ensureSession().restoreSnapshot(snapshotId);
			syncFromSession();
			setDismissedMismatchKey(null);
		},
		renameSnapshot: (snapshotId: string, name: string) => {
			ensureSession().renameSnapshot(snapshotId, name);
			syncFromSession();
		},
		deleteSnapshot: (snapshotId: string) => {
			ensureSession().deleteSnapshot(snapshotId);
			syncFromSession();
		},
		clearActiveSave: () => {
			ensureSession().clearActiveSave();
			syncFromSession();
		},
		ownedQty: (itemId: number) => {
			const save = activeSave();
			return save ? (save.inventory.get(itemId) ?? 0) : null;
		},
		evaluate: <T,>(fn: (c: Catalog, save: EvaluatedSave | null) => T): T => {
			const save = activeSave();
			const saveKey: object = save ?? CODEX_EVAL_KEY;
			let byFn = evalCacheBySave.get(saveKey);
			if (!byFn) {
				byFn = new WeakMap();
				evalCacheBySave.set(saveKey, byFn);
			}
			const key = fn as (...args: never[]) => unknown;
			if (byFn.has(key)) {
				return byFn.get(key) as T;
			}
			const result = fn(getCatalogOrThrow(), save);
			byFn.set(key, result);
			return result;
		},
	};

	return <SessionContext value={value}>{props.children}</SessionContext>;
}

export function useSession(): SessionContextValue {
	const ctx = useContext(SessionContext);
	if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
	return ctx;
}
