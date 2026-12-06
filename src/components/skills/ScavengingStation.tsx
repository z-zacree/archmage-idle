import { createMemo, createSignal, For, Show } from "solid-js";
import { getCatalog } from "../../domain/catalog";
import { evaluateScavengingData } from "../../domain/skills";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import {
	ELEMENT_DOT,
	compressionBadge,
	formatChancePct,
	formatDuration,
	formatInt,
	formatMultiplier,
	getOwnedQty,
} from "./stationFormat";

export interface ScavengingStationProps {
	hideLocked: boolean;
}

export function ScavengingStation(props: ScavengingStationProps) {
	const catalog = getCatalog();
	const session = useSession();
	const data = createMemo(() => session.evaluate(evaluateScavengingData));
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
			data-testid="scavenging-station"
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
						aria-label="Search Scavenging Locations"
						data-testid="scavenging-search-input"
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
								data-testid="scavenging-list-empty"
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
										data-testid={`scav-loc-${locEntry.location.id}`}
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
											<span>Lv {locEntry.scavLevel}</span>
										</div>
									</button>
								);
							}}
						</For>
					</Show>
				</div>
			</aside>

			{/* Right Detail Panel */}
			<section class="space-y-4" data-testid="scavenging-detail">
				<Show
					when={activeEntry()}
					fallback={
						<div
							data-testid="scavenging-detail-empty"
							class="rounded-xl border border-dashed border-slate-800 bg-[#0d1424]/70 p-6 text-center text-xs text-slate-400"
						>
							No Scavenging Location matches the active search or &ldquo;Hide
							Locked&rdquo; filter.
						</div>
					}
				>
					{(entry) => {
						const lockedReason = () => {
							if (!data().skillUnlocked) return "Locked · Unlock Scavenging";
							if (!entry().conquered) return "Locked · Conquer Location";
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
														Dungeon
													</span>
												</Show>
												<Show when={!entry().unlocked}>
													<span
														data-testid="scav-detail-locked-badge"
														class="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-400"
													>
														<Icon name="lock" class="h-2.5 w-2.5" />
														{lockedReason()}
													</span>
												</Show>
											</div>
											<p class="mt-0.5 text-xs text-slate-400">
												Scavenging Lv {entry().scavLevel} ·{" "}
												<a
													href={`/locations?loc=${entry().location.id}`}
													class="text-sky-300 hover:underline"
												>
													View on World Map →
												</a>
											</p>
										</div>

										<span class="rounded-md border border-slate-800 bg-slate-950/80 px-2.5 py-1 font-mono text-[11px] text-slate-300 tabular-nums">
											Stockpile Allowance:{" "}
											<strong class="text-amber-300">
												{data().stockpileAllowance}
											</strong>
										</span>
									</div>

									<div class="mt-3 flex flex-wrap gap-1.5">
										<StatBreakdownPopover
											shortLabel="Time"
											displayValue={formatDuration(entry().stats.durationMs)}
											badge={compressionBadge(entry().stats.compression)}
											breakdown={entry().stats.duration}
											isCodexMode={data().isCodexMode}
											testId="scav-detail-time"
										/>
										<StatBreakdownPopover
											shortLabel="XP"
											displayValue={formatInt(entry().xpBreakdown.effectiveValue)}
											breakdown={entry().xpBreakdown}
											isCodexMode={data().isCodexMode}
											testId="scav-detail-xp"
										/>
										<StatBreakdownPopover
											shortLabel="Output"
											displayValue={formatMultiplier(
												entry().outputBreakdown.effectiveValue,
											)}
											breakdown={entry().outputBreakdown}
											isCodexMode={data().isCodexMode}
											testId="scav-detail-output"
										/>
										<StatBreakdownPopover
											shortLabel="Artifact Chance"
											displayValue={formatChancePct(
												entry().artifactChance.effectiveValue,
											)}
											breakdown={entry().artifactChance}
											isCodexMode={data().isCodexMode}
											testId="scav-detail-artifact-chance"
										/>
									</div>

									<div class="mt-2.5 flex flex-wrap gap-2 text-[11px] text-slate-400">
										<Show when={entry().adjacentXpSynergyPct > 0}>
											<span class="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-emerald-200 tabular-nums">
												Adjacent XP Synergy: +
												{Math.round(entry().adjacentXpSynergyPct * 100)}%
											</span>
										</Show>
										<Show when={entry().lensOfFortuneActive}>
											<span class="rounded border border-purple-500/35 bg-purple-500/10 px-2 py-0.5 font-mono text-purple-200">
												Lens of Fortune active (+
												{formatChancePct(entry().lensOfFortuneExtraChance)}{" "}
												extra roll/adjacent Location)
											</span>
										</Show>
									</div>
								</div>

								{/* Mysterious Artifact + Drop Table */}
								<div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
									<div class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4">
										<h4 class="text-xs font-semibold tracking-wider text-amber-200 uppercase">
											Mysterious Artifact
										</h4>
										<Show
											when={entry().location.mysteriousArtifactId}
											fallback={
												<p class="mt-2 text-xs text-slate-500">
													No Mysterious Artifact at this Location.
												</p>
											}
										>
											{(artId) => {
												const artItem = () => catalog.itemById.get(artId());
												return (
													<div class="mt-2.5 space-y-2">
														<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/8 px-3 py-2 text-xs">
															<a
																href={`/items/${artId()}`}
																data-testid={`scav-artifact-link-${artId()}`}
																class="font-medium text-amber-200 hover:underline"
															>
																{artItem()?.name ??
																	`Artifact #${artId()}`}
															</a>
															<span class="font-mono text-amber-300 tabular-nums">
																{formatChancePct(
																	entry().artifactChance
																		.effectiveValue,
																)}
															</span>
														</div>
														<Show
															when={
																entry().ownedArtifactQty !== null
															}
														>
															<div
																data-testid="scav-artifact-stockpile-status"
																class={[
																	"flex items-center justify-between rounded-md border px-2.5 py-1 font-mono text-[11px] tabular-nums",
																	entry().overStockpileCap
																		? "border-amber-500/40 bg-amber-500/10 text-amber-200"
																		: "border-slate-800 bg-slate-950/70 text-slate-300",
																].join(" ")}
															>
																<span>
																	Owned:{" "}
																	{entry().ownedArtifactQty ?? 0}{" "}
																	/ {data().stockpileAllowance}{" "}
																	stockpile cap
																</span>
																<Show
																	when={
																		entry().overStockpileCap
																	}
																>
																	<span class="text-[10px] font-semibold text-amber-300 uppercase">
																		Penalty Active
																	</span>
																</Show>
															</div>
														</Show>
													</div>
												);
											}}
										</Show>
									</div>

									<div class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4">
										<h4 class="text-xs font-semibold tracking-wider text-slate-200 uppercase">
											Drop Table
										</h4>
										<Show
											when={entry().materialDrops.length > 0}
											fallback={
												<p
													data-testid="scav-dungeon-drops-note"
													class="mt-2 text-xs text-slate-500"
												>
													{entry().location.isDungeon
														? "Dungeons yield Mysterious Artifacts and Scavenging XP only; boss materials drop in Combat."
														: "No material drops at this Location."}
												</p>
											}
										>
											<div class="mt-2.5 flex flex-wrap gap-1.5">
												<For each={entry().materialDrops}>
													{(drop) => {
														const item = () =>
															catalog.itemById.get(drop.itemId);
														const qty = () => ownedQty(drop.itemId);
														return (
															<a
																href={`/items/${drop.itemId}`}
																data-testid={`scav-drop-link-${drop.itemId}`}
																class="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-xs text-slate-200 transition hover:border-amber-400/60 hover:text-amber-200"
															>
																<span>
																	{drop.effectiveAmount}×{" "}
																	<Show
																		when={
																			drop.effectiveAmount !==
																			drop.baseAmount
																		}
																	>
																		<span class="text-[10px] text-slate-500 line-through">
																			{drop.baseAmount}
																		</span>{" "}
																	</Show>
																	{item()?.name ??
																		`Item #${drop.itemId}`}
																</span>
																<span class="font-mono text-[10px] text-slate-400 tabular-nums">
																	{formatChancePct(drop.chance)}
																</span>
																<Show when={qty() !== null}>
																	<span class="rounded bg-slate-950 px-1 font-mono text-[10px] text-emerald-300 tabular-nums">
																		{qty()}
																	</span>
																</Show>
															</a>
														);
													}}
												</For>
											</div>
										</Show>
									</div>
								</div>

								{/* Adjacent Conquered Artifact Searches */}
								<div class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4">
									<div class="flex items-center justify-between gap-2">
										<h4 class="text-xs font-semibold tracking-wider text-slate-200 uppercase">
											Adjacent Conquered Artifact Searches (
											{entry().adjacentConqueredSearches.length})
										</h4>
										<span class="text-[11px] text-slate-400">
											Every conquered adjacent Location rolls independently
										</span>
									</div>
									<Show
										when={entry().adjacentConqueredSearches.length > 0}
										fallback={
											<p class="mt-2 text-xs text-slate-500">
												{data().isCodexMode
													? "Import a Save Snapshot to inspect adjacent Location artifact search rolls."
													: "No conquered adjacent Locations around this tile yet."}
											</p>
										}
									>
										<div class="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
											<For each={entry().adjacentConqueredSearches}>
												{(adj) => (
													<div class="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/75 px-3 py-2 text-xs">
														<div class="min-w-0">
															<div class="truncate font-medium text-slate-200">
																{adj.locationName}
															</div>
															<Show when={adj.mysteriousArtifactId}>
																{(adjArtId) => (
																	<a
																		href={`/items/${adjArtId()}`}
																		class="text-[11px] text-amber-300 hover:underline"
																	>
																		{catalog.itemById.get(
																			adjArtId(),
																		)?.name ??
																			`Artifact #${adjArtId()}`}
																	</a>
																)}
															</Show>
														</div>
														<span class="font-mono text-amber-300 tabular-nums">
															{formatChancePct(
																adj.artifactDropChance,
															)}
														</span>
													</div>
												)}
											</For>
										</div>
									</Show>
								</div>
							</>
						);
					}}
				</Show>
			</section>
		</div>
	);
}
