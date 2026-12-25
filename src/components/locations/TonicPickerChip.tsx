import { Popover } from "@kobalte/core/popover";
import { createMemo, createSignal, For, Show } from "solid-js";
import { getBonusEngine } from "../../domain/bonusEngine";
import { getDefaultTonicId } from "../../domain/simulationOverrides";
import type { LocationStats, TonicDef } from "../../domain/types";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";

const TONIC_EFFECT_LABELS: Record<string, string> = {
	combatSoulDrops: "Souls",
	combatDropChance: "Chance",
	combatDropQuantity: "Qty",
};

function formatTonicEffects(tonic: TonicDef, alchemyStrength: number): string {
	const parts: string[] = [];
	for (const eff of tonic.effects) {
		if (eff.value === 1) continue;
		const scaled = 1 + (eff.value - 1) * alchemyStrength;
		const label = TONIC_EFFECT_LABELS[eff.type] ?? eff.type;
		parts.push(`×${Number(scaled.toFixed(2))} ${label}`);
	}
	return parts.join(" · ");
}

export function TonicPickerChip(props: { activeTonic: LocationStats["activeTonic"] }) {
	const session = useSession();
	const [open, setOpen] = createSignal(false);

	const isOverridden = () => session.overrides().tonicId !== undefined;
	const defaultTonicId = createMemo(() =>
		getDefaultTonicId(session.catalog, session.activeSave()),
	);
	const currentTonicId = () => props.activeTonic?.itemId ?? null;

	const tonicRows = createMemo(() => {
		const save = session.activeSave();
		const engine = save ? getBonusEngine(session.catalog, save) : null;
		const alchemyStrength = engine?.getSourceStrength("alchemy") ?? 1;
		return session.catalog.tonics.map((tonic) => ({
			tonic,
			effectsText: formatTonicEffects(tonic, alchemyStrength),
			ownedQty: save ? (save.inventory.get(tonic.id) ?? 0) : null,
		}));
	});

	const selectTonic = (tonicId: number | null) => {
		session.setTonicOverride(tonicId);
		setOpen(false);
	};

	return (
		<Popover open={open()} onOpenChange={setOpen} placement="bottom-start" gutter={6}>
			<Popover.Trigger
				type="button"
				data-testid="locations-active-tonic"
				class={[
					"inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition focus-visible:ring-1 focus-visible:ring-purple-400/60 focus-visible:outline-none",
					props.activeTonic
						? isOverridden()
							? "border-purple-400/60 bg-purple-500/18 text-purple-100 ring-1 ring-purple-400/30 hover:border-purple-300/70"
							: "border-purple-400/35 bg-purple-400/10 text-purple-200 hover:border-purple-400/60"
						: isOverridden()
							? "border-purple-400/45 bg-slate-900/80 text-slate-300 ring-1 ring-purple-400/25 hover:border-purple-400/60"
							: "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:border-purple-400/40 hover:text-slate-200",
				]}
			>
				<Show when={isOverridden()}>
					<span
						title="Simulated override"
						class="h-1.5 w-1.5 shrink-0 rounded-full bg-purple-300"
					/>
				</Show>
				<Show when={props.activeTonic} fallback={<span>Tonic: None</span>}>
					{(tonic) => (
						<span>
							Tonic: {tonic().name}
							<Show when={session.activeSave() !== null}>
								{" "}
								<span class="font-mono tabular-nums">
									({tonic().ownedQty.toLocaleString()})
								</span>
							</Show>
						</span>
					)}
				</Show>
				<span aria-hidden="true" class="text-[10px] opacity-70">
					▾
				</span>
			</Popover.Trigger>

			<Popover.Portal>
				<Popover.Content
					data-testid="tonic-picker-popover"
					class="kb-popover-content z-50 w-80 max-w-[calc(100vw-1rem)] rounded-lg border border-slate-700/90 bg-[#0b111f] p-3 text-xs text-slate-200 shadow-2xl"
				>
					<div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
						<Popover.Title class="font-semibold text-slate-100">
							Combat Tonic
						</Popover.Title>
						<div class="flex items-center gap-2">
							<Show when={props.activeTonic}>
								{(tonic) => (
									<a
										href={`/items/${tonic().itemId}`}
										data-testid="tonic-detail-link"
										onClick={() => setOpen(false)}
										class="text-[11px] text-purple-300 hover:underline"
									>
										Item →
									</a>
								)}
							</Show>
							<Show when={isOverridden()}>
								<button
									type="button"
									data-testid="tonic-reset-btn"
									onClick={() => session.resetTonicOverride()}
									class="cursor-pointer rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 hover:border-purple-400/50 hover:text-purple-200"
								>
									Reset
								</button>
							</Show>
							<Popover.CloseButton
								aria-label="Close tonic selector"
								class="flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100"
							>
								<Icon name="close" class="h-3.5 w-3.5" />
							</Popover.CloseButton>
						</div>
					</div>

					<div class="mt-2 max-h-72 space-y-1 overflow-y-auto pr-0.5">
						<button
							type="button"
							data-testid="tonic-option-none"
							onClick={() => selectTonic(null)}
							class={[
								"flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition",
								currentTonicId() === null
									? "border-purple-400/50 bg-purple-500/15 text-slate-100"
									: "border-transparent bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900",
							]}
						>
							<span class="font-medium">None</span>
							<div class="flex items-center gap-1.5">
								<Show
									when={session.activeSave() !== null && defaultTonicId() === null}
								>
									<span class="rounded bg-slate-800 px-1 py-0.25 text-[9px] text-slate-400">
										Save
									</span>
								</Show>
								<Show when={currentTonicId() === null}>
									<Icon name="check" class="h-3.5 w-3.5 text-purple-300" />
								</Show>
							</div>
						</button>

						<For each={tonicRows()}>
							{(row) => {
								const isSelected = () => currentTonicId() === row.tonic.id;
								const isSaveDefault = () =>
									session.activeSave() !== null &&
									defaultTonicId() === row.tonic.id;
								return (
									<button
										type="button"
										data-testid={`tonic-option-${row.tonic.id}`}
										onClick={() => selectTonic(row.tonic.id)}
										class={[
											"flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition",
											isSelected()
												? "border-purple-400/50 bg-purple-500/15 text-slate-100"
												: "border-transparent bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900",
										]}
									>
										<div class="min-w-0">
											<div class="flex items-center gap-1.5">
												<span class="truncate font-medium">
													{row.tonic.name}
												</span>
												<Show when={isSaveDefault()}>
													<span class="shrink-0 rounded bg-slate-800 px-1 py-0.25 text-[9px] text-slate-400">
														Save
													</span>
												</Show>
											</div>
											<div class="font-mono text-[10px] text-purple-300/90 tabular-nums">
												{row.effectsText}
											</div>
										</div>
										<div class="flex shrink-0 items-center gap-1.5">
											<Show when={row.ownedQty !== null}>
												<span
													class={[
														"font-mono text-[10px] tabular-nums",
														(row.ownedQty ?? 0) > 0
															? "text-emerald-300"
															: "text-slate-500",
													]}
												>
													{(row.ownedQty ?? 0).toLocaleString()}
												</span>
											</Show>
											<Show when={isSelected()}>
												<Icon
													name="check"
													class="h-3.5 w-3.5 text-purple-300"
												/>
											</Show>
										</div>
									</button>
								);
							}}
						</For>
					</div>
				</Popover.Content>
			</Popover.Portal>
		</Popover>
	);
}
