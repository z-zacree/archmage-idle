import { Show } from "solid-js";
import { useSession } from "../../state/sessionContext";
import { formatChancePct, formatQuantity } from "../../ui/format";

export interface StructuredItemRowBadge {
	label: string;
	className: string;
}

export interface StructuredItemRowProps {
	itemId: number;
	amount?: number;
	chance?: number;
	badge?: StructuredItemRowBadge;
	extraTag?: string;
	testId?: string;
}

export function StructuredItemRow(props: StructuredItemRowProps) {
	const session = useSession();

	const itemName = () =>
		session.catalog.itemById.get(props.itemId)?.name ?? `Item #${props.itemId}`;

	const ownedQty = () => session.ownedQty(props.itemId);

	return (
		<a
			href={`/items/${props.itemId}`}
			data-testid={props.testId ?? `item-chip-${props.itemId}`}
			class="group flex w-full items-center justify-between gap-2 rounded-md border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5 text-xs transition hover:border-amber-400/40 hover:bg-slate-900/80 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none"
		>
			<div class="flex min-w-0 flex-1 items-center gap-1.5">
				<Show when={props.badge}>
					{(b) => (
						<span
							class={[
								"shrink-0 rounded border px-1.5 py-px text-[9px] font-semibold uppercase",
								b().className,
							].join(" ")}
						>
							{b().label}
						</span>
					)}
				</Show>
				<span class="truncate font-medium text-slate-200 transition group-hover:text-amber-200">
					{itemName()}
				</span>
			</div>

			<div class="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
				<Show when={props.amount != null}>
					<span class="text-amber-300/90">×{formatQuantity(props.amount!)}</span>
				</Show>

				<Show when={ownedQty() !== null}>
					<span
						data-testid={`item-chip-owned-${props.itemId}`}
						class={(ownedQty() ?? 0) > 0 ? "text-emerald-300" : "text-slate-500"}
					>
						Owned: {(ownedQty() ?? 0).toLocaleString()}
					</span>
				</Show>

				<Show when={props.chance != null}>
					<span class="text-sky-200">{formatChancePct(props.chance!)}</span>
				</Show>

				<Show when={props.extraTag}>
					{(tag) => (
						<span class="rounded border border-amber-400/35 bg-amber-400/12 px-1 py-px text-[9px] font-semibold text-amber-200">
							{tag()}
						</span>
					)}
				</Show>
			</div>
		</a>
	);
}
