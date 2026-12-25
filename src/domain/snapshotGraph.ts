import type { SaveSnapshot, SaveSnapshotSummary } from "./types";

export type SnapshotMetricKey = "completion" | "skills" | "locations" | "items";

export interface SnapshotScaleTotals {
	maxSkillLevels: number;
	totalLocations: number;
	totalItems: number;
}

export interface SnapshotTimeWindow {
	minTs: number;
	maxTs: number;
}

export const DEFAULT_SNAPSHOT_TOTALS: SnapshotScaleTotals = {
	maxSkillLevels: 1300,
	totalLocations: 64,
	totalItems: 405,
};

export interface SnapshotMetricDef {
	key: SnapshotMetricKey;
	label: string;
	shortLabel: string;
	color: string;
	extract: (summary: SaveSnapshotSummary) => number;
	toPercent: (summary: SaveSnapshotSummary, totals: SnapshotScaleTotals) => number;
	formatCompact: (value: number) => string;
	formatTooltipValue: (summary: SaveSnapshotSummary, totals: SnapshotScaleTotals) => string;
	formatDelta: (delta: number) => string;
}

export interface SnapshotGraphPoint {
	snapshot: SaveSnapshot;
	index: number;
	/** Horizontal position relative to the active view window (in [0, 1] when inside the window). */
	xRatio: number;
	/** True when this point lies inside the active view window. */
	inWindow: boolean;
	/** Absolute completion percentage in [0, 100] per metric. */
	percent: Record<SnapshotMetricKey, number>;
	/** Raw numeric value per metric. */
	raw: Record<SnapshotMetricKey, number>;
	/** Signed delta vs. the immediately preceding snapshot (null for the earliest snapshot). */
	prevDelta: Record<SnapshotMetricKey, number> | null;
}

export interface SnapshotSeriesStats {
	first: number;
	last: number;
	overallDelta: number;
}

export interface SnapshotTimeTick {
	xRatio: number;
	timestamp: number;
	label: string;
}

export interface SnapshotGraphModel {
	/** All snapshots in chronological order (used to render clipped continuous curves). */
	allPoints: SnapshotGraphPoint[];
	/** Snapshots currently inside the active (or zoomed) time window. */
	points: SnapshotGraphPoint[];
	totals: SnapshotScaleTotals;
	seriesStats: Record<SnapshotMetricKey, SnapshotSeriesStats>;
	minTimestamp: number;
	maxTimestamp: number;
	viewMinTimestamp: number;
	viewMaxTimestamp: number;
	isZoomed: boolean;
	timeTicks: SnapshotTimeTick[];
	rangeLabel: string;
}

function clampPct(pct: number): number {
	return Math.max(0, Math.min(100, pct));
}

export function formatSignedNumber(val: number, decimals = 0): string {
	const rounded = decimals > 0 ? Number(val.toFixed(decimals)) : Math.round(val);
	if (rounded > 0) {
		return `+${decimals > 0 ? rounded.toFixed(decimals) : rounded.toLocaleString()}`;
	}
	if (rounded < 0) {
		return decimals > 0 ? rounded.toFixed(decimals) : rounded.toLocaleString();
	}
	return "0";
}

