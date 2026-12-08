import { Tooltip, type TooltipRootProps } from "@kobalte/core/tooltip";
import { createSignal, onCleanup } from "solid-js";
import type { JSX } from "@solidjs/web";

const CLEAR_CURSOR_DELAY_MS = 160;
const VIEWPORT_PADDING = 8;

type CustomTooltipProps = {
	children: JSX.Element;
	content: JSX.Element;
	disabled?: boolean;
	placement?: TooltipRootProps["placement"];
	openDelay?: number;
	gutter?: number;
	triggerClass?: JSX.HTMLAttributes<HTMLElement>["class"];
	contentClass?: string;
	href?: string;
	testId?: string;
};

export function CustomTooltip(props: CustomTooltipProps) {
	const [followReady, setFollowReady] = createSignal(false);

	// Plain mutable ref (not a Solid signal) so Kobalte's PopperRoot tracked effect
	// never tears down and recreates Floating UI autoUpdate on pointermove.
	let cursor: { x: number; y: number } | null = null;
	let isOpen = false;
	let isPointerDown = false;
	let contentEl: HTMLElement | undefined;
	let clearCursorTimer: number | undefined;
	let rafId: number | undefined;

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

	const positionAtCursor = () => {
		const el = contentEl;
		const positioner = el?.parentElement;
		if (!isOpen || !cursor || !el || !positioner || typeof window === "undefined") return;

		const width = el.offsetWidth;
		const height = el.offsetHeight;
		const gutter = props.gutter ?? 8;
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const basePlacement = (props.placement ?? "top").split("-")[0];

		let x: number;
		let y: number;

		if (basePlacement === "bottom") {
			x = cursor.x - width / 2;
			y = cursor.y + gutter;
			if (y + height > vh - VIEWPORT_PADDING) {
				y = cursor.y - gutter - height;
			}
		} else if (basePlacement === "left") {
			x = cursor.x - gutter - width;
			if (x < VIEWPORT_PADDING) {
				x = cursor.x + gutter;
			}
			y = cursor.y - height / 2;
		} else if (basePlacement === "right") {
			x = cursor.x + gutter;
			if (x + width > vw - VIEWPORT_PADDING) {
				x = cursor.x - gutter - width;
			}
			y = cursor.y - height / 2;
		} else {
			x = cursor.x - width / 2;
			y = cursor.y - gutter - height;
			if (y < VIEWPORT_PADDING) {
				y = cursor.y + gutter;
			}
		}

		const clampedX = Math.max(VIEWPORT_PADDING, Math.min(vw - VIEWPORT_PADDING - width, x));
		const clampedY = Math.max(VIEWPORT_PADDING, Math.min(vh - VIEWPORT_PADDING - height, y));

		positioner.style.transform = `translate3d(${Math.round(clampedX + window.scrollX)}px, ${Math.round(clampedY + window.scrollY)}px, 0)`;
	};

	const schedulePositionUpdate = () => {
		if (rafId != null || typeof requestAnimationFrame === "undefined") return;
		rafId = requestAnimationFrame(() => {
			rafId = undefined;
			positionAtCursor();
		});
	};

	const handlePointerEnter = (event: PointerEvent) => {
		if (props.disabled || event.pointerType !== "mouse") return;
		cancelClearCursor();
		cursor = { x: event.clientX, y: event.clientY };
		if (isOpen) {
			schedulePositionUpdate();
		}
	};

	const handlePointerMove = (event: PointerEvent) => {
		if (props.disabled || !isOpen || event.pointerType !== "mouse") return;
		cursor = { x: event.clientX, y: event.clientY };
		schedulePositionUpdate();
	};

	const handlePointerLeave = (event: PointerEvent) => {
		if (event.pointerType !== "mouse") return;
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
		if (isPointerDown) return;
		// Keyboard focus should anchor cleanly to the trigger element, not stale mouse coordinates.
		cancelClearCursor();
		cursor = null;
	};

	onCleanup(() => {
		cancelClearCursor();
		cancelPositionFrame();
	});

	return (
		<Tooltip
			disabled={props.disabled}
			placement={props.placement ?? "top"}
			gutter={props.gutter ?? 8}
			openDelay={props.openDelay ?? 80}
			closeDelay={0}
			onOpenChange={(open) => {
				isOpen = open;
				setFollowReady(false);
				if (!open) {
					cancelPositionFrame();
				}
			}}
			getAnchorRect={(anchor) =>
				cursor
					? new DOMRect(cursor.x, cursor.y, 0, 0)
					: anchor?.getBoundingClientRect()
			}
		>
			{props.href ? (
				<Tooltip.Trigger
					as="a"
					href={props.href}
					data-testid={props.testId}
					class={props.triggerClass}
					onPointerEnter={handlePointerEnter}
					onPointerMove={handlePointerMove}
					onPointerLeave={handlePointerLeave}
					onPointerDown={handlePointerDown}
					onFocus={handleFocus}
				>
					{props.children}
				</Tooltip.Trigger>
			) : (
				<Tooltip.Trigger
					as="div"
					tabindex={props.disabled ? undefined : 0}
					data-testid={props.testId}
					class={props.triggerClass}
					onPointerEnter={handlePointerEnter}
					onPointerMove={handlePointerMove}
					onPointerLeave={handlePointerLeave}
					onPointerDown={handlePointerDown}
					onFocus={handleFocus}
				>
					{props.children}
				</Tooltip.Trigger>
			)}

			<Tooltip.Portal>
				<Tooltip.Content
					ref={(el: HTMLDivElement) => {
						contentEl = el;
					}}
					data-follow-ready={followReady() ? "" : undefined}
					onAnimationEnd={(event: AnimationEvent & { currentTarget: HTMLDivElement }) => {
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
				</Tooltip.Content>
			</Tooltip.Portal>
		</Tooltip>
	);
}
