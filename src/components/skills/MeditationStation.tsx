import { Tabs } from "@kobalte/core/tabs";
import { createMemo, createSignal, For, Show } from "solid-js";
import { ITEM_IDS } from "../../domain/ids";
import { evaluateMeditationData } from "../../domain/skills";
import { useSession } from "../../state/sessionContext";
import { compressionBadge, formatChancePct, formatDuration, formatInt } from "../../ui/format";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";

function ItemLinkPill(props: { itemId: number; amount?: number; ownedQty: number | null }) {
	const session = useSession();
	const item = () => session.catalog.itemById.get(props.itemId);
	return (
		<a
			href={`/items/${props.itemId}`}
			data-testid={`med-item-${props.itemId}`}
			class="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900/80 px-2 py-0.5 text-[11px] text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
		>
			<span class="truncate">{item()?.name ?? `Item #${props.itemId}`}</span>
			<Show when={props.amount != null && props.amount > 0}>
				<span class="font-mono text-[10px] text-amber-300 tabular-nums">
					×{props.amount!.toLocaleString()}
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

export function MeditationStation(props: {
	hideLocked: boolean;
	highlightedActionId: number | null;
}) {
	const session = useSession();
	const [subView, setSubView] = createSignal<"actions" | "upgrades">("actions");

	const data = createMemo(() => session.evaluate(evaluateMeditationData));

	const visibleConcepts = createMemo(() => {
		const list = data().concepts;
		if (!props.hideLocked) return list;
		return list.filter((c) => c.stats.unlocked);
	});

	const ownedQty = (itemId: number) => session.ownedQty(itemId);

	return (
		<div data-testid="meditation-station" class="space-y-4">
			<Tabs
				value={subView()}
				onChange={(v) => setSubView(v === "upgrades" ? "upgrades" : "actions")}
				aria-label="Meditation Views"
				class="space-y-4"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<Tabs.List class="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/80 p-1">
						<Tabs.Trigger
							value="actions"
							data-testid="meditation-tab-actions"
							class={[
								"cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
								subView() === "actions"
									? "bg-amber-400/15 text-amber-200"
									: "text-slate-400 hover:text-slate-200",
							]}
						>
							Concept Actions ({data().concepts.length})
						</Tabs.Trigger>
						<Tabs.Trigger
							value="upgrades"
							data-testid="meditation-tab-upgrades"
							class={[
								"cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
								subView() === "upgrades"
									? "bg-amber-400/15 text-amber-200"
									: "text-slate-400 hover:text-slate-200",
							]}
						>
							Concept Upgrades ({data().totalUpgradeRanks}/{data().maxUpgradeRanks})
						</Tabs.Trigger>
					</Tabs.List>

					<div class="flex flex-wrap items-center gap-2 text-[11px]">
						<ItemLinkPill
							itemId={ITEM_IDS.SILVER_STONE}
							ownedQty={ownedQty(ITEM_IDS.SILVER_STONE)}
						/>
						<ItemLinkPill
							itemId={ITEM_IDS.GOLD_STONE}
							ownedQty={ownedQty(ITEM_IDS.GOLD_STONE)}
						/>
					</div>
				</div>

				<Tabs.Content value="upgrades" data-testid="concept-upgrades-view" class="space-y-4">
					<For each={data().concepts}>
						{(concept) => {
							const upgrades = () =>
								props.hideLocked
									? concept.upgrades.filter((u) => u.unlocked)
									: concept.upgrades;
								return (
									<Show when={upgrades().length > 0}>
										<section
											data-testid={`concept-upgrade-group-${concept.conceptId}`}
											class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-3.5"
										>
											<div class="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
												<div>
													<h3 class="text-sm font-semibold text-slate-100">
														{concept.name}
													</h3>
													<p class="text-[11px] text-slate-400">
														{concept.description}
													</p>
												</div>
												<span class="rounded border border-slate-700/80 bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
													{data().isCodexMode
														? `Req Lv ${concept.action.progressionLevel}`
														: `Concept AL ${concept.stats.actionLevel}/100`}
												</span>
											</div>

											<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
												<For each={upgrades()}>
													{(upg) => (
														<div
															data-testid={`concept-upgrade-${upg.id}`}
															data-locked={
																upg.unlocked ? "false" : "true"
															}
															class={[
																"flex flex-col justify-between rounded-lg border p-3",
																upg.unlocked
																	? "border-slate-800 bg-slate-950/60"
																	: "border-slate-800/60 bg-slate-950/40 opacity-65",
															].join(" ")}
														>
															<div>
																<div class="flex items-start justify-between gap-2">
																	<span class="text-xs font-semibold text-slate-100">
																		{upg.name}
																	</span>
																	<span
																		class={[
																			"shrink-0 rounded px-1.5 py-0.25 font-mono text-[10px] font-semibold tabular-nums",
																			upg.rank >= upg.maxLevel
																				? "border border-emerald-500/35 bg-emerald-500/12 text-emerald-200"
																				: upg.unlocked
																					? "border border-amber-400/30 bg-amber-400/10 text-amber-200"
																					: "border border-slate-700 bg-slate-900 text-slate-400",
																		].join(" ")}
																	>
																		{upg.unlocked
																			? `${upg.rank}/${upg.maxLevel}`
																			: `Locked · AL ${upg.requiredActionLevel}`}
																	</span>
																</div>
																<p class="mt-1 text-[11px] text-sky-200/90">
																	{upg.description}
																</p>
																<div class="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
																	<div
																		class="h-full rounded-full bg-teal-400"
																		style={{
																			width: `${(upg.rank / upg.maxLevel) * 100}%`,
																		}}
																	/>
																</div>
															</div>

															<div class="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-800/70 pt-2">
																<ItemLinkPill
																	itemId={upg.stoneItemId}
																	amount={upg.baseStoneCost}
																	ownedQty={ownedQty(
																		upg.stoneItemId,
																	)}
																/>
																<Show
																	when={
																		upg.epiphanyItemId != null
																	}
																>
																	<ItemLinkPill
																		itemId={upg.epiphanyItemId!}
																		amount={
																			upg.baseEpiphanyCost
																		}
																		ownedQty={ownedQty(
																			upg.epiphanyItemId!,
																		)}
																	/>
																</Show>
															</div>
														</div>
													)}
												</For>
											</div>
										</section>
									</Show>
								);
							}}
						</For>
				</Tabs.Content>

				<Tabs.Content
					value="actions"
					data-testid="meditation-actions-grid"
					class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
				>
					<For each={visibleConcepts()}>
						{(concept) => {
							const isLocked = () => !concept.stats.unlocked;
							const highlighted = () =>
								props.highlightedActionId === concept.action.id;
							return (
								<article
									id={`action-card-${concept.action.id}`}
									data-testid={`action-card-${concept.action.id}`}
									data-locked={isLocked() ? "true" : "false"}
									class={[
										"flex flex-col justify-between rounded-xl border bg-[#0d1424]/95 p-3.5 transition",
										highlighted()
											? "border-amber-400/70 ring-1 ring-amber-400/40"
											: "border-slate-800/90 hover:border-slate-700",
										isLocked() ? "opacity-65" : "",
									].join(" ")}
								>
									<div class="space-y-2.5">
										<div class="flex items-start justify-between gap-2">
											<div class="min-w-0">
												<h3 class="truncate text-sm font-semibold text-slate-100">
													{concept.action.name}
												</h3>
												<p class="mt-0.5 text-[11px] text-slate-400">
													{concept.description}
												</p>
											</div>
											<Show
												when={!isLocked()}
												fallback={
													<span class="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
														<Icon name="lock" class="h-3 w-3" />
														Locked · Lv {concept.action.progressionLevel}
													</span>
												}
											>
												<span class="shrink-0 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-200 tabular-nums">
													{data().isCodexMode
														? `Lv ${concept.action.progressionLevel}`
														: `AL ${concept.stats.actionLevel}/100`}
												</span>
											</Show>
										</div>

										<Show when={!data().isCodexMode && !isLocked()}>
											<div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
												<div
													class="h-full rounded-full bg-teal-400"
													style={{
														width: `${concept.stats.actionLevel}%`,
													}}
												/>
											</div>
										</Show>

										<div class="flex flex-wrap gap-1.5">
											<StatBreakdownPopover
												breakdown={concept.stats.duration}
												shortLabel="Time"
												displayValue={formatDuration(
													concept.stats.durationMs,
												)}
												isCodexMode={data().isCodexMode}
												tone="sky"
												badge={compressionBadge(concept.stats.compression)}
												testId={`stat-time-${concept.action.id}`}
											/>
											<StatBreakdownPopover
												breakdown={concept.stats.xp}
												shortLabel="XP"
												displayValue={formatInt(
													concept.stats.xp.effectiveValue,
												)}
												isCodexMode={data().isCodexMode}
												tone="amber"
												testId={`stat-xp-${concept.action.id}`}
											/>
											<StatBreakdownPopover
												breakdown={concept.silverStoneChance}
												shortLabel="Silver"
												displayValue={formatChancePct(
													concept.silverStoneChance.effectiveValue,
												)}
												isCodexMode={data().isCodexMode}
												tone="default"
												testId={`stat-silver-${concept.action.id}`}
											/>
											<StatBreakdownPopover
												breakdown={concept.goldStoneChance}
												shortLabel="Gold"
												displayValue={formatChancePct(
													concept.goldStoneChance.effectiveValue,
												)}
												isCodexMode={data().isCodexMode}
												tone="amber"
												testId={`stat-gold-${concept.action.id}`}
											/>
										</div>

										<div class="flex flex-wrap gap-1.5 border-t border-slate-800/70 pt-2">
											<ItemLinkPill
												itemId={ITEM_IDS.SILVER_STONE}
												ownedQty={ownedQty(ITEM_IDS.SILVER_STONE)}
											/>
											<ItemLinkPill
												itemId={ITEM_IDS.GOLD_STONE}
												ownedQty={ownedQty(ITEM_IDS.GOLD_STONE)}
											/>
										</div>
									</div>
								</article>
							);
						}}
					</For>
				</Tabs.Content>
			</Tabs>
		</div>
	);
}
