import { createMemo, createSignal, For, Show } from "solid-js";
import type { Catalog } from "../../domain/catalog";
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

const CHIP_VARIANT_CLASSES = {
	input: "border-slate-700/80 bg-slate-900/80 text-slate-200 hover:border-sky-400/50 hover:text-sky-200",
	output: "border-emerald-500/25 bg-emerald-500/8 text-emerald-200 hover:border-emerald-400/60",
	failure: "border-rose-500/25 bg-rose-500/8 text-rose-200 hover:border-rose-400/60",
	extra: "border-purple-500/25 bg-purple-500/8 text-purple-200 hover:border-purple-400/60",
} as const;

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
	variant?: keyof typeof CHIP_VARIANT_CLASSES;
}) {
	const itemName = props.catalog.itemById.get(props.itemId)?.name ?? `Item #${props.itemId}`;
	const chipClass = `inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] transition ${
		CHIP_VARIANT_CLASSES[props.variant ?? "extra"]
	}`;
	const ownedQty = () => (props.save ? (props.save.inventory.get(props.itemId) ?? 0) : null);

	return (
		<a
			href={`/items/${props.itemId}`}
			data-testid={`item-chip-${props.itemId}`}
			class={chipClass}
		>
			<span class="max-w-36 truncate font-medium">{itemName}</span>
			{props.amount != null && props.amount > 1 && (
				<span class="font-mono text-[10px] opacity-85 tabular-nums">×{props.amount}</span>
			)}
			{props.chance != null && props.chance < 1 && (
				<span class="font-mono text-[10px] text-amber-300/90 tabular-nums">
					{formatChancePct(props.chance)}
				</span>
			)}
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
	unlockDiscount: number;
}

export function ActionCard(props: ActionCardProps) {
	const session = useSession();
	// ActionCard is keyed by immutable ActionDef reference in SkillsView's <For>
	const action = props.action;
	const baseUnlockGold = getUnlockGold(action);
	const hasOutputs = action.itemOutputs.length > 0;
	const hasInputs = action.itemInputs.length > 0;
	const hasSelectable = action.selectableInputs.length > 0;
	const hasExtraOrFail = action.chromaticRuneId != null || action.failureOutputs.length > 0;
	const hasXp = (action.baseXp ?? 0) > 0;

	const [showAllReagents, setShowAllReagents] = createSignal(false);

	const isLocked = () => !props.stats.unlocked;
	const unlockGold = createMemo(() => {
		if (!isLocked() || baseUnlockGold <= 0) return 0;
		if (!session.activeSave()) return baseUnlockGold;
		return Math.max(1, Math.floor(baseUnlockGold / props.unlockDiscount));
	});

	const visibleReagents = () =>
		showAllReagents() ? action.selectableInputs : action.selectableInputs.slice(0, 4);

	return (
		<article
			id={`action-card-${action.id}`}
			data-testid={`action-card-${action.id}`}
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
								{action.name}
							</h3>
							{action.category && (
								<span
									class={`rounded-full border px-1.5 py-px text-[10px] font-medium capitalize ${
										CATEGORY_BADGE_TONES[action.category] ??
										"border-slate-700 bg-slate-800/70 text-slate-300"
									}`}
								>
									{SKILL_CATEGORY_LABELS[action.category] ?? action.category}
								</span>
							)}
						</div>
						<p class="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
							{action.description}
						</p>
					</div>

					<div class="flex shrink-0 flex-col items-end gap-1">
						<Show
							when={!isLocked()}
							fallback={
								<span
									data-testid={`action-locked-badge-${action.id}`}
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
										Lv {action.progressionLevel}
									</span>
								}
							>
								<span class="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-200 tabular-nums">
									AL {props.stats.actionLevel}/100
								</span>
							</Show>
						</Show>

						<Show when={unlockGold() > 0}>
							<span class="inline-flex items-center gap-1 font-mono text-[10px] text-amber-300/90 tabular-nums">
								<GoldAmount amount={unlockGold()} iconClass="h-3 w-3 shrink-0" />
								<Show when={unlockGold() !== baseUnlockGold}>
									<GoldAmount
										amount={baseUnlockGold}
										class="text-slate-500 line-through"
										iconClass="h-2.5 w-2.5 shrink-0"
									/>
								</Show>{" "}
								· Req Lv {action.progressionLevel}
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
						testId={`stat-time-${action.id}`}
						shortLabel="Time"
						breakdown={props.stats.duration}
						isCodexMode={props.stats.isCodexMode}
						badge={compressionBadge(props.stats.compression)}
						tone={props.stats.compression > 1 ? "amber" : "default"}
					/>

					{hasXp && (
						<StatBreakdownPopover
							testId={`stat-xp-${action.id}`}
							shortLabel="XP"
							breakdown={props.stats.xp}
							displayValue={formatInt(props.stats.xp.effectiveValue)}
							isCodexMode={props.stats.isCodexMode}
							tone="sky"
						/>
					)}

					{hasOutputs && (
						<StatBreakdownPopover
							testId={`stat-output-${action.id}`}
							shortLabel="Output"
							breakdown={props.stats.output}
							isCodexMode={props.stats.isCodexMode}
							tone="emerald"
						/>
					)}

					{props.stats.preserveApplicable && (
						<StatBreakdownPopover
							testId={`stat-preserve-${action.id}`}
							shortLabel="Preserve"
							breakdown={props.stats.preserve}
							isCodexMode={props.stats.isCodexMode}
							tone="purple"
						/>
					)}

					{action.successRate != null && props.stats.successRate && (
						<StatBreakdownPopover
							testId={`stat-success-${action.id}`}
							shortLabel="Success"
							breakdown={props.stats.successRate}
							isCodexMode={props.stats.isCodexMode}
							tone="amber"
						/>
					)}

					{action.manaCost != null && props.stats.manaCost && (
						<StatBreakdownPopover
							testId={`stat-mana-${action.id}`}
							shortLabel="Mana"
							breakdown={props.stats.manaCost}
							displayValue={`${Number(props.stats.manaCost.effectiveValue.toFixed(1))}`}
							isCodexMode={props.stats.isCodexMode}
							tone="sky"
						/>
					)}

					{action.chromaticRuneId != null && props.stats.chromaticChance && (
						<StatBreakdownPopover
							testId={`stat-chromatic-${action.id}`}
							shortLabel="Chromatic"
							breakdown={props.stats.chromaticChance}
							isCodexMode={props.stats.isCodexMode}
							tone="purple"
						/>
					)}

					{props.stats.wizardXp && (
						<StatBreakdownPopover
							testId={`stat-wizxp-${action.id}`}
							shortLabel="Wiz XP"
							breakdown={props.stats.wizardXp}
							displayValue={formatInt(props.stats.wizardXp.effectiveValue)}
							isCodexMode={props.stats.isCodexMode}
							tone="amber"
						/>
					)}

					<Show when={!props.stats.isCodexMode && props.stats.echo.effectiveValue > 0}>
						<StatBreakdownPopover
							testId={`stat-echo-${action.id}`}
							shortLabel="Echo"
							breakdown={props.stats.echo}
							isCodexMode={props.stats.isCodexMode}
							tone="amber"
						/>
					</Show>
				</div>

				{/* Inputs, Selectable Reagents, Outputs, Failure & Chromatic */}
				<div class="space-y-2 border-t border-slate-800/80 pt-2.5 text-[11px]">
					{hasInputs && (
						<div class="space-y-1">
							<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
								Requires
							</div>
							<div class="flex flex-wrap gap-1">
								{action.itemInputs.map((inp) => (
									<ActionItemChip
										catalog={session.catalog}
										save={session.activeSave()}
										itemId={inp.itemId}
										amount={inp.amount}
										variant="input"
									/>
								))}
							</div>
						</div>
					)}

					{hasSelectable && (
						<div class="space-y-1">
							<div class="flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
								<span>Reagent (Any 1 of {action.selectableInputs.length})</span>
								{action.selectableInputs.length > 4 && (
									<button
										type="button"
										onClick={() => setShowAllReagents((v) => !v)}
										class="cursor-pointer font-normal text-amber-300 normal-case hover:underline"
									>
										{showAllReagents()
											? "Show fewer"
											: `+${action.selectableInputs.length - 4} more`}
									</button>
								)}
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
					)}

					{hasOutputs && (
						<div class="space-y-1">
							<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
								Outputs
							</div>
							<div class="flex flex-wrap gap-1">
								{action.itemOutputs.map((out) => (
									<ActionItemChip
										catalog={session.catalog}
										save={session.activeSave()}
										itemId={out.itemId}
										amount={out.amount}
										chance={out.chance}
										variant="output"
									/>
								))}
							</div>
						</div>
					)}

					{hasExtraOrFail && (
						<div class="space-y-1">
							<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
								Extra / On Fail
							</div>
							<div class="flex flex-wrap gap-1">
								{action.chromaticRuneId != null && (
									<ActionItemChip
										catalog={session.catalog}
										save={session.activeSave()}
										itemId={action.chromaticRuneId}
										chance={
											props.stats.chromaticChance &&
											props.stats.chromaticChance.effectiveValue > 0
												? props.stats.chromaticChance.effectiveValue
												: undefined
										}
										variant="extra"
									/>
								)}
								{action.failureOutputs.map((fail) => (
									<ActionItemChip
										catalog={session.catalog}
										save={session.activeSave()}
										itemId={fail.itemId}
										amount={fail.amount}
										variant="failure"
									/>
								))}
							</div>
						</div>
					)}
				</div>
			</div>
		</article>
	);
}
