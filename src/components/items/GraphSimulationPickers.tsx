import { Popover } from "@kobalte/core/popover";
import { createMemo, createSignal, For, Show } from "solid-js";
import { computeScaledElixirValue } from "../../domain/bonus/helpers";
import { getBonusEngine } from "../../domain/bonusEngine";
import {
	COMBAT_STAGE_ELEMENTS,
	getActivePotionSummary,
	getDefaultCombatStageElement,
	getDefaultPotionId,
	getEffectiveCombatStageElement,
} from "../../domain/simulationOverrides";
import type { ElixirDef, LocationRegion, PotionDef } from "../../domain/types";
import { useSession } from "../../state/sessionContext";
import { Icon } from "../Icons";

const STAGE_ELEMENT_META: Record<
	LocationRegion,
	{ label: string; description: string; dotColor: string; activeClass: string }
> = {
	neutral: {
		label: "Neutral",
		description: "No elemental synergy or contrast",
		dotColor: "#94a3b8",
		activeClass: "border-slate-500/60 bg-slate-800/80 text-slate-100",
	},
	fire: {
		label: "Fire",
		description: "Fire Attunement synergy · Ice/Lightning contrast",
		dotColor: "#ef5350",
		activeClass: "border-rose-400/55 bg-rose-500/18 text-rose-100",
	},
	ice: {
		label: "Ice",
		description: "Ice Attunement synergy · Fire/Lightning contrast",
		dotColor: "#38bdf8",
		activeClass: "border-sky-400/55 bg-sky-500/18 text-sky-100",
	},
	lightning: {
		label: "Lightning",
		description: "Lightning Attunement synergy · Fire/Ice contrast",
		dotColor: "#facc15",
		activeClass: "border-amber-400/55 bg-amber-400/18 text-amber-100",
	},
};

const ELIXIR_BONUS_LABELS: Record<string, string> = {
	xpGain: "XP",
	rate: "Rate",
	yield: "Output",
	preserve: "Preserve",
};

function formatElixirBonus(elixir: ElixirDef, effectiveValue: number): string {
	const label = ELIXIR_BONUS_LABELS[elixir.bonusType] ?? elixir.bonusType;
	if (elixir.bonusType === "preserve") {
		return `+${Number((effectiveValue * 100).toFixed(1))}% ${label}`;
	}
	return `×${Number(effectiveValue.toFixed(2))} ${label}`;
}

function formatFlaskBonus(potion: PotionDef, alchemyStrength: number): string {
	const effDmg = 1 + (potion.damageMultiplier - 1) * alchemyStrength;
	const effCast = potion.wizardCastSpeedBonus * alchemyStrength;
	const parts = [`×${Number(effDmg.toFixed(2))} Dmg`];
	if (effCast > 0) {
		parts.push(`+${Number((effCast * 100).toFixed(1))}% Cast`);
	}
	return parts.join(" · ");
}

