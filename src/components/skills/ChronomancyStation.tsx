import { createMemo, For, Show } from "solid-js";
import { getCatalog } from "../../domain/catalog";
import { evaluateChronomancyData } from "../../domain/skills";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import { formatChancePct, formatDuration, formatSignedPct } from "./stationFormat";

export function ChronomancyStation(props: {
	hideLocked: boolean;
	highlightedActionId: number | null;
}) {
	const catalog = getCatalog();
	const session = useSession();

	const data = createMemo(() => session.evaluate(evaluateChronomancyData));

	const ownedQty = (itemId: number): number | null => {
		const save = session.activeSave();
		return save ? (save.inventory.get(itemId) ?? 0) : null;
	};

	const visibleWarps = createMemo(() => {
		const list = data().warpActions;
		return props.hideLocked ? list.filter((w) => w.stats.unlocked) : list;
	});

	const visibleStabilizes = createMemo(() => {
		const list = data().stabilizeActions;
		return props.hideLocked ? list.filter((s) => s.stats.unlocked) : list;
	});

	return (
		<div data-testid="chronomancy-station" class="space-y-5">
			{/* 4-Era Timeline Summary Panel */}
			<section
				data-testid="chronomancy-era-panel"
				class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4"
			>
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div>
						<h2 class="text-sm font-semibold text-slate-100">
							4-Era Timeline &amp; Cumulative Stability
						</h2>
						<p class="mt-0.5 text-xs text-slate-400">
							Odd Stability levels grant +0.15% Echo Chance; even levels grant +0.15%
							Wizard Spell Cast Speed (up to +30% base each at 400/400).
						</p>
					</div>
					<div class="flex flex-wrap items-center gap-2">
						<span
							data-testid="chronomancy-total-stability"
							class="rounded-md border border-amber-400/35 bg-amber-400/10 px-2.5 py-1 font-mono text-xs font-semibold text-amber-200 tabular-nums"
						>
							{data().totalStability}/{data().maxStability} Era Stability
						</span>
						<StatBreakdownPopover
							breakdown={data().eraEchoBonus}
							shortLabel="Era Echo"
							displayValue={formatSignedPct(data().eraEchoBonus.effectiveValue)}
							isCodexMode={data().isCodexMode}
							tone="purple"
							testId="chronomancy-era-echo"
						/>
						<StatBreakdownPopover
							breakdown={data().eraCastSpeedBonus}
							shortLabel="Cast Speed"
							displayValue={formatSignedPct(data().eraCastSpeedBonus.effectiveValue)}
							isCodexMode={data().isCodexMode}
							tone="sky"
							testId="chronomancy-era-cast"
						/>
					</div>
				</div>

				<div class="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
					<For each={data().eras}>
						{(era) => (
							<div
								data-testid={`chrono-era-${era.id}`}
								class={[
									"rounded-lg border p-2.5",
									era.isLeastStable
										? "border-amber-400/35 bg-amber-400/8"
										: "border-slate-800 bg-slate-950/60",
								].join(" ")}
							>
								<div class="flex items-center justify-between gap-1 text-xs">
									<span class="font-semibold text-slate-100">{era.name}</span>
									<span class="font-mono text-amber-300 tabular-nums">
										{era.level}/{era.maxLevel}
									</span>
								</div>
								<div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
									<div
										class="h-full rounded-full bg-amber-400"
										style={{ width: `${(era.level / era.maxLevel) * 100}%` }}
									/>
								</div>
								<Show when={era.isLeastStable && !data().isCodexMode}>
									<div class="mt-1 text-[10px] font-medium text-amber-300/90">
										Least-Stable Catch-Up
									</div>
								</Show>
							</div>
						)}
					</For>
				</div>
			</section>

			{/* Section 1: 5 Warp Actions */}
			<section data-testid="chronomancy-warp-section" class="space-y-2.5">
				<div class="flex items-center justify-between">
					<h3 class="text-xs font-semibold tracking-wider text-slate-300 uppercase">
						Warp Actions ({visibleWarps().length}/5)
					</h3>
					<span class="font-mono text-[11px] text-slate-400 tabular-nums">
						Chrono AL Ratio: {(data().expRatio * 100).toFixed(1)}%
					</span>
				</div>
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
					<For each={visibleWarps()}>
						{(warp) => {
							const isLocked = () => !warp.stats.unlocked;
							const highlighted = () =>
								props.highlightedActionId === warp.action.id;
							return (
								<article
									id={`action-card-${warp.action.id}`}
									data-testid={`action-card-${warp.action.id}`}
									data-locked={isLocked() ? "true" : "false"}
									class={[
										"flex flex-col justify-between rounded-xl border bg-[#0d1424]/95 p-3.5",
										highlighted()
											? "border-amber-400/70 ring-1 ring-amber-400/40"
											: "border-slate-800/90",
										isLocked() ? "opacity-65" : "",
									].join(" ")}
								>
									<div class="space-y-2.5">
										<div class="flex items-start justify-between gap-2">
											<div>
												<h4 class="text-sm font-semibold text-slate-100">
													{warp.action.name}
												</h4>
												<p class="mt-0.5 text-[11px] text-slate-400">
													{warp.action.description}
												</p>
											</div>
											<Show
												when={!isLocked()}
												fallback={
													<span class="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
														<Icon name="lock" class="h-3 w-3" />
														Locked · Lv {warp.action.progressionLevel}
													</span>
												}
											>
												<span class="shrink-0 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-200 tabular-nums">
													{data().isCodexMode
														? `Lv ${warp.action.progressionLevel}`
														: `AL ${warp.stats.actionLevel}/100`}
												</span>
											</Show>
										</div>

										<div class="flex flex-wrap gap-1.5">
											<Show when={warp.warpMultiplier}>
												{(wm) => (
													<StatBreakdownPopover
														breakdown={wm()}
														shortLabel={warp.targetLabel}
														displayValue={`×${Number(wm().effectiveValue.toFixed(2))}`}
														isCodexMode={data().isCodexMode}
														tone="purple"
														testId={`chrono-warp-mult-${warp.action.id}`}
													/>
												)}
											</Show>
											<StatBreakdownPopover
												breakdown={warp.stats.duration}
												shortLabel="Time"
												displayValue={formatDuration(warp.stats.durationMs)}
												isCodexMode={data().isCodexMode}
												tone="sky"
											/>
											<StatBreakdownPopover
												breakdown={warp.stats.xp}
												shortLabel="XP"
												displayValue={Math.round(
													warp.stats.xp.effectiveValue,
												).toLocaleString()}
												isCodexMode={data().isCodexMode}
												tone="amber"
											/>
										</div>

										<Show when={warp.action.itemOutputs.length > 0}>
											<div class="flex flex-wrap gap-1.5 border-t border-slate-800/70 pt-2">
												<For each={warp.action.itemOutputs}>
													{(out) => {
														const item = () =>
															catalog.itemById.get(out.itemId);
														const qty = () => ownedQty(out.itemId);
														return (
															<a
																href={`/items/${out.itemId}`}
																data-testid={`chrono-out-${warp.action.id}-${out.itemId}`}
																class="inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-500/8 px-1.5 py-0.5 text-[11px] text-emerald-200 transition hover:border-emerald-400/60"
															>
																<span>
																	{item()?.name ??
																		`Item #${out.itemId}`}
																</span>
																<span class="font-mono text-[10px] text-emerald-300 tabular-nums">
																	×{out.amount}
																	<Show when={out.chance < 1}>
																		{" "}
																		({formatChancePct(out.chance)})
																	</Show>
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
										</Show>
									</div>
								</article>
							);
						}}
					</For>
				</div>
			</section>

			{/* Section 2: 9 Stabilize Actions */}
			<section data-testid="chronomancy-stabilize-section" class="space-y-2.5">
				<h3 class="text-xs font-semibold tracking-wider text-slate-300 uppercase">
					Stabilize Actions ({visibleStabilizes().length}/9)
				</h3>
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
					<For each={visibleStabilizes()}>
						{(stab) => {
							const isLocked = () => !stab.stats.unlocked;
							const highlighted = () =>
								props.highlightedActionId === stab.action.id;
							const crystalItem = () => catalog.itemById.get(881);
							const crystalQty = () => ownedQty(881);
							return (
								<article
									id={`action-card-${stab.action.id}`}
									data-testid={`action-card-${stab.action.id}`}
									data-locked={isLocked() ? "true" : "false"}
									class={[
										"flex flex-col justify-between rounded-xl border bg-[#0d1424]/95 p-3.5",
										highlighted()
											? "border-amber-400/70 ring-1 ring-amber-400/40"
											: "border-slate-800/90",
										isLocked() ? "opacity-65" : "",
									].join(" ")}
								>
									<div class="space-y-2.5">
										<div class="flex items-start justify-between gap-2">
											<div>
												<h4 class="text-sm font-semibold text-slate-100">
													{stab.action.name}
												</h4>
												<div class="mt-1 flex flex-wrap gap-1">
													<For each={stab.targetEraLabels}>
														{(eraLabel) => (
															<span class="rounded border border-amber-400/25 bg-amber-400/8 px-1.5 py-0.25 text-[10px] text-amber-200">
																{eraLabel}
															</span>
														)}
													</For>
												</div>
											</div>
											<Show
												when={!isLocked()}
												fallback={
													<span class="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
														<Icon name="lock" class="h-3 w-3" />
														Locked · Lv {stab.action.progressionLevel}
													</span>
												}
											>
												<span class="shrink-0 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-200 tabular-nums">
													{data().isCodexMode
														? `Lv ${stab.action.progressionLevel}`
														: `AL ${stab.stats.actionLevel}/100`}
												</span>
											</Show>
										</div>

										<div class="flex flex-wrap gap-1.5">
											<StatBreakdownPopover
												breakdown={stab.stabilityPerCompletion}
												shortLabel="Stability"
												displayValue={`+${stab.stabilityPerCompletion.effectiveValue.toLocaleString()}`}
												isCodexMode={data().isCodexMode}
												tone="emerald"
												testId={`chrono-stab-${stab.action.id}`}
											/>
											<StatBreakdownPopover
												breakdown={stab.stats.duration}
												shortLabel="Time"
												displayValue={formatDuration(stab.stats.durationMs)}
												isCodexMode={data().isCodexMode}
												tone="sky"
											/>
											<StatBreakdownPopover
												breakdown={stab.stats.xp}
												shortLabel="XP"
												displayValue={Math.round(
													stab.stats.xp.effectiveValue,
												).toLocaleString()}
												isCodexMode={data().isCodexMode}
												tone="amber"
											/>
										</div>

										<Show when={stab.timeCrystalCost > 0}>
											<div class="flex items-center gap-1.5 border-t border-slate-800/70 pt-2 text-[11px]">
												<span class="text-[10px] font-semibold text-slate-400 uppercase">
													Requires:
												</span>
												<a
													href="/items/881"
													data-testid={`chrono-crystal-${stab.action.id}`}
													class="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-slate-900/80 px-1.5 py-0.5 text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
												>
													<span>
														{crystalItem()?.name ?? "Time Crystal"}
													</span>
													<span class="font-mono text-[10px] text-amber-300 tabular-nums">
														×{stab.timeCrystalCost}
													</span>
													<Show when={crystalQty() !== null}>
														<span class="rounded bg-slate-950 px-1 font-mono text-[10px] text-slate-400 tabular-nums">
															{crystalQty()!.toLocaleString()}
														</span>
													</Show>
												</a>
											</div>
										</Show>
									</div>
								</article>
							);
						}}
					</For>
				</div>
			</section>
		</div>
	);
}
