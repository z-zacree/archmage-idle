import { Tabs } from "@kobalte/core/tabs";
import { createMemo, createSignal, For, Show } from "solid-js";
import { evaluateMercantileData } from "../../domain/skills";
import type { MercantileFundingActionView } from "../../domain/types";
import { useSession } from "../../state/sessionContext";
import {
	compressionBadge,
	formatChancePct,
	formatDuration,
	formatInt,
	formatMultiplier,
} from "../../ui/format";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import { EmptyState } from "../ui/EmptyState";
import { GoldAmount } from "../ui/GoldAmount";
import { ItemChip } from "../ui/ItemChip";

export interface MercantileStationProps {
	hideLocked: boolean;
	highlightedActionId: number | null;
}

export function MercantileStation(props: MercantileStationProps) {
	const session = useSession();
	const data = createMemo(() => session.evaluate(evaluateMercantileData));
	const [subView, setSubView] = createSignal<"funding" | "tree">("funding");

	const visibleFunding = createMemo(() => {
		const list = data().fundingActions;
		return props.hideLocked ? list.filter((a) => a.stats.unlocked) : list;
	});

	const treeRows = createMemo(() => {
		const d = data();
		const byRow = new Map<number, typeof d.treeNodes>();
		for (const node of d.treeNodes) {
			if (props.hideLocked && !node.unlocked && node.rank === 0) continue;
			const arr = byRow.get(node.row) ?? [];
			arr.push(node);
			byRow.set(node.row, arr);
		}
		return d.rowLevelGates
			.map((gate, idx) => {
				const row = idx + 1;
				return {
					row,
					gate,
					nodes: (byRow.get(row) ?? []).sort((a, b) => a.col - b.col),
				};
			})
			.filter((r) => r.nodes.length > 0);
	});

	const ownedQty = (itemId: number) => session.ownedQty(itemId);

	return (
		<div class="space-y-4" data-testid="mercantile-station">
			<Tabs
				value={subView()}
				onChange={(v) => setSubView(v === "tree" ? "tree" : "funding")}
				class="space-y-4"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<Tabs.List class="flex max-w-full flex-wrap rounded-lg border border-slate-800/90 bg-slate-950/90 p-1 sm:inline-flex">
						<Tabs.Trigger
							value="funding"
							data-testid="mercantile-tab-funding"
							class="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-100 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none data-[selected]:bg-amber-500/15 data-[selected]:text-amber-200"
						>
							Funding ({data().fundingActions.length})
						</Tabs.Trigger>
						<Tabs.Trigger
							value="tree"
							data-testid="mercantile-tab-tree"
							class="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-100 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none data-[selected]:bg-amber-500/15 data-[selected]:text-amber-200"
						>
							Skill Tree ({data().treeNodes.length} Nodes)
						</Tabs.Trigger>
					</Tabs.List>

					<div class="flex max-w-full flex-wrap items-center gap-2 text-xs text-slate-300">
						<Show when={data().ownedMerchantSeals !== null}>
							<a
								href={`/items/${data().sealItemId}`}
								data-testid="mercantile-seals-owned"
								class="rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 font-mono text-amber-200 tabular-nums hover:border-amber-400"
							>
								Merchant Seals: {(data().ownedMerchantSeals ?? 0).toLocaleString()}
							</a>
						</Show>
						<span class="rounded-md border border-slate-800 bg-slate-950/80 px-2.5 py-1 font-mono tabular-nums">
							Commodity Swap:{" "}
							<strong class="text-sky-300">
								{formatChancePct(data().commoditySwapChance)}
							</strong>{" "}
							(T{data().commoditySwapMaxTier})
						</span>
						<StatBreakdownPopover
							shortLabel="Tree Discount"
							displayValue={formatMultiplier(data().upgradeDiscount.effectiveValue)}
							breakdown={data().upgradeDiscount}
							isCodexMode={data().isCodexMode}
							testId="mercantile-upgrade-discount"
						/>
						<Show when={data().commoditySwapQty.effectiveValue > 1}>
							<StatBreakdownPopover
								shortLabel="Swap Qty"
								displayValue={formatMultiplier(data().commoditySwapQty.effectiveValue)}
								breakdown={data().commoditySwapQty}
								isCodexMode={data().isCodexMode}
								testId="mercantile-swap-qty"
							/>
						</Show>
					</div>
				</div>

				{/* Funding Tab */}
				<Tabs.Content value="funding" class="space-y-3" data-testid="mercantile-funding-view">
					<Show
						when={visibleFunding().length > 0}
						fallback={
							<EmptyState
								testId="mercantile-funding-empty"
								message={`No Funding Actions match the current filter. Turn off "Hide Locked" to inspect all ${data().fundingActions.length} Funding Actions.`}
							/>
						}
					>
						<div class="grid grid-cols-1 gap-3 xl:grid-cols-2">
							<For each={visibleFunding()}>
								{(entry) => (
									<FundingActionCard
										entry={entry}
										highlighted={props.highlightedActionId === entry.action.id}
										isCodexMode={data().isCodexMode}
										ownedQty={ownedQty}
									/>
								)}
							</For>
						</div>
					</Show>
				</Tabs.Content>

				{/* Skill Tree Tab */}
				<Tabs.Content value="tree" class="space-y-4" data-testid="mercantile-tree-view">
					<Show
						when={treeRows().length > 0}
						fallback={
							<EmptyState
								testId="mercantile-tree-empty"
								message={`No Mercantile Skill Tree nodes are unlocked yet. Turn off "Hide Locked" to preview all ${data().treeNodes.length} nodes.`}
							/>
						}
					>
						<For each={treeRows()}>
							{(row) => (
								<section class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-3.5">
									<div class="mb-2.5 flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/80 pb-2">
										<h3 class="text-xs font-semibold tracking-wider text-amber-200 uppercase">
											Row {row.row}
										</h3>
										<span class="font-mono text-[11px] text-slate-400 tabular-nums">
											Requires Mercantile Lv {row.gate}
											{row.row > 1 ? " · Adjacent Node Lv ≥ 2" : ""}
										</span>
									</div>
									<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
										<For each={row.nodes}>
											{(node) => (
												<div
													data-testid={`mercantile-node-${node.id}`}
													data-locked={node.unlocked ? "false" : "true"}
													class={[
														"flex flex-col justify-between rounded-lg border p-3 transition",
														node.rank >= node.maxLevel
															? "border-amber-400/60 bg-amber-500/8"
															: node.unlocked
																? "border-slate-700/85 bg-slate-950/75"
																: "border-slate-800/60 bg-slate-950/40 opacity-65",
													].join(" ")}
												>
													<div>
														<div class="flex items-start justify-between gap-2">
															<span class="text-xs font-semibold text-slate-100">
																{node.name}
															</span>
															<span
																class={[
																	"inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] tabular-nums",
																	node.rank > 0
																		? "border-amber-400/40 bg-amber-500/15 text-amber-200"
																		: node.unlocked
																			? "border-slate-700 bg-slate-900 text-slate-300"
																			: "border-slate-800 bg-slate-950 text-slate-500",
																].join(" ")}
															>
																<Show
																	when={!node.unlocked && node.rank === 0}
																	fallback={`${node.rank}/${node.maxLevel}`}
																>
																	<Icon name="lock" class="h-2.5 w-2.5" />
																	Locked
																</Show>
															</span>
														</div>
														<p class="mt-1 text-[11px] leading-snug text-slate-400">
															{node.description}
														</p>
														<Show when={node.maxEffectLabel}>
															{(maxLabel) => (
																<p class="mt-1.5 font-mono text-[10px] text-emerald-300 tabular-nums">
																	<Show
																		when={node.activeEffectLabel}
																		fallback={`Max: ${maxLabel()}`}
																	>
																		{(activeLabel) => (
																			<>
																				Active:{" "}
																				<strong>{activeLabel()}</strong>{" "}
																				<span class="text-slate-500">
																					(Max: {maxLabel()})
																				</span>
																			</>
																		)}
																	</Show>
																</p>
															)}
														</Show>
													</div>

													<div class="mt-2.5 border-t border-slate-800/70 pt-2">
														<div
															aria-hidden="true"
															class="h-1 w-full overflow-hidden rounded-full bg-slate-800"
														>
															<div
																class="h-full rounded-full bg-amber-400 transition-all"
																style={{
																	width: `${node.maxLevel > 0 ? (node.rank / node.maxLevel) * 100 : 0}%`,
																}}
															/>
														</div>
														<div class="mt-1.5 flex items-center justify-between font-mono text-[10px] text-slate-400 tabular-nums">
															<Show
																when={node.nextSealCost !== null}
																fallback={
																	<span class="text-emerald-300">Max Rank</span>
																}
															>
																<span>Next Rank</span>
																<span class="text-amber-300">
																	{(node.nextSealCost ?? 0).toLocaleString()} Seals
																</span>
															</Show>
														</div>
													</div>
												</div>
											)}
										</For>
									</div>
								</section>
							)}
						</For>
					</Show>
				</Tabs.Content>
			</Tabs>
		</div>
	);
}

