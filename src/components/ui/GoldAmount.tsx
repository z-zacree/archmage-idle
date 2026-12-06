import { formatGold } from "../../ui/format";
import { Icon } from "../Icons";

export interface GoldAmountProps {
	amount: number;
	class?: string;
	iconClass?: string;
}

export function GoldAmount(props: GoldAmountProps) {
	return (
		<span class={["inline-flex items-center gap-1 tabular-nums", props.class ?? ""]}>
			<span>{formatGold(props.amount)}</span>
			<Icon name="coins" class={props.iconClass ?? "h-3.5 w-3.5 shrink-0"} />
		</span>
	);
}
