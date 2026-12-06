import { createContext, createSignal, useContext } from "solid-js";
import type { JSX } from "@solidjs/web";
import { getCatalog } from "../domain/catalog";
import { createCompanionSession, SaveDecodeError, type StorageAdapter } from "../domain/session";
import type {
	ActionStats,
	ActionStatsOptions,
	AppraisalData,
	ChronomancyData,
	DiplomacyData,
	EvaluatedSave,
	LocationStats,
	MeditationData,
	MercantileData,
	SaveSnapshot,
	ScavengingData,
	SigilryData,
	SkillBonusSummary,
	SummoningData,
} from "../domain/types";

export interface SessionContextValue {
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
	) => { ok: true } | { ok: false; error: string };
	restoreSnapshot: (snapshotId: string) => void;
	renameSnapshot: (snapshotId: string, name: string) => void;
	deleteSnapshot: (snapshotId: string) => void;
	clearActiveSave: () => void;
	getActionStats: (actionId: number, options?: ActionStatsOptions) => ActionStats;
	getSkillBonusSummary: (skillId: number) => SkillBonusSummary;
	getLocationStats: (locationId: number) => LocationStats;
	getMeditationData: () => MeditationData;
	getSummoningData: () => SummoningData;
	getSigilryData: () => SigilryData;
	getChronomancyData: () => ChronomancyData;
	getAppraisalData: () => AppraisalData;
	getMercantileData: () => MercantileData;
	getScavengingData: () => ScavengingData;
	getDiplomacyData: () => DiplomacyData;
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

export function SessionProvider(props: { children?: JSX.Element }) {
	const catalog = getCatalog();
	const session = createCompanionSession(getBrowserStorage(), catalog);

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
		getActionStats: (actionId: number, options?: ActionStatsOptions) => {
			activeSave();
			return session.getActionStats(actionId, options);
		},
		getSkillBonusSummary: (skillId: number) => {
			activeSave();
			return session.getSkillBonusSummary(skillId);
		},
		getLocationStats: (locationId: number) => {
			activeSave();
			return session.getLocationStats(locationId);
		},
		getMeditationData: () => {
			activeSave();
			return session.getMeditationData();
		},
		getSummoningData: () => {
			activeSave();
			return session.getSummoningData();
		},
		getSigilryData: () => {
			activeSave();
			return session.getSigilryData();
		},
		getChronomancyData: () => {
			activeSave();
			return session.getChronomancyData();
		},
		getAppraisalData: () => {
			activeSave();
			return session.getAppraisalData();
		},
		getMercantileData: () => {
			activeSave();
			return session.getMercantileData();
		},
		getScavengingData: () => {
			activeSave();
			return session.getScavengingData();
		},
		getDiplomacyData: () => {
			activeSave();
			return session.getDiplomacyData();
		},
	};

	return <SessionContext value={value}>{props.children}</SessionContext>;
}

export function useSession(): SessionContextValue {
	const ctx = useContext(SessionContext);
	if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
	return ctx;
}
