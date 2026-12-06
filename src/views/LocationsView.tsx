import { Switch } from "@kobalte/core/switch";
import { Tabs } from "@kobalte/core/tabs";
import { useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { Icon } from "../components/Icons";
import { StatBreakdownPopover } from "../components/StatBreakdownPopover";
import { getCatalog } from "../domain/catalog";
import {
	countLocationsByRegion,
	evaluateLocationStats,
	filterLocations,
	getActiveTonicSummary,
	groupLocationsByRegion,
	LOCATION_REGION_TABS,
} from "../domain/locations";
import type {
	ItemRef,
	LocationDef,
	LocationRegion,
	LocationRegionFilter,
	LocationStatus,
	LocationStatusFilter,
} from "../domain/types";
import { useSession } from "../state/sessionContext";

interface RegionTheme {
	dotClass: string;
	headerBorderClass: string;
	badgeClass: string;
	accentTextClass: string;
}

const REGION_THEMES: Record<LocationRegion, RegionTheme> = {
	neutral: {
		dotClass: "bg-emerald-400",
		headerBorderClass: "border-emerald-500/30 bg-emerald-500/8",
		badgeClass: "border-emerald-500/35 bg-emerald-500/12 text-emerald-200",
		accentTextClass: "text-emerald-300",
	},
	fire: {
		dotClass: "bg-orange-400",
		headerBorderClass: "border-orange-500/30 bg-orange-500/8",
		badgeClass: "border-orange-500/35 bg-orange-500/12 text-orange-200",
		accentTextClass: "text-orange-300",
	},
	ice: {
		dotClass: "bg-sky-400",
		headerBorderClass: "border-sky-500/30 bg-sky-500/8",
		badgeClass: "border-sky-500/35 bg-sky-500/12 text-sky-200",
		accentTextClass: "text-sky-300",
	},
	lightning: {
		dotClass: "bg-amber-400",
		headerBorderClass: "border-amber-500/30 bg-amber-500/8",
		badgeClass: "border-amber-500/35 bg-amber-500/12 text-amber-200",
		accentTextClass: "text-amber-300",
	},
};

function formatDropChance(chance: number): string {
	const pct = chance * 100;
	if (pct >= 100) return "100%";
	if (pct >= 10) return `${Number(pct.toFixed(1))}%`;
	if (pct >= 1) return `${Number(pct.toFixed(2))}%`;
	return `${Number(pct.toFixed(3))}%`;
}

function formatQuantity(qty: number): string {
	if (Math.abs(qty - Math.round(qty)) < 0.005) return `×${Math.round(qty).toLocaleString()}`;
	return `×${Number(qty.toFixed(2))}`;
}

function formatCompactNumber(val: number): string {
	if (val >= 1e9) return `${Number((val / 1e9).toFixed(2))}B`;
	if (val >= 1e6) return `${Number((val / 1e6).toFixed(2))}M`;
	if (val >= 1e4) return `${Number((val / 1e3).toFixed(1))}k`;
	return Number(val.toFixed(1)).toLocaleString();
}

function statusBadge(status: LocationStatus): { label: string; cls: string } {
	switch (status) {
		case "conquered":
			return {
				label: "Conquered",
				cls: "border-emerald-500/40 bg-emerald-500/12 text-emerald-200",
			};
		case "accessible":
			return {
				label: "Accessible",
				cls: "border-sky-500/40 bg-sky-500/12 text-sky-200",
			};
		default:
			return {
				label: "Locked",
				cls: "border-slate-700 bg-slate-900/90 text-slate-400",
			};
	}
}

function RewardItemChip(props: {
	label: string;
	reward: ItemRef;
	ownedQty: number | null;
	claimed: boolean;
}) {
	const catalog = getCatalog();
	const item = () => catalog.itemById.get(props.reward.itemId);
	return (
		<a
			href={`/items/${props.reward.itemId}`}
			data-testid={`reward-item-${props.reward.itemId}`}
			data-claimed={props.claimed ? "true" : "false"}
			class={[
				"inline-flex min-w-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition hover:border-amber-400/50 hover:text-amber-200",
				props.claimed
					? "border-emerald-500/30 bg-emerald-500/8 text-slate-300"
					: "border-slate-700/80 bg-slate-900/80 text-slate-200",
			].join(" ")}
		>
			<span class="text-[10px] font-medium text-slate-400">{props.label}:</span>
			<span class="truncate font-medium">
				{item()?.name ?? `Item #${props.reward.itemId}`}
			</span>
			<span class="font-mono text-[10px] text-amber-300 tabular-nums">
				×{props.reward.amount.toLocaleString()}
			</span>
			<Show when={props.claimed}>
				<span class="rounded border border-emerald-500/35 bg-emerald-500/15 px-1 py-0.25 text-[9px] font-semibold text-emerald-200 uppercase">
					Claimed
				</span>
			</Show>
			<Show when={props.ownedQty !== null}>
				<span class="rounded bg-slate-950/90 px-1 py-0.25 font-mono text-[10px] text-slate-400 tabular-nums">
					{props.ownedQty!.toLocaleString()}
				</span>
			</Show>
		</a>
	);
}

function LocationCard(props: {
	location: LocationDef;
	highlighted: boolean;
	onSelect: (id: number) => void;
}) {
	const catalog = getCatalog();
	const session = useSession();
	const stats = createMemo(() =>
		session.evaluate((c, s) => evaluateLocationStats(c, s, props.location.id)),
	);
	const theme = () => REGION_THEMES[(props.location.element as LocationRegion) ?? "neutral"];
	const badge = () => statusBadge(stats().status);
	const isLocked = () => !stats().isCodexMode && stats().status === "locked";

	const ownedQty = (itemId: number): number | null => {
		const save = session.activeSave();
		if (!save) return null;
		return save.inventory.get(itemId) ?? 0;
	};

	const adjacentUnlockHint = () => {
		const names = props.location.adjacentIds
			.map((id) => catalog.locationById.get(id)?.name)
			.filter((n): n is string => Boolean(n))
			.slice(0, 2);
		return names.length > 0
			? `Conquer an adjacent Location (e.g. ${names.join(", ")})`
			: "Conquer an adjacent Location to unlock";
	};

	return (
		<article
			id={`location-card-${props.location.id}`}
			tabindex="-1"
			data-testid={`location-card-${props.location.id}`}
			data-region={props.location.element}
			data-dungeon={props.location.isDungeon ? "true" : "false"}
			data-status={stats().status}
			data-highlighted={props.highlighted ? "true" : "false"}
			class={[
				"flex flex-col justify-between rounded-xl border bg-[#0d1424]/95 p-4 transition focus:outline-none",
				props.highlighted
					? "border-amber-400/75 ring-2 ring-amber-400/35"
					: props.location.isDungeon
						? "border-purple-500/35 hover:border-purple-400/60"
						: "border-slate-800/90 hover:border-slate-700",
				isLocked() ? "opacity-75" : "",
			].join(" ")}
		>
			<div class="space-y-3">
				{/* Title Row */}
				<div class="flex flex-wrap items-start justify-between gap-2">
					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-center gap-1.5">
							<span class={["h-2.5 w-2.5 shrink-0 rounded-full", theme().dotClass].join(" ")} />
							<button
								type="button"
								onClick={() => props.onSelect(props.location.id)}
								class="truncate text-left text-sm font-semibold text-slate-100 hover:text-amber-200"
							>
								{props.location.name}
							</button>
							<span class="rounded border border-slate-700/80 bg-slate-900/80 px-1.5 py-0.25 font-mono text-[10px] text-slate-300 tabular-nums">
								Diff {props.location.difficulty}
							</span>
							<Show when={props.location.isDungeon}>
								<span
									data-testid={`dungeon-badge-${props.location.id}`}
									class="inline-flex items-center gap-1 rounded-full border border-purple-400/40 bg-purple-500/15 px-2 py-0.25 text-[10px] font-semibold text-purple-200"
								>
									<Icon name="sparkle" class="h-2.5 w-2.5" />
									Dungeon
								</span>
							</Show>
						</div>
						<Show when={props.location.enemyName}>
							{(enemy) => (
								<div class="mt-0.5 text-[11px] font-medium text-rose-300/90">
									Boss: {enemy()}
								</div>
							)}
						</Show>
						<p class="mt-0.5 text-[11px] leading-relaxed text-slate-400">
							{props.location.description}
						</p>
					</div>

					<div class="flex shrink-0 flex-col items-end gap-1">
						<Show
							when={!stats().isCodexMode}
							fallback={
								<span
									data-testid={`location-conquest-${props.location.id}`}
									class="rounded-full border border-slate-700/80 bg-slate-900/80 px-2 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums"
								>
									Conquest: {stats().conquestRequired.toLocaleString()} victories
								</span>
							}
						>
							<span
								data-testid={`location-status-${props.location.id}`}
								class={[
									"rounded-full border px-2 py-0.5 text-[10px] font-semibold",
									badge().cls,
								].join(" ")}
							>
								{badge().label}
							</span>
							<span
								data-testid={`location-conquest-${props.location.id}`}
								class="font-mono text-[10px] text-slate-400 tabular-nums"
							>
								{stats().victories.toLocaleString()}/
								{stats().conquestRequired.toLocaleString()} victories
							</span>
						</Show>
					</div>
				</div>

				<Show when={isLocked()}>
					<div class="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-950/70 px-2 py-1 text-[11px] text-slate-400">
						<Icon name="lock" class="h-3 w-3 shrink-0 text-amber-300/80" />
						<span>{adjacentUnlockHint()}</span>
					</div>
				</Show>

				{/* Conquest Progress Bar (Save-loaded mode) */}
				<Show when={!stats().isCodexMode}>
					<div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
						<div
							class={[
								"h-full rounded-full transition-all",
								stats().status === "conquered" ? "bg-emerald-400" : "bg-amber-400",
							].join(" ")}
							style={{ width: `${stats().conquestPercent}%` }}
						/>
					</div>
				</Show>

				{/* Combat Stats Row (HP, DPS, Souls with Kobalte Stat Breakdown Popovers) */}
				<div class="flex flex-wrap items-center gap-1.5">
					<StatBreakdownPopover
						breakdown={stats().enemyHp}
						shortLabel="HP"
						displayValue={formatCompactNumber(stats().enemyHp.effectiveValue)}
						isCodexMode={stats().isCodexMode}
						tone="rose"
						testId={`loc-hp-${props.location.id}`}
					/>
					<StatBreakdownPopover
						breakdown={stats().enemyDps}
						shortLabel="DPS"
						displayValue={`${Number(stats().enemyDps.effectiveValue.toFixed(1))}/s`}
						isCodexMode={stats().isCodexMode}
						tone="amber"
						testId={`loc-dps-${props.location.id}`}
					/>
					<StatBreakdownPopover
						breakdown={stats().souls}
						shortLabel="Souls"
						displayValue={stats().souls.effectiveValue.toLocaleString()}
						isCodexMode={stats().isCodexMode}
						tone="purple"
						badge={props.location.isDungeon ? "×1.5" : undefined}
						testId={`loc-souls-${props.location.id}`}
					/>
					<Show when={!stats().isCodexMode && stats().diplomacyLevel > 1}>
						<span class="inline-flex items-center rounded-md border border-indigo-400/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] text-indigo-200 tabular-nums">
							Diplomacy Lv {stats().diplomacyLevel}
						</span>
					</Show>
				</div>

				{/* First Victory & Conquest Rewards */}
				<Show when={stats().firstTimeReward || stats().conqueredReward}>
					<div class="flex flex-wrap items-center gap-1.5">
						<Show when={stats().firstTimeReward}>
							{(reward) => (
								<RewardItemChip
									label="First Victory"
									reward={reward()}
									ownedQty={ownedQty(reward().itemId)}
									claimed={stats().firstTimeRewardClaimed}
								/>
							)}
						</Show>
						<Show when={stats().conqueredReward}>
							{(reward) => (
								<RewardItemChip
									label="Conquest"
									reward={reward()}
									ownedQty={ownedQty(reward().itemId)}
									claimed={stats().conqueredRewardClaimed}
								/>
							)}
						</Show>
					</div>
				</Show>

				{/* Drop Table */}
				<div class="border-t border-slate-800/80 pt-2.5">
					<div class="mb-1.5 flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
						<span>Drop Table ({stats().drops.length})</span>
						<span>Chance · Quantity</span>
					</div>
					<div class="space-y-1.5">
						<For each={stats().drops}>
							{(drop) => {
								const item = () => catalog.itemById.get(drop.itemId);
								const owned = () => ownedQty(drop.itemId);
								return (
									<div
										data-testid={`drop-row-${props.location.id}-${drop.itemId}`}
										class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5"
									>
										<a
											href={`/items/${drop.itemId}`}
											data-testid={`drop-item-link-${props.location.id}-${drop.itemId}`}
											class="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-slate-200 transition hover:text-amber-200"
										>
											<span class="truncate">
												{item()?.name ?? `Item #${drop.itemId}`}
											</span>
											<Show when={owned() !== null}>
												<span
													data-testid={`drop-item-owned-${props.location.id}-${drop.itemId}`}
													class="rounded bg-slate-900 px-1.5 py-0.25 font-mono text-[10px] text-slate-400 tabular-nums"
												>
													{owned()!.toLocaleString()}
												</span>
											</Show>
										</a>

										<div class="flex shrink-0 items-center gap-1.5">
											<StatBreakdownPopover
												breakdown={drop.chance}
												shortLabel="Drop"
												displayValue={formatDropChance(
													drop.chance.effectiveValue,
												)}
												isCodexMode={stats().isCodexMode}
												tone="sky"
												badge={drop.isOverflow ? "OVR" : undefined}
												testId={`drop-chance-${props.location.id}-${drop.itemId}`}
											/>
											<StatBreakdownPopover
												breakdown={drop.quantity}
												shortLabel="Qty"
												displayValue={formatQuantity(
													drop.quantity.effectiveValue,
												)}
												isCodexMode={stats().isCodexMode}
												tone="emerald"
												testId={`drop-qty-${props.location.id}-${drop.itemId}`}
											/>
										</div>
									</div>
								);
							}}
						</For>
					</div>
				</div>
			</div>
		</article>
	);
}

export function LocationsView() {
	const catalog = getCatalog();
	const session = useSession();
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
			{/* Header & Filter Bar */}
			<section class="rounded-xl border border-slate-800 bg-[#0d1422]/95 p-4 shadow-md">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div>
						<div class="flex flex-wrap items-center gap-2">
							<h1 class="font-display text-lg font-bold tracking-wide text-slate-50 sm:text-xl">
								Locations &amp; Drop Tables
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
						<p class="mt-0.5 text-xs text-slate-400">
							Browse all {catalog.locations.length} World Hexes and {totalDungeons}{" "}
							Elemental Dungeons with live combat weakening, Souls, and itemized drop
							tables.
						</p>
					</div>

					{/* Dungeons Only Kobalte Switch */}
					<Switch
						checked={dungeonsOnly()}
						onChange={setDungeonsOnly}
						data-testid="locations-dungeons-toggle"
						aria-checked={dungeonsOnly() ? "true" : "false"}
						class={[
							"inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
							dungeonsOnly()
								? "border-purple-400/50 bg-purple-500/15 text-purple-200"
								: "border-slate-700/90 bg-slate-900/80 text-slate-300 hover:border-slate-600",
						].join(" ")}
					>
						<Switch.Input class="sr-only" />
						<Switch.Control
							class={[
								"inline-flex h-4 w-7 items-center rounded-full p-0.5 transition",
								dungeonsOnly()
									? "justify-end bg-purple-400/80"
									: "justify-start bg-slate-700",
							].join(" ")}
						>
							<Switch.Thumb class="h-3 w-3 rounded-full bg-slate-950 shadow-sm" />
						</Switch.Control>
						<Switch.Label class="cursor-pointer select-none">
							Dungeons only
						</Switch.Label>
						<span class="rounded bg-slate-800 px-1.5 py-0.25 font-mono text-[10px] text-slate-300 tabular-nums">
							{totalDungeons}
						</span>
					</Switch>
				</div>

				{/* Search + Status Filter (Status Filter when save is loaded) */}
				<div class="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
					<div
						class={
							session.activeSave() !== null ? "relative sm:col-span-8" : "relative sm:col-span-12"
						}
					>
						<span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">
							<Icon name="search" class="h-4 w-4" />
						</span>
						<input
							type="search"
							data-testid="locations-search-input"
							aria-label="Search locations by name, enemy, or dropped item"
							placeholder="Search by location, enemy, or dropped item (e.g. Ember Shard)..."
							value={search()}
							onInput={(e) => setSearch(e.currentTarget.value)}
							class="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 py-1.5 pr-3 pl-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
						/>
					</div>

					<Show when={session.activeSave() !== null}>
						<div class="sm:col-span-4">
							<select
								data-testid="locations-status-filter"
								aria-label="Filter locations by conquest status"
								value={statusFilter()}
								onChange={(e) =>
									setStatusFilter(e.currentTarget.value as LocationStatusFilter)
								}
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

				{/* Region Filter Tabs (Kobalte Tabs) */}
				<div class="mt-3.5 border-t border-slate-800/80 pt-3">
					<Tabs
						value={region()}
						onChange={(val) => setRegion(val as LocationRegionFilter)}
						aria-label="Location Regions"
					>
						<Tabs.List class="flex flex-wrap gap-1.5">
							<For each={LOCATION_REGION_TABS}>
								{(tab) => {
									const active = () => region() === tab.id;
									return (
										<Tabs.Trigger
											value={tab.id}
											data-testid={`locations-region-${tab.id}`}
											class={[
												"inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition",
												active()
													? "border-amber-400/45 bg-amber-400/15 text-amber-200"
													: "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:text-slate-100",
											].join(" ")}
										>
											<Show when={tab.id !== "all"}>
												<span
													class={[
														"h-2 w-2 rounded-full",
														REGION_THEMES[tab.id as LocationRegion]
															.dotClass,
													].join(" ")}
												/>
											</Show>
											<span>{tab.label}</span>
											<span
												class={[
													"font-mono text-[10px] tabular-nums",
													active() ? "text-amber-300" : "text-slate-500",
												].join(" ")}
											>
												{regionCounts[tab.id]}
											</span>
										</Tabs.Trigger>
									);
								}}
							</For>
						</Tabs.List>
					</Tabs>
				</div>

				{/* Result Counter + Reset */}
				<div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
					<span data-testid="locations-result-count" class="font-mono tabular-nums">
						Showing {filteredLocations().length} of {catalog.locations.length} Locations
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

			{/* Region-Grouped Location Cards */}
			<Show
				when={regionGroups().length > 0}
				fallback={
					<div class="rounded-xl border border-slate-800/80 bg-[#0d1422]/80 p-8 text-center">
						<p class="text-sm font-medium text-slate-300">
							No locations match the current filters.
						</p>
						<p class="mt-1 text-xs text-slate-500">
							Try clearing your search query, toggling off Dungeons only, or switching
							back to All Regions.
						</p>
					</div>
				}
			>
				<div class="space-y-6">
					<For each={regionGroups()}>
						{(group) => {
							const theme = () => REGION_THEMES[group.region];
							const dungeonCount = () =>
								group.locations.filter((l) => l.isDungeon).length;
							return (
								<section
									data-testid={`region-section-${group.region}`}
									class="space-y-3"
								>
									<div
										class={[
											"flex items-center justify-between rounded-lg border px-3.5 py-2",
											theme().headerBorderClass,
										].join(" ")}
									>
										<div class="flex items-center gap-2">
											<span
												class={[
													"h-2.5 w-2.5 rounded-full",
													theme().dotClass,
												].join(" ")}
											/>
											<h2
												class={[
													"font-display text-sm font-bold tracking-wide uppercase",
													theme().accentTextClass,
												].join(" ")}
											>
												{group.label} Region
											</h2>
										</div>
										<span class="font-mono text-[11px] text-slate-300 tabular-nums">
											{group.locations.length}{" "}
											{group.locations.length === 1
												? "Location"
												: "Locations"}
											<Show when={dungeonCount() > 0}>
												{" "}
												· {dungeonCount()} Dungeons
											</Show>
										</span>
									</div>

									<div class="grid grid-cols-1 gap-3 xl:grid-cols-2">
										<For each={group.locations}>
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
							);
						}}
					</For>
				</div>
			</Show>
		</div>
	);
}
