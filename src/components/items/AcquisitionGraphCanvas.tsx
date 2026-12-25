import { useNavigate } from "@solidjs/router";
import { DirectedGraph } from "graphology";
import Sigma from "sigma";
import {
	type EdgePath,
	layerDashed,
	layerFill,
	layerPlain,
	sdfCircle,
} from "sigma/rendering";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import {
	type AcquisitionGraphNode,
	type AcquisitionGraphResult,
	type AcquisitionMetricMode,
	buildAcquisitionGraph,
	readAcquisitionMetricMode,
	writeAcquisitionMetricMode,
} from "../../domain/acquisitionGraph";
import { evaluateSkillBonusSummary } from "../../domain/bonusEngine";
import { SKILL_IDS } from "../../domain/ids";
import { getActiveTonicSummary } from "../../domain/locations";
import { hasSimulationOverrides } from "../../domain/simulationOverrides";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";
import { TonicPickerChip } from "../locations/TonicPickerChip";
import { CauldronPickerChip } from "../skills/ElixirCauldronPickers";
import { ToggleSwitch } from "../ui/ToggleSwitch";
import {
	CombatStagePickerChip,
	FlaskPickerChip,
	GlobalElixirPickerChip,
} from "./GraphSimulationPickers";

interface SigmaNodeAttrs {
	x: number;
	y: number;
	size: number;
	color: string;
}

interface SigmaEdgeAttrs {
	color: string;
	solidColor: string;
	size: number;
	path: string;
	dashSize: number;
	gapSize: number;
	isSecondary: boolean;
}

const SAVE_STATE_PILL: Record<
	AcquisitionGraphNode["saveState"],
	{ label: string; className: string } | null
> = {
	codex: null,
	owned: {
		label: "Owned",
		className: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
	},
	unowned: {
		label: "Unowned",
		className: "border-slate-700 bg-slate-800/80 text-slate-400",
	},
	unlocked: {
		label: "Unlocked",
		className: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
	},
	conquered: {
		label: "Conquered",
		className: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
	},
	accessible: {
		label: "Accessible",
		className: "border-amber-400/40 bg-amber-400/15 text-amber-200",
	},
	locked: {
		label: "Locked",
		className: "border-slate-700 bg-slate-800/90 text-slate-400",
	},
};

function computeHighlightedBranch(
	model: AcquisitionGraphResult,
	focusNodeId: string | null,
): { nodes: Set<string>; edges: Set<string> } | null {
	if (!focusNodeId || !model.nodeById.has(focusNodeId)) return null;

	const nodes = new Set<string>([focusNodeId]);
	const edges = new Set<string>();
	const focusNode = model.nodeById.get(focusNodeId)!;

	const outgoing = new Map<string, { edgeId: string; to: string }[]>();
	const incoming = new Map<string, { edgeId: string; from: string }[]>();
	for (const e of model.edges) {
		const outList = outgoing.get(e.source) ?? [];
		outList.push({ edgeId: e.id, to: e.target });
		outgoing.set(e.source, outList);

		const inList = incoming.get(e.target) ?? [];
		inList.push({ edgeId: e.id, from: e.source });
		incoming.set(e.target, inList);
	}

	if (focusNode.direction === "center") {
		for (const e of model.edges) {
			if (e.source === focusNodeId || e.target === focusNodeId) {
				edges.add(e.id);
				nodes.add(e.source);
				nodes.add(e.target);
			}
		}
		return { nodes, edges };
	}

	if (focusNode.direction === "upstream") {
		const queue = [focusNodeId];
		while (queue.length > 0) {
			const cur = queue.shift()!;
			for (const next of outgoing.get(cur) ?? []) {
				edges.add(next.edgeId);
				if (!nodes.has(next.to)) {
					nodes.add(next.to);
					const n = model.nodeById.get(next.to);
					if (n && n.direction === "upstream") queue.push(next.to);
				}
			}
		}
		for (const prev of incoming.get(focusNodeId) ?? []) {
			edges.add(prev.edgeId);
			nodes.add(prev.from);
		}
	} else {
		const queue = [focusNodeId];
		while (queue.length > 0) {
			const cur = queue.shift()!;
			for (const prev of incoming.get(cur) ?? []) {
				edges.add(prev.edgeId);
				if (!nodes.has(prev.from)) {
					nodes.add(prev.from);
					const n = model.nodeById.get(prev.from);
					if (n && n.direction === "downstream") queue.push(prev.from);
				}
			}
		}
		for (const next of outgoing.get(focusNodeId) ?? []) {
			edges.add(next.edgeId);
			nodes.add(next.to);
		}
	}

	return { nodes, edges };
}

function computeGraphBBox(model: AcquisitionGraphResult): {
	x: [number, number];
	y: [number, number];
} {
	if (model.nodes.length === 0) {
		return { x: [-520, 520], y: [-220, 220] };
	}
	let minX = Infinity;
	let maxX = -Infinity;
	let minY = Infinity;
	let maxY = -Infinity;
	for (const node of model.nodes) {
		if (node.x < minX) minX = node.x;
		if (node.x > maxX) maxX = node.x;
		if (node.y < minY) minY = node.y;
		if (node.y > maxY) maxY = node.y;
	}
	// Pad bounding box by card extents (world units == 1 CSS px at 1:1 scale)
	// and enforce a minimum span so tiny 2-node graphs stay near natural 1:1 scale
	const padX = 260;
	const padY = 40;
	const cx = (minX + maxX) / 2;
	const cy = (minY + maxY) / 2;
	const halfW = Math.max((maxX - minX) / 2 + padX, 520);
	const halfH = Math.max((maxY - minY) / 2 + padY, 220);
	return {
		x: [cx - halfW, cx + halfW],
		y: [cy - halfH, cy + halfH],
	};
}

