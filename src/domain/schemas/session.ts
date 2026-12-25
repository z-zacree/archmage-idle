import { z } from "zod";
import { type PersistedSessionData, parsePersistedSession } from "../sessionStorage";
import type { SaveSnapshot, SaveSnapshotSummary } from "../types";

export { type PersistedSessionData, parsePersistedSession };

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
