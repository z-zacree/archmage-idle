import { Tabs } from "@kobalte/core/tabs";
import { useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { LocationCard } from "../components/locations/LocationCard";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadMoreSentinel } from "../components/ui/LoadMoreSentinel";
import { SearchInput } from "../components/ui/SearchInput";
import { ToggleSwitch } from "../components/ui/ToggleSwitch";
import {
	countLocationsByRegion,
	filterLocations,
	getActiveTonicSummary,
	groupLocationsByRegion,
	LOCATION_REGIONS,
	LOCATION_REGION_TABS,
} from "../domain/locations";
import type { LocationDef, LocationRegion, LocationRegionFilter, LocationStatusFilter } from "../domain/types";
import { useSession } from "../state/sessionContext";
import { getElementTheme } from "../ui/themes";
import { createInfiniteScroll } from "../ui/useInfiniteScroll";

const LOCATION_STATUS_FILTERS: readonly LocationStatusFilter[] = [
	"all",
	"conquered",
	"accessible",
	"locked",
];
const LOCATION_STATUS_SET = new Set<string>(LOCATION_STATUS_FILTERS);
function isLocationStatusFilter(v: string): v is LocationStatusFilter {
	return LOCATION_STATUS_SET.has(v);
}

const LOCATION_REGION_SET = new Set<string>(LOCATION_REGION_TABS.map((t) => t.id));
function isLocationRegionFilter(v: string): v is LocationRegionFilter {
	return LOCATION_REGION_SET.has(v);
}

const LOCATIONS_PAGE_SIZE = 12;

