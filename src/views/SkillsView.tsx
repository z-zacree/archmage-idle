import { Switch } from "@kobalte/core/switch";
import { Tabs } from "@kobalte/core/tabs";
import { useSearchParams } from "@solidjs/router";
import {
	createEffect,
	createMemo,
	createSignal,
	For,
	Match,
	Show,
	Switch as SolidSwitch,
} from "solid-js";
import { Icon } from "../components/Icons";
import { StatBreakdownPopover } from "../components/StatBreakdownPopover";
import { ChronomancyStation } from "../components/skills/ChronomancyStation";
import { MeditationStation } from "../components/skills/MeditationStation";
import { SigilryStation } from "../components/skills/SigilryStation";
import { SummoningStation } from "../components/skills/SummoningStation";
import { getCatalog } from "../domain/catalog";
import type { ActionDef, ActionStats, SkillDef } from "../domain/types";
import { useSession } from "../state/sessionContext";

const CARD_GRID_SKILL_IDS = new Set([1, 3, 5, 15, 17]);

const CATEGORY_LABELS: Record<string, string> = {
	all: "All",
	study: "Study",
	fire: "Fire",
	ice: "Ice",
	lightning: "Lightning",
	tomes: "Spell Tomes",
	potions: "Potions / Flasks",
	tonics: "Tonics",
	elixirs: "Elixirs",
	lecture: "Lectures",
};

const SPECIALIZED_SKILL_NOTES: Record<number, { layout: string; detail: string }> = {
	12: {
		layout: "Scavenging Locations",
		detail: "Searchable conquered Location list with adjacent-hex XP synergy and Mysterious Artifact search chances.",
	},
	13: {
		layout: "Appraisal Study & Identify",
		detail: "Identify Artifact and 11 Study Item category sinks with Curio / Unique Artifact odds.",
	},
	14: {
		layout: "Mercantile Funding & 32-Node Tree",
		detail: "10 Funding actions with 4-band costs, Commodity Swaps, and the 8×4 Mercantile Skill Tree.",
	},
	16: {
		layout: "Diplomacy Relations",
		detail: "Searchable Location tribute calculator with Hex Spillover and Enemy HP/DPS reduction.",
	},
};

function formatGold(gold: number): string {
	if (gold >= 1e12) return `${Number((gold / 1e12).toFixed(2))}T`;
	if (gold >= 1e9) return `${Number((gold / 1e9).toFixed(2))}B`;
	if (gold >= 1e6) return `${Number((gold / 1e6).toFixed(1))}M`;
	if (gold >= 1e3) return `${Number((gold / 1e3).toFixed(1))}k`;
	return `${gold.toLocaleString()}g`;
}

function formatChance(chance: number): string {
	const pct = chance * 100;
	if (pct >= 10) return `${Number(pct.toFixed(1))}%`;
	if (pct >= 1) return `${Number(pct.toFixed(2))}%`;
	return `${Number(pct.toFixed(3))}%`;
}

function getUnlockGold(action: ActionDef): number {
	if (action.unlockGoldCost == null) return 0;
	if (typeof action.unlockGoldCost === "number") return action.unlockGoldCost;
	return action.unlockGoldCost.gold ?? 0;
}

function ItemChip(props: {
	itemId: number;
	amount?: number;
	chance?: number;
	ownedQty: number | null;
	variant?: "input" | "output" | "extra" | "failure";
}) {
	const catalog = getCatalog();
	const item = () => catalog.itemById.get(props.itemId);

	const variantClass = () => {
		switch (props.variant) {
			case "input":
				return "border-slate-700/80 bg-slate-900/80 text-slate-200 hover:border-sky-400/50 hover:text-sky-200";
			case "output":
				return "border-emerald-500/25 bg-emerald-500/8 text-emerald-200 hover:border-emerald-400/60";
			case "failure":
				return "border-rose-500/25 bg-rose-500/8 text-rose-200 hover:border-rose-400/60";
			case "extra":
			default:
				return "border-purple-500/25 bg-purple-500/8 text-purple-200 hover:border-purple-400/60";
		}
	};

	return (
		<a
			href={`/items/${props.itemId}`}
			data-testid={`item-chip-${props.itemId}`}
			class={[
				"inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] transition",
				variantClass(),
			].join(" ")}
		>
			<span class="max-w-36 truncate font-medium">
				{item()?.name ?? `Item #${props.itemId}`}
			</span>
			<Show when={props.amount != null && props.amount > 1}>
				<span class="font-mono text-[10px] opacity-85 tabular-nums">×{props.amount}</span>
			</Show>
			<Show when={props.chance != null && props.chance < 1}>
				<span class="font-mono text-[10px] text-amber-300/90 tabular-nums">
					{formatChance(props.chance!)}
				</span>
			</Show>
			<Show when={props.ownedQty !== null}>
				<span
					data-testid={`item-chip-owned-${props.itemId}`}
					class={[
						"rounded px-1 py-0.25 font-mono text-[9px] tabular-nums",
						(props.ownedQty ?? 0) > 0
							? "bg-slate-800/90 text-amber-200"
							: "bg-slate-950/70 text-slate-500",
					].join(" ")}
				>
					{props.ownedQty!.toLocaleString()}
				</span>
			</Show>
		</a>
	);
}

