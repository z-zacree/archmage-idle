import { Popover } from "@kobalte/core/popover";
import { createMemo, createSignal, For, Show } from "solid-js";
import { computeScaledElixirValue } from "../../domain/bonus/helpers";
import { getBonusEngine } from "../../domain/bonusEngine";
import {
	CAULDRON_ELEMENTS,
	CAULDRON_TIERS,
	type CauldronConfig,
	type CauldronElement,
	computeCauldronConfigPreview,
	getDefaultCauldronConfig,
	getDefaultSkillElixirId,
} from "../../domain/simulationOverrides";
import type { ElixirDef, SkillBonusSummary } from "../../domain/types";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";

const ELIXIR_BONUS_LABELS: Record<string, string> = {
	xpGain: "XP",
	rate: "Rate",
	yield: "Output",
	preserve: "Preserve",
};

const CAULDRON_ELEMENT_META: Record<
	CauldronElement,
	{ label: string; shortEffect: string; activeClass: string; dotColor: string }
> = {
	fire: {
		label: "Fire",
		shortEffect: "XP",
		activeClass: "border-rose-400/50 bg-rose-500/15 text-rose-200",
		dotColor: "#ef5350",
	},
	ice: {
		label: "Ice",
		shortEffect: "Preserve",
		activeClass: "border-sky-400/50 bg-sky-500/15 text-sky-200",
		dotColor: "#38bdf8",
	},
	lightning: {
		label: "Lightning",
		shortEffect: "Output",
		activeClass: "border-amber-400/50 bg-amber-400/15 text-amber-200",
		dotColor: "#facc15",
	},
	chromatic: {
		label: "Chromatic",
		shortEffect: "Rate",
		activeClass: "border-purple-400/50 bg-purple-500/15 text-purple-200",
		dotColor: "#c084fc",
	},
};

function formatElixirBonus(elixir: ElixirDef, effectiveValue: number): string {
	const label = ELIXIR_BONUS_LABELS[elixir.bonusType] ?? elixir.bonusType;
	if (elixir.bonusType === "preserve") {
		return `+${Number((effectiveValue * 100).toFixed(1))}% ${label}`;
	}
	return `×${Number(effectiveValue.toFixed(2))} ${label}`;
}

