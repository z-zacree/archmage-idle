import { Tabs } from "@kobalte/core/tabs";
import { useSearchParams } from "@solidjs/router";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	For,
	lazy,
	Loading,
	Show,
} from "solid-js";
import { dynamic } from "@solidjs/web";
import { ActionCard, SKILL_CATEGORY_LABELS } from "../components/skills/ActionCard";
import { SkillHeader } from "../components/skills/SkillHeader";
import { SkillRail } from "../components/skills/SkillRail";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadMoreSentinel } from "../components/ui/LoadMoreSentinel";
import { evaluateSkillBonusSummary, getBonusEngine } from "../domain/bonusEngine";
import { BONUS_IDS, SKILL_IDS } from "../domain/ids";
import { SPECIALIZED_SKILL_EVALUATORS } from "../domain/skills";
import type { ActionDef, EvaluatedSave, SkillDef } from "../domain/types";
import { useSession } from "../state/sessionContext";
import { createInfiniteScroll } from "../ui/useInfiniteScroll";

const MeditationStation = lazy(() => import("../components/skills/MeditationStation"), {
	export: "MeditationStation",
});
const SummoningStation = lazy(() => import("../components/skills/SummoningStation"), {
	export: "SummoningStation",
});
const ChronomancyStation = lazy(() => import("../components/skills/ChronomancyStation"), {
	export: "ChronomancyStation",
});
const SigilryStation = lazy(() => import("../components/skills/SigilryStation"), {
	export: "SigilryStation",
});
const ScavengingStation = lazy(() => import("../components/skills/ScavengingStation"), {
	export: "ScavengingStation",
});
const AppraisalStation = lazy(() => import("../components/skills/AppraisalStation"), {
	export: "AppraisalStation",
});
const MercantileStation = lazy(() => import("../components/skills/MercantileStation"), {
	export: "MercantileStation",
});
const DiplomacyStation = lazy(() => import("../components/skills/DiplomacyStation"), {
	export: "DiplomacyStation",
});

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
		evaluateSkillBonusSummary(catalog, session.effectiveSave(), selectedSkillId()),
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

	const actionScroll = createInfiniteScroll({
		items: filteredActions,
		resetKey: () => `${selectedSkillId()}:${selectedCategory()}:${hideLocked() ? 1 : 0}`,
		pageSize: ACTIONS_PAGE_SIZE,
		showAll: () => deepLinkedActionId() !== null,
		rootMargin: "360px 0px",
	});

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
		const evaluator = SPECIALIZED_SKILL_EVALUATORS[selectedSkillId()];
		if (evaluator) return session.evaluate(evaluator).lockedCount;
		const save = session.activeSave();
		return visibleSkillActions().filter((a) => !isActionUnlocked(a, save)).length;
	});

	createEffect(
		() => ({ skillId: selectedSkillId(), category: selectedCategory() }),
		(current, previous) => {
			if (previous && current.skillId !== previous.skillId && current.category !== "all") {
				setSelectedCategory("all");
			}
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
									class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
								>
									<For each={actionScroll.visibleItems()}>
										{(action) => (
											<ActionCard
												action={action}
												highlighted={deepLinkedActionId() === action.id}
												skillColor={selectedSkill().color}
												unlockDiscount={actionUnlockDiscount()}
											/>
										)}
									</For>
								</div>
								<LoadMoreSentinel
									hasMore={actionScroll.hasMore()}
									loadedCount={actionScroll.visibleItems().length}
									totalCount={filteredActions().length}
									onLoadMore={actionScroll.loadMore}
									sentinelRef={actionScroll.setSentinelEl}
									testId="actions-load-more-sentinel"
								/>
							</Show>
						</>
					}
				>
					<Loading
						fallback={
							<div class="py-10 text-center text-xs text-slate-400">
								Loading station...
							</div>
						}
					>
						<ActiveStation
							hideLocked={hideLocked()}
							highlightedActionId={deepLinkedActionId()}
						/>
					</Loading>
				</Show>
			</section>
		</div>
	);
}
