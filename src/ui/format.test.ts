import { describe, expect, it } from "vitest";
import { formatCompactNumber, formatGold } from "./format";

describe("UI number formatting", () => {
	it("formats positive and negative gold values with compact suffixes", () => {
		expect(formatGold(500)).toBe("500");
		expect(formatGold(12_500)).toBe("12.5k");
		expect(formatGold(24_000_000)).toBe("24M");
		expect(formatGold(2_500_000_000)).toBe("2.5B");
		expect(formatGold(-50_000)).toBe("-50k");
		expect(formatGold(-1_500_000)).toBe("-1.5M");
		expect(formatGold(-0.5)).toBe("-0.5");
	});

	it("formats positive and negative compact numbers cleanly", () => {
		expect(formatCompactNumber(9_999)).toBe("9,999");
		expect(formatCompactNumber(25_000)).toBe("25.0k");
		expect(formatCompactNumber(-25_000)).toBe("-25.0k");
		expect(formatCompactNumber(-2_500_000)).toBe("-2.50M");
		expect(formatCompactNumber(-3_000_000_000)).toBe("-3.00B");
	});
});
