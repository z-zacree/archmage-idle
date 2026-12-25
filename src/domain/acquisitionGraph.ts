import { evaluateActionStats, evaluateSkillBonusSummary, getBonusEngine } from "./bonusEngine";
import type { Catalog } from "./catalog";
import { BONUS_IDS, ITEM_IDS, SKILL_IDS } from "./ids";
import { formatDropChance, formatRawItemCategory } from "./itemsDirectory";
import { evaluateLocationStats, getLocationStatus } from "./locations";
import {
	getActivePotionSummary,
	getEffectiveCombatStageElement,
} from "./simulationOverrides";
import {
	evaluateAppraisalData,
	evaluateMercantileData,
	evaluateScavengingData,
	evaluateSigilryData,
} from "./skills";
import type {
	AcquisitionSource,
	ActionDef,
	AppraisalData,
	AspectDef,
	EvaluatedSave,
	ItemDef,
	LocationDef,
	MercantileData,
	ScavengingData,
	SigilryData,
	SpiritDef,
} from "./types";

export type AcquisitionViewMode = "graph" | "list";

export type AcquisitionMetricMode = "drop" | "rate";

export const ACQUISITION_VIEW_MODE_KEY = "archmage-idle-companion:v1:item-acquisition-view";
export const ACQUISITION_METRIC_MODE_KEY = "archmage-idle-companion:v1:item-acquisition-metric";

export interface SimpleStorage {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
}

export function readAcquisitionViewMode(storage: SimpleStorage | null): AcquisitionViewMode {
	if (!storage) return "graph";
	try {
		const raw = storage.getItem(ACQUISITION_VIEW_MODE_KEY);
		if (raw === "list" || raw === "graph") return raw;
	} catch {
		// Ignore storage access errors (private browsing / sandboxed iframes)
	}
	return "graph";
}

export function writeAcquisitionViewMode(
	storage: SimpleStorage | null,
	mode: AcquisitionViewMode,
): void {
	if (!storage) return;
	try {
		storage.setItem(ACQUISITION_VIEW_MODE_KEY, mode);
	} catch {
		// Ignore quota / security errors
	}
}

export function readAcquisitionMetricMode(storage: SimpleStorage | null): AcquisitionMetricMode {
	if (!storage) return "drop";
	try {
		const raw = storage.getItem(ACQUISITION_METRIC_MODE_KEY);
		if (raw === "drop" || raw === "rate") return raw;
	} catch {
		// Ignore storage access errors
	}
	return "drop";
}

export function writeAcquisitionMetricMode(
	storage: SimpleStorage | null,
	mode: AcquisitionMetricMode,
): void {
	if (!storage) return;
	try {
		storage.setItem(ACQUISITION_METRIC_MODE_KEY, mode);
	} catch {
		// Ignore quota / security errors
	}
}

export const SECONDARY_SOURCE_KINDS: ReadonlySet<AcquisitionSource["kind"]> = new Set([
	"commodity_swap",
	"action_failure",
	"first_victory",
	"conquest_reward",
]);

export type GraphDirection = "center" | "upstream" | "downstream";

export type GraphNodeKind =
	| "target_item"
	| "item"
	| "action"
	| "location"
	| "dungeon"
	| "aspect_forge"
	| "gold_shop"
	| "transform"
	| "appraisal"
	| "spirit"
	| "ubiquitous"
	| "group";

export type GraphNodeShape = "circle" | "square" | "rectangle" | "diamond" | "triangle";

export type NodeSaveState =
	| "codex"
	| "owned"
	| "unowned"
	| "unlocked"
	| "conquered"
	| "accessible"
	| "locked";

export interface GraphDetailRow {
	label: string;
	value: string;
}

export interface NodeFarmingMetrics {
	kind: "timed" | "combat";
	itemsPerMin?: number;
	itemsPerHour?: number;
	cyclesPerMin?: number;
	manaLimited?: boolean;
	manaNeededPerSec?: number;
	manaRegenPerSec?: number;
	itemsPerKill?: number;
	enemyHp?: number;
	hpPerItem?: number;
}

export interface AcquisitionGraphNode {
	id: string;
	direction: GraphDirection;
	kind: GraphNodeKind;
	column: number;
	x: number;
	y: number;
	name: string;
	/** Clean display name without plaintext [+] / [-] markers (expand controls render as SVG icon buttons). */
	label: string;
	/** Concise game-style source badge (e.g. "Combat Drop", "Scavenging", "Mercantile", "Upgrade"). */
	badge: string;
	/** Optional prefix shown before the name (e.g. "(14)" difficulty for Locations). */
	inlinePrefix?: string;
	/** Optional inline quantity / cost metric rendered inside the node card (e.g. "×4", "0.47/kill"). */
	inlineQty?: string;
	/** Optional inline chance / rate metric rendered in gold inside the node card (e.g. "24%", "42.5/m", "14.2k HP/ea"). */
	inlineChance?: string;
	/** Source accent color (hex) grouping nodes visually by acquisition source. */
	sourceColor: string;
	/** Computed expected farming metrics for Skill Actions, Scavenging, and Combat Drops. */
	farmingMetrics?: NodeFarmingMetrics;
	/** True when this node (or collapsed group) holds the best unlocked farming rate in its metric class. */
	isBestSource?: boolean;
	subtitle: string;
	route: string | null;
	expandable: boolean;
	expanded: boolean;
	isGroup: boolean;
	groupCount?: number;
	isSecondary: boolean;
	saveState: NodeSaveState;
	ownedQty: number | null;
	color: string;
	borderColor: string;
	shape: GraphNodeShape;
	size: number;
	details: GraphDetailRow[];
	entityId?: number;
	sortOrder: number;
}

export interface AcquisitionGraphEdge {
	id: string;
	source: string;
	target: string;
	label: string;
	isSecondary: boolean;
	direction: "upstream" | "downstream";
	color: string;
	detail?: string;
}

export interface AcquisitionGraphOptions {
	expandedNodes?: ReadonlySet<string>;
	showSecondarySources?: boolean;
	fanInLimit?: number;
	metricMode?: AcquisitionMetricMode;
}

export interface AcquisitionGraphResult {
	targetItemId: number;
	nodes: AcquisitionGraphNode[];
	edges: AcquisitionGraphEdge[];
	nodeById: Map<string, AcquisitionGraphNode>;
	secondarySourceCount: number;
	autoRevealedSecondary: boolean;
	directUpstreamCount: number;
	directDownstreamCount: number;
	hasExpandedNodes: boolean;
}

const COL_SPACING_X = 560;
const ROW_SPACING_Y = 46;
const MAX_SPREAD_ROW_SPACING_Y = 64;
const DEFAULT_FAN_IN_LIMIT = 3;

const RARITY_HEX: Record<string, string> = {
	common: "#94a3b8",
	uncommon: "#34d399",
	rare: "#38bdf8",
	epic: "#c084fc",
	legendary: "#fbbf24",
	mythic: "#fb7185",
};

/** Game-authentic acquisition source palette (matching the in-game "Obtained From" pills). */
const SOURCE_COLORS = {
	combatDrop: "#ef4444",
	scavenging: "#22c55e",
	milestone: "#f59e0b",
	transform: "#60a5fa",
	appraisal: "#38bdf8",
	aspectForge: "#f59e0b",
	goldShop: "#eab308",
	spirit: "#22d3ee",
	diplomacy: "#14b8a6",
	ubiquitous: "#06b6d4",
	group: "#d97706",
	target: "#f59e0b",
	secondaryAction: "#c084fc",
} as const;

const LOCATION_BADGES: Record<string, string> = {
	combat_drop: "Combat Drop",
	scavenging: "Scavenging",
	first_victory: "First Victory",
	conquest_reward: "Conquest",
	scavenging_artifact: "Scavenging",
};

const LOCATION_SOURCE_COLORS: Record<string, string> = {
	combat_drop: SOURCE_COLORS.combatDrop,
	scavenging: SOURCE_COLORS.scavenging,
	scavenging_artifact: SOURCE_COLORS.scavenging,
	first_victory: SOURCE_COLORS.milestone,
	conquest_reward: SOURCE_COLORS.milestone,
};

const UPSTREAM_GROUP_NOUNS: Record<string, string> = {
	action: "Actions",
	action_failure: "Backfires",
	chromatic_proc: "Chromatic Procs",
	sigilry: "Sigilry Actions",
	epiphany: "Epiphany Drops",
	stone_seeker: "Research Actions",
	commodity_swap: "Commodity Swaps",
	combat_drop: "Locations",
	scavenging: "Locations",
	scavenging_artifact: "Locations",
	first_victory: "Locations",
	conquest_reward: "Locations",
	appraisal_identify: "Locations",
	item_transform: "Transforms",
	aspect_forge: "Forges",
	gold_shop: "Shops",
	ubiquitous: "Sources",
};

const DOWNSTREAM_GROUP_NOUNS: Record<string, string> = {
	action: "Actions",
	aspect: "Aspect Forges",
	transform: "Transforms",
	appraisal: "Appraisals",
	spirit: "Spirits",
	diplomacy: "Locations",
};

function formatCompactQty(amount: number): string {
	if (!Number.isFinite(amount)) return "1";
	if (Math.abs(amount - Math.round(amount)) < 0.005) {
		return Math.round(amount).toLocaleString();
	}
	return amount.toFixed(2).replace(/\.?0+$/, "");
}

function formatCompactScale(value: number): string {
	if (!Number.isFinite(value) || value <= 0) return "0";
	if (value >= 1e12) return `${(value / 1e12).toFixed(2).replace(/\.?0+$/, "")}T`;
	if (value >= 1e9) return `${(value / 1e9).toFixed(2).replace(/\.?0+$/, "")}B`;
	if (value >= 1e6) return `${(value / 1e6).toFixed(2).replace(/\.?0+$/, "")}M`;
	if (value >= 1e3) return `${(value / 1e3).toFixed(1).replace(/\.0$/, "")}k`;
	if (value >= 10) return value.toFixed(1).replace(/\.0$/, "");
	if (value >= 1) return value.toFixed(2).replace(/\.?0+$/, "");
	if (value >= 0.01) return value.toFixed(3).replace(/\.?0+$/, "");
	return value.toExponential(1);
}

function formatItemsPerTime(itemsPerMin: number): string {
	if (!Number.isFinite(itemsPerMin) || itemsPerMin <= 0) return "0/m";
	if (itemsPerMin >= 0.5) {
		return `${formatCompactScale(itemsPerMin)}/m`;
	}
	const itemsPerHour = itemsPerMin * 60;
	return `${formatCompactScale(itemsPerHour)}/h`;
}

function formatItemsPerKill(itemsPerKill: number): string {
	if (!Number.isFinite(itemsPerKill) || itemsPerKill <= 0) return "0/kill";
	return `${formatCompactScale(itemsPerKill)}/kill`;
}

function formatHpPerItem(hpPerItem: number): string {
	if (!Number.isFinite(hpPerItem) || hpPerItem <= 0) return "—";
	return `${formatCompactScale(hpPerItem)} HP/ea`;
}

function formatEdgeRate(amount: number, chance: number): string {
	const showQty = amount > 1.005 || amount < 0.995;
	const showChance = chance < 0.9999;
	if (showQty && showChance) {
		return `×${formatCompactQty(amount)} · ${formatDropChance(chance)}`;
	}
	if (showQty) return `×${formatCompactQty(amount)}`;
	if (showChance) return formatDropChance(chance);
	return "×1";
}

function splitInlineRate(
	amount: number,
	chance: number,
	alwaysShowQty = false,
): { inlineQty?: string; inlineChance?: string } {
	const showQty = alwaysShowQty || amount > 1.005 || amount < 0.995;
	const showChance = chance < 0.9999;
	return {
		inlineQty: showQty ? `×${formatCompactQty(amount)}` : undefined,
		inlineChance: showChance ? formatDropChance(chance) : undefined,
	};
}

function getTransformMultisetKey(t: {
	inputItemId: number;
	costGold: number;
	costItems: { itemId: number; amount: number }[];
}): string {
	const counts = new Map<number, number>();
	counts.set(t.inputItemId, 1);
	for (const c of t.costItems) {
		counts.set(c.itemId, (counts.get(c.itemId) ?? 0) + c.amount);
	}
	const sorted = [...counts.entries()]
		.sort((a, b) => a[0] - b[0])
		.map(([id, amt]) => `${id}:${amt}`)
		.join(",");
	return `${t.costGold}|${sorted}`;
}

function deduplicateItemSources(item: ItemDef): AcquisitionSource[] {
	const hasAspectForge = item.acquisitionSources.some((s) => s.kind === "aspect_forge");
	const filtered = hasAspectForge
		? item.acquisitionSources.filter((s) => s.kind !== "item_transform")
		: item.acquisitionSources;

	// Merge duplicate (kind === "action", actionId) rolls (e.g. Paper Scrap dual 10% Research rolls)
	// and deduplicate symmetric item_transform recipes with identical total ingredient multisets
	const result: AcquisitionSource[] = [];
	const actionIndexByKey = new Map<string, number>();
	const seenTransformKeys = new Set<string>();

	for (const src of filtered) {
		if (src.kind === "action") {
			const key = `action:${src.actionId}`;
			const existingIdx = actionIndexByKey.get(key);
			if (existingIdx !== undefined) {
				const existing = result[existingIdx];
				if (existing.kind === "action") {
					const totalExpected = existing.amount * existing.chance + src.amount * src.chance;
					const nextChance = Math.min(1, totalExpected / Math.max(1e-9, existing.amount));
					const nextAmount =
						totalExpected > existing.amount ? totalExpected : existing.amount;
					result[existingIdx] = {
						...existing,
						amount: nextAmount,
						chance: nextChance,
					};
				}
				continue;
			}
			actionIndexByKey.set(key, result.length);
			result.push(src);
			continue;
		}
		if (src.kind === "item_transform") {
			const tKey = `${src.amount}|${getTransformMultisetKey(src)}`;
			if (seenTransformKeys.has(tKey)) continue;
			seenTransformKeys.add(tKey);
			result.push(src);
			continue;
		}
		result.push(src);
	}
	return result;
}

