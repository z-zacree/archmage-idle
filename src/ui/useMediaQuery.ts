import { type Accessor, createEffect, createSignal } from "solid-js";

export function createMediaQuery(query: string): Accessor<boolean> {
	const [matches, setMatches] = createSignal(
		typeof window !== "undefined" ? window.matchMedia(query).matches : true,
	);

	createEffect(
		() => query,
		(q) => {
			if (typeof window === "undefined") return;
			const mq = window.matchMedia(q);
			const sync = () => setMatches(mq.matches);
			sync();
			mq.addEventListener("change", sync);
			return () => mq.removeEventListener("change", sync);
		},
	);

	return matches;
}
