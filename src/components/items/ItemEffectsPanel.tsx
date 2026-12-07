import { createMemo, For, Show } from "solid-js";
import { resolveSigilPassiveDescriptions } from "../../domain/itemsDirectory";
import { useSession } from "../../state/sessionContext";
import { capitalize, formatMultiplier } from "../../ui/format";
import { getElementTheme } from "../../ui/themes";
import { Icon } from "../Icons";

const TONIC_EFFECT_LABELS: Record<string, string> = {
	combatSoulDrops: "Combat Soul Drops",
	combatDropChance: "Combat Drop Chance",
	combatDropQuantity: "Combat Drop Quantity",
};

const SIGIL_ROLE_LABELS: Record<string, string> = {
	shapeUnique: "Perfect Shape Sigil",
	actionUnique: "Action Sigil",
	cracked: "Cracked Sigil",
};

function formatTrimmedPercent(fraction: number): string {
	return (fraction * 100).toFixed(2).replace(/\.?0+$/, "");
}

function formatElixirBonus(bonusType: string, bonusValue: number): string {
	switch (bonusType) {
		case "xpGain":
			return `Experience ×${bonusValue}`;
		case "rate":
			return `Action Rate ×${bonusValue}`;
		case "yield":
			return `Output ×${bonusValue}`;
		case "preserve":
			return `+${formatTrimmedPercent(bonusValue)}% Resource Preservation`;
		default:
			return `${bonusType} ×${bonusValue}`;
	}
}

function MetricTile(props: {
	label: string;
	value: string;
	borderClass?: string;
	labelClass?: string;
	mono?: boolean;
}) {
	return (
		<div
			class={[
				"rounded-lg border bg-slate-900/70 p-3",
				props.borderClass ?? "border-slate-800",
			]}
		>
			<div
				class={[
					"text-[10px] font-semibold tracking-wider uppercase",
					props.labelClass ?? "text-slate-400",
				]}
			>
				{props.label}
			</div>
			<div
				class={
					props.mono === false
						? "mt-1 text-xs font-medium text-slate-200"
						: "mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums"
				}
			>
				{props.value}
			</div>
		</div>
	);
}

interface IngredientRow {
	itemId: number;
	name: string;
	subtitle: string;
	amount: number;
}

function AspectIngredientList(props: {
	title: string;
	rows: readonly IngredientRow[];
	hoverBorderClass: string;
	badgeClass: string;
}) {
	const session = useSession();

	return (
		<div class="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
			<h3 class="text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
				{props.title} ({props.rows.length})
			</h3>
			<div class="mt-2 space-y-1.5">
				<For each={props.rows}>
					{(row) => {
						const haveQty = () => session.ownedQty(row.itemId);
						return (
							<a
								href={`/items/${row.itemId}`}
								class={[
									"flex items-center justify-between gap-2 rounded-md border border-slate-800/90 bg-slate-950/70 px-2.5 py-1.5 text-xs transition hover:bg-slate-900",
									props.hoverBorderClass,
								]}
							>
								<div class="min-w-0">
									<div class="truncate font-medium text-slate-100">{row.name}</div>
									<div class="truncate text-[10px] text-slate-400">
										{row.subtitle}
									</div>
								</div>
								<div class="flex shrink-0 items-center gap-1.5 font-mono text-xs tabular-nums">
									<Show when={haveQty() !== null}>
										<span
											class={[
												"text-[11px]",
												(haveQty() ?? 0) >= row.amount
													? "text-emerald-300"
													: "text-slate-400",
											]}
										>
											{haveQty() ?? 0}/{row.amount}
										</span>
									</Show>
									<span
										class={[
											"rounded px-1.5 py-0.5 text-[11px] font-semibold",
											props.badgeClass,
										]}
									>
										×{row.amount}
									</span>
								</div>
							</a>
						);
					}}
				</For>
			</div>
		</div>
	);
}

