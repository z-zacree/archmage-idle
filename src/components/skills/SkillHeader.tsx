import { Switch } from "@kobalte/core/switch";
import { For, Show } from "solid-js";
import type { ReconstructedSkillState, SkillBonusSummary, SkillDef } from "../../domain/types";
import { useSession } from "../../state/sessionContext";
import { formatInt } from "../../ui/format";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";
import { GoldAmount } from "../ui/GoldAmount";

export interface SkillHeaderProps {
	skill: SkillDef;
	skillState: ReconstructedSkillState | null;
	bonusSummary: SkillBonusSummary;
	hideLocked: boolean;
	onHideLockedChange: (hide: boolean) => void;
	lockedCount: number;
}

export function SkillHeader(props: SkillHeaderProps) {
	const session = useSession();

	const spRatio = () => {
		const st = props.skillState;
		if (!st) return 0;
		return (st.skillPoints / Math.max(1, st.maxSkillPoints)) * 100;
	};

	return (
		<header
			data-testid="skill-header"
			class="rounded-xl border border-slate-800/90 bg-obsidian-900/95 p-4 shadow-md"
		>
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="min-w-0 space-y-1">
					<div class="flex flex-wrap items-center gap-2">
						<span
							aria-hidden="true"
							class="h-3 w-3 rounded-full"
							style={{ "background-color": props.skill.color }}
						/>
						<h1 class="font-display text-lg font-bold tracking-wide text-slate-50 sm:text-xl">
							{props.skill.name}
						</h1>
						<Show
							when={props.skillState}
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
									]}
								>
									{st().unlocked
										? `Skill Lv ${st().level} · ${st().milestonesUnlocked}/10 Milestones`
										: "Locked Skill"}
								</span>
							)}
						</Show>
					</div>
					<p class="text-xs text-slate-400">{props.skill.description}</p>
					<Show
						when={
							(!props.skillState || !props.skillState.unlocked) && props.skill.unlock
						}
					>
						{(u) => {
							const save = () => session.activeSave();
							const hasGold = () => save() != null && save()!.gold >= u().listedGold;
							const prereqSkill = () =>
								u().prerequisiteSkillId != null
									? session.catalog.skillById.get(u().prerequisiteSkillId!)
									: undefined;
							const hasPrereq = () =>
								save() != null &&
								u().prerequisiteSkillId != null &&
								Boolean(save()!.skills.get(u().prerequisiteSkillId!)?.unlocked);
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
										<Icon name="lock" class="h-3 w-3 text-amber-300/80" />
										Unlock Requirements:
									</span>
									<span
										data-testid="skill-unlock-cost"
										class={[
											"inline-flex items-center rounded-full border px-2 py-0.5 font-mono tabular-nums",
											hasGold()
												? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
												: "border-amber-400/30 bg-amber-400/10 text-amber-200",
										]}
									>
										<GoldAmount
											amount={u().listedGold}
											iconClass="h-3 w-3 shrink-0"
										/>
									</span>
									<Show when={prereqSkill()}>
										{(prereq) => (
											<span
												class={[
													"rounded-full border px-2 py-0.5",
													hasPrereq()
														? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
														: "border-slate-700 bg-slate-900/90 text-slate-300",
												]}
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
											]}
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
						checked={props.hideLocked}
						onChange={props.onHideLockedChange}
						data-testid="hide-locked-toggle"
						aria-checked={props.hideLocked ? "true" : "false"}
						class={[
							"inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
							props.hideLocked
								? "border-amber-400/50 bg-amber-400/15 text-amber-200"
								: "border-slate-700/90 bg-slate-900/80 text-slate-300 hover:border-slate-600",
						]}
					>
						<Switch.Input class="sr-only" />
						<Switch.Control
							class={[
								"inline-flex h-4 w-7 items-center rounded-full p-0.5 transition",
								props.hideLocked
									? "justify-end bg-amber-400/80"
									: "justify-start bg-slate-700",
							]}
						>
							<Switch.Thumb class="h-3 w-3 rounded-full bg-slate-950 shadow-sm" />
						</Switch.Control>
						<Switch.Label class="cursor-pointer select-none">Hide Locked</Switch.Label>
						<Show when={props.lockedCount > 0}>
							<span class="rounded bg-slate-800 px-1.5 py-px font-mono text-[10px] text-slate-300 tabular-nums">
								{props.lockedCount}
							</span>
						</Show>
					</Switch>
				</div>
			</div>

			{/* SP Progress Bar when save-loaded */}
			<Show when={props.skillState}>
				{(st) => (
					<div class="mt-3 space-y-1">
						<div class="flex items-center justify-between text-[11px] text-slate-400">
							<span>Skill Points</span>
							<span class="font-mono text-slate-200 tabular-nums">
								{st().skillPoints.toLocaleString()} /{" "}
								{st().maxSkillPoints.toLocaleString()} SP ({spRatio().toFixed(1)}%)
							</span>
						</div>
						<div
							aria-hidden="true"
							class="h-2 w-full overflow-hidden rounded-full bg-slate-800"
						>
							<div
								class="h-full rounded-full transition-all"
								style={{
									width: `${Math.min(100, spRatio())}%`,
									"background-color": props.skill.color,
								}}
							/>
						</div>
					</div>
				)}
			</Show>

			{/* Skill-Specific Summary Strip */}
			<div class="mt-3 flex flex-wrap gap-2">
				<Show when={props.bonusSummary.fieldResearch}>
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

				<Show when={props.bonusSummary.mana}>
					{(m) => (
						<div
							data-testid="attunement-mana-summary"
							class="flex flex-wrap items-center gap-2 rounded-lg border border-sky-400/25 bg-sky-500/8 px-2.5 py-1.5 text-xs"
						>
							<StatBreakdownPopover
								testId="attunement-max-mana"
								shortLabel="Mana Pool"
								breakdown={m().maxMana}
								displayValue={formatInt(m().maxMana.effectiveValue)}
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

				<Show when={props.bonusSummary.activeElixir}>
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

				<Show when={props.bonusSummary.cauldron.active}>
					<div
						data-testid="active-cauldron-badge"
						class="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5 text-xs text-amber-200"
					>
						<Icon name="flame" class="h-3.5 w-3.5" />
						<span>
							Cauldron T{props.bonusSummary.cauldron.tier + 1}:{" "}
							<strong class="font-mono tabular-nums">
								{props.bonusSummary.cauldron.buffLabel}
							</strong>
						</span>
					</div>
				</Show>
			</div>

			{/* Skill Milestones Strip (Lv 10 -> 100) */}
			<div class="mt-4 border-t border-slate-800/80 pt-3">
				<div class="mb-2 flex flex-wrap items-center justify-between gap-2">
					<h2 class="text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
						Skill Milestones (Lv 10 - 100)
					</h2>
					<Show when={props.bonusSummary.swappedWithSkillId}>
						{(swapId) => (
							<span
								data-testid="altered-world-swap-badge"
								class="rounded-full border border-purple-400/40 bg-purple-500/15 px-2 py-0.5 text-[10px] font-medium text-purple-200"
							>
								Altered World Swap: from{" "}
								{session.catalog.skillById.get(swapId())?.name}
							</span>
						)}
					</Show>
				</div>
				<div data-testid="milestones-strip" class="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
					<For each={props.bonusSummary.milestones}>
						{(ms) => (
							<div
								data-testid={`milestone-${ms.level}`}
								data-unlocked={ms.unlocked ? "true" : "false"}
								class={[
									"rounded-lg border px-2 py-1.5 text-[11px] transition",
									ms.unlocked
										? "border-emerald-500/35 bg-emerald-500/10 text-emerald-100"
										: "border-slate-800/90 bg-slate-900/55 text-slate-400",
								]}
							>
								<div class="flex items-center justify-between gap-1">
									<span class="font-mono text-[10px] font-semibold tabular-nums">
										Lv {ms.level}
									</span>
									<span
										class={[
											"font-mono text-[11px] font-semibold tabular-nums",
											ms.unlocked ? "text-emerald-300" : "text-amber-300/90",
										]}
									>
										{ms.formattedValue}
									</span>
								</div>
								<div class="mt-0.5 truncate text-[10px] opacity-85">{ms.label}</div>
							</div>
						)}
					</For>
				</div>
			</div>
		</header>
	);
}
