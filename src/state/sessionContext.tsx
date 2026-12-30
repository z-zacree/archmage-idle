import { createContext, createMemo, createSignal, useContext } from "solid-js";
import type { JSX } from "@solidjs/web";
import type { Catalog } from "../domain/catalog";
import { type CompanionSession, getLoadedRuntime } from "../domain/catalogLoader";
import { VIP_RANK_IDS } from "../domain/ids";
import type { StorageAdapter } from "../domain/session";
import {
	normalizeAccountPurchases,
	parsePersistedSession,
	STORAGE_KEY,
} from "../domain/sessionStorage";
import {
	applySimulationOverrides,
	type CauldronConfig,
	cauldronConfigsEqual,
	EMPTY_SIMULATION_OVERRIDES,
	getDefaultCauldronConfig,
	getDefaultCombatStageElement,
	getDefaultPotionId,
	getDefaultSkillElixirId,
	getDefaultTonicId,
	type SimulationOverrides,
} from "../domain/simulationOverrides";
import type { EvaluatedSave, LocationRegion, SaveSnapshot } from "../domain/types";

export interface SessionContextValue {
	readonly catalog: Catalog;
	/** The real loaded save (null in Codex mode). Never mutated by what-if overrides. */
	activeSave: () => EvaluatedSave | null;
	/**
	 * Effective save used for skill/action calculations — reflects active Elixir & Cauldron
	 * overrides on top of `activeSave()`, or a lightweight Codex simulation save when
	 * overrides are active in Codex mode.
	 */
	effectiveSave: () => EvaluatedSave | null;
	overrides: () => SimulationOverrides;
	setSkillElixirOverride: (skillId: number, elixirId: number | null) => void;
	resetSkillElixirOverride: (skillId: number) => void;
	setGlobalElixirOverride: (elixirId: number | null) => void;
	resetGlobalElixirOverride: () => void;
	setCauldronOverride: (config: CauldronConfig) => void;
	resetCauldronOverride: () => void;
	setTonicOverride: (tonicId: number | null) => void;
	resetTonicOverride: () => void;
	setPotionOverride: (potionId: number | null) => void;
	resetPotionOverride: () => void;
	setCombatStageElementOverride: (element: LocationRegion) => void;
	resetCombatStageElementOverride: () => void;
	resetAllOverrides: () => void;
	/** Persisted account-level purchases (VIP 1-5 & IAP packs) merged into loaded saves. */
	accountPurchases: () => readonly number[];
	/** Packs present directly in the loaded save's raw `iap.purchasedPacks` before merging account purchases. */
	savePurchasedPacks: () => readonly number[];
	setAccountPurchases: (packIds: readonly number[]) => void;
	setVipTier: (tier: number) => void;
	toggleAccountPurchase: (packId: number) => void;
	clearAccountPurchases: () => void;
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
	/** Reactive helper running any pure domain evaluator against `(catalog, effectiveSave())`. */
	evaluate: <T>(fn: (catalog: Catalog, save: EvaluatedSave | null) => T) => T;
}

const SessionContext = createContext<SessionContextValue>();

