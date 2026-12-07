import { Tabs } from "@kobalte/core/tabs";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { Icon, type IconName } from "../components/Icons";
import { GoldAmount } from "../components/ui/GoldAmount";
import { SearchInput } from "../components/ui/SearchInput";
import {
	countItemsByCategoryTab,
	filterAndSortItems,
	formatRawItemCategory,
	getItemSellValueMultipliers,
	getOwnedQuantity,
	isItemDiscovered,
	ITEM_CATEGORY_TABS,
	type ItemCategoryTab,
	type ItemSortMode,
	type ItemStatusFilter,
} from "../domain/itemsDirectory";
import type { EvaluatedSave, ItemDef } from "../domain/types";
import { useSession } from "../state/sessionContext";
import { capitalize } from "../ui/format";
import { getRarityTheme } from "../ui/themes";

const CATEGORY_TAB_IDS = new Set<string>(ITEM_CATEGORY_TABS.map((t) => t.id));
function isCategoryTab(v: string): v is ItemCategoryTab {
	return CATEGORY_TAB_IDS.has(v);
}

const ITEM_STATUS_FILTERS: readonly ItemStatusFilter[] = [
	"all",
	"owned",
	"unowned",
	"discovered",
	"undiscovered",
	"legacy",
];
const ITEM_STATUS_SET = new Set<string>(ITEM_STATUS_FILTERS);
function isItemStatusFilter(v: string): v is ItemStatusFilter {
	return ITEM_STATUS_SET.has(v);
}

const ITEM_SORT_MODES: readonly ItemSortMode[] = ["default", "name", "owned", "sellValue"];
const ITEM_SORT_SET = new Set<string>(ITEM_SORT_MODES);
function isItemSortMode(v: string): v is ItemSortMode {
	return ITEM_SORT_SET.has(v);
}

function getCategoryIcon(category: string): IconName {
	switch (category) {
		case "rune":
		case "spellTome":
			return "flame";
		case "sigil":
		case "aspect":
			return "sparkle";
		case "potion":
		case "tonic":
		case "elixir":
			return "bolt";
		default:
			return "items";
	}
}

