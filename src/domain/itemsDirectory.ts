import { createBaseBreakdown, getBonusEngine } from "./bonusEngine";
import type { Catalog } from "./catalog";
import { BONUS_IDS } from "./ids";
import { combineBreakdown } from "./stationBreakdown";
import type {
	AcquisitionSource,
	EvaluatedSave,
	ItemDef,
	SigilPassiveDef,
	StatBreakdown,
} from "./types";

export type ItemCategoryTab =
	| "all"
	| "materials"
	| "reagents"
	| "documents"
	| "runes"
	| "tomes"
	| "alchemy"
	| "sigils"
	| "aspects"
	| "artifacts"
	| "market";

export type ItemStatusFilter =
	| "all"
	| "owned"
	| "unowned"
	| "discovered"
	| "undiscovered"
	| "legacy";

export type ItemSortMode = "default" | "name" | "owned" | "sellValue";

export interface ItemsDirectoryQuery {
	category?: ItemCategoryTab;
	search?: string;
	status?: ItemStatusFilter;
	sort?: ItemSortMode;
}

export const ITEM_CATEGORY_TABS: readonly { id: ItemCategoryTab; label: string }[] = [
	{ id: "all", label: "All" },
	{ id: "materials", label: "Materials" },
	{ id: "reagents", label: "Reagents" },
	{ id: "documents", label: "Documents" },
	{ id: "runes", label: "Runes" },
	{ id: "tomes", label: "Tomes" },
	{ id: "alchemy", label: "Alchemy" },
	{ id: "sigils", label: "Sigils" },
	{ id: "aspects", label: "Aspects" },
	{ id: "artifacts", label: "Artifacts" },
	{ id: "market", label: "Market" },
];

const RAW_CATEGORY_LABELS: Record<string, string> = {
	material: "Material",
	essence: "Essence",
	reagent: "Reagent",
	document: "Document",
	rune: "Rune",
	spellTome: "Spell Tome",
	potion: "Potion",
	tonic: "Tonic",
	elixir: "Elixir",
	sigil: "Sigil",
	aspect: "Aspect",
	artifact: "Artifact",
	market: "Market",
};

export function formatRawItemCategory(rawCategory: string): string {
	return (
		RAW_CATEGORY_LABELS[rawCategory] ??
		rawCategory.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase())
	);
}

export function getItemCategoryTab(item: ItemDef): Exclude<ItemCategoryTab, "all"> {
	switch (item.category) {
		case "material":
		case "essence":
			return "materials";
		case "reagent":
			return "reagents";
		case "document":
			return "documents";
		case "rune":
			return "runes";
		case "spellTome":
			return "tomes";
		case "potion":
		case "tonic":
		case "elixir":
			return "alchemy";
		case "sigil":
			return "sigils";
		case "aspect":
			return "aspects";
		case "artifact":
			return "artifacts";
		case "market":
			return "market";
		default:
			return "materials";
	}
}

export function matchesItemCategoryTab(item: ItemDef, tab: ItemCategoryTab): boolean {
	if (tab === "all") return true;
	return getItemCategoryTab(item) === tab;
}

export function matchesItemSearch(item: ItemDef, query: string): boolean {
	const needle = query.trim().toLowerCase();
	if (!needle) return true;
	return (
		item.name.toLowerCase().includes(needle) || item.description.toLowerCase().includes(needle)
	);
}

export function getOwnedQuantity(itemId: number, save: EvaluatedSave | null): number {
	if (!save) return 0;
	return save.inventory.get(itemId) ?? 0;
}

export function isItemDiscovered(itemId: number, save: EvaluatedSave | null): boolean {
	if (!save) return false;
	return save.discoveredItems.has(itemId);
}

export function matchesItemStatusFilter(
	item: ItemDef,
	status: ItemStatusFilter,
	save: EvaluatedSave | null,
): boolean {
	switch (status) {
		case "all":
			return true;
		case "legacy":
			return item.isLegacy === true;
		case "owned":
			return save !== null && getOwnedQuantity(item.id, save) > 0;
		case "unowned":
			return save === null ? true : getOwnedQuantity(item.id, save) === 0;
		case "discovered":
			return save !== null && isItemDiscovered(item.id, save);
		case "undiscovered":
			return save === null ? true : !isItemDiscovered(item.id, save);
	}
}

export function evaluateItemSellValue(
	catalog: Catalog,
	save: EvaluatedSave | null,
	item: ItemDef,
): StatBreakdown {
	if (!save || item.sellValue <= 0) {
		return createBaseBreakdown("Direct Sell Value", item.sellValue, "flat");
	}
	const engine = getBonusEngine(catalog, save);
	const parts: StatBreakdown[] = [engine.evaluateGlobal(BONUS_IDS.SALE_PRICE, "archmage")];
	if (catalog.tomeByItemId.has(item.id)) {
		const tomeSale = engine.evaluateGlobal(BONUS_IDS.TOME_SALE_VALUE, "archmage");
		if (tomeSale.factors.length > 0) parts.push(tomeSale);
	}
	const directSale = engine.evaluateGlobal(BONUS_IDS.DIRECT_SALE_VALUE, "archmage");
	if (directSale.factors.length > 0) parts.push(directSale);
	return combineBreakdown("Direct Sell Value", item.sellValue, parts, [], "flat");
}

