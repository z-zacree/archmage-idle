import { Tabs } from "@kobalte/core/tabs";
import { createMemo, createSignal, For, Show } from "solid-js";
import { getCatalog } from "../../domain/catalog";
import { SIGILRY_SUBSTRATES } from "../../domain/specializedSkills";
import type { SigilryOutcomeTier, SigilrySubstrate } from "../../domain/types";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";

const OUTCOME_TIER_STYLE: Record<SigilryOutcomeTier, { label: string; cls: string }> = {
	cracked: { label: "Cracked", cls: "border-slate-700 bg-slate-800/80 text-slate-300" },
	inert: { label: "Inert", cls: "border-slate-600/80 bg-slate-800/90 text-slate-200" },
	utility: { label: "Utility", cls: "border-sky-500/35 bg-sky-500/12 text-sky-200" },
	perfect: { label: "Perfect", cls: "border-purple-500/40 bg-purple-500/15 text-purple-200" },
	unique: { label: "Unique", cls: "border-amber-400/50 bg-amber-400/15 text-amber-200" },
};

function formatPct(val: number): string {
	const pct = val * 100;
	if (pct >= 10) return `${Number(pct.toFixed(1))}%`;
	if (pct >= 1) return `${Number(pct.toFixed(2))}%`;
	return `${Number(pct.toFixed(3))}%`;
}

function formatDuration(ms: number): string {
	if (ms < 1000) return `${Math.round(ms)} ms`;
	return `${Number((ms / 1000).toFixed(2))}s`;
}

