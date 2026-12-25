import { createMemo, For, lazy, Loading, Show } from "solid-js";
import { catalogOverview } from "virtual:catalog-overview";
import { Icon } from "../components/Icons";
import { CustomTooltip } from "../components/ui/CustomTooltip";
import { getAlteredWorldName } from "../domain/ids";
import { useSession } from "../state/sessionContext";

const SnapshotHistoryChart = lazy(() => import("../components/SnapshotHistoryChart"), {
	export: "SnapshotHistoryChart",
});

export function OverviewView() {
	const session = useSession();

	const alteredWorldLabel = createMemo(() => {
		const save = session.activeSave();
		if (!save) return "Standard World";
		const found = session.catalog.worldById.get(save.activeWorldId);
		return getAlteredWorldName(save.activeWorldId, found?.key);
	});

	const completionPillars = createMemo(() => {
		const save = session.activeSave();

		if (!save) return [];
		const { completion } = save;

		return [
			{
				id: "skills",
				label: completion.isNgPlus ? "Skills (32%)" : "Skills (40%)",
				pct: completion.skillsPercent,
				tooltipLabel: "Skill Levels",
				tooltipCount: completion.sumSkillLevels,
				tooltipTotal: catalogOverview.skills.length * 100,
				color: "#818cf8",
			},
			{
				id: "map",
				label: completion.isNgPlus ? "World Map (16%)" : "World Map (20%)",
				pct: completion.mapPercent,
				tooltipLabel: "Conquered Locations",
				tooltipCount: completion.conqueredLocations,
				tooltipTotal: catalogOverview.locationCount,
				color: "#34d399",
			},
			{
				id: "guild",
				label: completion.isNgPlus ? "Guild & Wizards (16%)" : "Guild & Wizards (20%)",
				pct: completion.guildPercent,
				tooltipLabel: "WIP",
				tooltipCount: 0,
				tooltipTotal: 0,
				color: "#38bdf8",
			},
			{
				id: "items",
				label: completion.isNgPlus ? "Item Codex (16%)" : "Item Codex (20%)",
				pct: completion.itemsPercent,
				tooltipLabel: "Discovered Items",
				tooltipCount: completion.discoveredItems,
				tooltipTotal: completion.totalItems,
				color: "#f5b942",
			},
			...(completion.animusPercent != null
				? [
						{
							id: "animus",
							label: "Animus Calibration (NG+ 20%)",
							pct: completion.animusPercent,
							tooltipLabel: "WIP",
							tooltipCount: 0,
							tooltipTotal: 0,
							color: "#c084fc",
						},
					]
				: []),
		];
	});

	return (
		<div class="space-y-4 sm:space-y-5">
			{/* Hero / Quick Import Callout */}
			<section class="rounded-xl border border-amber-400/25 bg-linear-to-br from-[#11192b] via-[#0d1424] to-[#0a0f1c] p-4 shadow-lg sm:p-5">
				<div class="flex flex-wrap items-center justify-between gap-4">
					<div class="max-w-2xl space-y-1.5">
						<div class="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
							<Icon name="sparkle" class="h-3.5 w-3.5" />
							<span>
								{session.activeSave()
									? `Active Save · ${session.activeSave()!.activeGameMode}`
									: "Codex Companion · Standard Mode"}
							</span>
						</div>
						<h1 class="font-display text-xl font-bold tracking-wide text-slate-50 sm:text-2xl">
							Arcane Observatory
						</h1>
						<p class="text-xs leading-relaxed text-slate-300 sm:text-sm">
							Inspect every unlocked and locked Skill, Action, Item, Location, and
							drop table in Archmage Idle v{catalogOverview.version} — or import your{" "}
							<code class="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-amber-200">
								Save Data
							</code>{" "}
							to view your progress, compare save snapshots, and more.
						</p>
					</div>
				</div>
			</section>

			{/* Save-Loaded Dashboard */}
			<Show when={session.activeSave()}>
				{(save) => (
					<>
						{/* Currencies & Progression Metrics */}
						<section class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
							<div class="min-w-0 rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3">
								<div class="text-[11px] text-slate-400">Gold</div>
								<div
									data-testid="overview-gold"
									class="mt-1 inline-flex max-w-full items-center gap-1.5 font-mono text-base font-semibold text-amber-300 tabular-nums sm:text-lg"
								>
									<span class="truncate">{save().gold.toLocaleString()}</span>
									<Icon name="coins" class="h-4 w-4 shrink-0" />
								</div>
							</div>
							<div class="min-w-0 rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3">
								<div class="text-[11px] text-slate-400">Guild Rank &amp; Marks</div>
								<div class="mt-1 flex flex-wrap items-baseline gap-x-1 font-mono text-base font-semibold text-slate-100 tabular-nums sm:text-lg">
									<span>Rank {save().guildRank}</span>
									<span class="text-xs text-cyan-300">
										({save().guildMarks.toLocaleString()} marks)
									</span>
								</div>
							</div>
							<div class="min-w-0 rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3">
								<div class="text-[11px] text-slate-400">Conquered Locations</div>
								<div class="mt-1 font-mono text-base font-semibold text-emerald-300 tabular-nums sm:text-lg">
									{save().completion.conqueredLocations}/
									{catalogOverview.locationCount}
								</div>
							</div>
							<div class="min-w-0 rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3">
								<div class="text-[11px] text-slate-400">Discovered Items</div>
								<div class="mt-1 font-mono text-base font-semibold text-sky-300 tabular-nums sm:text-lg">
									{save().completion.discoveredItems}/
									{save().completion.totalItems}
								</div>
							</div>
							<div class="col-span-2 min-w-0 rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3 lg:col-span-1">
								<div class="text-[11px] text-slate-400">World / Mode</div>
								<div
									data-testid="overview-world-mode"
									class="mt-1 truncate font-mono text-sm font-semibold text-purple-300 tabular-nums"
								>
									{save().ngPlusTier > 0 ? `NG+${save().ngPlusTier} · ` : ""}
									{alteredWorldLabel()}
								</div>
							</div>
						</section>

						{/* Completion Log Breakdown + Compare vs. Snapshot */}
						<section class="grid grid-cols-1 gap-4 lg:grid-cols-2">
							<div class="rounded-xl border border-slate-800 bg-[#0c1220]/95 p-4">
								<div class="flex items-baseline justify-between">
									<h2 class="text-xs font-semibold tracking-wider text-slate-300 uppercase">
										Completion Log
									</h2>
									<span
										data-testid="completion-total"
										class="font-mono text-xl font-bold text-amber-300 tabular-nums"
									>
										{save().completion.totalPercent.toFixed(2)}%
									</span>
								</div>
								<div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
									<div
										class="h-full rounded-full bg-linear-to-r from-amber-500 to-amber-300"
										style={{
											width: `${Math.min(100, save().completion.totalPercent)}%`,
										}}
									/>
								</div>

								<div class="mt-4 space-y-2.5 text-xs">
									<For each={completionPillars()} keyed={(pillar) => pillar.id}>
										{(pillar) => (
											<CustomTooltip
												disabled={pillar().tooltipLabel === "WIP"}
												triggerClass="rounded focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none"
												content={
													<>
														{pillar().tooltipLabel}:{" "}
														{pillar().tooltipCount.toLocaleString()}/
														{pillar().tooltipTotal.toLocaleString()}
													</>
												}
											>
												<div class="flex justify-between text-[11px] text-slate-300">
													<span>{pillar().label}</span>
													<span class="font-mono tabular-nums">
														{pillar().pct.toFixed(2)}%
													</span>
												</div>
												<div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
													<div
														class="h-full rounded-full"
														style={{
															width: `${Math.min(100, pillar().pct)}%`,
															"background-color": pillar().color,
														}}
													/>
												</div>
											</CustomTooltip>
										)}
									</For>
								</div>
							</div>

							{/* Absolute 0-100% Multi-Line Snapshot Progress Graph */}
							<Loading
								fallback={
									<div class="rounded-xl border border-slate-800 bg-[#0c1220]/95 p-4" />
								}
							>
								<SnapshotHistoryChart
									snapshots={session.snapshots()}
									activeSnapshotId={session.activeSnapshotId()}
									totals={{
										maxSkillLevels: catalogOverview.skills.length * 100,
										totalLocations: catalogOverview.locationCount,
										totalItems: save().completion.totalItems,
									}}
								/>
							</Loading>
						</section>
					</>
				)}
			</Show>

			{/* Catalog Summary Tiles (Codex Mode Only) */}
			<Show when={session.activeSave() === null}>
				<section
					aria-label="Catalog Summary"
					data-testid="catalog-summary-section"
					class="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3"
				>
				<a
					href="/skills"
					data-testid="summary-skills"
					class="group rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3.5 transition hover:border-indigo-400/40 hover:bg-[#121b2e]"
				>
					<div class="flex items-center justify-between text-xs text-slate-400">
						<span>Skills</span>
						<Icon name="skills" class="h-4 w-4 text-indigo-400" />
					</div>
					<div class="mt-1.5 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
						{catalogOverview.skills.length}
					</div>
					<div class="mt-1 text-[11px] text-slate-400 group-hover:text-indigo-300">
						{catalogOverview.visibleActionCount} Actions &amp;{" "}
						{catalogOverview.totalMilestones} Milestones →
					</div>
				</a>

				<a
					href="/items"
					data-testid="summary-items"
					class="group rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3.5 transition hover:border-amber-400/40 hover:bg-[#121b2e]"
				>
					<div class="flex items-center justify-between text-xs text-slate-400">
						<span>Items</span>
						<Icon name="items" class="h-4 w-4 text-amber-400" />
					</div>
					<div class="mt-1.5 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
						{catalogOverview.itemCount}
					</div>
					<div class="mt-1 text-[11px] text-slate-400 group-hover:text-amber-200">
						Complete Acquisition Sources →
					</div>
				</a>

				<a
					href="/locations"
					data-testid="summary-locations"
					class="group rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3.5 transition hover:border-sky-400/40 hover:bg-[#121b2e]"
				>
					<div class="flex items-center justify-between text-xs text-slate-400">
						<span>Locations</span>
						<Icon name="locations" class="h-4 w-4 text-sky-400" />
					</div>
					<div class="mt-1.5 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
						{catalogOverview.locationCount}
					</div>
					<div class="mt-1 text-[11px] text-slate-400 group-hover:text-sky-300">
						4 Elemental Regions &amp; Drops →
					</div>
				</a>

				<a
					href="/locations?dungeons=1"
					data-testid="summary-dungeons"
					class="group rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3.5 transition hover:border-rose-400/40 hover:bg-[#121b2e]"
				>
					<div class="flex items-center justify-between text-xs text-slate-400">
						<span>Dungeons</span>
						<Icon name="skull" class="h-4 w-4 text-rose-400" />
					</div>
					<div class="mt-1.5 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
						{catalogOverview.dungeonCount}
					</div>
					<div class="mt-1 text-[11px] text-slate-400 group-hover:text-rose-300">
						Aspect Boss Materials →
					</div>
				</a>
			</section>
			</Show>

			{/* 13 Skills Grid (reconstructed levels & SP bars when save-loaded, Codex tiers otherwise) */}
			<section class="rounded-xl border border-slate-800/90 bg-[#0c1220]/90 p-4">
				<div class="mb-3 flex items-center justify-between">
					<h2 class="text-xs font-semibold tracking-wider text-slate-300 uppercase">
						{catalogOverview.skills.length} Core Magical Disciplines
					</h2>
					<a href="/skills" class="text-xs text-amber-300 hover:underline">
						Explore Skills Codex →
					</a>
				</div>
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
					<For each={catalogOverview.skills}>
						{(skill) => {
							const skillState = () =>
								session.activeSave()?.skills.get(skill.id) ?? null;
							const spRatio = () => {
								const st = skillState();
								if (!st) return 0;
								return (st.skillPoints / Math.max(1, st.maxSkillPoints)) * 100;
							};

							const unlockedState = () => {
								const st = skillState();
								return st?.unlocked ? st : null;
							};

							return (
								<CustomTooltip
									href={`/skills?skill=${skill.id}`}
									testId={`overview-skill-${skill.id}`}
									disabled={!unlockedState()}
									triggerClass={[
										"block rounded-lg border px-3 py-2.5 text-xs transition hover:border-slate-600 hover:bg-slate-800/60 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
										skillState() && !skillState()!.unlocked
											? "border-slate-800/60 bg-slate-950/60 opacity-65"
											: "border-slate-800/80 bg-slate-900/50",
									]}
									content={
										<Show when={unlockedState()}>
											{(st) => (
												<>
													{st().skillPoints}/{st().maxSkillPoints} SP (
													{spRatio().toFixed(2)}%)
												</>
											)}
										</Show>
									}
								>
									<div class="flex items-center justify-between gap-2">
										<div class="flex min-w-0 items-center gap-2">
											<span
												class="h-2.5 w-2.5 shrink-0 rounded-full"
												style={{ "background-color": skill.color }}
											/>
											<span class="truncate font-medium text-slate-100">
												{skill.name}
											</span>
										</div>
										<Show
											when={skillState()}
											fallback={
												<span class="font-mono text-[11px] text-slate-400 tabular-nums">
													Levels 1 - 100
												</span>
											}
										>
											{(st) => (
												<span class="font-mono text-[11px] text-slate-200 tabular-nums">
													{st().unlocked ? `Lv ${st().level}` : "Locked"}{" "}
													· {st().milestonesUnlocked}/10 Milestones
												</span>
											)}
										</Show>
									</div>
									<Show when={unlockedState()}>
										{(st) => (
											<div class="mt-2 flex w-full items-center gap-2">
												<div class="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
													<div
														class="h-full rounded-full"
														style={{
															width: `${Math.min(100, spRatio())}%`,
															"background-color": skill.color,
														}}
													/>
												</div>

												<div class="flex w-12 font-mono text-[10px] text-slate-400 tabular-nums">
													<span class="flex-1">{st().skillPoints} </span>
													<span>SP</span>
												</div>
											</div>
										)}
									</Show>
								</CustomTooltip>
							);
						}}
					</For>
				</div>
			</section>
		</div>
	);
}
