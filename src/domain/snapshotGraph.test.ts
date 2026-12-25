import { describe, expect, it } from "vitest";
import {
	buildMonotoneSmoothPath,
	buildSnapshotGraphModel,
	DEFAULT_SNAPSHOT_TOTALS,
	findNearestPoint,
	selectZoomWindowFromBrush,
	SNAPSHOT_METRICS,
} from "./snapshotGraph";
import type { SaveSnapshot } from "./types";

function makeSnap(
	id: string,
	timestamp: number,
	overrides: Partial<SaveSnapshot["summary"]> = {},
): SaveSnapshot {
	return {
		id,
		name: id,
		timestamp,
		importedAt: timestamp,
		rawText: "AT1:stub",
		summary: {
			completionPercent: 10,
			sumSkillLevels: 100,
			conqueredLocations: 5,
			gold: 1000,
			ownedDistinctItems: 20,
			totalItemUnits: 100,
			activeGameMode: "standard",
			gameVersion: "3.2.6",
			...overrides,
		},
	};
}

describe("buildSnapshotGraphModel", () => {
	it("returns null when fewer than 2 snapshots exist", () => {
		expect(buildSnapshotGraphModel([])).toBeNull();
		expect(buildSnapshotGraphModel([makeSnap("s1", 1000)])).toBeNull();
	});

	it("orders snapshots chronologically and spaces xRatio proportionally to timestamps", () => {
		const s3 = makeSnap("s3", 10_000, { conqueredLocations: 32 });
		const s2 = makeSnap("s2", 2_500, { conqueredLocations: 16 });
		const s1 = makeSnap("s1", 0, { conqueredLocations: 8 });

		const model = buildSnapshotGraphModel([s3, s2, s1]);
		expect(model).not.toBeNull();
		expect(model!.points.map((p) => p.snapshot.id)).toEqual(["s1", "s2", "s3"]);
		expect(model!.points[0].xRatio).toBeCloseTo(0, 6);
		expect(model!.points[1].xRatio).toBeCloseTo(0.25, 6);
		expect(model!.points[2].xRatio).toBeCloseTo(1, 6);
		expect(model!.isZoomed).toBe(false);
	});

	it("plots absolute 0-100% completion percentages instead of stretching the max snapshot to 100%", () => {
		const s1 = makeSnap("s1", 0, {
			completionPercent: 21.4,
			sumSkillLevels: 260,
			conqueredLocations: 16,
			ownedDistinctItems: 100,
		});
		const s2 = makeSnap("s2", 1000, {
			completionPercent: 46.5,
			sumSkillLevels: 650,
			conqueredLocations: 32,
			ownedDistinctItems: 200,
		});

		const model = buildSnapshotGraphModel([s2, s1], {
			maxSkillLevels: 1300,
			totalLocations: 64,
			totalItems: 400,
		})!;

		expect(model.points[0].percent.completion).toBeCloseTo(21.4, 4);
		expect(model.points[1].percent.completion).toBeCloseTo(46.5, 4);
		expect(model.points[0].percent.skills).toBeCloseTo(20, 4);
		expect(model.points[1].percent.skills).toBeCloseTo(50, 4);
		expect(model.points[0].percent.locations).toBeCloseTo(25, 4);
		expect(model.points[1].percent.locations).toBeCloseTo(50, 4);
		expect(model.points[0].percent.items).toBeCloseTo(25, 4);
		expect(model.points[1].percent.items).toBeCloseTo(50, 4);

		expect(model.seriesStats.completion).toEqual({
			first: 21.4,
			last: 46.5,
			overallDelta: 25.1,
		});
		expect(model.points[0].prevDelta).toBeNull();
		expect(model.points[1].prevDelta?.locations).toBe(16);
	});

	it("zooms into a brushed sub-window, rescales xRatio across the zoomed cluster, and updates first->last stats", () => {
		// 3 clustered early saves + 1 far-later save
		const s1 = makeSnap("s1", 0, { completionPercent: 10, conqueredLocations: 5 });
		const s2 = makeSnap("s2", 500, { completionPercent: 15, conqueredLocations: 8 });
		const s3 = makeSnap("s3", 1_000, { completionPercent: 20, conqueredLocations: 12 });
		const s4 = makeSnap("s4", 100_000, { completionPercent: 50, conqueredLocations: 35 });

		const full = buildSnapshotGraphModel([s1, s2, s3, s4], DEFAULT_SNAPSHOT_TOTALS)!;
		// Brush over the early cluster [0, 0.05]
		const sel = selectZoomWindowFromBrush(full.points, 0, 0.05);
		expect(sel).toEqual({ window: { minTs: 0, maxTs: 1_000 }, count: 3 });

		const zoomed = buildSnapshotGraphModel(
			[s1, s2, s3, s4],
			DEFAULT_SNAPSHOT_TOTALS,
			sel!.window,
		)!;
		expect(zoomed.isZoomed).toBe(true);
		expect(zoomed.points.map((p) => p.snapshot.id)).toEqual(["s1", "s2", "s3"]);
		expect(zoomed.allPoints).toHaveLength(4);
		// Re-scaled xRatio fills [0, 1] across the zoomed cluster!
		expect(zoomed.points[0].xRatio).toBeCloseTo(0, 6);
		expect(zoomed.points[1].xRatio).toBeCloseTo(0.5, 6);
		expect(zoomed.points[2].xRatio).toBeCloseTo(1, 6);
		// Legend stats reflect only the zoomed window
		expect(zoomed.seriesStats.locations).toEqual({ first: 5, last: 12, overallDelta: 7 });

		// Brushing an empty gap with < 2 points returns null
		expect(selectZoomWindowFromBrush(full.points, 0.3, 0.7)).toBeNull();
	});

	it("spreads snapshots evenly when all timestamps are identical", () => {
		const s1 = makeSnap("s1", 5000);
		const s2 = makeSnap("s2", 5000);
		const s3 = makeSnap("s3", 5000);

		const model = buildSnapshotGraphModel([s1, s2, s3])!;
		expect(model.points.map((p) => p.xRatio)).toEqual([0, 0.5, 1]);
	});

	it("builds monotone cubic SVG paths without overshooting plot bounds", () => {
		expect(buildMonotoneSmoothPath([])).toBe("");
		expect(buildMonotoneSmoothPath([{ x: 10, y: 20 }])).toBe("M 10 20");
		expect(
			buildMonotoneSmoothPath([
				{ x: 0, y: 100 },
				{ x: 100, y: 50 },
			]),
		).toBe("M 0 100 L 100 50");

		const d = buildMonotoneSmoothPath(
			[
				{ x: 0, y: 100 },
				{ x: 30, y: 100 },
				{ x: 60, y: 20 },
				{ x: 100, y: 20 },
			],
			10,
			100,
		);
		expect(d.startsWith("M 0 100 C ")).toBe(true);
		const cMatches = [
			...d.matchAll(/C ([\d.-]+) ([\d.-]+), ([\d.-]+) ([\d.-]+), ([\d.-]+) ([\d.-]+)/g),
		];
		expect(cMatches).toHaveLength(3);
		for (const m of cMatches) {
			expect(Number(m[2])).toBeGreaterThanOrEqual(10);
			expect(Number(m[2])).toBeLessThanOrEqual(100);
			expect(Number(m[4])).toBeGreaterThanOrEqual(10);
			expect(Number(m[4])).toBeLessThanOrEqual(100);
		}
	});

	it("finds the nearest point by xRatio and excludes gold from progression metrics", () => {
		const model = buildSnapshotGraphModel([
			makeSnap("s1", 0),
			makeSnap("s2", 2000),
			makeSnap("s3", 10000),
		])!;
		expect(findNearestPoint(model.points, 0.05)?.index).toBe(0);
		expect(findNearestPoint(model.points, 0.25)?.index).toBe(1);
		expect(findNearestPoint(model.points, 0.85)?.index).toBe(2);
		expect(SNAPSHOT_METRICS.map((m) => m.key)).toEqual([
			"completion",
			"skills",
			"locations",
			"items",
		]);
	});
});
