import type { LocationRegion } from "../domain/types";

export const ELEMENT_BAR_COLORS: Record<"fire" | "ice" | "lightning", string> = {
	fire: "#ef5350",
	ice: "#38bdf8",
	lightning: "#facc15",
};

export function getElementBarColor(element: string | null | undefined): string | null {
	const key = element?.toLowerCase();
	if (key === "fire" || key === "ice" || key === "lightning") {
		return ELEMENT_BAR_COLORS[key];
	}
	return null;
}

export interface ElementTheme {
	dotClass: string;
	headerBorderClass: string;
	badgeClass: string;
	accentTextClass: string;
}

export const ELEMENT_THEMES: Record<LocationRegion, ElementTheme> = {
	neutral: {
		dotClass: "bg-slate-400",
		headerBorderClass: "border-slate-700/80",
		badgeClass: "border-slate-600/70 bg-slate-800/70 text-slate-200",
		accentTextClass: "text-slate-300",
	},
	fire: {
		dotClass: "bg-rose-400",
		headerBorderClass: "border-rose-500/40",
		badgeClass: "border-rose-500/40 bg-rose-500/10 text-rose-200",
		accentTextClass: "text-rose-300",
	},
	ice: {
		dotClass: "bg-sky-400",
		headerBorderClass: "border-sky-500/40",
		badgeClass: "border-sky-500/40 bg-sky-500/10 text-sky-200",
		accentTextClass: "text-sky-300",
	},
	lightning: {
		dotClass: "bg-amber-400",
		headerBorderClass: "border-amber-500/40",
		badgeClass: "border-amber-500/40 bg-amber-500/10 text-amber-200",
		accentTextClass: "text-amber-300",
	},
};

export function getElementTheme(element: string | null | undefined): ElementTheme {
	const key = (element ?? "neutral").toLowerCase();
	if (key === "fire" || key === "ice" || key === "lightning" || key === "neutral") {
		return ELEMENT_THEMES[key];
	}
	return ELEMENT_THEMES.neutral;
}

export interface RarityTheme {
	badge: string;
	border: string;
	dot: string;
	name: string;
}

export const RARITY_THEMES: Record<string, RarityTheme> = {
	common: {
		badge: "border-slate-700/80 bg-slate-800/70 text-slate-300",
		border: "border-slate-800/90 hover:border-slate-600/80",
		dot: "bg-slate-400",
		name: "text-slate-100",
	},
	uncommon: {
		badge: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
		border: "border-emerald-900/70 hover:border-emerald-500/50",
		dot: "bg-emerald-400",
		name: "text-emerald-100",
	},
	rare: {
		badge: "border-sky-500/35 bg-sky-500/10 text-sky-300",
		border: "border-sky-900/70 hover:border-sky-500/50",
		dot: "bg-sky-400",
		name: "text-sky-100",
	},
	epic: {
		badge: "border-purple-500/40 bg-purple-500/10 text-purple-300",
		border: "border-purple-900/70 hover:border-purple-500/55",
		dot: "bg-purple-400",
		name: "text-purple-100",
	},
	legendary: {
		badge: "border-amber-400/45 bg-amber-400/10 text-amber-200",
		border: "border-amber-800/70 hover:border-amber-400/60",
		dot: "bg-amber-400",
		name: "text-amber-100",
	},
	mythic: {
		badge: "border-rose-400/45 bg-rose-500/10 text-rose-200",
		border: "border-rose-900/70 hover:border-rose-400/60",
		dot: "bg-rose-400",
		name: "text-rose-100",
	},
};

export function getRarityTheme(rarity: string | null | undefined): RarityTheme {
	return RARITY_THEMES[(rarity ?? "common").toLowerCase()] ?? RARITY_THEMES.common;
}
