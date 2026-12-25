import { Tabs } from "@kobalte/core/tabs";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { Icon } from "../components/Icons";
import { ItemDirectoryCard } from "../components/items/ItemDirectoryCard";
import { LoadMoreSentinel } from "../components/ui/LoadMoreSentinel";
import { SearchInput } from "../components/ui/SearchInput";
import {
	computeEffectiveItemSellValue,
	countDiscoveredByCategory,
	countItemsByCategoryTab,
	filterAndSortItems,
	getItemSellValueMultipliers,
	groupItemsByCategory,
	ITEM_CATEGORY_GROUPS,
	ITEM_CATEGORY_TABS,
	type ItemCategoryGroupId,
	type ItemCategoryTab,
	type ItemSortMode,
	type ItemStatusFilter,
} from "../domain/itemsDirectory";
import type { ItemDef } from "../domain/types";
import { useSession } from "../state/sessionContext";
import { createInfiniteScroll } from "../ui/useInfiniteScroll";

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

const ITEMS_PAGE_SIZE = 48;

export function ItemsView() {
	const session = useSession();
	const catalog = session.catalog;

	const [layout, setLayout] = createSignal<"grid" | "list">("grid");
	const [category, setCategory] = createSignal<ItemCategoryTab>("all");
	const [search, setSearch] = createSignal("");
	const [statusFilter, setStatusFilter] = createSignal<ItemStatusFilter>("all");
	const [sortMode, setSortMode] = createSignal<ItemSortMode>("default");

	const categoryCounts = countItemsByCategoryTab(catalog.items);
	const hasLegacyItems = catalog.items.some((item) => item.isLegacy);
	const isSaveMode = createMemo(() => session.activeSave() !== null);
	const sellMultipliers = createMemo(() =>
		getItemSellValueMultipliers(catalog, session.activeSave()),
	);
	const discoveredCounts = createMemo(() =>
		countDiscoveredByCategory(catalog.items, session.activeSave()),
	);
	const discoveredTotal = () => discoveredCounts().all;
	const discoveredPct = () =>
		catalog.items.length > 0 ? (discoveredTotal() / catalog.items.length) * 100 : 0;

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

	const isGrouped = createMemo(() => category() === "all" && sortMode() === "default");

	const categoryGroups = createMemo(() =>
		isGrouped() ? groupItemsByCategory(filteredItems()) : [],
	);

	const fullGroupMap = createMemo(
		() => new Map<ItemCategoryGroupId, ItemDef[]>(categoryGroups().map((g) => [g.id, g.items])),
	);

	const orderedItems = createMemo(() =>
		isGrouped() ? categoryGroups().flatMap((group) => group.items) : filteredItems(),
	);

	const itemScroll = createInfiniteScroll({
		items: orderedItems,
		resetKey: () => `${category()}:${search()}:${statusFilter()}:${sortMode()}`,
		pageSize: ITEMS_PAGE_SIZE,
	});
	const visibleItems = itemScroll.visibleItems;

	const visibleByCategory = createMemo(() =>
		isGrouped()
			? new Map<ItemCategoryGroupId, ItemDef[]>(
					groupItemsByCategory(visibleItems()).map((g) => [g.id, g.items]),
				)
			: new Map<ItemCategoryGroupId, ItemDef[]>(),
	);

	const sellValueFor = (item: ItemDef): number =>
		computeEffectiveItemSellValue(item, catalog, sellMultipliers());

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

	const listContainerClass = () =>
		layout() === "grid"
			? "grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
			: "flex flex-col gap-2";

	return (
		<div class="min-w-0 space-y-4">
			{/* Compact Toolbar */}
			<section class="min-w-0 space-y-3 border-b border-slate-800/80 pb-3.5">
				<div class="flex flex-wrap items-center justify-between gap-2.5">
					<h1 class="font-display text-lg font-bold tracking-wide text-slate-50 sm:text-xl">
						Items
					</h1>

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

				{/* Save-Mode Discovery Progress Strip */}
				<Show when={isSaveMode()}>
					<div
						data-testid="items-discovery-progress"
						class="flex flex-wrap items-center gap-3 rounded-lg border border-slate-800/80 bg-slate-900/50 px-3 py-2"
					>
						<div class="flex items-center gap-2 text-xs">
							<span class="font-medium text-slate-300">Items Discovered</span>
							<span class="font-mono font-semibold text-amber-200 tabular-nums">
								{discoveredTotal()} / {catalog.items.length}
							</span>
							<span class="font-mono text-[11px] text-slate-400 tabular-nums">
								({discoveredPct().toFixed(1)}%)
							</span>
						</div>
						<div class="h-1.5 min-w-[120px] flex-1 overflow-hidden rounded-full bg-slate-800">
							<div
								class="h-full rounded-full bg-amber-400/80 transition-[width] duration-300"
								style={{ width: `${Math.min(100, discoveredPct())}%` }}
							/>
						</div>
					</div>
				</Show>

				{/* Search + Status Filter + Sort Controls */}
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-12">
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

				{/* 14 Category Tabs (All + 13 in-game categories in exact in-game order) */}
				<Tabs
					value={category()}
					onChange={(v) => {
						if (isCategoryTab(v)) setCategory(v);
					}}
					aria-label="Item Categories"
					class="min-w-0 max-w-full"
				>
					<Tabs.List class="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
						<For each={ITEM_CATEGORY_TABS}>
							{(tab) => {
								const active = () => category() === tab.id;
								return (
									<Tabs.Trigger
										value={tab.id}
										data-testid={`items-cat-${tab.id}`}
										class={[
											"inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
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
				<div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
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
			<section data-testid="items-results" data-layout={layout()}>
				<Show
					when={filteredItems().length > 0}
					fallback={
						<div class="rounded-xl border border-slate-800/80 bg-[#0d1422]/80 p-8 text-center">
							<p class="text-sm font-medium text-slate-300">
								No items match the current filters.
							</p>
							<p class="mt-1 text-xs text-slate-500">
								{session.activeSave() === null &&
								(statusFilter() === "owned" || statusFilter() === "discovered")
									? "Import an AT1:/AT2: save export to filter by Owned or Discovered inventory."
									: "Try clearing your search query or switching back to All Items."}
							</p>
						</div>
					}
				>
					<Show
						when={isGrouped()}
						fallback={
							<div class={listContainerClass()}>
								<For each={visibleItems()}>
									{(item) => (
										<ItemDirectoryCard
											item={item}
											layout={layout()}
											save={session.activeSave()}
											sellValue={sellValueFor(item)}
											showCategoryBadge={category() === "all"}
										/>
									)}
								</For>
							</div>
						}
					>
						<div class="space-y-5">
							<For each={ITEM_CATEGORY_GROUPS}>
								{(group) => {
									const groupVisible = createMemo(
										() => visibleByCategory().get(group.id) ?? [],
									);
									const groupFull = createMemo(
										() => fullGroupMap().get(group.id) ?? [],
									);
									return (
										<Show when={groupVisible().length > 0}>
											<section
												data-testid={`items-section-${group.id}`}
												class="space-y-2.5"
											>
												<div class="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-1.5">
													<h2 class="font-display text-sm font-bold tracking-wide text-slate-200 uppercase">
														{group.label}
													</h2>
													<span class="font-mono text-xs text-slate-400 tabular-nums">
														<Show
															when={isSaveMode()}
															fallback={groupFull().length}
														>
															<Show
																when={
																	groupFull().length !==
																	categoryCounts[group.id]
																}
																fallback={`${discoveredCounts()[group.id]} / ${categoryCounts[group.id]}`}
															>
																{groupFull().length} shown ·{" "}
																{discoveredCounts()[group.id]} /{" "}
																{categoryCounts[group.id]}
															</Show>
														</Show>
													</span>
												</div>

												<div class={listContainerClass()}>
													<For each={groupVisible()}>
														{(item) => (
															<ItemDirectoryCard
																item={item}
																layout={layout()}
																save={session.activeSave()}
																sellValue={sellValueFor(item)}
																showCategoryBadge={false}
															/>
														)}
													</For>
												</div>
											</section>
										</Show>
									);
								}}
							</For>
						</div>
					</Show>
				</Show>
			</section>

			<LoadMoreSentinel
				hasMore={itemScroll.hasMore()}
				loadedCount={visibleItems().length}
				totalCount={orderedItems().length}
				onLoadMore={itemScroll.loadMore}
				sentinelRef={itemScroll.setSentinelEl}
				testId="items-load-more-sentinel"
				buttonTestId="items-load-more-btn"
			/>
		</div>
	);
}