function ItemDirectoryEntry(props: {
	item: ItemDef;
	layout: "grid" | "list";
	save: EvaluatedSave | null;
	sellValue: number;
}) {
	const rarity = () => getRarityTheme(props.item.rarity);
	const ownedQty = () => getOwnedQuantity(props.item.id, props.save);
	const discovered = () => isItemDiscovered(props.item.id, props.save);
	const saveOne = () => props.save?.saveOneItems.has(props.item.id) ?? false;

	return (
		<a
			href={`/items/${props.item.id}`}
			data-testid={`item-entry-${props.item.id}`}
			class={[
				"cv-item-card group rounded-xl border bg-obsidian-900/90 transition hover:bg-obsidian-800",
				rarity().border,
				props.layout === "grid"
					? "flex flex-col justify-between p-3.5"
					: "flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 sm:flex-nowrap",
			]}
		>
			<div class="min-w-0 flex-1">
				<div class="flex items-start justify-between gap-2">
					<div class="flex min-w-0 items-center gap-2">
						<span
							class={[
								"flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/90 text-slate-300 group-hover:text-amber-200",
							]}
						>
							<Icon name={getCategoryIcon(props.item.category)} class="h-3.5 w-3.5" />
						</span>
						<span class="truncate text-sm font-semibold text-slate-100 group-hover:text-amber-100">
							{props.item.name}
						</span>
					</div>

					<Show when={props.layout === "grid"}>
						<span
							class={[
								"shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
								rarity().badge,
							]}
						>
							{capitalize(props.item.rarity)}
						</span>
					</Show>
				</div>

				<Show when={props.layout === "grid"}>
					<p class="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-400">
						{props.item.description}
					</p>
				</Show>

				<div class="mt-2 flex flex-wrap items-center gap-1.5">
					<span class="rounded border border-slate-700/80 bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
						{formatRawItemCategory(props.item.category)}
					</span>
					<Show when={props.layout === "list"}>
						<span
							class={[
								"rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
								rarity().badge,
							]}
						>
							{capitalize(props.item.rarity)}
						</span>
					</Show>
					<Show when={props.item.isLegacy}>
						<span class="rounded border border-rose-500/40 bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-rose-200">
							Legacy Item
						</span>
					</Show>
					<Show when={!props.item.stackable}>
						<span class="rounded border border-slate-700/70 bg-slate-900/60 px-1.5 py-0.5 text-[10px] text-slate-400">
							Unique
						</span>
					</Show>
					<Show when={saveOne()}>
						<span class="rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
							Save-One
						</span>
					</Show>
				</div>
			</div>

			<div
				class={[
					"flex items-center gap-2.5 text-xs",
					props.layout === "grid"
						? "mt-3 justify-between border-t border-slate-800/80 pt-2.5"
						: "shrink-0 justify-end",
				]}
			>
				<GoldAmount
					amount={props.sellValue}
					class="font-mono text-xs font-medium text-amber-300"
				/>

				<Show
					when={props.save !== null}
					fallback={
						<span class="font-mono text-[11px] text-slate-500 tabular-nums">
							#{props.item.id}
						</span>
					}
				>
					<div class="flex items-center gap-1.5">
						<span
							class={[
								"rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
								ownedQty() > 0
									? "border border-emerald-500/35 bg-emerald-500/12 text-emerald-200"
									: "border border-slate-800 bg-slate-900/70 text-slate-400",
							]}
						>
							Owned: {ownedQty().toLocaleString()}
						</span>
						<span
							class={[
								"rounded px-1.5 py-0.5 text-[10px] font-medium",
								discovered()
									? "border border-sky-500/30 bg-sky-500/10 text-sky-300"
									: "border border-slate-800 bg-slate-950/80 text-slate-500",
							]}
						>
							{discovered() ? "Discovered" : "Undiscovered"}
						</span>
					</div>
				</Show>
			</div>
		</a>
	);
}

const ITEMS_PAGE_SIZE = 48;

