import { Tabs } from "@kobalte/core/tabs";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { getCatalog } from "../../domain/catalog";
import type { AppraisalStudyActionView } from "../../domain/types";
import { evaluateAppraisalData } from "../../domain/skills";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import {
	compressionBadge,
	formatDuration,
	formatInt,
	formatSignedPct,
	getOwnedQty,
} from "./stationFormat";

const IDENTIFY_ACTION_ID = 1101;

export interface AppraisalStationProps {
	hideLocked: boolean;
	highlightedActionId: number | null;
}

export function AppraisalStation(props: AppraisalStationProps) {
	const catalog = getCatalog();
	const session = useSession();
	const data = createMemo(() => session.evaluate(evaluateAppraisalData));
	const [subView, setSubView] = createSignal<"study" | "identify">(
		props.highlightedActionId === IDENTIFY_ACTION_ID ? "identify" : "study",
	);
	const [expandedStudyIds, setExpandedStudyIds] = createSignal<Set<number>>(new Set());
	const [hasInitializedExpand, setHasInitializedExpand] = createSignal(false);
	const [artifactSearch, setArtifactSearch] = createSignal("");

	createEffect(
		() => props.highlightedActionId,
		(highlighted) => {
			if (highlighted === IDENTIFY_ACTION_ID) {
				setSubView("identify");
			} else if (highlighted != null) {
				setSubView("study");
				setExpandedStudyIds((prev) => {
					const next = new Set(prev);
					next.add(highlighted);
					return next;
				});
			}
		},
	);

	createEffect(
		() => data().studyActions[0]?.action.id,
		(firstId) => {
			if (!hasInitializedExpand() && firstId != null) {
				setHasInitializedExpand(true);
				setExpandedStudyIds(new Set([firstId]));
			}
		},
	);

	const visibleStudyActions = createMemo(() => {
		const list = data().studyActions;
		return props.hideLocked ? list.filter((s) => s.stats.unlocked) : list;
	});

	const visibleArtifacts = createMemo(() => {
		const q = artifactSearch().trim().toLowerCase();
		let list = data().artifacts;
		if (props.hideLocked) list = list.filter((a) => a.unlocked);
		if (!q) return list;
		return list.filter((a) => {
			if (a.locationName.toLowerCase().includes(q)) return true;
			const artName = catalog.itemById.get(a.mysteriousArtifactId)?.name.toLowerCase() ?? "";
			if (artName.includes(q)) return true;
			const curioName =
				a.curioId != null ? (catalog.itemById.get(a.curioId)?.name.toLowerCase() ?? "") : "";
			if (curioName.includes(q)) return true;
			return a.uniqueArtifactPool.some((uid) =>
				(catalog.itemById.get(uid)?.name.toLowerCase() ?? "").includes(q),
			);
		});
	});

	const toggleStudyExpand = (actionId: number) => {
		setExpandedStudyIds((prev) => {
			const next = new Set(prev);
			if (next.has(actionId)) next.delete(actionId);
			else next.add(actionId);
			return next;
		});
	};

	const ownedQty = (itemId: number): number | null => getOwnedQty(session.activeSave(), itemId);

	return (
		<div class="space-y-4" data-testid="appraisal-station">
			<Tabs
				value={subView()}
				onChange={(v) => setSubView(v === "identify" ? "identify" : "study")}
				class="space-y-4"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<Tabs.List class="inline-flex rounded-lg border border-slate-800/90 bg-slate-950/90 p-1">
						<Tabs.Trigger
							value="study"
							data-testid="appraisal-tab-study"
							class="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-100 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none data-[selected]:bg-amber-500/15 data-[selected]:text-amber-200"
						>
							Study ({data().studyActions.length})
						</Tabs.Trigger>
						<Tabs.Trigger
							value="identify"
							data-testid="appraisal-tab-identify"
							class="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-100 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none data-[selected]:bg-amber-500/15 data-[selected]:text-amber-200"
						>
							Identify ({data().artifacts.length})
						</Tabs.Trigger>
					</Tabs.List>

					<div class="flex flex-wrap items-center gap-2 text-xs text-slate-400">
						<span class="rounded-md border border-slate-800 bg-slate-950/80 px-2.5 py-1 font-mono tabular-nums">
							2nd Outcome Threshold:{" "}
							<strong class="text-amber-300">+{data().secondOutcomeThreshold} Lv</strong>
						</span>
						<Show when={data().curioStudyXpBonus.factors.length > 0}>
							<StatBreakdownPopover
								shortLabel="Curio Study XP"
								displayValue={`×${Number(data().curioStudyXpBonus.effectiveValue.toFixed(2))}`}
								breakdown={data().curioStudyXpBonus}
								isCodexMode={data().isCodexMode}
								testId="appraisal-curio-study-xp"
							/>
						</Show>
						<Show when={data().sagesMonocleActive}>
							<span
								data-testid="appraisal-sages-monocle-badge"
								class="rounded-md border border-purple-500/35 bg-purple-500/10 px-2 py-1 font-mono text-[11px] text-purple-200"
							>
								Sage&apos;s Monocle ({formatSignedPct(data().sagesMonocleXpBonus)} Curio XP)
							</span>
						</Show>
						<Show when={data().relicOfPreservationActive}>
							<span
								data-testid="appraisal-relic-preservation-badge"
								class="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 font-mono text-[11px] text-emerald-200"
							>
								Relic of Preservation (
								{formatSignedPct(data().relicOfPreservationXpBonus)} XP when preserved)
							</span>
						</Show>
					</div>
				</div>

				{/* Study Tab */}
				<Tabs.Content value="study" class="space-y-3" data-testid="appraisal-study-view">
					<Show
						when={visibleStudyActions().length > 0}
						fallback={
							<div
								data-testid="appraisal-study-empty"
								class="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-6 text-center text-xs text-slate-400"
							>
								No Study Actions match the current filter. Turn off &ldquo;Hide Locked&rdquo;
								to inspect all {data().studyActions.length} Study Actions.
							</div>
						}
					>
						<div class="grid grid-cols-1 gap-3 xl:grid-cols-2">
							<For each={visibleStudyActions()}>
								{(entry) => (
									<StudyActionCard
										entry={entry}
										expanded={expandedStudyIds().has(entry.action.id)}
										highlighted={props.highlightedActionId === entry.action.id}
										isCodexMode={data().isCodexMode}
										onToggleExpand={() => toggleStudyExpand(entry.action.id)}
										ownedQty={ownedQty}
									/>
								)}
							</For>
						</div>
					</Show>
				</Tabs.Content>

				{/* Identify Tab */}
				<Tabs.Content value="identify" class="space-y-4" data-testid="appraisal-identify-view">
					{/* Identify Action Header */}
					<section class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4">
						<div class="flex flex-wrap items-center justify-between gap-2">
							<div>
								<h3 class="text-sm font-semibold text-slate-100">
									{data().identifyAction.name}
								</h3>
								<p class="mt-0.5 text-xs text-slate-400">
									Consumes 1 Mysterious Artifact from Scavenging to uncover a Location
									Curio or Unique Artifact (no Echo or Resource Preservation).
								</p>
							</div>
							<div class="flex flex-wrap gap-1.5">
								<StatBreakdownPopover
									shortLabel="Time"
									displayValue={formatDuration(data().identifyStats.durationMs)}
									badge={compressionBadge(data().identifyStats.compression)}
									breakdown={data().identifyStats.duration}
									isCodexMode={data().isCodexMode}
									testId="appraisal-identify-time"
								/>
								<StatBreakdownPopover
									shortLabel="XP"
									displayValue={formatInt(data().identifyStats.xp.effectiveValue)}
									breakdown={data().identifyStats.xp}
									isCodexMode={data().isCodexMode}
									testId="appraisal-identify-xp"
								/>
							</div>
						</div>

						<div class="relative mt-3">
							<span
								aria-hidden="true"
								class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500"
							>
								<Icon name="search" class="h-4 w-4" />
							</span>
							<input
								type="search"
								aria-label="Search Mysterious Artifacts, Locations, Curios, or Unique Artifacts"
								data-testid="appraisal-artifact-search"
								placeholder="Search by Location, Mysterious Artifact, Curio, or Unique Artifact..."
								value={artifactSearch()}
								onInput={(e) => setArtifactSearch(e.currentTarget.value)}
								class="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 py-1.5 pr-3 pl-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400/60 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none"
							/>
						</div>
					</section>

					{/* Mysterious Artifacts Grid */}
					<Show
						when={visibleArtifacts().length > 0}
						fallback={
							<div
								data-testid="appraisal-identify-empty"
								class="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-6 text-center text-xs text-slate-400"
							>
								No Mysterious Artifacts match your current search or filter.
							</div>
						}
					>
						<div class="grid grid-cols-1 gap-3 xl:grid-cols-2">
							<For each={visibleArtifacts()}>
								{(art) => {
									const artItem = () =>
										catalog.itemById.get(art.mysteriousArtifactId);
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
															data-testid={`appraisal-loc-link-${art.locationId}`}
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
												<Show when={art.curioId}>
													{(curioId) => {
														const curioItem = () =>
															catalog.itemById.get(curioId());
														return (
															<div class="flex flex-wrap items-center gap-1.5">
																<span class="text-[10px] font-semibold text-slate-400 uppercase">
																	Curio:
																</span>
																<a
																	href={`/items/${curioId()}`}
																	data-testid={`appraisal-curio-link-${curioId()}`}
																	class="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-sky-200 transition hover:border-sky-400/60"
																>
																	{curioItem()?.name ??
																		`Item #${curioId()}`}
																</a>
															</div>
														);
													}}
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
					</Show>
				</Tabs.Content>
			</Tabs>
		</div>
	);
}

interface StudyActionCardProps {
	entry: AppraisalStudyActionView;
	expanded: boolean;
	highlighted: boolean;
	isCodexMode: boolean;
	onToggleExpand: () => void;
	ownedQty: (itemId: number) => number | null;
}

function StudyActionCard(props: StudyActionCardProps) {
	const catalog = getCatalog();

	return (
		<article
			data-testid={`appraisal-study-${props.entry.action.id}`}
			data-locked={props.entry.stats.unlocked ? "false" : "true"}
			class={[
				"rounded-xl border bg-[#0d1424]/95 p-4 transition",
				props.highlighted
					? "border-amber-400/80 ring-2 ring-amber-400/25"
					: props.entry.stats.unlocked
						? "border-slate-800/90"
						: "border-slate-800/60 opacity-65",
			].join(" ")}
		>
			<div class="flex items-start justify-between gap-2">
				<div>
					<div class="flex flex-wrap items-center gap-2">
						<h3 class="text-sm font-semibold text-slate-100">
							{props.entry.action.name}
						</h3>
						<Show when={props.entry.isCurioStudy}>
							<span class="rounded border border-purple-500/35 bg-purple-500/10 px-1.5 py-0.5 text-[10px] text-purple-200">
								Curio Study
							</span>
						</Show>
						<Show when={!props.entry.stats.unlocked}>
							<span class="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-400">
								<Icon name="lock" class="h-2.5 w-2.5" />
								Locked
							</span>
						</Show>
					</div>
					<p class="mt-0.5 text-[11px] text-slate-400">
						Req Lv {props.entry.action.progressionLevel} ·{" "}
						{props.entry.candidateItemIds.length} eligible items
					</p>
				</div>
				<Show when={!props.isCodexMode}>
					<span class="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200 tabular-nums">
						AL {props.entry.stats.actionLevel}
					</span>
				</Show>
			</div>

			<div class="mt-3 flex flex-wrap gap-1.5">
				<StatBreakdownPopover
					shortLabel="Time"
					displayValue={formatDuration(props.entry.stats.durationMs)}
					badge={compressionBadge(props.entry.stats.compression)}
					breakdown={props.entry.stats.duration}
					isCodexMode={props.isCodexMode}
					testId={`study-time-${props.entry.action.id}`}
				/>
				<StatBreakdownPopover
					shortLabel="XP"
					displayValue={formatInt(props.entry.stats.xp.effectiveValue)}
					breakdown={props.entry.stats.xp}
					isCodexMode={props.isCodexMode}
					testId={`study-xp-${props.entry.action.id}`}
				/>
				<StatBreakdownPopover
					shortLabel="Preserve"
					displayValue={`${Number((props.entry.stats.preserve.effectiveValue * 100).toFixed(1))}%`}
					breakdown={props.entry.stats.preserve}
					isCodexMode={props.isCodexMode}
					testId={`study-preserve-${props.entry.action.id}`}
				/>
				<StatBreakdownPopover
					shortLabel="Echo"
					displayValue={`${Number((props.entry.stats.echo.effectiveValue * 100).toFixed(1))}%`}
					breakdown={props.entry.stats.echo}
					isCodexMode={props.isCodexMode}
					testId={`study-echo-${props.entry.action.id}`}
				/>
			</div>

			<div class="mt-3 border-t border-slate-800/70 pt-2">
				<button
					type="button"
					aria-expanded={props.expanded ? "true" : "false"}
					data-testid={`study-toggle-${props.entry.action.id}`}
					onClick={() => props.onToggleExpand()}
					class="flex w-full cursor-pointer items-center justify-between rounded text-[11px] font-medium text-slate-300 transition hover:text-amber-200 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none"
				>
					<span>Eligible Study Items ({props.entry.candidateItemIds.length})</span>
					<span aria-hidden="true" class="font-mono text-xs">
						{props.expanded ? "−" : "+"}
					</span>
				</button>

				<Show when={props.expanded}>
					<div class="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pr-1">
						<For each={props.entry.candidateItemIds}>
							{(itemId) => {
								const item = () => catalog.itemById.get(itemId);
								const qty = () => props.ownedQty(itemId);
								return (
									<a
										href={`/items/${itemId}`}
										data-testid={`study-item-${props.entry.action.id}-${itemId}`}
										class="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 text-[11px] text-slate-200 transition hover:border-amber-400/60 hover:text-amber-200"
									>
										<span>{item()?.name ?? `Item #${itemId}`}</span>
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
}
