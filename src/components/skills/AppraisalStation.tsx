import { Tabs } from "@kobalte/core/tabs";
import { createMemo, createSignal, For, Show } from "solid-js";
import { getCatalog } from "../../domain/catalog";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import { formatDuration } from "./stationFormat";

export function AppraisalStation(props: {
	hideLocked: boolean;
	highlightedActionId: number | null;
}) {
	const catalog = getCatalog();
	const session = useSession();
	const [subView, setSubView] = createSignal<"study" | "identify">("study");
	const [expandedStudyIds, setExpandedStudyIds] = createSignal<Set<number>>(new Set([1100]));
	const [artifactSearch, setArtifactSearch] = createSignal("");

	const data = createMemo(() => session.getAppraisalData());

	const ownedQty = (itemId: number): number | null => {
		const save = session.activeSave();
		return save ? (save.inventory.get(itemId) ?? 0) : null;
	};

	const toggleExpanded = (id: number) => {
		setExpandedStudyIds((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	};

	const visibleStudyActions = createMemo(() => {
		const list = data().studyActions;
		return props.hideLocked ? list.filter((a) => a.stats.unlocked) : list;
	});

	const visibleArtifacts = createMemo(() => {
		const q = artifactSearch().trim().toLowerCase();
		return data().artifacts.filter((art) => {
			if (props.hideLocked && !art.unlocked) return false;
			if (!q) return true;
			if (art.locationName.toLowerCase().includes(q)) return true;
			const artName = catalog.itemById.get(art.mysteriousArtifactId)?.name.toLowerCase() ?? "";
			if (artName.includes(q)) return true;
			if (art.curioId != null) {
				const curioName = catalog.itemById.get(art.curioId)?.name.toLowerCase() ?? "";
				if (curioName.includes(q)) return true;
			}
			return art.uniqueArtifactPool.some((id) =>
				(catalog.itemById.get(id)?.name.toLowerCase() ?? "").includes(q),
			);
		});
	});

	return (
		<div data-testid="appraisal-station" class="space-y-4">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<Tabs
					value={subView()}
					onChange={(v) => setSubView(v as "study" | "identify")}
					aria-label="Appraisal Modes"
				>
					<Tabs.List class="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/80 p-1">
						<Tabs.Trigger
							value="study"
							data-testid="appraisal-tab-study"
							class={[
								"cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition",
								subView() === "study"
									? "bg-amber-400/15 text-amber-200"
									: "text-slate-400 hover:text-slate-200",
							].join(" ")}
						>
							Study Items ({data().studyActions.length})
						</Tabs.Trigger>
						<Tabs.Trigger
							value="identify"
							data-testid="appraisal-tab-identify"
							class={[
								"cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition",
								subView() === "identify"
									? "bg-amber-400/15 text-amber-200"
									: "text-slate-400 hover:text-slate-200",
							].join(" ")}
						>
							Identify Artifacts ({data().artifacts.length})
						</Tabs.Trigger>
					</Tabs.List>
				</Tabs>

				<div class="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-300 tabular-nums">
					<span class="rounded-md border border-slate-800 bg-slate-900/80 px-2 py-1">
						2nd Outcome Overlevel: +{data().secondOutcomeThreshold} Lv
					</span>
				</div>
			</div>

			<Show
				when={subView() === "study"}
				fallback={
					<div data-testid="appraisal-identify-view" class="space-y-4">
						{/* Identify Artifact Action Header */}
						<section class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4">
							<div class="flex flex-wrap items-start justify-between gap-3">
								<div>
									<h3 class="text-sm font-semibold text-slate-100">
										{data().identifyAction.name}
									</h3>
									<p class="mt-0.5 text-xs text-slate-400">
										Consumes 1 Mysterious Artifact (no Echo or Preservation) to
										produce either a Location Curio or one of the Location's
										Unique Artifacts.
									</p>
								</div>
								<div class="flex flex-wrap gap-1.5">
									<StatBreakdownPopover
										breakdown={data().identifyStats.duration}
										shortLabel="Time"
										displayValue={formatDuration(
											data().identifyStats.durationMs,
										)}
										isCodexMode={data().isCodexMode}
										tone="sky"
										testId="appraisal-identify-time"
									/>
									<StatBreakdownPopover
										breakdown={data().identifyStats.xp}
										shortLabel="XP"
										displayValue={Math.round(
											data().identifyStats.xp.effectiveValue,
										).toLocaleString()}
										isCodexMode={data().isCodexMode}
										tone="amber"
										testId="appraisal-identify-xp"
									/>
								</div>
							</div>

							<div class="relative mt-3">
								<span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">
									<Icon name="search" class="h-4 w-4" />
								</span>
								<input
									type="search"
									data-testid="appraisal-artifact-search"
									placeholder="Search by Location, Mysterious Artifact, Curio, or Unique Artifact..."
									value={artifactSearch()}
									onInput={(e) => setArtifactSearch(e.currentTarget.value)}
									class="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 py-1.5 pr-3 pl-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
								/>
							</div>
						</section>

						{/* Mysterious Artifacts Grid */}
						<div class="grid grid-cols-1 gap-3 xl:grid-cols-2">
							<For each={visibleArtifacts()}>
								{(art) => {
									const artItem = () =>
										catalog.itemById.get(art.mysteriousArtifactId);
									const curioItem = () =>
										art.curioId != null
											? catalog.itemById.get(art.curioId)
											: undefined;
									return (
										<article
											data-testid={`appraisal-artifact-${art.locationId}`}
											data-locked={art.unlocked ? "false" : "true"}
											class={[
												"rounded-xl border bg-[#0d1424]/95 p-3.5",
												art.unlocked
													? "border-slate-800/90"
													: "border-slate-800/60 opacity-65",
											].join(" ")}
										>
											<div class="flex items-start justify-between gap-2">
												<div class="min-w-0">
													<a
														href={`/items/${art.mysteriousArtifactId}`}
														data-testid={`appraisal-artifact-link-${art.mysteriousArtifactId}`}
														class="truncate text-sm font-semibold text-amber-200 hover:underline"
													>
														{artItem()?.name ??
															`Artifact #${art.mysteriousArtifactId}`}
													</a>
													<div class="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
														<a
															href={`/locations?loc=${art.locationId}`}
															class="hover:text-sky-300 hover:underline"
														>
															{art.locationName}
														</a>
														<Show when={art.ownedArtifactQty !== null}>
															<span class="font-mono text-emerald-300 tabular-nums">
																Owned: {art.ownedArtifactQty}
															</span>
														</Show>
													</div>
												</div>

												<span
													class={[
														"inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] tabular-nums",
														art.unlocked
															? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
															: "border-slate-700 bg-slate-900 text-slate-400",
													].join(" ")}
												>
													<Show when={!art.unlocked}>
														<Icon name="lock" class="h-2.5 w-2.5" />
														Locked ·{" "}
													</Show>
													Appraisal Lv {art.artifactLevel}
												</span>
											</div>

											<div class="mt-2.5 space-y-1.5 border-t border-slate-800/70 pt-2 text-[11px]">
												<Show when={art.curioId != null}>
													<div class="flex flex-wrap items-center gap-1.5">
														<span class="text-[10px] font-semibold text-slate-400 uppercase">
															Curio:
														</span>
														<a
															href={`/items/${art.curioId!}`}
															data-testid={`appraisal-curio-link-${art.curioId!}`}
															class="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-sky-200 transition hover:border-sky-400/60"
														>
															{curioItem()?.name ??
																`Item #${art.curioId}`}
														</a>
													</div>
												</Show>

												<Show when={art.uniqueArtifactPool.length > 0}>
													<div class="flex flex-wrap items-center gap-1.5">
														<span class="text-[10px] font-semibold text-slate-400 uppercase">
															Unique Pool:
														</span>
														<For each={art.uniqueArtifactPool}>
															{(uid) => {
																const uItem = () =>
																	catalog.itemById.get(uid);
																const qty = () => ownedQty(uid);
																return (
																	<a
																		href={`/items/${uid}`}
																		data-testid={`appraisal-unique-link-${uid}`}
																		class="inline-flex items-center gap-1 rounded border border-purple-400/35 bg-purple-500/12 px-1.5 py-0.5 text-purple-200 transition hover:border-purple-300/60"
																	>
																		<span>
																			{uItem()?.name ??
																				`Item #${uid}`}
																		</span>
																		<Show when={qty() !== null}>
																			<span class="rounded bg-slate-950 px-1 font-mono text-[10px] text-slate-400 tabular-nums">
																				{qty()}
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
					</div>
				}
			>
				{/* 11 Study Actions */}
				<div
					data-testid="appraisal-study-view"
					class="grid grid-cols-1 gap-3 xl:grid-cols-2"
				>
					<For each={visibleStudyActions()}>
						{(entry) => {
							const isLocked = () => !entry.stats.unlocked;
							const expanded = () => expandedStudyIds().has(entry.action.id);
							const highlighted = () =>
								props.highlightedActionId === entry.action.id;
							return (
								<article
									id={`action-card-${entry.action.id}`}
									data-testid={`action-card-${entry.action.id}`}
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
												breakdown={entry.stats.duration}
												shortLabel="Time"
												displayValue={formatDuration(
													entry.stats.durationMs,
												)}
												isCodexMode={data().isCodexMode}
												tone="sky"
												testId={`stat-time-${entry.action.id}`}
											/>
											<StatBreakdownPopover
												breakdown={entry.stats.xp}
												shortLabel="XP"
												displayValue={Math.round(
													entry.stats.xp.effectiveValue,
												).toLocaleString()}
												isCodexMode={data().isCodexMode}
												tone="amber"
												testId={`stat-xp-${entry.action.id}`}
											/>
											<StatBreakdownPopover
												breakdown={entry.stats.preserve}
												shortLabel="Preserve"
												displayValue={`${Number((entry.stats.preserve.effectiveValue * 100).toFixed(1))}%`}
												isCodexMode={data().isCodexMode}
												tone="emerald"
											/>
										</div>

										<div class="border-t border-slate-800/70 pt-2">
											<button
												type="button"
												onClick={() => toggleExpanded(entry.action.id)}
												class="flex w-full items-center justify-between text-[11px] font-medium text-slate-300 hover:text-amber-200"
											>
												<span>
													Eligible Study Items (
													{entry.candidateItemIds.length})
												</span>
												<span>{expanded() ? "▾" : "▸"}</span>
											</button>
											<Show when={expanded()}>
												<div class="mt-2 flex max-h-36 flex-wrap gap-1 overflow-y-auto pr-1">
													<For each={entry.candidateItemIds}>
														{(itemId) => {
															const item = () =>
																catalog.itemById.get(itemId);
															const qty = () => ownedQty(itemId);
															return (
																<a
																	href={`/items/${itemId}`}
																	data-testid={`study-item-${entry.action.id}-${itemId}`}
																	class="inline-flex items-center gap-1 rounded border border-slate-800 bg-slate-950/70 px-1.5 py-0.5 text-[10px] text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
																>
																	<span>
																		{item()?.name ??
																			`Item #${itemId}`}
																	</span>
																	<Show when={qty() !== null}>
																		<span class="font-mono text-slate-500 tabular-nums">
																			({qty()})
																		</span>
																	</Show>
																</a>
															);
														}}
													</For>
												</div>
											</Show>
										</div>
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
