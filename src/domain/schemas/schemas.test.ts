import { describe, expect, it } from "vitest";
import type { z } from "zod";
import rawCatalog from "../../data/catalog-3.0.10.json";
import { decodeSaveString, encodeSaveString, SaveDecodeError } from "../saveCodec";
import type { DecodedSave } from "../saveTypes";
import type { CatalogData, SaveSnapshot, SaveSnapshotSummary } from "../types";
import { CatalogDataSchema, parseCatalogData } from "./catalog";
import { DecodedSaveSchema } from "./save";
import {
	parsePersistedSession,
	SaveSnapshotSchema,
	SaveSnapshotSummarySchema,
} from "./session";

// Compile-time mutual assignability checks: schemas and TypeScript interfaces can never drift.
type AssertExact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;

const _assertCatalogExact: AssertExact<z.infer<typeof CatalogDataSchema>, CatalogData> = true;
const _assertDecodedSaveExact: AssertExact<z.infer<typeof DecodedSaveSchema>, DecodedSave> = true;
const _assertSnapshotExact: AssertExact<z.infer<typeof SaveSnapshotSchema>, SaveSnapshot> = true;
const _assertSummaryExact: AssertExact<
	z.infer<typeof SaveSnapshotSummarySchema>,
	SaveSnapshotSummary
> = true;
void [_assertCatalogExact, _assertDecodedSaveExact, _assertSnapshotExact, _assertSummaryExact];