function ActionCard(props: {
	action: ActionDef;
	stats: ActionStats;
	highlighted: boolean;
	skillColor: string;
	ownedQty: (itemId: number) => number | null;
}) {
	const [showAllReagents, setShowAllReagents] = createSignal(false);

	const unlockGold = () => getUnlockGold(props.action);
	const isLocked = () => !props.stats.unlocked;
	const hasOutputs = () => props.action.itemOutputs.length > 0;
	const hasInputs = () => props.action.itemInputs.length > 0;
	const hasSelectable = () => props.action.selectableInputs.length > 0;
	const visibleReagents = () =>
		showAllReagents()
			? props.action.selectableInputs
			: props.action.selectableInputs.slice(0, 4);

	const categoryBadgeTone = () => {
		switch (props.action.category) {
			case "fire":
				return "border-rose-500/35 bg-rose-500/10 text-rose-300";
			case "ice":
				return "border-sky-500/35 bg-sky-500/10 text-sky-300";
			case "lightning":
				return "border-amber-400/35 bg-amber-400/10 text-amber-200";
			case "tomes":
			case "elixirs":
				return "border-purple-400/35 bg-purple-400/10 text-purple-200";
			case "potions":
				return "border-emerald-400/35 bg-emerald-400/10 text-emerald-200";
			case "tonics":
				return "border-cyan-400/35 bg-cyan-400/10 text-cyan-200";
			default:
				return "border-slate-700 bg-slate-800/70 text-slate-300";
		}
	};

	return (
		<article
			id={`action-card-${props.action.id}`}
			data-testid={`action-card-${props.action.id}`}
			data-locked={isLocked() ? "true" : "false"}
			class={[
				"flex flex-col justify-between rounded-xl border p-3.5 transition",
				props.highlighted
					? "border-amber-400/80 bg-[#131d33] ring-2 ring-amber-400/30"
					: isLocked()
						? "border-slate-800/70 bg-[#0b101d]/75 opacity-75 hover:opacity-95"
						: "border-slate-800/90 bg-[#0d1424]/95 hover:border-slate-700",
			].join(" ")}
		>
			<div class="space-y-3">
				{/* Title & Badges */}
				<div class="flex items-start justify-between gap-2">
					<div class="min-w-0">
						<div class="flex flex-wrap items-center gap-1.5">
							<h3 class="truncate text-sm font-semibold text-slate-100">
								{props.action.name}
							</h3>
							<Show when={props.action.category}>
								{(cat) => (
									<span
										class={[
											"rounded-full border px-1.5 py-0.25 text-[10px] font-medium capitalize",
											categoryBadgeTone(),
										].join(" ")}
									>
										{CATEGORY_LABELS[cat()] ?? cat()}
									</span>
								)}
							</Show>
						</div>
						<p class="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
							{props.action.description}
						</p>
					</div>

					<div class="flex shrink-0 flex-col items-end gap-1">
						<Show
							when={!isLocked()}
							fallback={
								<span
									data-testid={`action-locked-badge-${props.action.id}`}
									class="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-400"
								>
									<Icon name="lock" class="h-3 w-3" />
									<span>Locked</span>
								</span>
							}
						>
							<Show
								when={!props.stats.isCodexMode}
								fallback={
									<span class="rounded border border-slate-700/80 bg-slate-900/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
										Lv {props.action.progressionLevel}
									</span>
								}
							>
								<span class="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-200 tabular-nums">
									AL {props.stats.actionLevel}/100
								</span>
							</Show>
						</Show>

						<Show when={isLocked() && unlockGold() > 0}>
							<span class="font-mono text-[10px] text-amber-300/90 tabular-nums">
								{formatGold(unlockGold())} · Req Lv {props.action.progressionLevel}
							</span>
						</Show>
					</div>
				</div>

				{/* Action Level Bar (Save-loaded mode) */}
				<Show when={!props.stats.isCodexMode && !isLocked()}>
					<div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
						<div
							class="h-full rounded-full transition-all"
							style={{
								width: `${Math.min(100, props.stats.actionLevel)}%`,
								"background-color": props.skillColor,
							}}
						/>
					</div>
				</Show>

				{/* Stat Breakdown Chips */}
				<div class="flex flex-wrap gap-1.5">
					<StatBreakdownPopover
						testId={`stat-time-${props.action.id}`}
						shortLabel="Time"
						breakdown={props.stats.duration}
						isCodexMode={props.stats.isCodexMode}
						badge={
							props.stats.compression > 1
								? `×${props.stats.compression.toFixed(1)}`
								: undefined
						}
						tone={props.stats.compression > 1 ? "amber" : "default"}
					/>

					<Show when={(props.action.baseXp ?? 0) > 0}>
						<StatBreakdownPopover
							testId={`stat-xp-${props.action.id}`}
							shortLabel="XP"
							breakdown={props.stats.xp}
							displayValue={`${Math.round(props.stats.xp.effectiveValue).toLocaleString()}`}
							isCodexMode={props.stats.isCodexMode}
							tone="sky"
						/>
					</Show>

					<Show when={hasOutputs()}>
						<StatBreakdownPopover
							testId={`stat-output-${props.action.id}`}
							shortLabel="Output"
							breakdown={props.stats.output}
							isCodexMode={props.stats.isCodexMode}
							tone="emerald"
						/>
					</Show>

					<Show when={props.stats.preserveApplicable}>
						<StatBreakdownPopover
							testId={`stat-preserve-${props.action.id}`}
							shortLabel="Preserve"
							breakdown={props.stats.preserve}
							isCodexMode={props.stats.isCodexMode}
							tone="purple"
						/>
					</Show>

					<Show when={props.stats.successRate}>
						{(sr) => (
							<StatBreakdownPopover
								testId={`stat-success-${props.action.id}`}
								shortLabel="Success"
								breakdown={sr()}
								isCodexMode={props.stats.isCodexMode}
								tone="amber"
							/>
						)}
					</Show>

					<Show when={props.stats.manaCost}>
						{(mc) => (
							<StatBreakdownPopover
								testId={`stat-mana-${props.action.id}`}
								shortLabel="Mana"
								breakdown={mc()}
								displayValue={`${Number(mc().effectiveValue.toFixed(1))}`}
								isCodexMode={props.stats.isCodexMode}
								tone="sky"
							/>
						)}
					</Show>

					<Show when={props.stats.chromaticChance}>
						{(cc) => (
							<StatBreakdownPopover
								testId={`stat-chromatic-${props.action.id}`}
								shortLabel="Chromatic"
								breakdown={cc()}
								isCodexMode={props.stats.isCodexMode}
								tone="purple"
							/>
						)}
					</Show>

					<Show when={props.stats.wizardXp}>
						{(wxp) => (
							<StatBreakdownPopover
								testId={`stat-wizxp-${props.action.id}`}
								shortLabel="Wiz XP"
								breakdown={wxp()}
								displayValue={`${Math.round(wxp().effectiveValue).toLocaleString()}`}
								isCodexMode={props.stats.isCodexMode}
								tone="amber"
							/>
						)}
					</Show>

					<Show when={!props.stats.isCodexMode && props.stats.echo.effectiveValue > 0}>
						<StatBreakdownPopover
							testId={`stat-echo-${props.action.id}`}
							shortLabel="Echo"
							breakdown={props.stats.echo}
							isCodexMode={props.stats.isCodexMode}
							tone="amber"
						/>
					</Show>
				</div>

				{/* Inputs, Selectable Reagents, Outputs, Failure & Chromatic */}
				<div class="space-y-2 border-t border-slate-800/80 pt-2.5 text-[11px]">
					<Show when={hasInputs()}>
						<div class="space-y-1">
							<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
								Requires
							</div>
							<div class="flex flex-wrap gap-1">
								<For each={props.action.itemInputs}>
									{(inp) => (
										<ItemChip
											itemId={inp.itemId}
											amount={inp.amount}
											ownedQty={props.ownedQty(inp.itemId)}
											variant="input"
										/>
									)}
								</For>
							</div>
						</div>
					</Show>

					<Show when={hasSelectable()}>
						<div class="space-y-1">
							<div class="flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
								<span>
									Reagent (Any 1 of {props.action.selectableInputs.length})
								</span>
								<Show when={props.action.selectableInputs.length > 4}>
									<button
										type="button"
										onClick={() => setShowAllReagents((v) => !v)}
										class="font-normal text-amber-300 normal-case hover:underline"
									>
										{showAllReagents()
											? "Show fewer"
											: `+${props.action.selectableInputs.length - 4} more`}
									</button>
								</Show>
							</div>
							<div class="flex flex-wrap gap-1">
								<For each={visibleReagents()}>
									{(inp) => (
										<ItemChip
											itemId={inp.itemId}
											amount={inp.amount}
											ownedQty={props.ownedQty(inp.itemId)}
											variant="input"
										/>
									)}
								</For>
							</div>
						</div>
					</Show>

					<Show when={hasOutputs()}>
						<div class="space-y-1">
							<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
								Outputs
							</div>
							<div class="flex flex-wrap gap-1">
								<For each={props.action.itemOutputs}>
									{(out) => (
										<ItemChip
											itemId={out.itemId}
											amount={out.amount}
											chance={out.chance}
											ownedQty={props.ownedQty(out.itemId)}
											variant="output"
										/>
									)}
								</For>
							</div>
						</div>
					</Show>

					<Show
						when={
							props.action.chromaticRuneId != null ||
							props.action.failureOutputs.length > 0
						}
					>
						<div class="space-y-1">
							<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
								Extra / On Fail
							</div>
							<div class="flex flex-wrap gap-1">
								<Show when={props.action.chromaticRuneId}>
									{(chromId) => (
										<ItemChip
											itemId={chromId()}
											chance={
												props.stats.chromaticChance &&
												props.stats.chromaticChance.effectiveValue > 0
													? props.stats.chromaticChance.effectiveValue
													: undefined
											}
											ownedQty={props.ownedQty(chromId())}
											variant="extra"
										/>
									)}
								</Show>
								<For each={props.action.failureOutputs}>
									{(fail) => (
										<ItemChip
											itemId={fail.itemId}
											amount={fail.amount}
											ownedQty={props.ownedQty(fail.itemId)}
											variant="failure"
										/>
									)}
								</For>
							</div>
						</div>
					</Show>
				</div>
			</div>
		</article>
	);
}

