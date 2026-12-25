import { createMemo, createSignal, For, Show } from "solid-js";
import { evaluateActionStats } from "../../domain/bonusEngine";
import { SKILL_IDS } from "../../domain/ids";
import type { ActionDef } from "../../domain/types";
import { useSession } from "../../state/sessionContext";
import { compressionBadge, formatInt } from "../../ui/format";
import { getElementBarColor } from "../../ui/themes";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import { GoldAmount } from "../ui/GoldAmount";
import { StructuredItemRow } from "../ui/StructuredItemRow";

export const SKILL_CATEGORY_LABELS: Record<string, string> = {
	all: "All",
	study: "Study",
	fire: "Fire",
	ice: "Ice",
	lightning: "Lightning",
	tomes: "Spell Tomes",
	potions: "Flasks",
	tonics: "Tonics",
	elixirs: "Elixirs",
	lecture: "Lectures",
};

function getUnlockGold(action: ActionDef): number {
	if (action.unlockGoldCost == null) return 0;
	if (typeof action.unlockGoldCost === "number") return action.unlockGoldCost;
	return action.unlockGoldCost.gold ?? 0;
}

const CATEGORY_BADGE_TONES: Record<string, string> = {
	fire: "border-rose-500/35 bg-rose-500/10 text-rose-300",
	ice: "border-sky-500/35 bg-sky-500/10 text-sky-300",
	lightning: "border-amber-400/35 bg-amber-400/10 text-amber-200",
	tomes: "border-purple-400/35 bg-purple-400/10 text-purple-200",
	elixirs: "border-purple-400/35 bg-purple-400/10 text-purple-200",
	potions: "border-emerald-400/35 bg-emerald-400/10 text-emerald-200",
	tonics: "border-cyan-400/35 bg-cyan-400/10 text-cyan-200",
};

const CHROMATIC_BADGE = {
	label: "Chromatic",
	className: "border-purple-500/35 bg-purple-500/12 text-purple-200",
} as const;

const FAILURE_BADGE = {
	label: "On Fail",
	className: "border-rose-500/35 bg-rose-500/12 text-rose-200",
} as const;

export interface ActionCardProps {
	action: ActionDef;
	highlighted: boolean;
	skillColor: string;
	unlockDiscount: number;
}

