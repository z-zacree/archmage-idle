import { useParams } from "@solidjs/router";
import { createMemo, createSignal, Errored, For, lazy, Loading, Show } from "solid-js";
import { Icon } from "../components/Icons";
import { ItemEffectsPanel } from "../components/items/ItemEffectsPanel";
import { StatBreakdownPopover } from "../components/StatBreakdownPopover";
import { GoldAmount } from "../components/ui/GoldAmount";

const AcquisitionGraphCanvas = lazy(() => import("../components/items/AcquisitionGraphCanvas"), {
	export: "AcquisitionGraphCanvas",
});
import {
	type AcquisitionViewMode,
	readAcquisitionViewMode,
	writeAcquisitionViewMode,
} from "../domain/acquisitionGraph";
import {
	type DescribedAcquisitionSource,
	describeAcquisitionSource,
	evaluateItemSellValue,
	formatRawItemCategory,
	isItemDiscovered,
} from "../domain/itemsDirectory";
import type { UsedInConsumer } from "../domain/types";
import { useSession } from "../state/sessionContext";
import { capitalize, formatGold } from "../ui/format";
import { getRarityTheme } from "../ui/themes";

const CONSUMER_KIND_META: Record<UsedInConsumer["kind"], { label: string; badgeClass: string }> = {
	action: {
		label: "Action",
		badgeClass: "border-indigo-400/35 bg-indigo-500/12 text-indigo-200",
	},
	aspect: {
		label: "Aspect",
		badgeClass: "border-amber-400/40 bg-amber-400/12 text-amber-200",
	},
	transform: {
		label: "Transform",
		badgeClass: "border-purple-400/35 bg-purple-500/12 text-purple-200",
	},
	spirit: {
		label: "Spirit",
		badgeClass: "border-cyan-400/35 bg-cyan-500/12 text-cyan-200",
	},
	appraisal_identify: {
		label: "Appraisal",
		badgeClass: "border-sky-400/35 bg-sky-500/12 text-sky-200",
	},
	diplomacy: {
		label: "Diplomacy",
		badgeClass: "border-emerald-400/35 bg-emerald-500/12 text-emerald-200",
	},
};

function AcquisitionSourceRow(props: { source: DescribedAcquisitionSource }) {
	const inner = (interactive: boolean) => (
		<>
			<div class="flex min-w-0 items-center gap-2">
				<span
					class={[
						"shrink-0 rounded border border-slate-700 bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-semibold",
						interactive ? "text-amber-200/90" : "text-slate-300",
					]}
				>
					{props.source.badge}
				</span>
				<span
					class={[
						"truncate font-medium text-slate-100",
						interactive ? "group-hover:text-amber-100" : "",
					]}
				>
					{props.source.label}
				</span>
			</div>
			<div class="flex shrink-0 items-center gap-1.5">
				<span class="font-mono text-[11px] text-slate-400 tabular-nums">
					{props.source.detail}
				</span>
				<Show when={interactive}>
					<Icon
						name="chevronRight"
						class="h-3.5 w-3.5 text-slate-500 group-hover:text-amber-300"
					/>
				</Show>
			</div>
		</>
	);

	return (
		<Show
			when={props.source.route}
			fallback={
				<div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-slate-800/90 bg-slate-900/50 px-3 py-2 text-xs sm:flex-nowrap">
					{inner(false)}
				</div>
			}
		>
			{(route) => (
				<a
					href={route()}
					class="group flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-slate-800/90 bg-slate-900/55 px-3 py-2 text-xs transition hover:border-amber-400/40 hover:bg-slate-800/70 sm:flex-nowrap"
				>
					{inner(true)}
				</a>
			)}
		</Show>
	);
}

