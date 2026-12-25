import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { Icon } from "../Icons";
import { SearchInput } from "./SearchInput";

export interface SearchableDropdownOption {
	id: number;
	label: string;
	dotColor?: string;
	dotClass?: string;
	rightLabel?: string;
	locked?: boolean;
	searchText?: string;
	testId?: string;
}

export interface SearchableDropdownProps {
	options: readonly SearchableDropdownOption[];
	selectedId: number | null;
	onSelect: (id: number) => void;
	placeholder?: string;
	ariaLabel: string;
	triggerTestId?: string;
	searchTestId?: string;
	listTestId?: string;
	emptyMessage?: string;
	class?: string;
}

export function SearchableDropdown(props: SearchableDropdownProps) {
	const [open, setOpen] = createSignal(false);
	const [query, setQuery] = createSignal("");

	let containerRef: HTMLDivElement | undefined;
	let triggerRef: HTMLButtonElement | undefined;
	let panelRef: HTMLDivElement | undefined;

	const selectedOption = createMemo(
		() => props.options.find((opt) => opt.id === props.selectedId) ?? null,
	);

	const filteredOptions = createMemo(() => {
		const q = query().trim().toLowerCase();
		if (!q) return props.options;
		return props.options.filter((opt) => {
			if (opt.label.toLowerCase().includes(q)) return true;
			if (opt.searchText && opt.searchText.toLowerCase().includes(q)) return true;
			return false;
		});
	});

	const close = (restoreFocus = false) => {
		setOpen(false);
		setQuery("");
		if (restoreFocus) {
			triggerRef?.focus();
		}
	};

	const handleSelect = (id: number) => {
		props.onSelect(id);
		close(false);
	};

	createEffect(
		() => open(),
		(isOpen) => {
			if (!isOpen || typeof document === "undefined") return;

			queueMicrotask(() => {
				panelRef?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
			});

			const onPointerDown = (event: PointerEvent) => {
				const target = event.target as Node | null;
				if (containerRef && target && !containerRef.contains(target)) {
					close(false);
				}
			};

			const onKeyDown = (event: KeyboardEvent) => {
				if (event.key === "Escape") {
					event.preventDefault();
					close(true);
				}
			};

			document.addEventListener("pointerdown", onPointerDown);
			document.addEventListener("keydown", onKeyDown);

			return () => {
				document.removeEventListener("pointerdown", onPointerDown);
				document.removeEventListener("keydown", onKeyDown);
			};
		},
	);

	return (
		<div ref={containerRef} class={["relative w-full", props.class ?? ""]}>
			<button
				ref={triggerRef}
				type="button"
				aria-label={props.ariaLabel}
				aria-haspopup="listbox"
				aria-expanded={open() ? "true" : "false"}
				data-testid={props.triggerTestId}
				onClick={() => {
					if (open()) {
						close(false);
					} else {
						setQuery("");
						setOpen(true);
					}
				}}
				class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-obsidian-900/95 px-3 py-2.5 text-left text-xs text-slate-100 shadow-sm transition hover:border-slate-700 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none"
			>
				<div class="flex min-w-0 flex-1 items-center gap-2">
					<Show when={selectedOption()}>
						{(opt) => (
							<>
								<Show when={opt().dotColor || opt().dotClass}>
									<span
										aria-hidden="true"
										class={[
											"h-2.5 w-2.5 shrink-0 rounded-full",
											opt().dotClass ?? "",
										]}
										style={
											opt().dotColor
												? { "background-color": opt().dotColor }
												: undefined
										}
									/>
								</Show>
								<span class="truncate font-semibold text-slate-100">
									{opt().label}
								</span>
							</>
						)}
					</Show>
					<Show when={!selectedOption()}>
						<span class="truncate text-slate-400">
							{props.placeholder ?? "Select..."}
						</span>
					</Show>
				</div>

				<div class="flex shrink-0 items-center gap-2">
					<Show when={selectedOption()}>
						{(opt) => (
							<Show when={opt().rightLabel || opt().locked}>
								<span
									class={[
										"inline-flex items-center gap-1 font-mono text-[11px] tabular-nums",
										opt().locked ? "text-amber-300/90" : "text-slate-300",
									]}
								>
									<Show when={opt().locked}>
										<Icon name="lock" class="h-3 w-3 shrink-0" />
									</Show>
									<Show when={opt().rightLabel}>
										<span>{opt().rightLabel}</span>
									</Show>
								</span>
							</Show>
						)}
					</Show>
					<Icon
						name="chevronRight"
						class={[
							"h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform",
							open() ? "-rotate-90" : "rotate-90",
						].join(" ")}
					/>
				</div>
			</button>

			<Show when={open()}>
				<div
					ref={panelRef}
					class="absolute inset-x-0 top-full z-40 mt-1.5 rounded-xl border border-slate-700/90 bg-obsidian-900 p-2 shadow-2xl"
				>
					<SearchInput
						value={query()}
						onInput={setQuery}
						placeholder={props.placeholder ?? "Search..."}
						ariaLabel={`Filter ${props.ariaLabel}`}
						testId={props.searchTestId}
					/>

					<div
						role="listbox"
						aria-label={props.ariaLabel}
						data-testid={props.listTestId}
						class="mt-2 max-h-72 space-y-1 overflow-y-auto pr-0.5"
					>
						<Show
							when={filteredOptions().length > 0}
							fallback={
								<div class="px-2.5 py-3 text-center text-xs text-slate-400">
									{props.emptyMessage ?? "No matching entries."}
								</div>
							}
						>
							<For each={filteredOptions()}>
								{(opt) => {
									const isSelected = () => props.selectedId === opt.id;
									return (
										<button
											type="button"
											role="option"
											aria-selected={isSelected() ? "true" : "false"}
											data-testid={opt.testId}
											data-active={isSelected() ? "true" : "false"}
											data-locked={opt.locked ? "true" : "false"}
											onClick={() => handleSelect(opt.id)}
											class={[
												"flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
												isSelected()
													? "border-amber-400/45 bg-amber-400/12 text-slate-50"
													: opt.locked
														? "border-transparent bg-slate-950/40 text-slate-400 opacity-80 hover:bg-slate-800/60 hover:opacity-100"
														: "border-transparent text-slate-200 hover:bg-slate-800/60 hover:text-slate-50",
											]}
										>
											<div class="flex min-w-0 flex-1 items-center gap-2">
												<Show when={opt.dotColor || opt.dotClass}>
													<span
														aria-hidden="true"
														class={[
															"h-2.5 w-2.5 shrink-0 rounded-full",
															opt.dotClass ?? "",
														]}
														style={
															opt.dotColor
																? {
																		"background-color":
																			opt.dotColor,
																	}
																: undefined
														}
													/>
												</Show>
												<span class="truncate font-medium">
													{opt.label}
												</span>
											</div>

											<Show when={opt.rightLabel || opt.locked}>
												<span
													class={[
														"inline-flex shrink-0 items-center gap-1 font-mono text-[10px] tabular-nums",
														opt.locked
															? "text-amber-300/85"
															: "text-slate-400",
													]}
												>
													<Show when={opt.locked}>
														<Icon name="lock" class="h-2.5 w-2.5 shrink-0" />
													</Show>
													<Show when={opt.rightLabel}>
														<span>{opt.rightLabel}</span>
													</Show>
												</span>
											</Show>
										</button>
									);
								}}
							</For>
						</Show>
					</div>
				</div>
			</Show>
		</div>
	);
}