export function getItemSellValueMultipliers(
	catalog: Catalog,
	save: EvaluatedSave | null,
): { base: number; tome: number } {
	if (!save) return { base: 1, tome: 1 };
	const engine = getBonusEngine(catalog, save);
	const sale = engine.evaluateGlobal(BONUS_IDS.SALE_PRICE, "archmage");
	const direct = engine.evaluateGlobal(BONUS_IDS.DIRECT_SALE_VALUE, "archmage");
	const tome = engine.evaluateGlobal(BONUS_IDS.TOME_SALE_VALUE, "archmage");
	const base =
		sale.combinedMultiplier * (direct.factors.length > 0 ? direct.combinedMultiplier : 1);
	const tomeMult =
		tome.factors.length > 0 ? base * tome.combinedMultiplier : base;
	return { base, tome: tomeMult };
}

export function filterAndSortItems(
	items: readonly ItemDef[],
	query: ItemsDirectoryQuery = {},
	save: EvaluatedSave | null = null,
	catalog?: Catalog,
): ItemDef[] {
	const category = query.category ?? "all";
	const search = query.search ?? "";
	const status = query.status ?? "all";
	const sort = query.sort ?? "default";

	const filtered = items.filter(
		(item) =>
			matchesItemCategoryTab(item, category) &&
			matchesItemSearch(item, search) &&
			matchesItemStatusFilter(item, status, save),
	);

	const sellMults =
		catalog && save ? getItemSellValueMultipliers(catalog, save) : { base: 1, tome: 1 };
	const sellValueFor = (item: ItemDef): number => {
		if (!catalog || !save || item.sellValue <= 0) return item.sellValue;
		return item.sellValue * (catalog.tomeByItemId.has(item.id) ? sellMults.tome : sellMults.base);
	};

	return [...filtered].sort((a, b) => {
		switch (sort) {
			case "name":
				return a.name.localeCompare(b.name) || a.id - b.id;
			case "owned":
				return getOwnedQuantity(b.id, save) - getOwnedQuantity(a.id, save) || a.id - b.id;
			case "sellValue":
				return sellValueFor(b) - sellValueFor(a) || a.id - b.id;
			case "default":
			default:
				return a.id - b.id;
		}
	});
}

export function countItemsByCategoryTab(
	items: readonly ItemDef[],
): Record<ItemCategoryTab, number> {
	const counts: Record<ItemCategoryTab, number> = {
		all: items.length,
		materials: 0,
		reagents: 0,
		documents: 0,
		runes: 0,
		tomes: 0,
		alchemy: 0,
		sigils: 0,
		aspects: 0,
		artifacts: 0,
		market: 0,
	};
	for (const item of items) {
		counts[getItemCategoryTab(item)] += 1;
	}
	return counts;
}

function formatBonusNumber(val: number, minDecimals: number, maxDecimals: number): string {
	const fixed = val.toFixed(maxDecimals);
	const trimmed = fixed.replace(/\.?0+$/, "");
	const dotIdx = trimmed.indexOf(".");
	if (minDecimals <= 0) return trimmed;
	if (dotIdx === -1) return `${trimmed}.${"0".repeat(minDecimals)}`;
	const decimals = trimmed.length - dotIdx - 1;
	return decimals < minDecimals ? `${trimmed}${"0".repeat(minDecimals - decimals)}` : trimmed;
}

function formatPassiveBonusFallback(
	bonusId: number,
	bonusValue: number,
	targetSkillId: number | null,
	catalog: Catalog,
): string {
	const def = catalog.bonusDefs[String(bonusId)];
	const skillPrefix =
		targetSkillId != null && catalog.skillById.has(targetSkillId)
			? `${catalog.skillById.get(targetSkillId)!.name} `
			: "";
	const name = def?.name ?? `Bonus #${bonusId}`;
	const fmt = def?.format ?? "multiplier";

	if (fmt === "multiplier") {
		return `${skillPrefix}${name} ×${formatBonusNumber(1 + bonusValue, 2, 3)}`;
	}
	if (fmt === "percent") {
		return `+${formatBonusNumber(bonusValue * 100, 0, 2)}% ${skillPrefix}${name}`;
	}
	return `+${formatBonusNumber(bonusValue, 0, 2)} ${skillPrefix}${name}`;
}

export function resolveSigilPassiveDescriptions(
	sigil: SigilPassiveDef,
	catalog: Catalog,
): { combatLabel: string; skillingLabel: string } {
	const combatRaw = sigil.combatBonusDescription.trim();
	const skillingRaw = sigil.skillingBonusDescription.trim();

	return {
		combatLabel:
			combatRaw ||
			formatPassiveBonusFallback(sigil.combatBonusId, sigil.combatBonusValue, null, catalog),
		skillingLabel:
			skillingRaw ||
			formatPassiveBonusFallback(
				sigil.skillingBonusId,
				sigil.skillingBonusValue,
				sigil.targetSkillId,
				catalog,
			),
	};
}

