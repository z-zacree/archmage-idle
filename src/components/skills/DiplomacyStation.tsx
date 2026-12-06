import { createMemo, createSignal, For, Show } from "solid-js";
import { getCatalog } from "../../domain/catalog";
import { evaluateDiplomacyData } from "../../domain/skills";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import {
	ELEMENT_DOT,
	compressionBadge,
	formatDuration,
	formatGold,
	formatInt,
	getOwnedQty,
} from "./stationFormat";

export interface DiplomacyStationProps {
	hideLocked: boolean;
}

export function DiplomacyStation(props: DiplomacyStationProps) {
	const catalog = getCatalog();
	const session = useSession();
	const data = createMemo(() => session.evaluate(evaluateDiplomacyData));
	const [search, setSearch] = createSignal("");
	const [selectedLocationId, setSelectedLocationId] = createSignal<number>(1);

	const ownedQty = (itemId: number): number | null => getOwnedQty(session.activeSave(), itemId);

	const filteredLocations = createMemo(() => {
		const q = search().trim().toLowerCase();
		let list = data().locations;
		if (props.hideLocked) list = list.filter((l) => l.unlocked);
		if (!q) return list;
		return list.filter(
			(l) =>
				l.location.name.toLowerCase().includes(q) ||
				l.location.element.toLowerCase().includes(q),
		);
	});

	const activeEntry = createMemo(() => {
		const list = filteredLocations();
		if (list.length === 0) return null;
		return list.find((l) => l.location.id === selectedLocationId()) ?? list[0];
	});

	return (
		<div
			class="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]"
			data-testid="diplomacy-station"
		>
			{/* Left Searchable Location List */}
			<aside class="flex flex-col rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-3">
				<div class="relative">
					<span
						aria-hidden="true"
						class="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-500"
					>
						<Icon name="search" class="h-3.5 w-3.5" />
					</span>
					<input
						type="search"
						aria-label="Search Diplomacy Locations"
						data-testid="diplomacy-search-input"
						placeholder="Search Locations..."
						value={search()}
						onInput={(e) => setSearch(e.currentTarget.value)}
						class="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 py-1.5 pr-2.5 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400/60 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none"
					/>
				</div>

				<div class="mt-2.5 flex max-h-[560px] flex-col gap-1 overflow-y-auto pr-0.5">
					<Show
						when={filteredLocations().length > 0}
						fallback={
							<div
								data-testid="diplomacy-list-empty"
								class="rounded-lg border border-dashed border-slate-800 px-3 py-4 text-center text-[11px] text-slate-400"
							>
								No Locations match your current search or filter.
							</div>
						}
					>
						<For each={filteredLocations()}>
							{(locEntry) => {
								const active = () =>
									activeEntry()?.location.id === locEntry.location.id;
								return (
									<button
										type="button"
										aria-pressed={active() ? "true" : "false"}
										data-testid={`dip-loc-${locEntry.location.id}`}
										data-locked={locEntry.unlocked ? "false" : "true"}
										onClick={() => setSelectedLocationId(locEntry.location.id)}
										class={[
											"flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
											active()
												? "border-amber-400/60 bg-amber-500/12 text-amber-100"
												: locEntry.unlocked
													? "border-transparent text-slate-300 hover:bg-slate-800/60"
													: "border-transparent text-slate-500 opacity-75 hover:bg-slate-800/40",
										].join(" ")}
									>
										<div class="flex min-w-0 items-center gap-2">
											<span
												aria-hidden="true"
												class={[
													"h-2 w-2 shrink-0 rounded-full",
													ELEMENT_DOT[locEntry.location.element] ??
														"bg-slate-400",
												].join(" ")}
											/>
											<span class="truncate">{locEntry.location.name}</span>
										</div>
										<div class="flex shrink-0 items-center gap-1.5 font-mono text-[10px] tabular-nums">
											<Show when={!locEntry.unlocked}>
												<Icon name="lock" class="h-2.5 w-2.5 text-slate-500" />
											</Show>
											<span>Lv {locEntry.diplomacyLevel}</span>
										</div>
									</button>
								);
							}}
						</For>
					</Show>
				</div>
			</aside>

			{/* Right Detail Panel */}
			<section class="space-y-4" data-testid="diplomacy-detail">
				<Show
					when={activeEntry()}
					fallback={
						<div
							data-testid="diplomacy-detail-empty"
							class="rounded-xl border border-dashed border-slate-800 bg-[#0d1424]/70 p-6 text-center text-xs text-slate-400"
						>
							No Diplomacy Location matches the active search or &ldquo;Hide
							Locked&rdquo; filter.
						</div>
					}
				>
					{(entry) => {
						const lockedReason = () => {
							if (!data().skillUnlocked) return "Locked · Unlock Diplomacy";
							if (!entry().inRange) return "Locked · Out of Range";
							return "Locked";
						};
						return (
							<>
								{/* Header & Stats */}
								<div class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4">
									<div class="flex flex-wrap items-start justify-between gap-2">
										<div>
											<div class="flex flex-wrap items-center gap-2">
												<h3 class="text-base font-semibold text-slate-100">
													{entry().location.name}
												</h3>
												<Show when={entry().location.isDungeon}>
													<span class="rounded border border-purple-500/35 bg-purple-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200 uppercase">
														Dungeon ×2 XP
													</span>
												</Show>
												<Show when={!entry().unlocked}>
													<span
														data-testid="dip-detail-locked-badge"
														class="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-400"
													>
														<Icon name="lock" class="h-2.5 w-2.5" />
														{lockedReason()}
													</span>
												</Show>
											</div>
											<p class="mt-0.5 text-xs text-slate-400">
												Diplomacy Lv {entry().diplomacyLevel}/100 ·{" "}
												<span class="capitalize">{entry().status}</span> ·{" "}
												<a
													href={`/locations?loc=${entry().location.id}`}
													class="text-sky-300 hover:underline"
												>
													View on World Map →
												</a>
											</p>
										</div>

										<span class="rounded-md border border-slate-800 bg-slate-950/80 px-2.5 py-1 font-mono text-[11px] text-slate-300 tabular-nums">
											Range: +{data().rangeLevel} hex
										</span>
									</div>

									<div class="mt-3 flex flex-wrap gap-1.5">
										<StatBreakdownPopover
											shortLabel="Time"
											displayValue={formatDuration(entry().stats.durationMs)}
											badge={compressionBadge(entry().stats.compression)}
											breakdown={entry().stats.duration}
											isCodexMode={data().isCodexMode}
											testId="dip-detail-time"
										/>
										<StatBreakdownPopover
											shortLabel="XP"
											displayValue={formatInt(entry().xpBreakdown.effectiveValue)}
											breakdown={entry().xpBreakdown}
											isCodexMode={data().isCodexMode}
											testId="dip-detail-xp"
										/>
										<StatBreakdownPopover
											shortLabel="Tribute Red."
											displayValue={`-${Number((entry().tributeReduction.effectiveValue * 100).toFixed(1))}%`}
											breakdown={entry().tributeReduction}
											isCodexMode={data().isCodexMode}
											testId="dip-detail-tribute-red"
										/>
									</div>
								</div>

								{/* Tribute Costs & Combat Weakening */}
								<div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
									<div class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4">
										<h4 class="text-xs font-semibold tracking-wider text-amber-200 uppercase">
											Negotiation Tribute
										</h4>
										<div class="mt-2.5 space-y-2 text-xs">
											<Show
												when={entry().primaryTribute.isGold}
												fallback={(() => {
													const pt = () => entry().primaryTribute;
													const item = () =>
														catalog.itemById.get(pt().itemId);
													const qty = () => ownedQty(pt().itemId);
													return (
														<div class="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
															<span class="text-slate-400">
																Primary Tribute
															</span>
															<a
																href={`/items/${pt().itemId}`}
																data-testid={`dip-primary-tribute-item-${pt().itemId}`}
																class="inline-flex items-center gap-1.5 font-medium text-amber-200 hover:underline"
															>
																<span>
																	{pt().effectiveAmount.toLocaleString()}
																	×{" "}
																	<Show
																		when={
																			pt().effectiveAmount !==
																			pt().baseAmount
																		}
																	>
																		<span class="text-[10px] text-slate-500 line-through">
																			{pt().baseAmount.toLocaleString()}
																		</span>{" "}
																	</Show>
																	{item()?.name ??
																		`Item #${pt().itemId}`}
																</span>
																<Show when={qty() !== null}>
																	<span class="rounded bg-slate-900 px-1 font-mono text-[10px] text-emerald-300 tabular-nums">
																		{qty()}
																	</span>
																</Show>
															</a>
														</div>
													);
												})()}
											>
												<div class="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
													<span class="text-slate-400">Gold Tribute</span>
													<span class="font-mono text-amber-300 tabular-nums">
														{formatGold(
															entry().primaryTribute.effectiveAmount,
														)}
														<Show
															when={
																entry().primaryTribute
																	.effectiveAmount !==
																entry().primaryTribute.baseAmount
															}
														>
															<span class="ml-1.5 text-[10px] text-slate-500 line-through">
																{formatGold(
																	entry().primaryTribute
																		.baseAmount,
																)}
															</span>
														</Show>
													</span>
												</div>
											</Show>

											<Show when={entry().additionalItemTribute}>
												{(itemTrib) => {
													const item = () =>
														catalog.itemById.get(itemTrib().itemId);
													const qty = () => ownedQty(itemTrib().itemId);
													return (
														<div class="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
															<span class="text-slate-400">
																Item Tribute
															</span>
															<a
																href={`/items/${itemTrib().itemId}`}
																data-testid={`dip-tribute-item-${itemTrib().itemId}`}
																class="inline-flex items-center gap-1.5 font-medium text-sky-200 hover:underline"
															>
																<span>
																	{itemTrib().effectiveAmount.toLocaleString()}
																	×{" "}
																	<Show
																		when={
																			itemTrib()
																				.effectiveAmount !==
																			itemTrib().baseAmount
																		}
																	>
																		<span class="text-[10px] text-slate-500 line-through">
																			{itemTrib().baseAmount.toLocaleString()}
																		</span>{" "}
																	</Show>
																	{item()?.name ??
																		`Item #${itemTrib().itemId}`}
																</span>
																<Show when={qty() !== null}>
																	<span class="rounded bg-slate-900 px-1 font-mono text-[10px] text-emerald-300 tabular-nums">
																		{qty()}
																	</span>
																</Show>
															</a>
														</div>
													);
												}}
											</Show>
										</div>
									</div>

									<div class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4">
										<h4 class="text-xs font-semibold tracking-wider text-emerald-300 uppercase">
											Combat Weakening
										</h4>
										<div class="mt-2.5 space-y-2 text-xs">
											<div
												data-testid="dip-enemy-dps-card"
												class="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2"
											>
												<span class="text-slate-400">
													Tile Enemy DPS Reduction
												</span>
												<span class="font-mono text-emerald-300 tabular-nums">
													-
													{Number(
														(entry().enemyDpsReduction * 100).toFixed(
															1,
														),
													)}
													%
												</span>
											</div>
											<div
												data-testid="dip-enemy-hp-card"
												class="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2"
											>
												<span class="text-slate-400">
													Global Enemy Max HP Reduction
												</span>
												<span class="font-mono text-emerald-300 tabular-nums">
													-
													{Number(
														(
															data().globalEnemyHpReduction * 100
														).toFixed(1),
													)}
													%
												</span>
											</div>
										</div>
									</div>
								</div>

								{/* Diplomacy Spillover */}
								<div class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4">
									<h4 class="text-xs font-semibold tracking-wider text-slate-200 uppercase">
										Diplomacy Spillover &amp; Range
									</h4>
									<div class="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
										<For each={data().spilloverTiers}>
											{(tier) => (
												<div
													class={[
														"rounded-lg border px-3 py-2 text-xs",
														tier.active
															? "border-emerald-500/35 bg-emerald-500/10 text-emerald-100"
															: "border-slate-800 bg-slate-950/60 text-slate-500",
													].join(" ")}
												>
													<div class="flex items-center justify-between font-mono tabular-nums">
														<span>Dist {tier.distance}</span>
														<strong class="text-amber-300">
															{tier.percent}% XP
														</strong>
													</div>
													<div class="mt-0.5 text-[10px]">
														{tier.source} ·{" "}
														{tier.active ? "Active" : "Locked"}
													</div>
												</div>
											)}
										</For>
									</div>
								</div>
							</>
						);
					}}
				</Show>
			</section>
		</div>
	);
}
