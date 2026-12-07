import { Popover } from "@kobalte/core/popover";
import { createSignal, For, Show } from "solid-js";
import type { BonusFactor, StatBreakdown } from "../domain/types";
import { Icon } from "./Icons";

export function formatBreakdownValue(value: number, unit: StatBreakdown["unit"]): string {
	switch (unit) {
		case "seconds":
			return value < 1 ? `${Math.round(value * 1000)} ms` : `${Number(value.toFixed(2))}s`;
		case "percent":
			return `${Number((value * 100).toFixed(1))}%`;
		case "multiplier":
			return `×${Number(value.toFixed(2))}`;
		case "xp":
			return `${Math.round(value).toLocaleString()} XP`;
		case "mana":
			return `${Number(value.toFixed(1))} Mana`;
		case "flat":
		default:
			return `${Number(value.toFixed(2)).toLocaleString()}`;
	}
}

function formatFactorDelta(
	factor: BonusFactor,
	unit: StatBreakdown["unit"],
	baseValue: number,
): string {
	if (factor.channel === "multiplicative") {
		return `×${Number(factor.value.toFixed(3))}`;
	}
	if (unit === "flat" && baseValue === 0 && factor.bonusId !== 2100) {
		const sign = factor.value >= 0 ? "+" : "";
		return `${sign}${Number(factor.value.toFixed(2))}`;
	}
	const pct = factor.value * 100;
	const sign = pct >= 0 ? "+" : "";
	return `${sign}${Number(pct.toFixed(2))}%`;
}

const SOURCE_BADGE_LABELS: Record<string, string> = {
	milestone: "Milestone",
	concept: "Concept",
	mercantile: "Mercantile",
	guildShop: "Guild",
	shop: "Shop",
	spirit: "Spirit",
	wizard: "Wizard",
	chronomancy: "Era",
	cauldron: "Cauldron",
	sigil: "Sigil",
	artifact: "Artifact",
	aspect: "Aspect",
	tome: "Tome",
	elixir: "Elixir",
	tonic: "Tonic",
	diplomacy: "Diplomacy",
	overflow: "Overflow",
	astralWeb: "Astral",
	vip: "VIP",
	iap: "IAP",
	actionLevel: "AL",
	research: "Field Res.",
	attunement: "Synergy",
	compression: "Compress",
	completion: "Comp.",
	skill: "Skill",
};

export interface StatBreakdownPopoverProps {
	breakdown: StatBreakdown;
	shortLabel: string;
	displayValue?: string;
	isCodexMode?: boolean;
	badge?: string;
	tone?: "default" | "amber" | "sky" | "emerald" | "purple" | "rose";
	testId?: string;
}

const TONE_CLASSES: Record<NonNullable<StatBreakdownPopoverProps["tone"]>, string> = {
	default: "border-slate-700/80 bg-slate-900/75 text-slate-200 hover:border-slate-500",
	amber: "border-amber-400/25 bg-amber-400/8 text-amber-200 hover:border-amber-400/50",
	sky: "border-sky-400/25 bg-sky-400/8 text-sky-200 hover:border-sky-400/50",
	emerald: "border-emerald-400/25 bg-emerald-400/8 text-emerald-200 hover:border-emerald-400/50",
	purple: "border-purple-400/25 bg-purple-400/8 text-purple-200 hover:border-purple-400/50",
	rose: "border-rose-400/25 bg-rose-400/8 text-rose-200 hover:border-rose-400/50",
};

const TRIGGER_BASE_CLASS =
	"inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition focus:ring-1 focus:ring-amber-400/60 focus:outline-none";

