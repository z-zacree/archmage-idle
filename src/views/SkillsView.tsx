import { Tabs } from "@kobalte/core/tabs";
import { useSearchParams } from "@solidjs/router";
import { type Component, createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { dynamic } from "@solidjs/web";
import { ActionCard, SKILL_CATEGORY_LABELS } from "../components/skills/ActionCard";
import { AppraisalStation } from "../components/skills/AppraisalStation";
import { ChronomancyStation } from "../components/skills/ChronomancyStation";
import { DiplomacyStation } from "../components/skills/DiplomacyStation";
import { MeditationStation } from "../components/skills/MeditationStation";
import { MercantileStation } from "../components/skills/MercantileStation";
import { ScavengingStation } from "../components/skills/ScavengingStation";
import { SigilryStation } from "../components/skills/SigilryStation";
import { SkillHeader } from "../components/skills/SkillHeader";
import { SkillRail } from "../components/skills/SkillRail";
import { SummoningStation } from "../components/skills/SummoningStation";
import { EmptyState } from "../components/ui/EmptyState";
import {
	evaluateActionStats,
	evaluateSkillBonusSummary,
	getBonusEngine,
} from "../domain/bonusEngine";
import { BONUS_IDS, SKILL_IDS } from "../domain/ids";
import {
	evaluateAppraisalData,
	evaluateChronomancyData,
	evaluateDiplomacyData,
	evaluateMeditationData,
	evaluateMercantileData,
	evaluateScavengingData,
	evaluateSigilryData,
	evaluateSummoningData,
} from "../domain/skills";
import type { ActionDef, EvaluatedSave, SkillDef } from "../domain/types";
import { useSession } from "../state/sessionContext";

function isActionUnlocked(action: ActionDef, save: EvaluatedSave | null): boolean {
	if (!save) return action.progressionLevel <= 1;
	const skillUnlocked = save.skills.get(action.skillId)?.unlocked ?? false;
	return skillUnlocked && (save.unlockedActions.has(action.id) || action.progressionLevel <= 1);
}

interface StationProps {
	hideLocked: boolean;
	highlightedActionId: number | null;
}

const SPECIALIZED_STATIONS: Partial<Record<number, Component<StationProps>>> = {
	[SKILL_IDS.MEDITATION]: MeditationStation,
	[SKILL_IDS.SUMMONING]: SummoningStation,
	[SKILL_IDS.CHRONOMANCY]: ChronomancyStation,
	[SKILL_IDS.SIGILRY]: SigilryStation,
	[SKILL_IDS.SCAVENGING]: ScavengingStation,
	[SKILL_IDS.APPRAISAL]: AppraisalStation,
	[SKILL_IDS.MERCANTILE]: MercantileStation,
	[SKILL_IDS.DIPLOMACY]: DiplomacyStation,
};

const ACTIONS_PAGE_SIZE = 12;

export function SkillsView() {
	const session = useSession();
	const catalog = session.catalog;
	const [searchParams, setSearchParams] = useSearchParams();

	const [hideLocked, setHideLocked] = createSignal(false);
	const [selectedCategory, setSelectedCategory] = createSignal<string>("all");
	const [actionPage, setActionPage] = createSignal<{ key: string; count: number }>({
		key: "",
		count: ACTIONS_PAGE_SIZE,
	});
	const [actionSentinelEl, setActionSentinelEl] = createSignal<HTMLDivElement | null>(null);

	const selectedSkillId = createMemo(() => {
		const raw = Number(searchParams.skill);
		if (Number.isFinite(raw) && catalog.skillById.has(raw)) return raw;
		return catalog.skills[0]?.id ?? SKILL_IDS.RESEARCH;
	});

	const deepLinkedActionId = createMemo(() => {
		const raw = Number(searchParams.action);
		return Number.isFinite(raw) && raw > 0 ? raw : null;
	});

	const selectedSkill = createMemo(
		() => catalog.skillById.get(selectedSkillId()) ?? catalog.skills[0],
	);

	const isSkillUnlocked = (skill: SkillDef): boolean => {
		const save = session.activeSave();
		if (save) return save.skills.get(skill.id)?.unlocked ?? false;
		return skill.unlock == null;
	};

	const visibleRailSkills = createMemo(() =>
		hideLocked()
			? catalog.skills.filter((s) => s.id === selectedSkillId() || isSkillUnlocked(s))
			: catalog.skills,
	);

	const skillState = createMemo(() => {
		const save = session.activeSave();
		return save ? (save.skills.get(selectedSkillId()) ?? null) : null;
	});

	const bonusSummary = createMemo(() =>
		evaluateSkillBonusSummary(catalog, session.activeSave(), selectedSkillId()),
	);

	const activeStation = createMemo(() => SPECIALIZED_STATIONS[selectedSkillId()]);
	const ActiveStation = dynamic(() => activeStation());

	const visibleSkillActions = createMemo(() => {
		if (activeStation() !== undefined) return [];
		return (catalog.actionsBySkillId.get(selectedSkillId()) ?? []).filter(
			(a) => !a.hiddenFromActionLists,
		);
	});

	const categories = createMemo(() => {
		const seen = new Set<string>();
		for (const a of visibleSkillActions()) {
			if (a.category) seen.add(a.category);
		}
		return ["all", ...seen];
	});

	const filteredActions = createMemo(() => {
		const cat = selectedCategory();
		const hide = hideLocked();
		const save = session.activeSave();
		return visibleSkillActions().filter((action) => {
			if (cat !== "all" && action.category !== cat) return false;
			if (hide && !isActionUnlocked(action, save)) return false;
			return true;
		});
	});

	const actionPageKey = createMemo(
		() => `${selectedSkillId()}:${selectedCategory()}:${hideLocked() ? 1 : 0}`,
	);

	const renderedActions = createMemo(() => {
		const list = filteredActions();
		if (list.length <= ACTIONS_PAGE_SIZE || deepLinkedActionId() !== null) {
			return list;
		}
		const page = actionPage();
		const limit = page.key === actionPageKey() ? page.count : ACTIONS_PAGE_SIZE;
		return limit >= list.length ? list : list.slice(0, limit);
	});

	const hasMoreActions = createMemo(
		() =>
			deepLinkedActionId() === null &&
			renderedActions().length < filteredActions().length,
	);

	const loadMoreActions = () => {
		const key = actionPageKey();
		const total = filteredActions().length;
		setActionPage((prev) => {
			const current = prev.key === key ? prev.count : ACTIONS_PAGE_SIZE;
			return { key, count: Math.min(total, current + ACTIONS_PAGE_SIZE) };
		});
	};

	const actionUnlockDiscount = createMemo(() => {
		const save = session.activeSave();
		if (!save) return 1;
		return Math.max(
			1e-6,
			getBonusEngine(catalog, save).evaluateGlobal(
				BONUS_IDS.ACTION_UNLOCK_DISCOUNT,
				"archmage",
			).effectiveValue,
		);
	});

	const lockedCount = createMemo(() => {
		const id = selectedSkillId();
		switch (id) {
			case SKILL_IDS.MEDITATION: {
				const d = session.evaluate(evaluateMeditationData);
				return (
					d.concepts.filter((c) => !c.stats.unlocked).length +
					d.concepts.reduce(
						(sum, c) => sum + c.upgrades.filter((u) => !u.unlocked).length,
						0,
					)
				);
			}
			case SKILL_IDS.SUMMONING: {
				const d = session.evaluate(evaluateSummoningData);
				return d.totalSpiritsCount - d.unlockedSpiritsCount;
			}
			case SKILL_IDS.CHRONOMANCY: {
				const d = session.evaluate(evaluateChronomancyData);
				return (
					d.warpActions.filter((a) => !a.stats.unlocked).length +
					d.stabilizeActions.filter((a) => !a.stats.unlocked).length
				);
			}
			case SKILL_IDS.SIGILRY: {
				const d = session.evaluate(evaluateSigilryData);
				let locked = 0;
				for (const shape of d.shapes) {
					for (const act of Object.values(shape.actionsBySubstrate)) {
						if (!act.stats.unlocked) locked += 1;
					}
				}
				return locked;
			}
			case SKILL_IDS.SCAVENGING: {
				const d = session.evaluate(evaluateScavengingData);
				return d.locations.filter((l) => !l.unlocked).length;
			}
			case SKILL_IDS.DIPLOMACY: {
				const d = session.evaluate(evaluateDiplomacyData);
				return d.locations.filter((l) => !l.unlocked).length;
			}
			case SKILL_IDS.APPRAISAL: {
				const d = session.evaluate(evaluateAppraisalData);
				return (
					d.studyActions.filter((a) => !a.stats.unlocked).length +
					d.artifacts.filter((a) => !a.unlocked).length
				);
			}
			case SKILL_IDS.MERCANTILE: {
				const d = session.evaluate(evaluateMercantileData);
				return (
					d.fundingActions.filter((a) => !a.stats.unlocked).length +
					d.treeNodes.filter((n) => !n.unlocked).length
				);
			}
			default: {
				const save = session.activeSave();
				return visibleSkillActions().filter((a) => !isActionUnlocked(a, save)).length;
			}
		}
	});

	createEffect(
		() => (hasMoreActions() ? actionSentinelEl() : null),
		(el) => {
			if (!el || typeof IntersectionObserver === "undefined") return;
			const root = el.closest('[data-testid="app-scroll-container"]');
			const observer = new IntersectionObserver(
				(entries) => {
					if (entries.some((e) => e.isIntersecting)) loadMoreActions();
				},
				{ root, rootMargin: "360px 0px" },
			);
			observer.observe(el);
			return () => observer.disconnect();
		},
	);

	createEffect(
		() => selectedSkillId(),
		() => {
			if (selectedCategory() !== "all") setSelectedCategory("all");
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
		setSelectedCategory("all");
		setSearchParams({ skill: String(skillId), action: undefined });
	};

	return (
		<div class="flex flex-col gap-4 md:flex-row md:items-start">
			<SkillRail
				skills={visibleRailSkills()}
				selectedSkillId={selectedSkillId()}
				onSelectSkill={selectSkill}
				isCardGridSkillId={(id) => SPECIALIZED_STATIONS[id] === undefined}
			/>

			<section class="min-w-0 flex-1 space-y-4">
				<SkillHeader
					skill={selectedSkill()}
					skillState={skillState()}
					bonusSummary={bonusSummary()}
					hideLocked={hideLocked()}
					onHideLockedChange={setHideLocked}
					lockedCount={lockedCount()}
				/>

				<Show
					when={activeStation() !== undefined}
					fallback={
						<>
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
														"cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
														selectedCategory() === cat
															? "border-amber-400/50 bg-amber-400/15 text-amber-200"
															: "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-slate-100",
													]}
												>
													{SKILL_CATEGORY_LABELS[cat] ?? cat}
												</Tabs.Trigger>
											)}
										</For>
									</Tabs.List>
								</Tabs>
							</Show>

							<Show
								when={filteredActions().length > 0}
								fallback={
									<EmptyState message='All actions in this filter are locked. Turn off "Hide Locked" to inspect locked entries.' />
								}
							>
								<div
									data-testid="action-cards-grid"
									class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
								>
									<For each={renderedActions()}>
										{(action) => (
											<ActionCard
												action={action}
												stats={evaluateActionStats(
													catalog,
													session.activeSave(),
													action.id,
												)}
												highlighted={deepLinkedActionId() === action.id}
												skillColor={selectedSkill().color}
												unlockDiscount={actionUnlockDiscount()}
											/>
										)}
									</For>
								</div>
								<Show when={hasMoreActions()}>
									<div
										ref={setActionSentinelEl}
										data-testid="actions-load-more-sentinel"
										class="flex items-center justify-center gap-3 py-4 text-xs text-slate-400"
									>
										<span class="font-mono tabular-nums">
											Loaded {renderedActions().length} of{" "}
											{filteredActions().length}
										</span>
										<button
											type="button"
											onClick={loadMoreActions}
											class="cursor-pointer rounded-md border border-slate-700/90 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
										>
											Load more
										</button>
									</div>
								</Show>
							</Show>
						</>
					}
				>
					<ActiveStation
						hideLocked={hideLocked()}
						highlightedActionId={deepLinkedActionId()}
					/>
				</Show>
			</section>
		</div>
	);
}
