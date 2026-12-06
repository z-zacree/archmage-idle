import { Switch } from "@kobalte/core/switch";

export interface ToggleSwitchProps {
	checked: boolean;
	onChange: (checked: boolean) => void;
	label: string;
	badge?: string;
	testId?: string;
}

export function ToggleSwitch(props: ToggleSwitchProps) {
	return (
		<Switch
			checked={props.checked}
			onChange={props.onChange}
			class="inline-flex items-center gap-2 rounded-lg border border-slate-800/90 bg-slate-950/90 px-2.5 py-1.5 text-xs text-slate-300"
		>
			<Switch.Input class="peer sr-only" />
			<Switch.Control
				data-testid={props.testId}
				class="inline-flex h-4 w-7 cursor-pointer items-center rounded-full border border-slate-700 bg-slate-900 p-0.5 transition peer-focus-visible:ring-2 peer-focus-visible:ring-amber-400/70 data-[checked]:border-amber-400/60 data-[checked]:bg-amber-400/30"
			>
				<Switch.Thumb class="h-3 w-3 rounded-full bg-slate-400 transition-transform data-[checked]:translate-x-3 data-[checked]:bg-amber-300" />
			</Switch.Control>
			<Switch.Label class="cursor-pointer select-none font-medium text-slate-200">
				{props.label}
				{props.badge ? (
					<span class="ml-1 font-mono text-[10px] text-slate-400 tabular-nums">
						{props.badge}
					</span>
				) : null}
			</Switch.Label>
		</Switch>
	);
}
