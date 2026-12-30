import { createEffect, createMemo, createSignal, For, lazy, Loading, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { useLocation } from "@solidjs/router";
import { catalogOverview } from "virtual:catalog-overview";
import { loadCatalogRuntime } from "../domain/catalogLoader";
import { useSession } from "../state/sessionContext";
import { AccountPurchasesPopover } from "./AccountPurchasesPopover";
import { Icon, type IconName } from "./Icons";

const loadSaveImportDialog = () =>
	Promise.all([import("./SaveImportDialog"), loadCatalogRuntime()]).then(([m]) => m);

const SaveImportDialog = lazy(loadSaveImportDialog, { export: "SaveImportDialog" });

interface NavEntry {
	id: string;
	label: string;
	href: string;
	icon: IconName;
	matchPrefix: string;
}

const NAV_ITEMS: NavEntry[] = [
	{ id: "overview", label: "Overview", href: "/", icon: "overview", matchPrefix: "/" },
	{ id: "skills", label: "Skills", href: "/skills", icon: "skills", matchPrefix: "/skills" },
	{ id: "items", label: "Items", href: "/items", icon: "items", matchPrefix: "/items" },
	{
		id: "locations",
		label: "Locations",
		href: "/locations",
		icon: "locations",
		matchPrefix: "/locations",
	},
];

export function AppShell(props: {
	children?: JSX.Element;
	onPrefetchRoute?: (href: string) => void;
}) {
	const location = useLocation();
	const session = useSession();
	const [dialogMounted, setDialogMounted] = createSignal(false);

	createEffect(
		() => session.importDialogOpen(),
		(open) => {
			if (open) {
				setDialogMounted(true);
			}
		},
	);

	const prefetchDialog = () => {
		void loadSaveImportDialog();
	};

	const isNavActive = (entry: NavEntry) => {
		const p = location.pathname;
		if (entry.href === "/") return p === "/";
		return p === entry.matchPrefix || p.startsWith(entry.matchPrefix + "/");
	};

	const showVersionMismatch = createMemo(() => {
		const cur = session.activeSave();
		if (!cur || !cur.versionMismatch) return false;
		return session.dismissedMismatchKey() !== `${cur.raw.timestamp}:${cur.version}`;
	});

	return (
		<div class="flex h-dvh w-full flex-col overflow-hidden text-slate-100">
			<header
				data-testid="app-header"
				class="z-20 shrink-0 border-b border-slate-800/80 bg-[#090e19]/98"
			>
				<div class="mx-auto flex h-13 w-full max-w-8xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-5">
					{/* Brand + Desktop/Split-View Primary Navigation */}
					<div class="flex min-w-0 items-center gap-3 md:gap-5">
						<a href="/" class="flex shrink-0 items-center gap-2">
							<span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-amber-400/35 bg-amber-400/10 text-amber-300">
								<Icon name="sparkle" class="h-4 w-4" />
							</span>
							<span class="font-display text-xs font-bold tracking-wider text-amber-200 uppercase sm:text-sm">
								Arcane Obs.
							</span>
							<span class="hidden font-mono text-[10px] text-slate-500 tabular-nums lg:inline">
								v{catalogOverview.version}
							</span>
						</a>

						<nav
							aria-label="Primary"
							data-testid="desktop-nav"
							class="hidden items-center gap-1 sm:flex"
						>
							<For each={NAV_ITEMS}>
								{(entry) => (
									<a
										href={entry.href}
										data-testid={`nav-${entry.id}`}
										aria-current={isNavActive(entry) ? "page" : undefined}
										onPointerEnter={() => props.onPrefetchRoute?.(entry.href)}
										onFocus={() => props.onPrefetchRoute?.(entry.href)}
										class={[
											"inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition",
											isNavActive(entry)
												? "border-amber-400/35 bg-amber-400/12 text-amber-200"
												: "border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-slate-100",
										]}
									>
										<Icon name={entry.icon} class="h-3.5 w-3.5 shrink-0" />
										<span>{entry.label}</span>
									</a>
								)}
							</For>
						</nav>
					</div>

					{/* Desktop / Split-View Session Controls (>=640px) */}
					<div class="hidden shrink-0 items-center gap-2 sm:flex">
						<Show
							when={session.activeSave()}
							fallback={
								<span
									data-testid="codex-mode-badge"
									class="inline-flex items-center gap-1.5 rounded-md border border-slate-700/70 bg-slate-900/70 px-2 py-1 text-[11px] font-medium text-slate-300"
								>
									<span class="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
									<span>Codex</span>
								</span>
							}
						>
							{(save) => (
								<>
									<span
										data-testid="active-save-badge"
										class="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 font-mono text-[11px] font-medium text-emerald-200 tabular-nums"
									>
										<span class="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
										<span>Save · {save().completion.totalPercent.toFixed(1)}%</span>
									</span>
									<button
										type="button"
										data-testid="clear-active-save-btn"
										onClick={() => session.clearActiveSave()}
										class="cursor-pointer rounded-md border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 text-xs text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
									>
										Codex Mode
									</button>
								</>
							)}
						</Show>

						<AccountPurchasesPopover />

						<button
							type="button"
							data-testid="open-import-dialog"
							onPointerEnter={prefetchDialog}
							onFocus={prefetchDialog}
							onClick={() => {
								setDialogMounted(true);
								session.setImportDialogOpen(true);
							}}
							class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-amber-400/35 bg-amber-400/12 px-2.5 py-1 text-xs font-medium text-amber-200 transition hover:bg-amber-400/22"
						>
							<Icon name="upload" class="h-3.5 w-3.5" />
							<span>
								{session.snapshots().length > 0
									? session.activeSave()
										? `Saves (${session.snapshots().length})`
										: "Load Save"
									: "Import Save"}
							</span>
						</button>
					</div>

					{/* Mobile Single Compact Save/Codex Control (<640px) */}
					<div class="flex shrink-0 items-center sm:hidden">
						<button
							type="button"
							data-testid="mobile-save-btn"
							onPointerEnter={prefetchDialog}
							onFocus={prefetchDialog}
							onClick={() => {
								setDialogMounted(true);
								session.setImportDialogOpen(true);
							}}
							class={[
								"inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition",
								session.activeSave()
									? "border-emerald-500/40 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20"
									: "border-amber-400/35 bg-amber-400/12 text-amber-200 hover:bg-amber-400/22",
							]}
						>
							<Show
								when={session.activeSave()}
								fallback={
									<>
										<Icon name="upload" class="h-3.5 w-3.5 shrink-0" />
										<span>
											{session.snapshots().length > 0
												? "Load Save"
												: "Import Save"}
										</span>
									</>
								}
							>
								{(save) => (
									<>
										<span class="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
										<span class="font-mono tabular-nums">
											Save · {save().completion.totalPercent.toFixed(1)}%
										</span>
									</>
								)}
							</Show>
						</button>
					</div>
				</div>
			</header>

			<Show when={showVersionMismatch()}>
				<div
					data-testid="version-mismatch-banner"
					role="status"
					class="shrink-0 border-b border-amber-400/35 bg-amber-400/12 text-xs text-amber-100"
				>
					<div class="mx-auto flex w-full max-w-8xl items-start justify-between gap-2 px-3 py-2 sm:items-center sm:px-5">
						<div class="flex min-w-0 items-start gap-2 sm:items-center">
							<Icon
								name="warning"
								class="mt-0.5 h-4 w-4 shrink-0 text-amber-300 sm:mt-0"
							/>
							<span class="min-w-0 leading-relaxed">
								Version mismatch: loaded Standard save from game version{" "}
								<strong class="font-mono font-semibold">
									{session.activeSave()?.version}
								</strong>{" "}
								against bundled Catalog{" "}
								<strong class="font-mono font-semibold">
									v{catalogOverview.version}
								</strong>.
								Calculations might not be accurate.
							</span>
						</div>
						<button
							type="button"
							data-testid="dismiss-version-banner"
							aria-label="Dismiss version warning"
							onClick={() => session.dismissVersionMismatch()}
							class="shrink-0 cursor-pointer rounded p-1 text-amber-200 hover:bg-amber-400/20"
						>
							<Icon name="close" class="h-3.5 w-3.5" />
						</button>
					</div>
				</div>
			</Show>

			<div data-testid="app-scroll-container" class="min-h-0 flex-1 overflow-y-auto">
				<main class="mx-auto w-full max-w-8xl px-3 py-4 pb-20 sm:p-5">{props.children}</main>
			</div>

			{/* Mobile Fixed Bottom Tab Bar (<640px) */}
			<nav
				aria-label="Mobile Primary"
				data-testid="mobile-bottom-nav"
				class="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800/90 bg-[#090e19]/98 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm sm:hidden"
			>
				<div class="grid grid-cols-4">
					<For each={NAV_ITEMS}>
						{(entry) => (
							<a
								href={entry.href}
								data-testid={`mobile-nav-${entry.id}`}
								aria-current={isNavActive(entry) ? "page" : undefined}
								class={[
									"flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition",
									isNavActive(entry)
										? "text-amber-300"
										: "text-slate-400 hover:text-slate-200",
								]}
							>
								<Icon name={entry.icon} class="h-4 w-4 shrink-0" />
								<span class="truncate">{entry.label}</span>
							</a>
						)}
					</For>
				</div>
			</nav>

			<Show when={dialogMounted()}>
				<Loading fallback={null}>
					<SaveImportDialog />
				</Loading>
			</Show>
		</div>
	);
}
