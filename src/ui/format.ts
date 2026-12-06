export function formatDuration(ms: number): string {
	if (ms < 1000) return `${Math.round(ms)} ms`;
	return `${Number((ms / 1000).toFixed(2))}s`;
}

export function formatGold(gold: number): string {
	if (gold >= 1e12) return `${Number((gold / 1e12).toFixed(2))}T`;
	if (gold >= 1e9) return `${Number((gold / 1e9).toFixed(2))}B`;
	if (gold >= 1e6) return `${Number((gold / 1e6).toFixed(1))}M`;
	if (gold >= 1e3) return `${Number((gold / 1e3).toFixed(1))}k`;
	if (gold > 0 && gold < 1) return Number(gold.toFixed(2)).toLocaleString();
	return Math.round(gold).toLocaleString();
}

export function formatCompactNumber(val: number): string {
	if (val >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
	if (val >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
	if (val >= 1e4) return `${(val / 1e3).toFixed(1)}k`;
	return Math.round(val).toLocaleString();
}

export function formatChancePct(val: number): string {
	const pct = val * 100;
	if (pct >= 10) return `${Number(pct.toFixed(1))}%`;
	if (pct >= 1) return `${Number(pct.toFixed(2))}%`;
	return `${Number(pct.toFixed(3))}%`;
}

export function formatSignedPct(val: number): string {
	return `${val >= 0 ? "+" : ""}${Number((val * 100).toFixed(2))}%`;
}

export function formatInt(val: number): string {
	return Math.round(val).toLocaleString();
}

export function formatSignedInt(val: number): string {
	const rounded = Math.round(val);
	return `${rounded >= 0 ? "+" : ""}${rounded.toLocaleString()}`;
}

export function formatMultiplier(val: number): string {
	return `×${Number(val.toFixed(2))}`;
}

export function formatQuantity(val: number): string {
	if (Math.abs(val - Math.round(val)) < 1e-6) return Math.round(val).toLocaleString();
	return Number(val.toFixed(2)).toLocaleString();
}

export function compressionBadge(compression: number): string | undefined {
	return compression > 1 ? `×${compression.toFixed(1)}` : undefined;
}

export function capitalize(str: string): string {
	return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
}