export const SNAPSHOT_METRICS: readonly SnapshotMetricDef[] = [
	{
		key: "completion",
		label: "Completion %",
		shortLabel: "Completion",
		color: "#f5b942",
		extract: (s) => s.completionPercent,
		toPercent: (s) => clampPct(s.completionPercent),
		formatCompact: (v) => `${v.toFixed(1)}%`,
		formatTooltipValue: (s) => `${s.completionPercent.toFixed(2)}%`,
		formatDelta: (d) => `${formatSignedNumber(d, 2)}%`,
	},
	{
		key: "skills",
		label: "Skill Levels Σ",
		shortLabel: "Skills",
		color: "#818cf8",
		extract: (s) => s.sumSkillLevels,
		toPercent: (s, t) => clampPct((s.sumSkillLevels / Math.max(1, t.maxSkillLevels)) * 100),
		formatCompact: (v) => Math.round(v).toLocaleString(),
		formatTooltipValue: (s, t) =>
			`${s.sumSkillLevels.toLocaleString()}/${t.maxSkillLevels.toLocaleString()}`,
		formatDelta: (d) => formatSignedNumber(d),
	},
	{
		key: "locations",
		label: "Locations",
		shortLabel: "Locations",
		color: "#34d399",
		extract: (s) => s.conqueredLocations,
		toPercent: (s, t) => clampPct((s.conqueredLocations / Math.max(1, t.totalLocations)) * 100),
		formatCompact: (v) => Math.round(v).toLocaleString(),
		formatTooltipValue: (s, t) =>
			`${s.conqueredLocations.toLocaleString()}/${t.totalLocations.toLocaleString()}`,
		formatDelta: (d) => formatSignedNumber(d),
	},
	{
		key: "items",
		label: "Owned Items",
		shortLabel: "Items",
		color: "#38bdf8",
		extract: (s) => s.ownedDistinctItems,
		toPercent: (s, t) => clampPct((s.ownedDistinctItems / Math.max(1, t.totalItems)) * 100),
		formatCompact: (v) => Math.round(v).toLocaleString(),
		formatTooltipValue: (s, t) =>
			`${s.ownedDistinctItems.toLocaleString()}/${t.totalItems.toLocaleString()}`,
		formatDelta: (d) => formatSignedNumber(d),
	},
] as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad2(n: number): string {
	return String(n).padStart(2, "0");
}

export function formatTimeTickLabel(timestamp: number, spanMs: number): string {
	const d = new Date(timestamp);
	const hourMin = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
	const monthDay = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
	if (spanMs < 10 * 60 * 1000) {
		return `${hourMin}:${pad2(d.getSeconds())}`;
	}
	if (spanMs < 36 * 60 * 60 * 1000) {
		return hourMin;
	}
	return monthDay;
}

