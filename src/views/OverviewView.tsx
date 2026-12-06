import { For } from 'solid-js';
import { getCatalog } from '../domain/catalog';
import { Icon } from '../components/Icons';

export function OverviewView() {
  const catalog = getCatalog();
  const dungeonCount = catalog.locations.filter((l) => l.isDungeon).length;

  return (
    <div class="space-y-5">
      <section class="rounded-xl border border-amber-400/25 bg-gradient-to-br from-[#11192b] via-[#0d1424] to-[#0a0f1c] p-5 shadow-lg">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="max-w-2xl space-y-1.5">
            <div class="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
              <Icon name="sparkle" class="h-3.5 w-3.5" />
              <span>Codex-First Companion · Standard Mode</span>
            </div>
            <h1 class="font-display text-xl font-bold tracking-wide text-slate-50 sm:text-2xl">
              Arcane Observatory
            </h1>
            <p class="text-xs leading-relaxed text-slate-300 sm:text-sm">
              Inspect every unlocked and locked Skill, Action, Item, Location, and drop table in
              Archmage Idle v{catalog.version} immediately — or import your <code class="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-amber-200">AT1:</code> save export to overlay live Effective Values and track Save Snapshots.
            </p>
          </div>
        </div>
      </section>

      <section aria-label="Catalog Summary" class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <a
          href="/skills"
          data-testid="summary-skills"
          class="group rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3.5 transition hover:border-indigo-400/40 hover:bg-[#121b2e]"
        >
          <div class="flex items-center justify-between text-xs text-slate-400">
            <span>Skills</span>
            <Icon name="skills" class="h-4 w-4 text-indigo-400" />
          </div>
          <div class="mt-1.5 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
            {catalog.skills.length}
          </div>
          <div class="mt-1 text-[11px] text-slate-400 group-hover:text-indigo-300">
            {catalog.actions.filter((a) => !a.hiddenFromActionLists).length} Actions &amp; 130 Milestones →
          </div>
        </a>

        <a
          href="/items"
          data-testid="summary-items"
          class="group rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3.5 transition hover:border-amber-400/40 hover:bg-[#121b2e]"
        >
          <div class="flex items-center justify-between text-xs text-slate-400">
            <span>Items</span>
            <Icon name="items" class="h-4 w-4 text-amber-400" />
          </div>
          <div class="mt-1.5 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
            {catalog.items.length}
          </div>
          <div class="mt-1 text-[11px] text-slate-400 group-hover:text-amber-200">
            Complete Acquisition Sources →
          </div>
        </a>

        <a
          href="/locations"
          data-testid="summary-locations"
          class="group rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3.5 transition hover:border-sky-400/40 hover:bg-[#121b2e]"
        >
          <div class="flex items-center justify-between text-xs text-slate-400">
            <span>Locations</span>
            <Icon name="locations" class="h-4 w-4 text-sky-400" />
          </div>
          <div class="mt-1.5 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
            {catalog.locations.length}
          </div>
          <div class="mt-1 text-[11px] text-slate-400 group-hover:text-sky-300">
            4 Elemental Regions &amp; Drops →
          </div>
        </a>

        <a
          href="/locations?dungeons=1"
          data-testid="summary-dungeons"
          class="group rounded-lg border border-slate-800 bg-[#0d1422]/90 p-3.5 transition hover:border-rose-400/40 hover:bg-[#121b2e]"
        >
          <div class="flex items-center justify-between text-xs text-slate-400">
            <span>Dungeons</span>
            <Icon name="skull" class="h-4 w-4 text-rose-400" />
          </div>
          <div class="mt-1.5 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
            {dungeonCount}
          </div>
          <div class="mt-1 text-[11px] text-slate-400 group-hover:text-rose-300">
            Aspect Boss Materials →
          </div>
        </a>
      </section>

      <section class="rounded-xl border border-slate-800/90 bg-[#0c1220]/90 p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-xs font-semibold tracking-wider text-slate-300 uppercase">
            13 Core Magical Disciplines
          </h2>
          <a href="/skills" class="text-xs text-amber-300 hover:underline">
            Explore Skills Codex →
          </a>
        </div>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <For each={catalog.skills}>
            {(skill) => (
              <a
                href={`/skills?skill=${skill.id}`}
                class="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/50 px-3 py-2 text-xs transition hover:border-slate-700 hover:bg-slate-800/60"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <span
                    class="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ 'background-color': skill.color }}
                  />
                  <span class="truncate font-medium text-slate-100">{skill.name}</span>
                </div>
                <span class="font-mono text-[11px] text-slate-400 tabular-nums">
                  T{skill.startingTier}–{skill.completionTier}
                </span>
              </a>
            )}
          </For>
        </div>
      </section>
    </div>
  );
}
