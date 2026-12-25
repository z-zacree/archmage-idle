import { createMemo, For, Show } from "solid-js";
import type { Catalog } from "../../domain/catalog";
import { evaluateLocationStats } from "../../domain/locations";
import type { ItemRef, LocationDef, LocationStatus } from "../../domain/types";
import { useSession } from "../../state/sessionContext";
import { formatChancePct, formatCompactNumber, formatQuantity } from "../../ui/format";
import { getElementTheme } from "../../ui/themes";
import { Icon } from "../Icons";
import { StatBreakdownPopover } from "../StatBreakdownPopover";

function statusBadge(status: LocationStatus): { label: string; cls: string } {
	switch (status) {
		case "conquered":
			return {
				label: "Conquered",
				cls: "border-emerald-500/40 bg-emerald-500/12 text-emerald-200",
			};
		case "accessible":
			return {
				label: "Accessible",
				cls: "border-sky-500/40 bg-sky-500/12 text-sky-200",
			};
		default:
			return {
				label: "Locked",
				cls: "border-slate-700 bg-slate-900/90 text-slate-400",
			};
	}
}

function RewardItemChip(props: {
	catalog: Catalog;
	label: string;
	reward: ItemRef;
	ownedQty: number | null;
	claimed: boolean;
}) {
	const item = () => props.catalog.itemById.get(props.reward.itemId);
	return (
		<a
			href={`/items/${props.reward.itemId}`}
			data-testid={`reward-item-${props.reward.itemId}`}
			data-claimed={props.claimed ? "true" : "false"}
			class={[
				"inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition hover:border-amber-400/50 hover:text-amber-200",
				props.claimed
					? "border-emerald-500/30 bg-emerald-500/8 text-slate-300"
					: "border-slate-700/80 bg-slate-900/80 text-slate-200",
			]}
		>
			<span class="shrink-0 text-[10px] font-medium text-slate-400">{props.label}:</span>
			<span class="truncate font-medium">
				{item()?.name ?? `Item #${props.reward.itemId}`}
			</span>
			<span class="shrink-0 font-mono text-[10px] text-amber-300 tabular-nums">
				×{props.reward.amount.toLocaleString()}
			</span>
			<Show when={props.claimed}>
				<span class="shrink-0 rounded border border-emerald-500/35 bg-emerald-500/15 px-1 py-0.25 text-[9px] font-semibold text-emerald-200 uppercase">
					Claimed
				</span>
			</Show>
			<Show when={props.ownedQty !== null}>
				<span class="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
					({props.ownedQty!.toLocaleString()})
				</span>
			</Show>
		</a>
	);
}