describe("Runtime Schema Validation", () => {
	describe("CatalogDataSchema", () => {
		it("strictly validates the bundled v3.0.10 catalog JSON", () => {
			const parsed = parseCatalogData(rawCatalog);
			expect(parsed.version).toBe("3.0.10");
			expect(parsed.items).toHaveLength(405);
			expect(parsed.locations).toHaveLength(64);
		});

		it("rejects malformed or drifted catalog payloads", () => {
			expect(() => parseCatalogData(null)).toThrow(/Invalid bundled catalog data/);
			expect(() => parseCatalogData({ ...rawCatalog, saveSchema: "17" })).toThrow(
				/Invalid bundled catalog data/,
			);
			expect(() => parseCatalogData({ ...rawCatalog, unexpectedExtraField: true })).toThrow(
				/Invalid bundled catalog data/,
			);

			const badItem = { ...rawCatalog.items[0], sellValue: "free" };
			expect(() =>
				parseCatalogData({
					...rawCatalog,
					items: [badItem, ...rawCatalog.items.slice(1)],
				}),
			).toThrow(/sellValue/);
		});
	});

	describe("DecodedSaveSchema via decodeSaveString", () => {
		it("accepts all valid SavedCollection shapes and preserves unknown future keys", () => {
			const payload = {
				version: 17,
				gameVersion: "3.0.10",
				timestamp: 1765000000000,
				activeGameMode: "standard",
				futurePatchFlag: { enabled: true },
				player: { gold: 1000, futureCurrency: 42 },
				xp: {
					actionExperience: [[1, { actionId: 1, actionLevel: 10, experience: 5 }]],
					locationExperience: {
						"12:1": { skillId: 12, locationId: 1, actionLevel: 5, experience: 0 },
					},
				},
				map: {
					locationProgress: [{ locationId: 1, victories: 10, conquered: true }],
				},
				wizards: {
					wizards: {
						"1000": {
							wizardId: 1000,
							isUnlocked: true,
							level: 10,
							xp: 0,
							xpToNextLevel: 50,
							currentRole: "commander",
						},
					},
				},
			};

			const decoded = decodeSaveString(encodeSaveString(payload));
			expect(decoded.player?.gold).toBe(1000);
			expect(decoded.futurePatchFlag).toEqual({ enabled: true });
		});

		it("accepts authentic v3.0.10 cauldron skillElementPriority arrays, numeric sellPreset, and nullable manager states", () => {
			const payload = {
				version: 17,
				gameVersion: "3.0.10",
				timestamp: 1765000000000,
				activeGameMode: "standard",
				inventory: {
					sellPreset: 1,
					saveOneForAllItems: false,
				},
				cauldron: {
					unlocked: true,
					skillElementPriority: [
						[1, ["fire", "ice", "lightning"]],
						[3, ["ice", "lightning", "fire"]],
					],
				},
				scavenging: { state: null },
				diplomacy: { state: null },
				bazaar: {
					stalls: [
						{ id: 1, unlocked: true, saleType: "standard", target: "random", lastSaleTime: 0 },
					],
				},
				wizards: {
					wizards: [[1000, { wizardId: 1000, isUnlocked: false, level: 1 }]],
				},
			};

			const decoded = decodeSaveString(encodeSaveString(payload));
			expect(decoded.cauldron?.skillElementPriority).toEqual([
				[1, ["fire", "ice", "lightning"]],
				[3, ["ice", "lightning", "fire"]],
			]);
			expect(decoded.inventory?.sellPreset).toBe(1);
		});

		it("rejects saves whose known fields violate DecodedSave types with INVALID_SCHEMA", () => {
			const badPayloads: Array<[string, Record<string, unknown>, RegExp]> = [
				["non-numeric gold", { player: { gold: "a lot" } }, /player\.gold/],
				["non-numeric timestamp", { timestamp: "yesterday" }, /timestamp/],
				["non-string activeGameMode", { activeGameMode: 42 }, /activeGameMode/],
				[
					"malformed inventory tuple",
					{ inventory: { items: [["not-an-id", 5]] } },
					/inventory\.items/,
				],
				[
					"malformed locationProgress",
					{ map: { locationProgress: [{ locationId: 1, victories: "ten", conquered: true }] } },
					/map\.locationProgress/,
				],
				[
					"non-numeric worldEngine.allocated",
					{ worldEngine: { allocated: ["61000"] } },
					/worldEngine\.allocated/,
				],
			];

			for (const [, bad, pathPattern] of badPayloads) {
				const encoded = encodeSaveString(bad);
				let thrown: unknown;
				try {
					decodeSaveString(encoded);
				} catch (err) {
					thrown = err;
				}
				expect(thrown).toBeInstanceOf(SaveDecodeError);
				expect((thrown as SaveDecodeError).code).toBe("INVALID_SCHEMA");
				expect((thrown as SaveDecodeError).message).toMatch(pathPattern);
			}
		});

		it("still rejects Turbo saves with UNSUPPORTED_TURBO_MODE before schema validation", () => {
			const encoded = encodeSaveString({
				activeGameMode: "turbo_ng_plus_1",
				player: { gold: "turbo-custom-format" },
			});
			let thrown: unknown;
			try {
				decodeSaveString(encoded);
			} catch (err) {
				thrown = err;
			}
			expect(thrown).toBeInstanceOf(SaveDecodeError);
			expect((thrown as SaveDecodeError).code).toBe("UNSUPPORTED_TURBO_MODE");
		});
	});

	describe("PersistedSessionSchema", () => {
		const validSnapshot: SaveSnapshot = {
			id: "snap_1000_abc",
			name: "Save 1",
			timestamp: 1000,
			importedAt: 2000,
			rawText: "AT1:...",
			summary: {
				completionPercent: 25.5,
				sumSkillLevels: 120,
				conqueredLocations: 10,
				gold: 50000,
				ownedDistinctItems: 42,
				totalItemUnits: 1000,
				activeGameMode: "standard",
				gameVersion: "3.0.10",
			},
		};

		it("keeps valid snapshots and drops entries with malformed summary fields", () => {
			const corruptedSummary = {
				...validSnapshot,
				id: "snap_corrupt_summary",
				summary: {
					...validSnapshot.summary,
					completionPercent: "25.5%", // wrong type
				},
			};
			const missingSummaryField = {
				...validSnapshot,
				id: "snap_missing_field",
				summary: {
					completionPercent: 10,
				},
			};

			const parsed = parsePersistedSession(
				JSON.stringify({
					activeSnapshotId: validSnapshot.id,
					snapshots: [validSnapshot, corruptedSummary, missingSummaryField],
				}),
			);

			expect(parsed.activeSnapshotId).toBe(validSnapshot.id);
			expect(parsed.snapshots).toEqual([validSnapshot]);
		});

		it("falls back to empty session on corrupted JSON or non-object storage", () => {
			expect(parsePersistedSession(null)).toEqual({ activeSnapshotId: null, snapshots: [] });
			expect(parsePersistedSession("{broken")).toEqual({
				activeSnapshotId: null,
				snapshots: [],
			});
			expect(parsePersistedSession("[]")).toEqual({ activeSnapshotId: null, snapshots: [] });
			expect(parsePersistedSession(JSON.stringify({ snapshots: "nope" }))).toEqual({
				activeSnapshotId: null,
				snapshots: [],
			});
		});
	});
});