export function ItemDetailView() {
	const params = useParams<{ id: string }>();
	const session = useSession();
	const catalog = session.catalog;

	const itemId = createMemo(() => {
		const raw = params.id?.trim() ?? "";
		return /^\d+$/.test(raw) ? Number(raw) : NaN;
	});

	const item = createMemo(() => {
		const id = itemId();
		return Number.isFinite(id) ? catalog.itemById.get(id) : undefined;
	});

	const describedSources = createMemo(() => {
		const cur = item();
		return cur ? cur.acquisitionSources.map((src) => describeAcquisitionSource(src, catalog)) : [];
	});

	const usedInConsumers = createMemo(() => {
		const cur = item();
		return cur ? (catalog.usedInByItemId.get(cur.id) ?? []) : [];
	});

	const ownedQty = createMemo(() => {
		const cur = item();
		return cur ? (session.ownedQty(cur.id) ?? 0) : 0;
	});

	const discovered = createMemo(() => {
		const cur = item();
		return cur ? isItemDiscovered(cur.id, session.activeSave()) : false;
	});

	const isSaveOne = createMemo(() => {
		const cur = item();
		const save = session.activeSave();
		return Boolean(cur && save && save.saveOneItems.has(cur.id));
	});

	const sellValueBreakdown = createMemo(() => {
		const cur = item();
		return cur ? evaluateItemSellValue(catalog, session.activeSave(), cur) : null;
	});

	const browserStorage = (() => {
		try {
			return typeof window !== "undefined" ? window.localStorage : null;
		} catch {
			return null;
		}
	})();
	const [viewMode, setViewMode] = createSignal<AcquisitionViewMode>(
		readAcquisitionViewMode(browserStorage),
	);

	const handleSetViewMode = (mode: AcquisitionViewMode) => {
		setViewMode(mode);
		writeAcquisitionViewMode(browserStorage, mode);
	};

	return (
		<Show
			when={item()}
			fallback={
				<section
					data-testid="item-not-found"
					class="rounded-xl border border-slate-800 bg-[#0d1422]/95 p-8 text-center shadow-lg"
				>
					<div class="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-rose-500/35 bg-rose-500/10 text-rose-300">
						<Icon name="warning" class="h-5 w-5" />
					</div>
					<h1 class="mt-3 font-display text-lg font-bold text-slate-100">
						Item Not Found
					</h1>
					<p class="mt-1 text-xs text-slate-400">
						No item with ID <code class="font-mono text-amber-200">{params.id}</code>{" "}
						exists in Catalog v{catalog.version}.
					</p>
					<div class="mt-4">
						<a
							href="/items"
							class="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/15 px-3.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
						>
							<span>← Back to Items Codex</span>
						</a>
					</div>
				</section>
			}
		>
			{(currentItem) => (
				<div class="space-y-4">
					{/* Breadcrumb & Metadata Header */}
					<section class="rounded-xl border border-slate-800 bg-linear-to-br from-[#11192b] via-[#0d1424] to-[#0a0f1c] p-4 shadow-lg sm:p-5">
						<nav
							aria-label="Breadcrumb"
							class="flex flex-wrap items-center gap-1.5 text-xs text-slate-400"
						>
							<a href="/items" class="font-medium text-amber-300 hover:underline">
								Items
							</a>
							<Icon name="chevronRight" class="h-3.5 w-3.5 text-slate-600" />
							<span class="truncate text-slate-200">{currentItem().name}</span>
							<span class="font-mono text-[11px] text-slate-500 tabular-nums">
								#{currentItem().id}
							</span>
						</nav>

						<div class="mt-3 flex flex-wrap items-start justify-between gap-4">
							<div class="min-w-0 flex-1 space-y-2">
								<div class="flex flex-wrap items-center gap-2">
									<h1 class="font-display text-xl font-bold tracking-wide text-slate-50 sm:text-2xl">
										{currentItem().name}
									</h1>
									<span
										class={[
											"rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase",
											getRarityTheme(currentItem().rarity).badge,
										]}
									>
										{capitalize(currentItem().rarity)}
									</span>
									<span class="rounded-md border border-slate-700/80 bg-slate-900/80 px-2 py-0.5 text-[11px] font-medium text-slate-300">
										{formatRawItemCategory(currentItem().category)}
									</span>
									<Show when={!currentItem().stackable}>
										<span class="rounded-md border border-slate-700/70 bg-slate-900/60 px-2 py-0.5 text-[11px] text-slate-400">
											Unique
										</span>
									</Show>
									<Show when={currentItem().tier != null}>
										<span class="rounded-md border border-indigo-400/35 bg-indigo-500/10 px-2 py-0.5 font-mono text-[11px] text-indigo-200 tabular-nums">
											Tier {currentItem().tier}
										</span>
									</Show>
									<Show when={currentItem().isLegacy}>
										<span class="rounded-md border border-rose-500/45 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-200">
											Legacy Item
										</span>
									</Show>
								</div>

								<p class="max-w-3xl text-xs leading-relaxed text-slate-300 sm:text-sm">
									{currentItem().description}
								</p>
							</div>

							{/* Sell Value & Save State */}
							<div class="flex flex-wrap items-center gap-2.5 sm:justify-end">
								<div class="rounded-lg border border-slate-800 bg-[#0b101d]/90 px-3 py-2">
									<div class="text-[10px] tracking-wider text-slate-400 uppercase">
										Sell Value
									</div>
									<div class="mt-0.5 flex items-center gap-2 font-mono text-sm font-semibold text-amber-300">
										<Show
											when={
												session.activeSave() !== null &&
												sellValueBreakdown() &&
												sellValueBreakdown()!.factors.length > 0
													? sellValueBreakdown()
													: null
											}
											fallback={
												<GoldAmount
													amount={
														sellValueBreakdown()?.effectiveValue ??
														currentItem().sellValue
													}
													iconClass="h-3.5 w-3.5 shrink-0"
												/>
											}
										>
											{(bd) => (
												<>
													<StatBreakdownPopover
														testId="item-detail-sell-value"
														shortLabel="Gold"
														displayValue={formatGold(
															bd().effectiveValue,
														)}
														breakdown={bd()}
														isCodexMode={false}
														tone="amber"
													/>
													<Show
														when={
															Math.abs(
																bd().effectiveValue -
																	currentItem().sellValue,
															) > 1e-6
														}
													>
														<GoldAmount
															amount={currentItem().sellValue}
															class="text-[11px] font-normal text-slate-500 line-through"
															iconClass="h-3 w-3 shrink-0"
														/>
													</Show>
												</>
											)}
										</Show>
									</div>
								</div>

								<Show when={session.activeSave() !== null}>
									<div class="rounded-lg border border-slate-800 bg-[#0b101d]/90 px-3 py-2">
										<div class="text-[10px] tracking-wider text-slate-400 uppercase">
											Inventory
										</div>
										<div class="mt-0.5 flex items-center gap-2">
											<span
												class={[
													"font-mono text-sm font-semibold tabular-nums",
													ownedQty() > 0
														? "text-emerald-300"
														: "text-slate-400",
												]}
											>
												Owned: {ownedQty().toLocaleString()}
											</span>
											<Show when={ownedQty() === 0 || !discovered()}>
												<span
													class={[
														"rounded px-1.5 py-0.5 text-[10px] font-semibold",
														discovered()
															? "border border-sky-500/35 bg-sky-500/12 text-sky-300"
															: "border border-slate-800 bg-slate-900 text-slate-500",
													]}
												>
													{discovered() ? "Discovered" : "Undiscovered"}
												</span>
											</Show>
											<Show when={isSaveOne()}>
												<span class="rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
													Save-One
												</span>
											</Show>
										</div>
									</div>
								</Show>
							</div>
						</div>
					</section>

					{/* Specialized Mechanical Effect Cards */}
					<ItemEffectsPanel itemId={currentItem().id} />

					{/* Acquisition Graph (Full-Width) or List + Used In (7/5 Split) */}
					<div
						class={[
							"grid grid-cols-1 gap-4",
							viewMode() === "list" ? "lg:grid-cols-12" : "",
						]}
					>
						<section
							data-testid="acquisition-graph-slot"
							data-view-mode={viewMode()}
							class={[
								"rounded-xl border border-slate-800 bg-[#0c1220]/95 p-4",
								viewMode() === "list" ? "lg:col-span-7" : "w-full",
							]}
						>
							<div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
								<div class="flex items-center gap-2">
									<h2 class="text-xs font-semibold tracking-wider text-slate-200 uppercase">
										Acquisition Graph
									</h2>
									<span class="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
										{describedSources().length} Sources
									</span>
									<Show when={viewMode() === "graph"}>
										<span class="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
											{usedInConsumers().length} Uses
										</span>
									</Show>
								</div>

								{/* Persisted Graph | List Toggle */}
								<div class="inline-flex items-center rounded-lg border border-slate-800 bg-slate-950/80 p-0.5">
									<button
										type="button"
										data-testid="acquisition-mode-graph"
										aria-pressed={viewMode() === "graph" ? "true" : "false"}
										onClick={() => handleSetViewMode("graph")}
										class={[
											"inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition",
											viewMode() === "graph"
												? "bg-amber-400/15 text-amber-200 shadow-xs"
												: "text-slate-400 hover:text-slate-200",
										]}
									>
										<Icon name="graph" class="h-3.5 w-3.5" />
										<span>Graph</span>
									</button>
									<button
										type="button"
										data-testid="acquisition-mode-list"
										aria-pressed={viewMode() === "list" ? "true" : "false"}
										onClick={() => handleSetViewMode("list")}
										class={[
											"inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition",
											viewMode() === "list"
												? "bg-amber-400/15 text-amber-200 shadow-xs"
												: "text-slate-400 hover:text-slate-200",
										]}
									>
										<Icon name="list" class="h-3.5 w-3.5" />
										<span>List</span>
									</button>
								</div>
							</div>

							<Show
								when={viewMode() === "graph"}
								fallback={
									<Show
										when={describedSources().length > 0}
										fallback={
											<div class="mt-3 rounded-lg border border-slate-800/80 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
												No active upstream acquisition path in Catalog v
												{catalog.version}.
											</div>
										}
									>
										<div class="mt-3 space-y-2">
											<For each={describedSources()}>
												{(src) => <AcquisitionSourceRow source={src} />}
											</For>
										</div>
									</Show>
								}
							>
								<Show
									when={
										describedSources().length > 0 ||
										usedInConsumers().length > 0
									}
									fallback={
										<div class="mt-3 rounded-lg border border-slate-800/80 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
											No active acquisition sources or downstream uses in
											Catalog v{catalog.version}.
										</div>
									}
								>
									<Errored
										fallback={(err, reset) => (
											<div
												data-testid="acquisition-graph-error"
												class="mt-3 flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-800 bg-[#080d18] p-8 text-center"
											>
												<Icon name="warning" class="h-6 w-6 text-amber-300" />
												<p class="max-w-md text-xs text-slate-300">
													Could not load the interactive graph (
													{err() instanceof Error
														? (err() as Error).message
														: String(err())}
													).
												</p>
												<div class="flex items-center gap-2">
													<button
														type="button"
														onClick={reset}
														class="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
													>
														Retry
													</button>
													<button
														type="button"
														onClick={() => handleSetViewMode("list")}
														class="rounded-lg border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
													>
														Switch to List View
													</button>
												</div>
											</div>
										)}
									>
										<Loading
											fallback={
												<div class="mt-3 flex h-[460px] items-center justify-center rounded-xl border border-slate-800/90 bg-[#070b14] text-xs text-slate-400 sm:h-[520px] lg:h-[560px]">
													Loading acquisition graph...
												</div>
											}
										>
											<AcquisitionGraphCanvas
												itemId={currentItem().id}
												onSwitchToList={() => handleSetViewMode("list")}
											/>
										</Loading>
									</Errored>
								</Show>
							</Show>
						</section>

						<Show when={viewMode() === "list"}>
							<section
								data-testid="used-in-panel"
								class="rounded-xl border border-slate-800 bg-[#0c1220]/95 p-4 lg:col-span-5"
							>
								<div class="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
									<h2 class="text-xs font-semibold tracking-wider text-slate-200 uppercase">
										Used In
									</h2>
									<span class="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
										{usedInConsumers().length}
									</span>
								</div>

								<Show
									when={usedInConsumers().length > 0}
									fallback={
										<div class="mt-3 rounded-lg border border-slate-800/80 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
											Not consumed as an input by any downstream Action, Aspect,
											Spirit, or Transform.
										</div>
									}
								>
									<div class="mt-3 space-y-2">
										<For each={usedInConsumers()}>
											{(consumer) => {
												const meta = () => CONSUMER_KIND_META[consumer.kind];
												return (
													<a
														href={consumer.route}
														data-testid={`used-in-link-${consumer.id}`}
														class="group flex items-center justify-between gap-2.5 rounded-lg border border-slate-800/90 bg-slate-900/55 px-3 py-2 text-xs transition hover:border-amber-400/40 hover:bg-slate-800/70"
													>
														<div class="min-w-0 flex-1">
															<div class="flex items-center gap-2">
																<span
																	class={[
																		"shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold",
																		meta().badgeClass,
																	]}
																>
																	{meta().label}
																</span>
																<span class="truncate font-medium text-slate-100 group-hover:text-amber-100">
																	{consumer.label}
																</span>
															</div>
															<div class="mt-0.5 truncate text-[11px] text-slate-400">
																{consumer.subtitle}
															</div>
														</div>

														<div class="flex shrink-0 items-center gap-1.5">
															<Show when={consumer.amount != null}>
																<span class="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200 tabular-nums">
																	×{consumer.amount}
																</span>
															</Show>
															<Icon
																name="chevronRight"
																class="h-3.5 w-3.5 text-slate-500 group-hover:text-amber-300"
															/>
														</div>
													</a>
												);
											}}
										</For>
									</div>
								</Show>
							</section>
						</Show>
					</div>
				</div>
			)}
		</Show>
	);
}
