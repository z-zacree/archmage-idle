import { Tooltip, type TooltipRootProps } from "@kobalte/core/tooltip";
import { createSignal } from "solid-js";
import type { JSX } from "@solidjs/web";

type CustomTooltipProps = {
	children: JSX.Element;
	content: JSX.Element;
	placement?: TooltipRootProps["placement"];
	openDelay?: number;
	gutter?: number;
	triggerClass?: string;
	contentClass?: string;
};

export function CustomTooltip(props: CustomTooltipProps) {
	const [cursor, setCursor] = createSignal<{
		x: number;
		y: number;
	} | null>(null);

	const [followReady, setFollowReady] = createSignal(false);

	const trackMouse = (event: PointerEvent) => {
		if (event.pointerType === "mouse") {
			setCursor({ x: event.clientX, y: event.clientY });
		}
	};

	return (
		<Tooltip
			placement={props.placement ?? "top"}
			gutter={props.gutter ?? 8}
			openDelay={props.openDelay ?? 80}
			closeDelay={0}
			onOpenChange={() => setFollowReady(false)}
			getAnchorRect={(anchor) => {
				const point = cursor();

				return point
					? new DOMRect(point.x, point.y, 0, 0)
					: anchor?.getBoundingClientRect();
			}}
		>
			<Tooltip.Trigger
				as="div"
				class={props.triggerClass}
				onPointerEnter={trackMouse}
				onPointerMove={trackMouse}
				onFocus={(event) => {
					if (event.currentTarget.matches(":focus-visible")) {
						setFollowReady(false);
						setCursor(null);
					}
				}}
			>
				{props.children}
			</Tooltip.Trigger>

			<Tooltip.Portal>
				<Tooltip.Content
					data-follow-ready={followReady() ? "" : undefined}
					onAnimationEnd={(event) => {
						if (
							event.target === event.currentTarget &&
							event.animationName === "cursor-tooltip-in" &&
							event.currentTarget.hasAttribute("data-expanded")
						) {
							setFollowReady(true);
						}
					}}
					class={[
						"cursor-tooltip pointer-events-none z-[60] max-w-xs",
						"rounded-md border border-slate-700 bg-obsidian-900",
						"px-3 py-2 text-xs text-slate-200 shadow-xl",
						props.contentClass,
					]
						.filter(Boolean)
						.join(" ")}
				>
					{props.content}
				</Tooltip.Content>
			</Tooltip.Portal>
		</Tooltip>
	);
}
