import { Show } from "solid-js";

export interface LoadMoreSentinelProps {
	hasMore: boolean;
	loadedCount: number;
	totalCount: number;
	onLoadMore: () => void;
	sentinelRef: (el: HTMLDivElement | null) => void;
	testId: string;
	buttonTestId?: string;
}

export function LoadMoreSentinel(props: LoadMoreSentinelProps) {
	return (
		<Show when={props.hasMore}>
			<div
				ref={props.sentinelRef}
				data-testid={props.testId}
				class="flex items-center justify-center gap-3 py-4 text-xs text-slate-400"
			>
				<span class="font-mono tabular-nums">
					Loaded {props.loadedCount} of {props.totalCount}
				</span>
				<button
					type="button"
					data-testid={props.buttonTestId}
					onClick={() => props.onLoadMore()}
					class="cursor-pointer rounded-md border border-slate-700/90 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
				>
					Load more
				</button>
			</div>
		</Show>
	);
}
