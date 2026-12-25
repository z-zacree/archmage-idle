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
	if (pct > 0 && pct < 0.001) return "<0.001%";
	return `${Number(pct.toFixed(3))}%`;
}

function formatCompactOddsCount(count: number): string {
	const units: readonly [number, string][] = [
		[1e12, "T"],
		[1e9, "B"],
		[1e6, "M"],
		[1e3, "K"],
	];
	for (let i = 0; i < units.length; i++) {
		const [threshold, suffix] = units[i];
		if (count >= threshold) {
			const scaled = count / threshold;
			const decimals = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
			const rounded = Number(scaled.toFixed(decimals));
			if (rounded >= 1000 && i > 0) {
				return `1.00${units[i - 1][1]}`;
			}
			return `${rounded.toFixed(decimals)}${suffix}`;
		}
	}
	return Math.round(count).toLocaleString();
}

export function formatOdds(chance: number): string {
	if (chance <= 0) return "0%";
	if (chance >= 1) return "1 in 1";
	return `1 in ${formatCompactOddsCount(Math.round(1 / chance))}`;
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
