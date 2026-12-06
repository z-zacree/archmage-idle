import { Show } from "solid-js";
import { useSession } from "../../state/sessionContext";
import { formatChancePct, formatQuantity } from "../../ui/format";

export type ItemChipVariant =
	| "neutral"
	| "input"
	| "output"
	| "extra"
	| "failure"
	| "amber"
	| "sky"
	| "purple";

const VARIANT_CLASSES: Record<ItemChipVariant, string> = {
	neutral:
		"border-slate-700/80 bg-slate-900/90 text-slate-200 hover:border-amber-400/60 hover:text-amber-200",
	input: "border-slate-700/85 bg-slate-900/90 text-slate-200 hover:border-amber-400/60 hover:text-amber-200",
	output: "border-emerald-500/35 bg-emerald-500/10 text-emerald-100 hover:border-emerald-400/70",
	extra: "border-sky-500/35 bg-sky-500/10 text-sky-100 hover:border-sky-400/70",
	failure: "border-rose-500/35 bg-rose-500/10 text-rose-200 hover:border-rose-400/70",
	amber: "border-amber-500/35 bg-amber-500/10 text-amber-200 hover:border-amber-400/70",
	sky: "border-sky-500/30 bg-sky-500/10 text-sky-200 hover:border-sky-400/60",
	purple: "border-purple-400/35 bg-purple-500/12 text-purple-200 hover:border-purple-300/60",
};

export interface ItemChipProps {
	itemId: number;
	amount?: number;
	baseAmount?: number;
	chance?: number;
	tag?: string;
	variant?: ItemChipVariant;
	showOwned?: boolean;
	dimmed?: boolean;
	testId?: string;
}

export function ItemChip(props: ItemChipProps) {
	const session = useSession();
	const item = () => session.catalog.itemById.get(props.itemId);
	const qty = () => (props.showOwned === false ? null : session.ownedQty(props.itemId));

	return (
		<a
			href={`/items/${props.itemId}`}
			data-testid={props.testId}
			class={[
				"inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] transition",
				props.dimmed
					? "border-slate-800 bg-slate-950/60 text-slate-500 hover:border-amber-400/60"
					: VARIANT_CLASSES[props.variant ?? "neutral"],
			]}
		>
			<span>
				<Show when={props.amount != null}>
					<span class="font-mono tabular-nums">{formatQuantity(props.amount!)}× </span>
				</Show>
				<Show when={props.baseAmount != null && props.baseAmount !== props.amount}>
					<span class="font-mono text-[10px] text-slate-500 line-through tabular-nums">
						{formatQuantity(props.baseAmount!)}
					</span>{" "}
				</Show>
				{item()?.name ?? `Item #${props.itemId}`}
			</span>
			<Show when={props.tag}>
				<span class="font-mono text-[10px] opacity-80 tabular-nums">{props.tag}</span>
			</Show>
			<Show when={props.chance != null && props.chance < 1}>
				<span class="font-mono text-[10px] opacity-80 tabular-nums">
					{formatChancePct(props.chance!)}
				</span>
			</Show>
			<Show when={qty() !== null}>
				<span class="rounded bg-slate-950/90 px-1 font-mono text-[10px] text-emerald-300 tabular-nums">
					{qty()!.toLocaleString()}
				</span>
			</Show>
		</a>
	);
}
