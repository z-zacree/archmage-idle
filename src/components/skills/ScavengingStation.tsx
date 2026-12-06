import { createMemo, createSignal, For, Show } from "solid-js";
import { getCatalog } from "../../domain/catalog";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import { formatChancePct, formatDuration } from "./stationFormat";

const ELEMENT_DOT: Record<string, string> = {
	neutral: "bg-emerald-400",
	fire: "bg-orange-400",
	ice: "bg-sky-400",
	lightning: "bg-amber-400",
};

export function ScavengingStation(props: { hideLocked: boolean }) {
	const catalog = getCatalog();
	const session = useSession();
	const [search, setSearch] = createSignal("");
	const [selectedLocId, setSelectedLocId] = createSignal<number>(1);

	const data = createMemo(() => session.getScavengingData());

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
			return entry.location.dropTable.some((d) =>
				(catalog.itemById.get(d.itemId)?.name.toLowerCase() ?? "").includes(q),
			);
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
			data-testid="scavenging-station"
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
						data-testid="scavenging-search-input"
						placeholder="Search Locations or materials..."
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
									data-testid={`scav-loc-${entry.location.id}`}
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
											<span class="text-emerald-300">
												Lv {entry.scavLevel}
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

			{/* Right Location Scavenging Detail */}
			<Show when={activeEntry()}>
				{(entry) => {
					const artItem = () =>
						entry().location.mysteriousArtifactId != null
							? catalog.itemById.get(entry().location.mysteriousArtifactId!)
							: undefined;
					return (
						<section
							data-testid="scavenging-detail"
							class="space-y-4 rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4 lg:col-span-7"
						>
							<div class="flex flex-wrap items-start justify-between gap-2">
								<div>
									<div class="flex flex-wrap items-center gap-2">
										<h3 class="text-base font-semibold text-slate-100">
											{entry().location.name}
										</h3>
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
											Locked · Conquer Location
										</span>
									}
								>
									<span class="rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-200 tabular-nums">
										Scavenging Lv {entry().scavLevel}/100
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
									testId="scav-detail-xp"
								/>
								<StatBreakdownPopover
									breakdown={entry().outputBreakdown}
									shortLabel="Output"
									displayValue={`×${Number(entry().outputBreakdown.effectiveValue.toFixed(2))}`}
									isCodexMode={data().isCodexMode}
									tone="emerald"
								/>
								<StatBreakdownPopover
									breakdown={entry().artifactChance}
									shortLabel="Artifact %"
									displayValue={formatChancePct(
										entry().artifactChance.effectiveValue,
									)}
									isCodexMode={data().isCodexMode}
									tone="purple"
									testId="scav-detail-artifact-chance"
								/>
							</div>

							<div class="flex flex-wrap gap-2 font-mono text-[11px] text-slate-300 tabular-nums">
								<span class="rounded-md border border-slate-800 bg-slate-900/80 px-2 py-1">
									Stockpile Allowance: {data().stockpileAllowance}
								</span>
								<Show when={entry().adjacentLevelSum > 0}>
									<span class="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-emerald-200">
										Adjacent XP Synergy: +{entry().adjacentLevelSum}%
									</span>
								</Show>
								<Show when={entry().lensOfFortuneActive}>
									<span class="rounded-md border border-amber-400/35 bg-amber-400/10 px-2 py-1 text-amber-200">
										Lens of Fortune Active (+15% extra roll/neighbor)
									</span>
								</Show>
							</div>

							{/* Mysterious Artifact Target */}
							<Show when={entry().location.mysteriousArtifactId != null}>
								<div class="rounded-lg border border-purple-400/25 bg-purple-500/8 p-3">
									<div class="text-[10px] font-semibold tracking-wider text-purple-200 uppercase">
										Location Mysterious Artifact
									</div>
									<div class="mt-1.5 flex flex-wrap items-center justify-between gap-2">
										<a
											href={`/items/${entry().location.mysteriousArtifactId!}`}
											data-testid={`scav-artifact-link-${entry().location.mysteriousArtifactId!}`}
											class="text-xs font-semibold text-purple-100 hover:text-amber-200 hover:underline"
										>
											{artItem()?.name ??
												`Artifact #${entry().location.mysteriousArtifactId}`}
										</a>
										<span class="font-mono text-xs text-purple-200 tabular-nums">
											{formatChancePct(entry().artifactChance.effectiveValue)}
										</span>
									</div>
								</div>
							</Show>

							{/* Location Material Drops */}
							<div class="border-t border-slate-800/80 pt-3">
								<div class="mb-2 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
									Location Material Drops ({entry().location.dropTable.length})
								</div>
								<div class="flex flex-wrap gap-1.5">
									<For each={entry().location.dropTable}>
										{(drop) => {
											const item = () => catalog.itemById.get(drop.itemId);
											const qty = () => ownedQty(drop.itemId);
											return (
												<a
													href={`/items/${drop.itemId}`}
													data-testid={`scav-drop-link-${drop.itemId}`}
													class="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900/80 px-2 py-1 text-xs text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
												>
													<span>
														{item()?.name ?? `Item #${drop.itemId}`}
													</span>
													<span class="font-mono text-[10px] text-sky-300 tabular-nums">
														{formatChancePct(drop.chance)}
													</span>
													<Show when={qty() !== null}>
														<span class="rounded bg-slate-950 px-1 font-mono text-[10px] text-slate-400 tabular-nums">
															{qty()!.toLocaleString()}
														</span>
													</Show>
												</a>
											);
										}}
									</For>
								</div>
							</div>

							{/* Adjacent Conquered Artifact Searches */}
							<div class="border-t border-slate-800/80 pt-3">
								<div class="mb-2 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
									Adjacent Conquered Artifact Searches (
									{entry().adjacentConqueredSearches.length})
								</div>
								<Show
									when={entry().adjacentConqueredSearches.length > 0}
									fallback={
										<p class="text-xs text-slate-500">
											{data().isCodexMode
												? "Import a save to inspect conquered neighbor artifact search rolls."
												: "No conquered adjacent Locations yet."}
										</p>
									}
								>
									<div class="space-y-1.5">
										<For each={entry().adjacentConqueredSearches}>
											{(adj) => {
												const adjItem = () =>
													adj.mysteriousArtifactId != null
														? catalog.itemById.get(
																adj.mysteriousArtifactId,
															)
														: undefined;
												return (
													<div class="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-xs">
														<div class="flex items-center gap-2">
															<span class="text-slate-300">
																{adj.locationName}
															</span>
															<Show
																when={
																	adj.mysteriousArtifactId != null
																}
															>
																<a
																	href={`/items/${adj.mysteriousArtifactId!}`}
																	class="text-purple-300 hover:text-amber-200 hover:underline"
																>
																	{adjItem()?.name ??
																		`Artifact #${adj.mysteriousArtifactId}`}
																</a>
															</Show>
														</div>
														<span class="font-mono text-[11px] text-sky-300 tabular-nums">
															{formatChancePct(
																adj.artifactDropChance,
															)}
														</span>
													</div>
												);
											}}
										</For>
									</div>
								</Show>
							</div>
						</section>
					);
				}}
			</Show>
		</div>
	);
}
