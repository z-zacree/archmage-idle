import { type Accessor, createEffect, createMemo, createSignal } from "solid-js";

export interface InfiniteScrollOptions<T> {
	items: Accessor<readonly T[]>;
	resetKey: Accessor<string>;
	pageSize: number;
	/** When true (e.g. deep-linked target), renders all items without paginating. */
	showAll?: Accessor<boolean>;
	rootMargin?: string;
}

export interface InfiniteScrollResult<T> {
	visibleItems: Accessor<readonly T[]>;
	hasMore: Accessor<boolean>;
	loadMore: () => void;
	setSentinelEl: (el: HTMLDivElement | null) => void;
}

export function createInfiniteScroll<T>(
	options: InfiniteScrollOptions<T>,
): InfiniteScrollResult<T> {
	const [page, setPage] = createSignal<{ key: string; count: number }>({
		key: "",
		count: options.pageSize,
	});
	const [sentinelEl, setSentinelEl] = createSignal<HTMLDivElement | null>(null);

	const visibleItems = createMemo(() => {
		const list = options.items();
		if (options.showAll?.() || list.length <= options.pageSize) {
			return list;
		}
		const p = page();
		const limit = p.key === options.resetKey() ? p.count : options.pageSize;
		return limit >= list.length ? list : list.slice(0, limit);
	});

	const hasMore = createMemo(
		() => !options.showAll?.() && visibleItems().length < options.items().length,
	);

	const loadMore = () => {
		const key = options.resetKey();
		const total = options.items().length;
		setPage((prev) => {
			const current = prev.key === key ? prev.count : options.pageSize;
			return { key, count: Math.min(total, current + options.pageSize) };
		});
	};

	createEffect(
		() =>
			hasMore()
				? {
						el: sentinelEl(),
						loadedCount: visibleItems().length,
					}
				: null,
		(state) => {
			if (!state?.el || typeof IntersectionObserver === "undefined") return;
			const { el } = state;
			const root = el.closest('[data-testid="app-scroll-container"]');
			const observer = new IntersectionObserver(
				(entries) => {
					if (entries.some((e) => e.isIntersecting)) loadMore();
				},
				{ root, rootMargin: options.rootMargin ?? "320px 0px" },
			);
			observer.observe(el);
			return () => observer.disconnect();
		},
	);

	return {
		visibleItems,
		hasMore,
		loadMore,
		setSentinelEl,
	};
}
