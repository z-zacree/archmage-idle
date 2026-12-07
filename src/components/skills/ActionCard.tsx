import { createSignal, For, Show } from "solid-js";
import { getBonusEngine } from "../../domain/bonusEngine";
import type { Catalog } from "../../domain/catalog";
import { BONUS_IDS } from "../../domain/ids";
import type { ActionDef, ActionStats, EvaluatedSave } from "../../domain/types";
import { useSession } from "../../state/sessionContext";
import { compressionBadge, formatChancePct, formatInt } from "../../ui/format";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import { GoldAmount } from "../ui/GoldAmount";

export const SKILL_CATEGORY_LABELS: Record<string, string> = {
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

function getUnlockGold(action: ActionDef): number {
	if (action.unlockGoldCost == null) return 0;
	if (typeof action.unlockGoldCost === "number") return action.unlockGoldCost;
	return action.unlockGoldCost.gold ?? 0;
}

function ActionItemChip(props: {
	catalog: Catalog;
	save: EvaluatedSave | null;
	itemId: number;
	amount?: number;
	chance?: number;
	variant?: "input" | "output" | "extra" | "failure";
}) {
	const item = () => props.catalog.itemById.get(props.itemId);
	const ownedQty = () => (props.save ? (props.save.inventory.get(props.itemId) ?? 0) : null);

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
			]}
		>
			<span class="max-w-36 truncate font-medium">
				{item()?.name ?? `Item #${props.itemId}`}
			</span>
			<Show when={props.amount != null && props.amount > 1}>
				<span class="font-mono text-[10px] opacity-85 tabular-nums">×{props.amount}</span>
			</Show>
			<Show when={props.chance != null && props.chance < 1}>
				<span class="font-mono text-[10px] text-amber-300/90 tabular-nums">
					{formatChancePct(props.chance!)}
				</span>
			</Show>
			<Show when={ownedQty() !== null}>
				<span
					data-testid={`item-chip-owned-${props.itemId}`}
					class={[
						"rounded px-1 py-px font-mono text-[9px] tabular-nums",
						(ownedQty() ?? 0) > 0
							? "bg-slate-800/90 text-amber-200"
							: "bg-slate-950/70 text-slate-500",
					]}
				>
					{(ownedQty() ?? 0).toLocaleString()}
				</span>
			</Show>
		</a>
	);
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

export interface ActionCardProps {
	action: ActionDef;
	stats: ActionStats;
	highlighted: boolean;
	skillColor: string;
}

export function ActionCard(props: ActionCardProps) {
	const session = useSession();
	const [showAllReagents, setShowAllReagents] = createSignal(false);

	const baseUnlockGold = () => getUnlockGold(props.action);
	const isLocked = () => !props.stats.unlocked;
	const unlockGold = () => {
		if (!isLocked()) return 0;
		const base = baseUnlockGold();
		if (base <= 0) return 0;
		const save = session.activeSave();
		if (!save) return base;
		const discount = getBonusEngine(session.catalog, save).evaluateGlobal(
			BONUS_IDS.ACTION_UNLOCK_DISCOUNT,
			"archmage",
		).effectiveValue;
		return Math.max(1, Math.floor(base / Math.max(1e-6, discount)));
	};
	const hasOutputs = () => props.action.itemOutputs.length > 0;
	const hasInputs = () => props.action.itemInputs.length > 0;
	const hasSelectable = () => props.action.selectableInputs.length > 0;
	const visibleReagents = () =>
		showAllReagents()
			? props.action.selectableInputs
			: props.action.selectableInputs.slice(0, 4);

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
										class={[
											"rounded-full border px-1.5 py-px text-[10px] font-medium capitalize",
											CATEGORY_BADGE_TONES[cat()] ??
												"border-slate-700 bg-slate-800/70 text-slate-300",
										]}
									>
										{SKILL_CATEGORY_LABELS[cat()] ?? cat()}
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
						badge={compressionBadge(props.stats.compression)}
						tone={props.stats.compression > 1 ? "amber" : "default"}
					/>

					<Show when={(props.action.baseXp ?? 0) > 0}>
						<StatBreakdownPopover
							testId={`stat-xp-${props.action.id}`}
							shortLabel="XP"
							breakdown={props.stats.xp}
							displayValue={formatInt(props.stats.xp.effectiveValue)}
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
								displayValue={formatInt(wxp().effectiveValue)}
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
										<ActionItemChip
											catalog={session.catalog}
											save={session.activeSave()}
											itemId={inp.itemId}
											amount={inp.amount}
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
										class="cursor-pointer font-normal text-amber-300 normal-case hover:underline"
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
										<ActionItemChip
											catalog={session.catalog}
											save={session.activeSave()}
											itemId={inp.itemId}
											amount={inp.amount}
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
										<ActionItemChip
											catalog={session.catalog}
											save={session.activeSave()}
											itemId={out.itemId}
											amount={out.amount}
											chance={out.chance}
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
										<ActionItemChip
											catalog={session.catalog}
											save={session.activeSave()}
											itemId={chromId()}
											chance={
												props.stats.chromaticChance &&
												props.stats.chromaticChance.effectiveValue > 0
													? props.stats.chromaticChance.effectiveValue
													: undefined
											}
											variant="extra"
										/>
									)}
								</Show>
								<For each={props.action.failureOutputs}>
									{(fail) => (
										<ActionItemChip
											catalog={session.catalog}
											save={session.activeSave()}
											itemId={fail.itemId}
											amount={fail.amount}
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
