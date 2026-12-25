import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, For, Show } from "solid-js";
import type { LocationDef } from "../../domain/types";
import { getElementTheme } from "../../ui/themes";
import { createMediaQuery } from "../../ui/useMediaQuery";
import { Icon } from "../Icons";
import { EmptyState } from "./EmptyState";
import { SearchableDropdown, type SearchableDropdownOption } from "./SearchableDropdown";
import { SearchInput } from "./SearchInput";

export interface LocationListItem {
	location: LocationDef;
	unlocked: boolean;
	level: number;
}

export interface LocationMasterDetailProps<T extends LocationListItem> {
	locations: T[];
	hideLocked: boolean;
	stationTestId: string;
	searchAriaLabel: string;
	searchTestId: string;
	listEmptyTestId: string;
	detailTestId: string;
	detailEmptyTestId: string;
	detailEmptyMessage: string;
	rowTestIdPrefix: string;
	renderDetail: (entry: () => T) => JSX.Element;
}

export function LocationMasterDetail<T extends LocationListItem>(
	props: LocationMasterDetailProps<T>,
) {
	const [search, setSearch] = createSignal("");
	const [selectedLocationId, setSelectedLocationId] = createSignal<number>(1);
	const isDesktop = createMediaQuery("(min-width: 1024px)");

	const visibleLocations = createMemo(() =>
		props.hideLocked ? props.locations.filter((l) => l.unlocked) : props.locations,
	);

	const filteredLocations = createMemo(() => {
		const list = visibleLocations();
		if (!isDesktop()) return list;
		const q = search().trim().toLowerCase();
		if (!q) return list;
		return list.filter(
			(l) =>
				l.location.name.toLowerCase().includes(q) ||
				l.location.element.toLowerCase().includes(q),
		);
	});

	const activeEntry = createMemo<T | null>(() => {
		const list = filteredLocations();
		if (list.length === 0) return null;
		return list.find((l) => l.location.id === selectedLocationId()) ?? list[0];
	});

	const dropdownOptions = createMemo<SearchableDropdownOption[]>(() =>
		visibleLocations().map((locEntry) => ({
			id: locEntry.location.id,
			label: locEntry.location.name,
			dotClass: getElementTheme(locEntry.location.element).dotClass,
			rightLabel: `Lv ${locEntry.level}`,
			locked: !locEntry.unlocked,
			searchText: locEntry.location.element,
			testId: `${props.rowTestIdPrefix}-option-${locEntry.location.id}`,
		})),
	);

	return (
		<div
			class="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]"
			data-testid={props.stationTestId}
		>
			<Show
				when={isDesktop()}
				fallback={
					<SearchableDropdown
						options={dropdownOptions()}
						selectedId={activeEntry()?.location.id ?? null}
						onSelect={setSelectedLocationId}
						placeholder="Search Locations..."
						ariaLabel="Select Location"
						triggerTestId={`${props.rowTestIdPrefix}-dropdown-trigger`}
						searchTestId={`${props.rowTestIdPrefix}-dropdown-search`}
						listTestId={`${props.rowTestIdPrefix}-dropdown-list`}
						emptyMessage="No Locations match your current search or filter."
					/>
				}
			>
				{/* Left Searchable Location Rail (Desktop lg+) */}
				<aside class="flex min-w-0 flex-col rounded-xl border border-slate-800/90 bg-obsidian-900/95 p-3">
					<SearchInput
						value={search()}
						onInput={setSearch}
						placeholder="Search Locations..."
						ariaLabel={props.searchAriaLabel}
						testId={props.searchTestId}
					/>

					<div class="mt-2.5 flex max-h-140 flex-col gap-1 overflow-y-auto pr-0.5">
						<Show
							when={filteredLocations().length > 0}
							fallback={
								<EmptyState
									compact
									testId={props.listEmptyTestId}
									message="No Locations match your current search or filter."
								/>
							}
						>
							<For each={filteredLocations()}>
								{(locEntry) => {
									const active = () =>
										activeEntry()?.location.id === locEntry.location.id;
									const elemTheme = () =>
										getElementTheme(locEntry.location.element);
									return (
										<button
											type="button"
											aria-pressed={active() ? "true" : "false"}
											data-testid={`${props.rowTestIdPrefix}-${locEntry.location.id}`}
											data-locked={locEntry.unlocked ? "false" : "true"}
											onClick={() =>
												setSelectedLocationId(locEntry.location.id)
											}
											class={[
												"flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
												active()
													? "border-amber-400/60 bg-amber-500/12 text-amber-100"
													: locEntry.unlocked
														? "border-transparent text-slate-300 hover:bg-slate-800/60"
														: "border-transparent text-slate-500 opacity-75 hover:bg-slate-800/40",
											]}
										>
											<div class="flex min-w-0 items-center gap-2">
												<span
													aria-hidden="true"
													class={[
														"h-2 w-2 shrink-0 rounded-full",
														elemTheme().dotClass,
													]}
												/>
												<span class="truncate">
													{locEntry.location.name}
												</span>
											</div>
											<div class="flex shrink-0 items-center gap-1.5 font-mono text-[10px] tabular-nums">
												<Show when={!locEntry.unlocked}>
													<Icon
														name="lock"
														class="h-2.5 w-2.5 text-slate-500"
													/>
												</Show>
												<span>Lv {locEntry.level}</span>
											</div>
										</button>
									);
								}}
							</For>
						</Show>
					</div>
				</aside>
			</Show>

			{/* Right Detail Panel */}
			<section class="min-w-0 space-y-4" data-testid={props.detailTestId}>
				<Show
					when={activeEntry()}
					fallback={
						<EmptyState
							testId={props.detailEmptyTestId}
							message={props.detailEmptyMessage}
						/>
					}
				>
					{(entry) => props.renderDetail(entry)}
				</Show>
			</section>
		</div>
	);
}
