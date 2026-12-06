import { createMemo, createSignal, For, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { useLocation } from '@solidjs/router';
import { getCatalog } from '../domain/catalog';
import { useSession } from '../state/sessionContext';
import { Icon, type IconName } from './Icons';
import { SaveImportDialog } from './SaveImportDialog';

interface NavEntry {
  id: string;
  label: string;
  href: string;
  icon: IconName;
  matchPrefix: string;
}

const NAV_ITEMS: NavEntry[] = [
  { id: 'overview', label: 'Overview', href: '/', icon: 'overview', matchPrefix: '/' },
  { id: 'skills', label: 'Skills', href: '/skills', icon: 'skills', matchPrefix: '/skills' },
  { id: 'items', label: 'Items', href: '/items', icon: 'items', matchPrefix: '/items' },
  { id: 'locations', label: 'Locations', href: '/locations', icon: 'locations', matchPrefix: '/locations' },
];

export function AppShell(props: { children?: JSX.Element }) {
  const catalog = getCatalog();
  const location = useLocation();
  const session = useSession();
  const [collapsed, setCollapsed] = createSignal(false);

  const isNavActive = (entry: NavEntry) => {
    const p = location.pathname;
    if (entry.href === '/') return p === '/';
    return p === entry.matchPrefix || p.startsWith(entry.matchPrefix + '/');
  };

  const activeNavLabel = createMemo(() => {
    const found = NAV_ITEMS.find((n) => isNavActive(n));
    return found?.label ?? 'Codex';
  });

  const showVersionMismatch = createMemo(() => {
    const cur = session.activeSave();
    if (!cur || !cur.versionMismatch) return false;
    return session.dismissedMismatchKey() !== `${cur.raw.timestamp}:${cur.version}`;
  });

  return (
    <div class="flex min-h-screen w-full overflow-x-hidden text-slate-100">
      <aside
        data-testid="app-sidebar"
        data-collapsed={collapsed() ? 'true' : 'false'}
        class={[
          'sticky top-0 flex h-screen shrink-0 flex-col border-r border-slate-800/80 bg-[#0b101b]/95 backdrop-blur transition-[width] duration-150',
          collapsed() ? 'w-14' : 'w-52',
        ]}
      >
        <div class="flex h-13 items-center justify-between border-b border-slate-800/80 px-3">
          <Show when={!collapsed()}>
            <a href="/" class="flex items-center gap-2 overflow-hidden">
              <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-amber-400/35 bg-amber-400/10 text-amber-300">
                <Icon name="sparkle" class="h-4 w-4" />
              </span>
              <div class="min-w-0">
                <div class="font-display truncate text-xs font-bold tracking-wider text-amber-200 uppercase">
                  Arcane Obs.
                </div>
                <div class="font-mono text-[10px] text-slate-400 tabular-nums">
                  v{catalog.version}
                </div>
              </div>
            </a>
          </Show>
          <button
            type="button"
            data-testid="sidebar-toggle"
            aria-label={collapsed() ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((c) => !c)}
            class="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800/80 hover:text-slate-100"
          >
            <Icon name="sidebar" class="h-4 w-4" />
          </button>
        </div>

        <nav class="flex-1 space-y-1 p-2" aria-label="Primary">
          <For each={NAV_ITEMS}>
            {(entry) => (
              <a
                href={entry.href}
                data-testid={`nav-${entry.id}`}
                title={collapsed() ? entry.label : undefined}
                class={[
                  'flex items-center gap-2.5 rounded-md py-2 text-xs font-medium transition',
                  collapsed() ? 'justify-center px-0' : 'px-2.5',
                  isNavActive(entry)
                    ? 'border border-amber-400/30 bg-amber-400/12 text-amber-200 shadow-xs'
                    : 'border border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-slate-100',
                ]}
              >
                <Icon name={entry.icon} class="h-4 w-4 shrink-0" />
                <Show when={!collapsed()}>
                  <span class="truncate">{entry.label}</span>
                </Show>
              </a>
            )}
          </For>
        </nav>

        <div class="border-t border-slate-800/80 p-2.5">
          <Show
            when={session.activeSave()}
            fallback={
              <div
                data-testid="codex-mode-badge"
                class={[
                  'flex items-center gap-2 rounded-md border border-slate-700/70 bg-slate-900/70 py-1.5 text-[11px] text-slate-300',
                  collapsed() ? 'justify-center px-0' : 'px-2',
                ]}
              >
                <span class="h-2 w-2 shrink-0 rounded-full bg-sky-400" />
                <Show when={!collapsed()}>
                  <span class="truncate font-medium">Codex Mode</span>
                </Show>
              </div>
            }
          >
            {(save) => (
              <div
                data-testid="active-save-badge"
                class={[
                  'flex items-center gap-2 rounded-md border border-emerald-500/35 bg-emerald-500/10 py-1.5 text-[11px] text-emerald-200',
                  collapsed() ? 'justify-center px-0' : 'px-2',
                ]}
              >
                <span class="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                <Show when={!collapsed()}>
                  <span class="truncate font-mono font-medium tabular-nums">
                    Save · {save().completion.totalPercent.toFixed(1)}%
                  </span>
                </Show>
              </div>
            )}
          </Show>
        </div>
      </aside>

      <div class="flex min-w-0 flex-1 flex-col">
        <header class="sticky top-0 z-20 flex h-13 items-center justify-between gap-3 border-b border-slate-800/80 bg-[#090e19]/90 px-4 backdrop-blur">
          <div class="flex min-w-0 items-center gap-2">
            <span class="text-xs font-semibold tracking-wide text-slate-300 uppercase">
              {activeNavLabel()}
            </span>
            <span class="text-slate-700">/</span>
            <span class="truncate text-xs text-slate-400">
              Standard Mode · Catalog v{catalog.version}
            </span>
          </div>

          <div class="flex items-center gap-2">
            <Show when={session.activeSave() !== null}>
              <button
                type="button"
                data-testid="clear-active-save-btn"
                onClick={() => session.clearActiveSave()}
                class="rounded-md border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 text-xs text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
              >
                Codex Mode
              </button>
            </Show>
            <button
              type="button"
              data-testid="open-import-dialog"
              onClick={() => session.setImportDialogOpen(true)}
              class="inline-flex items-center gap-1.5 rounded-md border border-amber-400/35 bg-amber-400/12 px-2.5 py-1 text-xs font-medium text-amber-200 transition hover:bg-amber-400/22"
            >
              <Icon name="upload" class="h-3.5 w-3.5" />
              <span>
                {session.activeSave() ? `Snapshots (${session.snapshots().length})` : 'Import Save'}
              </span>
            </button>
          </div>
        </header>

        <Show when={showVersionMismatch()}>
          <div
            data-testid="version-mismatch-banner"
            role="status"
            class="flex items-center justify-between gap-3 border-b border-amber-400/35 bg-amber-400/12 px-4 py-2 text-xs text-amber-100"
          >
            <div class="flex items-center gap-2">
              <Icon name="warning" class="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                Loaded Standard save from game version{' '}
                <strong class="font-mono font-semibold">{session.activeSave()?.version}</strong> against
                bundled Catalog{' '}
                <strong class="font-mono font-semibold">v{catalog.version}</strong>. Values are shown on a
                best-effort basis.
              </span>
            </div>
            <button
              type="button"
              data-testid="dismiss-version-banner"
              aria-label="Dismiss version warning"
              onClick={() => session.dismissVersionMismatch()}
              class="rounded p-1 text-amber-200 hover:bg-amber-400/20"
            >
              <Icon name="close" class="h-3.5 w-3.5" />
            </button>
          </div>
        </Show>

        <main class="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-5">{props.children}</main>
      </div>

      <SaveImportDialog />
    </div>
  );
}
