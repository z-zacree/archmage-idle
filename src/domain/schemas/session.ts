import { z } from "zod";
import type { SaveSnapshot, SaveSnapshotSummary } from "../types";

export interface PersistedSessionData {
	activeSnapshotId: string | null;
	snapshots: SaveSnapshot[];
}

const finiteNumber = z.number();

export const SaveSnapshotSummarySchema = z.strictObject({
	completionPercent: finiteNumber,
	sumSkillLevels: finiteNumber,
	conqueredLocations: finiteNumber,
	gold: finiteNumber,
	ownedDistinctItems: finiteNumber,
	totalItemUnits: finiteNumber,
	activeGameMode: z.string(),
	gameVersion: z.string(),
}) satisfies z.ZodType<SaveSnapshotSummary>;

export const SaveSnapshotSchema = z.strictObject({
	id: z.string(),
	name: z.string(),
	timestamp: finiteNumber,
	importedAt: finiteNumber,
	rawText: z.string(),
	summary: SaveSnapshotSummarySchema,
}) satisfies z.ZodType<SaveSnapshot>;

const PersistedEnvelopeSchema = z.object({
	activeSnapshotId: z.string().nullable().optional(),
	snapshots: z.array(z.unknown()),
});

const EMPTY_PERSISTED: PersistedSessionData = {
	activeSnapshotId: null,
	snapshots: [],
};

/**
 * Parses and validates persisted localStorage session state.
 * Individual corrupted snapshot entries are dropped rather than nuking valid history.
 */
export function parsePersistedSession(raw: string | null): PersistedSessionData {
	if (!raw) return { ...EMPTY_PERSISTED, snapshots: [] };

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return { ...EMPTY_PERSISTED, snapshots: [] };
	}

	const envelope = PersistedEnvelopeSchema.safeParse(parsed);
	if (!envelope.success) {
		return { ...EMPTY_PERSISTED, snapshots: [] };
	}

	const snapshots: SaveSnapshot[] = [];
	for (const entry of envelope.data.snapshots) {
		const res = SaveSnapshotSchema.safeParse(entry);
		if (res.success) snapshots.push(res.data);
	}

	return {
		activeSnapshotId: envelope.data.activeSnapshotId ?? null,
		snapshots,
	};
}
