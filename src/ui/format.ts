export function formatDuration(ms: number): string {
	if (ms < 1000) return `${Math.round(ms)} ms`;
	return `${Number((ms / 1000).toFixed(2))}s`;
}

export function formatGold(gold: number): string {
	const abs = Math.abs(gold);
	const sign = gold < 0 ? "-" : "";
	if (abs >= 1e12) return `${sign}${Number((abs / 1e12).toFixed(2))}T`;
	if (abs >= 1e9) return `${sign}${Number((abs / 1e9).toFixed(2))}B`;
	if (abs >= 1e6) return `${sign}${Number((abs / 1e6).toFixed(1))}M`;
	if (abs >= 1e3) return `${sign}${Number((abs / 1e3).toFixed(1))}k`;
	if (abs > 0 && abs < 1) return `${sign}${Number(abs.toFixed(2)).toLocaleString()}`;
	return `${sign}${Math.round(abs).toLocaleString()}`;
}

export function formatCompactNumber(val: number): string {
	const abs = Math.abs(val);
	const sign = val < 0 ? "-" : "";
	if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
	if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
	if (abs >= 1e4) return `${sign}${(abs / 1e3).toFixed(1)}k`;
	return `${sign}${Math.round(abs).toLocaleString()}`;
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