function capitalizeWord(str: string): string {
	return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
}

function getActionBadge(kind: string, skillName: string): string {
	switch (kind) {
		case "action_failure":
			return "Backfire";
		case "chromatic_proc":
			return "Chromatic";
		case "epiphany":
			return "Epiphany";
		case "stone_seeker":
			return "Stone Seeker";
		case "commodity_swap":
			return "Swap";
		default:
			return skillName;
	}
}

function sortUpstreamGroup(
	kind: AcquisitionSource["kind"],
	sources: AcquisitionSource[],
	catalog: Catalog,
): AcquisitionSource[] {
	const copy = [...sources];
	copy.sort((a, b) => {
		if (
			(a.kind === "combat_drop" ||
				a.kind === "scavenging" ||
				a.kind === "first_victory" ||
				a.kind === "conquest_reward" ||
				a.kind === "scavenging_artifact") &&
			(b.kind === "combat_drop" ||
				b.kind === "scavenging" ||
				b.kind === "first_victory" ||
				b.kind === "conquest_reward" ||
				b.kind === "scavenging_artifact")
		) {
			return a.difficulty - b.difficulty || a.locationId - b.locationId;
		}
		if (
			(a.kind === "action" ||
				a.kind === "action_failure" ||
				a.kind === "chromatic_proc" ||
				a.kind === "sigilry" ||
				a.kind === "epiphany" ||
				a.kind === "stone_seeker" ||
				a.kind === "commodity_swap") &&
			(b.kind === "action" ||
				b.kind === "action_failure" ||
				b.kind === "chromatic_proc" ||
				b.kind === "sigilry" ||
				b.kind === "epiphany" ||
				b.kind === "stone_seeker" ||
				b.kind === "commodity_swap")
		) {
			const actA = catalog.actionById.get(a.actionId);
			const actB = catalog.actionById.get(b.actionId);
			return (
				(actA?.progressionLevel ?? 0) - (actB?.progressionLevel ?? 0) ||
				(actA?.tier ?? 0) - (actB?.tier ?? 0) ||
				a.actionId - b.actionId
			);
		}
		if (a.kind === "appraisal_identify" && b.kind === "appraisal_identify") {
			return (
				a.artifactLevel - b.artifactLevel ||
				a.difficulty - b.difficulty ||
				a.locationId - b.locationId
			);
		}
		if (a.kind === "item_transform" && b.kind === "item_transform") {
			return a.inputItemId - b.inputItemId;
		}
		return kind.localeCompare(kind);
	});
	return copy;
}

interface DownstreamConsumerRecord {
	groupKey: "action" | "aspect" | "transform" | "appraisal" | "spirit" | "diplomacy";
	sortPrimary: number;
	sortSecondary: number;
	amount: number | null;
	edgeLabel: string;
	inlineQty?: string;
	inlinePrefix?: string;
	action?: ActionDef;
	aspect?: AspectDef;
	transform?: Catalog["itemTransforms"][number];
	location?: LocationDef;
	spirit?: SpiritDef;
}

function getActiveMercantileBand(
	action: ActionDef,
	effectiveSave: EvaluatedSave | null,
	catalog: Catalog,
): { minActionLevel: number; gold: number; items: { itemId: number; amount: number }[] } | null {
	const bands = action.requirementBands;
	if (!bands || bands.length === 0) return null;
	const realSave = effectiveSave?.isCodexSimulation ? null : effectiveSave;
	if (!realSave) return bands[0];
	const stats = evaluateActionStats(catalog, effectiveSave, action.id);
	let activeIdx = 0;
	for (let i = 0; i < bands.length; i++) {
		if (stats.actionLevel >= bands[i].minActionLevel) activeIdx = i;
	}
	return bands[activeIdx];
}

function getDownstreamConsumersForItem(
	catalog: Catalog,
	itemId: number,
	effectiveSave: EvaluatedSave | null,
): DownstreamConsumerRecord[] {
	const records: DownstreamConsumerRecord[] = [];
	const seenActionIds = new Set<number>();

	for (const action of catalog.actions) {
		const fixed = action.itemInputs.find((i) => i.itemId === itemId);
		const sel = action.selectableInputs.find((i) => i.itemId === itemId);
		const activeBand = getActiveMercantileBand(action, effectiveSave, catalog);
		const bandItem = activeBand?.items.find((i) => i.itemId === itemId);
		const anyBand = !bandItem
			? (action.requirementBands ?? []).find((b) => b.items.some((i) => i.itemId === itemId))
			: null;

		if (fixed || sel || bandItem || anyBand) {
			if (seenActionIds.has(action.id)) continue;
			seenActionIds.add(action.id);
			if (fixed) {
				const qty = `×${formatCompactQty(fixed.amount)}`;
				records.push({
					groupKey: "action",
					sortPrimary: action.progressionLevel,
					sortSecondary: action.id,
					amount: fixed.amount,
					edgeLabel: qty,
					inlineQty: qty,
					action,
				});
			} else if (sel) {
				const qty = `Reagent ×${formatCompactQty(sel.amount)}`;
				records.push({
					groupKey: "action",
					sortPrimary: action.progressionLevel,
					sortSecondary: action.id,
					amount: sel.amount,
					edgeLabel: qty,
					inlineQty: qty,
					action,
				});
			} else if (bandItem && activeBand) {
				const qty = `×${formatCompactQty(bandItem.amount)}`;
				records.push({
					groupKey: "action",
					sortPrimary: action.progressionLevel,
					sortSecondary: action.id,
					amount: bandItem.amount,
					edgeLabel: `AL ${activeBand.minActionLevel}+ · ${qty}`,
					inlinePrefix: `AL ${activeBand.minActionLevel}+`,
					inlineQty: qty,
					action,
				});
			} else if (anyBand) {
				const it = anyBand.items.find((i) => i.itemId === itemId)!;
				const qty = `×${formatCompactQty(it.amount)}`;
				records.push({
					groupKey: "action",
					sortPrimary: action.progressionLevel,
					sortSecondary: action.id,
					amount: it.amount,
					edgeLabel: `AL ${anyBand.minActionLevel}+ · ${qty}`,
					inlinePrefix: `AL ${anyBand.minActionLevel}+`,
					inlineQty: qty,
					action,
				});
			}
		}
	}

	for (const aspect of catalog.aspects) {
		const sig = aspect.sigils.find((s) => s.itemId === itemId);
		const drop = aspect.dungeonDrops.find((d) => d.itemId === itemId);
		const req = sig ?? drop;
		if (req) {
			const qty = `×${formatCompactQty(req.amount)}`;
			records.push({
				groupKey: "aspect",
				sortPrimary: aspect.tier,
				sortSecondary: aspect.aspectItemId,
				amount: req.amount,
				edgeLabel: qty,
				inlineQty: qty,
				aspect,
			});
		}
	}

	const seenDownstreamTransforms = new Set<string>();
	for (const t of catalog.itemTransforms) {
		// Deduplicate Aspect forge transforms (already represented by canonical Aspect entries)
		if (catalog.aspectByItemId.has(t.outputItemId)) continue;
		const costMatch = t.costItems.find((c) => c.itemId === itemId);
		if (t.inputItemId === itemId || costMatch) {
			const tKey = `${t.outputItemId}|${t.outputAmount}|${getTransformMultisetKey(t)}`;
			if (seenDownstreamTransforms.has(tKey)) continue;
			seenDownstreamTransforms.add(tKey);
			const amt = (t.inputItemId === itemId ? 1 : 0) + (costMatch?.amount ?? 0);
			const qty = `×${formatCompactQty(amt)}`;
			records.push({
				groupKey: "transform",
				sortPrimary: t.outputItemId,
				sortSecondary: t.inputItemId,
				amount: amt,
				edgeLabel: amt > 1 ? qty : "Transform",
				inlineQty: qty,
				transform: t,
			});
		}
	}

	for (const loc of catalog.locations) {
		if (loc.mysteriousArtifactId === itemId) {
			records.push({
				groupKey: "appraisal",
				sortPrimary: loc.artifactLevel ?? 1,
				sortSecondary: loc.id,
				amount: 1,
				edgeLabel: "Identify",
				inlineQty: `Lv ${loc.artifactLevel ?? 1}`,
				location: loc,
			});
		}
		const trib = loc.diplomacyTribute;
		if (trib) {
			if (trib.itemId !== ITEM_IDS.GOLD_SENTINEL && trib.itemId === itemId) {
				const qty = `×${formatCompactQty(trib.amount)}`;
				records.push({
					groupKey: "diplomacy",
					sortPrimary: loc.difficulty,
					sortSecondary: loc.id,
					amount: trib.amount,
					edgeLabel: `Tribute ${qty}`,
					inlineQty: qty,
					location: loc,
				});
			} else if (trib.additionalItem && trib.additionalItem.itemId === itemId) {
				const qty = `×${formatCompactQty(trib.additionalItem.amount)}`;
				records.push({
					groupKey: "diplomacy",
					sortPrimary: loc.difficulty,
					sortSecondary: loc.id,
					amount: trib.additionalItem.amount,
					edgeLabel: `Tribute ${qty}`,
					inlineQty: qty,
					location: loc,
				});
			}
		}
	}

	for (const spirit of catalog.spirits) {
		const cost = spirit.itemCosts.find((c) => c.itemId === itemId);
		if (cost) {
			const qty = `×${formatCompactQty(cost.amount)}`;
			records.push({
				groupKey: "spirit",
				sortPrimary: spirit.progressionLevel,
				sortSecondary: spirit.id,
				amount: cost.amount,
				edgeLabel: qty,
				inlineQty: qty,
				spirit,
			});
		}
	}

	return records;
}

class LazyStationCache {
	private scavenging: ScavengingData | null = null;
	private sigilry: SigilryData | null = null;
	private mercantile: MercantileData | null = null;
	private appraisal: AppraisalData | null = null;
	private scavengingByLoc: Map<number, ScavengingData["locations"][number]> | null = null;
	private sigilryByAction: Map<
		number,
		SigilryData["shapes"][number]["actionsBySubstrate"]["paper"]
	> | null = null;
	private mercantileByAction: Map<number, MercantileData["fundingActions"][number]> | null = null;
	private appraisalByLoc: Map<number, AppraisalData["artifacts"][number]> | null = null;
	private attunementManaRegen: number | null = null;

	constructor(
		private readonly catalog: Catalog,
		private readonly effectiveSave: EvaluatedSave | null,
	) {}

	getAttunementManaRegen(): number {
		if (this.attunementManaRegen === null) {
			const summary = evaluateSkillBonusSummary(
				this.catalog,
				this.effectiveSave,
				SKILL_IDS.ATTUNEMENT,
			);
			this.attunementManaRegen = Math.max(0.01, summary.mana?.manaRegen.effectiveValue ?? 1);
		}
		return this.attunementManaRegen;
	}

	getScavengingLocation(locationId: number) {
		if (!this.scavenging) {
			this.scavenging = evaluateScavengingData(this.catalog, this.effectiveSave);
			this.scavengingByLoc = new Map(this.scavenging.locations.map((l) => [l.location.id, l]));
		}
		return this.scavengingByLoc?.get(locationId);
	}

	getSigilryAction(actionId: number) {
		if (!this.sigilry) {
			this.sigilry = evaluateSigilryData(this.catalog, this.effectiveSave);
			this.sigilryByAction = new Map();
			for (const shape of this.sigilry.shapes) {
				for (const actView of Object.values(shape.actionsBySubstrate)) {
					this.sigilryByAction.set(actView.action.id, actView);
				}
			}
		}
		return this.sigilryByAction?.get(actionId);
	}

	getMercantileData(): MercantileData {
		if (!this.mercantile) {
			this.mercantile = evaluateMercantileData(this.catalog, this.effectiveSave);
			this.mercantileByAction = new Map(
				this.mercantile.fundingActions.map((a) => [a.action.id, a]),
			);
		}
		return this.mercantile;
	}

	getMercantileAction(actionId: number) {
		this.getMercantileData();
		return this.mercantileByAction?.get(actionId);
	}

	getAppraisalArtifact(locationId: number) {
		if (!this.appraisal) {
			this.appraisal = evaluateAppraisalData(this.catalog, this.effectiveSave);
			this.appraisalByLoc = new Map(this.appraisal.artifacts.map((a) => [a.locationId, a]));
		}
		return this.appraisalByLoc?.get(locationId);
	}
}

function getActionUpstreamInputs(
	action: ActionDef,
	effectiveSave: EvaluatedSave | null,
	catalog: Catalog,
): {
	fixed: { itemId: number; amount: number; bandLabel?: string }[];
	selectable: { itemId: number; amount: number }[];
} {
	const fixed: { itemId: number; amount: number; bandLabel?: string }[] = action.itemInputs.map(
		(i) => ({ itemId: i.itemId, amount: i.amount }),
	);
	const activeBand = getActiveMercantileBand(action, effectiveSave, catalog);
	if (activeBand) {
		for (const item of activeBand.items) {
			fixed.push({
				itemId: item.itemId,
				amount: item.amount,
				bandLabel: `AL ${activeBand.minActionLevel}+`,
			});
		}
	}
	const selectable = action.selectableInputs.map((i) => ({
		itemId: i.itemId,
		amount: i.amount,
	}));
	return { fixed, selectable };
}

