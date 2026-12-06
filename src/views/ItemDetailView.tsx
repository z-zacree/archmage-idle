import { useParams } from "@solidjs/router";
import { createMemo, For, Show } from "solid-js";
import { Icon } from "../components/Icons";
import { getCatalog } from "../domain/catalog";
import {
	describeAcquisitionSource,
	formatRawItemCategory,
	getOwnedQuantity,
	isItemDiscovered,
	resolveSigilPassiveDescriptions,
} from "../domain/itemsDirectory";
import type { UsedInConsumer } from "../domain/types";
import { useSession } from "../state/sessionContext";

const RARITY_BADGE_CLASSES: Record<string, string> = {
	common: "border-slate-700/80 bg-slate-800/70 text-slate-300",
	uncommon: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
	rare: "border-sky-500/35 bg-sky-500/10 text-sky-300",
	epic: "border-purple-500/35 bg-purple-500/10 text-purple-300",
	legendary: "border-amber-400/40 bg-amber-400/12 text-amber-200",
	mythic: "border-rose-400/45 bg-rose-500/12 text-rose-200",
};

const CONSUMER_KIND_META: Record<UsedInConsumer["kind"], { label: string; badgeClass: string }> = {
	action: {
		label: "Action",
		badgeClass: "border-indigo-400/35 bg-indigo-500/12 text-indigo-200",
	},
	aspect: {
		label: "Aspect",
		badgeClass: "border-amber-400/40 bg-amber-400/12 text-amber-200",
	},
	transform: {
		label: "Transform",
		badgeClass: "border-purple-400/35 bg-purple-500/12 text-purple-200",
	},
	spirit: {
		label: "Spirit",
		badgeClass: "border-cyan-400/35 bg-cyan-500/12 text-cyan-200",
	},
	appraisal_identify: {
		label: "Appraisal",
		badgeClass: "border-sky-400/35 bg-sky-500/12 text-sky-200",
	},
	diplomacy: {
		label: "Diplomacy",
		badgeClass: "border-emerald-400/35 bg-emerald-500/12 text-emerald-200",
	},
};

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

function formatCleanMultiplier(val: number): string {
	return val.toFixed(2).replace(/\.00$/, ".00");
}

function formatTrimmedPercent(fraction: number): string {
	return (fraction * 100).toFixed(2).replace(/\.?0+$/, "");
}

