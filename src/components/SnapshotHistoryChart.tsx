import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";
import {
	buildMonotoneSmoothPath,
	buildSnapshotGraphModel,
	findNearestPoint,
	formatSnapshotTimestamp,
	selectZoomWindowFromBrush,
	SNAPSHOT_METRICS,
	type SnapshotMetricKey,
	type SnapshotScaleTotals,
	type SnapshotTimeWindow,
} from "../domain/snapshotGraph";
import type { SaveSnapshot } from "../domain/types";
import { Icon } from "./Icons";

const VIEW_W = 540;
const VIEW_H = 176;
const PAD_LEFT = 36;
const PAD_RIGHT = 14;
const PAD_TOP = 12;
const PAD_BOTTOM = 24;
const PLOT_W = VIEW_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = VIEW_H - PAD_TOP - PAD_BOTTOM;
const DRAG_THRESHOLD_PX = 6;

const Y_TICKS = [100, 75, 50, 25, 0] as const;

function xForRatio(ratio: number): number {
	return PAD_LEFT + ratio * PLOT_W;
}

function yForPct(pct: number): number {
	return PAD_TOP + (1 - pct / 100) * PLOT_H;
}

interface DragState {
	startRatio: number;
	currentRatio: number;
	startClientX: number;
	active: boolean;
}

