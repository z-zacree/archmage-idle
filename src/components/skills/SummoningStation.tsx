import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { evaluateSummoningData } from "../../domain/skills";
import { useSession } from "../../state/sessionContext";
import { formatDuration } from "../../ui/format";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import { GoldAmount } from "../ui/GoldAmount";
import { StructuredItemRow } from "../ui/StructuredItemRow";

export function SummoningStation(props: { hideLocked: boolean }) {
	const session = useSession();
	const [slotOverrides, setSlotOverrides] = createSignal<Map<number, boolean>>(new Map());

	createEffect(
		() => session.activeSave(),
		(_save, prev) => {
			if (prev !== undefined) setSlotOverrides(new Map());
		},
	);

	const data = createMemo(() => session.evaluate(evaluateSummoningData));

	const isSlotCollapsed = (slot: { id: number; unlocked: boolean }): boolean => {
		const override = slotOverrides().get(slot.id);
		if (override !== undefined) return override;
		return !slot.unlocked;
	};

	const toggleSlot = (slot: { id: number; unlocked: boolean }) => {
		const currentlyCollapsed = isSlotCollapsed(slot);
		setSlotOverrides((prev) => {
			const next = new Map(prev);
			next.set(slot.id, !currentlyCollapsed);
			return next;
		});
	};

	const visibleSlots = createMemo(() => {
		const slots = data().slots;
		if (!props.hideLocked) return slots;
		return slots.filter((s) => s.unlocked && s.spirits.some((sp) => sp.unlocked));
	});

	const allVisibleExpanded = createMemo(() => {
		const slots = visibleSlots();
		return slots.length > 0 && slots.every((s) => !isSlotCollapsed(s));
	});

	const toggleAllSlots = () => {
		const collapseAll = allVisibleExpanded();
		setSlotOverrides((prev) => {
			const next = new Map(prev);
			for (const slot of visibleSlots()) {
				next.set(slot.id, collapseAll);
			}
			return next;
		});
	};

	return (
		<div data-testid="summoning-station" class="space-y-4">
			{/* Top Anchoring Header */}
			<section
				data-testid="summoning-anchoring-header"
				class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4"
			>
				<div class="flex flex-wrap items-center justify-between gap-2.5">
					<h2 class="text-sm font-semibold text-slate-100">
						Spirit Anchoring &amp; Permanent Manifestation
					</h2>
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
						<Show when={visibleSlots().length > 0}>
							<button
								type="button"
								data-testid="summoning-toggle-all-slots"
								onClick={toggleAllSlots}
								class="cursor-pointer rounded-md border border-slate-700 bg-slate-900/90 px-2.5 py-1 font-sans text-[11px] font-medium text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none"
							>
								{allVisibleExpanded() ? "Collapse All" : "Expand All"}
							</button>
						</Show>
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
						const collapsed = () => isSlotCollapsed(slot);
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
									aria-expanded={collapsed() ? "false" : "true"}
									onClick={() => toggleSlot(slot)}
									class="flex w-full cursor-pointer items-center justify-between gap-2.5 px-4 py-3 text-left transition hover:bg-slate-800/30"
								>
									<div class="flex min-w-0 items-center gap-2.5">
										<span
											class="h-3 w-3 shrink-0 rounded-full"
											style={{ "background-color": slot.color }}
										/>
										<div class="flex min-w-0 flex-wrap items-center gap-2">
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
															·{" "}
															<GoldAmount
																amount={slot.unlockGoldCost}
																iconClass="h-2.5 w-2.5 shrink-0"
															/>
														</Show>
													</span>
												}
											>
												<Show when={slottedSpirit()}>
													{(sp) => (
														<span class="rounded-full border border-purple-400/35 bg-purple-500/15 px-2 py-0.25 text-[10px] font-medium text-purple-200">
															Slotted: {sp().name} (Lv {sp().level})
														</span>
													)}
												</Show>
											</Show>
										</div>
									</div>

									<span class="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
										{spirits().length} Spirits {collapsed() ? "▸" : "▾"}
									</span>
								</button>

								<Show when={!collapsed()}>
									<div class="grid grid-cols-1 gap-2.5 border-t border-slate-800/80 p-3.5 md:grid-cols-2">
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
																			Locked · Lv{" "}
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

													{/* Slotting Costs */}
													<div class="mt-2.5 space-y-1.5 border-t border-slate-800/70 pt-2">
														<div class="flex items-center justify-between gap-2 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
															<span>Slot Cost</span>
															<span class="inline-flex items-center gap-1 rounded border border-amber-400/25 bg-amber-400/8 px-1.5 py-0.5 font-mono text-[10px] font-normal text-amber-200 normal-case tabular-nums">
																<GoldAmount
																	amount={sp.effectiveGoldCost}
																	iconClass="h-3 w-3 shrink-0"
																/>
															</span>
														</div>
														<Show
															when={sp.effectiveItemCosts.length > 0}
														>
															<div class="space-y-1">
																<For each={sp.effectiveItemCosts}>
																	{(cost) => (
																		<StructuredItemRow
																			itemId={cost.itemId}
																			amount={cost.amount}
																			testId={`spirit-cost-item-${sp.id}-${cost.itemId}`}
																		/>
																	)}
																</For>
															</div>
														</Show>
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