function getActionDownstreamOutputs(
	action: ActionDef,
	includeSecondary: boolean,
): {
	itemId: number;
	amount: number;
	chance: number;
	isSecondary: boolean;
	isChromatic?: boolean;
}[] {
	const outputs: {
		itemId: number;
		amount: number;
		chance: number;
		isSecondary: boolean;
		isChromatic?: boolean;
	}[] = [];
	const seen = new Set<number>();

	if (action.sigilryOutcomes && action.sigilryOutcomes.length > 0) {
		for (const o of action.sigilryOutcomes) {
			if (seen.has(o.itemId)) continue;
			seen.add(o.itemId);
			outputs.push({ itemId: o.itemId, amount: o.amount, chance: o.chance, isSecondary: false });
		}
	}
	for (const o of action.itemOutputs) {
		if (seen.has(o.itemId)) continue;
		seen.add(o.itemId);
		outputs.push({ itemId: o.itemId, amount: o.amount, chance: o.chance, isSecondary: false });
	}
	if (action.chromaticRuneId != null && !seen.has(action.chromaticRuneId)) {
		seen.add(action.chromaticRuneId);
		outputs.push({
			itemId: action.chromaticRuneId,
			amount: 1,
			chance: 0.02,
			isSecondary: false,
			isChromatic: true,
		});
	}
	if (includeSecondary) {
		for (const f of action.failureOutputs) {
			if (seen.has(f.itemId)) continue;
			seen.add(f.itemId);
			outputs.push({
				itemId: f.itemId,
				amount: f.amount,
				chance: Math.max(0, 1 - (action.successRate ?? 1)),
				isSecondary: true,
			});
		}
	}
	return outputs;
}