export function SnapshotHistoryChart(props: {
	snapshots: readonly SaveSnapshot[];
	activeSnapshotId: string | null;
	totals: SnapshotScaleTotals;
}) {
	const clipId = `snapshot-plot-clip-${createUniqueId()}`;
	const [enabled, setEnabled] = createSignal<Record<SnapshotMetricKey, boolean>>({
		completion: true,
		skills: true,
		locations: true,
		items: true,
	});
	const [zoomWindow, setZoomWindow] = createSignal<SnapshotTimeWindow | null>(null);
	const [drag, setDrag] = createSignal<DragState | null>(null);
	const [hoveredIndex, setHoveredIndex] = createSignal<number | null>(null);
	const [pinnedIndex, setPinnedIndex] = createSignal<number | null>(null);

	const model = createMemo(() =>
		buildSnapshotGraphModel(props.snapshots, props.totals, zoomWindow()),
	);

	const visibleMetrics = createMemo(() => {
		const map = enabled();
		return SNAPSHOT_METRICS.filter((m) => map[m.key]);
	});

	const isBrushing = () => drag()?.active === true;

	const brushPreview = createMemo(() => {
		const d = drag();
		const m = model();
		if (!d || !d.active || !m) return null;
		const lo = Math.min(d.startRatio, d.currentRatio);
		const hi = Math.max(d.startRatio, d.currentRatio);
		const selection = selectZoomWindowFromBrush(m.points, lo, hi);
		return {
			x: xForRatio(lo),
			width: Math.max(2, xForRatio(hi) - xForRatio(lo)),
			count: selection?.count ?? 0,
			valid: selection !== null,
		};
	});

	const inspectedPoint = createMemo(() => {
		if (isBrushing()) return null;
		const m = model();
		if (!m) return null;
		const idx = hoveredIndex() ?? pinnedIndex();
		if (idx === null) return null;
		return m.points.find((p) => p.index === idx) ?? null;
	});

	const activePoint = createMemo(() => {
		const m = model();
		if (!m || !props.activeSnapshotId) return null;
		return m.points.find((p) => p.snapshot.id === props.activeSnapshotId) ?? null;
	});

	const toggleMetric = (key: SnapshotMetricKey) => {
		setEnabled((prev) => ({ ...prev, [key]: !prev[key] }));
	};

	const resetZoom = () => {
		setZoomWindow(null);
		setDrag(null);
		setHoveredIndex(null);
		setPinnedIndex(null);
	};

	const computeXRatioFromPointer = (
		event: PointerEvent & { currentTarget: SVGSVGElement },
	): number | null => {
		const svg = event.currentTarget;
		const ctm = svg.getScreenCTM();
		let svgX: number;
		if (ctm) {
			const pt = svg.createSVGPoint();
			pt.x = event.clientX;
			pt.y = event.clientY;
			svgX = pt.matrixTransform(ctm.inverse()).x;
		} else {
			const rect = svg.getBoundingClientRect();
			if (rect.width <= 0) return null;
			svgX = ((event.clientX - rect.left) / rect.width) * VIEW_W;
		}
		return Math.max(0, Math.min(1, (svgX - PAD_LEFT) / PLOT_W));
	};

	const handlePointerDown = (event: PointerEvent & { currentTarget: SVGSVGElement }) => {
		if (event.button !== 0) return;
		const m = model();
		if (!m) return;
		const ratio = computeXRatioFromPointer(event);
		if (ratio === null) return;
		try {
			event.currentTarget.setPointerCapture(event.pointerId);
		} catch {
			// Synthetic pointer events in tests may not support pointer capture
		}
		setDrag({
			startRatio: ratio,
			currentRatio: ratio,
			startClientX: event.clientX,
			active: false,
		});
	};

	const handlePointerMove = (event: PointerEvent & { currentTarget: SVGSVGElement }) => {
		const m = model();
		if (!m) return;
		const ratio = computeXRatioFromPointer(event);
		if (ratio === null) return;

		const d = drag();
		if (d) {
			const active =
				d.active || Math.abs(event.clientX - d.startClientX) >= DRAG_THRESHOLD_PX;
			setDrag({ ...d, currentRatio: ratio, active });
			if (active) {
				setHoveredIndex(null);
			}
			return;
		}

		const nearest = findNearestPoint(m.points, ratio);
		setHoveredIndex(nearest ? nearest.index : null);
	};

	const handlePointerUp = (event: PointerEvent & { currentTarget: SVGSVGElement }) => {
		const d = drag();
		const m = model();
		setDrag(null);
		try {
			if (event.currentTarget.hasPointerCapture(event.pointerId)) {
				event.currentTarget.releasePointerCapture(event.pointerId);
			}
		} catch {
			// Ignore capture release errors on synthetic events
		}
		if (!d || !m) return;

		if (d.active) {
			const endRatio = computeXRatioFromPointer(event) ?? d.currentRatio;
			const selection = selectZoomWindowFromBrush(m.points, d.startRatio, endRatio);
			if (selection) {
				setZoomWindow(selection.window);
				setPinnedIndex(null);
				setHoveredIndex(null);
			}
		} else {
			const nearest = findNearestPoint(m.points, d.startRatio);
			if (nearest) {
				setPinnedIndex((cur) => (cur === nearest.index ? null : nearest.index));
			}
		}
	};

	const handlePointerCancel = () => {
		setDrag(null);
	};

	const handlePointerLeave = () => {
		if (!drag()) {
			setHoveredIndex(null);
		}
	};

	const handleDoubleClick = () => {
		if (model()?.isZoomed) {
			resetZoom();
		}
	};

	return (
		<div
			data-testid="snapshot-diff-card"
			class="flex flex-col rounded-xl border border-slate-800 bg-[#0c1220]/95 p-4"
		>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-300 uppercase">
					<Icon name="history" class="h-3.5 w-3.5 text-sky-400" />
					<span>Snapshot Progress</span>
					<Show when={model()}>
						{(graph) => (
							<span
								data-testid="snapshot-visible-count"
								class="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] font-normal text-slate-400 normal-case tabular-nums"
							>
								{graph().isZoomed
									? `${graph().points.length}/${graph().allPoints.length} saves`
									: `${graph().allPoints.length} saves`}
							</span>
						)}
					</Show>
				</h2>
				<Show when={model()}>
					{(graph) => (
						<div class="flex items-center gap-2">
							<span class="font-mono text-[10px] text-slate-500 tabular-nums">
								{graph().rangeLabel}
							</span>
							<Show
								when={graph().isZoomed}
								fallback={
									<span class="hidden text-[10px] text-slate-600 sm:inline">
										· Drag to zoom
									</span>
								}
							>
								<button
									type="button"
									data-testid="snapshot-reset-zoom"
									onClick={resetZoom}
									class="cursor-pointer rounded border border-sky-400/35 bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-medium text-sky-200 transition hover:bg-sky-500/22 focus-visible:ring-1 focus-visible:ring-sky-400/60 focus-visible:outline-none"
								>
									Reset Zoom
								</button>
							</Show>
						</div>
					)}
				</Show>
			</div>

			<Show
				when={model()}
				fallback={
					<div class="mt-6 rounded-lg border border-slate-800/80 bg-slate-900/40 p-4 text-center text-xs text-slate-400">
						Import a second save export later to chart progression across Completion %,
						Skill Levels, Conquered Locations, and Owned Items.
					</div>
				}
			>
				{(graph) => (
					<div class="mt-2.5 flex flex-1 flex-col justify-between gap-2.5">
						{/* Interactive SVG Multi-Line Chart (Absolute 0–100%, Drag-to-Zoom) */}
						<div class="relative rounded-lg border border-slate-800/80 bg-slate-950/60 px-1.5 pt-1.5 pb-1">
							<svg
								data-testid="snapshot-history-chart"
								viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
								role="img"
								aria-label="Progression chart from 0% to 100% across save snapshots. Drag horizontally to zoom into a time range."
								class="block h-40 w-full cursor-crosshair touch-none select-none sm:h-44"
								onPointerDown={handlePointerDown}
								onPointerMove={handlePointerMove}
								onPointerUp={handlePointerUp}
								onPointerCancel={handlePointerCancel}
								onPointerLeave={handlePointerLeave}
								onDblClick={handleDoubleClick}
							>
								<defs>
									<clipPath id={clipId}>
										<rect
											x={PAD_LEFT - 2}
											y={PAD_TOP - 6}
											width={PLOT_W + 4}
											height={PLOT_H + 12}
										/>
									</clipPath>
								</defs>

								{/* Horizontal Y-Axis Gridlines & Labels (0%, 25%, 50%, 75%, 100%) */}
								<For each={Y_TICKS}>
									{(pct) => {
										const y = yForPct(pct);
										const showLabel = pct === 0 || pct === 50 || pct === 100;
										return (
											<g>
												<line
													x1={PAD_LEFT}
													y1={y}
													x2={VIEW_W - PAD_RIGHT}
													y2={y}
													stroke="#1e293b"
													stroke-opacity={showLabel ? 1 : 0.5}
													stroke-width="1"
													stroke-dasharray={pct === 0 ? undefined : "3 3"}
												/>
												<Show when={showLabel}>
													<text
														x={PAD_LEFT - 6}
														y={y + 3}
														text-anchor="end"
														fill="#64748b"
														font-size="9"
														class="font-mono tabular-nums"
													>
														{pct}%
													</text>
												</Show>
											</g>
										);
									}}
								</For>

								{/* Active Snapshot Reference Line */}
								<Show when={activePoint()}>
									{(active) => (
										<line
											x1={xForRatio(active().xRatio)}
											y1={PAD_TOP}
											x2={xForRatio(active().xRatio)}
											y2={PAD_TOP + PLOT_H}
											stroke="#10b981"
											stroke-opacity="0.35"
											stroke-width="1"
											stroke-dasharray="2 3"
										/>
									)}
								</Show>

								{/* Inspected / Hovered Crosshair */}
								<Show when={inspectedPoint()}>
									{(pt) => (
										<line
											x1={xForRatio(pt().xRatio)}
											y1={PAD_TOP}
											x2={xForRatio(pt().xRatio)}
											y2={PAD_TOP + PLOT_H}
											stroke="#94a3b8"
											stroke-opacity="0.45"
											stroke-width="1"
										/>
									)}
								</Show>

								{/* Smooth Monotone Cubic Metric Curves & Visible Nodes */}
								<For each={visibleMetrics()}>
									{(metric) => {
										const smoothPath = createMemo(() =>
											buildMonotoneSmoothPath(
												graph().allPoints.map((p) => ({
													x: xForRatio(p.xRatio),
													y: yForPct(p.percent[metric.key]),
												})),
												PAD_TOP,
												PAD_TOP + PLOT_H,
											),
										);

										return (
											<g data-testid={`snapshot-series-${metric.key}`}>
												<path
													data-testid={`snapshot-line-${metric.key}`}
													clip-path={`url(#${clipId})`}
													fill="none"
													stroke={metric.color}
													stroke-width="2"
													stroke-linecap="round"
													stroke-linejoin="round"
													d={smoothPath()}
												/>
												<For each={graph().points}>
													{(pt) => {
														const isInspected = () =>
															inspectedPoint()?.index === pt.index;
														const isActive = () =>
															pt.snapshot.id ===
															props.activeSnapshotId;
														const cx = xForRatio(pt.xRatio);
														const cy = yForPct(pt.percent[metric.key]);

														return (
															<circle
																cx={cx}
																cy={cy}
																r={
																	isInspected()
																		? 4.25
																		: isActive()
																			? 3.25
																			: 2.25
																}
																fill={
																	isInspected()
																		? metric.color
																		: "#0c1220"
																}
																stroke={
																	isInspected()
																		? "#f8fafc"
																		: metric.color
																}
																stroke-width={
																	isInspected() ? 1.5 : 1.75
																}
															/>
														);
													}}
												</For>
											</g>
										);
									}}
								</For>

								{/* Drag-to-Zoom Selection Overlay */}
								<Show when={brushPreview()}>
									{(sel) => (
										<g data-testid="snapshot-brush-overlay">
											<rect
												x={sel().x}
												y={PAD_TOP}
												width={sel().width}
												height={PLOT_H}
												fill={
													sel().valid
														? "rgba(56, 189, 248, 0.16)"
														: "rgba(148, 163, 184, 0.1)"
												}
												stroke={sel().valid ? "#38bdf8" : "#64748b"}
												stroke-width="1"
												stroke-dasharray="3 2"
											/>
											<text
												x={sel().x + sel().width / 2}
												y={PAD_TOP + 12}
												text-anchor="middle"
												fill={sel().valid ? "#bae6fd" : "#94a3b8"}
												font-size="9"
												class="font-mono tabular-nums"
											>
												{sel().valid
													? `${sel().count} saves`
													: "Select 2+ saves"}
											</text>
										</g>
									)}
								</Show>

								{/* Keyboard-Focusable Snapshot Hit Targets */}
								<For each={graph().points}>
									{(pt) => {
										const cx = xForRatio(pt.xRatio);
										return (
											<rect
												data-testid={`snapshot-point-${pt.index}`}
												tabindex={0}
												role="button"
												aria-label={`Inspect ${pt.snapshot.name} (${formatSnapshotTimestamp(pt.snapshot.timestamp)})`}
												x={cx - 8}
												y={PAD_TOP}
												width={16}
												height={PLOT_H}
												fill="transparent"
												class="outline-none"
												onFocus={() => setHoveredIndex(pt.index)}
												onBlur={() => setHoveredIndex(null)}
												onKeyDown={(e) => {
													if (e.key === "Enter" || e.key === " ") {
														e.preventDefault();
														setPinnedIndex((cur) =>
															cur === pt.index ? null : pt.index,
														);
													} else if (e.key === "Escape") {
														if (graph().isZoomed) {
															resetZoom();
														} else {
															setPinnedIndex(null);
															setHoveredIndex(null);
														}
													}
												}}
											/>
										);
									}}
								</For>

								{/* Proportional Time X-Axis Labels */}
								<For each={graph().timeTicks}>
									{(tick, idx) => {
										const isFirst = idx() === 0;
										const isLast = idx() === graph().timeTicks.length - 1;
										return (
											<text
												x={xForRatio(tick.xRatio)}
												y={VIEW_H - 6}
												text-anchor={
													isFirst ? "start" : isLast ? "end" : "middle"
												}
												fill="#64748b"
												font-size="9"
												class="font-mono tabular-nums"
											>
												{tick.label}
											</text>
										);
									}}
								</For>
							</svg>

							{/* Empty State When All Lines Toggled Off */}
							<Show when={visibleMetrics().length === 0}>
								<div class="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-slate-400">
									Toggle a metric below to display its curve
								</div>
							</Show>

							{/* Floating Snapshot Inspector Tooltip */}
							<Show when={inspectedPoint()}>
								{(pt) => {
									const alignRight = () => pt().xRatio > 0.52;
									const isActive = () =>
										pt().snapshot.id === props.activeSnapshotId;
									const metricsToShow = () =>
										visibleMetrics().length > 0
											? visibleMetrics()
											: SNAPSHOT_METRICS;

									return (
										<div
											data-testid="snapshot-tooltip"
											class={[
												"pointer-events-none absolute top-2 z-10 w-56 max-w-[calc(100%-1rem)] rounded-lg border border-slate-700/90 bg-[#0b101b]/95 px-2.5 py-2 text-[11px] shadow-xl backdrop-blur-xs",
												alignRight() ? "left-2" : "right-2",
											].join(" ")}
										>
											<div class="flex items-center justify-between gap-1.5 border-b border-slate-800 pb-1">
												<span class="truncate font-medium text-slate-100">
													{pt().snapshot.name}
												</span>
												<Show when={isActive()}>
													<span class="shrink-0 rounded bg-emerald-500/20 px-1 py-0.25 text-[9px] font-semibold text-emerald-300">
														Active
													</span>
												</Show>
											</div>
											<div class="mt-0.5 flex items-center justify-between gap-2 font-mono text-[10px] text-slate-400 tabular-nums">
												<span>
													{formatSnapshotTimestamp(
														pt().snapshot.timestamp,
													)}
												</span>
												<span class="text-slate-500">
													{pt().prevDelta ? "Δ vs prev" : "Earliest"}
												</span>
											</div>
											<div class="mt-1.5 space-y-1">
												<For each={metricsToShow()}>
													{(metric) => {
														const prevDelta = () =>
															pt().prevDelta?.[metric.key] ?? null;
														return (
															<div class="flex items-center justify-between gap-2 font-mono text-[10px] tabular-nums">
																<span class="flex items-center gap-1.5 text-slate-300">
																	<span
																		class="h-2 w-2 shrink-0 rounded-full"
																		style={{
																			"background-color":
																				metric.color,
																		}}
																	/>
																	<span>{metric.shortLabel}</span>
																</span>
																<span class="text-right text-slate-100">
																	{metric.formatTooltipValue(
																		pt().snapshot.summary,
																		graph().totals,
																	)}
																	<Show
																		when={prevDelta() !== null}
																	>
																		{" "}
																		<span class="text-slate-400">
																			(
																			{metric.formatDelta(
																				prevDelta()!,
																			)}
																			)
																		</span>
																	</Show>
																</span>
															</div>
														);
													}}
												</For>
											</div>
										</div>
									);
								}}
							</Show>
						</div>

						{/* Interactive Legend Toggles with Clear First → Latest Progression */}
						<div class="flex flex-wrap gap-1.5">
							<For each={SNAPSHOT_METRICS}>
								{(metric) => {
									const isOn = () => enabled()[metric.key];
									const stats = () => graph().seriesStats[metric.key];

									return (
										<button
											type="button"
											data-testid={`snapshot-toggle-${metric.key}`}
											aria-pressed={isOn() ? "true" : "false"}
											title={`Toggle ${metric.label} curve (${metric.formatCompact(stats().first)} to ${metric.formatCompact(stats().last)})`}
											onClick={() => toggleMetric(metric.key)}
											class={[
												"inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
												isOn()
													? "border-slate-700/90 bg-slate-900/80 text-slate-200 hover:border-slate-600"
													: "border-slate-800/70 bg-slate-950/50 text-slate-500 opacity-60 hover:opacity-85",
											].join(" ")}
										>
											<span
												class="h-2 w-2 shrink-0 rounded-full"
												style={{
													"background-color": metric.color,
													opacity: isOn() ? 1 : 0.35,
												}}
											/>
											<span class={isOn() ? "font-medium" : "line-through"}>
												{metric.shortLabel}
											</span>
											<span
												data-testid={`diff-${metric.key}`}
												class="font-mono text-[10px] tabular-nums"
												style={{
													color: isOn() ? metric.color : undefined,
												}}
											>
												{metric.formatCompact(stats().first)} →{" "}
												{metric.formatCompact(stats().last)}
											</span>
										</button>
									);
								}}
							</For>
						</div>
					</div>
				)}
			</Show>
		</div>
	);
}