export function SkillsView() {
	const catalog = getCatalog();
	const session = useSession();
	const [searchParams, setSearchParams] = useSearchParams();

	const [hideLocked, setHideLocked] = createSignal(false);
	const [selectedCategory, setSelectedCategory] = createSignal<string>("all");

	const selectedSkillId = createMemo(() => {
		const raw = Number(searchParams.skill);
		if (Number.isFinite(raw) && catalog.skillById.has(raw)) return raw;
		return catalog.skills[0]?.id ?? 1;
	});

	const deepLinkedActionId = createMemo(() => {
		const raw = Number(searchParams.action);
		return Number.isFinite(raw) && raw > 0 ? raw : null;
	});

	const selectedSkill = createMemo(() => {
		return catalog.skillById.get(selectedSkillId()) ?? catalog.skills[0];
	});

	const isSkillUnlocked = (skill: SkillDef): boolean => {
		const save = session.activeSave();
		if (save) return save.skills.get(skill.id)?.unlocked ?? false;
		return skill.unlock == null;
	};

	const visibleRailSkills = createMemo(() => {
		const hide = hideLocked();
		if (!hide) return catalog.skills;
		return catalog.skills.filter((s) => isSkillUnlocked(s));
	});

	const skillState = createMemo(() => {
		const save = session.activeSave();
		return save ? (save.skills.get(selectedSkillId()) ?? null) : null;
	});

	const bonusSummary = createMemo(() => session.getSkillBonusSummary(selectedSkillId()));

	const visibleSkillActions = createMemo(() => {
		const list = (catalog.actionsBySkillId.get(selectedSkillId()) ?? []).filter(
			(a) => !a.hiddenFromActionLists,
		);
		return list;
	});

	const categories = createMemo(() => {
		const seen = new Set<string>();
		for (const a of visibleSkillActions()) {
			if (a.category) seen.add(a.category);
		}
		return ["all", ...seen];
	});

	const actionEntries = createMemo(() => {
		return visibleSkillActions().map((action) => ({
			action,
			stats: session.getActionStats(action.id),
		}));
	});

	const filteredActions = createMemo(() => {
		const cat = selectedCategory();
		const hide = hideLocked();
		return actionEntries().filter((entry) => {
			if (cat !== "all" && entry.action.category !== cat) return false;
			if (hide && !entry.stats.unlocked) return false;
			return true;
		});
	});

	const lockedCount = createMemo(() => actionEntries().filter((e) => !e.stats.unlocked).length);

	createEffect(
		() => selectedSkillId(),
		() => {
			setSelectedCategory("all");
		},
	);

	createEffect(
		() => deepLinkedActionId(),
		(actionId) => {
			if (actionId == null || typeof document === "undefined") return;
			const el = document.getElementById(`action-card-${actionId}`);
			el?.scrollIntoView({ behavior: "smooth", block: "center" });
		},
	);

	const selectSkill = (skillId: number) => {
		setSearchParams({ skill: String(skillId), action: undefined });
	};

	const ownedQty = (itemId: number): number | null => {
		const save = session.activeSave();
		if (!save) return null;
		return save.inventory.get(itemId) ?? 0;
	};

	const isCardGridSkill = createMemo(() => CARD_GRID_SKILL_IDS.has(selectedSkillId()));

	const spRatio = createMemo(() => {
		const st = skillState();
		if (!st) return 0;
		return (st.skillPoints / Math.max(1, st.maxSkillPoints)) * 100;
	});

	return (
		<div class="flex flex-col gap-4 md:flex-row md:items-start">
			{/* 13-Skill Master Rail */}
			<aside
				aria-label="Skills Rail"
				data-testid="skills-rail"
				class="w-full shrink-0 rounded-xl border border-slate-800/90 bg-[#0c1220]/95 p-2 md:sticky md:top-4 md:w-56"
			>
				<div class="mb-2 flex items-center justify-between px-2 pt-1">
					<h2 class="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
						Skills
					</h2>
					<span class="font-mono text-[10px] text-slate-500 tabular-nums">
						{session.activeSave()
							? `${session.activeSave()!.completion.unlockedSkills}/13`
							: "13 · Codex"}
					</span>
				</div>
				<div class="flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:overflow-x-visible md:pb-0">
					<For each={visibleRailSkills()}>
						{(skill) => {
							const active = () => selectedSkillId() === skill.id;
							const st = () => session.activeSave()?.skills.get(skill.id) ?? null;
							const unlocked = () => isSkillUnlocked(skill);
							const ratio = () => {
								const s = st();
								if (!s) return 0;
								return (s.skillPoints / Math.max(1, s.maxSkillPoints)) * 100;
							};

							return (
								<button
									type="button"
									data-testid={`skill-rail-${skill.id}`}
									data-active={active() ? "true" : "false"}
									data-locked={unlocked() ? "false" : "true"}
									onClick={() => selectSkill(skill.id)}
									class={[
										"flex shrink-0 flex-col gap-1 rounded-lg border px-2.5 py-2 text-left text-xs transition md:w-full",
										active()
											? "border-amber-400/45 bg-amber-400/10 text-slate-50"
											: !unlocked()
												? "border-transparent bg-slate-950/40 text-slate-400 opacity-70 hover:bg-slate-800/50 hover:opacity-100"
												: "border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-slate-100",
									].join(" ")}
								>
									<div class="flex items-center justify-between gap-2">
										<div class="flex min-w-0 items-center gap-2">
											<span
												class="h-2.5 w-2.5 shrink-0 rounded-full"
												style={{ "background-color": skill.color }}
											/>
											<span class="truncate font-medium">{skill.name}</span>
										</div>
										<Show
											when={st()}
											fallback={
												<Show
													when={unlocked()}
													fallback={
														<span class="inline-flex items-center gap-1 font-mono text-[10px] text-amber-300/80 tabular-nums">
															<Icon name="lock" class="h-2.5 w-2.5" />
															{skill.unlock
																? formatGold(
																		skill.unlock.listedGold,
																	)
																: "Locked"}
														</span>
													}
												>
													<span class="font-mono text-[10px] text-slate-400 tabular-nums">
														{CARD_GRID_SKILL_IDS.has(skill.id)
															? `${(catalog.actionsBySkillId.get(skill.id) ?? []).filter((a) => !a.hiddenFromActionLists).length}`
															: "Station"}
													</span>
												</Show>
											}
										>
											{(s) => (
												<span class="inline-flex items-center gap-1 font-mono text-[10px] text-slate-300 tabular-nums">
													{s().unlocked ? (
														`Lv ${s().level}`
													) : (
														<>
															<Icon
																name="lock"
																class="h-2.5 w-2.5 text-amber-300/80"
															/>
															<span class="text-amber-300/80">
																{skill.unlock
																	? formatGold(
																			skill.unlock.listedGold,
																		)
																	: "Locked"}
															</span>
														</>
													)}
												</span>
											)}
										</Show>
									</div>
									<Show when={st() && st()!.unlocked}>
										<div class="h-1 w-full overflow-hidden rounded-full bg-slate-800/90">
											<div
												class="h-full rounded-full"
												style={{
													width: `${ratio()}%`,
													"background-color": skill.color,
												}}
											/>
										</div>
									</Show>
								</button>
							);
						}}
					</For>
				</div>
			</aside>

			{/* Skill Detail Workspace */}
			<section class="min-w-0 flex-1 space-y-4">
				{/* Shared Skill Header */}
				<header
					data-testid="skill-header"
					class="rounded-xl border border-slate-800/90 bg-[#0d1424]/95 p-4 shadow-md"
				>
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div class="min-w-0 space-y-1">
							<div class="flex flex-wrap items-center gap-2">
								<span
									class="h-3 w-3 rounded-full"
									style={{ "background-color": selectedSkill().color }}
								/>
								<h1 class="font-display text-lg font-bold tracking-wide text-slate-50 sm:text-xl">
									{selectedSkill().name}
								</h1>
								<Show
									when={skillState()}
									fallback={
										<span class="rounded-full border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 text-[11px] font-medium text-sky-200">
											Codex · Base Values
										</span>
									}
								>
									{(st) => (
										<span
											class={[
												"inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
												st().unlocked
													? "border-emerald-400/35 bg-emerald-400/10 text-emerald-200"
													: "border-amber-400/30 bg-amber-400/10 text-amber-200",
											].join(" ")}
										>
											{st().unlocked
												? `Skill Lv ${st().level} · ${st().milestonesUnlocked}/10 Milestones`
												: "Locked Skill"}
										</span>
									)}
								</Show>
							</div>
							<p class="text-xs text-slate-400">{selectedSkill().description}</p>
							<Show
								when={
									(!skillState() || !skillState()!.unlocked) &&
									selectedSkill().unlock
								}
							>
								{(u) => {
									const save = () => session.activeSave();
									const hasGold = () =>
										save() != null && save()!.gold >= u().listedGold;
									const prereqSkill = () =>
										u().prerequisiteSkillId != null
											? catalog.skillById.get(u().prerequisiteSkillId!)
											: undefined;
									const hasPrereq = () =>
										save() != null &&
										u().prerequisiteSkillId != null &&
										Boolean(
											save()!.skills.get(u().prerequisiteSkillId!)?.unlocked,
										);
									const hasGuildRank = () =>
										save() != null &&
										u().requiredGuildRank != null &&
										save()!.guildRank >= u().requiredGuildRank!;
									return (
										<div
											data-testid="skill-unlock-requirements"
											class="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]"
										>
											<span class="inline-flex items-center gap-1 font-medium text-slate-400">
												<Icon
													name="lock"
													class="h-3 w-3 text-amber-300/80"
												/>
												Unlock Requirements:
											</span>
											<span
												data-testid="skill-unlock-cost"
												class={[
													"rounded-full border px-2 py-0.5 font-mono tabular-nums",
													hasGold()
														? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
														: "border-amber-400/30 bg-amber-400/10 text-amber-200",
												].join(" ")}
											>
												{formatGold(u().listedGold)}
											</span>
											<Show when={prereqSkill()}>
												{(prereq) => (
													<span
														class={[
															"rounded-full border px-2 py-0.5",
															hasPrereq()
																? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
																: "border-slate-700 bg-slate-900/90 text-slate-300",
														].join(" ")}
													>
														Requires {prereq().name}
													</span>
												)}
											</Show>
											<Show when={u().requiredGuildRank != null}>
												<span
													class={[
														"rounded-full border px-2 py-0.5 font-mono tabular-nums",
														hasGuildRank()
															? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
															: "border-slate-700 bg-slate-900/90 text-slate-300",
													].join(" ")}
												>
													Guild Rank {u().requiredGuildRank}+
												</span>
											</Show>
										</div>
									);
								}}
							</Show>
						</div>

						<div class="flex items-center gap-2">
							<Switch
								checked={hideLocked()}
								onChange={setHideLocked}
								data-testid="hide-locked-toggle"
								aria-checked={hideLocked() ? "true" : "false"}
								class={[
									"inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
									hideLocked()
										? "border-amber-400/50 bg-amber-400/15 text-amber-200"
										: "border-slate-700/90 bg-slate-900/80 text-slate-300 hover:border-slate-600",
								].join(" ")}
							>
								<Switch.Input class="sr-only" />
								<Switch.Control
									class={[
										"inline-flex h-4 w-7 items-center rounded-full p-0.5 transition",
										hideLocked()
											? "bg-amber-400/80 justify-end"
											: "bg-slate-700 justify-start",
									].join(" ")}
								>
									<Switch.Thumb class="h-3 w-3 rounded-full bg-slate-950 shadow-sm" />
								</Switch.Control>
								<Switch.Label class="cursor-pointer select-none">
									Hide Locked
								</Switch.Label>
								<Show when={lockedCount() > 0}>
									<span class="rounded bg-slate-800 px-1.5 py-0.25 font-mono text-[10px] text-slate-300 tabular-nums">
										{lockedCount()}
									</span>
								</Show>
							</Switch>
						</div>
					</div>

					{/* SP Progress Bar when save-loaded */}
					<Show when={skillState()}>
						{(st) => (
							<div class="mt-3 space-y-1">
								<div class="flex items-center justify-between text-[11px] text-slate-400">
									<span>Skill Points</span>
									<span class="font-mono text-slate-200 tabular-nums">
										{st().skillPoints.toLocaleString()} /{" "}
										{st().maxSkillPoints.toLocaleString()} SP (
										{spRatio().toFixed(1)}%)
									</span>
								</div>
								<div class="h-2 w-full overflow-hidden rounded-full bg-slate-800">
									<div
										class="h-full rounded-full transition-all"
										style={{
											width: `${Math.min(100, spRatio())}%`,
											"background-color": selectedSkill().color,
										}}
									/>
								</div>
							</div>
						)}
					</Show>

					{/* Skill-Specific Summary Strip (Field Research / Mana / Active Elixir / Cauldron) */}
					<div class="mt-3 flex flex-wrap gap-2">
						{/* Research: Field Research Summary */}
						<Show when={bonusSummary().fieldResearch}>
							{(fr) => (
								<div
									data-testid="field-research-summary"
									class="flex flex-wrap items-center gap-2 rounded-lg border border-indigo-400/25 bg-indigo-500/8 px-3 py-1.5 text-xs"
								>
									<span class="font-medium text-indigo-200">Field Research</span>
									<span class="font-mono text-slate-200 tabular-nums">
										Stock: {fr().stock.toLocaleString()}
									</span>
									<span class="text-slate-600">·</span>
									<span class="font-mono text-amber-200 tabular-nums">
										{fr().unlocked
											? `Rate ${fr().spendRate} (×${fr().rateMultiplier.toFixed(2)} speed, max ×${1 + fr().maxBoost})`
											: `Locked (max ×${1 + fr().maxBoost})`}
									</span>
								</div>
							)}
						</Show>

						{/* Attunement: Mana Pool, Regen & Derived Arcane Pulse Damage */}
						<Show when={bonusSummary().mana}>
							{(m) => (
								<div
									data-testid="attunement-mana-summary"
									class="flex flex-wrap items-center gap-2 rounded-lg border border-sky-400/25 bg-sky-500/8 px-2.5 py-1.5 text-xs"
								>
									<StatBreakdownPopover
										testId="attunement-max-mana"
										shortLabel="Mana Pool"
										breakdown={m().maxMana}
										displayValue={`${Math.round(m().maxMana.effectiveValue).toLocaleString()}`}
										isCodexMode={session.activeSave() === null}
										tone="sky"
									/>
									<StatBreakdownPopover
										testId="attunement-mana-regen"
										shortLabel="Regen/s"
										breakdown={m().manaRegen}
										displayValue={`${Number(m().manaRegen.effectiveValue.toFixed(2))}/s`}
										isCodexMode={session.activeSave() === null}
										tone="sky"
									/>
									<StatBreakdownPopover
										testId="attunement-pulse-dmg"
										shortLabel="Arcane Pulse"
										breakdown={m().arcanePulseFlatDamage}
										displayValue={`+${Math.round(m().arcanePulseFlatDamage.effectiveValue)}`}
										isCodexMode={session.activeSave() === null}
										tone="amber"
									/>
								</div>
							)}
						</Show>

						{/* Active Per-Skill Elixir */}
						<Show when={bonusSummary().activeElixir}>
							{(el) => (
								<a
									href={`/items/${el().itemId}`}
									data-testid="active-elixir-badge"
									class="inline-flex items-center gap-1.5 rounded-lg border border-purple-400/30 bg-purple-500/10 px-2.5 py-1.5 text-xs text-purple-200 hover:border-purple-400/60"
								>
									<span class="font-medium">Elixir: {el().name}</span>
									<span class="font-mono text-[11px] tabular-nums">
										({el().ownedQty.toLocaleString()} owned)
									</span>
								</a>
							)}
						</Show>

						{/* Active Runic Cauldron Buff */}
						<Show when={bonusSummary().cauldron.active}>
							<div
								data-testid="active-cauldron-badge"
								class="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5 text-xs text-amber-200"
							>
								<Icon name="flame" class="h-3.5 w-3.5" />
								<span>
									Cauldron T{bonusSummary().cauldron.tier}:{" "}
									<strong class="font-mono tabular-nums">
										{bonusSummary().cauldron.buffLabel}
									</strong>
								</span>
							</div>
						</Show>
					</div>

					{/* Skill Milestones Strip (Lv 10 -> 100) */}
					<div class="mt-4 border-t border-slate-800/80 pt-3">
						<div class="mb-2 flex flex-wrap items-center justify-between gap-2">
							<h2 class="text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
								Skill Milestones (Lv 10 – 100)
							</h2>
							<Show when={bonusSummary().swappedWithSkillId != null}>
								<span
									data-testid="altered-world-swap-badge"
									class="rounded-full border border-purple-400/40 bg-purple-500/15 px-2 py-0.5 text-[10px] font-medium text-purple-200"
								>
									Altered World Swap: from{" "}
									{
										catalog.skillById.get(bonusSummary().swappedWithSkillId!)
											?.name
									}
								</span>
							</Show>
						</div>
						<div
							data-testid="milestones-strip"
							class="grid grid-cols-2 gap-1.5 sm:grid-cols-5"
						>
							<For each={bonusSummary().milestones}>
								{(ms) => (
									<div
										data-testid={`milestone-${ms.level}`}
										data-unlocked={ms.unlocked ? "true" : "false"}
										class={[
											"rounded-lg border px-2 py-1.5 text-[11px] transition",
											ms.unlocked
												? "border-emerald-500/35 bg-emerald-500/10 text-emerald-100"
												: "border-slate-800/90 bg-slate-900/55 text-slate-400",
										].join(" ")}
									>
										<div class="flex items-center justify-between gap-1">
											<span class="font-mono text-[10px] font-semibold tabular-nums">
												Lv {ms.level}
											</span>
											<span
												class={[
													"font-mono text-[11px] font-semibold tabular-nums",
													ms.unlocked
														? "text-emerald-300"
														: "text-amber-300/90",
												].join(" ")}
											>
												{ms.formattedValue}
											</span>
										</div>
										<div class="mt-0.5 truncate text-[10px] opacity-85">
											{ms.label}
										</div>
									</div>
								)}
							</For>
						</div>
					</div>
				</header>

				{/* Specialized Stations (#20) & Card-Grid Skills (#18) */}
				<Show
					when={isCardGridSkill()}
					fallback={
						<SolidSwitch
							fallback={
								<div
									data-testid="specialized-station-placeholder"
									class="rounded-xl border border-slate-800/90 bg-[#0d1424]/90 p-5 text-xs text-slate-300"
								>
									<div class="flex items-center gap-2 text-sm font-semibold text-slate-100">
										<Icon name="sparkle" class="h-4 w-4 text-amber-300" />
										<span>
											{SPECIALIZED_SKILL_NOTES[selectedSkillId()]?.layout ??
												selectedSkill().name}
										</span>
									</div>
									<p class="mt-1.5 text-slate-400">
										{SPECIALIZED_SKILL_NOTES[selectedSkillId()]?.detail ??
											"Dedicated station layout coming in a follow-up ticket."}
									</p>
									<div class="mt-3 flex flex-wrap gap-2 font-mono text-[11px] text-slate-300 tabular-nums">
										<span class="rounded border border-slate-800 bg-slate-900/80 px-2 py-1">
											Catalog Actions: {visibleSkillActions().length}
										</span>
										<span class="rounded border border-slate-800 bg-slate-900/80 px-2 py-1">
											Milestones Loaded: {bonusSummary().milestones.length}/10
										</span>
										<Show when={selectedSkill().actionLevelBonuses.length > 0}>
											<span class="rounded border border-slate-800 bg-slate-900/80 px-2 py-1">
												AL Bonus Rules:{" "}
												{selectedSkill().actionLevelBonuses.length}
											</span>
										</Show>
									</div>
								</div>
							}
						>
							<Match when={selectedSkillId() === 6}>
								<MeditationStation
									hideLocked={hideLocked()}
									highlightedActionId={deepLinkedActionId()}
								/>
							</Match>
							<Match when={selectedSkillId() === 8}>
								<SummoningStation hideLocked={hideLocked()} />
							</Match>
							<Match when={selectedSkillId() === 10}>
								<SigilryStation
									hideLocked={hideLocked()}
									highlightedActionId={deepLinkedActionId()}
								/>
							</Match>
							<Match when={selectedSkillId() === 9}>
								<ChronomancyStation
									hideLocked={hideLocked()}
									highlightedActionId={deepLinkedActionId()}
								/>
							</Match>
						</SolidSwitch>
					}
				>
					<Show when={categories().length > 2}>
						<Tabs
							value={selectedCategory()}
							onChange={(val) => setSelectedCategory(val)}
							aria-label="Action Categories"
						>
							<Tabs.List
								data-testid="category-filter-pills"
								class="flex flex-wrap items-center gap-1.5"
							>
								<For each={categories()}>
									{(cat) => (
										<Tabs.Trigger
											value={cat}
											data-testid={`category-pill-${cat}`}
											class={[
												"cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition",
												selectedCategory() === cat
													? "border-amber-400/50 bg-amber-400/15 text-amber-200"
													: "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-slate-100",
											].join(" ")}
										>
											{CATEGORY_LABELS[cat] ?? cat}
										</Tabs.Trigger>
									)}
								</For>
							</Tabs.List>
						</Tabs>
					</Show>

					{/* Responsive 2–3 Column Action Cards */}
					<Show
						when={filteredActions().length > 0}
						fallback={
							<div class="rounded-xl border border-slate-800 bg-[#0d1424]/80 p-6 text-center text-xs text-slate-400">
								All actions in this filter are locked. Turn off{" "}
								<strong class="text-slate-200">Hide Locked</strong> to inspect
								locked entries.
							</div>
						}
					>
						<div
							data-testid="action-cards-grid"
							class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
						>
							<For each={filteredActions()}>
								{(entry) => (
									<ActionCard
										action={entry.action}
										stats={entry.stats}
										highlighted={deepLinkedActionId() === entry.action.id}
										skillColor={selectedSkill().color}
										ownedQty={ownedQty}
									/>
								)}
							</For>
						</div>
					</Show>
				</Show>
			</section>
		</div>
	);
}