export function LocationsView() {
	const session = useSession();
	const catalog = session.catalog;
	const [searchParams, setSearchParams] = useSearchParams();

	const [region, setRegion] = createSignal<LocationRegionFilter>("all");
	const [dungeonsOnly, setDungeonsOnly] = createSignal(searchParams.dungeons === "1");
	const [statusFilter, setStatusFilter] = createSignal<LocationStatusFilter>("all");
	const [search, setSearch] = createSignal("");

	createEffect(
		() => searchParams.dungeons,
		(d) => {
			if (d === "1") setDungeonsOnly(true);
		},
	);

	const highlightedLocId = createMemo(() => {
		const raw = Number(searchParams.loc);
		return Number.isFinite(raw) && catalog.locationById.has(raw) ? raw : null;
	});

	const regionCounts = countLocationsByRegion(catalog.locations);
	const totalDungeons = catalog.locations.filter((l) => l.isDungeon).length;

	const filteredLocations = createMemo(() =>
		filterLocations(
			catalog,
			{
				region: region(),
				dungeonsOnly: dungeonsOnly(),
				status: statusFilter(),
				search: search(),
			},
			session.activeSave(),
		),
	);

	const regionGroups = createMemo(() => groupLocationsByRegion(filteredLocations()));
	const fullRegionMap = createMemo(() => {
		const map = new Map<LocationRegion, LocationDef[]>();
		for (const group of regionGroups()) {
			map.set(group.region, group.locations);
		}
		return map;
	});
	const orderedLocations = createMemo(() =>
		regionGroups().flatMap((group) =>
			group.locations.map((location) => ({ region: group.region, location })),
		),
	);
	const locationScroll = createInfiniteScroll({
		items: orderedLocations,
		resetKey: () =>
			`${region()}:${dungeonsOnly() ? 1 : 0}:${statusFilter()}:${search().trim().toLowerCase()}`,
		pageSize: LOCATIONS_PAGE_SIZE,
		showAll: () => highlightedLocId() !== null,
	});
	const locationsByRegion = createMemo(() => {
		const map = new Map<LocationRegion, LocationDef[]>();
		for (const entry of locationScroll.visibleItems()) {
			const arr = map.get(entry.region) ?? [];
			arr.push(entry.location);
			map.set(entry.region, arr);
		}
		return map;
	});

	const activeTonicSummary = createMemo(() =>
		getActiveTonicSummary(catalog, session.activeSave()),
	);

	const hasActiveFilters = createMemo(
		() =>
			region() !== "all" ||
			dungeonsOnly() ||
			statusFilter() !== "all" ||
			search().trim() !== "",
	);

	const resetFilters = () => {
		setRegion("all");
		setDungeonsOnly(false);
		setStatusFilter("all");
		setSearch("");
		if (searchParams.dungeons) {
			setSearchParams({ dungeons: undefined });
		}
	};

	const handleDungeonsToggle = (checked: boolean) => {
		setDungeonsOnly(checked);
		if (!checked && searchParams.dungeons) {
			setSearchParams({ dungeons: undefined });
		}
	};

	const selectLocation = (locId: number) => {
		setSearchParams({ loc: String(locId) });
	};

	createEffect(
		() => highlightedLocId(),
		(locId) => {
			if (locId == null || typeof document === "undefined") return;
			const el = document.getElementById(`location-card-${locId}`);
			el?.scrollIntoView({ behavior: "smooth", block: "center" });
			el?.focus({ preventScroll: true });
		},
	);

	return (
		<div class="space-y-4">
			{/* Lightweight Compact Toolbar */}
			<section
				data-testid="locations-toolbar"
				class="space-y-2.5 border-b border-slate-800/80 pb-3"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div class="flex min-w-0 flex-wrap items-center gap-2">
						<h1 class="font-display text-lg font-bold tracking-wide text-slate-50">
							Locations
						</h1>
						<Show
							when={session.activeSave()}
							fallback={
								<span class="rounded-full border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 text-[11px] font-medium text-sky-200">
									Codex · Base Values
								</span>
							}
						>
							{(save) => (
								<span class="rounded-full border border-emerald-400/35 bg-emerald-400/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-200 tabular-nums">
									{save().completion.conqueredLocations}/
									{catalog.locations.length} Conquered
								</span>
							)}
						</Show>
						<Show when={activeTonicSummary()}>
							{(tonic) => (
								<span
									data-testid="locations-active-tonic"
									class="rounded-full border border-purple-400/35 bg-purple-400/10 px-2 py-0.5 text-[11px] font-medium text-purple-200"
								>
									Tonic: {tonic().name} ({tonic().ownedQty})
								</span>
							)}
						</Show>
					</div>

					{/* Dungeons Only Kobalte Switch */}
					<ToggleSwitch
						checked={dungeonsOnly()}
						onChange={handleDungeonsToggle}
						label="Dungeons only"
						badge={totalDungeons}
						tone="purple"
						testId="locations-dungeons-toggle"
					/>
				</div>

				{/* Search + Status Filter (Status Filter when save is loaded) */}
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-12">
					<SearchInput
						value={search()}
						onInput={setSearch}
						testId="locations-search-input"
						ariaLabel="Search locations by name, enemy, or dropped item"
						placeholder="Search by location, enemy, or dropped item (e.g. Ember Shard)..."
						class={session.activeSave() !== null ? "sm:col-span-8" : "sm:col-span-12"}
					/>

					<Show when={session.activeSave() !== null}>
						<div class="sm:col-span-4">
							<select
								data-testid="locations-status-filter"
								aria-label="Filter locations by conquest status"
								value={statusFilter()}
								onChange={(e) => {
									const next = e.currentTarget.value;
									if (isLocationStatusFilter(next)) setStatusFilter(next);
								}}
								class="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400/60 focus:outline-none"
							>
								<option value="all">Status: All Locations</option>
								<option value="conquered">Conquered</option>
								<option value="accessible">Accessible</option>
								<option value="locked">Locked</option>
							</select>
						</div>
					</Show>
				</div>

				{/* Region Filter Tabs + Compact Result Counter & Reset */}
				<div class="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
					<Tabs
						value={region()}
						onChange={(val) => {
							if (isLocationRegionFilter(val)) setRegion(val);
						}}
						aria-label="Location Regions"
						class="max-w-full min-w-0"
					>
						<Tabs.List class="flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
							<For each={LOCATION_REGION_TABS}>
								{(tab) => {
									const active = () => region() === tab.id;
									return (
										<Tabs.Trigger
											value={tab.id}
											data-testid={`locations-region-${tab.id}`}
											class={[
												"inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition",
												active()
													? "border-amber-400/45 bg-amber-400/15 text-amber-200"
													: "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:text-slate-100",
											]}
										>
											<Show when={tab.id !== "all"}>
												<span
													class={[
														"h-2 w-2 shrink-0 rounded-full",
														getElementTheme(tab.id).dotClass,
													]}
												/>
											</Show>
											<span>{tab.id === "all" ? "All" : tab.label}</span>
											<span
												class={[
													"font-mono text-[10px] tabular-nums",
													active() ? "text-amber-300" : "text-slate-500",
												]}
											>
												{regionCounts[tab.id]}
											</span>
										</Tabs.Trigger>
									);
								}}
							</For>
						</Tabs.List>
					</Tabs>

					<div class="flex shrink-0 items-center justify-between gap-2 text-xs text-slate-400 md:justify-end">
						<span
							data-testid="locations-result-count"
							class="font-mono text-[11px] tabular-nums"
						>
							Showing {filteredLocations().length} of {catalog.locations.length}{" "}
							Locations
						</span>
						<Show when={hasActiveFilters()}>
							<button
								type="button"
								onClick={resetFilters}
								class="cursor-pointer text-xs text-amber-300 hover:underline"
							>
								Reset filters
							</button>
						</Show>
					</div>
				</div>
			</section>

			{/* Region-Grouped Location Cards (stably keyed by region so filtering reuses card DOM) */}
			<Show
				when={regionGroups().length > 0}
				fallback={
					<EmptyState message="No locations match the current filters. Try clearing your search query, toggling off Dungeons only, or switching back to All Regions." />
				}
			>
				<div class="space-y-6">
					<For each={LOCATION_REGIONS}>
						{(reg) => {
							const locs = createMemo(() => locationsByRegion().get(reg.id) ?? []);
							const fullLocs = createMemo(() => fullRegionMap().get(reg.id) ?? []);
							const theme = getElementTheme(reg.id);
							const dungeonCount = createMemo(
								() => fullLocs().filter((l) => l.isDungeon).length,
							);
							return (
								<Show when={locs().length > 0}>
									<section
										data-testid={`region-section-${reg.id}`}
										class="space-y-3"
									>
										<div
											class={[
												"flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-slate-900/40 px-3 py-1.5 sm:px-3.5 sm:py-2",
												theme.headerBorderClass,
											]}
										>
											<div class="flex items-center gap-2">
												<span
													class={[
														"h-2.5 w-2.5 rounded-full",
														theme.dotClass,
													]}
												/>
												<h2
													class={[
														"font-display text-sm font-bold tracking-wide uppercase",
														theme.accentTextClass,
													]}
												>
													{reg.label} Region
												</h2>
											</div>
											<span class="font-mono text-[11px] text-slate-300 tabular-nums">
												{fullLocs().length}{" "}
												{fullLocs().length === 1
													? "Location"
													: "Locations"}
												<Show when={dungeonCount() > 0}>
													{" "}
													· {dungeonCount()}{" "}
													{dungeonCount() === 1 ? "Dungeon" : "Dungeons"}
												</Show>
											</span>
										</div>

										<div class="grid grid-cols-1 gap-3 xl:grid-cols-2">
											<For each={locs()}>
												{(loc) => (
													<LocationCard
														location={loc}
														highlighted={highlightedLocId() === loc.id}
														onSelect={selectLocation}
													/>
												)}
											</For>
										</div>
									</section>
								</Show>
							);
						}}
					</For>
					<LoadMoreSentinel
						hasMore={locationScroll.hasMore()}
						loadedCount={locationScroll.visibleItems().length}
						totalCount={orderedLocations().length}
						onLoadMore={locationScroll.loadMore}
						sentinelRef={locationScroll.setSentinelEl}
						testId="locations-load-more-sentinel"
						buttonTestId="locations-load-more-btn"
					/>
				</div>
			</Show>
		</div>
	);
}