export function ElixirPickerChip(props: {
	skillId: number;
	activeElixir: SkillBonusSummary["activeElixir"];
}) {
	const session = useSession();
	const [open, setOpen] = createSignal(false);

	const defaultElixirId = createMemo(() =>
		getDefaultSkillElixirId(session.catalog, session.activeSave(), props.skillId),
	);
	const currentElixirId = () => props.activeElixir?.itemId ?? null;
	const isOverridden = () => {
		const ov = session.overrides();
		if (props.skillId in ov.elixirsBySkill) {
			return ov.elixirsBySkill[props.skillId] !== defaultElixirId();
		}
		return ov.globalElixirId !== undefined && ov.globalElixirId !== defaultElixirId();
	};

	const elixirRows = createMemo(() => {
		const save = session.activeSave();
		const engine = save ? getBonusEngine(session.catalog, save) : null;
		return session.catalog.elixirs.map((elixir) => {
			const effectiveValue = engine
				? computeScaledElixirValue(elixir, engine)
				: elixir.bonusValue;
			const ownedQty = save ? (save.inventory.get(elixir.id) ?? 0) : null;
			return {
				elixir,
				bonusText: formatElixirBonus(elixir, effectiveValue),
				ownedQty,
			};
		});
	});

	const selectElixir = (elixirId: number | null) => {
		session.setSkillElixirOverride(props.skillId, elixirId);
		setOpen(false);
	};

	return (
		<Popover open={open()} onOpenChange={setOpen} placement="bottom-start" gutter={6}>
			<Popover.Trigger
				type="button"
				data-testid="active-elixir-badge"
				class={[
					"inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition focus-visible:ring-1 focus-visible:ring-purple-400/60 focus-visible:outline-none",
					props.activeElixir
						? isOverridden()
							? "border-purple-400/60 bg-purple-500/18 text-purple-100 ring-1 ring-purple-400/30 hover:border-purple-300/70"
							: "border-purple-400/30 bg-purple-500/10 text-purple-200 hover:border-purple-400/60"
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
				<Show
					when={props.activeElixir}
					fallback={<span class="font-medium">Elixir: None</span>}
				>
					{(el) => (
						<>
							<span class="font-medium">Elixir: {el().name}</span>
							<Show when={session.activeSave() !== null}>
								<span class="font-mono text-[11px] tabular-nums">
									({el().ownedQty.toLocaleString()} owned)
								</span>
							</Show>
						</>
					)}
				</Show>
				<span aria-hidden="true" class="text-[10px] opacity-70">
					▾
				</span>
			</Popover.Trigger>

			<Popover.Portal>
				<Popover.Content
					data-testid="elixir-picker-popover"
					class="kb-popover-content z-50 w-80 max-w-[calc(100vw-1rem)] rounded-lg border border-slate-700/90 bg-[#0b111f] p-3 text-xs text-slate-200 shadow-2xl"
				>
					<div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
						<Popover.Title class="font-semibold text-slate-100">
							Skill Elixir
						</Popover.Title>
						<div class="flex items-center gap-2">
							<Show when={props.activeElixir}>
								{(el) => (
									<a
										href={`/items/${el().itemId}`}
										data-testid="elixir-detail-link"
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
									data-testid="elixir-reset-btn"
									onClick={() => session.resetSkillElixirOverride(props.skillId)}
									class="cursor-pointer rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 hover:border-purple-400/50 hover:text-purple-200"
								>
									Reset
								</button>
							</Show>
							<Popover.CloseButton
								aria-label="Close elixir selector"
								class="flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100"
							>
								<Icon name="close" class="h-3.5 w-3.5" />
							</Popover.CloseButton>
						</div>
					</div>

					<div class="mt-2 max-h-72 space-y-1 overflow-y-auto pr-0.5">
						<button
							type="button"
							data-testid="elixir-option-none"
							onClick={() => selectElixir(null)}
							class={[
								"flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition",
								currentElixirId() === null
									? "border-purple-400/50 bg-purple-500/15 text-slate-100"
									: "border-transparent bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900",
							]}
						>
							<span class="font-medium">None</span>
							<div class="flex items-center gap-1.5">
								<Show
									when={session.activeSave() !== null && defaultElixirId() === null}
								>
									<span class="rounded bg-slate-800 px-1 py-0.25 text-[9px] text-slate-400">
										Save
									</span>
								</Show>
								<Show when={currentElixirId() === null}>
									<Icon name="check" class="h-3.5 w-3.5 text-purple-300" />
								</Show>
							</div>
						</button>

						<For each={elixirRows()}>
							{(row) => {
								const isSelected = () => currentElixirId() === row.elixir.id;
								const isSaveDefault = () =>
									session.activeSave() !== null &&
									defaultElixirId() === row.elixir.id;
								return (
									<button
										type="button"
										data-testid={`elixir-option-${row.elixir.id}`}
										onClick={() => selectElixir(row.elixir.id)}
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
													{row.elixir.name}
												</span>
												<Show when={isSaveDefault()}>
													<span class="shrink-0 rounded bg-slate-800 px-1 py-0.25 text-[9px] text-slate-400">
														Save
													</span>
												</Show>
											</div>
											<div class="font-mono text-[10px] text-purple-300/90 tabular-nums">
												{row.bonusText}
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

export function CauldronPickerChip(props: { cauldron: SkillBonusSummary["cauldron"] }) {
	const session = useSession();
	const [open, setOpen] = createSignal(false);

	const isOverridden = () => session.overrides().cauldron !== null;

	const currentConfig = createMemo<CauldronConfig>(() => {
		const ov = session.overrides().cauldron;
		if (ov) return ov;
		return getDefaultCauldronConfig(session.activeSave());
	});

	const preview = createMemo(() =>
		computeCauldronConfigPreview(session.catalog, currentConfig()),
	);

	const updateConfig = (patch: Partial<CauldronConfig>) => {
		session.setCauldronOverride({
			...currentConfig(),
			...patch,
		});
	};

	return (
		<Popover open={open()} onOpenChange={setOpen} placement="bottom-start" gutter={6}>
			<Popover.Trigger
				type="button"
				data-testid="active-cauldron-badge"
				class={[
					"inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
					props.cauldron.active
						? isOverridden()
							? "border-amber-400/60 bg-amber-400/18 text-amber-100 ring-1 ring-amber-400/30 hover:border-amber-300/70"
							: "border-amber-400/30 bg-amber-400/10 text-amber-200 hover:border-amber-400/60"
						: isOverridden()
							? "border-amber-400/45 bg-slate-900/80 text-slate-300 ring-1 ring-amber-400/25 hover:border-amber-400/60"
							: "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:border-amber-400/40 hover:text-slate-200",
				]}
			>
				<Show when={isOverridden()}>
					<span
						title="Simulated override"
						class="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300"
					/>
				</Show>
				<Icon name="flame" class="h-3.5 w-3.5 shrink-0" />
				<Show
					when={props.cauldron.active}
					fallback={<span class="font-medium">Cauldron: Off</span>}
				>
					<span>
						Cauldron T{props.cauldron.tier + 1}:{" "}
						<strong class="font-mono tabular-nums">{props.cauldron.buffLabel}</strong>
					</span>
				</Show>
				<span aria-hidden="true" class="text-[10px] opacity-70">
					▾
				</span>
			</Popover.Trigger>

			<Popover.Portal>
				<Popover.Content
					data-testid="cauldron-picker-popover"
					class="kb-popover-content z-50 w-80 max-w-[calc(100vw-1rem)] rounded-lg border border-slate-700/90 bg-[#0b111f] p-3 text-xs text-slate-200 shadow-2xl"
				>
					<div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
						<Popover.Title class="flex items-center gap-1.5 font-semibold text-slate-100">
							<Icon name="flame" class="h-3.5 w-3.5 text-amber-300" />
							<span>Runic Cauldron</span>
						</Popover.Title>
						<div class="flex items-center gap-1.5">
							<button
								type="button"
								data-testid="cauldron-active-toggle"
								aria-pressed={currentConfig().active ? "true" : "false"}
								onClick={() => updateConfig({ active: !currentConfig().active })}
								class={[
									"cursor-pointer rounded border px-2 py-0.5 text-[10px] font-semibold transition",
									currentConfig().active
										? "border-emerald-500/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
										: "border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-600 hover:text-slate-200",
								]}
							>
								{currentConfig().active ? "Active" : "Off"}
							</button>
							<Show when={isOverridden()}>
								<button
									type="button"
									data-testid="cauldron-reset-btn"
									onClick={() => session.resetCauldronOverride()}
									class="cursor-pointer rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 hover:border-amber-400/50 hover:text-amber-200"
								>
									Reset
								</button>
							</Show>
							<Popover.CloseButton
								aria-label="Close cauldron settings"
								class="flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100"
							>
								<Icon name="close" class="h-3.5 w-3.5" />
							</Popover.CloseButton>
						</div>
					</div>

					<div class="mt-2.5 space-y-2.5">
						{/* Element Selector */}
						<div class="space-y-1">
							<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
								Element
							</div>
							<div class="grid grid-cols-2 gap-1.5">
								<For each={CAULDRON_ELEMENTS}>
									{(el) => {
										const meta = CAULDRON_ELEMENT_META[el];
										const isSelected = () =>
											currentConfig().active &&
											currentConfig().element === el;
										return (
											<button
												type="button"
												data-testid={`cauldron-element-${el}`}
												aria-pressed={isSelected() ? "true" : "false"}
												onClick={() =>
													updateConfig({ active: true, element: el })
												}
												class={[
													"flex cursor-pointer items-center justify-between gap-1.5 rounded-md border px-2 py-1.5 text-[11px] transition",
													isSelected()
														? meta.activeClass
														: "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700",
												]}
											>
												<span class="flex items-center gap-1.5 font-medium">
													<span
														class="h-2 w-2 shrink-0 rounded-full"
														style={{
															"background-color": meta.dotColor,
														}}
													/>
													<span>{meta.label}</span>
												</span>
												<span class="font-mono text-[10px] opacity-75">
													{meta.shortEffect}
												</span>
											</button>
										);
									}}
								</For>
							</div>
						</div>

						{/* Tier Selector (T1 - T6) */}
						<div class="space-y-1">
							<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
								Rune Tier
							</div>
							<div class="grid grid-cols-6 gap-1">
								<For each={CAULDRON_TIERS}>
									{(tierIdx) => {
										const isSelected = () =>
											currentConfig().active &&
											currentConfig().tier === tierIdx;
										return (
											<button
												type="button"
												data-testid={`cauldron-tier-${tierIdx + 1}`}
												aria-pressed={isSelected() ? "true" : "false"}
												onClick={() =>
													updateConfig({ active: true, tier: tierIdx })
												}
												class={[
													"cursor-pointer rounded-md border py-1 font-mono text-[11px] font-semibold tabular-nums transition",
													isSelected()
														? "border-amber-400/60 bg-amber-400/18 text-amber-200"
														: "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200",
												]}
											>
												T{tierIdx + 1}
											</button>
										);
									}}
								</For>
							</div>
						</div>

						{/* Chambers (Hearth x2, Crucible x2) */}
						<div class="space-y-1">
							<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
								Chambers (Magnitude)
							</div>
							<div class="grid grid-cols-2 gap-1.5">
								<button
									type="button"
									data-testid="cauldron-hearth-toggle"
									aria-pressed={currentConfig().hearthEnabled ? "true" : "false"}
									onClick={() =>
										updateConfig({
											active: true,
											hearthEnabled: !currentConfig().hearthEnabled,
										})
									}
									class={[
										"flex cursor-pointer items-center justify-between rounded-md border px-2 py-1.5 text-[11px] transition",
										currentConfig().hearthEnabled
											? "border-amber-400/50 bg-amber-400/15 text-amber-200"
											: "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200",
									]}
								>
									<span class="font-medium">Hearth</span>
									<span class="font-mono text-[10px]">×2</span>
								</button>
								<button
									type="button"
									data-testid="cauldron-crucible-toggle"
									aria-pressed={
										currentConfig().crucibleEnabled ? "true" : "false"
									}
									onClick={() =>
										updateConfig({
											active: true,
											crucibleEnabled: !currentConfig().crucibleEnabled,
										})
									}
									class={[
										"flex cursor-pointer items-center justify-between rounded-md border px-2 py-1.5 text-[11px] transition",
										currentConfig().crucibleEnabled
											? "border-amber-400/50 bg-amber-400/15 text-amber-200"
											: "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200",
									]}
								>
									<span class="font-medium">Crucible</span>
									<span class="font-mono text-[10px]">×2</span>
								</button>
							</div>
						</div>

						{/* Live Effective Buff Preview */}
						<div class="flex items-center justify-between rounded-md border border-slate-800/90 bg-slate-900/70 px-2.5 py-1.5 text-[11px]">
							<span class="text-slate-400">Effect</span>
							<span class="font-mono font-semibold text-amber-200 tabular-nums">
								{preview().buffLabel
									? `${preview().buffLabel} (${preview().chambers})`
									: "Inactive"}
							</span>
						</div>
					</div>
				</Popover.Content>
			</Popover.Portal>
		</Popover>
	);
}