export function SigilryStation(props: {
	hideLocked: boolean;
	highlightedActionId: number | null;
}) {
	const catalog = getCatalog();
	const session = useSession();
	const [substrate, setSubstrate] = createSignal<SigilrySubstrate>("paper");

	const data = createMemo(() => session.getSigilryData());

	const ownedQty = (itemId: number): number | null => {
		const save = session.activeSave();
		return save ? (save.inventory.get(itemId) ?? 0) : null;
	};

	const visibleShapes = createMemo(() => {
		const sub = substrate();
		const shapes = data().shapes;
		if (!props.hideLocked) return shapes;
		return shapes.filter((g) => g.recipes[sub].stats.unlocked);
	});

	return (
		<div data-testid="sigilry-station" class="space-y-4">
			{/* Substrate Selector + Global Harmonization */}
			<div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-3.5">
				<Tabs
					value={substrate()}
					onChange={(v) => setSubstrate(v as SigilrySubstrate)}
					aria-label="Sigilry Substrate"
				>
					<Tabs.List class="flex flex-wrap gap-1.5">
						<For each={SIGILRY_SUBSTRATES}>
							{(sub) => (
								<Tabs.Trigger
									value={sub.id}
									data-testid={`sigilry-substrate-${sub.id}`}
									class={[
										"cursor-pointer rounded-md border px-3 py-1 text-xs font-medium transition",
										substrate() === sub.id
											? "border-amber-400/50 bg-amber-400/15 text-amber-200"
											: "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-slate-100",
									].join(" ")}
								>
									{sub.label}
								</Tabs.Trigger>
							)}
						</For>
					</Tabs.List>
				</Tabs>

				<div class="flex flex-wrap items-center gap-2">
					<StatBreakdownPopover
						breakdown={data().globalHarmonization}
						shortLabel="Global Harm."
						displayValue={`+${Math.round(data().globalHarmonization.effectiveValue)}`}
						isCodexMode={data().isCodexMode}
						tone="purple"
						testId="sigilry-global-harm"
					/>
				</div>
			</div>

			{/* 5 Shape Cards */}
			<div class="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
				<For each={visibleShapes()}>
					{(shapeGroup) => {
						const recipe = () => shapeGroup.recipes[substrate()];
						const isLocked = () => !recipe().stats.unlocked;
						const highlighted = () =>
							props.highlightedActionId === recipe().action.id;
						const outcomes = () => {
							const list = recipe().outcomes;
							if (!props.hideLocked || data().isCodexMode) return list;
							return list.filter((o) => o.discovered || (o.ownedQty ?? 0) > 0);
						};

						return (
							<article
								id={`action-card-${recipe().action.id}`}
								data-testid={`sigilry-shape-${shapeGroup.shape}`}
								data-action-id={recipe().action.id}
								data-locked={isLocked() ? "true" : "false"}
								class={[
									"flex flex-col justify-between rounded-xl border bg-[#0d1424]/95 p-4 transition",
									highlighted()
										? "border-amber-400/70 ring-1 ring-amber-400/40"
										: "border-slate-800/90 hover:border-slate-700",
									isLocked() ? "opacity-70" : "",
								].join(" ")}
							>
								<div class="space-y-3">
									<div class="flex items-start justify-between gap-2">
										<div>
											<div class="flex flex-wrap items-center gap-2">
												<h3 class="text-sm font-semibold text-slate-100">
													{recipe().action.name}
												</h3>
												<span class="rounded border border-purple-400/30 bg-purple-500/10 px-1.5 py-0.25 font-mono text-[10px] text-purple-200 tabular-nums">
													Difficulty {recipe().difficulty}
												</span>
											</div>
											<p class="mt-0.5 text-[11px] text-slate-400">
												{recipe().action.description}
											</p>
										</div>

										<Show
											when={!isLocked()}
											fallback={
												<span class="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
													<Icon name="lock" class="h-3 w-3" />
													Locked · Lv {recipe().action.progressionLevel}
												</span>
											}
										>
											<span class="shrink-0 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-200 tabular-nums">
												{data().isCodexMode
													? `Lv ${recipe().action.progressionLevel}`
													: `AL ${recipe().stats.actionLevel}/100`}
											</span>
										</Show>
									</div>

									{/* Stat Chips */}
									<div class="flex flex-wrap gap-1.5">
										<StatBreakdownPopover
											breakdown={recipe().harmonization}
											shortLabel="Harm."
											displayValue={`${Math.round(recipe().harmonization.effectiveValue)}/${recipe().difficulty}`}
											isCodexMode={data().isCodexMode}
											tone="purple"
											testId={`sigilry-harm-${shapeGroup.shape}`}
										/>
										<StatBreakdownPopover
											breakdown={recipe().successRate}
											shortLabel="Success"
											displayValue={formatPct(
												recipe().successRate.effectiveValue,
											)}
											isCodexMode={data().isCodexMode}
											tone="emerald"
											testId={`sigilry-success-${shapeGroup.shape}`}
										/>
										<StatBreakdownPopover
											breakdown={recipe().stats.duration}
											shortLabel="Time"
											displayValue={formatDuration(recipe().stats.durationMs)}
											isCodexMode={data().isCodexMode}
											tone="sky"
										/>
										<StatBreakdownPopover
											breakdown={recipe().stats.xp}
											shortLabel="XP"
											displayValue={Math.round(
												recipe().stats.xp.effectiveValue,
											).toLocaleString()}
											isCodexMode={data().isCodexMode}
											tone="amber"
										/>
										<span class="inline-flex items-center rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] text-rose-200 tabular-nums">
											Backfire: {(recipe().backfireStunMs / 1000).toFixed(1)}s
											stun
										</span>
									</div>

									{/* Inputs */}
									<div class="flex flex-wrap items-center gap-1.5 text-[11px]">
										<span class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
											Cost:
										</span>
										<Show when={recipe().goldCost > 0}>
											<span class="rounded border border-amber-400/25 bg-amber-400/8 px-1.5 py-0.5 font-mono text-[10px] text-amber-200 tabular-nums">
												{recipe().goldCost.toLocaleString()}g
											</span>
										</Show>
										<For each={recipe().action.itemInputs}>
											{(inp) => {
												const item = () => catalog.itemById.get(inp.itemId);
												const qty = () => ownedQty(inp.itemId);
												return (
													<a
														href={`/items/${inp.itemId}`}
														class="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-slate-900/80 px-1.5 py-0.5 text-[11px] text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
													>
														<span>
															{item()?.name ?? `Item #${inp.itemId}`}
														</span>
														<span class="font-mono text-[10px] text-amber-300 tabular-nums">
															×{inp.amount}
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

									{/* 5 Possible Outcomes */}
									<div class="border-t border-slate-800/80 pt-2.5">
										<div class="mb-1.5 flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
											<span>Possible Outcomes ({outcomes().length}/5)</span>
											<span>Weight %</span>
										</div>
										<div class="space-y-1">
											<For each={outcomes()}>
												{(o) => {
													const item = () =>
														catalog.itemById.get(o.itemId);
													const style = () => OUTCOME_TIER_STYLE[o.tier];
													return (
														<div
															data-testid={`sigilry-outcome-${recipe().action.id}-${o.itemId}`}
															class="flex items-center justify-between gap-2 rounded-md border border-slate-800/80 bg-slate-950/60 px-2.5 py-1 text-xs"
														>
															<div class="flex min-w-0 items-center gap-2">
																<span
																	class={[
																		"shrink-0 rounded border px-1.5 py-0.25 text-[9px] font-semibold uppercase",
																		style().cls,
																	].join(" ")}
																>
																	{style().label}
																</span>
																<a
																	href={`/items/${o.itemId}`}
																	data-testid={`sigilry-outcome-link-${o.itemId}`}
																	class="truncate font-medium text-slate-200 transition hover:text-amber-200"
																>
																	{item()?.name ??
																		`Item #${o.itemId}`}
																</a>
																<Show when={o.weightBoosted}>
																	<span class="rounded border border-amber-400/35 bg-amber-400/12 px-1 text-[9px] font-semibold text-amber-200">
																		×2 Unowned
																	</span>
																</Show>
															</div>

															<div class="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
																<Show when={o.ownedQty !== null}>
																	<span
																		class={
																			o.ownedQty! > 0
																				? "text-emerald-300"
																				: "text-slate-500"
																		}
																	>
																		{o.ownedQty! > 0
																			? `Owned: ${o.ownedQty}`
																			: "Unowned"}
																	</span>
																</Show>
																<span class="text-sky-200">
																	{formatPct(o.effectiveChance)}
																</span>
															</div>
														</div>
													);
												}}
											</For>
										</div>
									</div>
								</div>
							</article>
						);
					}}
				</For>
			</div>
		</div>
	);
}
