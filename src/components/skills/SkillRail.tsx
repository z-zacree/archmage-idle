import { createMemo, For, Show } from "solid-js";
import { computeEffectiveSkillUnlockGold } from "../../domain/bonusEngine";
import type { SkillDef } from "../../domain/types";
import { useSession } from "../../state/sessionContext";
import { formatGold } from "../../ui/format";
import { createMediaQuery } from "../../ui/useMediaQuery";
import { Icon } from "../Icons";
import { GoldAmount } from "../ui/GoldAmount";
import { SearchableDropdown, type SearchableDropdownOption } from "../ui/SearchableDropdown";

export interface SkillRailProps {
	skills: SkillDef[];
	selectedSkillId: number;
	onSelectSkill: (skillId: number) => void;
	isCardGridSkillId: (skillId: number) => boolean;
}

export function SkillRail(props: SkillRailProps) {
	const session = useSession();
	const isDesktop = createMediaQuery("(min-width: 768px)");

	const dropdownOptions = createMemo<SearchableDropdownOption[]>(() => {
		const save = session.activeSave();
		return props.skills.map((skill) => {
			const st = save?.skills.get(skill.id);
			const unlocked = st ? st.unlocked : skill.unlock == null;

			let rightLabel: string;
			if (!unlocked) {
				rightLabel = skill.unlock
					? formatGold(computeEffectiveSkillUnlockGold(session.catalog, save, skill))
					: "Locked";
			} else if (st) {
				rightLabel = `Lv ${st.level}`;
			} else if (props.isCardGridSkillId(skill.id)) {
				const count = (session.catalog.actionsBySkillId.get(skill.id) ?? []).filter(
					(a) => !a.hiddenFromActionLists,
				).length;
				rightLabel = `${count}`;
			} else {
				rightLabel = "Station";
			}

			return {
				id: skill.id,
				label: skill.name,
				dotColor: skill.color,
				rightLabel,
				locked: !unlocked,
				testId: `skill-rail-option-${skill.id}`,
			};
		});
	});

	return (
		<Show
			when={isDesktop()}
			fallback={
				<SearchableDropdown
					options={dropdownOptions()}
					selectedId={props.selectedSkillId}
					onSelect={props.onSelectSkill}
					placeholder="Search skills..."
					ariaLabel="Select Skill"
					triggerTestId="skill-rail-dropdown-trigger"
					searchTestId="skill-rail-dropdown-search"
					listTestId="skill-rail-dropdown-list"
					emptyMessage="No matching skills."
				/>
			}
		>
			<aside
				aria-label="Skills Rail"
				data-testid="skills-rail"
				class="w-full shrink-0 rounded-xl border border-slate-800/90 bg-obsidian-900/95 p-2 md:sticky md:top-4 md:w-56"
			>
				<div class="mb-2 flex items-center justify-between px-2 pt-1">
					<h2 class="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
						Skills
					</h2>
					<span class="font-mono text-[10px] text-slate-500 tabular-nums">
						{session.activeSave()
							? `${session.activeSave()!.completion.unlockedSkills}/${session.catalog.skills.length}`
							: `${session.catalog.skills.length} · Codex`}
					</span>
				</div>
				<div class="flex flex-col gap-1.5">
					<For each={props.skills}>
						{(skill) => {
							const st = () => session.activeSave()?.skills.get(skill.id);
							const unlocked = () => {
								const s = st();
								return s ? s.unlocked : skill.unlock == null;
							};
							const active = () => props.selectedSkillId === skill.id;
							const ratio = () => {
								const s = st();
								if (!s) return 0;
								return Math.min(
									100,
									(s.skillPoints / Math.max(1, s.maxSkillPoints)) * 100,
								);
							};

							return (
								<button
									type="button"
									aria-current={active() ? "true" : undefined}
									data-testid={`skill-rail-${skill.id}`}
									data-active={active() ? "true" : "false"}
									data-locked={unlocked() ? "false" : "true"}
									onClick={() => props.onSelectSkill(skill.id)}
									class={[
										"flex w-full shrink-0 cursor-pointer flex-col gap-1 rounded-lg border px-2.5 py-2 text-left text-xs transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
										active()
											? "border-amber-400/45 bg-amber-400/10 text-slate-50"
											: unlocked()
												? "border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-slate-100"
												: "border-transparent bg-slate-950/40 text-slate-400 opacity-70 hover:bg-slate-800/50 hover:opacity-100",
									]}
								>
									<div class="flex items-center justify-between gap-2">
										<div class="flex min-w-0 items-center gap-2">
											<span
												aria-hidden="true"
												class="h-2.5 w-2.5 shrink-0 rounded-full"
												style={{ "background-color": skill.color }}
											/>
											<span class="truncate font-medium">{skill.name}</span>
										</div>
										<Show
											when={unlocked()}
											fallback={
												<span class="inline-flex items-center gap-1 font-mono text-[10px] text-amber-300/80 tabular-nums">
													<Icon name="lock" class="h-2.5 w-2.5" />
													<Show when={skill.unlock} fallback="Locked">
														<GoldAmount
															amount={computeEffectiveSkillUnlockGold(
																session.catalog,
																session.activeSave(),
																skill,
															)}
															iconClass="h-2.5 w-2.5 shrink-0"
														/>
													</Show>
												</span>
											}
										>
											<Show
												when={st()}
												fallback={
													<span class="font-mono text-[10px] text-slate-400 tabular-nums">
														{props.isCardGridSkillId(skill.id)
															? `${(session.catalog.actionsBySkillId.get(skill.id) ?? []).filter((a) => !a.hiddenFromActionLists).length}`
															: "Station"}
													</span>
												}
											>
												{(s) => (
													<span class="font-mono text-[10px] text-slate-300 tabular-nums">
														Lv {s().level}
													</span>
												)}
											</Show>
										</Show>
									</div>
									<Show when={st()?.unlocked}>
										<div
											aria-hidden="true"
											class="h-1 w-full overflow-hidden rounded-full bg-slate-800/90"
										>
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
		</Show>
	);
}
