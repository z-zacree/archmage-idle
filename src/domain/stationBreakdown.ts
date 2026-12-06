import type { BonusFactor, EvaluatedSave, StatBreakdown } from "./types";

export function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

export function getLocationSkillLevel(
	save: EvaluatedSave,
	skillId: number,
	locationId: number,
): number | undefined {
	return (
		save.locationLevels.get(`${skillId}:${locationId}`) ??
		save.locationLevels.get(`${locationId}:${skillId}`)
	);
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
	extraFactors: BonusFactor[],
	unit: StatBreakdown["unit"],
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
