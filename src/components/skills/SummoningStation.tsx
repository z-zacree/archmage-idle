import { createMemo, createSignal, For, Show } from "solid-js";
import { getCatalog } from "../../domain/catalog";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";

function formatGold(gold: number): string {
	if (gold >= 1e9) return `${Number((gold / 1e9).toFixed(2))}B`;
	if (gold >= 1e6) return `${Number((gold / 1e6).toFixed(1))}M`;
	if (gold >= 1e3) return `${Number((gold / 1e3).toFixed(1))}k`;
	return `${gold.toLocaleString()}g`;
}

function formatDuration(ms: number): string {
	if (ms < 1000) return `${Math.round(ms)} ms`;
	return `${Number((ms / 1000).toFixed(2))}s`;
}

export function SummoningStation(props: { hideLocked: boolean }) {
	const catalog = getCatalog();
	const session = useSession();
	const [collapsedSlots, setCollapsedSlots] = createSignal<Set<number>>(new Set());

	const data = createMemo(() => session.getSummoningData());

	const toggleSlot = (slotId: number) => {
		setCollapsedSlots((prev) => {
			const next = new Set(prev);
			if (next.has(slotId)) next.delete(slotId);
			else next.add(slotId);
			return next;
		});
	};

	const ownedQty = (itemId: number): number | null => {
		const save = session.activeSave();
		return save ? (save.inventory.get(itemId) ?? 0) : null;
	};

	const visibleSlots = createMemo(() => {
		const slots = data().slots;
		if (!props.hideLocked) return slots;
		return slots.filter((s) => s.unlocked);
	});

	return (
		<div data-testid="summoning-station" class="space-y-4">
			{/* Top Anchoring Header */}
			<section
				data-testid="summoning-anchoring-header"
				class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4"
			>
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div>
						<h2 class="text-sm font-semibold text-slate-100">
							Spirit Anchoring &amp; Permanent Manifestation
						</h2>
						<p class="mt-0.5 text-xs text-slate-400">
							Every unlocked Spirit grants its bonus permanently even when unslotted.
							Slotting Spirits levels them via Active Anchoring (Souls) or Passive
							Anchoring (every {data().passiveCycleSeconds / 60}m, 0 Souls).
						</p>
					</div>
					<div class="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
						<span class="rounded-md border border-purple-400/30 bg-purple-500/10 px-2 py-1 text-purple-200">
							Spirits: {data().unlockedSpiritsCount}/{data().totalSpiritsCount}
						</span>
						<span class="rounded-md border border-sky-400/30 bg-sky-500/10 px-2 py-1 text-sky-200">
							Slotted: {data().slottedCount}/6
						</span>
						<span class="rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-1 text-amber-200">
							Active Soul Cost: {data().activeSoulCostPerCycle.toLocaleString()}/cycle
						</span>
					</div>
				</div>

				<div class="mt-3 flex flex-wrap gap-1.5">
					<StatBreakdownPopover
						breakdown={data().anchoringStats.duration}
						shortLabel="Active Cycle"
						displayValue={formatDuration(data().anchoringStats.durationMs)}
						isCodexMode={data().isCodexMode}
						tone="sky"
						testId="summoning-anchor-time"
					/>
					<StatBreakdownPopover
						breakdown={data().anchoringStats.xp}
						shortLabel="Anchor XP"
						displayValue={Math.round(
							data().anchoringStats.xp.effectiveValue,
						).toLocaleString()}
						isCodexMode={data().isCodexMode}
						tone="amber"
						testId="summoning-anchor-xp"
					/>
					<StatBreakdownPopover
						breakdown={data().passiveAnchorXpMultiplier}
						shortLabel="Passive XP"
						displayValue={`×${Number(data().passiveAnchorXpMultiplier.effectiveValue.toFixed(2))}`}
						isCodexMode={data().isCodexMode}
						tone="purple"
						testId="summoning-passive-xp"
					/>
					<StatBreakdownPopover
						breakdown={data().goldDiscount}
						shortLabel="Gold Disc."
						displayValue={`÷${Number(data().goldDiscount.effectiveValue.toFixed(2))}`}
						isCodexMode={data().isCodexMode}
						tone="emerald"
					/>
					<StatBreakdownPopover
						breakdown={data().itemDiscount}
						shortLabel="Item Disc."
						displayValue={`÷${Number(data().itemDiscount.effectiveValue.toFixed(2))}`}
						isCodexMode={data().isCodexMode}
						tone="emerald"
					/>
				</div>
			</section>

			{/* 6 Spirit Slots expanding to all 42 Spirits */}
			<div class="space-y-3">
				<For each={visibleSlots()}>
					{(slot) => {
						const collapsed = () => collapsedSlots().has(slot.id);
						const spirits = () =>
							props.hideLocked
								? slot.spirits.filter((sp) => sp.unlocked)
								: slot.spirits;
						const slottedSpirit = () =>
							slot.spirits.find((sp) => sp.id === slot.selectedSpiritId) ?? null;

						return (
							<section
								data-testid={`spirit-slot-${slot.id}`}
								data-locked={slot.unlocked ? "false" : "true"}
								class={[
									"rounded-xl border bg-[#0d1424]/95",
									slot.unlocked
										? "border-slate-800/90"
										: "border-slate-800/60 opacity-75",
								].join(" ")}
							>
								<button
									type="button"
									onClick={() => toggleSlot(slot.id)}
									class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-800/30"
								>
									<div class="flex min-w-0 items-center gap-2.5">
										<span
											class="h-3 w-3 shrink-0 rounded-full"
											style={{ "background-color": slot.color }}
										/>
										<div class="min-w-0">
											<div class="flex flex-wrap items-center gap-2">
												<span class="text-sm font-semibold text-slate-100">
													Slot {slot.id}: {slot.name}
												</span>
												<Show
													when={slot.unlocked}
													fallback={
														<span class="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2 py-0.25 font-mono text-[10px] text-amber-300/90">
															<Icon name="lock" class="h-2.5 w-2.5" />
															Locked
															<Show when={slot.unlockGoldCost > 0}>
																{" "}
																· {formatGold(slot.unlockGoldCost)}
															</Show>
														</span>
													}
												>
													<Show when={slottedSpirit()}>
														{(sp) => (
															<span class="rounded-full border border-purple-400/35 bg-purple-500/15 px-2 py-0.25 text-[10px] font-medium text-purple-200">
																Slotted: {sp().name} (Lv{" "}
																{sp().level})
															</span>
														)}
													</Show>
												</Show>
											</div>
											<p class="text-[11px] text-slate-400">
												{slot.description}
											</p>
										</div>
									</div>

									<span class="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
										{spirits().length} Spirits {collapsed() ? "▸" : "▾"}
									</span>
								</button>

								<Show when={!collapsed()}>
									<div class="grid grid-cols-1 gap-2.5 border-t border-slate-800/80 p-3.5 sm:grid-cols-2 xl:grid-cols-3">
										<For each={spirits()}>
											{(sp) => (
												<div
													data-testid={`spirit-card-${sp.id}`}
													data-locked={sp.unlocked ? "false" : "true"}
													class={[
														"flex flex-col justify-between rounded-lg border p-3",
														sp.slotted
															? "border-purple-400/50 bg-purple-500/8"
															: sp.unlocked
																? "border-slate-800 bg-slate-950/60"
																: "border-slate-800/60 bg-slate-950/40 opacity-65",
													].join(" ")}
												>
													<div class="space-y-2">
														<div class="flex items-start justify-between gap-2">
															<div class="min-w-0">
																<div class="truncate text-xs font-semibold text-slate-100">
																	{sp.name}
																</div>
																<div class="text-[11px] text-slate-400">
																	{sp.effectLabel}
																</div>
															</div>
															<div class="flex shrink-0 flex-col items-end gap-1">
																<Show
																	when={sp.unlocked}
																	fallback={
																		<span class="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.25 font-mono text-[10px] text-slate-400">
																			<Icon
																				name="lock"
																				class="h-2.5 w-2.5"
																			/>
																			Req Lv{" "}
																			{sp.progressionLevel}
																		</span>
																	}
																>
																	<span class="rounded border border-emerald-500/35 bg-emerald-500/12 px-1.5 py-0.25 font-mono text-[10px] font-semibold text-emerald-200 tabular-nums">
																		Lv {sp.level}/100
																	</span>
																</Show>
																<Show when={sp.permanentlyActive}>
																	<span
																		data-testid={`spirit-permanent-${sp.id}`}
																		class="rounded border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.25 text-[9px] font-semibold text-sky-200 uppercase"
																	>
																		Permanently Active
																	</span>
																</Show>
															</div>
														</div>

														{/* Current Bonus vs Lv 100 Max Bonus */}
														<div class="flex items-center justify-between rounded-md border border-slate-800/80 bg-slate-900/70 px-2 py-1 font-mono text-[11px] tabular-nums">
															<span class="text-slate-400">
																{data().isCodexMode
																	? "Lv 1 → Max"
																	: "Current / Max"}
															</span>
															<span class="text-amber-300">
																{sp.currentBonusLabel}{" "}
																<span class="text-slate-500">
																	/
																</span>{" "}
																<span class="text-emerald-300">
																	{sp.maxBonusLabel}
																</span>
															</span>
														</div>

														<Show when={!data().isCodexMode && sp.unlocked}>
															<div class="h-1 w-full overflow-hidden rounded-full bg-slate-800">
																<div
																	class="h-full rounded-full"
																	style={{
																		width: `${sp.progress * 100}%`,
																		"background-color":
																			slot.color,
																	}}
																/>
															</div>
														</Show>
													</div>

													{/* Slotting Cost Chips */}
													<div class="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-800/70 pt-2 text-[10px]">
														<span class="rounded border border-amber-400/25 bg-amber-400/8 px-1.5 py-0.5 font-mono text-amber-200 tabular-nums">
															Slot: {formatGold(sp.effectiveGoldCost)}
														</span>
														<For each={sp.effectiveItemCosts}>
															{(cost) => {
																const item = () =>
																	catalog.itemById.get(
																		cost.itemId,
																	);
																const qty = () =>
																	ownedQty(cost.itemId);
																return (
																	<a
																		href={`/items/${cost.itemId}`}
																		data-testid={`spirit-cost-item-${sp.id}-${cost.itemId}`}
																		class="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-slate-900/80 px-1.5 py-0.5 text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
																	>
																		<span class="truncate">
																			{item()?.name ??
																				`Item #${cost.itemId}`}
																		</span>
																		<span class="font-mono text-amber-300 tabular-nums">
																			×
																			{cost.amount.toLocaleString()}
																		</span>
																		<Show
																			when={qty() !== null}
																		>
																			<span class="rounded bg-slate-950 px-1 font-mono text-slate-400 tabular-nums">
																				{qty()!.toLocaleString()}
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
								</Show>
							</section>
						);
					}}
				</For>
			</div>
		</div>
	);
}