export function buildAcquisitionGraph(
	catalog: Catalog,
	activeSave: EvaluatedSave | null,
	effectiveSave: EvaluatedSave | null,
	targetItemId: number,
	options: AcquisitionGraphOptions = {},
): AcquisitionGraphResult {
	const item = catalog.itemById.get(targetItemId);
	if (!item) {
		return {
			targetItemId,
			nodes: [],
			edges: [],
			nodeById: new Map(),
			secondarySourceCount: 0,
			autoRevealedSecondary: false,
			directUpstreamCount: 0,
			directDownstreamCount: 0,
			hasExpandedNodes: false,
		};
	}

	const realSave = activeSave?.isCodexSimulation ? null : activeSave;
	const expandedNodes = options.expandedNodes ?? new Set<string>();
	const showSecondarySources = options.showSecondarySources ?? false;
	const fanInLimit = Math.max(1, options.fanInLimit ?? DEFAULT_FAN_IN_LIMIT);
	const metricMode: AcquisitionMetricMode = options.metricMode ?? "drop";
	const stations = new LazyStationCache(catalog, effectiveSave);
	const effectiveStageElement = getEffectiveCombatStageElement(catalog, effectiveSave);
	const activePotion = getActivePotionSummary(catalog, effectiveSave);
	const effectiveAlchemyStrength = effectiveSave
		? getBonusEngine(catalog, effectiveSave).getSourceStrength("alchemy")
		: 1;

	const nodeById = new Map<string, AcquisitionGraphNode>();
	const edgeById = new Map<string, AcquisitionGraphEdge>();
	let sortCounter = 0;

	const registerNode = (node: Omit<AcquisitionGraphNode, "x" | "y" | "sortOrder">) => {
		const existing = nodeById.get(node.id);
		if (existing) {
			if (node.direction === "upstream") {
				existing.column = Math.min(existing.column, node.column);
			} else if (node.direction === "downstream") {
				existing.column = Math.max(existing.column, node.column);
			}
			if (!node.isSecondary) existing.isSecondary = false;
			return existing;
		}
		const created: AcquisitionGraphNode = {
			...node,
			x: 0,
			y: 0,
			sortOrder: sortCounter++,
		};
		nodeById.set(created.id, created);
		return created;
	};

	const registerEdge = (edge: AcquisitionGraphEdge) => {
		if (edge.source === edge.target) return;
		if (!edgeById.has(edge.id)) {
			edgeById.set(edge.id, edge);
		}
	};

	const buildItemNodeData = (
		itemDef: ItemDef,
		id: string,
		direction: GraphDirection,
		column: number,
		expandable: boolean,
		expanded: boolean,
		isSecondary: boolean,
		inline: { inlinePrefix?: string; inlineQty?: string; inlineChance?: string } = {},
		extraDetails: GraphDetailRow[] = [],
		farmingMetrics?: NodeFarmingMetrics,
	): Omit<AcquisitionGraphNode, "x" | "y" | "sortOrder"> => {
		const ownedQty = realSave ? (realSave.inventory.get(itemDef.id) ?? 0) : null;
		const discovered = realSave ? realSave.discoveredItems.has(itemDef.id) : false;
		const saveState: NodeSaveState =
			realSave === null ? "codex" : ownedQty! > 0 ? "owned" : "unowned";
		const isRoot = direction === "center";

		const rarityHex = RARITY_HEX[itemDef.rarity.toLowerCase()] ?? RARITY_HEX.common;
		const sourceColor = isRoot
			? SOURCE_COLORS.target
			: saveState === "owned"
				? "#10b981"
				: rarityHex;
		const color = isRoot
			? SOURCE_COLORS.target
			: saveState === "owned"
				? "#10b981"
				: saveState === "unowned"
					? "#475569"
					: rarityHex;
		const borderColor = isRoot
			? "#fde68a"
			: saveState === "owned"
				? "#6ee7b7"
				: saveState === "unowned"
					? "#334155"
					: "#94a3b8";

		const details: GraphDetailRow[] = [
			{
				label: "Category",
				value: `${capitalizeWord(itemDef.rarity)} ${formatRawItemCategory(itemDef.category)}`,
			},
		];
		if (realSave) {
			details.push({
				label: "Inventory",
				value:
					ownedQty! > 0
						? `Owned: ${ownedQty!.toLocaleString()}`
						: discovered
							? "Owned: 0 (Discovered)"
							: "Undiscovered",
			});
		}
		if (itemDef.sellValue > 0) {
			details.push({ label: "Base Sell", value: `${itemDef.sellValue.toLocaleString()}g` });
		}
		details.push(...extraDetails);

		return {
			id,
			direction,
			kind: isRoot ? "target_item" : "item",
			column,
			name: itemDef.name,
			label: itemDef.name,
			badge: isRoot ? "Target" : formatRawItemCategory(itemDef.category),
			inlinePrefix: inline.inlinePrefix,
			inlineQty: inline.inlineQty,
			inlineChance: inline.inlineChance,
			sourceColor,
			subtitle: `${capitalizeWord(itemDef.rarity)} · #${itemDef.id}`,
			route: isRoot ? null : `/items/${itemDef.id}`,
			expandable,
			expanded,
			isGroup: false,
			isSecondary,
			saveState,
			ownedQty,
			color,
			borderColor,
			shape: isRoot ? "diamond" : "circle",
			size: isRoot ? 8 : 5,
			details,
			entityId: itemDef.id,
		};
	};

	const buildActionNodeData = (
		action: ActionDef,
		id: string,
		direction: "upstream" | "downstream",
		column: number,
		sourceKind: string,
		expandable: boolean,
		expanded: boolean,
		isSecondary: boolean,
		inline: { inlinePrefix?: string; inlineQty?: string; inlineChance?: string } = {},
		extraDetails: GraphDetailRow[] = [],
		farmingMetrics?: NodeFarmingMetrics,
	): Omit<AcquisitionGraphNode, "x" | "y" | "sortOrder"> => {
		const skill = catalog.skillById.get(action.skillId);
		const skillName = skill?.name ?? `Skill ${action.skillId}`;
		const stats = evaluateActionStats(catalog, effectiveSave, action.id);
		const saveState: NodeSaveState =
			realSave === null ? "codex" : stats.unlocked ? "unlocked" : "locked";
		const skillColor =
			sourceKind === "action_failure"
				? SOURCE_COLORS.secondaryAction
				: (skill?.color ?? "#818cf8");
		const color = saveState === "locked" ? "#475569" : skillColor;
		const borderColor =
			saveState === "unlocked"
				? "#34d399"
				: saveState === "locked"
					? "#475569"
					: skillColor;

		const details: GraphDetailRow[] = [
			{
				label: "Skill",
				value: `${skillName} · Lv ${action.progressionLevel}`,
			},
		];
		if (realSave) {
			details.push({
				label: "Status",
				value: stats.unlocked
					? `Unlocked (Action Lv ${stats.actionLevel})`
					: `Locked (Requires ${skillName} Lv ${action.progressionLevel})`,
			});
		}
		if (stats.successRate != null) {
			details.push({
				label: "Success Rate",
				value: formatDropChance(stats.successRate.effectiveValue),
			});
		} else if (action.sigilryConfig) {
			const sigView = stations.getSigilryAction(action.id);
			if (sigView) {
				details.push({
					label: "Scribing Success",
					value: `${formatDropChance(sigView.successRate.effectiveValue)} (Harm ${Math.floor(sigView.harmonization.effectiveValue)}/${sigView.difficulty})`,
				});
			}
		}
		if (action.skillId === SKILL_IDS.ATTUNEMENT) {
			const synFactor = stats.rate.factors.find((f) => f.id === "2870:attunement:synergyRate");
			const mismatchFactor = stats.output.factors.find(
				(f) => f.bonusId === BONUS_IDS.ELEMENT_MISMATCH,
			);
			if (synFactor) {
				details.push({
					label: "Elemental Synergy",
					value: `Active (${capitalizeWord(effectiveStageElement)} · ×${Number(synFactor.value.toFixed(2))} rate)`,
				});
			} else if (mismatchFactor) {
				details.push({
					label: "Elemental Contrast",
					value: `Active (${capitalizeWord(effectiveStageElement)} · ×${Number(mismatchFactor.value.toFixed(2))} out)`,
				});
			} else if (
				effectiveStageElement === action.category &&
				realSave &&
				realSave.raw.shop?.attunementElementalSynergyPurchased !== true
			) {
				details.push({
					label: "Elemental Synergy",
					value: "Locked (Shop upgrade)",
				});
			}
		}
		if (action.requirementBands && action.requirementBands.length > 0) {
			const activeBand = getActiveMercantileBand(action, effectiveSave, catalog);
			if (activeBand) {
				details.push({
					label: realSave ? "Active Band" : "Band 1",
					value: `AL ${activeBand.minActionLevel}+ (${activeBand.gold.toLocaleString()}g)`,
				});
			}
		}
		details.push(...extraDetails);

		return {
			id,
			direction,
			kind: "action",
			column,
			name: action.name,
			label: action.name,
			badge: getActionBadge(sourceKind, skillName),
			inlinePrefix: inline.inlinePrefix,
			inlineQty: inline.inlineQty,
			inlineChance: inline.inlineChance,
			sourceColor: skillColor,
			farmingMetrics,
			subtitle: `${skillName} · Lv ${action.progressionLevel}`,
			route: `/skills?skill=${action.skillId}&action=${action.id}`,
			expandable,
			expanded,
			isGroup: false,
			isSecondary,
			saveState,
			ownedQty: null,
			color,
			borderColor,
			shape: "square",
			size: 5,
			details,
			entityId: action.id,
		};
	};

	const buildLocationNodeData = (
		loc: LocationDef,
		id: string,
		direction: "upstream" | "downstream",
		column: number,
		sourceKind: string,
		badge: string,
		isSecondary: boolean,
		inline: { inlineQty?: string; inlineChance?: string } = {},
		extraDetails: GraphDetailRow[] = [],
		farmingMetrics?: NodeFarmingMetrics,
		isAvailableOverride?: boolean,
	): Omit<AcquisitionGraphNode, "x" | "y" | "sortOrder"> => {
		const locStatus = realSave ? getLocationStatus(loc.id, realSave) : null;
		const saveState: NodeSaveState =
			realSave === null
				? "codex"
				: isAvailableOverride === false
					? "locked"
					: locStatus === "conquered"
						? "conquered"
						: locStatus === "accessible"
							? "accessible"
							: "locked";
		const sourceColor =
			sourceKind === "diplomacy"
				? SOURCE_COLORS.diplomacy
				: (LOCATION_SOURCE_COLORS[sourceKind] ?? SOURCE_COLORS.combatDrop);
		const color = saveState === "locked" ? "#475569" : sourceColor;
		const borderColor =
			saveState === "conquered"
				? "#34d399"
				: saveState === "accessible"
					? "#fbbf24"
					: saveState === "locked"
						? "#475569"
						: sourceColor;

		const details: GraphDetailRow[] = [
			{
				label: loc.isDungeon ? "Dungeon" : "Location",
				value: `${capitalizeWord(loc.element)} · Difficulty ${loc.difficulty}`,
			},
		];
		if (realSave) {
			const victories = realSave.locationVictories.get(loc.id) ?? 0;
			details.push({
				label: "Conquest",
				value:
					saveState === "conquered"
						? `Conquered (${victories.toLocaleString()}/${loc.conquestRequired})`
						: saveState === "accessible"
							? `Accessible (${victories.toLocaleString()}/${loc.conquestRequired})`
							: "Locked",
			});
		}
		if (sourceKind === "combat_drop" && activePotion) {
			const effDmg = 1 + (activePotion.damageMultiplier - 1) * effectiveAlchemyStrength;
			const effCast = activePotion.wizardCastSpeedBonus * effectiveAlchemyStrength;
			const parts = [`×${Number(effDmg.toFixed(2))} dmg`];
			if (effCast > 0) parts.push(`+${Number((effCast * 100).toFixed(1))}% cast`);
			details.push({
				label: "Active Flask",
				value: `${activePotion.name} (${parts.join(" · ")})`,
			});
		}
		details.push(...extraDetails);

		return {
			id,
			direction,
			kind: loc.isDungeon ? "dungeon" : "location",
			column,
			name: loc.name,
			label: loc.name,
			badge,
			inlinePrefix: `(${loc.difficulty})`,
			inlineQty: inline.inlineQty,
			inlineChance: inline.inlineChance,
			sourceColor,
			farmingMetrics,
			subtitle: `${loc.isDungeon ? "Dungeon" : "Location"} · Diff ${loc.difficulty}`,
			route: `/locations?loc=${loc.id}`,
			expandable: false,
			expanded: false,
			isGroup: false,
			isSecondary,
			saveState,
			ownedQty: null,
			color,
			borderColor,
			shape: loc.isDungeon ? "diamond" : "triangle",
			size: 5,
			details,
			entityId: loc.id,
		};
	};

	const buildGroupNodeData = (
		id: string,
		direction: "upstream" | "downstream",
		column: number,
		badge: string,
		name: string,
		count: number,
		expanded: boolean,
		isSecondary: boolean,
		subtitle: string,
		sourceColor: string = SOURCE_COLORS.group,
		inlineChance?: string,
		farmingMetrics?: NodeFarmingMetrics,
		extraDetails: GraphDetailRow[] = [],
		saveState: NodeSaveState = "codex",
	): Omit<AcquisitionGraphNode, "x" | "y" | "sortOrder"> => {
		return {
			id,
			direction,
			kind: "group",
			column,
			name,
			label: name,
			badge,
			inlineChance,
			sourceColor,
			farmingMetrics,
			subtitle,
			route: null,
			expandable: true,
			expanded,
			isGroup: true,
			groupCount: count,
			isSecondary,
			saveState,
			ownedQty: null,
			color: saveState === "locked" ? "#475569" : sourceColor,
			borderColor: saveState === "locked" ? "#475569" : sourceColor,
			shape: "rectangle",
			size: 5,
			details: [
				{
					label: "Grouped",
					value: `${count} entries`,
				},
				...extraDetails,
				{
					label: "Action",
					value: expanded
						? `Click the − button to collapse all ${count} entries`
						: `Click the + button to expand all ${count} entries`,
				},
			],
		};
	};

	// --- Step 1: Register root target item ---
	const rootId = `root:item:${item.id}`;
	const targetDedupSources = deduplicateItemSources(item);
	const targetPrimary = targetDedupSources.filter((s) => !SECONDARY_SOURCE_KINDS.has(s.kind));
	const targetSecondary = targetDedupSources.filter((s) => SECONDARY_SOURCE_KINDS.has(s.kind));
	const autoRevealedSecondary =
		!showSecondarySources && targetPrimary.length === 0 && targetSecondary.length > 0;
	const targetActiveSources =
		showSecondarySources || autoRevealedSecondary ? targetDedupSources : targetPrimary;

	const targetDownstream = getDownstreamConsumersForItem(catalog, item.id, effectiveSave);

	registerNode(buildItemNodeData(item, rootId, "center", 0, false, false, false));

	// --- Step 2: Upstream recursive expansion (leftward) ---
	const expandedUpstreamItems = new Set<string>();
	const expandedUpstreamProducers = new Set<string>();

	const expandUpstreamProducer = (
		producerId: string,
		source: AcquisitionSource,
		producerColumn: number,
		ancestors: ReadonlySet<number>,
		ancestorProducers: ReadonlySet<string>,
		isSecondaryBranch: boolean,
	) => {
		if (expandedUpstreamProducers.has(producerId)) return;
		expandedUpstreamProducers.add(producerId);

		const nextAncestorProducers = new Set(ancestorProducers);
		nextAncestorProducers.add(producerId);

		const ingredientCol = producerColumn - 1;
		const addIngredientItem = (
			ingredientId: number,
			edgeLabel: string,
			inline: { inlinePrefix?: string; inlineQty?: string; inlineChance?: string } = {},
			extraDetails: GraphDetailRow[] = [],
		) => {
			const ingItem = catalog.itemById.get(ingredientId);
			if (!ingItem) return;

			if (ancestors.has(ingredientId)) {
				const cycleId = `up:cycle:${producerId}:${ingredientId}`;
				registerNode(
					buildItemNodeData(
						ingItem,
						cycleId,
						"upstream",
						ingredientCol,
						false,
						false,
						isSecondaryBranch,
						inline,
						[...extraDetails, { label: "Cycle", value: "Already present closer to target" }],
					),
				);
				registerEdge({
					id: `${cycleId}->${producerId}`,
					source: cycleId,
					target: producerId,
					label: edgeLabel,
					isSecondary: isSecondaryBranch,
					direction: "upstream",
					color: isSecondaryBranch ? "#64748b" : "#94a3b8",
				});
				return;
			}

			const ingNodeId = `up:item:${ingredientId}`;
			const ingSources = getActiveSourcesForUpstreamItem(ingItem);
			const canExpand = ingSources.length > 0;
			const isExpanded = canExpand && expandedNodes.has(ingNodeId);

			registerNode(
				buildItemNodeData(
					ingItem,
					ingNodeId,
					"upstream",
					ingredientCol,
					canExpand,
					isExpanded,
					isSecondaryBranch,
					inline,
					extraDetails,
				),
			);
			registerEdge({
				id: `${ingNodeId}->${producerId}`,
				source: ingNodeId,
				target: producerId,
				label: edgeLabel,
				isSecondary: isSecondaryBranch,
				direction: "upstream",
				color: isSecondaryBranch ? "#64748b" : "#94a3b8",
			});

			if (isExpanded) {
				const nextAncestors = new Set(ancestors);
				nextAncestors.add(ingredientId);
				expandUpstreamItem(
					ingItem,
					ingNodeId,
					ingredientCol,
					nextAncestors,
					nextAncestorProducers,
					false,
				);
			}
		};

		switch (source.kind) {
			case "action":
			case "action_failure":
			case "chromatic_proc":
			case "sigilry":
			case "epiphany":
			case "stone_seeker":
			case "commodity_swap": {
				const action = catalog.actionById.get(source.actionId);
				if (!action) return;
				const { fixed, selectable } = getActionUpstreamInputs(action, effectiveSave, catalog);
				for (const inp of fixed) {
					const qty = `×${formatCompactQty(inp.amount)}`;
					const label = inp.bandLabel ? `${inp.bandLabel} · ${qty}` : qty;
					addIngredientItem(inp.itemId, label, {
						inlinePrefix: inp.bandLabel,
						inlineQty: qty,
					});
				}
				if (selectable.length > 0) {
					const selGroupId = `up:sel:${producerId}`;
					const selExpanded = expandedNodes.has(selGroupId);
					registerNode(
						buildGroupNodeData(
							selGroupId,
							"upstream",
							ingredientCol,
							"Reagents",
							`Any 1 of ${selectable.length} Reagents`,
							selectable.length,
							selExpanded,
							isSecondaryBranch,
							"Selectable reagent slot",
						),
					);
					registerEdge({
						id: `${selGroupId}->${producerId}`,
						source: selGroupId,
						target: producerId,
						label: `1 of ${selectable.length}`,
						isSecondary: isSecondaryBranch,
						direction: "upstream",
						color: "#d97706",
					});
					if (selExpanded) {
						const reagentCol = ingredientCol - 1;
						for (const sel of selectable) {
							const qty = `×${formatCompactQty(sel.amount)}`;
							const ingItem = catalog.itemById.get(sel.itemId);
							if (!ingItem) continue;
							const ingNodeId = `up:item:${sel.itemId}`;
							const ingSources = getActiveSourcesForUpstreamItem(ingItem);
							const canExpand = !ancestors.has(sel.itemId) && ingSources.length > 0;
							const isExpanded = canExpand && expandedNodes.has(ingNodeId);
							const nodeId = ancestors.has(sel.itemId)
								? `up:cycle:${selGroupId}:${sel.itemId}`
								: ingNodeId;
							registerNode(
								buildItemNodeData(
									ingItem,
									nodeId,
									"upstream",
									reagentCol,
									canExpand,
									isExpanded,
									isSecondaryBranch,
									{ inlineQty: qty },
								),
							);
							registerEdge({
								id: `${nodeId}->${selGroupId}`,
								source: nodeId,
								target: selGroupId,
								label: qty,
								isSecondary: isSecondaryBranch,
								direction: "upstream",
								color: isSecondaryBranch ? "#64748b" : "#d97706",
							});
							if (isExpanded) {
								const nextAncestors = new Set(ancestors);
								nextAncestors.add(sel.itemId);
								expandUpstreamItem(
									ingItem,
									nodeId,
									reagentCol,
									nextAncestors,
									nextAncestorProducers,
									false,
								);
							}
						}
					}
				}
				return;
			}
			case "aspect_forge": {
				for (const s of source.sigils) {
					const qty = `×${formatCompactQty(s.amount)}`;
					addIngredientItem(s.itemId, qty, { inlineQty: qty }, [
						{ label: "Forge Role", value: capitalizeWord(s.role) },
					]);
				}
				for (const d of source.dungeonDrops) {
					const qty = `×${formatCompactQty(d.amount)}`;
					addIngredientItem(d.itemId, qty, { inlineQty: qty }, [
						{ label: "Forge Role", value: "Dungeon Boss Drop" },
					]);
				}
				return;
			}
			case "appraisal_identify": {
				addIngredientItem(source.inputItemId, "Identify ×1", { inlineQty: "×1" });
				return;
			}
			case "item_transform": {
				const amounts = new Map<number, number>();
				amounts.set(source.inputItemId, 1);
				for (const c of source.costItems) {
					amounts.set(c.itemId, (amounts.get(c.itemId) ?? 0) + c.amount);
				}
				for (const [ingId, amt] of amounts) {
					const qty = `×${formatCompactQty(amt)}`;
					addIngredientItem(ingId, qty, { inlineQty: qty });
				}
				return;
			}
			default:
				return;
		}
	};

	const getActiveSourcesForUpstreamItem = (it: ItemDef): AcquisitionSource[] => {
		const dedup = deduplicateItemSources(it);
		if (showSecondarySources) return dedup;
		const primary = dedup.filter((s) => !SECONDARY_SOURCE_KINDS.has(s.kind));
		return primary.length > 0 ? primary : dedup;
	};

	interface EvaluatedSourceSummary {
		effAmount: number;
		effChance: number;
		available: boolean;
		farmingMetrics?: NodeFarmingMetrics;
		extraDetails: GraphDetailRow[];
	}

	const evaluateUpstreamSourceSummary = (
		source: AcquisitionSource,
		targetItem: ItemDef,
	): EvaluatedSourceSummary | null => {
		switch (source.kind) {
			case "action":
			case "action_failure":
			case "chromatic_proc":
			case "sigilry":
			case "epiphany":
			case "stone_seeker":
			case "commodity_swap": {
				const action = catalog.actionById.get(source.actionId);
				if (!action) return null;
				const stats = evaluateActionStats(catalog, effectiveSave, action.id);
				// stats.output.effectiveValue already embeds stats.compression when rawDurationMs < 50;
				// strip compression here so logical cyclesPerMin applies compression exactly once (and mana-capped Attunement gets no free compression).
				const perCompletionOutput =
					stats.compression > 1
						? Math.max(1, stats.output.effectiveValue / stats.compression)
						: stats.output.effectiveValue;
				let effAmount = source.amount;
				let effChance = source.chance;
				let effectiveDurationMs = Math.max(50, stats.durationMs);
				let available = realSave === null ? true : stats.unlocked;
				const extraDetails: GraphDetailRow[] = [];

				if (source.kind === "sigilry") {
					const sigView = stations.getSigilryAction(action.id);
					const outView = sigView?.outcomes.find((o) => o.itemId === targetItem.id);
					if (sigView && outView) {
						effAmount = outView.amount;
						effChance = sigView.successRate.effectiveValue * outView.effectiveChance;
						effectiveDurationMs = Math.max(
							50,
							stats.durationMs +
								(1 - sigView.successRate.effectiveValue) * sigView.backfireStunMs,
						);
					}
				} else if (source.kind === "chromatic_proc") {
					const rawChance = realSave
						? (stats.chromaticChance?.effectiveValue ?? 0)
						: source.chance;
					if (rawChance > 1) {
						effAmount = source.amount * rawChance;
						effChance = 1;
					} else {
						effAmount = source.amount;
						effChance = Math.max(0, rawChance);
					}
				} else if (source.kind === "commodity_swap") {
					const mercData = stations.getMercantileData();
					const mercAct = stations.getMercantileAction(action.id);
					const swap = mercAct?.commoditySwaps.find((s) => s.itemId === targetItem.id);
					if (swap) {
						effAmount = swap.effectiveAmount;
						if (realSave !== null) {
							const swapActive = swap.unlocked && mercData.commoditySwapChance > 0;
							effChance = swapActive ? mercData.commoditySwapChance * swap.chance : 0;
							available = stats.unlocked && swapActive;
						} else {
							effChance = swap.chance;
						}
						extraDetails.push({
							label: "Swap Tier",
							value: `Tier ${swap.minTier}+ (${swap.unlocked ? "Unlocked" : `Locked — Max Tier ${mercData.commoditySwapMaxTier}`})`,
						});
						if (realSave !== null) {
							extraDetails.push({
								label: "Swap Trigger",
								value: formatDropChance(mercData.commoditySwapChance),
							});
						}
					}
				} else if (source.kind === "action_failure") {
					effAmount = source.amount * perCompletionOutput;
					if (stats.successRate) {
						effChance = Math.max(0, 1 - stats.successRate.effectiveValue);
					}
				} else if (source.kind === "action") {
					if (
						action.skillId === SKILL_IDS.MERCANTILE &&
						targetItem.id === ITEM_IDS.MERCHANT_SEAL
					) {
						const mercAct = stations.getMercantileAction(action.id);
						const rawSealOut = mercAct?.sealOutput.effectiveValue;
						effAmount =
							rawSealOut != null
								? stats.compression > 1
									? Math.max(1, rawSealOut / stats.compression)
									: rawSealOut
								: source.amount * perCompletionOutput;
					} else {
						effAmount = source.amount * perCompletionOutput;
					}
					if (stats.successRate) {
						effChance = source.chance * stats.successRate.effectiveValue;
					}
				}

				const uncappedCyclesPerMin =
					(60_000 / effectiveDurationMs) *
					stats.compression *
					(1 + stats.echo.effectiveValue);

				let cyclesPerMin = uncappedCyclesPerMin;
				let manaLimited = false;
				let manaNeededPerSec: number | undefined;
				let manaRegenPerSec: number | undefined;

				if (action.skillId === SKILL_IDS.ATTUNEMENT && stats.manaCost != null) {
					manaRegenPerSec = stations.getAttunementManaRegen();
					const effManaCost = Math.max(1e-6, stats.manaCost.effectiveValue);
					manaNeededPerSec = (uncappedCyclesPerMin / 60) * effManaCost;
					const manaCapCyclesPerMin = (manaRegenPerSec * 60) / effManaCost;
					if (manaCapCyclesPerMin < uncappedCyclesPerMin - 1e-6) {
						manaLimited = true;
						cyclesPerMin = manaCapCyclesPerMin;
					}
				}

				const itemsPerMin = cyclesPerMin * effAmount * effChance;
				const itemsPerHour = itemsPerMin * 60;
				const farmingMetrics: NodeFarmingMetrics = {
					kind: "timed",
					itemsPerMin,
					itemsPerHour,
					cyclesPerMin,
					manaLimited,
					manaNeededPerSec,
					manaRegenPerSec,
				};

				extraDetails.push({
					label: "Yield",
					value: formatEdgeRate(effAmount, effChance),
				});
				extraDetails.push({
					label: "Expected Rate",
					value: `${formatItemsPerTime(itemsPerMin)} (${formatCompactScale(itemsPerHour)}/hr)`,
				});
				const cycleNotes: string[] = [];
				if (stats.compression > 1.005) {
					cycleNotes.push(`×${formatCompactQty(stats.compression)} comp`);
				}
				if (stats.echo.effectiveValue > 0.001) {
					cycleNotes.push(`+${formatDropChance(stats.echo.effectiveValue)} Echo`);
				}
				extraDetails.push({
					label: "Cycles / min",
					value: `${formatCompactScale(cyclesPerMin)}/m${cycleNotes.length > 0 ? ` (${cycleNotes.join(", ")})` : ""}`,
				});
				if (manaNeededPerSec != null && manaRegenPerSec != null) {
					extraDetails.push({
						label: "Mana Sustain",
						value: `${manaLimited ? "Mana-limited · " : ""}${formatCompactScale(manaNeededPerSec)}/s vs ${formatCompactScale(manaRegenPerSec)}/s`,
					});
				}

				return {
					effAmount,
					effChance,
					available,
					farmingMetrics,
					extraDetails,
				};
			}
			case "combat_drop":
			case "first_victory":
			case "conquest_reward": {
				const loc = catalog.locationById.get(source.locationId);
				if (!loc) return null;
				let effChance = source.chance;
				let effAmount = source.amount;
				const extraDetails: GraphDetailRow[] = [];
				let farmingMetrics: NodeFarmingMetrics | undefined;
				let available = true;

				if (source.kind === "combat_drop") {
					const locStats = evaluateLocationStats(catalog, effectiveSave, loc.id);
					available = realSave === null ? true : locStats.status !== "locked";
					const dropStats = locStats.drops.find((d) => d.itemId === targetItem.id);
					if (dropStats) {
						effChance = dropStats.chance.effectiveValue;
						effAmount = dropStats.quantity.effectiveValue;
					}
					const itemsPerKill = effAmount * effChance;
					const enemyHp = locStats.enemyHp.effectiveValue;
					const hpPerItem =
						itemsPerKill > 0 && enemyHp > 0 ? enemyHp / itemsPerKill : undefined;
					farmingMetrics = {
						kind: "combat",
						itemsPerKill,
						enemyHp,
						hpPerItem,
					};
					extraDetails.push({
						label: "Drop Rate",
						value: formatEdgeRate(effAmount, effChance),
					});
					extraDetails.push({
						label: "Expected / Kill",
						value: formatItemsPerKill(itemsPerKill),
					});
					if (enemyHp > 0) {
						extraDetails.push({
							label: "Enemy HP",
							value: formatCompactScale(enemyHp),
						});
					}
					if (hpPerItem != null) {
						extraDetails.push({
							label: "HP / Item",
							value: formatHpPerItem(hpPerItem),
						});
					}
				} else if (source.kind === "first_victory") {
					const claimed = realSave?.claimedFirstTimeRewards.has(loc.id) ?? false;
					available = realSave === null ? true : !claimed && getLocationStatus(loc.id, realSave) !== "locked";
					extraDetails.push({
						label: "One-Time Reward",
						value: realSave ? (claimed ? "Already Claimed" : "Unclaimed") : "First Victory",
					});
					extraDetails.push({
						label: "Drop Rate",
						value: formatEdgeRate(effAmount, effChance),
					});
				} else {
					const claimed =
						(realSave?.claimedConqueredRewards.has(loc.id) ||
							realSave?.conqueredLocations.has(loc.id)) ??
						false;
					available = realSave === null ? true : !claimed && getLocationStatus(loc.id, realSave) !== "locked";
					extraDetails.push({
						label: "One-Time Reward",
						value: realSave ? (claimed ? "Already Claimed" : "Unclaimed") : "On Conquest",
					});
					extraDetails.push({
						label: "Drop Rate",
						value: formatEdgeRate(effAmount, effChance),
					});
				}

				return {
					effAmount,
					effChance,
					available,
					farmingMetrics,
					extraDetails,
				};
			}
			case "scavenging":
			case "scavenging_artifact": {
				const loc = catalog.locationById.get(source.locationId);
				if (!loc) return null;
				const scavLoc = stations.getScavengingLocation(loc.id);
				let effChance = source.chance;
				let effAmount = source.amount;
				const extraDetails: GraphDetailRow[] = [];

				if (source.kind === "scavenging_artifact" && scavLoc) {
					effChance = scavLoc.artifactChance.effectiveValue;
					effAmount = scavLoc.outputBreakdown.effectiveValue;
					extraDetails.push({
						label: "Scavenging Lv",
						value: `Lv ${scavLoc.scavLevel}`,
					});
				} else if (source.kind === "scavenging" && scavLoc) {
					const matDrop = scavLoc.materialDrops.find((d) => d.itemId === targetItem.id);
					if (matDrop) {
						effChance = matDrop.chance;
						effAmount = matDrop.effectiveAmount;
					}
				}

				const durationMs = Math.max(50, scavLoc?.stats.durationMs ?? 3000);
				const compression = scavLoc?.stats.compression ?? 1;
				const echo = scavLoc?.stats.echo.effectiveValue ?? 0;
				// scavLoc.outputBreakdown / matDrop.effectiveAmount already embed 50 ms compression;
				// multiply by per-tick cycle rate (without duplicating compression) for exact items/min.
				const ticksPerMin = (60_000 / durationMs) * (1 + echo);
				const cyclesPerMin = ticksPerMin * compression;
				const itemsPerMin = ticksPerMin * effAmount * effChance;
				const itemsPerHour = itemsPerMin * 60;
				const farmingMetrics: NodeFarmingMetrics = {
					kind: "timed",
					itemsPerMin,
					itemsPerHour,
					cyclesPerMin,
				};

				extraDetails.push({
					label: "Scavenging Yield",
					value: formatEdgeRate(effAmount, effChance),
				});
				extraDetails.push({
					label: "Expected Rate",
					value: `${formatItemsPerTime(itemsPerMin)} (${formatCompactScale(itemsPerHour)}/hr)`,
				});
				extraDetails.push({
					label: "Cycles / min",
					value: `${formatCompactScale(cyclesPerMin)}/m`,
				});

				return {
					effAmount,
					effChance,
					available: realSave === null ? true : Boolean(scavLoc?.unlocked),
					farmingMetrics,
					extraDetails,
				};
			}
			default:
				return null;
		}
	};

	const emitUpstreamSource = (
		source: AcquisitionSource,
		targetItem: ItemDef,
		targetNodeId: string,
		producerCol: number,
		ancestors: ReadonlySet<number>,
		ancestorProducers: ReadonlySet<string>,
		precomputed?: EvaluatedSourceSummary | null,
	) => {
		const isSecondary = SECONDARY_SOURCE_KINDS.has(source.kind);

		switch (source.kind) {
			case "action":
			case "action_failure":
			case "chromatic_proc":
			case "sigilry":
			case "epiphany":
			case "stone_seeker":
			case "commodity_swap": {
				const action = catalog.actionById.get(source.actionId);
				if (!action) return;
				const summary = precomputed ?? evaluateUpstreamSourceSummary(source, targetItem);
				if (!summary) return;
				const canonicalProducerId = `up:act:${source.kind}:${action.id}`;
				const isCycle = ancestorProducers.has(canonicalProducerId);
				const producerId = isCycle
					? `up:cycle:${targetNodeId}:${canonicalProducerId}`
					: canonicalProducerId;
				const { fixed, selectable } = getActionUpstreamInputs(action, effectiveSave, catalog);
				const canExpand = !isCycle && (fixed.length > 0 || selectable.length > 0);
				const isExpanded = canExpand && expandedNodes.has(producerId);

				const inline =
					metricMode === "rate" && summary.farmingMetrics?.itemsPerMin != null
						? {
								inlineQty: summary.farmingMetrics.manaLimited ? "Mana cap" : undefined,
								inlineChance: formatItemsPerTime(summary.farmingMetrics.itemsPerMin),
							}
						: splitInlineRate(summary.effAmount, summary.effChance, true);

				const extraActionDetails = isCycle
					? [...summary.extraDetails, { label: "Cycle", value: "Already present closer to target" }]
					: summary.extraDetails;
				const nodeData = buildActionNodeData(
					action,
					producerId,
					"upstream",
					producerCol,
					source.kind,
					canExpand,
					isExpanded,
					isSecondary,
					inline,
					extraActionDetails,
					summary.farmingMetrics,
				);
				if (realSave !== null && !summary.available) {
					nodeData.saveState = "locked";
					nodeData.color = "#475569";
					nodeData.borderColor = "#475569";
				}
				registerNode(nodeData);
				registerEdge({
					id: `${producerId}->${targetNodeId}`,
					source: producerId,
					target: targetNodeId,
					label: formatEdgeRate(summary.effAmount, summary.effChance),
					isSecondary,
					direction: "upstream",
					color: isSecondary ? "#64748b" : nodeData.sourceColor,
				});

				if (isExpanded) {
					expandUpstreamProducer(
						producerId,
						source,
						producerCol,
						ancestors,
						ancestorProducers,
						isSecondary,
					);
				}
				return;
			}
			case "combat_drop":
			case "first_victory":
			case "conquest_reward": {
				const loc = catalog.locationById.get(source.locationId);
				if (!loc) return;
				const summary = precomputed ?? evaluateUpstreamSourceSummary(source, targetItem);
				if (!summary) return;
				const producerId = `up:loc:${source.kind}:${loc.id}`;

				const inline =
					metricMode === "rate" &&
					summary.farmingMetrics?.kind === "combat" &&
					summary.farmingMetrics.itemsPerKill != null
						? {
								inlineQty: formatItemsPerKill(summary.farmingMetrics.itemsPerKill),
								inlineChance:
									summary.farmingMetrics.hpPerItem != null
										? formatHpPerItem(summary.farmingMetrics.hpPerItem)
										: undefined,
							}
						: splitInlineRate(summary.effAmount, summary.effChance, true);

				const nodeData = buildLocationNodeData(
					loc,
					producerId,
					"upstream",
					producerCol,
					source.kind,
					LOCATION_BADGES[source.kind] ?? "Location",
					isSecondary,
					inline,
					summary.extraDetails,
					summary.farmingMetrics,
				);
				registerNode(nodeData);
				registerEdge({
					id: `${producerId}->${targetNodeId}`,
					source: producerId,
					target: targetNodeId,
					label: formatEdgeRate(summary.effAmount, summary.effChance),
					isSecondary,
					direction: "upstream",
					color: isSecondary ? "#64748b" : nodeData.sourceColor,
				});
				return;
			}
			case "scavenging":
			case "scavenging_artifact": {
				const loc = catalog.locationById.get(source.locationId);
				if (!loc) return;
				const summary = precomputed ?? evaluateUpstreamSourceSummary(source, targetItem);
				if (!summary) return;
				const producerId = `up:loc:${source.kind}:${loc.id}`;

				const inline =
					metricMode === "rate" && summary.farmingMetrics?.itemsPerMin != null
						? {
								inlineChance: formatItemsPerTime(summary.farmingMetrics.itemsPerMin),
							}
						: splitInlineRate(summary.effAmount, summary.effChance, true);

				const nodeData = buildLocationNodeData(
					loc,
					producerId,
					"upstream",
					producerCol,
					source.kind,
					LOCATION_BADGES[source.kind] ?? "Scavenging",
					isSecondary,
					inline,
					summary.extraDetails,
					summary.farmingMetrics,
					summary.available,
				);
				registerNode(nodeData);
				registerEdge({
					id: `${producerId}->${targetNodeId}`,
					source: producerId,
					target: targetNodeId,
					label: formatEdgeRate(summary.effAmount, summary.effChance),
					isSecondary,
					direction: "upstream",
					color: isSecondary ? "#64748b" : nodeData.sourceColor,
				});
				return;
			}
			case "appraisal_identify": {
				const loc = catalog.locationById.get(source.locationId);
				const inputItem = catalog.itemById.get(source.inputItemId);
				const producerId = `up:app:${source.locationId}:${source.inputItemId}`;
				const isExpanded = expandedNodes.has(producerId);
				const appEntry = stations.getAppraisalArtifact(source.locationId);
				const saveState: NodeSaveState =
					realSave === null ? "codex" : appEntry?.unlocked ? "unlocked" : "locked";
				const name = loc?.name ?? `Loc #${source.locationId}`;
				const inline = splitInlineRate(source.amount, source.chance, false);

				registerNode({
					id: producerId,
					direction: "upstream",
					kind: "appraisal",
					column: producerCol,
					name,
					label: name,
					badge: "Appraisal",
					inlinePrefix: `Lv ${source.artifactLevel}`,
					inlineQty: inline.inlineQty,
					inlineChance: inline.inlineChance,
					sourceColor: SOURCE_COLORS.appraisal,
					subtitle: `Appraisal Lv ${source.artifactLevel} · ${inputItem?.name ?? "Artifact"}`,
					route: `/skills?skill=${SKILL_IDS.APPRAISAL}`,
					expandable: true,
					expanded: isExpanded,
					isGroup: false,
					isSecondary,
					saveState,
					ownedQty: null,
					color: saveState === "locked" ? "#475569" : SOURCE_COLORS.appraisal,
					borderColor: saveState === "unlocked" ? "#34d399" : SOURCE_COLORS.appraisal,
					shape: "square",
					size: 5,
					details: [
						{ label: "Requires", value: inputItem?.name ?? `Item #${source.inputItemId}` },
						{ label: "Appraisal Level", value: `Lv ${source.artifactLevel}` },
						{ label: "Identify Chance", value: formatDropChance(source.chance) },
					],
					entityId: source.locationId,
				});
				registerEdge({
					id: `${producerId}->${targetNodeId}`,
					source: producerId,
					target: targetNodeId,
					label: formatEdgeRate(source.amount, source.chance),
					isSecondary,
					direction: "upstream",
					color: SOURCE_COLORS.appraisal,
				});
				if (isExpanded) {
					expandUpstreamProducer(
						producerId,
						source,
						producerCol,
						ancestors,
						ancestorProducers,
						isSecondary,
					);
				}
				return;
			}
			case "aspect_forge": {
				const producerId = `up:asp:${targetItem.id}`;
				const isExpanded = expandedNodes.has(producerId);
				const name = `Tier ${source.tier} ${capitalizeWord(source.shape)} Forge`;
				registerNode({
					id: producerId,
					direction: "upstream",
					kind: "aspect_forge",
					column: producerCol,
					name,
					label: name,
					badge: "Aspect Forge",
					inlineQty: `×${formatCompactQty(source.amount)}`,
					sourceColor: SOURCE_COLORS.aspectForge,
					subtitle: `${source.sigils.length} Sigils + ${source.dungeonDrops.length} Boss Drops`,
					route: null,
					expandable: true,
					expanded: isExpanded,
					isGroup: false,
					isSecondary,
					saveState: "codex",
					ownedQty: null,
					color: SOURCE_COLORS.aspectForge,
					borderColor: "#fde68a",
					shape: "square",
					size: 5,
					details: [
						{ label: "Forge Tier", value: `Tier ${source.tier} (${capitalizeWord(source.shape)})` },
						{
							label: "Ingredients",
							value: `${source.sigils.length} Sigils + ${source.dungeonDrops.length} Dungeon drops`,
						},
					],
				});
				registerEdge({
					id: `${producerId}->${targetNodeId}`,
					source: producerId,
					target: targetNodeId,
					label: `×${formatCompactQty(source.amount)}`,
					isSecondary,
					direction: "upstream",
					color: SOURCE_COLORS.aspectForge,
				});
				if (isExpanded) {
					expandUpstreamProducer(
						producerId,
						source,
						producerCol,
						ancestors,
						ancestorProducers,
						isSecondary,
					);
				}
				return;
			}
			case "gold_shop": {
				const producerId = `up:shop:${targetItem.id}`;
				registerNode({
					id: producerId,
					direction: "upstream",
					kind: "gold_shop",
					column: producerCol,
					name: source.label,
					label: source.label,
					badge: "Gold Shop",
					inlineQty: `${source.goldCost.toLocaleString()}g`,
					sourceColor: SOURCE_COLORS.goldShop,
					subtitle: `${source.goldCost.toLocaleString()}g`,
					route: null,
					expandable: false,
					expanded: false,
					isGroup: false,
					isSecondary,
					saveState: realSave ? "unlocked" : "codex",
					ownedQty: null,
					color: SOURCE_COLORS.goldShop,
					borderColor: "#fef08a",
					shape: "square",
					size: 5,
					details: [
						{ label: "Shop", value: source.label },
						{ label: "Cost", value: `${source.goldCost.toLocaleString()}g` },
					],
				});
				registerEdge({
					id: `${producerId}->${targetNodeId}`,
					source: producerId,
					target: targetNodeId,
					label: `${source.goldCost.toLocaleString()}g`,
					isSecondary,
					direction: "upstream",
					color: SOURCE_COLORS.goldShop,
				});
				return;
			}
			case "item_transform": {
				const inputItem = catalog.itemById.get(source.inputItemId);
				const producerId = `up:xform:${source.inputItemId}:${targetItem.id}`;
				const isExpanded = expandedNodes.has(producerId);
				const name = `From ${inputItem?.name ?? `Item #${source.inputItemId}`}`;
				registerNode({
					id: producerId,
					direction: "upstream",
					kind: "transform",
					column: producerCol,
					name,
					label: name,
					badge: "Upgrade",
					inlineQty: `×${formatCompactQty(source.amount)}`,
					sourceColor: SOURCE_COLORS.transform,
					subtitle:
						source.costGold > 0 ? `Costs ${source.costGold.toLocaleString()}g` : "Item Transform",
					route: null,
					expandable: true,
					expanded: isExpanded,
					isGroup: false,
					isSecondary,
					saveState: "codex",
					ownedQty: null,
					color: SOURCE_COLORS.transform,
					borderColor: SOURCE_COLORS.transform,
					shape: "square",
					size: 5,
					details: [
						{ label: "Input", value: inputItem?.name ?? `Item #${source.inputItemId}` },
						...(source.costGold > 0
							? [{ label: "Gold Cost", value: `${source.costGold.toLocaleString()}g` }]
							: []),
						{ label: "Output", value: `×${formatCompactQty(source.amount)}` },
					],
				});
				registerEdge({
					id: `${producerId}->${targetNodeId}`,
					source: producerId,
					target: targetNodeId,
					label: `×${formatCompactQty(source.amount)}`,
					isSecondary,
					direction: "upstream",
					color: SOURCE_COLORS.transform,
				});
				if (isExpanded) {
					expandUpstreamProducer(
						producerId,
						source,
						producerCol,
						ancestors,
						ancestorProducers,
						isSecondary,
					);
				}
				return;
			}
			case "ubiquitous": {
				const producerId = `up:ubiq:${targetItem.id}`;
				registerNode({
					id: producerId,
					direction: "upstream",
					kind: "ubiquitous",
					column: producerCol,
					name: source.label,
					label: source.label,
					badge: "World Drop",
					sourceColor: SOURCE_COLORS.ubiquitous,
					subtitle: source.detail,
					route: "/locations",
					expandable: false,
					expanded: false,
					isGroup: false,
					isSecondary,
					saveState: realSave ? "unlocked" : "codex",
					ownedQty: null,
					color: SOURCE_COLORS.ubiquitous,
					borderColor: SOURCE_COLORS.ubiquitous,
					shape: "square",
					size: 5,
					details: [
						{ label: "Source", value: source.label },
						{ label: "Details", value: source.detail },
					],
				});
				registerEdge({
					id: `${producerId}->${targetNodeId}`,
					source: producerId,
					target: targetNodeId,
					label: formatEdgeRate(source.amount, source.chance),
					isSecondary,
					direction: "upstream",
					color: SOURCE_COLORS.ubiquitous,
				});
				return;
			}
		}
	};

	const expandUpstreamItem = (
		targetItem: ItemDef,
		targetNodeId: string,
		itemCol: number,
		ancestors: ReadonlySet<number>,
		ancestorProducers: ReadonlySet<string>,
		isRoot: boolean,
	) => {
		if (expandedUpstreamItems.has(targetNodeId)) return;
		expandedUpstreamItems.add(targetNodeId);

		const sources = isRoot ? targetActiveSources : getActiveSourcesForUpstreamItem(targetItem);
		const producerCol = itemCol - 1;

		// Group homogeneously by source kind (and by parent Skill for Action sources)
		const buckets = new Map<
			string,
			{
				kind: AcquisitionSource["kind"];
				skillId?: number;
				list: AcquisitionSource[];
			}
		>();
		for (const src of sources) {
			const hasSkill = "skillId" in src;
			const bucketKey = hasSkill ? `${src.kind}:${src.skillId}` : src.kind;
			const existing = buckets.get(bucketKey);
			if (existing) {
				existing.list.push(src);
			} else {
				buckets.set(bucketKey, {
					kind: src.kind,
					skillId: hasSkill ? src.skillId : undefined,
					list: [src],
				});
			}
		}

		for (const [bucketKey, bucket] of buckets) {
			const baseSorted = sortUpstreamGroup(bucket.kind, bucket.list, catalog);
			const isSecondary = SECONDARY_SOURCE_KINDS.has(bucket.kind);

			// In rate mode, pre-evaluate farming metrics to rank sources and summarize collapsed groups
			let ordered: { src: AcquisitionSource; summary: EvaluatedSourceSummary | null }[];
			if (metricMode === "rate") {
				ordered = baseSorted.map((src, idx) => ({
					src,
					summary: evaluateUpstreamSourceSummary(src, targetItem),
					idx,
				})).sort((a, b) => {
					const ma = a.summary?.farmingMetrics;
					const mb = b.summary?.farmingMetrics;
					const availA = a.summary?.available ? 0 : 1;
					const availB = b.summary?.available ? 0 : 1;
					if (availA !== availB) return availA - availB;
					if (ma?.kind === "timed" && mb?.kind === "timed") {
						const diff = (mb.itemsPerMin ?? 0) - (ma.itemsPerMin ?? 0);
						if (Math.abs(diff) > 1e-9) return diff;
					} else if (ma?.kind === "combat" && mb?.kind === "combat") {
						const ha = ma.hpPerItem ?? Infinity;
						const hb = mb.hpPerItem ?? Infinity;
						if (Math.abs(ha - hb) > 1e-6) return ha - hb;
					}
					return a.idx - b.idx;
				});
			} else {
				ordered = baseSorted.map((src) => ({ src, summary: null }));
			}

			if (ordered.length <= fanInLimit) {
				for (const entry of ordered) {
					emitUpstreamSource(
						entry.src,
						targetItem,
						targetNodeId,
						producerCol,
						ancestors,
						ancestorProducers,
						entry.summary,
					);
				}
			} else {
				const skill =
					bucket.skillId != null ? catalog.skillById.get(bucket.skillId) : undefined;
				const badge = skill
					? getActionBadge(bucket.kind, skill.name)
					: (LOCATION_BADGES[bucket.kind] ??
						(bucket.kind === "appraisal_identify"
							? "Appraisal"
							: bucket.kind === "item_transform"
								? "Upgrade"
								: "Sources"));
				const groupColor =
					bucket.kind === "action_failure"
						? SOURCE_COLORS.secondaryAction
						: skill?.color ??
							LOCATION_SOURCE_COLORS[bucket.kind] ??
							(bucket.kind === "appraisal_identify"
								? SOURCE_COLORS.appraisal
								: bucket.kind === "item_transform"
									? SOURCE_COLORS.transform
									: SOURCE_COLORS.group);
				const noun = UPSTREAM_GROUP_NOUNS[bucket.kind] ?? "Sources";
				const groupId = `up:grp:${targetNodeId}:${bucketKey}`;
				const groupExpanded = expandedNodes.has(groupId);

				// Compute group's Best summary in rate mode (first entry in ordered is already best available)
				let groupInlineBest: string | undefined;
				let groupBestMetrics: NodeFarmingMetrics | undefined;
				const groupExtraDetails: GraphDetailRow[] = [];
				if (metricMode === "rate") {
					const bestEntry = ordered[0]?.summary;
					const bestM = bestEntry?.farmingMetrics;
					if (bestM?.kind === "timed" && bestM.itemsPerMin != null) {
						groupBestMetrics = bestM;
						groupInlineBest = `Best ${formatItemsPerTime(bestM.itemsPerMin)}`;
						groupExtraDetails.push({
							label: "Best Rate",
							value: `${formatItemsPerTime(bestM.itemsPerMin)} (${formatCompactScale(bestM.itemsPerHour ?? 0)}/hr)`,
						});
					} else if (bestM?.kind === "combat" && bestM.hpPerItem != null) {
						groupBestMetrics = bestM;
						groupInlineBest = `Best ${formatHpPerItem(bestM.hpPerItem)}`;
						groupExtraDetails.push({
							label: "Best Efficiency",
							value: `${formatItemsPerKill(bestM.itemsPerKill ?? 0)} · ${formatHpPerItem(bestM.hpPerItem)}`,
						});
					}
				}

				const groupSaveState: NodeSaveState =
					realSave === null
						? "codex"
						: ordered.some((e) => (e.summary ? e.summary.available : true))
							? "unlocked"
							: "locked";

				registerNode(
					buildGroupNodeData(
						groupId,
						"upstream",
						producerCol,
						badge,
						`${ordered.length} ${noun}`,
						ordered.length,
						groupExpanded,
						isSecondary,
						`${badge} · ${ordered.length} ${noun.toLowerCase()}`,
						groupColor,
						groupInlineBest,
						groupBestMetrics,
						groupExtraDetails,
						groupSaveState,
					),
				);
				registerEdge({
					id: `${groupId}->${targetNodeId}`,
					source: groupId,
					target: targetNodeId,
					label: `${ordered.length}`,
					isSecondary,
					direction: "upstream",
					color: isSecondary ? "#64748b" : groupColor,
				});

				if (groupExpanded) {
					for (const entry of ordered) {
						emitUpstreamSource(
							entry.src,
							targetItem,
							groupId,
							producerCol - 1,
							ancestors,
							ancestorProducers,
							entry.summary,
						);
					}
				}
			}
		}
	};

	// --- Step 3: Downstream recursive expansion (rightward) ---
	const expandedDownstreamItems = new Set<string>();
	const expandedDownstreamConsumers = new Set<string>();

	const expandDownstreamConsumer = (
		consumerId: string,
		record: DownstreamConsumerRecord,
		consumerCol: number,
		ancestors: ReadonlySet<number>,
	) => {
		if (expandedDownstreamConsumers.has(consumerId)) return;
		expandedDownstreamConsumers.add(consumerId);

		const outCol = consumerCol + 1;

		const addOutputItem = (
			outItemId: number,
			edgeLabel: string,
			isSecondary: boolean,
			parentNodeId: string = consumerId,
			targetCol: number = outCol,
			inline: { inlineQty?: string; inlineChance?: string } = {},
			extraDetails: GraphDetailRow[] = [],
		) => {
			const outItem = catalog.itemById.get(outItemId);
			if (!outItem) return;

			if (ancestors.has(outItemId)) {
				const cycleId = `dn:cycle:${parentNodeId}:${outItemId}`;
				registerNode(
					buildItemNodeData(
						outItem,
						cycleId,
						"downstream",
						targetCol,
						false,
						false,
						isSecondary,
						inline,
						[...extraDetails, { label: "Cycle", value: "Already present closer to target" }],
					),
				);
				registerEdge({
					id: `${parentNodeId}->${cycleId}`,
					source: parentNodeId,
					target: cycleId,
					label: edgeLabel,
					isSecondary,
					direction: "downstream",
					color: isSecondary ? "#64748b" : "#94a3b8",
				});
				return;
			}

			const outNodeId = `dn:item:${outItemId}`;
			const nextUses = getDownstreamConsumersForItem(catalog, outItemId, effectiveSave);
			const canExpand = nextUses.length > 0;
			const isExpanded = canExpand && expandedNodes.has(outNodeId);

			registerNode(
				buildItemNodeData(
					outItem,
					outNodeId,
					"downstream",
					targetCol,
					canExpand,
					isExpanded,
					isSecondary,
					inline,
					extraDetails,
				),
			);
			registerEdge({
				id: `${parentNodeId}->${outNodeId}`,
				source: parentNodeId,
				target: outNodeId,
				label: edgeLabel,
				isSecondary,
				direction: "downstream",
				color: isSecondary ? "#64748b" : "#94a3b8",
			});

			if (isExpanded) {
				const nextAncestors = new Set(ancestors);
				nextAncestors.add(outItemId);
				expandDownstreamItem(outItem, outNodeId, targetCol, nextAncestors);
			}
		};

		if (record.action) {
			const outputs = getActionDownstreamOutputs(record.action, showSecondarySources);
			const stats = evaluateActionStats(catalog, effectiveSave, record.action.id);
			const sigView = record.action.sigilryConfig
				? stations.getSigilryAction(record.action.id)
				: null;

			const perCompletionOutput =
				stats.compression > 1
					? Math.max(1, stats.output.effectiveValue / stats.compression)
					: stats.output.effectiveValue;

			const emitOutput = (
				o: (typeof outputs)[number],
				parentId: string,
				col: number,
			) => {
				let effAmt = o.amount;
				let effChance = o.chance;
				if (o.isChromatic) {
					const rawChance = realSave
						? (stats.chromaticChance?.effectiveValue ?? 0)
						: o.chance;
					if (rawChance > 1) {
						effAmt = o.amount * rawChance;
						effChance = 1;
					} else {
						effAmt = o.amount;
						effChance = Math.max(0, rawChance);
					}
				} else if (sigView) {
					const sv = sigView.outcomes.find((x) => x.itemId === o.itemId);
					if (sv) {
						effAmt = sv.amount;
						effChance = sigView.successRate.effectiveValue * sv.effectiveChance;
					}
				} else if (o.isSecondary) {
					effAmt = o.amount * perCompletionOutput;
					if (stats.successRate) {
						effChance = Math.max(0, 1 - stats.successRate.effectiveValue);
					}
				} else {
					effAmt = o.amount * perCompletionOutput;
					if (stats.successRate) effChance = o.chance * stats.successRate.effectiveValue;
				}
				addOutputItem(
					o.itemId,
					formatEdgeRate(effAmt, effChance),
					o.isSecondary,
					parentId,
					col,
					splitInlineRate(effAmt, effChance, true),
				);
			};

			if (outputs.length <= fanInLimit) {
				for (const o of outputs) emitOutput(o, consumerId, outCol);
			} else {
				const groupId = `dn:grp:${consumerId}:outputs`;
				const groupExpanded = expandedNodes.has(groupId);
				registerNode(
					buildGroupNodeData(
						groupId,
						"downstream",
						outCol,
						"Outputs",
						`${outputs.length} Items`,
						outputs.length,
						groupExpanded,
						false,
						`${outputs.length} possible outputs`,
					),
				);
				registerEdge({
					id: `${consumerId}->${groupId}`,
					source: consumerId,
					target: groupId,
					label: `${outputs.length}`,
					isSecondary: false,
					direction: "downstream",
					color: SOURCE_COLORS.group,
				});
				if (groupExpanded) {
					for (const o of outputs) emitOutput(o, groupId, outCol + 1);
				}
			}
			return;
		}

		if (record.aspect) {
			addOutputItem(
				record.aspect.aspectItemId,
				"×1",
				false,
				consumerId,
				outCol,
				{ inlineQty: "×1" },
				[
					{
						label: "Aspect Bonus",
						value: `×${record.aspect.multiplier.toFixed(2)} Combat & Barrier`,
					},
				],
			);
			return;
		}

		if (record.transform) {
			const qty = `×${formatCompactQty(record.transform.outputAmount)}`;
			addOutputItem(record.transform.outputItemId, qty, false, consumerId, outCol, {
				inlineQty: qty,
			});
			return;
		}

		if (record.location && record.groupKey === "appraisal") {
			const loc = record.location;
			const targets = [...(loc.curioId ? [loc.curioId] : []), ...loc.uniqueArtifactPool];
			if (targets.length <= fanInLimit) {
				for (const tid of targets) addOutputItem(tid, "Identify", false, consumerId, outCol);
			} else {
				const groupId = `dn:grp:${consumerId}:artifacts`;
				const groupExpanded = expandedNodes.has(groupId);
				registerNode(
					buildGroupNodeData(
						groupId,
						"downstream",
						outCol,
						"Appraisal",
						`${targets.length} Artifacts`,
						targets.length,
						groupExpanded,
						false,
						`${targets.length} possible outcomes`,
						SOURCE_COLORS.appraisal,
					),
				);
				registerEdge({
					id: `${consumerId}->${groupId}`,
					source: consumerId,
					target: groupId,
					label: `${targets.length}`,
					isSecondary: false,
					direction: "downstream",
					color: SOURCE_COLORS.appraisal,
				});
				if (groupExpanded) {
					for (const tid of targets) {
						addOutputItem(tid, "Identify", false, groupId, outCol + 1);
					}
				}
			}
		}
	};

	const emitDownstreamConsumer = (
		record: DownstreamConsumerRecord,
		sourceNodeId: string,
		consumerCol: number,
		ancestors: ReadonlySet<number>,
	) => {
		switch (record.groupKey) {
			case "action": {
				const action = record.action!;
				const consumerId = `dn:act:${action.id}`;
				const outputs = getActionDownstreamOutputs(action, showSecondarySources);
				const canExpand = outputs.length > 0;
				const isExpanded = canExpand && expandedNodes.has(consumerId);
				const nodeData = buildActionNodeData(
					action,
					consumerId,
					"downstream",
					consumerCol,
					"action",
					canExpand,
					isExpanded,
					false,
					{
						inlinePrefix: record.inlinePrefix,
						inlineQty: record.inlineQty,
					},
					[{ label: "Consumes", value: record.edgeLabel }],
				);
				registerNode(nodeData);
				registerEdge({
					id: `${sourceNodeId}->${consumerId}`,
					source: sourceNodeId,
					target: consumerId,
					label: record.edgeLabel,
					isSecondary: false,
					direction: "downstream",
					color: nodeData.sourceColor,
				});
				if (isExpanded) {
					expandDownstreamConsumer(consumerId, record, consumerCol, ancestors);
				}
				return;
			}
			case "aspect": {
				const aspect = record.aspect!;
				const aspectItem = catalog.itemById.get(aspect.aspectItemId);
				const consumerId = `dn:asp:${aspect.aspectItemId}`;
				const isExpanded = expandedNodes.has(consumerId);
				const name = aspectItem?.name ?? `Aspect #${aspect.aspectItemId}`;
				registerNode({
					id: consumerId,
					direction: "downstream",
					kind: "aspect_forge",
					column: consumerCol,
					name,
					label: name,
					badge: "Aspect Forge",
					inlineQty: record.inlineQty,
					sourceColor: SOURCE_COLORS.aspectForge,
					subtitle: `Tier ${aspect.tier} · ×${aspect.multiplier.toFixed(2)}`,
					route: `/items/${aspect.aspectItemId}`,
					expandable: true,
					expanded: isExpanded,
					isGroup: false,
					isSecondary: false,
					saveState: "codex",
					ownedQty: null,
					color: SOURCE_COLORS.aspectForge,
					borderColor: "#fde68a",
					shape: "square",
					size: 5,
					details: [
						{ label: "Forges", value: name },
						{ label: "Consumes", value: record.edgeLabel },
						{ label: "Multiplier", value: `×${aspect.multiplier.toFixed(2)} Combat & Barrier` },
					],
					entityId: aspect.aspectItemId,
				});
				registerEdge({
					id: `${sourceNodeId}->${consumerId}`,
					source: sourceNodeId,
					target: consumerId,
					label: record.edgeLabel,
					isSecondary: false,
					direction: "downstream",
					color: SOURCE_COLORS.aspectForge,
				});
				if (isExpanded) {
					expandDownstreamConsumer(consumerId, record, consumerCol, ancestors);
				}
				return;
			}
			case "transform": {
				const t = record.transform!;
				const outItem = catalog.itemById.get(t.outputItemId);
				const consumerId = `dn:xform:${t.inputItemId}:${t.outputItemId}`;
				const isExpanded = expandedNodes.has(consumerId);
				const name = `To ${outItem?.name ?? `Item #${t.outputItemId}`}`;
				registerNode({
					id: consumerId,
					direction: "downstream",
					kind: "transform",
					column: consumerCol,
					name,
					label: name,
					badge: "Upgrade",
					inlineQty: record.inlineQty,
					sourceColor: SOURCE_COLORS.transform,
					subtitle: t.costGold > 0 ? `${t.costGold.toLocaleString()}g` : "Item Transform",
					route: `/items/${t.outputItemId}`,
					expandable: true,
					expanded: isExpanded,
					isGroup: false,
					isSecondary: false,
					saveState: "codex",
					ownedQty: null,
					color: SOURCE_COLORS.transform,
					borderColor: SOURCE_COLORS.transform,
					shape: "square",
					size: 5,
					details: [
						{
							label: "Produces",
							value: `${outItem?.name ?? `Item #${t.outputItemId}`} ×${t.outputAmount}`,
						},
						...(t.costGold > 0
							? [{ label: "Gold Cost", value: `${t.costGold.toLocaleString()}g` }]
							: []),
					],
					entityId: t.outputItemId,
				});
				registerEdge({
					id: `${sourceNodeId}->${consumerId}`,
					source: sourceNodeId,
					target: consumerId,
					label: record.edgeLabel,
					isSecondary: false,
					direction: "downstream",
					color: SOURCE_COLORS.transform,
				});
				if (isExpanded) {
					expandDownstreamConsumer(consumerId, record, consumerCol, ancestors);
				}
				return;
			}
			case "appraisal": {
				const loc = record.location!;
				const consumerId = `dn:app:${loc.id}`;
				const targets = [...(loc.curioId ? [loc.curioId] : []), ...loc.uniqueArtifactPool];
				const canExpand = targets.length > 0;
				const isExpanded = canExpand && expandedNodes.has(consumerId);
				const appEntry = stations.getAppraisalArtifact(loc.id);
				const saveState: NodeSaveState =
					realSave === null ? "codex" : appEntry?.unlocked ? "unlocked" : "locked";
				registerNode({
					id: consumerId,
					direction: "downstream",
					kind: "appraisal",
					column: consumerCol,
					name: loc.name,
					label: loc.name,
					badge: "Appraisal",
					inlineQty: record.inlineQty,
					sourceColor: SOURCE_COLORS.appraisal,
					subtitle: `Appraisal Lv ${loc.artifactLevel ?? 1} · ${targets.length} outcomes`,
					route: `/skills?skill=${SKILL_IDS.APPRAISAL}`,
					expandable: canExpand,
					expanded: isExpanded,
					isGroup: false,
					isSecondary: false,
					saveState,
					ownedQty: null,
					color: saveState === "locked" ? "#475569" : SOURCE_COLORS.appraisal,
					borderColor: saveState === "unlocked" ? "#34d399" : SOURCE_COLORS.appraisal,
					shape: "square",
					size: 5,
					details: [
						{ label: "Location", value: loc.name },
						{ label: "Appraisal Level", value: `Lv ${loc.artifactLevel ?? 1}` },
						{ label: "Outcomes", value: `${targets.length} possible items` },
					],
					entityId: loc.id,
				});
				registerEdge({
					id: `${sourceNodeId}->${consumerId}`,
					source: sourceNodeId,
					target: consumerId,
					label: record.edgeLabel,
					isSecondary: false,
					direction: "downstream",
					color: SOURCE_COLORS.appraisal,
				});
				if (isExpanded) {
					expandDownstreamConsumer(consumerId, record, consumerCol, ancestors);
				}
				return;
			}
			case "spirit": {
				const spirit = record.spirit!;
				const consumerId = `dn:sp:${spirit.id}`;
				const unlocked = realSave ? realSave.unlockedSpirits.has(spirit.id) : false;
				const saveState: NodeSaveState =
					realSave === null ? "codex" : unlocked ? "unlocked" : "locked";
				registerNode({
					id: consumerId,
					direction: "downstream",
					kind: "spirit",
					column: consumerCol,
					name: spirit.name,
					label: spirit.name,
					badge: "Spirit",
					inlineQty: record.inlineQty,
					sourceColor: SOURCE_COLORS.spirit,
					subtitle: `Summoning · Lv ${spirit.progressionLevel}`,
					route: `/skills?skill=${SKILL_IDS.SUMMONING}`,
					expandable: false,
					expanded: false,
					isGroup: false,
					isSecondary: false,
					saveState,
					ownedQty: null,
					color: saveState === "locked" ? "#475569" : SOURCE_COLORS.spirit,
					borderColor: saveState === "unlocked" ? "#34d399" : SOURCE_COLORS.spirit,
					shape: "diamond",
					size: 5,
					details: [
						{ label: "Effect", value: spirit.effectLabel },
						{ label: "Slotting Cost", value: record.edgeLabel },
						...(realSave
							? [{ label: "Status", value: unlocked ? "Unlocked" : "Locked" }]
							: []),
					],
					entityId: spirit.id,
				});
				registerEdge({
					id: `${sourceNodeId}->${consumerId}`,
					source: sourceNodeId,
					target: consumerId,
					label: record.edgeLabel,
					isSecondary: false,
					direction: "downstream",
					color: SOURCE_COLORS.spirit,
				});
				return;
			}
			case "diplomacy": {
				const loc = record.location!;
				const consumerId = `dn:dip:${loc.id}`;
				const locNode = buildLocationNodeData(
					loc,
					consumerId,
					"downstream",
					consumerCol,
					"diplomacy",
					"Diplomacy",
					false,
					{ inlineQty: record.inlineQty },
					[{ label: "Tribute", value: record.edgeLabel }],
				);
				locNode.route = `/skills?skill=${SKILL_IDS.DIPLOMACY}`;
				registerNode(locNode);
				registerEdge({
					id: `${sourceNodeId}->${consumerId}`,
					source: sourceNodeId,
					target: consumerId,
					label: record.edgeLabel,
					isSecondary: false,
					direction: "downstream",
					color: SOURCE_COLORS.diplomacy,
				});
				return;
			}
		}
	};

	const expandDownstreamItem = (
		sourceItem: ItemDef,
		sourceNodeId: string,
		itemCol: number,
		ancestors: ReadonlySet<number>,
		precomputed?: DownstreamConsumerRecord[],
	) => {
		if (expandedDownstreamItems.has(sourceNodeId)) return;
		expandedDownstreamItems.add(sourceNodeId);

		const consumers =
			precomputed ?? getDownstreamConsumersForItem(catalog, sourceItem.id, effectiveSave);
		const consumerCol = itemCol + 1;

		// Group homogeneously by consumer kind (and by parent Skill for Action consumers)
		const buckets = new Map<
			string,
			{
				groupKey: DownstreamConsumerRecord["groupKey"];
				skillId?: number;
				list: DownstreamConsumerRecord[];
			}
		>();
		for (const rec of consumers) {
			const skillId = rec.action?.skillId;
			const bucketKey = skillId != null ? `${rec.groupKey}:${skillId}` : rec.groupKey;
			const existing = buckets.get(bucketKey);
			if (existing) {
				existing.list.push(rec);
			} else {
				buckets.set(bucketKey, {
					groupKey: rec.groupKey,
					skillId,
					list: [rec],
				});
			}
		}

		for (const [bucketKey, bucket] of buckets) {
			const sorted = [...bucket.list].sort(
				(a, b) => a.sortPrimary - b.sortPrimary || a.sortSecondary - b.sortSecondary,
			);
			if (sorted.length <= fanInLimit) {
				for (const rec of sorted) {
					emitDownstreamConsumer(rec, sourceNodeId, consumerCol, ancestors);
				}
			} else {
				const skill =
					bucket.skillId != null ? catalog.skillById.get(bucket.skillId) : undefined;
				const badge =
					skill?.name ??
					(bucket.groupKey === "aspect"
						? "Aspect Forge"
						: bucket.groupKey === "transform"
							? "Upgrade"
							: bucket.groupKey === "appraisal"
								? "Appraisal"
								: bucket.groupKey === "spirit"
									? "Spirit"
									: bucket.groupKey === "diplomacy"
										? "Diplomacy"
										: "Uses");
				const groupColor =
					skill?.color ??
					(bucket.groupKey === "aspect"
						? SOURCE_COLORS.aspectForge
						: bucket.groupKey === "transform"
							? SOURCE_COLORS.transform
							: bucket.groupKey === "appraisal"
								? SOURCE_COLORS.appraisal
								: bucket.groupKey === "spirit"
									? SOURCE_COLORS.spirit
									: bucket.groupKey === "diplomacy"
										? SOURCE_COLORS.diplomacy
										: SOURCE_COLORS.group);
				const noun = DOWNSTREAM_GROUP_NOUNS[bucket.groupKey] ?? "Uses";
				const groupId = `dn:grp:${sourceNodeId}:${bucketKey}`;
				const groupExpanded = expandedNodes.has(groupId);

				registerNode(
					buildGroupNodeData(
						groupId,
						"downstream",
						consumerCol,
						badge,
						`${sorted.length} ${noun}`,
						sorted.length,
						groupExpanded,
						false,
						`${badge} · ${sorted.length} ${noun.toLowerCase()}`,
						groupColor,
					),
				);
				registerEdge({
					id: `${sourceNodeId}->${groupId}`,
					source: sourceNodeId,
					target: groupId,
					label: `${sorted.length}`,
					isSecondary: false,
					direction: "downstream",
					color: groupColor,
				});
				if (groupExpanded) {
					for (const rec of sorted) {
						emitDownstreamConsumer(rec, groupId, consumerCol + 1, ancestors);
					}
				}
			}
		}
	};

	const rootAncestors = new Set<number>([item.id]);
	expandUpstreamItem(item, rootId, 0, rootAncestors, new Set<string>(), true);
	expandDownstreamItem(item, rootId, 0, rootAncestors, targetDownstream);

	// --- Step 4: Enforce strict topological column layering (source.column < target.column) ---
	const edges = [...edgeById.values()];
	const maxRelax = Math.max(1, nodeById.size);
	for (let iter = 0; iter < maxRelax; iter++) {
		let changed = false;
		for (const edge of edges) {
			const src = nodeById.get(edge.source);
			const tgt = nodeById.get(edge.target);
			if (!src || !tgt) continue;
			if (edge.direction === "upstream" && src.column >= tgt.column) {
				src.column = tgt.column - 1;
				changed = true;
			} else if (edge.direction === "downstream" && tgt.column <= src.column) {
				tgt.column = src.column + 1;
				changed = true;
			}
		}
		if (!changed) break;
	}

	// --- Step 5: Deterministic layered coordinates with barycenter ordering ---
	const byColumn = new Map<number, AcquisitionGraphNode[]>();
	for (const node of nodeById.values()) {
		const list = byColumn.get(node.column);
		if (list) list.push(node);
		else byColumn.set(node.column, [node]);
	}

	const closerNeighbors = new Map<string, string[]>();
	for (const edge of edges) {
		const src = nodeById.get(edge.source);
		const tgt = nodeById.get(edge.target);
		if (!src || !tgt) continue;
		if (edge.direction === "upstream") {
			const list = closerNeighbors.get(edge.source) ?? [];
			list.push(edge.target);
			closerNeighbors.set(edge.source, list);
		} else {
			const list = closerNeighbors.get(edge.target) ?? [];
			list.push(edge.source);
			closerNeighbors.set(edge.target, list);
		}
	}

	const maxColumnSize = Math.max(1, ...[...byColumn.values()].map((l) => l.length));
	const referenceSpan = (maxColumnSize - 1) * ROW_SPACING_Y;

	const placeColumn = (col: number) => {
		const list = byColumn.get(col);
		if (!list || list.length === 0) return;

		if (col !== 0) {
			const barycenterOf = (node: AcquisitionGraphNode): number => {
				const neighbors = closerNeighbors.get(node.id);
				if (!neighbors || neighbors.length === 0) return 0;
				let sum = 0;
				let count = 0;
				for (const nid of neighbors) {
					const n = nodeById.get(nid);
					if (n) {
						sum += n.y;
						count += 1;
					}
				}
				return count > 0 ? sum / count : 0;
			};

			list.sort((a, b) => {
				const ba = barycenterOf(a);
				const bb = barycenterOf(b);
				if (Math.abs(ba - bb) > 1e-6) return bb - ba;
				if (a.isGroup !== b.isGroup) return a.isGroup ? 1 : -1;
				return a.sortOrder - b.sortOrder || a.id.localeCompare(b.id);
			});
		}

		const rowSpacing =
			list.length > 1
				? Math.max(
						ROW_SPACING_Y,
						Math.min(MAX_SPREAD_ROW_SPACING_Y, (referenceSpan * 0.72) / (list.length - 1)),
					)
				: ROW_SPACING_Y;
		const totalHeight = (list.length - 1) * rowSpacing;
		for (let i = 0; i < list.length; i++) {
			list[i].x = col * COL_SPACING_X;
			list[i].y = totalHeight / 2 - i * rowSpacing;
		}
	};

	const cols = [...byColumn.keys()];
	placeColumn(0);
	const leftCols = cols.filter((c) => c < 0).sort((a, b) => b - a);
	const rightCols = cols.filter((c) => c > 0).sort((a, b) => a - b);
	for (const c of leftCols) placeColumn(c);
	for (const c of rightCols) placeColumn(c);

	const nodes = [...nodeById.values()];

	// In rate mode, tag the best unlocked direct upstream timed source (max items/min)
	// and best accessible combat drop source (min HP/item) feeding the target Item.
	if (metricMode === "rate") {
		const directRootUpIds = new Set<string>();
		const directRootGroupIds = new Set<string>();
		for (const e of edges) {
			if (e.direction === "upstream" && e.target === rootId) {
				directRootUpIds.add(e.source);
				const n = nodeById.get(e.source);
				if (n?.isGroup) directRootGroupIds.add(n.id);
			}
		}
		const targetUpstreamCandidates: AcquisitionGraphNode[] = [];
		for (const id of directRootUpIds) {
			const n = nodeById.get(id);
			if (!n) continue;
			if (n.isGroup && n.expanded) {
				for (const e of edges) {
					if (e.direction === "upstream" && e.target === n.id) {
						const member = nodeById.get(e.source);
						if (member) targetUpstreamCandidates.push(member);
					}
				}
			} else {
				targetUpstreamCandidates.push(n);
			}
		}

		const isAvailableNode = (n: AcquisitionGraphNode) =>
			realSave === null || n.saveState !== "locked";

		const timedCandidates = targetUpstreamCandidates.filter(
			(n) => n.farmingMetrics?.kind === "timed" && (n.farmingMetrics.itemsPerMin ?? 0) > 0,
		);
		const timedPool = timedCandidates.some(isAvailableNode)
			? timedCandidates.filter(isAvailableNode)
			: timedCandidates;
		let bestTimed: AcquisitionGraphNode | null = null;
		for (const c of timedPool) {
			if (
				!bestTimed ||
				(c.farmingMetrics!.itemsPerMin ?? 0) > (bestTimed.farmingMetrics!.itemsPerMin ?? 0)
			) {
				bestTimed = c;
			}
		}
		if (bestTimed) bestTimed.isBestSource = true;

		const combatCandidates = targetUpstreamCandidates.filter(
			(n) =>
				n.farmingMetrics?.kind === "combat" &&
				(n.farmingMetrics.hpPerItem ?? Infinity) < Infinity,
		);
		const combatPool = combatCandidates.some(isAvailableNode)
			? combatCandidates.filter(isAvailableNode)
			: combatCandidates;
		let bestCombat: AcquisitionGraphNode | null = null;
		for (const c of combatPool) {
			if (
				!bestCombat ||
				(c.farmingMetrics!.hpPerItem ?? Infinity) <
					(bestCombat.farmingMetrics!.hpPerItem ?? Infinity)
			) {
				bestCombat = c;
			}
		}
		if (bestCombat) bestCombat.isBestSource = true;
	}

	const hasExpandedNodes = nodes.some((n) => n.expanded);

	return {
		targetItemId,
		nodes,
		edges,
		nodeById,
		secondarySourceCount: targetSecondary.length,
		autoRevealedSecondary,
		directUpstreamCount: targetActiveSources.length,
		directDownstreamCount: targetDownstream.length,
		hasExpandedNodes,
	};
}
