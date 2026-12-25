import { createSignal, createUniqueId, onCleanup, Show } from "solid-js";
import { type JSX, Portal } from "@solidjs/web";

const CLEAR_CURSOR_DELAY_MS = 160;
const VIEWPORT_PADDING = 8;

type Placement =
	| "top"
	| "top-start"
	| "top-end"
	| "bottom"
	| "bottom-start"
	| "bottom-end"
	| "left"
	| "left-start"
	| "left-end"
	| "right"
	| "right-start"
	| "right-end";

type CustomTooltipProps = {
	children: JSX.Element;
	content: JSX.Element;
	disabled?: boolean;
	placement?: Placement;
	openDelay?: number;
	gutter?: number;
	triggerClass?: JSX.HTMLAttributes<HTMLElement>["class"];
	contentClass?: string;
	href?: string;
	testId?: string;
};

export function CustomTooltip(props: CustomTooltipProps) {
	const tooltipId = createUniqueId();
	const [open, setOpen] = createSignal(false);
	const [followReady, setFollowReady] = createSignal(false);

	let cursor: { x: number; y: number } | null = null;
	let isPointerDown = false;
	let triggerEl: HTMLElement | undefined;
	let contentEl: HTMLElement | undefined;
	let openTimer: number | undefined;
	let clearCursorTimer: number | undefined;
	let rafId: number | undefined;

	const cancelOpenTimer = () => {
		if (openTimer != null) {
			clearTimeout(openTimer);
			openTimer = undefined;
		}
	};

	const cancelClearCursor = () => {
		if (clearCursorTimer != null) {
			clearTimeout(clearCursorTimer);
			clearCursorTimer = undefined;
		}
	};

	const cancelPositionFrame = () => {
		if (rafId != null) {
			cancelAnimationFrame(rafId);
			rafId = undefined;
		}
	};

	const positionTooltip = () => {
		const el = contentEl;
		const positioner = el?.parentElement;
		if (!open() || !el || !positioner || typeof window === "undefined") return;

		const width = el.offsetWidth;
		const height = el.offsetHeight;
		const gutter = props.gutter ?? 8;
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const basePlacement = (props.placement ?? "top").split("-")[0];

		let anchorLeft: number;
		let anchorRight: number;
		let anchorTop: number;
		let anchorBottom: number;

		if (cursor) {
			anchorLeft = cursor.x;
			anchorRight = cursor.x;
			anchorTop = cursor.y;
			anchorBottom = cursor.y;
		} else if (triggerEl) {
			const rect = triggerEl.getBoundingClientRect();
			anchorLeft = rect.left;
			anchorRight = rect.right;
			anchorTop = rect.top;
			anchorBottom = rect.bottom;
		} else {
			return;
		}

		const anchorCenterX = (anchorLeft + anchorRight) / 2;
		const anchorCenterY = (anchorTop + anchorBottom) / 2;

		let x: number;
		let y: number;

		if (basePlacement === "bottom") {
			x = anchorCenterX - width / 2;
			y = anchorBottom + gutter;
			if (y + height > vh - VIEWPORT_PADDING) {
				y = anchorTop - gutter - height;
			}
		} else if (basePlacement === "left") {
			x = anchorLeft - gutter - width;
			if (x < VIEWPORT_PADDING) {
				x = anchorRight + gutter;
			}
			y = anchorCenterY - height / 2;
		} else if (basePlacement === "right") {
			x = anchorRight + gutter;
			if (x + width > vw - VIEWPORT_PADDING) {
				x = anchorLeft - gutter - width;
			}
			y = anchorCenterY - height / 2;
		} else {
			x = anchorCenterX - width / 2;
			y = anchorTop - gutter - height;
			if (y < VIEWPORT_PADDING) {
				y = anchorBottom + gutter;
			}
		}

		const clampedX = Math.max(VIEWPORT_PADDING, Math.min(vw - VIEWPORT_PADDING - width, x));
		const clampedY = Math.max(VIEWPORT_PADDING, Math.min(vh - VIEWPORT_PADDING - height, y));

		positioner.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0)`;
	};

	const schedulePositionUpdate = () => {
		if (rafId != null || typeof requestAnimationFrame === "undefined") return;
		rafId = requestAnimationFrame(() => {
			rafId = undefined;
			positionTooltip();
		});
	};

	const closeNow = () => {
		cancelOpenTimer();
		cancelPositionFrame();
		if (open()) {
			setOpen(false);
		}
		setFollowReady(false);
	};

	const handlePointerEnter = (event: PointerEvent) => {
		if (props.disabled || event.pointerType !== "mouse") return;
		cancelClearCursor();
		cursor = { x: event.clientX, y: event.clientY };
		if (open()) {
			schedulePositionUpdate();
			return;
		}
		cancelOpenTimer();
		const delay = props.openDelay ?? 80;
		if (delay <= 0 || typeof window === "undefined") {
			setFollowReady(false);
			setOpen(true);
		} else {
			openTimer = window.setTimeout(() => {
				openTimer = undefined;
				if (!props.disabled) {
					setFollowReady(false);
					setOpen(true);
				}
			}, delay);
		}
	};

	const handlePointerMove = (event: PointerEvent) => {
		if (props.disabled || !open() || event.pointerType !== "mouse") return;
		cursor = { x: event.clientX, y: event.clientY };
		schedulePositionUpdate();
	};

	const handlePointerLeave = (event: PointerEvent) => {
		if (event.pointerType !== "mouse") return;
		closeNow();
		cancelClearCursor();
		if (typeof window !== "undefined") {
			clearCursorTimer = window.setTimeout(() => {
				cursor = null;
				clearCursorTimer = undefined;
			}, CLEAR_CURSOR_DELAY_MS);
		}
	};

	const handlePointerDown = () => {
		isPointerDown = true;
		if (typeof window !== "undefined") {
			window.addEventListener(
				"pointerup",
				() => {
					isPointerDown = false;
				},
				{ once: true },
			);
		}
	};

	const handleFocus = () => {
		if (props.disabled || isPointerDown) return;
		cancelClearCursor();
		cancelOpenTimer();
		cursor = null;
		setFollowReady(false);
		setOpen(true);
	};

	const handleBlur = () => {
		closeNow();
	};

	const handleKeyDown = (event: KeyboardEvent) => {
		if (event.key === "Escape") {
			closeNow();
		}
	};

	onCleanup(() => {
		cancelOpenTimer();
		cancelClearCursor();
		cancelPositionFrame();
	});

	const isVisible = () => open() && !props.disabled;

	return (
		<>
			{props.href ? (
				<a
					ref={(el: HTMLAnchorElement) => {
						triggerEl = el;
					}}
					href={props.href}
					data-testid={props.testId}
					aria-describedby={isVisible() ? tooltipId : undefined}
					class={props.triggerClass}
					onPointerEnter={handlePointerEnter}
					onPointerMove={handlePointerMove}
					onPointerLeave={handlePointerLeave}
					onPointerDown={handlePointerDown}
					onFocus={handleFocus}
					onBlur={handleBlur}
					onKeyDown={handleKeyDown}
				>
					{props.children}
				</a>
			) : (
				<div
					ref={(el: HTMLDivElement) => {
						triggerEl = el;
					}}
					tabindex={props.disabled ? undefined : 0}
					data-testid={props.testId}
					aria-describedby={isVisible() ? tooltipId : undefined}
					class={props.triggerClass}
					onPointerEnter={handlePointerEnter}
					onPointerMove={handlePointerMove}
					onPointerLeave={handlePointerLeave}
					onPointerDown={handlePointerDown}
					onFocus={handleFocus}
					onBlur={handleBlur}
					onKeyDown={handleKeyDown}
				>
					{props.children}
				</div>
			)}

			<Show when={isVisible()}>
				<Portal>
					<div
						data-popper-positioner=""
						style={{
							position: "fixed",
							top: "0px",
							left: "0px",
							"z-index": 60,
							"pointer-events": "none",
						}}
					>
						<div
							ref={(el: HTMLDivElement) => {
								contentEl = el;
								queueMicrotask(positionTooltip);
							}}
							id={tooltipId}
							role="tooltip"
							data-expanded=""
							data-follow-ready={followReady() ? "" : undefined}
							onAnimationEnd={(
								event: AnimationEvent & { currentTarget: HTMLDivElement },
							) => {
								if (
									event.target === event.currentTarget &&
									event.animationName === "cursor-tooltip-in" &&
									event.currentTarget.hasAttribute("data-expanded")
								) {
									setFollowReady(true);
								}
							}}
							class={[
								"cursor-tooltip pointer-events-none z-60 max-w-xs",
								"rounded-md border border-slate-700 bg-obsidian-900",
								"px-3 py-2 text-xs text-slate-200 shadow-xl",
								props.contentClass,
							]}
						>
							{props.content}
						</div>
					</div>
				</Portal>
			</Show>
		</>
	);
}