export function ItemEffectsPanel(props: { itemId: number }) {
	const session = useSession();
	const catalog = session.catalog;

	const sigilPassive = createMemo(() => catalog.sigilByItemId.get(props.itemId));
	const sigilDescriptions = createMemo(() => {
		const s = sigilPassive();
		return s ? resolveSigilPassiveDescriptions(s, catalog) : null;
	});
	const aspectDef = createMemo(() => catalog.aspectByItemId.get(props.itemId));
	const elixirDef = createMemo(() => catalog.elixirById.get(props.itemId));
	const potionDef = createMemo(() => catalog.potionById.get(props.itemId));
	const tonicDef = createMemo(() => catalog.tonicById.get(props.itemId));
	const tomeDef = createMemo(() => catalog.tomeByItemId.get(props.itemId));

	const hasSpecialEffects = createMemo(() =>
		Boolean(
			sigilPassive() || aspectDef() || elixirDef() || potionDef() || tonicDef() || tomeDef(),
		),
	);

	return (
		<Show when={hasSpecialEffects()}>
			<section
				data-testid="item-special-effects"
				class="rounded-xl border border-amber-400/25 bg-[#0c1220]/95 p-4 shadow-md"
			>
				{/* Sigil Passives (Combat + Skilling) */}
				<Show when={sigilDescriptions()}>
					{(labels) => (
						<div class="space-y-3">
							<div class="flex flex-wrap items-baseline justify-between gap-2">
								<h2 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-200 uppercase">
									<Icon name="sparkle" class="h-3.5 w-3.5 text-amber-300" />
									<span>Sigil Passives</span>
								</h2>
								<span class="text-[11px] text-slate-400">
									Automatically active while holding at least 1 copy in inventory
								</span>
							</div>
							<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
								<MetricTile
									label="Combat Sigil Passive"
									value={labels().combatLabel}
									borderClass="border-rose-500/25"
									labelClass="text-rose-300"
								/>
								<MetricTile
									label="Skilling Sigil Passive"
									value={labels().skillingLabel}
									borderClass="border-sky-500/25"
									labelClass="text-sky-300"
								/>
							</div>
						</div>
					)}
				</Show>

				{/* Aspect Multiplier & Forge Recipe */}
				<Show when={aspectDef()}>
					{(asp) => {
						const sigilRows = createMemo<IngredientRow[]>(() =>
							asp().sigils.map((req) => ({
								itemId: req.itemId,
								name: catalog.itemById.get(req.itemId)?.name ?? `Item #${req.itemId}`,
								subtitle: SIGIL_ROLE_LABELS[req.role] ?? req.role,
								amount: req.amount,
							})),
						);
						const dropRows = createMemo<IngredientRow[]>(() =>
							asp().dungeonDrops.map((drop) => ({
								itemId: drop.itemId,
								name:
									catalog.itemById.get(drop.itemId)?.name ?? `Item #${drop.itemId}`,
								subtitle:
									catalog.locationById.get(drop.locationId)?.name ??
									`Dungeon #${drop.locationId}`,
								amount: drop.amount,
							})),
						);

						return (
							<div class="space-y-3.5">
								<div class="flex flex-wrap items-center justify-between gap-2">
									<h2 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-200 uppercase">
										<Icon name="sparkle" class="h-3.5 w-3.5 text-amber-300" />
										<span>Aspect Combat &amp; Barrier Multiplier</span>
									</h2>
									<div class="flex flex-wrap items-center gap-2">
										<span class="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-slate-200 tabular-nums">
											Tier {asp().tier}
										</span>
										<span class="rounded border border-purple-400/35 bg-purple-500/12 px-2 py-0.5 text-[11px] font-medium text-purple-200">
											Shape: {capitalize(asp().shape)}
										</span>
										<span class="rounded border border-amber-400/45 bg-amber-400/15 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-200 tabular-nums">
											{formatMultiplier(asp().multiplier)}
										</span>
									</div>
								</div>

								<div class="grid grid-cols-1 gap-3 lg:grid-cols-2">
									<AspectIngredientList
										title="Required Sigils"
										rows={sigilRows()}
										hoverBorderClass="hover:border-purple-400/45"
										badgeClass="bg-purple-500/15 text-purple-200"
									/>
									<AspectIngredientList
										title="Elemental Dungeon Boss Drops"
										rows={dropRows()}
										hoverBorderClass="hover:border-rose-400/45"
										badgeClass="bg-rose-500/15 text-rose-200"
									/>
								</div>
							</div>
						);
					}}
				</Show>

				{/* Elixir */}
				<Show when={elixirDef()}>
					{(elx) => (
						<div class="space-y-2.5">
							<h2 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-200 uppercase">
								<Icon name="bolt" class="h-3.5 w-3.5 text-emerald-300" />
								<span>Elixir Skilling Effect</span>
							</h2>
							<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
								<MetricTile
									label="Per-Completion Bonus"
									value={formatElixirBonus(elx().bonusType, elx().bonusValue)}
									borderClass="border-emerald-500/25"
									labelClass="text-emerald-300"
								/>
								<MetricTile
									label="Applicable Skills"
									mono={false}
									value={
										elx().applicableSkillIds.length === 0
											? "All Eligible Archmage Skills"
											: elx()
													.applicableSkillIds.map(
														(id) =>
															catalog.skillById.get(id)?.name ??
															`Skill ${id}`,
													)
													.join(", ")
									}
								/>
							</div>
						</div>
					)}
				</Show>

				{/* Potion */}
				<Show when={potionDef()}>
					{(pot) => (
						<div class="space-y-2.5">
							<h2 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-200 uppercase">
								<Icon name="flame" class="h-3.5 w-3.5 text-rose-300" />
								<span>Combat Potion Multipliers</span>
							</h2>
							<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
								<MetricTile
									label="Damage Multiplier"
									value={formatMultiplier(pot().damageMultiplier)}
									borderClass="border-rose-500/25"
									labelClass="text-rose-300"
								/>
								<MetricTile
									label="Wizard Cast Speed Bonus"
									value={`+${formatTrimmedPercent(pot().wizardCastSpeedBonus)}%`}
									borderClass="border-amber-400/25"
									labelClass="text-amber-300"
								/>
							</div>
						</div>
					)}
				</Show>

				{/* Tonic */}
				<Show when={tonicDef()}>
					{(ton) => (
						<div class="space-y-2.5">
							<h2 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-200 uppercase">
								<Icon name="bolt" class="h-3.5 w-3.5 text-cyan-300" />
								<span>Combat Tonic Multipliers</span>
							</h2>
							<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
								<For each={ton().effects}>
									{(eff) => (
										<MetricTile
											label={TONIC_EFFECT_LABELS[eff.type] ?? eff.type}
											value={`×${eff.value}`}
											borderClass="border-cyan-500/25"
											labelClass="text-cyan-300"
										/>
									)}
								</For>
							</div>
						</div>
					)}
				</Show>

				{/* Spell Tome */}
				<Show when={tomeDef()}>
					{(tome) => (
						<div class="space-y-2.5">
							<div class="flex flex-wrap items-center justify-between gap-2">
								<h2 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-200 uppercase">
									<Icon name="flame" class="h-3.5 w-3.5 text-amber-300" />
									<span>Spell Tome Combat Multipliers</span>
								</h2>
								<div class="flex items-center gap-1.5">
									<span
										class={[
											"rounded border px-2 py-0.5 text-[11px] font-semibold uppercase",
											getElementTheme(tome().elementType).badgeClass,
										]}
									>
										{tome().elementType}
									</span>
									<span class="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
										Rank {Math.round(tome().progressionRank)}
									</span>
								</div>
							</div>
							<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
								<MetricTile
									label="Arcane Pulse Multiplier"
									value={formatMultiplier(tome().arcanePulseMultiplier)}
								/>
								<MetricTile
									label="Wizard Spell Damage"
									value={`+${formatTrimmedPercent(tome().wizardSpellDamageMultiplier)}% (${formatMultiplier(1 + tome().wizardSpellDamageMultiplier)})`}
									borderClass="border-amber-400/25"
									labelClass="text-amber-300"
								/>
								<MetricTile
									label="Wizard Cast Rate"
									value={`+${formatTrimmedPercent(tome().wizardCastRateBonus)}%`}
									borderClass="border-sky-400/25"
									labelClass="text-sky-300"
								/>
							</div>
							<Show when={tome().skillingBonus}>
								{(sb) => (
									<div
										data-testid="tome-skilling-bonus"
										class="rounded-lg border border-emerald-500/30 bg-emerald-500/8 px-3 py-2"
									>
										<div class="text-[10px] font-semibold tracking-wider text-emerald-300 uppercase">
											Skilling Tome Bonus
										</div>
										<div class="mt-0.5 text-xs font-medium text-emerald-100">
											{sb().bonusDescription}
										</div>
									</div>
								)}
							</Show>
						</div>
					)}
				</Show>
			</section>
		</Show>
	);
}