export function ActionCard(props: ActionCardProps) {
	const session = useSession();
	const stats = createMemo(() =>
		evaluateActionStats(session.catalog, session.effectiveSave(), props.action.id),
	);

	const baseUnlockGold = () => getUnlockGold(props.action);
	const hasOutputs = () => props.action.itemOutputs.length > 0;
	const hasInputs = () => props.action.itemInputs.length > 0;
	const hasSelectable = () => props.action.selectableInputs.length > 0;
	const hasExtraOrFail = () =>
		props.action.chromaticRuneId != null || props.action.failureOutputs.length > 0;
	const hasAnyItemSection = () =>
		hasInputs() || hasSelectable() || hasOutputs() || hasExtraOrFail();
	const hasXp = () => (props.action.baseXp ?? 0) > 0;

	const [showReagents, setShowReagents] = createSignal(false);

	const isLocked = () => !stats().unlocked;
	const progressBarColor = () => {
		if (
			props.action.skillId === SKILL_IDS.ATTUNEMENT ||
			props.action.skillId === SKILL_IDS.RUNECRAFT
		) {
			const categoryColor = getElementBarColor(props.action.category);
			if (categoryColor) return categoryColor;
			if (props.action.category === "tomes") {
				const outItemId = props.action.itemOutputs[0]?.itemId;
				const tomeElement =
					outItemId != null
						? session.catalog.tomeByItemId.get(outItemId)?.elementType
						: null;
				const tomeColor = getElementBarColor(tomeElement);
				if (tomeColor) return tomeColor;
			}
		}
		return props.skillColor;
	};
	const unlockGold = createMemo(() => {
		const base = baseUnlockGold();
		if (!isLocked() || base <= 0) return 0;
		if (!session.activeSave()) return base;
		return Math.max(1, Math.floor(base / props.unlockDiscount));
	});

	return (
		<article
			id={`action-card-${props.action.id}`}
			data-testid={`action-card-${props.action.id}`}
			data-locked={isLocked() ? "true" : "false"}
			class={[
				"cv-action-card flex flex-col justify-between rounded-xl border p-3.5 transition",
				props.highlighted
					? "border-amber-400/80 bg-obsidian-800 ring-2 ring-amber-400/30"
					: isLocked()
						? "border-slate-800/70 bg-obsidian-900/75 opacity-75 hover:opacity-95"
						: "border-slate-800/90 bg-obsidian-900/95 hover:border-slate-700",
			]}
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
										class={`rounded-full border px-1.5 py-px text-[10px] font-medium capitalize ${
											CATEGORY_BADGE_TONES[cat()] ??
											"border-slate-700 bg-slate-800/70 text-slate-300"
										}`}
									>
										{SKILL_CATEGORY_LABELS[cat()] ?? cat()}
									</span>
								)}
							</Show>
						</div>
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
								when={!stats().isCodexMode}
								fallback={
									<span class="rounded border border-slate-700/80 bg-slate-900/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
										Lv {props.action.progressionLevel}
									</span>
								}
							>
								<span class="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-200 tabular-nums">
									AL {stats().actionLevel}/100
								</span>
							</Show>
						</Show>

						<Show when={unlockGold() > 0}>
							<span class="inline-flex items-center gap-1 font-mono text-[10px] text-amber-300/90 tabular-nums">
								<GoldAmount amount={unlockGold()} iconClass="h-3 w-3 shrink-0" />
								<Show when={unlockGold() !== baseUnlockGold()}>
									<GoldAmount
										amount={baseUnlockGold()}
										class="text-slate-500 line-through"
										iconClass="h-2.5 w-2.5 shrink-0"
									/>
								</Show>{" "}
								· Req Lv {props.action.progressionLevel}
							</span>
						</Show>
					</div>
				</div>

				{/* Action Level Bar (Save-loaded mode) */}
				<Show when={!stats().isCodexMode && !isLocked()}>
					<div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
						<div
							data-testid={`action-progress-bar-${props.action.id}`}
							class="h-full rounded-full transition-all"
							style={{
								width: `${Math.min(100, stats().actionLevel)}%`,
								"background-color": progressBarColor(),
							}}
						/>
					</div>
				</Show>

				{/* Stat Breakdown Grid */}
				<div class="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
					<StatBreakdownPopover
						testId={`stat-time-${props.action.id}`}
						shortLabel="Time"
						breakdown={stats().duration}
						isCodexMode={stats().isCodexMode}
						badge={compressionBadge(stats().compression)}
						tone={stats().compression > 1 ? "amber" : "default"}
						triggerClass="w-full justify-between"
					/>

					<Show when={hasXp()}>
						<StatBreakdownPopover
							testId={`stat-xp-${props.action.id}`}
							shortLabel="XP"
							breakdown={stats().xp}
							displayValue={formatInt(stats().xp.effectiveValue)}
							isCodexMode={stats().isCodexMode}
							tone="sky"
							triggerClass="w-full justify-between"
						/>
					</Show>

					<Show when={hasOutputs()}>
						<StatBreakdownPopover
							testId={`stat-output-${props.action.id}`}
							shortLabel="Output"
							breakdown={stats().output}
							isCodexMode={stats().isCodexMode}
							tone="emerald"
							triggerClass="w-full justify-between"
						/>
					</Show>

					<Show when={stats().preserveApplicable}>
						<StatBreakdownPopover
							testId={`stat-preserve-${props.action.id}`}
							shortLabel="Preserve"
							breakdown={stats().preserve}
							isCodexMode={stats().isCodexMode}
							tone="purple"
							triggerClass="w-full justify-between"
						/>
					</Show>

					<Show when={props.action.successRate != null ? stats().successRate : null}>
						{(successRate) => (
							<StatBreakdownPopover
								testId={`stat-success-${props.action.id}`}
								shortLabel="Success"
								breakdown={successRate()}
								isCodexMode={stats().isCodexMode}
								tone="amber"
								triggerClass="w-full justify-between"
							/>
						)}
					</Show>

					<Show when={props.action.manaCost != null ? stats().manaCost : null}>
						{(manaCost) => (
							<StatBreakdownPopover
								testId={`stat-mana-${props.action.id}`}
								shortLabel="Mana"
								breakdown={manaCost()}
								displayValue={`${Number(manaCost().effectiveValue.toFixed(1))}`}
								isCodexMode={stats().isCodexMode}
								tone="sky"
								triggerClass="w-full justify-between"
							/>
						)}
					</Show>

					<Show when={props.action.chromaticRuneId != null ? stats().chromaticChance : null}>
						{(chromaticChance) => (
							<StatBreakdownPopover
								testId={`stat-chromatic-${props.action.id}`}
								shortLabel="Chromatic"
								breakdown={chromaticChance()}
								isCodexMode={stats().isCodexMode}
								tone="purple"
								triggerClass="w-full justify-between"
							/>
						)}
					</Show>

					<Show when={stats().wizardXp}>
						{(wizardXp) => (
							<StatBreakdownPopover
								testId={`stat-wizxp-${props.action.id}`}
								shortLabel="Wiz XP"
								breakdown={wizardXp()}
								displayValue={formatInt(wizardXp().effectiveValue)}
								isCodexMode={stats().isCodexMode}
								tone="amber"
								triggerClass="w-full justify-between"
							/>
						)}
					</Show>

					<Show when={!stats().isCodexMode && stats().echo.effectiveValue > 0}>
						<StatBreakdownPopover
							testId={`stat-echo-${props.action.id}`}
							shortLabel="Echo"
							breakdown={stats().echo}
							isCodexMode={stats().isCodexMode}
							tone="amber"
							triggerClass="w-full justify-between"
						/>
					</Show>
				</div>

				{/* Inputs, Selectable Reagents, Outputs, Failure & Chromatic */}
				<Show when={hasAnyItemSection()}>
					<div class="space-y-2.5 border-t border-slate-800/80 pt-2.5 text-[11px]">
						<Show when={hasInputs()}>
							<div class="space-y-1">
								<div class="flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
									<span>Requires</span>
									<span>{session.activeSave() ? "Qty / Owned" : "Qty"}</span>
								</div>
								<div class="space-y-1">
									<For each={props.action.itemInputs}>
										{(inp) => (
											<StructuredItemRow
												itemId={inp.itemId}
												amount={inp.amount}
											/>
										)}
									</For>
								</div>
							</div>
						</Show>

						<Show when={hasSelectable()}>
							<div class="space-y-1">
								<button
									type="button"
									data-testid={`reagents-toggle-${props.action.id}`}
									aria-expanded={showReagents() ? "true" : "false"}
									onClick={() => setShowReagents((v) => !v)}
									class="flex w-full cursor-pointer items-center justify-between rounded-md border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5 text-left text-[11px] transition hover:border-slate-700 hover:bg-slate-900/75 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none"
								>
									<span class="text-[10px] font-semibold tracking-wider text-slate-300 uppercase">
										Reagent (Any 1 of {props.action.selectableInputs.length})
									</span>
									<span class="shrink-0 font-medium text-amber-300/90">
										{showReagents() ? "Hide ▴" : "Show ▾"}
									</span>
								</button>

								<Show when={showReagents()}>
									<div class="space-y-1">
										<For each={props.action.selectableInputs}>
											{(inp) => (
												<StructuredItemRow
													itemId={inp.itemId}
													amount={inp.amount}
													extraTag={
														inp.outputMultiplier !== 1
															? `×${inp.outputMultiplier}`
															: undefined
													}
												/>
											)}
										</For>
									</div>
								</Show>
							</div>
						</Show>

						<Show when={hasOutputs()}>
							<div class="space-y-1">
								<div class="flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
									<span>Outputs</span>
									<span>
										{session.activeSave() ? "Owned / Chance" : "Chance"}
									</span>
								</div>
								<div class="space-y-1">
									<For each={props.action.itemOutputs}>
										{(out) => (
											<StructuredItemRow
												itemId={out.itemId}
												amount={out.amount > 1 ? out.amount : undefined}
												chance={out.chance}
											/>
										)}
									</For>
								</div>
							</div>
						</Show>

						<Show when={hasExtraOrFail()}>
							<div class="space-y-1">
								<div class="flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
									<span>Extra / On Fail</span>
								</div>
								<div class="space-y-1">
									<Show when={props.action.chromaticRuneId}>
										{(runeId) => {
											const chance = () => {
												const c = stats().chromaticChance?.effectiveValue ?? 0;
												return c > 0 ? c : undefined;
											};
											return (
												<StructuredItemRow
													itemId={runeId()}
													badge={CHROMATIC_BADGE}
													chance={chance()}
												/>
											);
										}}
									</Show>
									<For each={props.action.failureOutputs}>
										{(fail) => (
											<StructuredItemRow
												itemId={fail.itemId}
												amount={fail.amount}
												badge={FAILURE_BADGE}
											/>
										)}
									</For>
								</div>
							</div>
						</Show>
					</div>
				</Show>
			</div>
		</article>
	);
}