export function formatSnapshotTimestamp(timestamp: number): string {
	const d = new Date(timestamp);
	return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function formatDateRangeLabel(minTs: number, maxTs: number): string {
	const a = new Date(minTs);
	const b = new Date(maxTs);
	const aLabel = `${MONTHS[a.getMonth()]} ${a.getDate()}`;
	const bLabel = `${MONTHS[b.getMonth()]} ${b.getDate()}`;
	if (aLabel === bLabel) {
		return `${aLabel} · ${pad2(a.getHours())}:${pad2(a.getMinutes())} – ${pad2(b.getHours())}:${pad2(b.getMinutes())}`;
	}
	return `${aLabel} – ${bLabel}`;
}

/**
 * Selects all points falling within a brushed normalized X ratio range [minRatio, maxRatio],
 * applying a small edge tolerance so dragging directly onto dots cleanly includes them.
 */
export function selectZoomWindowFromBrush(
	visiblePoints: readonly SnapshotGraphPoint[],
	startRatio: number,
	endRatio: number,
	edgeTolerance = 0.015,
): { window: SnapshotTimeWindow; count: number } | null {
	const lo = Math.min(startRatio, endRatio) - edgeTolerance;
	const hi = Math.max(startRatio, endRatio) + edgeTolerance;
	const inside = visiblePoints.filter((p) => p.xRatio >= lo && p.xRatio <= hi);
	if (inside.length < 2) return null;
	const minTs = inside[0].snapshot.timestamp;
	const maxTs = inside[inside.length - 1].snapshot.timestamp;
	return {
		window: { minTs, maxTs },
		count: inside.length,
	};
}

/**
 * Builds a chronological, time-proportional, absolute 0–100% multi-series graph model
 * from all stored Save Snapshots, optionally zoomed into a sub-window of timestamps.
 */
export function buildSnapshotGraphModel(
	snapshots: readonly SaveSnapshot[],
	totals: SnapshotScaleTotals = DEFAULT_SNAPSHOT_TOTALS,
	zoomWindow: SnapshotTimeWindow | null = null,
): SnapshotGraphModel | null {
	if (snapshots.length < 2) return null;

	const ordered = [...snapshots].sort(
		(a, b) => a.timestamp - b.timestamp || a.importedAt - b.importedAt,
	);

	const minTimestamp = ordered[0].timestamp;
	const maxTimestamp = ordered[ordered.length - 1].timestamp;

	let isZoomed = false;
	let viewMinTimestamp = minTimestamp;
	let viewMaxTimestamp = maxTimestamp;

	if (zoomWindow) {
		const inRange = ordered.filter(
			(s) => s.timestamp >= zoomWindow.minTs && s.timestamp <= zoomWindow.maxTs,
		);
		if (inRange.length >= 2) {
			viewMinTimestamp = inRange[0].timestamp;
			viewMaxTimestamp = inRange[inRange.length - 1].timestamp;
			isZoomed =
				viewMinTimestamp > minTimestamp ||
				viewMaxTimestamp < maxTimestamp ||
				inRange.length < ordered.length;
		}
	}

	const viewSpanMs = viewMaxTimestamp - viewMinTimestamp;

	// Determine visible subset indices for identical-timestamp fallback spacing
	const inWindowIndices: number[] = [];
	for (let i = 0; i < ordered.length; i++) {
		const ts = ordered[i].timestamp;
		if (ts >= viewMinTimestamp && ts <= viewMaxTimestamp) {
			inWindowIndices.push(i);
		}
	}

	const allPoints: SnapshotGraphPoint[] = ordered.map((snapshot, index) => {
		const inWindow =
			snapshot.timestamp >= viewMinTimestamp && snapshot.timestamp <= viewMaxTimestamp;
		let xRatio: number;
		if (viewSpanMs > 0) {
			xRatio = (snapshot.timestamp - viewMinTimestamp) / viewSpanMs;
		} else {
			const posInWindow = inWindowIndices.indexOf(index);
			if (posInWindow >= 0) {
				xRatio =
					inWindowIndices.length > 1 ? posInWindow / (inWindowIndices.length - 1) : 0.5;
			} else {
				xRatio = snapshot.timestamp < viewMinTimestamp ? -1 : 2;
			}
		}

		const raw = {} as Record<SnapshotMetricKey, number>;
		const percent = {} as Record<SnapshotMetricKey, number>;
		const prev = index > 0 ? ordered[index - 1] : null;
		const prevDelta = prev ? ({} as Record<SnapshotMetricKey, number>) : null;

		for (const metric of SNAPSHOT_METRICS) {
			const val = metric.extract(snapshot.summary);
			raw[metric.key] = val;
			percent[metric.key] = metric.toPercent(snapshot.summary, totals);
			if (prev && prevDelta) {
				const prevVal = metric.extract(prev.summary);
				prevDelta[metric.key] =
					metric.key === "completion"
						? Number((val - prevVal).toFixed(2))
						: val - prevVal;
			}
		}

		return {
			snapshot,
			index,
			xRatio,
			inWindow,
			percent,
			raw,
			prevDelta,
		};
	});

	const points = allPoints.filter((p) => p.inWindow);
	const firstSnap = points[0].snapshot;
	const lastSnap = points[points.length - 1].snapshot;

	const seriesStats = {} as Record<SnapshotMetricKey, SnapshotSeriesStats>;
	for (const metric of SNAPSHOT_METRICS) {
		const first = metric.extract(firstSnap.summary);
		const last = metric.extract(lastSnap.summary);
		seriesStats[metric.key] = {
			first,
			last,
			overallDelta:
				metric.key === "completion" ? Number((last - first).toFixed(2)) : last - first,
		};
	}

	const tickRatios = viewSpanMs > 0 ? [0, 1 / 3, 2 / 3, 1] : [0, 1];
	const timeTicks: SnapshotTimeTick[] = tickRatios.map((r) => {
		const ts = Math.round(viewMinTimestamp + r * viewSpanMs);
		return {
			xRatio: r,
			timestamp: ts,
			label: formatTimeTickLabel(ts, viewSpanMs),
		};
	});

	return {
		allPoints,
		points,
		totals,
		seriesStats,
		minTimestamp,
		maxTimestamp,
		viewMinTimestamp,
		viewMaxTimestamp,
		isZoomed,
		timeTicks,
		rangeLabel: formatDateRangeLabel(viewMinTimestamp, viewMaxTimestamp),
	};
}

/**
 * Generates an SVG path string using Fritsch–Carlson monotone cubic Hermite interpolation,
 * producing smooth curves between points without overshooting local extrema or [minY, maxY].
 */
export function buildMonotoneSmoothPath(
	coords: readonly { x: number; y: number }[],
	minY?: number,
	maxY?: number,
): string {
	const n = coords.length;
	if (n === 0) return "";
	const fmt = (v: number) => Number(v.toFixed(2));
	if (n === 1) return `M ${fmt(coords[0].x)} ${fmt(coords[0].y)}`;
	if (n === 2) {
		return `M ${fmt(coords[0].x)} ${fmt(coords[0].y)} L ${fmt(coords[1].x)} ${fmt(coords[1].y)}`;
	}

	const dx: number[] = new Array(n - 1);
	const slopes: number[] = new Array(n - 1);
	for (let i = 0; i < n - 1; i++) {
		const deltaX = coords[i + 1].x - coords[i].x;
		dx[i] = deltaX;
		slopes[i] = deltaX > 0 ? (coords[i + 1].y - coords[i].y) / deltaX : 0;
	}

	const tangents: number[] = new Array(n);
	tangents[0] = slopes[0];
	tangents[n - 1] = slopes[n - 2];
	for (let i = 1; i < n - 1; i++) {
		if (slopes[i - 1] * slopes[i] <= 0) {
			tangents[i] = 0;
		} else {
			tangents[i] = (slopes[i - 1] + slopes[i]) / 2;
		}
	}

	// Fritsch–Carlson monotonicity enforcement
	for (let i = 0; i < n - 1; i++) {
		const m = slopes[i];
		if (m === 0) {
			tangents[i] = 0;
			tangents[i + 1] = 0;
			continue;
		}
		const a = tangents[i] / m;
		const b = tangents[i + 1] / m;
		const magSq = a * a + b * b;
		if (magSq > 9) {
			const tau = 3 / Math.sqrt(magSq);
			tangents[i] = tau * a * m;
			tangents[i + 1] = tau * b * m;
		}
	}

	const clampY = (y: number) => {
		let v = y;
		if (minY !== undefined && v < minY) v = minY;
		if (maxY !== undefined && v > maxY) v = maxY;
		return v;
	};

	const parts: string[] = [`M ${fmt(coords[0].x)} ${fmt(coords[0].y)}`];
	for (let i = 0; i < n - 1; i++) {
		const stepX = dx[i];
		if (stepX <= 0) {
			parts.push(`L ${fmt(coords[i + 1].x)} ${fmt(coords[i + 1].y)}`);
			continue;
		}
		const third = stepX / 3;
		const c1x = coords[i].x + third;
		const c1y = clampY(coords[i].y + tangents[i] * third);
		const c2x = coords[i + 1].x - third;
		const c2y = clampY(coords[i + 1].y - tangents[i + 1] * third);
		parts.push(
			`C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(coords[i + 1].x)} ${fmt(coords[i + 1].y)}`,
		);
	}

	return parts.join(" ");
}

/**
 * Returns the snapshot point closest to a given normalized X ratio in [0, 1].
 */
export function findNearestPoint(
	points: readonly SnapshotGraphPoint[],
	xRatio: number,
): SnapshotGraphPoint | null {
	if (points.length === 0) return null;
	let best = points[0];
	let bestDist = Math.abs(points[0].xRatio - xRatio);
	for (let i = 1; i < points.length; i++) {
		const dist = Math.abs(points[i].xRatio - xRatio);
		if (dist <= bestDist) {
			bestDist = dist;
			best = points[i];
		}
	}
	return best;
}