export function CombatStagePickerChip() {
	const session = useSession();
	const [open, setOpen] = createSignal(false);

	const isOverridden = () => session.overrides().combatStageElement !== undefined;
	const defaultElement = createMemo(() =>
		getDefaultCombatStageElement(session.catalog, session.activeSave()),
	);
	const activeElement = createMemo(() =>
		getEffectiveCombatStageElement(session.catalog, session.effectiveSave()),
	);
	const currentLocationName = createMemo(() => {
		const locId = session.activeSave()?.raw.map?.currentLocationId;
		if (locId == null) return null;
		return session.catalog.locationById.get(locId)?.name ?? null;
	});
	const meta = () => STAGE_ELEMENT_META[activeElement()];

	const selectElement = (el: LocationRegion) => {
		session.setCombatStageElementOverride(el);
		setOpen(false);
	};

	return (
		<Popover open={open()} onOpenChange={setOpen} placement="bottom-start" gutter={6}>
			<Popover.Trigger
				type="button"
				data-testid="graph-stage-picker"
				class={[
					"inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
					isOverridden()
						? `${meta().activeClass} ring-1 ring-amber-400/30`
						: activeElement() !== "neutral"
							? `${meta().activeClass} opacity-95 hover:opacity-100`
							: "border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-slate-100",
				]}
			>
				<span
					aria-hidden="true"
					title={isOverridden() ? "Simulated override" : undefined}
					class={[
						"h-2 w-2 shrink-0 rounded-full",
						isOverridden() ? "ring-2 ring-white/40" : "",
					]}
					style={{ "background-color": meta().dotColor }}
				/>
				<span class="font-medium">Stage: {meta().label}</span>
				<span aria-hidden="true" class="text-[10px] opacity-70">
					▾
				</span>
			</Popover.Trigger>

			<Popover.Portal>
				<Popover.Content
					data-testid="graph-stage-popover"
					class="kb-popover-content z-50 w-76 max-w-[calc(100vw-1rem)] rounded-lg border border-slate-700/90 bg-[#0b111f] p-3 text-xs text-slate-200 shadow-2xl"
				>
					<div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
						<Popover.Title class="font-semibold text-slate-100">
							Combat Stage Element
						</Popover.Title>
						<div class="flex items-center gap-1.5">
							<Show when={isOverridden()}>
								<button
									type="button"
									data-testid="graph-stage-reset-btn"
									onClick={() => session.resetCombatStageElementOverride()}
									class="cursor-pointer rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 hover:border-amber-400/50 hover:text-amber-200"
								>
									Reset
								</button>
							</Show>
							<Popover.CloseButton
								aria-label="Close combat stage selector"
								class="flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100"
							>
								<Icon name="close" class="h-3.5 w-3.5" />
							</Popover.CloseButton>
						</div>
					</div>

					<p class="mt-2 text-[10px] text-slate-400">
						<Show
							when={currentLocationName()}
							fallback="Controls Elemental Synergy & Contrast for Attunement rates."
						>
							{(locName) => (
								<>
									Save location:{" "}
									<span class="text-slate-200">{locName()}</span> (
									{STAGE_ELEMENT_META[defaultElement()].label})
								</>
							)}
						</Show>
					</p>

					<div class="mt-2 space-y-1">
						<For each={COMBAT_STAGE_ELEMENTS}>
							{(el) => {
								const elMeta = STAGE_ELEMENT_META[el];
								const isSelected = () => activeElement() === el;
								const isSaveDefault = () =>
									session.activeSave() !== null && defaultElement() === el;
								return (
									<button
										type="button"
										data-testid={`graph-stage-option-${el}`}
										onClick={() => selectElement(el)}
										class={[
											"flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition",
											isSelected()
												? elMeta.activeClass
												: "border-transparent bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900",
										]}
									>
										<div class="min-w-0">
											<div class="flex items-center gap-1.5">
												<span
													aria-hidden="true"
													class="h-2 w-2 shrink-0 rounded-full"
													style={{ "background-color": elMeta.dotColor }}
												/>
												<span class="font-medium">{elMeta.label}</span>
												<Show when={isSaveDefault()}>
													<span class="shrink-0 rounded bg-slate-800 px-1 py-0.25 text-[9px] text-slate-400">
														Save
													</span>
												</Show>
											</div>
											<div class="mt-0.5 text-[10px] text-slate-400">
												{elMeta.description}
											</div>
										</div>
										<Show when={isSelected()}>
											<Icon
												name="check"
												class="h-3.5 w-3.5 shrink-0 text-amber-300"
											/>
										</Show>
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

export function GlobalElixirPickerChip() {
	const session = useSession();
	const [open, setOpen] = createSignal(false);

	const globalOverride = () => session.overrides().globalElixirId;
	const hasPerSkillOverrides = () => Object.keys(session.overrides().elixirsBySkill).length > 0;
	const isOverridden = () => globalOverride() !== undefined || hasPerSkillOverrides();

	const saveActiveElixirSummary = createMemo(() => {
		const save = session.activeSave();
		if (!save) {
			return {
				distinctIds: [] as number[],
				equippedSkillCount: 0,
				uniformElixir: null as ElixirDef | null,
			};
		}
		const selected = save.raw.elixirs?.selectedElixirs ?? {};
		const unique = new Set<number>();
		let equippedSkillCount = 0;
		for (const skill of session.catalog.skills) {
			const rawId = selected[String(skill.id)];
			if (rawId == null) continue;
			const qty = save.inventory.get(rawId) ?? 0;
			const reserveOne = save.saveOneForAllItems || save.saveOneItems.has(rawId);
			const usable = reserveOne ? Math.max(0, qty - 1) : qty;
			if (usable > 0 && session.catalog.elixirById.has(rawId)) {
				unique.add(rawId);
				equippedSkillCount += 1;
			}
		}
		const distinctIds = [...unique];
		const uniformElixir =
			distinctIds.length === 1 && equippedSkillCount === session.catalog.skills.length
				? (session.catalog.elixirById.get(distinctIds[0]) ?? null)
				: null;
		return { distinctIds, equippedSkillCount, uniformElixir };
	});

	const selectedGlobalElixir = createMemo(() => {
		const ov = globalOverride();
		if (ov === undefined || ov === null) return null;
		return session.catalog.elixirById.get(ov) ?? null;
	});

	const currentSelectionId = createMemo<number | null | "mixed">(() => {
		if (hasPerSkillOverrides()) return "mixed";
		const ov = globalOverride();
		if (ov !== undefined) return ov;
		const summary = saveActiveElixirSummary();
		if (summary.equippedSkillCount === 0) return null;
		if (summary.uniformElixir) return summary.uniformElixir.id;
		return "mixed";
	});

	const triggerLabel = createMemo(() => {
		if (hasPerSkillOverrides()) {
			return "Elixir: Per-Skill";
		}
		const ov = globalOverride();
		if (ov !== undefined) {
			const el = selectedGlobalElixir();
			return el ? `Elixir: ${el.name}` : "Elixir: None";
		}
		const summary = saveActiveElixirSummary();
		if (summary.uniformElixir) return `Elixir: ${summary.uniformElixir.name}`;
		if (summary.equippedSkillCount > 0) {
			return `Elixir: Save (${summary.equippedSkillCount} ${summary.equippedSkillCount === 1 ? "skill" : "skills"})`;
		}
		return "Elixir: None";
	});

	const hasActiveElixir = () => {
		const sel = currentSelectionId();
		return sel !== null;
	};

	const activeDetailItemId = () => {
		const sel = currentSelectionId();
		return typeof sel === "number" ? sel : null;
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
		session.setGlobalElixirOverride(elixirId);
		setOpen(false);
	};

	return (
		<Popover open={open()} onOpenChange={setOpen} placement="bottom-start" gutter={6}>
			<Popover.Trigger
				type="button"
				data-testid="graph-elixir-picker"
				class={[
					"inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition focus-visible:ring-1 focus-visible:ring-purple-400/60 focus-visible:outline-none",
					hasActiveElixir()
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
				<span class="font-medium">{triggerLabel()}</span>
				<span aria-hidden="true" class="text-[10px] opacity-70">
					▾
				</span>
			</Popover.Trigger>

			<Popover.Portal>
				<Popover.Content
					data-testid="graph-elixir-popover"
					class="kb-popover-content z-50 w-80 max-w-[calc(100vw-1rem)] rounded-lg border border-slate-700/90 bg-[#0b111f] p-3 text-xs text-slate-200 shadow-2xl"
				>
					<div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
						<Popover.Title class="font-semibold text-slate-100">
							Skill Elixir (All Skills)
						</Popover.Title>
						<div class="flex items-center gap-2">
							<Show when={activeDetailItemId()}>
								{(itemId) => (
									<a
										href={`/items/${itemId()}`}
										data-testid="graph-elixir-detail-link"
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
									data-testid="graph-elixir-reset-btn"
									onClick={() => session.resetGlobalElixirOverride()}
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
							data-testid="graph-elixir-option-none"
							onClick={() => selectElixir(null)}
							class={[
								"flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition",
								currentSelectionId() === null
									? "border-purple-400/50 bg-purple-500/15 text-slate-100"
									: "border-transparent bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900",
							]}
						>
							<span class="font-medium">None</span>
							<Show when={currentSelectionId() === null}>
								<Icon name="check" class="h-3.5 w-3.5 text-purple-300" />
							</Show>
						</button>

						<For each={elixirRows()}>
							{(row) => {
								const isSelected = () => currentSelectionId() === row.elixir.id;
								return (
									<button
										type="button"
										data-testid={`graph-elixir-option-${row.elixir.id}`}
										onClick={() => selectElixir(row.elixir.id)}
										class={[
											"flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition",
											isSelected()
												? "border-purple-400/50 bg-purple-500/15 text-slate-100"
												: "border-transparent bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900",
										]}
									>
										<div class="min-w-0">
											<div class="truncate font-medium">
												{row.elixir.name}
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

export function FlaskPickerChip() {
	const session = useSession();
	const [open, setOpen] = createSignal(false);

	const isOverridden = () => session.overrides().potionId !== undefined;
	const defaultPotionId = createMemo(() =>
		getDefaultPotionId(session.catalog, session.activeSave()),
	);
	const activeFlask = createMemo(() =>
		getActivePotionSummary(session.catalog, session.effectiveSave()),
	);
	const currentPotionId = () => activeFlask()?.itemId ?? null;

	const flaskRows = createMemo(() => {
		const save = session.activeSave();
		const engine = save ? getBonusEngine(session.catalog, save) : null;
		const alchemyStrength = engine?.getSourceStrength("alchemy") ?? 1;
		return session.catalog.potions.map((potion) => ({
			potion,
			name: session.catalog.itemById.get(potion.id)?.name ?? `Flask #${potion.id}`,
			effectsText: formatFlaskBonus(potion, alchemyStrength),
			ownedQty: save ? (save.inventory.get(potion.id) ?? 0) : null,
		}));
	});

	const selectFlask = (potionId: number | null) => {
		session.setPotionOverride(potionId);
		setOpen(false);
	};

	return (
		<Popover open={open()} onOpenChange={setOpen} placement="bottom-start" gutter={6}>
			<Popover.Trigger
				type="button"
				data-testid="graph-flask-picker"
				class={[
					"inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition focus-visible:ring-1 focus-visible:ring-rose-400/60 focus-visible:outline-none",
					activeFlask()
						? isOverridden()
							? "border-rose-400/60 bg-rose-500/18 text-rose-100 ring-1 ring-rose-400/30 hover:border-rose-300/70"
							: "border-rose-400/35 bg-rose-500/10 text-rose-200 hover:border-rose-400/60"
						: isOverridden()
							? "border-rose-400/45 bg-slate-900/80 text-slate-300 ring-1 ring-rose-400/25 hover:border-rose-400/60"
							: "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:border-rose-400/40 hover:text-slate-200",
				]}
			>
				<Show when={isOverridden()}>
					<span
						title="Simulated override"
						class="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-300"
					/>
				</Show>
				<Show
					when={activeFlask()}
					fallback={<span class="font-medium">Flask: None</span>}
				>
					{(flask) => (
						<>
							<span class="font-medium">Flask: {flask().name}</span>
							<Show when={session.activeSave() !== null}>
								<span class="font-mono text-[11px] tabular-nums">
									({flask().ownedQty.toLocaleString()})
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
					data-testid="graph-flask-popover"
					class="kb-popover-content z-50 w-80 max-w-[calc(100vw-1rem)] rounded-lg border border-slate-700/90 bg-[#0b111f] p-3 text-xs text-slate-200 shadow-2xl"
				>
					<div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
						<Popover.Title class="font-semibold text-slate-100">
							Combat Flask
						</Popover.Title>
						<div class="flex items-center gap-2">
							<Show when={activeFlask()}>
								{(flask) => (
									<a
										href={`/items/${flask().itemId}`}
										data-testid="graph-flask-detail-link"
										onClick={() => setOpen(false)}
										class="text-[11px] text-rose-300 hover:underline"
									>
										Item →
									</a>
								)}
							</Show>
							<Show when={isOverridden()}>
								<button
									type="button"
									data-testid="graph-flask-reset-btn"
									onClick={() => session.resetPotionOverride()}
									class="cursor-pointer rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 hover:border-rose-400/50 hover:text-rose-200"
								>
									Reset
								</button>
							</Show>
							<Popover.CloseButton
								aria-label="Close flask selector"
								class="flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100"
							>
								<Icon name="close" class="h-3.5 w-3.5" />
							</Popover.CloseButton>
						</div>
					</div>

					<div class="mt-2 max-h-72 space-y-1 overflow-y-auto pr-0.5">
						<button
							type="button"
							data-testid="graph-flask-option-none"
							onClick={() => selectFlask(null)}
							class={[
								"flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition",
								currentPotionId() === null
									? "border-rose-400/50 bg-rose-500/15 text-slate-100"
									: "border-transparent bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900",
							]}
						>
							<span class="font-medium">None</span>
							<div class="flex items-center gap-1.5">
								<Show
									when={
										session.activeSave() !== null && defaultPotionId() === null
									}
								>
									<span class="rounded bg-slate-800 px-1 py-0.25 text-[9px] text-slate-400">
										Save
									</span>
								</Show>
								<Show when={currentPotionId() === null}>
									<Icon name="check" class="h-3.5 w-3.5 text-rose-300" />
								</Show>
							</div>
						</button>

						<For each={flaskRows()}>
							{(row) => {
								const isSelected = () => currentPotionId() === row.potion.id;
								const isSaveDefault = () =>
									session.activeSave() !== null &&
									defaultPotionId() === row.potion.id;
								return (
									<button
										type="button"
										data-testid={`graph-flask-option-${row.potion.id}`}
										onClick={() => selectFlask(row.potion.id)}
										class={[
											"flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition",
											isSelected()
												? "border-rose-400/50 bg-rose-500/15 text-slate-100"
												: "border-transparent bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900",
										]}
									>
										<div class="min-w-0">
											<div class="flex items-center gap-1.5">
												<span class="truncate font-medium">
													{row.name}
												</span>
												<Show when={isSaveDefault()}>
													<span class="shrink-0 rounded bg-slate-800 px-1 py-0.25 text-[9px] text-slate-400">
														Save
													</span>
												</Show>
											</div>
											<div class="font-mono text-[10px] text-rose-300/90 tabular-nums">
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
													class="h-3.5 w-3.5 text-rose-300"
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
