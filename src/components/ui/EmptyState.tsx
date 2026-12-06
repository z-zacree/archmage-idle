export interface EmptyStateProps {
	message: string;
	testId?: string;
	compact?: boolean;
}

export function EmptyState(props: EmptyStateProps) {
	return (
		<div
			data-testid={props.testId}
			class={[
				"rounded-xl border border-dashed border-slate-800 bg-slate-950/50 text-center text-slate-400",
				props.compact ? "px-3 py-4 text-[11px]" : "p-6 text-xs",
			]}
		>
			{props.message}
		</div>
	);
}
