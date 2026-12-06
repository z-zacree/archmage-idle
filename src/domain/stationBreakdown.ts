import type { BonusFactor, StatBreakdown } from "./types";

export function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

/**
 * Converts a baseValue===0 percentage StatBreakdown (e.g. Chronomancy Potency 2102
 * or Mercantile Seal Output 2103) into a multiplicative part (1 + effectiveValue)
 * suitable for `combineBreakdown`.
 */
export function asFactorMultiplier(breakdown: StatBreakdown): StatBreakdown {
	return {
		...breakdown,
		combinedMultiplier: 1 + breakdown.effectiveValue,
	};
}

/**
 * Combines one or more StatBreakdowns with additional BonusFactors.
 * Additive extraFactors are summed into a single additive channel (1 + sum)
 * before multiplying, matching the game's bonus channel algebra.
 */
export function combineBreakdown(
	label: string,
	baseValue: number,
	parts: StatBreakdown[],
	extraFactors: BonusFactor[] = [],
	unit: StatBreakdown["unit"] = "multiplier",
	note?: string,
): StatBreakdown {
	const factors: BonusFactor[] = [];
	let multProd = 1;
	let addSum = 0;
	let combined = 1;

	for (const part of parts) {
		for (const f of part.factors) factors.push(f);
		multProd *= part.multiplicativeProduct;
		addSum += part.additiveSum;
		combined *= part.combinedMultiplier;
	}

	let extraAddSum = 0;
	for (const f of extraFactors) {
		factors.push(f);
		if (f.channel === "multiplicative") {
			multProd *= f.value;
			combined *= f.value;
		} else {
			extraAddSum += f.value;
		}
	}
	if (extraAddSum !== 0) {
		addSum += extraAddSum;
		combined *= 1 + extraAddSum;
	}

	return {
		label,
		baseValue,
		effectiveValue: baseValue * combined,
		multiplicativeProduct: multProd,
		additiveSum: addSum,
		combinedMultiplier: combined,
		factors,
		unit,
		note,
	};
}