export function formatDropChance(chance: number): string {
	if (chance >= 1) return "100%";
	const pct = chance * 100;
	if (pct >= 10) return `${formatBonusNumber(pct, 0, 1)}%`;
	if (pct >= 1) return `${formatBonusNumber(pct, 0, 2)}%`;
	return `${formatBonusNumber(pct, 0, 3)}%`;
}

export interface DescribedAcquisitionSource {
	badge: string;
	label: string;
	detail: string;
	route: string | null;
}

const ACTION_KIND_BADGES: Record<string, string> = {
	action: "Skill Action",
	action_failure: "Action Backfire",
	chromatic_proc: "Chromatic Proc",
	sigilry: "Sigilry Scribing",
	epiphany: "Epiphany Drop",
	stone_seeker: "Stone Seeker",
};

const LOCATION_KIND_BADGES: Record<string, string> = {
	combat_drop: "Combat Drop",
	scavenging: "Scavenging",
	first_victory: "First Victory",
	conquest_reward: "Conquest Reward",
	scavenging_artifact: "Scavenging Relic",
};

export function describeAcquisitionSource(
	source: AcquisitionSource,
	catalog: Catalog,
): DescribedAcquisitionSource {
	switch (source.kind) {
		case "action":
		case "action_failure":
		case "chromatic_proc":
		case "sigilry":
		case "epiphany":
		case "stone_seeker": {
			const action = catalog.actionById.get(source.actionId);
			const skill = catalog.skillById.get(source.skillId);
			const qty = source.amount > 1 ? `×${source.amount} · ` : "";
			return {
				badge: ACTION_KIND_BADGES[source.kind] ?? "Skill Action",
				label: action?.name ?? `Action #${source.actionId}`,
				detail: `${skill?.name ?? `Skill ${source.skillId}`} · ${qty}${formatDropChance(source.chance)}`,
				route: `/skills?skill=${source.skillId}&action=${source.actionId}`,
			};
		}
		case "commodity_swap": {
			const action = catalog.actionById.get(source.actionId);
			const skill = catalog.skillById.get(source.skillId);
			return {
				badge: "Commodity Swap",
				label: action?.name ?? `Action #${source.actionId}`,
				detail: `${skill?.name ?? "Mercantile"} · Tier ${source.minTier}+ · ×${source.amount} (${formatDropChance(source.chance)})`,
				route: `/skills?skill=${source.skillId}&action=${source.actionId}`,
			};
		}
		case "combat_drop":
		case "scavenging":
		case "first_victory":
		case "conquest_reward":
		case "scavenging_artifact": {
			const loc = catalog.locationById.get(source.locationId);
			const qty = source.amount > 1 ? `×${source.amount} · ` : "";
			return {
				badge: LOCATION_KIND_BADGES[source.kind] ?? "Location",
				label: loc?.name ?? `Location #${source.locationId}`,
				detail: `Diff ${source.difficulty} · ${qty}${formatDropChance(source.chance)}`,
				route: `/locations?loc=${source.locationId}`,
			};
		}
		case "appraisal_identify": {
			const inputItem = catalog.itemById.get(source.inputItemId);
			const loc = catalog.locationById.get(source.locationId);
			return {
				badge: "Appraisal",
				label: inputItem?.name ?? `Item #${source.inputItemId}`,
				detail: `${loc?.name ?? `Loc #${source.locationId}`} (Lv ${source.artifactLevel}) · ${formatDropChance(source.chance)}`,
				route: `/items/${source.inputItemId}`,
			};
		}
		case "aspect_forge": {
			const shapeTitle = source.shape.charAt(0).toUpperCase() + source.shape.slice(1);
			return {
				badge: "Aspect Forge",
				label: `Tier ${source.tier} ${shapeTitle} Forge`,
				detail: `${source.sigils.length} Sigil types + ${source.dungeonDrops.length} Dungeon drops`,
				route: null,
			};
		}
		case "gold_shop": {
			return {
				badge: "Gold Shop",
				label: source.label,
				detail: `${source.goldCost.toLocaleString()}g · ×${source.amount}`,
				route: null,
			};
		}
		case "item_transform": {
			const inputItem = catalog.itemById.get(source.inputItemId);
			const goldText = source.costGold > 0 ? ` · ${source.costGold.toLocaleString()}g` : "";
			return {
				badge: "Transform",
				label: inputItem?.name ?? `Item #${source.inputItemId}`,
				detail: `×${source.amount}${goldText}`,
				route: `/items/${source.inputItemId}`,
			};
		}
		case "ubiquitous": {
			return {
				badge: "World Drop",
				label: source.label,
				detail: source.detail,
				route: "/locations",
			};
		}
	}
}