export function LocationCard(props: {
	location: LocationDef;
	highlighted: boolean;
	onSelect: (id: number) => void;
}) {
	const session = useSession();
	const catalog = session.catalog;
	const stats = createMemo(() =>
		evaluateLocationStats(catalog, session.effectiveSave(), props.location.id),
	);
	const theme = () => getElementTheme(props.location.element);
	const badge = () => statusBadge(stats().status);
	const isLocked = () => !stats().isCodexMode && stats().status === "locked";

	const ownedOrNull = (itemId: number): number | null => session.ownedQty(itemId);

	const adjacentUnlockHint = () => {
		const names = props.location.adjacentIds
			.map((id) => catalog.locationById.get(id)?.name)
			.filter((n): n is string => Boolean(n))
			.slice(0, 2);
		return names.length > 0
			? `Conquer an adjacent Location (e.g. ${names.join(", ")})`
			: "Conquer an adjacent Location to unlock";
	};

	return (
		<article
			id={`location-card-${props.location.id}`}
			tabindex="-1"
			data-testid={`location-card-${props.location.id}`}
			data-region={props.location.element}
			data-dungeon={props.location.isDungeon ? "true" : "false"}
			data-status={stats().status}
			data-highlighted={props.highlighted ? "true" : "false"}
			class={[
				"cv-location-card flex min-w-0 flex-col justify-between rounded-xl border bg-[#0d1424]/95 p-3.5 transition focus:outline-none sm:p-4",
				props.highlighted
					? "border-amber-400/75 ring-2 ring-amber-400/35"
					: props.location.isDungeon
						? "border-purple-500/35 hover:border-purple-400/60"
						: "border-slate-800/90 hover:border-slate-700",
				isLocked() ? "opacity-75" : "",
			]}
		>
			<div class="space-y-2.5">
				{/* Title Row */}
				<div class="flex flex-wrap items-start justify-between gap-2">
					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-center gap-1.5">
							<span class={["h-2.5 w-2.5 shrink-0 rounded-full", theme().dotClass]} />
							<button
								type="button"
								onClick={() => props.onSelect(props.location.id)}
								class="min-w-0 truncate text-left text-sm font-semibold text-slate-100 hover:text-amber-200"
							>
								{props.location.name}
							</button>
							<span class="shrink-0 rounded border border-slate-700/80 bg-slate-900/80 px-1.5 py-0.25 font-mono text-[10px] text-slate-300 tabular-nums">
								Diff {props.location.difficulty}
							</span>
							<Show when={props.location.isDungeon}>
								<span
									data-testid={`dungeon-badge-${props.location.id}`}
									class="inline-flex shrink-0 items-center gap-1 rounded-full border border-purple-400/40 bg-purple-500/15 px-2 py-0.25 text-[10px] font-semibold text-purple-200"
								>
									<Icon name="sparkle" class="h-2.5 w-2.5" />
									Dungeon
								</span>
							</Show>
						</div>
						<Show when={props.location.enemyName}>
							{(enemy) => (
								<div class="mt-0.5 text-[11px] font-medium text-rose-300/90">
									Boss: {enemy()}
								</div>
							)}
						</Show>
					</div>

					<div class="flex shrink-0 flex-col items-end gap-1">
						<Show
							when={!stats().isCodexMode}
							fallback={
								<span
									data-testid={`location-conquest-${props.location.id}`}
									class="rounded-full border border-slate-700/80 bg-slate-900/80 px-2 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums"
								>
									Conquest: {stats().conquestRequired.toLocaleString()} victories
								</span>
							}
						>
							<span
								data-testid={`location-status-${props.location.id}`}
								class={[
									"rounded-full border px-2 py-0.5 text-[10px] font-semibold",
									badge().cls,
								]}
							>
								{badge().label}
							</span>
							<span
								data-testid={`location-conquest-${props.location.id}`}
								class="font-mono text-[10px] text-slate-400 tabular-nums"
							>
								{stats().victories.toLocaleString()}/
								{stats().conquestRequired.toLocaleString()} victories
							</span>
						</Show>
					</div>
				</div>

				<Show when={isLocked()}>
					<div class="flex max-w-full items-start gap-1.5 rounded-md border border-slate-800 bg-slate-950/70 px-2 py-1 text-[11px] text-slate-400">
						<Icon name="lock" class="mt-0.5 h-3 w-3 shrink-0 text-amber-300/80" />
						<span class="min-w-0">{adjacentUnlockHint()}</span>
					</div>
				</Show>

				{/* Conquest Progress Bar (Save-loaded mode) */}
				<Show when={!stats().isCodexMode}>
					<div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
						<div
							class={[
								"h-full rounded-full transition-all",
								stats().status === "conquered" ? "bg-emerald-400" : "bg-amber-400",
							]}
							style={{ width: `${stats().conquestPercent}%` }}
						/>
					</div>
				</Show>

				{/* Combat Stats Row (HP, DPS, Souls with Kobalte Stat Breakdown Popovers) */}
				<div class="flex flex-wrap items-center gap-1.5">
					<StatBreakdownPopover
						breakdown={stats().enemyHp}
						shortLabel="HP"
						displayValue={formatCompactNumber(stats().enemyHp.effectiveValue)}
						isCodexMode={stats().isCodexMode}
						tone="rose"
						testId={`loc-hp-${props.location.id}`}
					/>
					<StatBreakdownPopover
						breakdown={stats().enemyDps}
						shortLabel="DPS"
						displayValue={`${Number(stats().enemyDps.effectiveValue.toFixed(1))}/s`}
						isCodexMode={stats().isCodexMode}
						tone="amber"
						testId={`loc-dps-${props.location.id}`}
					/>
					<StatBreakdownPopover
						breakdown={stats().souls}
						shortLabel="Souls"
						displayValue={stats().souls.effectiveValue.toLocaleString()}
						isCodexMode={stats().isCodexMode}
						tone="purple"
						badge={props.location.isDungeon ? "×1.5" : undefined}
						testId={`loc-souls-${props.location.id}`}
					/>
					<Show when={!stats().isCodexMode && stats().diplomacyLevel > 1}>
						<span class="inline-flex items-center rounded-md border border-indigo-400/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] text-indigo-200 tabular-nums">
							Diplomacy Lv {stats().diplomacyLevel}
						</span>
					</Show>
				</div>

				{/* First Victory & Conquest Rewards */}
				<Show when={stats().firstTimeReward || stats().conqueredReward}>
					<div class="flex flex-wrap items-center gap-1.5">
						<Show when={stats().firstTimeReward}>
							{(reward) => (
								<RewardItemChip
									catalog={catalog}
									label="First Victory"
									reward={reward()}
									ownedQty={ownedOrNull(reward().itemId)}
									claimed={stats().firstTimeRewardClaimed}
								/>
							)}
						</Show>
						<Show when={stats().conqueredReward}>
							{(reward) => (
								<RewardItemChip
									catalog={catalog}
									label="Conquest"
									reward={reward()}
									ownedQty={ownedOrNull(reward().itemId)}
									claimed={stats().conqueredRewardClaimed}
								/>
							)}
						</Show>
					</div>
				</Show>

				{/* Flat Borderless Tabular Drop Table */}
				<div class="border-t border-slate-800/80 pt-2.5">
					<div class="mb-1 flex items-center justify-between px-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
						<span>Drop Table ({stats().drops.length})</span>
						<span>Chance · Quantity</span>
					</div>
					<div class="divide-y divide-slate-800/70">
						<For each={stats().drops}>
							{(drop) => {
								const item = () => catalog.itemById.get(drop.itemId);
								const owned = () => ownedOrNull(drop.itemId);
								return (
									<div
										data-testid={`drop-row-${props.location.id}-${drop.itemId}`}
										class="flex items-center justify-between gap-2 rounded-sm px-1 py-1.5 transition-colors hover:bg-slate-800/30"
									>
										<a
											href={`/items/${drop.itemId}`}
											data-testid={`drop-item-link-${props.location.id}-${drop.itemId}`}
											class="flex min-w-0 flex-1 items-center gap-1.5 text-xs font-medium text-slate-200 transition hover:text-amber-200"
										>
											<span class="truncate">
												{item()?.name ?? `Item #${drop.itemId}`}
											</span>
											<Show when={owned() !== null}>
												<span
													aria-hidden="true"
													class="shrink-0 text-[10px] text-slate-600"
												>
													·
												</span>
												<span
													data-testid={`drop-item-owned-${props.location.id}-${drop.itemId}`}
													class="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums"
												>
													{owned()!.toLocaleString()}
												</span>
											</Show>
										</a>

										<div class="flex shrink-0 items-center gap-1.5">
											<StatBreakdownPopover
												breakdown={drop.chance}
												shortLabel="Drop"
												displayValue={formatChancePct(
													drop.chance.effectiveValue,
												)}
												isCodexMode={stats().isCodexMode}
												tone="sky"
												badge={drop.isOverflow ? "OVR" : undefined}
												testId={`drop-chance-${props.location.id}-${drop.itemId}`}
											/>
											<StatBreakdownPopover
												breakdown={drop.quantity}
												shortLabel="Qty"
												displayValue={`×${formatQuantity(drop.quantity.effectiveValue)}`}
												isCodexMode={stats().isCodexMode}
												tone="emerald"
												testId={`drop-qty-${props.location.id}-${drop.itemId}`}
											/>
										</div>
									</div>
								);
							}}
						</For>
					</div>
				</div>
			</div>
		</article>
	);
}