export function ItemsView() {
	const session = useSession();
	const catalog = session.catalog;

	const [layout, setLayout] = createSignal<"grid" | "list">("grid");
	const [category, setCategory] = createSignal<ItemCategoryTab>("all");
	const [search, setSearch] = createSignal("");
	const [statusFilter, setStatusFilter] = createSignal<ItemStatusFilter>("all");
	const [sortMode, setSortMode] = createSignal<ItemSortMode>("default");
	const [visibleCount, setVisibleCount] = createSignal(ITEMS_PAGE_SIZE);
	const [sentinelEl, setSentinelEl] = createSignal<HTMLDivElement | null>(null);

	const categoryCounts = countItemsByCategoryTab(catalog.items);
	const hasLegacyItems = catalog.items.some((item) => item.isLegacy);
	const isSaveMode = createMemo(() => session.activeSave() !== null);
	const sellMultipliers = createMemo(() =>
		getItemSellValueMultipliers(catalog, session.activeSave()),
	);

	createEffect(
		() => isSaveMode(),
		(hasSave) => {
			if (!hasSave && statusFilter() !== "all" && statusFilter() !== "legacy") {
				setStatusFilter("all");
			}
		},
	);

	const filteredItems = createMemo(() =>
		filterAndSortItems(
			catalog.items,
			{
				category: category(),
				search: search(),
				status: statusFilter(),
				sort: sortMode(),
			},
			session.activeSave(),
			catalog,
		),
	);

	const visibleItems = createMemo(() => filteredItems().slice(0, visibleCount()));
	const hasMore = createMemo(() => visibleCount() < filteredItems().length);

	const loadMore = () => {
		setVisibleCount((n) => Math.min(n + ITEMS_PAGE_SIZE, filteredItems().length));
	};

	createEffect(
		() => [category(), search(), statusFilter(), sortMode()] as const,
		() => {
			setVisibleCount(ITEMS_PAGE_SIZE);
		},
		{ defer: true },
	);

	createEffect(
		() => (hasMore() ? sentinelEl() : null),
		(el) => {
			if (!el || typeof IntersectionObserver === "undefined") return;
			const root = el.closest('[data-testid="app-scroll-container"]');
			const observer = new IntersectionObserver(
				(entries) => {
					if (entries.some((e) => e.isIntersecting)) loadMore();
				},
				{ root, rootMargin: "320px 0px" },
			);
			observer.observe(el);
			return () => observer.disconnect();
		},
	);

	const hasActiveFilters = createMemo(
		() =>
			category() !== "all" ||
			search().trim() !== "" ||
			statusFilter() !== "all" ||
			sortMode() !== "default",
	);

	const resetFilters = () => {
		setCategory("all");
		setSearch("");
		setStatusFilter("all");
		setSortMode("default");
	};

	return (
		<div class="space-y-4">
			{/* Header & Search / Filter / Sort Bar */}
			<section class="rounded-xl border border-slate-800 bg-[#0d1422]/95 p-4 shadow-md">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div>
						<h1 class="font-display text-lg font-bold tracking-wide text-slate-50 sm:text-xl">
							Items Codex
						</h1>
						<p class="mt-0.5 text-xs text-slate-400">
							Inspect every Catalog item, Sigil Passive, Aspect multiplier, upstream
							Acquisition source, and downstream consumer.
						</p>
					</div>

					{/* Grid / List Layout Toggle */}
					<div class="inline-flex items-center rounded-lg border border-slate-800 bg-slate-950/80 p-0.5">
						<button
							type="button"
							data-testid="items-layout-grid"
							aria-pressed={layout() === "grid" ? "true" : "false"}
							onClick={() => setLayout("grid")}
							class={[
								"inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition",
								layout() === "grid"
									? "bg-amber-400/15 text-amber-200 shadow-xs"
									: "text-slate-400 hover:text-slate-200",
							]}
						>
							<Icon name="grid" class="h-3.5 w-3.5" />
							<span>Grid</span>
						</button>
						<button
							type="button"
							data-testid="items-layout-list"
							aria-pressed={layout() === "list" ? "true" : "false"}
							onClick={() => setLayout("list")}
							class={[
								"inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition",
								layout() === "list"
									? "bg-amber-400/15 text-amber-200 shadow-xs"
									: "text-slate-400 hover:text-slate-200",
							]}
						>
							<Icon name="list" class="h-3.5 w-3.5" />
							<span>List</span>
						</button>
					</div>
				</div>

				{/* Search + Status Filter + Sort Controls */}
				<div class="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
					<SearchInput
						value={search()}
						onInput={setSearch}
						placeholder={`Search ${catalog.items.length} items by name or description...`}
						ariaLabel="Search items by name or description"
						testId="items-search-input"
						class="sm:col-span-6"
					/>

					<div class="sm:col-span-3">
						<select
							data-testid="items-status-filter"
							aria-label="Filter items by ownership or discovery status"
							value={statusFilter()}
							onChange={(e) => {
								const next = e.currentTarget.value;
								if (isItemStatusFilter(next)) setStatusFilter(next);
							}}
							class="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400/60 focus:outline-none"
						>
							<option value="all">Status: All Items</option>
							<option value="owned" disabled={!isSaveMode()}>
								{isSaveMode() ? "Owned Only" : "Owned Only (Save required)"}
							</option>
							<option value="unowned" disabled={!isSaveMode()}>
								{isSaveMode() ? "Unowned Only" : "Unowned Only (Save required)"}
							</option>
							<option value="discovered" disabled={!isSaveMode()}>
								{isSaveMode() ? "Discovered" : "Discovered (Save required)"}
							</option>
							<option value="undiscovered" disabled={!isSaveMode()}>
								{isSaveMode() ? "Undiscovered" : "Undiscovered (Save required)"}
							</option>
							<Show when={hasLegacyItems}>
								<option value="legacy">Legacy Items</option>
							</Show>
						</select>
					</div>

					<div class="sm:col-span-3">
						<select
							data-testid="items-sort-select"
							aria-label="Sort items"
							value={sortMode()}
							onChange={(e) => {
								const next = e.currentTarget.value;
								if (isItemSortMode(next)) setSortMode(next);
							}}
							class="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400/60 focus:outline-none"
						>
							<option value="default">Sort: Catalog Order</option>
							<option value="name">Sort: Name (A-Z)</option>
							<option value="owned">Sort: Owned Qty</option>
							<option value="sellValue">Sort: Sell Value</option>
						</select>
					</div>
				</div>

				{/* 11 Category Tabs (Kobalte Tabs for keyboard navigation) */}
				<Tabs
					value={category()}
					onChange={(v) => {
						if (isCategoryTab(v)) setCategory(v);
					}}
					aria-label="Item Categories"
					class="mt-3.5 border-t border-slate-800/80 pt-3"
				>
					<Tabs.List class="flex flex-wrap gap-1.5">
						<For each={ITEM_CATEGORY_TABS}>
							{(tab) => {
								const active = () => category() === tab.id;
								return (
									<Tabs.Trigger
										value={tab.id}
										data-testid={`items-cat-${tab.id}`}
										class={[
											"inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
											active()
												? "border-amber-400/40 bg-amber-400/15 text-amber-200"
												: "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:text-slate-100",
										]}
									>
										<span>{tab.label}</span>
										<span
											class={[
												"font-mono text-[10px] tabular-nums",
												active() ? "text-amber-300" : "text-slate-500",
											]}
										>
											{categoryCounts[tab.id]}
										</span>
									</Tabs.Trigger>
								);
							}}
						</For>
					</Tabs.List>
				</Tabs>

				{/* Result Counter + Reset Filters */}
				<div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
					<span data-testid="items-result-count" class="font-mono tabular-nums">
						Showing {filteredItems().length} of {catalog.items.length} Items
					</span>

					<Show when={hasActiveFilters()}>
						<button
							type="button"
							onClick={resetFilters}
							class="text-xs text-amber-300 hover:underline"
						>
							Reset filters
						</button>
					</Show>
				</div>
			</section>

			{/* Results Container */}
			<section
				data-testid="items-results"
				data-layout={layout()}
				class={[
					layout() === "grid"
						? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
						: "flex flex-col gap-2",
				]}
			>
				<Show
					when={filteredItems().length > 0}
					fallback={
						<div class="col-span-full rounded-xl border border-slate-800/80 bg-[#0d1422]/80 p-8 text-center">
							<p class="text-sm font-medium text-slate-300">
								No items match the current filters.
							</p>
							<p class="mt-1 text-xs text-slate-500">
								{session.activeSave() === null &&
								(statusFilter() === "owned" || statusFilter() === "discovered")
									? "Import an AT1: save export to filter by Owned or Discovered inventory."
									: "Try clearing your search query or switching back to All Items."}
							</p>
						</div>
					}
				>
					<For each={visibleItems()}>
						{(item) => (
							<ItemDirectoryEntry
								item={item}
								layout={layout()}
								save={session.activeSave()}
								sellValue={
									item.sellValue > 0
										? item.sellValue *
											(catalog.tomeByItemId.has(item.id)
												? sellMultipliers().tome
												: sellMultipliers().base)
										: item.sellValue
								}
							/>
						)}
					</For>
				</Show>
			</section>

			<Show when={hasMore()}>
				<div
					ref={setSentinelEl}
					data-testid="items-load-more-sentinel"
					class="flex items-center justify-center gap-3 py-4 text-xs text-slate-400"
				>
					<span class="font-mono tabular-nums">
						Loaded {visibleItems().length} of {filteredItems().length}
					</span>
					<button
						type="button"
						data-testid="items-load-more-btn"
						onClick={loadMore}
						class="rounded-md border border-slate-700/90 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
					>
						Load more
					</button>
				</div>
			</Show>
		</div>
	);
}