function capitalize(text: string): string {
	if (!text) return text;
	return text.charAt(0).toUpperCase() + text.slice(1);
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

function getElementBadgeClass(element: string): string {
	switch (element.toLowerCase()) {
		case "fire":
			return "border-orange-400/40 bg-orange-500/12 text-orange-200";
		case "ice":
			return "border-sky-400/40 bg-sky-500/12 text-sky-200";
		case "lightning":
			return "border-amber-400/40 bg-amber-400/12 text-amber-200";
		default:
			return "border-purple-400/40 bg-purple-500/12 text-purple-200";
	}
}

export function ItemDetailView() {
	const params = useParams<{ id: string }>();
	const catalog = getCatalog();
	const session = useSession();

	const itemId = createMemo(() => {
		const raw = params.id?.trim() ?? "";
		if (!/^\d+$/.test(raw)) return NaN;
		return Number(raw);
	});

	const item = createMemo(() => {
		const id = itemId();
		if (!Number.isFinite(id)) return undefined;
		return catalog.itemById.get(id);
	});

	const sigilPassive = createMemo(() => {
		const cur = item();
		if (!cur) return undefined;
		return catalog.sigilPassives.find((s) => s.itemId === cur.id);
	});

	const sigilDescriptions = createMemo(() => {
		const s = sigilPassive();
		if (!s) return null;
		return resolveSigilPassiveDescriptions(s, catalog);
	});

	const aspectDef = createMemo(() => {
		const cur = item();
		if (!cur) return undefined;
		return catalog.aspects.find((a) => a.aspectItemId === cur.id);
	});

	const elixirDef = createMemo(() => {
		const cur = item();
		if (!cur) return undefined;
		return catalog.elixirs.find((e) => e.id === cur.id);
	});

	const potionDef = createMemo(() => {
		const cur = item();
		if (!cur) return undefined;
		return catalog.potions.find((p) => p.id === cur.id);
	});

	const tonicDef = createMemo(() => {
		const cur = item();
		if (!cur) return undefined;
		return catalog.tonics.find((t) => t.id === cur.id);
	});

	const tomeDef = createMemo(() => {
		const cur = item();
		if (!cur) return undefined;
		return catalog.tomes.find((t) => t.itemId === cur.id);
	});

	const hasSpecialEffects = createMemo(() =>
		Boolean(
			sigilPassive() || aspectDef() || elixirDef() || potionDef() || tonicDef() || tomeDef(),
		),
	);

	const describedSources = createMemo(() => {
		const cur = item();
		if (!cur) return [];
		return cur.acquisitionSources.map((src) => describeAcquisitionSource(src, catalog));
	});

	const usedInConsumers = createMemo(() => {
		const cur = item();
		if (!cur) return [];
		return catalog.usedInByItemId.get(cur.id) ?? [];
	});

	const ownedQty = createMemo(() => {
		const cur = item();
		if (!cur) return 0;
		return getOwnedQuantity(cur.id, session.activeSave());
	});

	const discovered = createMemo(() => {
		const cur = item();
		if (!cur) return false;
		return isItemDiscovered(cur.id, session.activeSave());
	});

	const isSaveOne = createMemo(() => {
		const cur = item();
		const save = session.activeSave();
		if (!cur || !save) return false;
		return save.saveOneItems.has(cur.id);
	});

	return (
		<Show
			when={item()}
			fallback={
				<section
					data-testid="item-not-found"
					class="rounded-xl border border-slate-800 bg-[#0d1422]/95 p-8 text-center shadow-lg"
				>
					<div class="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-rose-500/35 bg-rose-500/10 text-rose-300">
						<Icon name="warning" class="h-5 w-5" />
					</div>
					<h1 class="mt-3 font-display text-lg font-bold text-slate-100">
						Item Not Found
					</h1>
					<p class="mt-1 text-xs text-slate-400">
						No item with ID <code class="font-mono text-amber-200">{params.id}</code>{" "}
						exists in Catalog v{catalog.version}.
					</p>
					<div class="mt-4">
						<a
							href="/items"
							class="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/15 px-3.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
						>
							<span>← Back to Items Codex</span>
						</a>
					</div>
				</section>
			}
		>
			{(currentItem) => {
				const rarityBadge = () =>
					RARITY_BADGE_CLASSES[currentItem().rarity.toLowerCase()] ??
					"border-slate-700 bg-slate-800 text-slate-300";

				return (
					<div class="space-y-4">
						{/* Breadcrumb & Metadata Header */}
						<section class="rounded-xl border border-slate-800 bg-linear-to-br from-[#11192b] via-[#0d1424] to-[#0a0f1c] p-5 shadow-lg">
							<nav
								aria-label="Breadcrumb"
								class="flex flex-wrap items-center gap-1.5 text-xs text-slate-400"
							>
								<a href="/items" class="font-medium text-amber-300 hover:underline">
									Items
								</a>
								<Icon name="chevronRight" class="h-3.5 w-3.5 text-slate-600" />
								<span class="truncate text-slate-200">{currentItem().name}</span>
								<span class="font-mono text-[11px] text-slate-500 tabular-nums">
									#{currentItem().id}
								</span>
							</nav>

							<div class="mt-3 flex flex-wrap items-start justify-between gap-4">
								<div class="min-w-0 flex-1 space-y-2">
									<div class="flex flex-wrap items-center gap-2">
										<h1 class="font-display text-xl font-bold tracking-wide text-slate-50 sm:text-2xl">
											{currentItem().name}
										</h1>
										<span
											class={[
												"rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase",
												rarityBadge(),
											]}
										>
											{capitalize(currentItem().rarity)}
										</span>
										<span class="rounded-md border border-slate-700/80 bg-slate-900/80 px-2 py-0.5 text-[11px] font-medium text-slate-300">
											{formatRawItemCategory(currentItem().category)}
										</span>
										<span class="rounded-md border border-slate-700/70 bg-slate-900/60 px-2 py-0.5 text-[11px] text-slate-400">
											{currentItem().stackable
												? "Stackable"
												: "Non-stackable"}
										</span>
										<Show when={currentItem().tier != null}>
											<span class="rounded-md border border-indigo-400/35 bg-indigo-500/10 px-2 py-0.5 font-mono text-[11px] text-indigo-200 tabular-nums">
												Tier {currentItem().tier}
											</span>
										</Show>
										<Show when={currentItem().isLegacy}>
											<span class="rounded-md border border-rose-500/45 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-200">
												Legacy Item
											</span>
										</Show>
									</div>

									<p class="max-w-3xl text-xs leading-relaxed text-slate-300 sm:text-sm">
										{currentItem().description}
									</p>
								</div>

								{/* Sell Value & Save State */}
								<div class="flex flex-wrap items-center gap-2.5 sm:justify-end">
									<div class="rounded-lg border border-slate-800 bg-[#0b101d]/90 px-3 py-2">
										<div class="text-[10px] tracking-wider text-slate-400 uppercase">
											Sell Value
										</div>
										<div class="mt-0.5 font-mono text-sm font-semibold text-amber-300 tabular-nums">
											{currentItem().sellValue.toLocaleString()}g
										</div>
									</div>

									<Show when={session.activeSave() !== null}>
										<div class="rounded-lg border border-slate-800 bg-[#0b101d]/90 px-3 py-2">
											<div class="text-[10px] tracking-wider text-slate-400 uppercase">
												Inventory
											</div>
											<div class="mt-0.5 flex items-center gap-2">
												<span
													class={[
														"font-mono text-sm font-semibold tabular-nums",
														ownedQty() > 0
															? "text-emerald-300"
															: "text-slate-400",
													]}
												>
													Owned: {ownedQty().toLocaleString()}
												</span>
												<span
													class={[
														"rounded px-1.5 py-0.5 text-[10px] font-semibold",
														discovered()
															? "border border-sky-500/35 bg-sky-500/12 text-sky-300"
															: "border border-slate-800 bg-slate-900 text-slate-500",
													]}
												>
													{discovered() ? "Discovered" : "Undiscovered"}
												</span>
												<Show when={isSaveOne()}>
													<span class="rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
														Save-One
													</span>
												</Show>
											</div>
										</div>
									</Show>
								</div>
							</div>
						</section>

						{/* Specialized Mechanical Effect Cards */}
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
													<Icon
														name="sparkle"
														class="h-3.5 w-3.5 text-amber-300"
													/>
													<span>Sigil Passives</span>
												</h2>
												<span class="text-[11px] text-slate-400">
													Automatically active while holding at least 1
													copy in inventory
												</span>
											</div>
											<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
												<div class="rounded-lg border border-rose-500/25 bg-slate-900/70 p-3">
													<div class="text-[10px] font-semibold tracking-wider text-rose-300 uppercase">
														Combat Sigil Passive
													</div>
													<div class="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
														{labels().combatLabel}
													</div>
												</div>
												<div class="rounded-lg border border-sky-500/25 bg-slate-900/70 p-3">
													<div class="text-[10px] font-semibold tracking-wider text-sky-300 uppercase">
														Skilling Sigil Passive
													</div>
													<div class="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
														{labels().skillingLabel}
													</div>
												</div>
											</div>
										</div>
									)}
								</Show>

								{/* Aspect Multiplier & Forge Recipe */}
								<Show when={aspectDef()}>
									{(asp) => (
										<div class="space-y-3.5">
											<div class="flex flex-wrap items-center justify-between gap-2">
												<h2 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-200 uppercase">
													<Icon
														name="sparkle"
														class="h-3.5 w-3.5 text-amber-300"
													/>
													<span>
														Aspect Combat &amp; Barrier Multiplier
													</span>
												</h2>
												<div class="flex flex-wrap items-center gap-2">
													<span class="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-slate-200 tabular-nums">
														Tier {asp().tier}
													</span>
													<span class="rounded border border-purple-400/35 bg-purple-500/12 px-2 py-0.5 text-[11px] font-medium text-purple-200">
														Shape: {capitalize(asp().shape)}
													</span>
													<span class="rounded border border-amber-400/45 bg-amber-400/15 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-200 tabular-nums">
														×{formatCleanMultiplier(asp().multiplier)}
													</span>
												</div>
											</div>

											<div class="grid grid-cols-1 gap-3 lg:grid-cols-2">
												{/* Required Sigils */}
												<div class="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
													<h3 class="text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
														Required Sigils ({asp().sigils.length})
													</h3>
													<div class="mt-2 space-y-1.5">
														<For each={asp().sigils}>
															{(req) => {
																const sigItem = () =>
																	catalog.itemById.get(
																		req.itemId,
																	);
																const haveQty = () =>
																	getOwnedQuantity(
																		req.itemId,
																		session.activeSave(),
																	);
																return (
																	<a
																		href={`/items/${req.itemId}`}
																		class="flex items-center justify-between gap-2 rounded-md border border-slate-800/90 bg-slate-950/70 px-2.5 py-1.5 text-xs transition hover:border-purple-400/45 hover:bg-slate-900"
																	>
																		<div class="min-w-0">
																			<div class="truncate font-medium text-slate-100">
																				{sigItem()?.name ??
																					`Item #${req.itemId}`}
																			</div>
																			<div class="text-[10px] text-slate-400">
																				{SIGIL_ROLE_LABELS[
																					req.role
																				] ?? req.role}
																			</div>
																		</div>
																		<div class="flex shrink-0 items-center gap-1.5 font-mono text-xs tabular-nums">
																			<Show
																				when={
																					session.activeSave() !==
																					null
																				}
																			>
																				<span
																					class={[
																						"text-[11px]",
																						haveQty() >=
																						req.amount
																							? "text-emerald-300"
																							: "text-slate-400",
																					]}
																				>
																					{haveQty()}/
																					{req.amount}
																				</span>
																			</Show>
																			<span class="rounded bg-purple-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-purple-200">
																				×{req.amount}
																			</span>
																		</div>
																	</a>
																);
															}}
														</For>
													</div>
												</div>

												{/* Elemental Dungeon Boss Drops */}
												<div class="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
													<h3 class="text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
														Elemental Dungeon Boss Drops (
														{asp().dungeonDrops.length})
													</h3>
													<div class="mt-2 space-y-1.5">
														<For each={asp().dungeonDrops}>
															{(drop) => {
																const dropItem = () =>
																	catalog.itemById.get(
																		drop.itemId,
																	);
																const dungeon = () =>
																	catalog.locationById.get(
																		drop.locationId,
																	);
																const haveQty = () =>
																	getOwnedQuantity(
																		drop.itemId,
																		session.activeSave(),
																	);
																return (
																	<a
																		href={`/items/${drop.itemId}`}
																		class="flex items-center justify-between gap-2 rounded-md border border-slate-800/90 bg-slate-950/70 px-2.5 py-1.5 text-xs transition hover:border-rose-400/45 hover:bg-slate-900"
																	>
																		<div class="min-w-0">
																			<div class="truncate font-medium text-slate-100">
																				{dropItem()?.name ??
																					`Item #${drop.itemId}`}
																			</div>
																			<div class="truncate text-[10px] text-slate-400">
																				{dungeon()?.name ??
																					`Dungeon #${drop.locationId}`}
																			</div>
																		</div>
																		<div class="flex shrink-0 items-center gap-1.5 font-mono text-xs tabular-nums">
																			<Show
																				when={
																					session.activeSave() !==
																					null
																				}
																			>
																				<span
																					class={[
																						"text-[11px]",
																						haveQty() >=
																						drop.amount
																							? "text-emerald-300"
																							: "text-slate-400",
																					]}
																				>
																					{haveQty()}/
																					{drop.amount}
																				</span>
																			</Show>
																			<span class="rounded bg-rose-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-rose-200">
																				×{drop.amount}
																			</span>
																		</div>
																	</a>
																);
															}}
														</For>
													</div>
												</div>
											</div>
										</div>
									)}
								</Show>

								{/* Elixir */}
								<Show when={elixirDef()}>
									{(elx) => (
										<div class="space-y-2.5">
											<h2 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-200 uppercase">
												<Icon
													name="bolt"
													class="h-3.5 w-3.5 text-emerald-300"
												/>
												<span>Elixir Skilling Effect</span>
											</h2>
											<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
												<div class="rounded-lg border border-emerald-500/25 bg-slate-900/70 p-3">
													<div class="text-[10px] font-semibold tracking-wider text-emerald-300 uppercase">
														Per-Completion Bonus
													</div>
													<div class="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
														{formatElixirBonus(
															elx().bonusType,
															elx().bonusValue,
														)}
													</div>
												</div>
												<div class="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
													<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
														Applicable Skills
													</div>
													<div class="mt-1 text-xs font-medium text-slate-200">
														{elx().applicableSkillIds.length === 0
															? "All Eligible Archmage Skills"
															: elx()
																	.applicableSkillIds.map(
																		(id) =>
																			catalog.skillById.get(
																				id,
																			)?.name ??
																			`Skill ${id}`,
																	)
																	.join(", ")}
													</div>
												</div>
											</div>
										</div>
									)}
								</Show>

								{/* Potion */}
								<Show when={potionDef()}>
									{(pot) => (
										<div class="space-y-2.5">
											<h2 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-200 uppercase">
												<Icon
													name="flame"
													class="h-3.5 w-3.5 text-rose-300"
												/>
												<span>Combat Potion Multipliers</span>
											</h2>
											<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
												<div class="rounded-lg border border-rose-500/25 bg-slate-900/70 p-3">
													<div class="text-[10px] font-semibold tracking-wider text-rose-300 uppercase">
														Damage Multiplier
													</div>
													<div class="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
														×
														{formatCleanMultiplier(
															pot().damageMultiplier,
														)}
													</div>
												</div>
												<div class="rounded-lg border border-amber-400/25 bg-slate-900/70 p-3">
													<div class="text-[10px] font-semibold tracking-wider text-amber-300 uppercase">
														Wizard Cast Speed Bonus
													</div>
													<div class="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
														+
														{formatTrimmedPercent(
															pot().wizardCastSpeedBonus,
														)}
														%
													</div>
												</div>
											</div>
										</div>
									)}
								</Show>

								{/* Tonic */}
								<Show when={tonicDef()}>
									{(ton) => (
										<div class="space-y-2.5">
											<h2 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-200 uppercase">
												<Icon
													name="bolt"
													class="h-3.5 w-3.5 text-cyan-300"
												/>
												<span>Combat Tonic Multipliers</span>
											</h2>
											<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
												<For each={ton().effects}>
													{(eff) => (
														<div class="rounded-lg border border-cyan-500/25 bg-slate-900/70 p-3">
															<div class="text-[10px] font-semibold tracking-wider text-cyan-300 uppercase">
																{TONIC_EFFECT_LABELS[eff.type] ??
																	eff.type}
															</div>
															<div class="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
																×{eff.value}
															</div>
														</div>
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
													<Icon
														name="flame"
														class="h-3.5 w-3.5 text-amber-300"
													/>
													<span>Spell Tome Combat Multipliers</span>
												</h2>
												<div class="flex items-center gap-1.5">
													<span
														class={[
															"rounded border px-2 py-0.5 text-[11px] font-semibold uppercase",
															getElementBadgeClass(
																tome().elementType,
															),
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
												<div class="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
													<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
														Arcane Pulse Multiplier
													</div>
													<div class="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
														×
														{formatCleanMultiplier(
															tome().arcanePulseMultiplier,
														)}
													</div>
												</div>
												<div class="rounded-lg border border-amber-400/25 bg-slate-900/70 p-3">
													<div class="text-[10px] font-semibold tracking-wider text-amber-300 uppercase">
														Wizard Spell Damage
													</div>
													<div class="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
														+
														{formatTrimmedPercent(
															tome().wizardSpellDamageMultiplier,
														)}
														% (×
														{formatCleanMultiplier(
															1 + tome().wizardSpellDamageMultiplier,
														)}
														)
													</div>
												</div>
												<div class="rounded-lg border border-sky-400/25 bg-slate-900/70 p-3">
													<div class="text-[10px] font-semibold tracking-wider text-sky-300 uppercase">
														Wizard Cast Rate
													</div>
													<div class="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
														+
														{formatTrimmedPercent(
															tome().wizardCastRateBonus,
														)}
														%
													</div>
												</div>
											</div>
										</div>
									)}
								</Show>
							</section>
						</Show>

						{/* Upstream Acquisition Graph Slot + Downstream "Used In" Panel */}
						<div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
							{/* Reserved Acquisition Graph Slot + Upstream Summary */}
							<section
								data-testid="acquisition-graph-slot"
								class="rounded-xl border border-slate-800 bg-[#0c1220]/95 p-4 lg:col-span-7"
							>
								<div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
									<div>
										<h2 class="text-xs font-semibold tracking-wider text-slate-200 uppercase">
											Acquisition Graph
										</h2>
										<p class="mt-0.5 text-[11px] text-slate-400">
											Upstream Actions, Locations, transforms, and ingredient
											sources for {currentItem().name}.
										</p>
									</div>
									<span class="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
										{describedSources().length} Sources
									</span>
								</div>

								<Show
									when={describedSources().length > 0}
									fallback={
										<div class="mt-3 rounded-lg border border-slate-800/80 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
											No active upstream acquisition path in Catalog v
											{catalog.version}.
										</div>
									}
								>
									<div class="mt-3 space-y-2">
										<For each={describedSources()}>
											{(src) => (
												<Show
													when={src.route}
													fallback={
														<div class="flex items-center justify-between gap-3 rounded-lg border border-slate-800/90 bg-slate-900/50 px-3 py-2 text-xs">
															<div class="flex min-w-0 items-center gap-2">
																<span class="shrink-0 rounded border border-slate-700 bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
																	{src.badge}
																</span>
																<span class="truncate font-medium text-slate-100">
																	{src.label}
																</span>
															</div>
															<span class="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
																{src.detail}
															</span>
														</div>
													}
												>
													{(route) => (
														<a
															href={route()}
															class="group flex items-center justify-between gap-3 rounded-lg border border-slate-800/90 bg-slate-900/55 px-3 py-2 text-xs transition hover:border-amber-400/40 hover:bg-slate-800/70"
														>
															<div class="flex min-w-0 items-center gap-2">
																<span class="shrink-0 rounded border border-slate-700 bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200/90">
																	{src.badge}
																</span>
																<span class="truncate font-medium text-slate-100 group-hover:text-amber-100">
																	{src.label}
																</span>
															</div>
															<div class="flex shrink-0 items-center gap-1.5">
																<span class="font-mono text-[11px] text-slate-400 tabular-nums">
																	{src.detail}
																</span>
																<Icon
																	name="chevronRight"
																	class="h-3.5 w-3.5 text-slate-500 group-hover:text-amber-300"
																/>
															</div>
														</a>
													)}
												</Show>
											)}
										</For>
									</div>
								</Show>
							</section>

							{/* Dedicated "Used In" Downstream Consumer Panel */}
							<section
								data-testid="used-in-panel"
								class="rounded-xl border border-slate-800 bg-[#0c1220]/95 p-4 lg:col-span-5"
							>
								<div class="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
									<div>
										<h2 class="text-xs font-semibold tracking-wider text-slate-200 uppercase">
											Used In
										</h2>
										<p class="mt-0.5 text-[11px] text-slate-400">
											Downstream Actions, Aspects, Transforms, Spirits, and
											Tributes.
										</p>
									</div>
									<span class="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
										{usedInConsumers().length}
									</span>
								</div>

								<Show
									when={usedInConsumers().length > 0}
									fallback={
										<div class="mt-3 rounded-lg border border-slate-800/80 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
											Not consumed as an input by any downstream Action,
											Aspect, Spirit, or Transform.
										</div>
									}
								>
									<div class="mt-3 space-y-2">
										<For each={usedInConsumers()}>
											{(consumer) => {
												const meta = () =>
													CONSUMER_KIND_META[consumer.kind];
												return (
													<a
														href={consumer.route}
														data-testid={`used-in-link-${consumer.id}`}
														class="group flex items-center justify-between gap-2.5 rounded-lg border border-slate-800/90 bg-slate-900/55 px-3 py-2 text-xs transition hover:border-amber-400/40 hover:bg-slate-800/70"
													>
														<div class="min-w-0 flex-1">
															<div class="flex items-center gap-2">
																<span
																	class={[
																		"shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold",
																		meta().badgeClass,
																	]}
																>
																	{meta().label}
																</span>
																<span class="truncate font-medium text-slate-100 group-hover:text-amber-100">
																	{consumer.label}
																</span>
															</div>
															<div class="mt-0.5 truncate text-[11px] text-slate-400">
																{consumer.subtitle}
															</div>
														</div>

														<div class="flex shrink-0 items-center gap-1.5">
															<Show when={consumer.amount != null}>
																<span class="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200 tabular-nums">
																	×{consumer.amount}
																</span>
															</Show>
															<Icon
																name="chevronRight"
																class="h-3.5 w-3.5 text-slate-500 group-hover:text-amber-300"
															/>
														</div>
													</a>
												);
											}}
										</For>
									</div>
								</Show>
							</section>
						</div>
					</div>
				);
			}}
		</Show>
	);
}