function getBrowserStorage(): StorageAdapter {
	try {
		if (typeof window !== "undefined" && window.localStorage) {
			return window.localStorage;
		}
	} catch {
		// Fall back to in-memory storage if localStorage getter throws (sandboxed iframe / privacy mode)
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
	let initialAccountPurchases: number[] = [];
	let initialSavePurchasedPacks: number[] = [];

	if (initialRuntime) {
		const session = ensureSession();
		initialActiveSave = session.getActiveSave();
		initialActiveId = session.getActiveSnapshotId();
		initialSnapshots = session.getSnapshots();
		initialAccountPurchases = [...session.getAccountPurchases()];
		initialSavePurchasedPacks = [...session.getSavePurchasedPacks()];
	} else {
		try {
			const persisted = parsePersistedSession(storage.getItem(STORAGE_KEY));
			initialSnapshots = persisted.snapshots;
			initialAccountPurchases = persisted.accountPurchases ?? [];
		} catch {
			initialSnapshots = [];
			initialAccountPurchases = [];
		}
	}

	const [activeSave, setActiveSave] = createSignal<EvaluatedSave | null>(initialActiveSave);
	const [overrides, setOverrides] = createSignal<SimulationOverrides>(EMPTY_SIMULATION_OVERRIDES);
	const [accountPurchases, setAccountPurchasesSignal] =
		createSignal<readonly number[]>(initialAccountPurchases);
	const [savePurchasedPacks, setSavePurchasedPacks] =
		createSignal<readonly number[]>(initialSavePurchasedPacks);
	const [activeSnapshotId, setActiveSnapshotId] = createSignal<string | null>(initialActiveId);
	const [snapshots, setSnapshots] = createSignal<SaveSnapshot[]>(initialSnapshots);
	const [importDialogOpen, setImportDialogOpen] = createSignal(false);
	const [dismissedMismatchKey, setDismissedMismatchKey] = createSignal<string | null>(null);

	const effectiveSave = createMemo(() => applySimulationOverrides(activeSave(), overrides()));

	const syncFromSession = (resetOverrides = false) => {
		const session = ensureSession();
		setActiveSave(session.getActiveSave());
		setActiveSnapshotId(session.getActiveSnapshotId());
		setSnapshots([...session.getSnapshots()]);
		setAccountPurchasesSignal([...session.getAccountPurchases()]);
		setSavePurchasedPacks([...session.getSavePurchasedPacks()]);
		if (resetOverrides) {
			setOverrides(EMPTY_SIMULATION_OVERRIDES);
		}
	};

	const updateAccountPurchases = (packIds: readonly number[]) => {
		const normalized = normalizeAccountPurchases(packIds);
		if (getLoadedRuntime()) {
			ensureSession().setAccountPurchases(normalized);
			syncFromSession(false);
			return;
		}
		try {
			const persisted = parsePersistedSession(storage.getItem(STORAGE_KEY));
			const nextPersisted = {
				activeSnapshotId: persisted.activeSnapshotId,
				snapshots: persisted.snapshots,
				...(normalized.length > 0 ? { accountPurchases: normalized } : {}),
			};
			storage.setItem(STORAGE_KEY, JSON.stringify(nextPersisted));
		} catch {
			// Best-effort persistence when storage is unavailable
		}
		setAccountPurchasesSignal(normalized);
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
		effectiveSave,
		overrides,
		setSkillElixirOverride: (skillId: number, elixirId: number | null) => {
			const defaultId = getDefaultSkillElixirId(getCatalogOrThrow(), activeSave(), skillId);
			setOverrides((prev) => {
				const nextMap = { ...prev.elixirsBySkill };
				const fallbackId =
					prev.globalElixirId !== undefined ? prev.globalElixirId : defaultId;
				if (elixirId === fallbackId) {
					delete nextMap[skillId];
				} else {
					nextMap[skillId] = elixirId;
				}
				return { ...prev, elixirsBySkill: nextMap };
			});
		},
		resetSkillElixirOverride: (skillId: number) => {
			const defaultId = getDefaultSkillElixirId(getCatalogOrThrow(), activeSave(), skillId);
			setOverrides((prev) => {
				if (prev.globalElixirId !== undefined) {
					if (prev.globalElixirId === defaultId) {
						if (!(skillId in prev.elixirsBySkill)) return prev;
						const nextMap = { ...prev.elixirsBySkill };
						delete nextMap[skillId];
						return { ...prev, elixirsBySkill: nextMap };
					}
					return {
						...prev,
						elixirsBySkill: { ...prev.elixirsBySkill, [skillId]: defaultId },
					};
				}
				if (!(skillId in prev.elixirsBySkill)) return prev;
				const nextMap = { ...prev.elixirsBySkill };
				delete nextMap[skillId];
				return { ...prev, elixirsBySkill: nextMap };
			});
		},
		setGlobalElixirOverride: (elixirId: number | null) => {
			const cat = getCatalogOrThrow();
			const save = activeSave();
			const matchesAllDefaults = cat.skills.every(
				(s) => getDefaultSkillElixirId(cat, save, s.id) === elixirId,
			);
			setOverrides((prev) => ({
				...prev,
				elixirsBySkill: {},
				globalElixirId: matchesAllDefaults ? undefined : elixirId,
			}));
		},
		resetGlobalElixirOverride: () => {
			setOverrides((prev) =>
				prev.globalElixirId === undefined && Object.keys(prev.elixirsBySkill).length === 0
					? prev
					: { ...prev, elixirsBySkill: {}, globalElixirId: undefined },
			);
		},
		setCauldronOverride: (config: CauldronConfig) => {
			const def = getDefaultCauldronConfig(activeSave());
			setOverrides((prev) => ({
				...prev,
				cauldron: cauldronConfigsEqual(config, def) ? null : { ...config },
			}));
		},
		resetCauldronOverride: () => {
			setOverrides((prev) => (prev.cauldron === null ? prev : { ...prev, cauldron: null }));
		},
		setTonicOverride: (tonicId: number | null) => {
			const defaultId = getDefaultTonicId(getCatalogOrThrow(), activeSave());
			setOverrides((prev) => ({
				...prev,
				tonicId: tonicId === defaultId ? undefined : tonicId,
			}));
		},
		resetTonicOverride: () => {
			setOverrides((prev) =>
				prev.tonicId === undefined ? prev : { ...prev, tonicId: undefined },
			);
		},
		setPotionOverride: (potionId: number | null) => {
			const defaultId = getDefaultPotionId(getCatalogOrThrow(), activeSave());
			setOverrides((prev) => ({
				...prev,
				potionId: potionId === defaultId ? undefined : potionId,
			}));
		},
		resetPotionOverride: () => {
			setOverrides((prev) =>
				prev.potionId === undefined ? prev : { ...prev, potionId: undefined },
			);
		},
		setCombatStageElementOverride: (element: LocationRegion) => {
			const defaultEl = getDefaultCombatStageElement(getCatalogOrThrow(), activeSave());
			setOverrides((prev) => ({
				...prev,
				combatStageElement: element === defaultEl ? undefined : element,
			}));
		},
		resetCombatStageElementOverride: () => {
			setOverrides((prev) =>
				prev.combatStageElement === undefined
					? prev
					: { ...prev, combatStageElement: undefined },
			);
		},
		resetAllOverrides: () => {
			setOverrides(EMPTY_SIMULATION_OVERRIDES);
		},
		accountPurchases,
		savePurchasedPacks,
		setAccountPurchases: updateAccountPurchases,
		setVipTier: (tier: number) => {
			const clamped = Math.max(0, Math.min(VIP_RANK_IDS.length, Math.floor(tier)));
			const vipSet = new Set<number>(VIP_RANK_IDS);
			const nonVip = accountPurchases().filter((id) => !vipSet.has(id));
			const nextVips = VIP_RANK_IDS.slice(0, clamped);
			updateAccountPurchases([...nonVip, ...nextVips]);
		},
		toggleAccountPurchase: (packId: number) => {
			const cur = new Set<number>(accountPurchases());
			if (cur.has(packId)) {
				cur.delete(packId);
			} else {
				cur.add(packId);
			}
			updateAccountPurchases([...cur]);
		},
		clearAccountPurchases: () => {
			updateAccountPurchases([]);
		},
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
				syncFromSession(true);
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
			syncFromSession(true);
			setDismissedMismatchKey(null);
		},
		renameSnapshot: (snapshotId: string, name: string) => {
			ensureSession().renameSnapshot(snapshotId, name);
			syncFromSession(false);
		},
		deleteSnapshot: (snapshotId: string) => {
			const wasActive = activeSnapshotId() === snapshotId;
			ensureSession().deleteSnapshot(snapshotId);
			syncFromSession(wasActive);
		},
		clearActiveSave: () => {
			ensureSession().clearActiveSave();
			syncFromSession(true);
		},
		ownedQty: (itemId: number) => {
			const save = activeSave();
			return save ? (save.inventory.get(itemId) ?? 0) : null;
		},
		evaluate: <T,>(fn: (c: Catalog, save: EvaluatedSave | null) => T): T => {
			const save = effectiveSave();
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
