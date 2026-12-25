import { Show } from "solid-js";
import {
	formatRawItemCategory,
	getOwnedQuantity,
	isItemDiscovered,
} from "../../domain/itemsDirectory";
import type { EvaluatedSave, ItemDef } from "../../domain/types";
import { capitalize } from "../../ui/format";
import { getRarityTheme } from "../../ui/themes";
import { Icon, type IconName } from "../Icons";
import { GoldAmount } from "../ui/GoldAmount";

function getCategoryIcon(category: string): IconName {
	switch (category) {
		case "rune":
		case "spellTome":
			return "flame";
		case "sigil":
		case "aspect":
			return "sparkle";
		case "potion":
		case "tonic":
		case "elixir":
			return "bolt";
		default:
			return "items";
	}
}

export interface ItemDirectoryCardProps {
	item: ItemDef;
	layout: "grid" | "list";
	save: EvaluatedSave | null;
	sellValue: number;
	showCategoryBadge: boolean;
}

export function ItemDirectoryCard(props: ItemDirectoryCardProps) {
	const rarity = () => getRarityTheme(props.item.rarity);
	const ownedQty = () => getOwnedQuantity(props.item.id, props.save);
	const discovered = () => isItemDiscovered(props.item.id, props.save);
	const isUndiscovered = () => props.save !== null && !discovered();
	const saveOne = () => props.save?.saveOneItems.has(props.item.id) ?? false;
	const hasMetaBadges = () =>
		props.showCategoryBadge ||
		props.layout === "list" ||
		props.item.isLegacy ||
		!props.item.stackable ||
		saveOne();

	return (
		<a
			href={`/items/${props.item.id}`}
			data-testid={`item-entry-${props.item.id}`}
			data-undiscovered={isUndiscovered() ? "true" : undefined}
			class={[
				"cv-item-card group rounded-xl border bg-obsidian-900/90 transition hover:bg-obsidian-800",
				rarity().border,
				isUndiscovered() ? "opacity-65 hover:opacity-95" : "",
				props.layout === "grid"
					? "flex flex-col justify-between p-3"
					: "flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 sm:flex-nowrap",
			]}
		>
			<div class="min-w-0 flex-1">
				<div class="flex items-center justify-between gap-2">
					<div class="flex min-w-0 items-center gap-2">
						<span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/90 text-slate-300 group-hover:text-amber-200">
							<Icon name={getCategoryIcon(props.item.category)} class="h-3.5 w-3.5" />
						</span>
						<span class="truncate text-sm font-semibold text-slate-100 group-hover:text-amber-100">
							{props.item.name}
						</span>
					</div>

					<Show when={props.layout === "grid"}>
						<span
							class={[
								"shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
								rarity().badge,
							]}
						>
							{capitalize(props.item.rarity)}
						</span>
					</Show>
				</div>

				<Show when={hasMetaBadges()}>
					<div class="mt-2 flex flex-wrap items-center gap-1.5">
						<Show when={props.showCategoryBadge}>
							<span class="rounded border border-slate-700/80 bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
								{formatRawItemCategory(props.item.category)}
							</span>
						</Show>
						<Show when={props.layout === "list"}>
							<span
								class={[
									"rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
									rarity().badge,
								]}
							>
								{capitalize(props.item.rarity)}
							</span>
						</Show>
						<Show when={props.item.isLegacy}>
							<span class="rounded border border-rose-500/40 bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-rose-200">
								Legacy Item
							</span>
						</Show>
						<Show when={!props.item.stackable}>
							<span class="rounded border border-slate-700/70 bg-slate-900/60 px-1.5 py-0.5 text-[10px] text-slate-400">
								Unique
							</span>
						</Show>
						<Show when={saveOne()}>
							<span class="rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
								Save-One
							</span>
						</Show>
					</div>
				</Show>
			</div>

			<div
				class={[
					"flex items-center gap-2 text-xs",
					props.layout === "grid"
						? "mt-2.5 justify-between border-t border-slate-800/80 pt-2"
						: "shrink-0 justify-end",
				]}
			>
				<GoldAmount
					amount={props.sellValue}
					class="font-mono text-xs font-medium text-amber-300"
				/>

				<Show when={props.save !== null}>
					<div class="flex items-center gap-1.5">
						<span
							class={[
								"rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
								ownedQty() > 0
									? "border border-emerald-500/35 bg-emerald-500/12 text-emerald-200"
									: "border border-slate-800 bg-slate-900/70 text-slate-400",
							]}
						>
							Owned: {ownedQty().toLocaleString()}
						</span>
						<Show when={ownedQty() === 0 && discovered()}>
							<span class="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
								Discovered
							</span>
						</Show>
					</div>
				</Show>
			</div>
		</a>
	);
}
