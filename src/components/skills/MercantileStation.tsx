import { Tabs } from "@kobalte/core/tabs";
import { createMemo, createSignal, For, Show } from "solid-js";
import { getCatalog } from "../../domain/catalog";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import { formatChancePct, formatDuration, formatGold } from "./stationFormat";

export function MercantileStation(props: {
	hideLocked: boolean;
	highlightedActionId: number | null;
}) {
	const catalog = getCatalog();
	const session = useSession();
	const [subView, setSubView] = createSignal<"funding" | "tree">("funding");

	const data = createMemo(() => session.getMercantileData());

	const ownedQty = (itemId: number): number | null => {
		const save = session.activeSave();
		return save ? (save.inventory.get(itemId) ?? 0) : null;
	};

	const visibleFunding = createMemo(() => {
		const list = data().fundingActions;
		return props.hideLocked ? list.filter((f) => f.stats.unlocked) : list;
	});

	const treeRows = createMemo(() => {
		const rows: {
			row: number;
			gateLevel: number;
			nodes: ReturnType<typeof data>["treeNodes"];
		}[] = [];
		for (let r = 1; r <= 8; r++) {
			const nodes = data()
				.treeNodes.filter((n) => n.row === r && (!props.hideLocked || n.unlocked))
				.sort((a, b) => a.col - b.col);
			if (nodes.length > 0) {
				rows.push({
					row: r,
					gateLevel: data().rowLevelGates[r - 1] ?? 1,
					nodes,
				});
			}
		}
		return rows;
	});

	return (
		<div data-testid="mercantile-station" class="space-y-4">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<Tabs
					value={subView()}
					onChange={(v) => setSubView(v as "funding" | "tree")}
					aria-label="Mercantile Views"
				>
					<Tabs.List class="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/80 p-1">
						<Tabs.Trigger
							value="funding"
							data-testid="mercantile-tab-funding"
							class={[
								"cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition",
								subView() === "funding"
									? "bg-amber-400/15 text-amber-200"
									: "text-slate-400 hover:text-slate-200",
							].join(" ")}
						>
							Funding Actions ({data().fundingActions.length})
						</Tabs.Trigger>
						<Tabs.Trigger
							value="tree"
							data-testid="mercantile-tab-tree"
							class={[
								"cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition",
								subView() === "tree"
									? "bg-amber-400/15 text-amber-200"
									: "text-slate-400 hover:text-slate-200",
							].join(" ")}
						>
							Skill Tree (32 Nodes)
						</Tabs.Trigger>
					</Tabs.List>
				</Tabs>

				<div class="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
					<a
						href="/items/1351"
						class="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-amber-200 hover:border-amber-300/60"
					>
						Merchant Seals
						<Show when={data().ownedMerchantSeals !== null}>
							: {data().ownedMerchantSeals!.toLocaleString()}
						</Show>
					</a>
					<span class="rounded-md border border-slate-800 bg-slate-900/80 px-2 py-1 text-slate-300">
						Swap Chance: {formatChancePct(data().commoditySwapChance)} (T
						{data().commoditySwapMaxTier})
					</span>
				</div>
			</div>

			<Show
				when={subView() === "funding"}
				fallback={
					<div data-testid="mercantile-tree-view" class="space-y-3">
						<For each={treeRows()}>
							{(rowGroup) => (
								<section
									data-testid={`mercantile-row-${rowGroup.row}`}
									class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-3.5"
								>
									<div class="mb-2.5 flex items-center justify-between text-xs">
										<span class="font-semibold text-slate-200">
											Row {rowGroup.row}
										</span>
										<span class="font-mono text-[10px] text-slate-400 tabular-nums">
											Requires Mercantile Lv {rowGroup.gateLevel}
											{rowGroup.row > 1 ? " · Adjacent Node Lv 2+" : ""}
										</span>
									</div>
									<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
										<For each={rowGroup.nodes}>
											{(node) => (
												<div
													data-testid={`mercantile-node-${node.id}`}
													data-locked={node.unlocked ? "false" : "true"}
													class={[
														"flex flex-col justify-between rounded-lg border p-3",
														node.unlocked
															? "border-slate-800 bg-slate-950/60"
															: "border-slate-800/60 bg-slate-950/40 opacity-65",
													].join(" ")}
												>
													<div>
														<div class="flex items-start justify-between gap-1.5">
															<span class="text-xs font-semibold text-slate-100">
																{node.name}
															</span>
															<span
																class={[
																	"shrink-0 rounded px-1.5 py-0.25 font-mono text-[10px] font-semibold tabular-nums",
																	node.rank >= node.maxLevel
																		? "border border-emerald-500/35 bg-emerald-500/12 text-emerald-200"
																		: node.unlocked
																			? "border border-amber-400/30 bg-amber-400/10 text-amber-200"
																			: "border border-slate-700 bg-slate-900 text-slate-400",
																].join(" ")}
															>
																{node.unlocked
																	? `${node.rank}/${node.maxLevel}`
																	: `Locked · Lv ${node.requiredSkillLevel}`}
															</span>
														</div>
														<p class="mt-1 text-[11px] text-slate-400">
															{node.description}
														</p>
														<div class="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
															<div
																class="h-full rounded-full bg-amber-400"
																style={{
																	width: `${(node.rank / node.maxLevel) * 100}%`,
																}}
															/>
														</div>
													</div>
													<div class="mt-2 border-t border-slate-800/70 pt-1.5 font-mono text-[10px] text-amber-300 tabular-nums">
														{node.nextSealCost != null
															? `Next: ${node.nextSealCost.toLocaleString()} Seals`
															: "Max Rank"}
													</div>
												</div>
											)}
										</For>
									</div>
								</section>
							)}
						</For>
					</div>
				}
			>
				<div
					data-testid="mercantile-funding-view"
					class="grid grid-cols-1 gap-3.5 xl:grid-cols-2"
				>
					<For each={visibleFunding()}>
						{(entry) => {
							const isLocked = () => !entry.stats.unlocked;
							const highlighted = () =>
								props.highlightedActionId === entry.action.id;
							return (
								<article
									id={`action-card-${entry.action.id}`}
									data-testid={`action-card-${entry.action.id}`}
									data-locked={isLocked() ? "true" : "false"}
									class={[
										"flex flex-col justify-between rounded-xl border bg-[#0d1424]/95 p-4",
										highlighted()
											? "border-amber-400/70 ring-1 ring-amber-400/40"
											: "border-slate-800/90",
										isLocked() ? "opacity-65" : "",
									].join(" ")}
								>
									<div class="space-y-3">
										<div class="flex items-start justify-between gap-2">
											<div>
												<h3 class="text-sm font-semibold text-slate-100">
													{entry.action.name}
												</h3>
												<p class="mt-0.5 text-[11px] text-slate-400">
													{entry.action.description}
												</p>
											</div>
											<Show
												when={!isLocked()}
												fallback={
													<span class="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
														<Icon name="lock" class="h-3 w-3" />
														Locked · Lv {entry.action.progressionLevel}
													</span>
												}
											>
												<span class="shrink-0 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-200 tabular-nums">
													{data().isCodexMode
														? `Lv ${entry.action.progressionLevel}`
														: `AL ${entry.stats.actionLevel}/100`}
												</span>
											</Show>
										</div>

										<div class="flex flex-wrap gap-1.5">
											<StatBreakdownPopover
												breakdown={entry.sealOutput}
												shortLabel="Seals"
												displayValue={`×${entry.sealOutput.effectiveValue.toLocaleString()}`}
												isCodexMode={data().isCodexMode}
												tone="amber"
												testId={`merc-seals-${entry.action.id}`}
											/>
											<StatBreakdownPopover
												breakdown={entry.stats.duration}
												shortLabel="Time"
												displayValue={formatDuration(
													entry.stats.durationMs,
												)}
												isCodexMode={data().isCodexMode}
												tone="sky"
											/>
											<StatBreakdownPopover
												breakdown={entry.stats.xp}
												shortLabel="XP"
												displayValue={Math.round(
													entry.stats.xp.effectiveValue,
												).toLocaleString()}
												isCodexMode={data().isCodexMode}
												tone="emerald"
											/>
										</div>

										{/* 4 Action-Level Requirement Bands */}
										<div class="space-y-1.5 border-t border-slate-800/80 pt-2.5">
											<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
												Cost Bands (AL 1 / 25 / 50 / 75)
											</div>
											<div class="space-y-1">
												<For each={entry.bands}>
													{(band, idx) => (
														<div
															class={[
																"flex flex-wrap items-center justify-between gap-2 rounded-md border px-2 py-1 text-[11px]",
																!data().isCodexMode &&
																idx() === entry.activeBandIndex
																	? "border-amber-400/40 bg-amber-400/10"
																	: "border-slate-800/80 bg-slate-950/60",
															].join(" ")}
														>
															<span class="font-mono text-[10px] text-slate-400 tabular-nums">
																AL {band.minActionLevel}+ ·{" "}
																<span class="text-amber-300">
																	{formatGold(band.gold)}
																</span>
															</span>
															<div class="flex flex-wrap gap-1">
																<For each={band.items}>
																	{(it) => {
																		const item = () =>
																			catalog.itemById.get(
																				it.itemId,
																			);
																		const qty = () =>
																			ownedQty(it.itemId);
																		return (
																			<a
																				href={`/items/${it.itemId}`}
																				data-testid={`merc-band-item-${entry.action.id}-${it.itemId}`}
																				class="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-slate-900 px-1.5 py-0.25 text-[10px] text-slate-200 hover:border-amber-400/50 hover:text-amber-200"
																			>
																				<span>
																					{item()?.name ??
																						`#${it.itemId}`}
																				</span>
																				<span class="font-mono text-amber-300 tabular-nums">
																					×{it.amount}
																				</span>
																				<Show
																					when={
																						qty() !==
																						null
																					}
																				>
																					<span class="font-mono text-slate-400 tabular-nums">
																						({qty()})
																					</span>
																				</Show>
																			</a>
																		);
																	}}
																</For>
															</div>
														</div>
													)}
												</For>
											</div>
										</div>

										{/* Commodity Swaps */}
										<Show when={entry.commoditySwaps.length > 0}>
											<div class="space-y-1.5 border-t border-slate-800/80 pt-2.5">
												<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
													Commodity Swaps
												</div>
												<div class="flex flex-wrap gap-1.5">
													<For each={entry.commoditySwaps}>
														{(sw) => {
															const item = () =>
																catalog.itemById.get(sw.itemId);
															return (
																<a
																	href={`/items/${sw.itemId}`}
																	data-testid={`merc-swap-${entry.action.id}-${sw.itemId}`}
																	class={[
																		"inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] transition hover:border-amber-400/50 hover:text-amber-200",
																		sw.unlocked
																			? "border-purple-400/30 bg-purple-500/10 text-purple-200"
																			: "border-slate-800 bg-slate-900/60 text-slate-500",
																	].join(" ")}
																>
																	<span class="font-mono text-[9px] text-amber-300">
																		T{sw.minTier}
																	</span>
																	<span>
																		{item()?.name ??
																			`#${sw.itemId}`}
																	</span>
																	<span class="font-mono tabular-nums">
																		×{sw.amount} (
																		{formatChancePct(sw.chance)}
																		)
																	</span>
																</a>
															);
														}}
													</For>
												</div>
											</div>
										</Show>
									</div>
								</article>
							);
						}}
					</For>
				</div>
			</Show>
		</div>
	);
}
