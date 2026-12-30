import { VALID_ACCOUNT_PURCHASE_IDS } from "./ids";
import type { SaveSnapshot, SaveSnapshotSummary, SnapshotDiff } from "./types";

export const MAX_SNAPSHOTS = 20;
export const STORAGE_KEY = "archmage-idle-companion:v1:session";

export interface PersistedSessionData {
	activeSnapshotId: string | null;
	snapshots: SaveSnapshot[];
	accountPurchases?: number[];
}

export function normalizeAccountPurchases(raw: unknown): number[] {
	if (!Array.isArray(raw)) return [];
	const valid = new Set<number>();
	for (const entry of raw) {
		if (typeof entry === "number" && Number.isInteger(entry) && VALID_ACCOUNT_PURCHASE_IDS.has(entry)) {
			valid.add(entry);
		}
	}
	return [...valid].sort((a, b) => a - b);
}

const SUMMARY_KEYS = [
	"completionPercent",
	"sumSkillLevels",
	"conqueredLocations",
	"gold",
	"ownedDistinctItems",
	"totalItemUnits",
	"activeGameMode",
	"gameVersion",
] as const;

const SNAPSHOT_KEYS = ["id", "name", "timestamp", "importedAt", "rawText", "summary"] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

function isValidSummary(value: unknown): value is SaveSnapshotSummary {
	if (!isPlainObject(value)) return false;
	const keys = Object.keys(value);
	if (keys.length !== SUMMARY_KEYS.length) return false;
	return (
		isFiniteNumber(value.completionPercent) &&
		isFiniteNumber(value.sumSkillLevels) &&
		isFiniteNumber(value.conqueredLocations) &&
		isFiniteNumber(value.gold) &&
		isFiniteNumber(value.ownedDistinctItems) &&
		isFiniteNumber(value.totalItemUnits) &&
		typeof value.activeGameMode === "string" &&
		typeof value.gameVersion === "string"
	);
}

function isValidSnapshot(value: unknown): value is SaveSnapshot {
	if (!isPlainObject(value)) return false;
	const keys = Object.keys(value);
	if (keys.length !== SNAPSHOT_KEYS.length) return false;
	return (
		typeof value.id === "string" &&
		typeof value.name === "string" &&
		isFiniteNumber(value.timestamp) &&
		isFiniteNumber(value.importedAt) &&
		typeof value.rawText === "string" &&
		isValidSummary(value.summary)
	);
}

/**
 * Parses and validates persisted localStorage session state.
 * Individual corrupted snapshot entries are dropped rather than nuking valid history.
 */
export function parsePersistedSession(raw: string | null): PersistedSessionData {
	if (!raw) return { activeSnapshotId: null, snapshots: [] };

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return { activeSnapshotId: null, snapshots: [] };
	}

	if (!isPlainObject(parsed) || !Array.isArray(parsed.snapshots)) {
		return { activeSnapshotId: null, snapshots: [] };
	}

	const rawActiveId = parsed.activeSnapshotId;
	if (rawActiveId !== undefined && rawActiveId !== null && typeof rawActiveId !== "string") {
		return { activeSnapshotId: null, snapshots: [] };
	}

	const snapshots: SaveSnapshot[] = [];
	for (const entry of parsed.snapshots) {
		if (isValidSnapshot(entry)) {
			snapshots.push(entry);
		}
	}

	const accountPurchases = normalizeAccountPurchases(parsed.accountPurchases);

	return {
		activeSnapshotId: rawActiveId ?? null,
		snapshots,
		...(accountPurchases.length > 0 ? { accountPurchases } : {}),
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