/**
 * Custom Sigma v4 orthogonal bus EdgePath with exact uniform-radius circular quarter-arcs
 * and high segment resolution so 90° bends stay silky-smooth even when zoomed in closely.
 */
function createSmoothBusPath(): EdgePath {
	const glsl = /* glsl */ `
const float SB_HALF_PI = 1.5707963268;
const float SB_RADIUS_RATIO = 0.055;

float sb_cornerRadius(vec2 delta) {
  return min(abs(delta.x) * SB_RADIUS_RATIO, abs(delta.y) * 0.48);
}

float path_smoothBus_length(vec2 source, vec2 target) {
  vec2 delta = target - source;
  if (abs(delta.x) < 1e-5 || abs(delta.y) < 1e-5) {
    return max(length(delta), 1e-6);
  }
  float r = sb_cornerRadius(delta);
  float L1 = max(abs(delta.x) * 0.5 - r, 0.0);
  float L2 = max(abs(delta.y) - 2.0 * r, 0.0);
  float L3 = L1;
  float arc = SB_HALF_PI * r;
  return max(L1 + arc + L2 + arc + L3, 1e-6);
}

vec2 path_smoothBus_position(float t, vec2 source, vec2 target) {
  vec2 delta = target - source;
  if (abs(delta.x) < 1e-5 || abs(delta.y) < 1e-5) {
    return mix(source, target, t);
  }

  float r = sb_cornerRadius(delta);
  float sx = delta.x >= 0.0 ? 1.0 : -1.0;
  float sy = delta.y >= 0.0 ? 1.0 : -1.0;
  float midX = source.x + delta.x * 0.5;

  float L1 = max(abs(delta.x) * 0.5 - r, 0.0);
  float arc = SB_HALF_PI * r;
  float L2 = max(abs(delta.y) - 2.0 * r, 0.0);
  float L3 = L1;
  float totalLen = max(L1 + arc + L2 + arc + L3, 1e-6);

  float dist = t * totalLen;
  vec2 p1 = vec2(midX - sx * r, source.y);
  vec2 p2 = vec2(midX, source.y + sy * r);
  vec2 p3 = vec2(midX, target.y - sy * r);
  vec2 p4 = vec2(midX + sx * r, target.y);

  if (L1 > 1e-6 && dist <= L1) {
    return mix(source, p1, dist / L1);
  }
  dist -= L1;
  if (arc > 1e-6 && dist <= arc) {
    float ang = (dist / arc) * SB_HALF_PI;
    vec2 o1 = vec2(midX - sx * r, source.y + sy * r);
    return o1 + vec2(sx * r * sin(ang), -sy * r * cos(ang));
  }
  dist -= arc;
  if (L2 > 1e-6 && dist <= L2) {
    return mix(p2, p3, dist / L2);
  }
  dist -= L2;
  if (arc > 1e-6 && dist <= arc) {
    float ang = (dist / arc) * SB_HALF_PI;
    vec2 o2 = vec2(midX + sx * r, target.y - sy * r);
    return o2 + vec2(-sx * r * cos(ang), sy * r * sin(ang));
  }
  dist -= arc;
  if (L3 > 1e-6) {
    return mix(p4, target, clamp(dist / L3, 0.0, 1.0));
  }
  return target;
}
`;

	return {
		name: "smoothBus",
		segments: 224,
		glsl,
		uniforms: [],
		attributes: [],
	};
}

function buildGraphologyInstance(
	model: AcquisitionGraphResult,
): DirectedGraph<SigmaNodeAttrs, SigmaEdgeAttrs> {
	const g = new DirectedGraph<SigmaNodeAttrs, SigmaEdgeAttrs>();

	for (const node of model.nodes) {
		g.addNode(node.id, {
			x: node.x,
			y: node.y,
			size: node.size,
			color: "rgba(0, 0, 0, 0)",
		});
	}

	for (const edge of model.edges) {
		if (!g.hasNode(edge.source) || !g.hasNode(edge.target)) continue;
		g.addDirectedEdgeWithKey(edge.id, edge.source, edge.target, {
			color: edge.color,
			solidColor: edge.isSecondary ? "rgba(0, 0, 0, 0)" : edge.color,
			size: edge.isSecondary ? 1.5 : 1.75,
			path: "smoothBus",
			dashSize: edge.isSecondary ? 6 : 0,
			gapSize: edge.isSecondary ? 5 : 0,
			isSecondary: edge.isSecondary,
		});
	}

	return g;
}

function getSafeLocalStorage(): Storage | null {
	try {
		return typeof window !== "undefined" ? window.localStorage : null;
	} catch {
		return null;
	}
}

