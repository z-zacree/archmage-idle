import { createMemo, createSignal, For, Show } from "solid-js";
import { getCatalog } from "../../domain/catalog";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import { formatChancePct, formatDuration, formatGold } from "./stationFormat";

const ELEMENT_DOT: Record<string, string> = {
	neutral: "bg-emerald-400",
	fire: "bg-orange-400",
	ice: "bg-sky-400",
	lightning: "bg-amber-400",
};

export function DiplomacyStation(props: { hideLocked: boolean }) {
	const catalog = getCatalog();
	const session = useSession();
	const [search, setSearch] = createSignal("");
	const [selectedLocId, setSelectedLocId] = createSignal<number>(1);

	const data = createMemo(() => session.getDiplomacyData());

	const ownedQty = (itemId: number): number | null => {
		const save = session.activeSave();
		return save ? (save.inventory.get(itemId) ?? 0) : null;
	};

	const filteredLocations = createMemo(() => {
		const q = search().trim().toLowerCase();
		return data().locations.filter((entry) => {
			if (props.hideLocked && !entry.unlocked) return false;
			if (!q) return true;
			if (entry.location.name.toLowerCase().includes(q)) return true;
			if (entry.location.element.toLowerCase().includes(q)) return true;
			if (entry.additionalItemTribute) {
				const name =
					catalog.itemById.get(entry.additionalItemTribute.itemId)?.name.toLowerCase() ??
					"";
				if (name.includes(q)) return true;
			}
			return false;
		});
	});

	const activeEntry = createMemo(() => {
		const list = filteredLocations();
		return (
			list.find((e) => e.location.id === selectedLocId()) ??
			list[0] ??
			data().locations[0]
		);
	});

	return (
		<div
			data-testid="diplomacy-station"
			class="grid grid-cols-1 gap-4 lg:grid-cols-12"
		>
			{/* Left Searchable Location List */}
			<aside class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-3 lg:col-span-5">
				<div class="relative">
					<span class="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-500">
						<Icon name="search" class="h-3.5 w-3.5" />
					</span>
					<input
						type="search"
						data-testid="diplomacy-search-input"
						placeholder="Search Locations or tribute items..."
						value={search()}
						onInput={(e) => setSearch(e.currentTarget.value)}
						class="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 py-1.5 pr-2.5 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
					/>
				</div>

				<div class="mt-2.5 max-h-[540px] space-y-1 overflow-y-auto pr-1">
					<For each={filteredLocations()}>
						{(entry) => {
							const active = () => activeEntry()?.location.id === entry.location.id;
							return (
								<button
									type="button"
									data-testid={`dip-loc-${entry.location.id}`}
									data-locked={entry.unlocked ? "false" : "true"}
									onClick={() => setSelectedLocId(entry.location.id)}
									class={[
										"flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition",
										active()
											? "border-amber-400/45 bg-amber-400/10 text-slate-50"
											: entry.unlocked
												? "border-transparent text-slate-300 hover:bg-slate-800/50"
												: "border-transparent text-slate-400 opacity-65 hover:bg-slate-800/40",
									].join(" ")}
								>
									<div class="flex min-w-0 items-center gap-2">
										<span
											class={[
												"h-2 w-2 shrink-0 rounded-full",
												ELEMENT_DOT[entry.location.element] ?? "bg-slate-400",
											].join(" ")}
										/>
										<span class="truncate font-medium">
											{entry.location.name}
										</span>
									</div>
									<span class="shrink-0 font-mono text-[10px] tabular-nums">
										{entry.unlocked ? (
											<span class="text-sky-300">
												Lv {entry.diplomacyLevel}
											</span>
										) : (
											<span class="inline-flex items-center gap-1 text-slate-500">
												<Icon name="lock" class="h-2.5 w-2.5" />
												Locked
											</span>
										)}
									</span>
								</button>
							);
						}}
					</For>
				</div>
			</aside>

			{/* Right Diplomacy Detail Panel */}
			<Show when={activeEntry()}>
				{(entry) => {
					const tributeItem = () =>
						entry().additionalItemTribute
							? catalog.itemById.get(entry().additionalItemTribute!.itemId)
							: undefined;
					const tributeItemQty = () =>
						entry().additionalItemTribute
							? ownedQty(entry().additionalItemTribute!.itemId)
							: null;
					return (
						<section
							data-testid="diplomacy-detail"
							class="space-y-4 rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4 lg:col-span-7"
						>
							<div class="flex flex-wrap items-start justify-between gap-2">
								<div>
									<div class="flex flex-wrap items-center gap-2">
										<h3 class="text-base font-semibold text-slate-100">
											{entry().location.name}
										</h3>
										<Show when={entry().location.isDungeon}>
											<span class="rounded-full border border-purple-400/40 bg-purple-500/15 px-2 py-0.25 text-[10px] font-semibold text-purple-200">
												Dungeon (×2 XP)
											</span>
										</Show>
										<a
											href={`/locations?loc=${entry().location.id}`}
											class="text-[11px] text-sky-300 hover:underline"
										>
											View Location →
										</a>
									</div>
									<p class="mt-0.5 text-xs text-slate-400">
										{entry().location.description}
									</p>
								</div>

								<Show
									when={entry().unlocked}
									fallback={
										<span class="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-amber-300">
											<Icon name="lock" class="h-3 w-3" />
											Locked · Out of Range
										</span>
									}
								>
									<span class="rounded-full border border-sky-500/35 bg-sky-500/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-200 tabular-nums">
										Diplomacy Lv {entry().diplomacyLevel}/100
									</span>
								</Show>
							</div>

							<div class="flex flex-wrap gap-1.5">
								<StatBreakdownPopover
									breakdown={entry().stats.duration}
									shortLabel="Time"
									displayValue={formatDuration(entry().stats.durationMs)}
									isCodexMode={data().isCodexMode}
									tone="sky"
								/>
								<StatBreakdownPopover
									breakdown={entry().xpBreakdown}
									shortLabel="XP"
									displayValue={Math.round(
										entry().xpBreakdown.effectiveValue,
									).toLocaleString()}
									isCodexMode={data().isCodexMode}
									tone="amber"
									testId="dip-detail-xp"
								/>
								<StatBreakdownPopover
									breakdown={entry().tributeReduction}
									shortLabel="Tribute Red."
									displayValue={`-${formatChancePct(entry().tributeReduction.effectiveValue)}`}
									isCodexMode={data().isCodexMode}
									tone="emerald"
									testId="dip-detail-tribute-red"
								/>
							</div>

							{/* Tribute Cost Card */}
							<div class="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
								<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
									Negotiation Tribute Cost
								</div>
								<div class="mt-2 flex flex-wrap items-center gap-2">
									<span
										data-testid="dip-gold-tribute"
										class="rounded-md border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-mono text-xs font-semibold text-amber-200 tabular-nums"
									>
										{formatGold(entry().effectiveGoldTribute)}
										<Show
											when={
												entry().effectiveGoldTribute !==
												entry().baseGoldTribute
											}
										>
											<span class="ml-1.5 text-[10px] text-slate-400 line-through">
												{formatGold(entry().baseGoldTribute)}
											</span>
										</Show>
									</span>

									<Show when={entry().additionalItemTribute}>
										{(itemTrib) => (
											<a
												href={`/items/${itemTrib().itemId}`}
												data-testid={`dip-tribute-item-${itemTrib().itemId}`}
												class="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
											>
												<span>
													{tributeItem()?.name ??
														`Item #${itemTrib().itemId}`}
												</span>
												<span class="font-mono text-amber-300 tabular-nums">
													×{itemTrib().effectiveAmount.toLocaleString()}
												</span>
												<Show when={tributeItemQty() !== null}>
													<span class="rounded bg-slate-950 px-1 font-mono text-[10px] text-slate-400 tabular-nums">
														{tributeItemQty()!.toLocaleString()}
													</span>
												</Show>
											</a>
										)}
									</Show>
								</div>
							</div>

							{/* Combat Weakening Summary */}
							<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
								<div
									data-testid="dip-enemy-dps-card"
									class="rounded-lg border border-rose-500/25 bg-rose-500/8 p-3"
								>
									<div class="text-[10px] font-semibold tracking-wider text-rose-200 uppercase">
										Per-Location Enemy DPS Reduction
									</div>
									<div class="mt-1 font-mono text-lg font-semibold text-rose-100 tabular-nums">
										-{formatChancePct(entry().enemyDpsReduction)}
									</div>
									<div class="mt-0.5 text-[11px] text-slate-400">
										+1% every 2 Diplomacy Location Levels (up to 50% + global)
									</div>
								</div>
								<div
									data-testid="dip-enemy-hp-card"
									class="rounded-lg border border-emerald-500/25 bg-emerald-500/8 p-3"
								>
									<div class="text-[10px] font-semibold tracking-wider text-emerald-200 uppercase">
										Global Enemy Max HP Reduction
									</div>
									<div class="mt-1 font-mono text-lg font-semibold text-emerald-100 tabular-nums">
										-{formatChancePct(entry().globalEnemyHpReduction)}
									</div>
									<div class="mt-0.5 text-[11px] text-slate-400">
										Scales globally with Diplomacy Skill Level (up to 50%)
									</div>
								</div>
							</div>

							{/* Diplomacy Spillover Context */}
							<div class="border-t border-slate-800/80 pt-3">
								<div class="mb-2 flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
									<span>Hex Spillover &amp; Range</span>
									<span class="font-mono text-slate-300">
										Shop Range Lv {data().rangeLevel}
									</span>
								</div>
								<div class="flex flex-wrap gap-1.5">
									<For each={data().spilloverTiers}>
										{(tier) => (
											<span
												class={[
													"rounded-md border px-2 py-1 font-mono text-[11px] tabular-nums",
													tier.active
														? "border-emerald-500/35 bg-emerald-500/12 text-emerald-200"
														: "border-slate-800 bg-slate-900/60 text-slate-500",
												].join(" ")}
											>
												Dist {tier.distance}: {tier.percent}% ({tier.source}
												)
											</span>
										)}
									</For>
								</div>
							</div>
						</section>
					);
				}}
			</Show>
		</div>
	);
}
