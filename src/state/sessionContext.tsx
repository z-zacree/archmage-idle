import { createContext, createSignal, useContext } from "solid-js";
import type { JSX } from "@solidjs/web";
import { type Catalog, getCatalog } from "../domain/catalog";
import {
	createCompanionSession,
	SaveDecodeError,
	SnapshotLimitError,
	type StorageAdapter,
} from "../domain/session";
import type { EvaluatedSave, SaveSnapshot } from "../domain/types";

export interface SessionContextValue {
	catalog: Catalog;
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
	const catalog = getCatalog();
	const session = createCompanionSession(getBrowserStorage(), catalog);
	const evalCacheBySave = new WeakMap<object, WeakMap<(...args: never[]) => unknown, unknown>>();

	const [activeSave, setActiveSave] = createSignal<EvaluatedSave | null>(session.getActiveSave());
	const [activeSnapshotId, setActiveSnapshotId] = createSignal<string | null>(
		session.getActiveSnapshotId(),
	);
	const [snapshots, setSnapshots] = createSignal<SaveSnapshot[]>(session.getSnapshots());
	const [importDialogOpen, setImportDialogOpen] = createSignal(false);
	const [dismissedMismatchKey, setDismissedMismatchKey] = createSignal<string | null>(null);

	const syncFromSession = () => {
		setActiveSave(session.getActiveSave());
		setActiveSnapshotId(session.getActiveSnapshotId());
		setSnapshots([...session.getSnapshots()]);
	};

	const value: SessionContextValue = {
		catalog,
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
			try {
				session.importSave(rawText, customName);
				syncFromSession();
				setDismissedMismatchKey(null);
				return { ok: true };
			} catch (err) {
				if (err instanceof SnapshotLimitError) {
					return { ok: false, error: err.message, code: err.code };
				}
				const message =
					err instanceof SaveDecodeError
						? err.message
						: err instanceof Error
							? err.message
							: "Failed to decode save payload.";
				return { ok: false, error: message };
			}
		},
		restoreSnapshot: (snapshotId: string) => {
			session.restoreSnapshot(snapshotId);
			syncFromSession();
			setDismissedMismatchKey(null);
		},
		renameSnapshot: (snapshotId: string, name: string) => {
			session.renameSnapshot(snapshotId, name);
			syncFromSession();
		},
		deleteSnapshot: (snapshotId: string) => {
			session.deleteSnapshot(snapshotId);
			syncFromSession();
		},
		clearActiveSave: () => {
			session.clearActiveSave();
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
			const result = fn(catalog, save);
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
