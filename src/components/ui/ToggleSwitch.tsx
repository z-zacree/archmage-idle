import { Switch } from "@kobalte/core/switch";
import { Show } from "solid-js";

export interface ToggleSwitchProps {
	checked: boolean;
	onChange: (checked: boolean) => void;
	label: string;
	badge?: string | number;
	tone?: "amber" | "purple";
	testId?: string;
}

export function ToggleSwitch(props: ToggleSwitchProps) {
	const isPurple = () => props.tone === "purple";

	return (
		<Switch
			checked={props.checked}
			onChange={props.onChange}
			data-testid={props.testId}
			aria-checked={props.checked ? "true" : "false"}
			class={[
				"inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
				props.checked
					? isPurple()
						? "border-purple-400/50 bg-purple-500/15 text-purple-200"
						: "border-amber-400/50 bg-amber-400/15 text-amber-200"
					: "border-slate-700/90 bg-slate-900/80 text-slate-300 hover:border-slate-600",
			]}
		>
			<Switch.Input class="sr-only" />
			<Switch.Control
				class={[
					"inline-flex h-4 w-7 items-center rounded-full p-0.5 transition",
					props.checked
						? isPurple()
							? "justify-end bg-purple-400/80"
							: "justify-end bg-amber-400/80"
						: "justify-start bg-slate-700",
				]}
			>
				<Switch.Thumb class="h-3 w-3 rounded-full bg-slate-950 shadow-sm" />
			</Switch.Control>
			<Switch.Label class="cursor-pointer select-none">{props.label}</Switch.Label>
			<Show when={props.badge !== undefined && props.badge !== "" && props.badge !== 0}>
				<span class="rounded bg-slate-800 px-1.5 py-px font-mono text-[10px] text-slate-300 tabular-nums">
					{props.badge}
				</span>
			</Show>
		</Switch>
	);
}