function ActiveStatBreakdownPopover(props: StatBreakdownPopoverProps) {
	const [open, setOpen] = createSignal(true);

	const valueText = () =>
		props.displayValue ??
		formatBreakdownValue(props.breakdown.effectiveValue, props.breakdown.unit);

	const hasFactors = () => props.breakdown.factors.length > 0;

	const triggerClass = () => `${TRIGGER_BASE_CLASS} ${TONE_CLASSES[props.tone ?? "default"]}`;

	const showCombinedMultiplier = () => {
		const b = props.breakdown;
		return (
			b.unit === "seconds" ||
			b.unit === "multiplier" ||
			b.unit === "xp" ||
			b.unit === "mana" ||
			b.multiplicativeProduct !== 1
		);
	};

	return (
		<Popover open={open()} onOpenChange={setOpen} placement="top-start" gutter={6}>
			<Popover.Trigger type="button" data-testid={props.testId} class={triggerClass()}>
				<span class="text-[10px] font-medium text-slate-400">{props.shortLabel}</span>
				<span class="font-mono font-semibold tabular-nums">{valueText()}</span>
				{props.badge && (
					<span class="rounded bg-amber-400/20 px-1 py-0.5 font-mono text-[9px] font-semibold text-amber-200 tabular-nums">
						{props.badge}
					</span>
				)}
				{!props.isCodexMode && hasFactors() && (
					<span aria-hidden="true" class="h-1.5 w-1.5 rounded-full bg-emerald-400/90" />
				)}
			</Popover.Trigger>

			<Popover.Portal>
				<Popover.Content
					data-testid="stat-breakdown-popover"
					class="kb-popover-content z-50 w-76 max-w-[92vw] rounded-lg border border-slate-700/90 bg-[#0b111f] p-3 text-xs text-slate-200 shadow-2xl"
				>
					<div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
						<Popover.Title class="font-semibold text-slate-100">
							{props.breakdown.label}
						</Popover.Title>
						<Popover.CloseButton
							aria-label="Close breakdown"
							class="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100"
						>
							<Icon name="close" class="h-3.5 w-3.5" />
						</Popover.CloseButton>
					</div>

					<div class="mt-2 space-y-1.5">
						<div class="flex items-center justify-between text-[11px]">
							<span class="text-slate-400">Base</span>
							<span class="font-mono text-slate-200 tabular-nums">
								{formatBreakdownValue(
									props.breakdown.baseValue,
									props.breakdown.unit,
								)}
							</span>
						</div>

						<Show
							when={hasFactors()}
							fallback={
								<div class="rounded border border-slate-800/90 bg-slate-900/50 px-2 py-1.5 text-[11px] text-slate-400">
									{props.isCodexMode
										? "Base Value (Codex mode). Import a save to inspect active Bonus Factors."
										: "No active Bonus Factors modifying this stat."}
								</div>
							}
						>
							<div class="max-h-48 space-y-1 overflow-y-auto border-y border-slate-800/90 py-1.5">
								<For each={props.breakdown.factors}>
									{(factor) => (
										<div class="flex items-center justify-between gap-2 text-[11px]">
											<div class="flex min-w-0 items-center gap-1.5">
												<span class="shrink-0 rounded bg-slate-800/90 px-1 py-0.5 text-[9px] font-medium text-slate-400">
													{SOURCE_BADGE_LABELS[factor.sourceCategory] ??
														factor.sourceCategory}
												</span>
												<span class="truncate text-slate-300">
													{factor.label}
												</span>
											</div>
											<span
												class={[
													"shrink-0 font-mono font-medium tabular-nums",
													factor.channel === "multiplicative"
														? "text-emerald-300"
														: factor.value < 0
															? "text-sky-300"
															: "text-amber-300",
												].join(" ")}
											>
												{formatFactorDelta(
													factor,
													props.breakdown.unit,
													props.breakdown.baseValue,
												)}
											</span>
										</div>
									)}
								</For>
							</div>

							<div class="flex items-center justify-between text-[11px]">
								<span class="text-slate-400">Combined</span>
								<span class="font-mono text-slate-200 tabular-nums">
									<Show
										when={showCombinedMultiplier()}
										fallback={
											props.breakdown.unit === "flat" ||
											props.breakdown.unit === "mana"
												? `${props.breakdown.additiveSum >= 0 ? "+" : ""}${Number(props.breakdown.additiveSum.toFixed(2))}`
												: `${props.breakdown.additiveSum >= 0 ? "+" : ""}${Number((props.breakdown.additiveSum * 100).toFixed(2))}%`
										}
									>
										×{Number(props.breakdown.combinedMultiplier.toFixed(3))}
									</Show>
								</span>
							</div>
						</Show>

						<div class="flex items-center justify-between border-t border-slate-800 pt-1.5 text-xs font-semibold">
							<span class="text-slate-200">
								{props.isCodexMode ? "Base Value" : "Effective Value"}
							</span>
							<span class="font-mono text-amber-300 tabular-nums">{valueText()}</span>
						</div>

						<Show when={props.breakdown.note}>
							{(note) => (
								<div class="rounded bg-amber-400/10 px-2 py-1 text-[10px] text-amber-200">
									{note()}
								</div>
							)}
						</Show>
					</div>
				</Popover.Content>
			</Popover.Portal>
		</Popover>
	);
}

export function StatBreakdownPopover(props: StatBreakdownPopoverProps) {
	const [activated, setActivated] = createSignal(false);

	return (
		<Show
			when={activated()}
			fallback={
				<button
					type="button"
					data-testid={props.testId}
					aria-haspopup="dialog"
					aria-expanded="false"
					onClick={() => setActivated(true)}
					class={`${TRIGGER_BASE_CLASS} ${TONE_CLASSES[props.tone ?? "default"]}`}
				>
					<span class="text-[10px] font-medium text-slate-400">{props.shortLabel}</span>
					<span class="font-mono font-semibold tabular-nums">
						{props.displayValue ??
							formatBreakdownValue(
								props.breakdown.effectiveValue,
								props.breakdown.unit,
							)}
					</span>
					{props.badge && (
						<span class="rounded bg-amber-400/20 px-1 py-0.5 font-mono text-[9px] font-semibold text-amber-200 tabular-nums">
							{props.badge}
						</span>
					)}
					{!props.isCodexMode && props.breakdown.factors.length > 0 && (
						<span aria-hidden="true" class="h-1.5 w-1.5 rounded-full bg-emerald-400/90" />
					)}
				</button>
			}
		>
			<ActiveStatBreakdownPopover {...props} />
		</Show>
	);
}
