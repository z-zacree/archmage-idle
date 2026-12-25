import { createMemo, For, Show } from "solid-js";
import { evaluateDiplomacyData } from "../../domain/skills";
import { useSession } from "../../state/sessionContext";
import { compressionBadge, formatDuration, formatInt } from "../../ui/format";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import { GoldAmount } from "../ui/GoldAmount";
import { ItemChip } from "../ui/ItemChip";
import { LocationMasterDetail } from "../ui/LocationMasterDetail";

export interface DiplomacyStationProps {
	hideLocked: boolean;
}

export function DiplomacyStation(props: DiplomacyStationProps) {
	const session = useSession();
	const data = createMemo(() => session.evaluate(evaluateDiplomacyData));
	const locationItems = createMemo(() =>
		data().locations.map((loc) => ({ ...loc, level: loc.diplomacyLevel })),
	);

	return (
		<LocationMasterDetail
			locations={locationItems()}
			hideLocked={props.hideLocked}
			stationTestId="diplomacy-station"
			searchAriaLabel="Search Diplomacy Locations"
			searchTestId="diplomacy-search-input"
			listEmptyTestId="diplomacy-list-empty"
			detailTestId="diplomacy-detail"
			detailEmptyTestId="diplomacy-detail-empty"
			detailEmptyMessage='No Diplomacy Location matches the active search or "Hide Locked" filter.'
			rowTestIdPrefix="dip-loc"
			renderDetail={(entry) => {
				const lockedReason = () => {
					if (!data().skillUnlocked) return "Locked · Unlock Diplomacy";
					if (!entry().inRange) return "Locked · Out of Range";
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

								<span class="shrink-0 rounded-md border border-slate-800 bg-slate-950/80 px-2.5 py-1 font-mono text-[11px] text-slate-300 tabular-nums">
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
							<div class="min-w-0 rounded-xl border border-slate-800/90 bg-obsidian-900/95 p-3.5 sm:p-4">
								<h4 class="text-xs font-semibold tracking-wider text-amber-200 uppercase">
									Negotiation Tribute
								</h4>
								<div class="mt-2.5 space-y-2 text-xs">
									<Show
										when={entry().primaryTribute.isGold}
										fallback={
											<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
												<span class="text-slate-400">Primary Tribute</span>
												<ItemChip
													itemId={entry().primaryTribute.itemId}
													amount={entry().primaryTribute.effectiveAmount}
													baseAmount={entry().primaryTribute.baseAmount}
													variant="amber"
													testId={`dip-primary-tribute-item-${entry().primaryTribute.itemId}`}
												/>
											</div>
										}
									>
										<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
											<span class="text-slate-400">Gold Tribute</span>
											<span class="inline-flex flex-wrap items-center gap-1.5 font-mono text-amber-300 tabular-nums">
												<GoldAmount
													amount={entry().primaryTribute.effectiveAmount}
													iconClass="h-3.5 w-3.5 shrink-0"
												/>
												<Show
													when={
														entry().primaryTribute.effectiveAmount !==
														entry().primaryTribute.baseAmount
													}
												>
													<GoldAmount
														amount={entry().primaryTribute.baseAmount}
														class="text-[10px] text-slate-500 line-through"
														iconClass="h-3 w-3 shrink-0"
													/>
												</Show>
											</span>
										</div>
									</Show>

									<Show when={entry().additionalItemTribute}>
										{(itemTrib) => (
											<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
												<span class="text-slate-400">Item Tribute</span>
												<ItemChip
													itemId={itemTrib().itemId}
													amount={itemTrib().effectiveAmount}
													baseAmount={itemTrib().baseAmount}
													variant="sky"
													testId={`dip-tribute-item-${itemTrib().itemId}`}
												/>
											</div>
										)}
									</Show>
								</div>
							</div>

							<div class="min-w-0 rounded-xl border border-slate-800/90 bg-obsidian-900/95 p-3.5 sm:p-4">
								<h4 class="text-xs font-semibold tracking-wider text-emerald-300 uppercase">
									Combat Weakening
								</h4>
								<div class="mt-2.5 space-y-2 text-xs">
									<div
										data-testid="dip-enemy-dps-card"
										class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2"
									>
										<span class="text-slate-400">
											Tile Enemy DPS Reduction
										</span>
										<span class="shrink-0 font-mono text-emerald-300 tabular-nums">
											-{Number((entry().enemyDpsReduction * 100).toFixed(1))}%
										</span>
									</div>
									<div
										data-testid="dip-enemy-hp-card"
										class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2"
									>
										<span class="text-slate-400">
											Global Enemy Max HP Reduction
										</span>
										<span class="shrink-0 font-mono text-emerald-300 tabular-nums">
											-
											{Number(
												(data().globalEnemyHpReduction * 100).toFixed(1),
											)}
											%
										</span>
									</div>
								</div>
							</div>
						</div>

						{/* Diplomacy Spillover */}
						<div class="min-w-0 rounded-xl border border-slate-800/90 bg-obsidian-900/95 p-3.5 sm:p-4">
							<h4 class="text-xs font-semibold tracking-wider text-slate-200 uppercase">
								Diplomacy Spillover &amp; Range
							</h4>
							<div class="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
								<For each={data().spilloverTiers}>
									{(tier) => (
										<div
											class={[
												"min-w-0 rounded-lg border px-3 py-2 text-xs",
												tier.active
													? "border-emerald-500/35 bg-emerald-500/10 text-emerald-100"
													: "border-slate-800 bg-slate-950/60 text-slate-500",
											]}
										>
											<div class="flex items-center justify-between gap-2 font-mono tabular-nums">
												<span>Dist {tier.distance}</span>
												<strong class="shrink-0 text-amber-300">
													{tier.percent}% XP
												</strong>
											</div>
											<div class="mt-0.5 text-[10px]">
												{tier.source} · {tier.active ? "Active" : "Locked"}
											</div>
										</div>
									)}
								</For>
							</div>
						</div>
					</>
				);
			}}
		/>
	);
}
