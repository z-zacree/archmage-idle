import { createMemo, createSignal, For, Show } from "solid-js";
import { Icon } from "../components/Icons";
import { CustomTooltip } from "../components/ui/CustomTooltip";
import { DEFAULT_WORLD_ID } from "../domain/ids";
import { computeSnapshotDiff } from "../domain/session";
import { useSession } from "../state/sessionContext";

function formatSigned(val: number, decimals = 0): string {
	const rounded = decimals > 0 ? Number(val.toFixed(decimals)) : Math.round(val);
	if (rounded > 0)
		return `+${decimals > 0 ? rounded.toFixed(decimals) : rounded.toLocaleString()}`;
	if (rounded < 0) return decimals > 0 ? rounded.toFixed(decimals) : rounded.toLocaleString();
	return "0";
}

export function OverviewView() {
	const session = useSession();
	const catalog = session.catalog;
	const dungeonCount = catalog.locations.filter((l) => l.isDungeon).length;
	const [selectedBaselineId, setSelectedBaselineId] = createSignal<string>("");

	const otherSnapshots = createMemo(() => {
		const activeId = session.activeSnapshotId();
		return session.snapshots().filter((s) => s.id !== activeId);
	});

	const activeSnapshot = createMemo(() => {
		const activeId = session.activeSnapshotId();
		return session.snapshots().find((s) => s.id === activeId) ?? null;
	});

	const baselineSnapshot = createMemo(() => {
		const others = otherSnapshots();
		if (others.length === 0) return null;
		const chosen = selectedBaselineId();
		return others.find((s) => s.id === chosen) ?? others[0];
	});

	const snapshotDiff = createMemo(() => {
		const cur = activeSnapshot();
		const base = baselineSnapshot();
		if (!cur || !base) return null;
		return computeSnapshotDiff(cur.summary, base.summary);
	});

	const alteredWorldLabel = createMemo(() => {
		const save = session.activeSave();
		if (!save || save.activeWorldId === DEFAULT_WORLD_ID) return "Standard World";
		const found = catalog.worldById.get(save.activeWorldId);
		return found ? found.key : `World ${save.activeWorldId}`;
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
				tooltipTotal: catalog.skills.length * 100,
				color: "#818cf8",
			},
			{
				id: "map",
				label: completion.isNgPlus ? "World Map (16%)" : "World Map (20%)",
				pct: completion.mapPercent,
				tooltipLabel: "Conquered Locations",
				tooltipCount: completion.conqueredLocations,
				tooltipTotal: catalog.locations.length,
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
							drop table in Archmage Idle v{catalog.version} — or import your{" "}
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
									{catalog.locations.length}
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
								<div class="mt-1 truncate font-mono text-sm font-semibold text-purple-300 tabular-nums">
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

							{/* Compare vs. Snapshot Diff Card */}
							<div
								data-testid="snapshot-diff-card"
								class="rounded-xl border border-slate-800 bg-[#0c1220]/95 p-4"
							>
								<div class="flex flex-wrap items-center justify-between gap-2">
									<h2 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-300 uppercase">
										<Icon name="history" class="h-3.5 w-3.5 text-sky-400" />
										<span>Compare vs. Snapshot</span>
									</h2>
									<Show when={otherSnapshots().length > 0}>
										<select
											aria-label="Baseline Save Snapshot"
											value={baselineSnapshot()?.id ?? ""}
											onChange={(e) =>
												setSelectedBaselineId(e.currentTarget.value)
											}
											class="w-full max-w-full truncate rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 sm:w-auto sm:max-w-56"
										>
											<For each={otherSnapshots()}>
												{(snap) => (
													<option value={snap.id}>{snap.name}</option>
												)}
											</For>
										</select>
									</Show>
								</div>

								<Show
									when={snapshotDiff()}
									fallback={
										<div class="mt-6 rounded-lg border border-slate-800/80 bg-slate-900/40 p-4 text-center text-xs text-slate-400">
											Import a second save export later to see live deltas
											across Completion %, Skill Levels, Conquered Locations,
											Gold, and Owned Items.
										</div>
									}
								>
									{(diff) => (
										<div class="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
											<div class="rounded-lg border border-slate-800/90 bg-slate-900/60 p-2.5">
												<div class="text-[11px] text-slate-400">
													Completion %
												</div>
												<div
													data-testid="diff-completion"
													class="mt-0.5 font-mono text-sm font-semibold text-amber-300 tabular-nums"
												>
													{formatSigned(diff().completionPercentDelta, 2)}
													%
												</div>
											</div>
											<div class="rounded-lg border border-slate-800/90 bg-slate-900/60 p-2.5">
												<div class="text-[11px] text-slate-400">
													Skill Levels Σ
												</div>
												<div
													data-testid="diff-skills"
													class="mt-0.5 font-mono text-sm font-semibold text-indigo-300 tabular-nums"
												>
													{formatSigned(diff().sumSkillLevelsDelta)}
												</div>
											</div>
											<div class="rounded-lg border border-slate-800/90 bg-slate-900/60 p-2.5">
												<div class="text-[11px] text-slate-400">
													Locations
												</div>
												<div
													data-testid="diff-locations"
													class="mt-0.5 font-mono text-sm font-semibold text-emerald-300 tabular-nums"
												>
													{formatSigned(diff().conqueredLocationsDelta)}
												</div>
											</div>
											<div class="rounded-lg border border-slate-800/90 bg-slate-900/60 p-2.5">
												<div class="text-[11px] text-slate-400">Gold</div>
												<div
													data-testid="diff-gold"
													class="mt-0.5 inline-flex items-center gap-1 font-mono text-sm font-semibold text-amber-200 tabular-nums"
												>
													<span>{formatSigned(diff().goldDelta)}</span>
													<Icon
														name="coins"
														class="h-3.5 w-3.5 shrink-0"
													/>
												</div>
											</div>
											<div class="col-span-2 rounded-lg border border-slate-800/90 bg-slate-900/60 p-2.5 sm:col-span-2">
												<div class="text-[11px] text-slate-400">
													Owned Items
												</div>
												<div
													data-testid="diff-items"
													class="mt-0.5 font-mono text-sm font-semibold text-sky-300 tabular-nums"
												>
													{formatSigned(diff().ownedDistinctItemsDelta)}{" "}
													types (
													{formatSigned(diff().totalItemUnitsDelta)}{" "}
													units)
												</div>
											</div>
										</div>
									)}
								</Show>
							</div>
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
						{catalog.skills.length}
					</div>
					<div class="mt-1 text-[11px] text-slate-400 group-hover:text-indigo-300">
						{catalog.actions.filter((a) => !a.hiddenFromActionLists).length} Actions
						&amp; {catalog.skills.reduce((sum, s) => sum + s.milestones.length, 0)}{" "}
						Milestones →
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
						{catalog.items.length}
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
						{catalog.locations.length}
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
						{dungeonCount}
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
						{catalog.skills.length} Core Magical Disciplines
					</h2>
					<a href="/skills" class="text-xs text-amber-300 hover:underline">
						Explore Skills Codex →
					</a>
				</div>
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
					<For each={catalog.skills}>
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
