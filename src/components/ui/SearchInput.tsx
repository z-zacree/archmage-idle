import { Icon } from "../Icons";

export interface SearchInputProps {
	value: string;
	onInput: (value: string) => void;
	placeholder: string;
	ariaLabel: string;
	testId?: string;
	class?: string;
}

export function SearchInput(props: SearchInputProps) {
	return (
		<div class={["relative", props.class ?? ""]}>
			<span
				aria-hidden="true"
				class="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-500"
			>
				<Icon name="search" class="h-3.5 w-3.5" />
			</span>
			<input
				type="search"
				aria-label={props.ariaLabel}
				data-testid={props.testId}
				placeholder={props.placeholder}
				value={props.value}
				onInput={(e) => props.onInput(e.currentTarget.value)}
				class="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 py-1.5 pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400/60 focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none"
			/>
		</div>
	);
}
