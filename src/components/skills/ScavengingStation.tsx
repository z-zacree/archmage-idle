import { createMemo, For, Show } from "solid-js";
import { evaluateScavengingData } from "../../domain/skills";
import { useSession } from "../../state/sessionContext";
import {
	compressionBadge,
	formatChancePct,
	formatDuration,
	formatInt,
	formatMultiplier,
	formatOdds,
} from "../../ui/format";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import { ItemChip } from "../ui/ItemChip";
import { LocationMasterDetail } from "../ui/LocationMasterDetail";

export interface ScavengingStationProps {
	hideLocked: boolean;
}

export function ScavengingStation(props: ScavengingStationProps) {
	const session = useSession();
	const data = createMemo(() => session.evaluate(evaluateScavengingData));
	const locationItems = createMemo(() =>
		data().locations.map((loc) => ({ ...loc, level: loc.scavLevel })),
	);

	return (
		<LocationMasterDetail
			locations={locationItems()}
			hideLocked={props.hideLocked}
			stationTestId="scavenging-station"
			searchAriaLabel="Search Scavenging Locations"
			searchTestId="scavenging-search-input"
			listEmptyTestId="scavenging-list-empty"
			detailTestId="scavenging-detail"
			detailEmptyTestId="scavenging-detail-empty"
			detailEmptyMessage='No Scavenging Location matches the active search or "Hide Locked" filter.'
			rowTestIdPrefix="scav-loc"
			renderDetail={(entry) => {
				const lockedReason = () => {
					if (!data().skillUnlocked) return "Locked · Unlock Scavenging";
					if (!entry().conquered) return "Locked · Conquer Location";
					return "Locked";
				};

				return (
					<>
						{/* Header & Stats */}
						<div class="min-w-0 rounded-xl border border-slate-800/90 bg-obsidian-900/95 p-3.5 sm:p-4">
							<div class="flex flex-wrap items-start justify-between gap-2">
								<div class="min-w-0">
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

								<span class="max-w-full shrink-0 rounded-md border border-slate-800 bg-slate-950/80 px-2.5 py-1 font-mono text-[11px] text-slate-300 tabular-nums">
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
									shortLabel="Artifact Output"
									displayValue={formatMultiplier(
										entry().outputBreakdown.effectiveValue,
									)}
									breakdown={entry().outputBreakdown}
									isCodexMode={data().isCodexMode}
									testId="scav-detail-output"
								/>
								<StatBreakdownPopover
									shortLabel="Material Output"
									displayValue={formatMultiplier(
										entry().materialOutputBreakdown.effectiveValue,
									)}
									breakdown={entry().materialOutputBreakdown}
									isCodexMode={data().isCodexMode}
									testId="scav-detail-material-output"
								/>
								<StatBreakdownPopover
									shortLabel="Artifact Chance"
									displayValue={
										entry().artifactChance.effectiveValue > 0 &&
										entry().artifactChance.effectiveValue < 0.01
											? `${formatChancePct(entry().artifactChance.effectiveValue)} (${formatOdds(entry().artifactChance.effectiveValue)})`
											: formatChancePct(entry().artifactChance.effectiveValue)
									}
									breakdown={entry().artifactChance}
									isCodexMode={data().isCodexMode}
									testId="scav-detail-artifact-chance"
								/>
							</div>

							<div class="mt-2.5 flex flex-wrap gap-2 text-[11px] text-slate-400">
								<Show when={entry().adjacentXpSynergyPct > 0}>
									<span class="max-w-full break-words rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-emerald-200 tabular-nums">
										Adjacent XP Synergy: +
										{Math.round(entry().adjacentXpSynergyPct * 100)}%
									</span>
								</Show>
								<Show when={entry().lensOfFortuneActive}>
									<span class="max-w-full break-words rounded border border-purple-500/35 bg-purple-500/10 px-2 py-0.5 font-mono text-purple-200">
										Lens of Fortune active (+
										{formatChancePct(entry().lensOfFortuneExtraChance)} extra
										roll/adjacent Location)
									</span>
								</Show>
							</div>
						</div>

						{/* Mysterious Artifact + Drop Table */}
						<div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
							<div class="min-w-0 rounded-xl border border-slate-800/90 bg-obsidian-900/95 p-3.5 sm:p-4">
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
										const artItem = () =>
											session.catalog.itemById.get(artId());
										return (
											<div class="mt-2.5 space-y-2">
												<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/8 px-3 py-2 text-xs">
													<a
														href={`/items/${artId()}`}
														data-testid={`scav-artifact-link-${artId()}`}
														class="min-w-0 break-words font-medium text-amber-200 hover:underline"
													>
														{artItem()?.name ?? `Artifact #${artId()}`}
													</a>
													<span class="shrink-0 font-mono text-amber-300 tabular-nums">
														{formatChancePct(
															entry().artifactChance.effectiveValue,
														)}
														<Show
															when={
																entry().artifactChance
																	.effectiveValue > 0 &&
																entry().artifactChance
																	.effectiveValue < 0.01
															}
														>
															<span class="ml-1.5 text-[11px] text-amber-200/80">
																({formatOdds(
																	entry().artifactChance
																		.effectiveValue,
																)})
															</span>
														</Show>
													</span>
												</div>
												<Show when={entry().ownedArtifactQty !== null}>
													<div
														data-testid="scav-artifact-stockpile-status"
														class={[
															"flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md border px-2.5 py-1 font-mono text-[11px] tabular-nums",
															entry().overStockpileCap
																? "border-amber-500/40 bg-amber-500/10 text-amber-200"
																: "border-slate-800 bg-slate-950/70 text-slate-300",
														]}
													>
														<span>
															Owned: {entry().ownedArtifactQty ?? 0} /{" "}
															{data().stockpileAllowance} stockpile cap
														</span>
														<Show when={entry().overStockpileCap}>
															<span class="shrink-0 text-[10px] font-semibold text-amber-300 uppercase">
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

							<div class="min-w-0 rounded-xl border border-slate-800/90 bg-obsidian-900/95 p-3.5 sm:p-4">
								<h4 class="text-xs font-semibold tracking-wider text-slate-200 uppercase">
									Drop Table
								</h4>
								<Show
									when={entry().materialDrops.length > 0}
									fallback={
										<p class="mt-2 text-xs text-slate-500">
											No material drops at this Location.
										</p>
									}
								>
									<div class="mt-2.5 flex flex-wrap gap-1.5">
										<For each={entry().materialDrops}>
											{(drop) => (
												<ItemChip
													itemId={drop.itemId}
													amount={drop.effectiveAmount}
													baseAmount={drop.baseAmount}
													chance={drop.chance}
													testId={`scav-drop-link-${drop.itemId}`}
												/>
											)}
										</For>
									</div>
								</Show>
								<Show when={entry().location.isDungeon}>
									<p
										data-testid="scav-dungeon-drops-note"
										class="mt-2.5 text-[11px] text-slate-400"
									>
										Dungeon boss Aspect materials drop in Combat only.
									</p>
								</Show>
							</div>
						</div>

						{/* Adjacent Conquered Artifact Searches */}
						<div class="min-w-0 rounded-xl border border-slate-800/90 bg-obsidian-900/95 p-3.5 sm:p-4">
							<div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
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
											<div class="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/75 px-3 py-2 text-xs">
												<div class="min-w-0 flex-1">
													<div class="truncate font-medium text-slate-200">
														{adj.locationName}
													</div>
													<Show when={adj.mysteriousArtifactId}>
														{(adjArtId) => (
															<a
																href={`/items/${adjArtId()}`}
																class="block truncate text-[11px] text-amber-300 hover:underline"
															>
																{session.catalog.itemById.get(
																	adjArtId(),
																)?.name ??
																	`Artifact #${adjArtId()}`}
															</a>
														)}
													</Show>
												</div>
												<div class="shrink-0 text-right font-mono tabular-nums">
													<div class="text-amber-300">
														{formatChancePct(adj.artifactDropChance)}
														<Show
															when={
																adj.artifactDropChance > 0 &&
																adj.artifactDropChance < 0.01
															}
														>
															<span class="ml-1 text-[11px] text-amber-200/80">
																({formatOdds(
																	adj.artifactDropChance,
																)})
															</span>
														</Show>
													</div>
													<Show when={adj.ownedArtifactQty > 0}>
														<div
															class={[
																"text-[10px]",
																adj.overStockpileCap
																	? "text-amber-300/90"
																	: "text-slate-400",
															]}
														>
															Owned: {adj.ownedArtifactQty}
															{adj.overStockpileCap
																? " · Penalty"
																: ""}
														</div>
													</Show>
												</div>
											</div>
										)}
									</For>
								</div>
							</Show>
						</div>
					</>
				);
			}}
		/>
	);
}
