export function formatDuration(ms: number): string {
	if (ms < 1000) return `${Math.round(ms)} ms`;
	return `${Number((ms / 1000).toFixed(2))}s`;
}

export function formatGold(gold: number): string {
	if (gold >= 1e12) return `${Number((gold / 1e12).toFixed(2))}T`;
	if (gold >= 1e9) return `${Number((gold / 1e9).toFixed(2))}B`;
	if (gold >= 1e6) return `${Number((gold / 1e6).toFixed(1))}M`;
	if (gold >= 1e3) return `${Number((gold / 1e3).toFixed(1))}k`;
	return `${gold.toLocaleString()}g`;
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
