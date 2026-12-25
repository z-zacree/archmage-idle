import { describe, expect, it } from "vitest";
import { getCatalog } from "./catalog";
import { ALTERED_WORLD_NAMES, DEFAULT_WORLD_ID, getAlteredWorldName, ITEM_IDS } from "./ids";

describe("Catalog (bundled v3.2.6)", () => {
	const catalog = getCatalog();

	it("contains the full v3.2.6 content roster", () => {
		expect(catalog.version).toBe("3.2.6");
		expect(catalog.skills).toHaveLength(13);
		expect(catalog.items).toHaveLength(405);
		expect(catalog.locations).toHaveLength(64);
		expect(catalog.locations.filter((l) => l.isDungeon)).toHaveLength(15);
		expect(catalog.wizards).toHaveLength(24);
		expect(catalog.spirits).toHaveLength(42);
		expect(catalog.sigilPassives).toHaveLength(38);
		expect(catalog.concepts.flatMap((c) => c.upgrades)).toHaveLength(48);
		expect(catalog.mercantileTree).toHaveLength(32);
		expect(catalog.astralWeb).toHaveLength(60);
		expect(catalog.aspects).toHaveLength(5);
		expect(catalog.alteredWorlds).toHaveLength(5);
		for (const world of catalog.alteredWorlds) {
			expect(ALTERED_WORLD_NAMES[world.id]).toBeTruthy();
			expect(getAlteredWorldName(world.id, world.key)).toBe(ALTERED_WORLD_NAMES[world.id]);
		}
		expect(getAlteredWorldName(DEFAULT_WORLD_ID)).toBe("Standard World");
		expect(getAlteredWorldName(69999, "69999:1")).toBe("69999:1");
		expect(getAlteredWorldName(69999)).toBe("World 69999");
	});

	it("gives every skill 10 milestones and flags unobtainable items as Legacy Items", () => {
		for (const skill of catalog.skills) expect(skill.milestones).toHaveLength(10);
		for (const item of catalog.items) {
			expect(item.isLegacy).toBe(item.acquisitionSources.length === 0);
		}
	});

	it("has no dangling references from actions, drops or aspects", () => {
		const items = new Set(catalog.items.map((i) => i.id));
		const skills = new Set(catalog.skills.map((s) => s.id));
		const locations = new Set(catalog.locations.map((l) => l.id));
		for (const a of catalog.actions) {
			expect(skills.has(a.skillId)).toBe(true);
			for (const o of [...a.itemOutputs, ...a.itemInputs, ...a.selectableInputs]) {
				expect(items.has(o.itemId)).toBe(true);
			}
		}
		for (const l of catalog.locations) {
			for (const d of l.dropTable) expect(items.has(d.itemId)).toBe(true);
			for (const d of l.scavengingDropTable) expect(items.has(d.itemId)).toBe(true);
			for (const adj of l.adjacentIds) expect(locations.has(adj)).toBe(true);
		}
		for (const asp of catalog.aspects) {
			for (const s of asp.sigils) expect(items.has(s.itemId)).toBe(true);
		}
	});

	it('indexes reverse "Used In" consumers including primary non-Gold Diplomacy tributes', () => {
		expect((catalog.usedInByItemId.get(556) ?? []).length).toBeGreaterThan(5);
		const sigil = catalog.aspects[0].sigils[0].itemId;
		expect((catalog.usedInByItemId.get(sigil) ?? []).some((c) => c.kind === "aspect")).toBe(
			true,
		);

		// Every non-Gold primary Diplomacy tribute (e.g. Souls #3, Time Crystal #881) must be indexed
		const nonGoldPrimaryTributes = catalog.locations.filter(
			(l) => l.diplomacyTribute != null && l.diplomacyTribute.itemId !== ITEM_IDS.GOLD_SENTINEL,
		);
		expect(nonGoldPrimaryTributes.length).toBeGreaterThanOrEqual(17);
		for (const loc of nonGoldPrimaryTributes) {
			const itemId = loc.diplomacyTribute!.itemId;
			const consumers = catalog.usedInByItemId.get(itemId) ?? [];
			expect(
				consumers.some(
					(c) => c.kind === "diplomacy" && c.id === `diplomacy:${loc.id}:primary:${itemId}`,
				),
			).toBe(true);
		}
	});

	it("orders all 13 skills strictly by progression chain with exact listedGold unlock costs", () => {
		expect(catalog.skills.map((s) => s.name)).toEqual([
			"Research",
			"Attunement",
			"Runecraft",
			"Summoning",
			"Meditation",
			"Sigilry",
			"Alchemy",
			"Academy",
			"Scavenging",
			"Appraisal",
			"Chronomancy",
			"Mercantile",
			"Diplomacy",
		]);
		expect(catalog.skillById.get(9)?.unlock?.listedGold).toBe(24_000_000);
		expect(catalog.skillById.get(9)?.unlock?.requiredGuildRank).toBe(3);
		expect(catalog.skillById.get(16)?.unlock?.listedGold).toBe(230_000_000);
		expect(catalog.skillById.get(16)?.unlock?.requiredGuildRank).toBe(5);
	});

	it("preserves extracted Zee sigil values, sigil scaling table, Tome skillingBonus, Miravel additionalBonusIds, and rawBaseSouls", () => {
		expect(catalog.sigilPassives.find((s) => s.itemId === 1060)?.combatBonusValue).toBeCloseTo(
			0.094,
			6,
		);
		expect(catalog.sigilPassiveScaling.default).toEqual({ scale: 0.15, cap: 0.15 });
		expect(catalog.sigilPassiveScaling.byBonusId["2060"]).toEqual({ scale: 0.1, cap: 0.3 });
		expect(catalog.tomes.every((t) => t.skillingBonus != null)).toBe(true);
		expect(catalog.tomeByItemId.get(721)?.skillingBonus).toMatchObject({
			bonusId: 2073,
			skillId: 15,
			bonusValue: 0.25,
		});
		expect(catalog.wizardSpellById.get(1175)?.additionalBonusIds).toEqual([2850, 2851, 2852]);
		// Unreduced raw diplomacy tribute on Loc 1 (10999 -> Lv1 reduces 0.5% to 10944)
		expect(catalog.locationById.get(1)?.diplomacyTribute?.amount).toBe(10999);
		expect(catalog.locationById.get(104)?.rawBaseSouls).toBeGreaterThan(
			catalog.locationById.get(104)!.baseSouls,
		);
	});
});