interface FundingActionCardProps {
	entry: MercantileFundingActionView;
	highlighted: boolean;
	isCodexMode: boolean;
	ownedQty: (itemId: number) => number | null;
}

function FundingActionCard(props: FundingActionCardProps) {
	return (
		<article
			id={`action-card-${props.entry.action.id}`}
			data-testid={`mercantile-funding-${props.entry.action.id}`}
			data-locked={props.entry.stats.unlocked ? "false" : "true"}
			class={[
				"rounded-xl border bg-obsidian-900/95 p-4 transition",
				props.highlighted
					? "border-amber-400/80 ring-2 ring-amber-400/25"
					: props.entry.stats.unlocked
						? "border-slate-800/90"
						: "border-slate-800/60 opacity-65",
			]}
		>
			<div class="flex items-start justify-between gap-2">
				<div class="min-w-0">
					<div class="flex flex-wrap items-center gap-2">
						<h3 class="text-sm font-semibold text-slate-100">
							{props.entry.action.name}
						</h3>
						<Show when={!props.entry.stats.unlocked}>
							<span class="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-400">
								<Icon name="lock" class="h-2.5 w-2.5" />
								Locked
							</span>
						</Show>
					</div>
					<p class="mt-0.5 text-[11px] text-slate-400">
						Req Lv {props.entry.action.progressionLevel}
					</p>
				</div>
				<Show when={!props.isCodexMode}>
					<span class="shrink-0 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200 tabular-nums">
						AL {props.entry.stats.actionLevel}
					</span>
				</Show>
			</div>

			<div class="mt-3 flex flex-wrap gap-1.5">
				<StatBreakdownPopover
					shortLabel="Seals"
					displayValue={formatInt(props.entry.sealOutput.effectiveValue)}
					breakdown={props.entry.sealOutput}
					isCodexMode={props.isCodexMode}
					testId={`funding-seals-${props.entry.action.id}`}
				/>
				<StatBreakdownPopover
					shortLabel="Time"
					displayValue={formatDuration(props.entry.stats.durationMs)}
					badge={compressionBadge(props.entry.stats.compression)}
					breakdown={props.entry.stats.duration}
					isCodexMode={props.isCodexMode}
					testId={`funding-time-${props.entry.action.id}`}
				/>
				<StatBreakdownPopover
					shortLabel="XP"
					displayValue={formatInt(props.entry.stats.xp.effectiveValue)}
					breakdown={props.entry.stats.xp}
					isCodexMode={props.isCodexMode}
					testId={`funding-xp-${props.entry.action.id}`}
				/>
				<StatBreakdownPopover
					shortLabel="Preserve"
					displayValue={`${Number((props.entry.stats.preserve.effectiveValue * 100).toFixed(1))}%`}
					breakdown={props.entry.stats.preserve}
					isCodexMode={props.isCodexMode}
					testId={`funding-preserve-${props.entry.action.id}`}
				/>
			</div>

			{/* Action Level Cost Bands */}
			<div class="mt-3 border-t border-slate-800/70 pt-2.5">
				<div class="mb-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
					Action Level Cost Bands ({props.entry.bands.map((b) => `AL ${b.minActionLevel}`).join(" / ")})
				</div>
				<div class="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
					<For each={props.entry.bands}>
						{(band, idx) => {
							const isActive = () =>
								!props.isCodexMode && idx() === props.entry.activeBandIndex;
							return (
								<div
									data-testid={`funding-band-${props.entry.action.id}-${band.minActionLevel}`}
									data-active={isActive() ? "true" : "false"}
									class={[
										"rounded-lg border px-2.5 py-1.5 text-[11px]",
										isActive()
											? "border-amber-400/60 bg-amber-500/10"
											: "border-slate-800/80 bg-slate-950/60",
									].join(" ")}
								>
									<div class="flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] tabular-nums">
										<span
											class={
												isActive()
													? "font-semibold text-amber-200"
													: "text-slate-400"
											}
										>
											AL {band.minActionLevel}+
										</span>
										<GoldAmount
											amount={band.gold}
											class="text-amber-300"
											iconClass="h-3 w-3 shrink-0"
										/>
									</div>
									<div class="mt-1 flex flex-wrap gap-1">
										<For each={band.items}>
											{(ref) => (
												<ItemChip itemId={ref.itemId} amount={ref.amount} />
											)}
										</For>
									</div>
								</div>
							);
						}}
					</For>
				</div>
			</div>

			{/* Commodity Swaps */}
			<Show when={props.entry.commoditySwaps.length > 0}>
				<div class="mt-3 border-t border-slate-800/70 pt-2.5">
					<div class="mb-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
						Commodity Swap Rare Pool
					</div>
					<div class="flex flex-wrap gap-1.5">
						<For each={props.entry.commoditySwaps}>
							{(sw) => (
								<ItemChip
									itemId={sw.itemId}
									amount={sw.effectiveAmount}
									baseAmount={sw.baseAmount}
									tag={`T${sw.minTier} · ${formatChancePct(sw.chance)}`}
									variant="sky"
									dimmed={!sw.unlocked}
									showOwned={false}
									testId={`funding-swap-${props.entry.action.id}-${sw.itemId}`}
								/>
							)}
						</For>
					</div>
				</div>
			</Show>
		</article>
	);
}
