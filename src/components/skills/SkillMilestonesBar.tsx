import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import type { SkillBonusSummary } from "../../domain/types";
import { useSession } from "../../state/sessionContext";

export interface SkillMilestonesBarProps {
	skillId: number;
	hasSaveState: boolean;
	milestones: SkillBonusSummary["milestones"];
	swappedWithSkillId: number | null;
}

export function SkillMilestonesBar(props: SkillMilestonesBarProps) {
	const session = useSession();
	const [expanded, setExpanded] = createSignal(false);

	createEffect(
		() => props.skillId,
		(_id, prev) => {
			if (prev !== undefined) setExpanded(false);
		},
	);

	const overview = createMemo(() => {
		const total = props.milestones.length;
		const unlocked = props.milestones.filter((m) => m.unlocked).length;
		const next = props.milestones.find((m) => !m.unlocked) ?? null;
		return { total, unlocked, next };
	});

	return (
		<div class="mt-2.5 border-t border-slate-800/80 pt-2.5">
			<button
				type="button"
				data-testid="milestones-toggle"
				aria-expanded={expanded() ? "true" : "false"}
				onClick={() => setExpanded((v) => !v)}
				class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-slate-950/60 px-2.5 py-1.5 text-left text-xs transition hover:border-slate-700 hover:bg-slate-900/75 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none"
			>
				<div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
					<span class="shrink-0 font-mono text-[11px] font-semibold text-slate-200 tabular-nums">
						{props.hasSaveState
							? `Milestones: ${overview().unlocked}/${overview().total}`
							: `Skill Milestones (${overview().total})`}
					</span>

					<span aria-hidden="true" class="text-slate-600">
						·
					</span>

					<Show
						when={overview().next}
						fallback={
							<span class="truncate text-[11px] font-medium text-emerald-300">
								All {overview().total} unlocked
							</span>
						}
					>
						{(next) => (
							<span class="min-w-0 truncate text-[11px] text-slate-400">
								Next Lv{" "}
								<span class="font-mono text-slate-200 tabular-nums">
									{next().level}
								</span>
								:{" "}
								<span class="font-mono font-medium text-amber-300/90 tabular-nums">
									{next().formattedValue}
								</span>{" "}
								{next().label}
							</span>
						)}
					</Show>

					<Show when={props.swappedWithSkillId}>
						{(swapId) => (
							<span
								data-testid="altered-world-swap-badge"
								class="shrink-0 rounded-full border border-purple-400/40 bg-purple-500/15 px-2 py-px text-[10px] font-medium text-purple-200"
							>
								Altered World Swap: from{" "}
								{session.catalog.skillById.get(swapId())?.name}
							</span>
						)}
					</Show>
				</div>

				<span class="shrink-0 text-[11px] font-medium text-amber-300/90">
					{expanded() ? "Hide ▴" : "Show all ▾"}
				</span>
			</button>

			<Show when={expanded()}>
				<div
					data-testid="milestones-strip"
					class="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-5"
				>
					<For each={props.milestones} keyed={(ms) => ms.level}>
						{(ms) => (
							<div
								data-testid={`milestone-${ms().level}`}
								data-unlocked={ms().unlocked ? "true" : "false"}
								class={[
									"rounded-lg border px-2 py-1.5 text-[11px] transition",
									ms().unlocked
										? "border-emerald-500/35 bg-emerald-500/10 text-emerald-100"
										: "border-slate-800/90 bg-slate-900/55 text-slate-400",
								]}
							>
								<div class="flex items-center justify-between gap-1">
									<span class="font-mono text-[10px] font-semibold tabular-nums">
										Lv {ms().level}
									</span>
									<span
										class={[
											"font-mono text-[11px] font-semibold tabular-nums",
											ms().unlocked
												? "text-emerald-300"
												: "text-amber-300/90",
										]}
									>
										{ms().formattedValue}
									</span>
								</div>
								<div class="mt-0.5 truncate text-[10px] opacity-85">
									{ms().label}
								</div>
							</div>
						)}
					</For>
				</div>
			</Show>
		</div>
	);
}