export function AcquisitionGraphCanvas(props: {
	itemId: number;
	onSwitchToList?: () => void;
}) {
	const session = useSession();
	const navigate = useNavigate();

	const browserStorage = getSafeLocalStorage();
	const [expandedNodes, setExpandedNodes] = createSignal<Set<string>>(new Set());
	const [showSecondary, setShowSecondary] = createSignal(false);
	const [metricMode, setMetricMode] = createSignal<AcquisitionMetricMode>(
		readAcquisitionMetricMode(browserStorage),
	);
	const [hoveredNodeId, setHoveredNodeId] = createSignal<string | null>(null);
	const [selectedNodeId, setSelectedNodeId] = createSignal<string | null>(null);
	const [webglError, setWebglError] = createSignal<string | null>(null);
	const [containerEl, setContainerEl] = createSignal<HTMLDivElement | null>(null);

	const handleSetMetricMode = (mode: AcquisitionMetricMode) => {
		setMetricMode(mode);
		writeAcquisitionMetricMode(browserStorage, mode);
	};

	// Reset expansion and selection state only when the navigated target Item actually changes (skip redundant initial mount reset)
	let prevItemId = props.itemId;
	createEffect(
		() => props.itemId,
		(nextId) => {
			if (nextId === prevItemId) return;
			prevItemId = nextId;
			setExpandedNodes(new Set<string>());
			setHoveredNodeId(null);
			setSelectedNodeId(null);
		},
	);

	const graphModel = createMemo(() =>
		buildAcquisitionGraph(
			session.catalog,
			session.activeSave(),
			session.effectiveSave(),
			props.itemId,
			{
				expandedNodes: expandedNodes(),
				showSecondarySources: showSecondary(),
				metricMode: metricMode(),
			},
		),
	);

	// Bottom-right detail window is driven strictly by single-click selection (stable to hover & interact with)
	const selectedNode = createMemo(() => {
		const id = selectedNodeId();
		return id ? (graphModel().nodeById.get(id) ?? null) : null;
	});

	// Hover highlights branch transiently; otherwise selected node highlights its branch
	const highlightBranch = createMemo(() =>
		computeHighlightedBranch(graphModel(), hoveredNodeId() ?? selectedNodeId()),
	);

	// Mutable refs for crisp vector HD DOM positioning synced with Sigma's WebGL2 camera
	let sigmaInstance: Sigma<SigmaNodeAttrs, SigmaEdgeAttrs> | null = null;
	let syncedModel: AcquisitionGraphResult | null = null;
	let latestHighlight: { nodes: Set<string>; edges: Set<string> } | null = null;
	let nodesLayerEl: HTMLDivElement | null = null;
	let syncRafId: number | null = null;
	const cardElements = new Map<
		string,
		{ el: HTMLDivElement; direction: AcquisitionGraphNode["direction"] }
	>();

	// Clear stale selected/hovered IDs when a collapse or toggle removes those nodes from the graph
	createEffect(
		() => graphModel().nodeById,
		(nodeMap) => {
			const sel = selectedNodeId();
			if (sel && !nodeMap.has(sel)) setSelectedNodeId(null);
			const hov = hoveredNodeId();
			if (hov && !nodeMap.has(hov)) setHoveredNodeId(null);
		},
	);

	// Inner-edge anchor offset (world units) so upstream cards right-align and downstream cards left-align flush
	const INNER_EDGE_ANCHOR_OFFSET = 120;

	const syncCardPositions = () => {
		const renderer = sigmaInstance;
		if (!renderer) return;
		const g = renderer.getGraph();
		// True 1:1 world-to-viewport scale applied via native CSS font-size/spacing (--ns) instead of GPU transform scale()
		// so Chromium/Firefox rasterize crisp vector glyphs at the exact zoomed pixel size with zero bitmap blur.
		const p0 = renderer.graphToViewport({ x: 0, y: 0 });
		const p1 = renderer.graphToViewport({ x: 100, y: 0 });
		const pxPerWorldUnit = Math.hypot(p1.x - p0.x, p1.y - p0.y) / 100;
		const cardScale = Number.isFinite(pxPerWorldUnit) && pxPerWorldUnit > 0 ? pxPerWorldUnit : 1;

		if (nodesLayerEl) {
			nodesLayerEl.style.setProperty("--ns", cardScale.toFixed(4));
		}

		for (const [nodeId, entry] of cardElements) {
			const { el: cardEl, direction } = entry;
			if (!cardEl.isConnected) {
				cardElements.delete(nodeId);
				continue;
			}
			if (!g.hasNode(nodeId)) {
				cardEl.style.visibility = "hidden";
				continue;
			}
			const attrs = g.getNodeAttributes(nodeId);
			// Upstream nodes right-align flush along (x + offset); downstream nodes left-align flush along (x - offset)
			const anchorX =
				direction === "upstream"
					? attrs.x + INNER_EDGE_ANCHOR_OFFSET
					: direction === "downstream"
						? attrs.x - INNER_EDGE_ANCHOR_OFFSET
						: attrs.x;
			const anchorTranslate =
				direction === "upstream"
					? "translate(-100%, -50%)"
					: direction === "downstream"
						? "translate(0%, -50%)"
						: "translate(-50%, -50%)";
			const pos = renderer.graphToViewport({ x: anchorX, y: attrs.y });
			// Snap translation to integer pixels to prevent fractional subpixel text softening
			cardEl.style.transform = `translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px) ${anchorTranslate}`;
			cardEl.style.visibility = "visible";
		}
	};

	const scheduleSyncCardPositions = () => {
		if (syncRafId !== null) return;
		syncRafId = requestAnimationFrame(() => {
			syncRafId = null;
			syncCardPositions();
		});
	};

	const toggleExpandNode = (nodeId: string) => {
		setExpandedNodes((prev) => {
			const next = new Set(prev);
			if (next.has(nodeId)) {
				next.delete(nodeId);
			} else {
				next.add(nodeId);
			}
			return next;
		});
	};

	const handleReset = () => {
		setExpandedNodes(new Set<string>());
		setHoveredNodeId(null);
		setSelectedNodeId(null);
		void sigmaInstance?.getCamera().reset({ duration: 220 });
	};

	const handleFit = () => {
		void sigmaInstance?.getCamera().reset({ duration: 220 });
	};

	const handleZoomIn = () => {
		void sigmaInstance?.getCamera().zoomIn({ duration: 180, factor: 1.4 });
	};

	const handleZoomOut = () => {
		void sigmaInstance?.getCamera().zoomOut({ duration: 180, factor: 1.4 });
	};

	const handleCardWheel = (e: WheelEvent) => {
		if (!sigmaInstance) return;
		e.preventDefault();
		const camera = sigmaInstance.getCamera();
		if (e.deltaY < 0) {
			void camera.zoomIn({ duration: 100, factor: 1.18 });
		} else if (e.deltaY > 0) {
			void camera.zoomOut({ duration: 100, factor: 1.18 });
		}
	};

	// Mount Sigma WebGL2 edge/camera renderer once per container element
	createEffect(
		() => containerEl(),
		(el) => {
			if (!el) return;
			setWebglError(null);
			let disposed = false;
			let renderer: Sigma<SigmaNodeAttrs, SigmaEdgeAttrs> | null = null;
			let resizeObserver: ResizeObserver | null = null;

			const mountFrameId = requestAnimationFrame(() => {
				if (disposed) return;
				const initialModel = graphModel();
				syncedModel = initialModel;
				const initialGraph = buildGraphologyInstance(initialModel);

				try {
					renderer = new Sigma<SigmaNodeAttrs, SigmaEdgeAttrs>(initialGraph, el, {
						primitives: {
							nodes: {
								shapes: [sdfCircle()],
								layers: [layerFill()],
							},
							edges: {
								paths: [createSmoothBusPath()],
								layers: [
									layerPlain({ color: { attribute: "solidColor" } }),
									layerDashed({
										dashColor: { attribute: "color" },
										dashSize: { attribute: "dashSize", default: 0, mode: "pixels" },
										gapSize: { attribute: "gapSize", default: 0, mode: "pixels" },
									}),
								],
							},
						},
						styles: {
							nodes: {
								x: { attribute: "x" },
								y: { attribute: "y" },
								size: { attribute: "size", defaultValue: 5 },
								color: { attribute: "color", defaultValue: "rgba(0, 0, 0, 0)" },
								labelVisibility: "hidden",
							},
							edges: {
								size: { attribute: "size", defaultValue: 1.75 },
								color: { attribute: "color", defaultValue: "#64748b" },
								path: { attribute: "path", defaultValue: "smoothBus" },
								labelVisibility: "hidden",
							},
						},
						settings: {
							renderLabels: false,
							renderEdgeLabels: false,
							stagePadding: 28,
							autoRescale: true,
							autoRescaleContent: "positions",
							minCameraRatio: 0.15,
							maxCameraRatio: 5,
							doubleClickZoomingRatio: 1,
							gestureTarget: "graph",
							allowInvalidContainer: true,
						},
						edgeReducer: (key, data, attrs) => {
							const branch = latestHighlight;
							const dimmed = branch != null && !branch.edges.has(key);
							const emphasized = branch != null && branch.edges.has(key);
							const nextColor = emphasized ? "#fbbf24" : attrs.color;

							return {
								...data,
								opacity: dimmed ? 0.12 : emphasized ? 1 : attrs.isSecondary ? 0.55 : 0.62,
								size: emphasized ? attrs.size + 1.1 : attrs.size,
								color: nextColor,
								solidColor: attrs.isSecondary ? "rgba(0, 0, 0, 0)" : nextColor,
								depth: emphasized ? "topEdges" : "edges",
							};
						},
					});
				} catch (err) {
					setWebglError(
						err instanceof Error ? err.message : "WebGL2 renderer could not be initialized.",
					);
					return;
				}

				sigmaInstance = renderer;
				renderer.setCustomBBox(computeGraphBBox(initialModel));
				renderer.refresh();

				renderer.on("afterRender", syncCardPositions);
				renderer.on("clickStage", () => {
					setSelectedNodeId(null);
				});

				// Trigger initial position sync immediately
				syncCardPositions();

				resizeObserver =
					typeof ResizeObserver !== "undefined"
						? new ResizeObserver(() => {
								sigmaInstance?.scheduleRefresh();
							})
						: null;
				resizeObserver?.observe(el);
			});

			return () => {
				disposed = true;
				cancelAnimationFrame(mountFrameId);
				if (syncRafId !== null) {
					cancelAnimationFrame(syncRafId);
					syncRafId = null;
				}
				resizeObserver?.disconnect();
				if (renderer) {
					renderer.kill();
					if (sigmaInstance === renderer) {
						sigmaInstance = null;
					}
				}
				syncedModel = null;
			};
		},
	);

	// Sync graph data into Sigma whenever the model changes (expansion, secondary toggle, save change, item change)
	createEffect(
		() => graphModel(),
		(model) => {
			if (!sigmaInstance || syncedModel === model) return;
			const prevTargetId = syncedModel?.targetItemId;
			syncedModel = model;
			const nextGraph = buildGraphologyInstance(model);
			sigmaInstance.setCustomBBox(computeGraphBBox(model));
			sigmaInstance.setGraph(nextGraph);
			if (prevTargetId !== undefined && prevTargetId !== model.targetItemId) {
				void sigmaInstance.getCamera().reset({ duration: 200 });
			}
			scheduleSyncCardPositions();
		},
	);

	// Refresh edge highlights smoothly on hover/selection changes without re-indexing the graph
	createEffect(
		() => highlightBranch(),
		(hl) => {
			latestHighlight = hl;
			sigmaInstance?.refresh({ skipIndexation: true });
		},
	);

	const activeCauldron = createMemo(
		() =>
			evaluateSkillBonusSummary(
				session.catalog,
				session.effectiveSave(),
				SKILL_IDS.ATTUNEMENT,
			).cauldron,
	);
	const activeTonic = createMemo(() =>
		getActiveTonicSummary(session.catalog, session.effectiveSave()),
	);
	const anyOverridesActive = () => hasSimulationOverrides(session.overrides());

	return (
		<div class="mt-3 space-y-2.5">
			{/* Graph Toolbar */}
			<div
				data-testid="acquisition-graph-toolbar"
				class="space-y-2 rounded-lg border border-slate-800/90 bg-slate-950/60 px-3 py-2"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div class="flex flex-wrap items-center gap-2">
						{/* Drop Rate vs Expected Items/min Farming Rate Toggle */}
						<div
							role="group"
							aria-label="Graph metric mode"
							class="inline-flex items-center rounded-lg border border-slate-800 bg-slate-900/90 p-0.5"
						>
							<button
								type="button"
								data-testid="acquisition-metric-drop"
								aria-pressed={metricMode() === "drop" ? "true" : "false"}
								onClick={() => handleSetMetricMode("drop")}
								class={[
									"rounded-md px-2 py-1 text-[11px] font-medium transition",
									metricMode() === "drop"
										? "bg-amber-400/15 text-amber-200 shadow-xs"
										: "text-slate-400 hover:text-slate-200",
								]}
							>
								Drop Rate
							</button>
							<button
								type="button"
								data-testid="acquisition-metric-rate"
								aria-pressed={metricMode() === "rate" ? "true" : "false"}
								onClick={() => handleSetMetricMode("rate")}
								class={[
									"rounded-md px-2 py-1 text-[11px] font-medium transition",
									metricMode() === "rate"
										? "bg-emerald-500/20 text-emerald-200 shadow-xs"
										: "text-slate-400 hover:text-slate-200",
								]}
							>
								Items / min
							</button>
						</div>

						<ToggleSwitch
							testId="acquisition-secondary-toggle"
							checked={showSecondary()}
							onChange={setShowSecondary}
							label="Show secondary sources"
							badge={graphModel().secondarySourceCount}
							tone="purple"
						/>

						{/* Combat Stage Element Dropdown beside Show secondary sources */}
						<CombatStagePickerChip />

						<Show when={graphModel().autoRevealedSecondary}>
							<span
								data-testid="acquisition-secondary-only-badge"
								class="rounded-md border border-purple-400/35 bg-purple-500/12 px-2 py-0.5 text-[11px] font-medium text-purple-200"
							>
								Secondary sources only
							</span>
						</Show>
					</div>

					<div class="flex flex-wrap items-center gap-1.5">
						<button
							type="button"
							data-testid="graph-zoom-in"
							onClick={handleZoomIn}
							title="Zoom in"
							aria-label="Zoom in"
							class="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-700/90 bg-slate-900/80 text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
						>
							<Icon name="zoomIn" class="h-3.5 w-3.5" />
						</button>
						<button
							type="button"
							data-testid="graph-zoom-out"
							onClick={handleZoomOut}
							title="Zoom out"
							aria-label="Zoom out"
							class="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-700/90 bg-slate-900/80 text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
						>
							<Icon name="zoomOut" class="h-3.5 w-3.5" />
						</button>
						<button
							type="button"
							data-testid="graph-fit"
							onClick={handleFit}
							title="Fit to view"
							class="inline-flex h-7 items-center gap-1 rounded-md border border-slate-700/90 bg-slate-900/80 px-2 text-[11px] font-medium text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
						>
							<Icon name="maximize" class="h-3 w-3" />
							<span>Fit</span>
						</button>
						<button
							type="button"
							data-testid="graph-reset"
							onClick={handleReset}
							disabled={!graphModel().hasExpandedNodes}
							title="Reset to direct sources and uses"
							class={[
								"inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition",
								graphModel().hasExpandedNodes
									? "border-amber-400/40 bg-amber-400/12 text-amber-200 hover:bg-amber-400/20"
									: "cursor-not-allowed border-slate-800 bg-slate-900/40 text-slate-600",
							]}
						>
							<Icon name="reset" class="h-3 w-3" />
							<span>Reset</span>
						</button>
					</div>
				</div>

				{/* Consumable & Cauldron Simulation Dropdowns */}
				<div
					data-testid="acquisition-simulation-bar"
					class="flex flex-wrap items-center gap-1.5 border-t border-slate-800/70 pt-2"
				>
					<span class="mr-0.5 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
						Loadout
					</span>
					<GlobalElixirPickerChip />
					<CauldronPickerChip cauldron={activeCauldron()} />
					<FlaskPickerChip />
					<TonicPickerChip activeTonic={activeTonic()} />
					<Show when={anyOverridesActive()}>
						<button
							type="button"
							data-testid="graph-reset-overrides"
							onClick={() => session.resetAllOverrides()}
							class="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-700 bg-slate-900/80 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
						>
							<Icon name="reset" class="h-3 w-3" />
							<span>Reset overrides</span>
						</button>
					</Show>
				</div>
			</div>

			{/* Canvas Container */}
			<Show
				when={!webglError()}
				fallback={
					<div
						data-testid="acquisition-graph-fallback"
						class="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-800 bg-[#080d18] p-8 text-center"
					>
						<Icon name="warning" class="h-6 w-6 text-amber-300" />
						<p class="max-w-md text-xs text-slate-300">
							The WebGL2 graph canvas could not be initialized ({webglError()}).
						</p>
						<Show when={props.onSwitchToList}>
							<button
								type="button"
								onClick={() => props.onSwitchToList?.()}
								class="rounded-lg border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
							>
								Switch to List View
							</button>
						</Show>
					</div>
				}
			>
				<div class="relative overflow-hidden rounded-xl border border-slate-800/90 bg-[#070b14] shadow-inner">
					{/* Subtle directional column headers */}
					<div class="pointer-events-none absolute inset-x-3 top-2.5 z-0 flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
						<span>← Sources ({graphModel().directUpstreamCount})</span>
						<span class="hidden sm:inline">
							Click node to inspect · Double-click to open · Use + / − to expand
						</span>
						<span>Used In ({graphModel().directDownstreamCount}) →</span>
					</div>

					{/* Sigma.js WebGL2 Edge & Camera Stage */}
					<div
						ref={(el) => setContainerEl(el)}
						data-testid="acquisition-graph-canvas"
						data-metric-mode={metricMode()}
						data-node-count={graphModel().nodes.length}
						data-edge-count={graphModel().edges.length}
						data-expanded-count={expandedNodes().size}
						data-secondary-revealed={
							showSecondary() || graphModel().autoRevealedSecondary ? "true" : "false"
						}
						class="h-[480px] w-full sm:h-[540px] lg:h-[580px]"
					/>

					{/* Vector-Sharp Camera-Synced Game-Styled Node Card Layer */}
					<div
						ref={(el) => {
							nodesLayerEl = el;
						}}
						data-testid="acquisition-graph-nodes-layer"
						class="pointer-events-none absolute inset-0 z-10 overflow-hidden"
					>
						<For each={graphModel().nodes}>
							{(node) => {
								const isSelected = () => selectedNodeId() === node.id;
								const isHovered = () => hoveredNodeId() === node.id;
								const isRoot = node.direction === "center";
								const isDimmed = () => {
									const hl = highlightBranch();
									return hl !== null && !hl.nodes.has(node.id);
								};
								const isLocked = node.saveState === "locked";
								const isOwnedOrUnlocked =
									node.saveState === "owned" ||
									node.saveState === "unlocked" ||
									node.saveState === "conquered";

								return (
									<div
										ref={(el) => {
											cardElements.set(node.id, { el, direction: node.direction });
											scheduleSyncCardPositions();
										}}
										data-testid={`graph-node-${node.id}`}
										data-node-id={node.id}
										data-node-direction={node.direction}
										data-selected={isSelected() ? "true" : "false"}
										onWheel={handleCardWheel}
										style={{
											position: "absolute",
											top: "0",
											left: "0",
											visibility: "hidden",
											"z-index": isSelected()
												? "30"
												: isHovered()
													? "25"
													: isRoot
														? "20"
														: "10",
										}}
										class={[
											"pointer-events-auto flex items-center select-none transition-opacity duration-150",
											isDimmed()
												? "opacity-25"
												: isLocked
													? "opacity-75"
													: "opacity-100",
										]}
									>
										{/* Upstream Expand / Collapse Icon Button (Left Side) */}
										<Show when={node.expandable && node.direction === "upstream"}>
											<button
												type="button"
												data-testid={`graph-expand-${node.id}`}
												aria-label={
													node.expanded
														? `Collapse ${node.name}`
														: `Expand ${node.name}`
												}
												title={
													node.expanded
														? "Collapse upstream branch"
														: "Expand upstream sources"
												}
												onClick={(e) => {
													e.stopPropagation();
													toggleExpandNode(node.id);
												}}
												onDblClick={(e) => e.stopPropagation()}
												style={{
													width: "calc(20px * var(--ns, 1))",
													height: "calc(20px * var(--ns, 1))",
													"margin-right": "calc(4px * var(--ns, 1))",
												}}
												class={[
													"inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border shadow-sm transition",
													node.expanded
														? "border-amber-400/70 bg-amber-500/25 text-amber-200 hover:bg-amber-500/40"
														: "border-slate-600 bg-[#0d1526] text-slate-200 hover:border-amber-400 hover:bg-amber-500/20 hover:text-amber-200",
												]}
											>
												<span
													style={{
														width: "calc(12px * var(--ns, 1))",
														height: "calc(12px * var(--ns, 1))",
													}}
													class="inline-flex items-center justify-center"
												>
													<Icon
														name={node.expanded ? "minus" : "plus"}
														class="h-full w-full"
													/>
												</span>
											</button>
										</Show>

										{/* Color-Coded Source Node Card (Native Vector Font Scaling via --ns) */}
										<button
											type="button"
											data-testid={`graph-card-${node.id}`}
											onMouseEnter={() => setHoveredNodeId(node.id)}
											onMouseLeave={() =>
												setHoveredNodeId((prev) =>
													prev === node.id ? null : prev,
												)
											}
											onClick={(e) => {
												e.stopPropagation();
												setSelectedNodeId(node.id);
											}}
											onDblClick={(e) => {
												e.stopPropagation();
												if (node.route) {
													navigate(node.route);
												}
											}}
											style={{
												"min-width": "calc(152px * var(--ns, 1))",
												padding: isRoot
													? "calc(6px * var(--ns, 1)) calc(10px * var(--ns, 1))"
													: "calc(4px * var(--ns, 1)) calc(8px * var(--ns, 1))",
												gap: "calc(6px * var(--ns, 1))",
												"border-radius": "calc(8px * var(--ns, 1))",
												"background-color": isRoot
													? "color-mix(in srgb, #f59e0b 20%, #0d1322)"
													: `color-mix(in srgb, ${node.sourceColor} 15%, #0b1120)`,
												"border-color": isSelected()
													? "#fbbf24"
													: isHovered()
														? "#fcd34d"
														: isRoot
															? "rgba(251, 191, 36, 0.75)"
															: `color-mix(in srgb, ${node.sourceColor} 46%, #1e293b)`,
											}}
											class={[
												"group flex cursor-pointer items-center border text-left shadow-md transition-shadow",
												node.direction === "upstream" ? "justify-end" : "",
												node.isGroup ? "border-dashed" : "",
												isRoot ? "shadow-amber-500/15" : "",
												isSelected()
													? "ring-2 ring-amber-400/80 shadow-[0_0_16px_rgba(251,191,36,0.28)]"
													: isHovered()
														? "ring-1 ring-amber-300/70"
														: "",
											]}
										>
											{/* Source Pill Badge (Game-Matched Color Coding) */}
											<span
												style={{
													"font-size": "calc(10px * var(--ns, 1))",
													padding:
														"calc(1px * var(--ns, 1)) calc(6px * var(--ns, 1))",
													"border-radius": "calc(4px * var(--ns, 1))",
													"background-color": `color-mix(in srgb, ${node.sourceColor} 22%, #090e1a)`,
													"border-color": `color-mix(in srgb, ${node.sourceColor} 48%, transparent)`,
													color: `color-mix(in srgb, ${node.sourceColor} 78%, #ffffff)`,
												}}
												class="shrink-0 border leading-tight font-semibold whitespace-nowrap"
											>
												{node.badge}
											</span>

											{/* Save-Mode Owned/Unlocked Dot */}
											<Show when={isOwnedOrUnlocked}>
												<span
													title={SAVE_STATE_PILL[node.saveState]?.label}
													style={{
														width: "calc(6px * var(--ns, 1))",
														height: "calc(6px * var(--ns, 1))",
													}}
													class="shrink-0 rounded-full bg-emerald-400"
												/>
											</Show>

											{/* Optional Difficulty / Band Prefix e.g. (14) */}
											<Show when={node.inlinePrefix}>
												<span
													style={{
														"font-size": "calc(10px * var(--ns, 1))",
													}}
													class="shrink-0 font-mono text-slate-400 tabular-nums"
												>
													{node.inlinePrefix}
												</span>
											</Show>

											{/* Node Name (Vector-Sharp Native Typography at Every Zoom Level) */}
											<span
												style={{
													"font-size": "calc(11px * var(--ns, 1))",
												}}
												class={[
													"shrink-0 leading-tight font-medium whitespace-nowrap",
													isRoot
														? "font-bold text-amber-100"
														: "text-slate-100",
												]}
											>
												{node.name}
											</span>

											{/* Inline Quantity Metric */}
											<Show when={node.inlineQty}>
												<span
													style={{
														"font-size": "calc(10px * var(--ns, 1))",
													}}
													class="shrink-0 font-mono text-slate-400 tabular-nums whitespace-nowrap"
												>
													{node.inlineQty}
												</span>
											</Show>

											{/* Inline Drop / Proc Rate or Expected Items/min Metric */}
											<Show when={node.inlineChance}>
												<span
													style={{
														"font-size": "calc(10px * var(--ns, 1))",
													}}
													class={[
														"shrink-0 font-mono font-semibold tabular-nums whitespace-nowrap",
														metricMode() === "rate" &&
														node.farmingMetrics?.kind === "timed"
															? "text-emerald-300"
															: "text-amber-300",
													]}
												>
													{node.inlineChance}
												</span>
											</Show>

											{/* Best Farming Source Badge (Rate Mode) */}
											<Show when={node.isBestSource}>
												<span
													data-testid={`graph-best-badge-${node.id}`}
													style={{
														"font-size": "calc(9px * var(--ns, 1))",
														padding:
															"calc(1px * var(--ns, 1)) calc(5px * var(--ns, 1))",
														"border-radius": "calc(4px * var(--ns, 1))",
													}}
													class="shrink-0 border border-amber-400/50 bg-amber-400/20 font-semibold text-amber-200 whitespace-nowrap"
												>
													★ Best
												</span>
											</Show>
										</button>

										{/* Downstream Expand / Collapse Icon Button (Right Side) */}
										<Show when={node.expandable && node.direction === "downstream"}>
											<button
												type="button"
												data-testid={`graph-expand-${node.id}`}
												aria-label={
													node.expanded
														? `Collapse ${node.name}`
														: `Expand ${node.name}`
												}
												title={
													node.expanded
														? "Collapse downstream branch"
														: "Expand downstream uses"
												}
												onClick={(e) => {
													e.stopPropagation();
													toggleExpandNode(node.id);
												}}
												onDblClick={(e) => e.stopPropagation()}
												style={{
													width: "calc(20px * var(--ns, 1))",
													height: "calc(20px * var(--ns, 1))",
													"margin-left": "calc(4px * var(--ns, 1))",
												}}
												class={[
													"inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border shadow-sm transition",
													node.expanded
														? "border-amber-400/70 bg-amber-500/25 text-amber-200 hover:bg-amber-500/40"
														: "border-slate-600 bg-[#0d1526] text-slate-200 hover:border-amber-400 hover:bg-amber-500/20 hover:text-amber-200",
												]}
											>
												<span
													style={{
														width: "calc(12px * var(--ns, 1))",
														height: "calc(12px * var(--ns, 1))",
													}}
													class="inline-flex items-center justify-center"
												>
													<Icon
														name={node.expanded ? "minus" : "plus"}
														class="h-full w-full"
													/>
												</span>
											</button>
										</Show>
									</div>
								);
							}}
						</For>
					</div>

					{/* Persistent Selected Node Detailed View Window (Bottom-Right) */}
					<Show when={selectedNode()}>
						{(node) => {
							const pill = () => SAVE_STATE_PILL[node().saveState];
							return (
								<aside
									data-testid="acquisition-node-inspector"
									class="absolute right-3 bottom-3 z-30 max-h-[calc(100%-1.5rem)] w-80 max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-xl border border-slate-700/90 bg-[#0b1120]/96 p-3 shadow-2xl backdrop-blur-sm"
								>
									<div class="flex items-start justify-between gap-2">
										<div class="min-w-0">
											<div class="flex flex-wrap items-center gap-1.5">
												<span
													style={{
														"background-color": `color-mix(in srgb, ${node().sourceColor} 22%, #090e1a)`,
														"border-color": `color-mix(in srgb, ${node().sourceColor} 50%, transparent)`,
														color: `color-mix(in srgb, ${node().sourceColor} 80%, #ffffff)`,
													}}
													class="rounded border px-1.5 py-0.5 text-[10px] font-semibold"
												>
													{node().badge}
												</span>
												<Show when={pill()}>
													{(p) => (
														<span
															class={[
																"rounded border px-1.5 py-0.5 text-[10px] font-semibold",
																p().className,
															]}
														>
															{p().label}
														</span>
													)}
												</Show>
												<Show when={node().isBestSource}>
													<span class="rounded border border-amber-400/50 bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
														★ Best
													</span>
												</Show>
												<Show when={node().isSecondary}>
													<span class="rounded border border-purple-400/35 bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-medium text-purple-200">
														Secondary
													</span>
												</Show>
											</div>
											<h3 class="mt-1 truncate text-xs font-bold text-slate-50">
												{node().inlinePrefix ? `${node().inlinePrefix} ` : ""}
												{node().name}
											</h3>
											<p class="truncate text-[11px] text-slate-400">
												{node().subtitle}
											</p>
										</div>

										<button
											type="button"
											data-testid="acquisition-inspector-close"
											onClick={() => setSelectedNodeId(null)}
											aria-label="Close detail card"
											class="rounded p-0.5 text-slate-500 transition hover:bg-slate-800 hover:text-slate-200"
										>
											<Icon name="close" class="h-3.5 w-3.5" />
										</button>
									</div>

									<Show when={node().details.length > 0}>
										<dl class="mt-2 space-y-1 border-t border-slate-800/90 pt-2 text-[11px]">
											<For each={node().details}>
												{(row) => (
													<div class="flex items-baseline justify-between gap-2">
														<dt class="shrink-0 text-slate-400">
															{row.label}
														</dt>
														<dd class="truncate text-right font-mono text-slate-200 tabular-nums">
															{row.value}
														</dd>
													</div>
												)}
											</For>
										</dl>
									</Show>

									<div class="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-800/90 pt-2">
										<Show
											when={node().expandable}
											fallback={
												<span class="text-[10px] text-slate-400">
													{node().route
														? "Double-click node to open"
														: "Reference node"}
												</span>
											}
										>
											<button
												type="button"
												data-testid="acquisition-inspector-expand-btn"
												onClick={() => toggleExpandNode(node().id)}
												class="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
											>
												<Icon
													name={node().expanded ? "minus" : "plus"}
													class="h-3 w-3"
												/>
												<span>
													{node().expanded ? "Collapse" : "Expand"}
												</span>
											</button>
										</Show>

										<Show when={node().route}>
											{(route) => (
												<a
													href={route()}
													data-testid="acquisition-node-open-link"
													class="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-400/25"
												>
													<span>Open</span>
													<Icon name="chevronRight" class="h-3 w-3" />
												</a>
											)}
										</Show>
									</div>
								</aside>
							);
						}}
					</Show>

					{/* Subtle Bottom-Left Game Source Color Legend */}
					<div class="pointer-events-none absolute bottom-2.5 left-3 z-20 hidden flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-slate-800/80 bg-[#080d18]/90 px-2.5 py-1 text-[10px] text-slate-400 backdrop-blur-xs md:flex">
						<span class="inline-flex items-center gap-1.5">
							<span class="h-2 w-2 rounded-xs bg-rose-500" />
							Combat Drop
						</span>
						<span class="inline-flex items-center gap-1.5">
							<span class="h-2 w-2 rounded-xs bg-emerald-500" />
							Scavenging
						</span>
						<span class="inline-flex items-center gap-1.5">
							<span class="h-2 w-2 rounded-xs bg-amber-500" />
							Target / Forge
						</span>
						<span class="inline-flex items-center gap-1.5">
							<span class="h-2 w-2 rounded-xs bg-blue-400" />
							Upgrade
						</span>
						<span class="inline-flex items-center gap-1.5">
							<span class="h-0 w-3 border-t border-dashed border-slate-400" />
							Secondary
						</span>
					</div>
				</div>
			</Show>
		</div>
	);
}
