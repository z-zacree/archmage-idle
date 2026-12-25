import { describe, expect, it } from "vitest";
import { getCatalog } from "./catalog";
import { decodeSaveString, encodeSaveString, evaluateSaveState } from "./session";
import type { ItemDef } from "./types";
import {
	countDiscoveredByCategory,
	countItemsByCategoryTab,
	describeAcquisitionSource,
	evaluateItemSellValue,
	filterAndSortItems,
	formatRawItemCategory,
	getItemCategoryTab,
	groupItemsByCategory,
	ITEM_CATEGORY_GROUPS,
	ITEM_CATEGORY_TABS,
	resolveSigilPassiveDescriptions,
	type ItemCategoryTab,
} from "./itemsDirectory";

describe("itemsDirectory domain logic (#16 / #29)", () => {
	const catalog = getCatalog();

	it("maps all 405 catalog items across the exact 14 tabs (All + 13 in-game categories) with zero orphans", () => {
		expect(catalog.items).toHaveLength(405);
		expect(ITEM_CATEGORY_TABS).toEqual([
			{ id: "all", label: "All" },
			{ id: "materials", label: "Materials" },
			{ id: "market", label: "Market" },
			{ id: "essences", label: "Essences" },
			{ id: "reagents", label: "Reagents" },
			{ id: "documents", label: "Documents" },
			{ id: "runes", label: "Runes" },
			{ id: "tomes", label: "Spell Tomes" },
			{ id: "tonics", label: "Tonics" },
			{ id: "flasks", label: "Flasks" },
			{ id: "elixirs", label: "Elixirs" },
			{ id: "sigils", label: "Sigils" },
			{ id: "artifacts", label: "Artifacts" },
			{ id: "aspects", label: "Aspects" },
		]);
		expect(ITEM_CATEGORY_GROUPS).toHaveLength(13);
		expect(formatRawItemCategory("potion")).toBe("Flask");

		const counts = countItemsByCategoryTab(catalog.items);
		expect(counts.all).toBe(405);
		expect(counts.materials).toBe(25);
		expect(counts.market).toBe(63);
		expect(counts.essences).toBe(9);
		expect(counts.reagents).toBe(18);
		expect(counts.documents).toBe(17);
		expect(counts.runes).toBe(24);
		expect(counts.tomes).toBe(33);
		expect(counts.tonics).toBe(8);
		expect(counts.flasks).toBe(8);
		expect(counts.elixirs).toBe(8);
		expect(counts.sigils).toBe(38);
		expect(counts.artifacts).toBe(149);
		expect(counts.aspects).toBe(5);

		const nonAllTabs: Exclude<ItemCategoryTab, "all">[] = ITEM_CATEGORY_GROUPS.map((g) => g.id);
		const sumNonAll = nonAllTabs.reduce(
			(sum, tab) => sum + filterAndSortItems(catalog.items, { category: tab }).length,
			0,
		);
		expect(sumNonAll).toBe(405);

		// Every item returns one of the 13 non-all tabs
		for (const item of catalog.items) {
			expect(nonAllTabs).toContain(getItemCategoryTab(item));
		}
	});

	it("groups items in canonical 13-category order and omits empty groups", () => {
		const allGrouped = groupItemsByCategory(filterAndSortItems(catalog.items));
		expect(allGrouped.map((g) => g.id)).toEqual(ITEM_CATEGORY_GROUPS.map((g) => g.id));
		expect(allGrouped.map((g) => g.items.length)).toEqual([
			25, 63, 9, 18, 17, 24, 33, 8, 8, 8, 38, 149, 5,
		]);

		// Subset spanning non-adjacent categories preserves canonical order and omits empty categories
		const subset = [
			catalog.itemById.get(1450)!, // aspect
			catalog.itemById.get(800)!, // potion -> flasks
			catalog.itemById.get(1000)!, // sigil
		];
		const groupedSubset = groupItemsByCategory(subset);
		expect(groupedSubset.map((g) => ({ id: g.id, label: g.label, ids: g.items.map((i) => i.id) }))).toEqual([
			{ id: "flasks", label: "Flasks", ids: [800] },
			{ id: "sigils", label: "Sigils", ids: [1000] },
			{ id: "aspects", label: "Aspects", ids: [1450] },
		]);

		expect(groupItemsByCategory([])).toEqual([]);
	});

	it("counts discovered items per category accurately in Codex mode (0) and Save mode", () => {
		const codexCounts = countDiscoveredByCategory(catalog.items, null);
		expect(codexCounts.all).toBe(0);
		for (const g of ITEM_CATEGORY_GROUPS) {
			expect(codexCounts[g.id]).toBe(0);
		}

		const encoded = encodeSaveString({
			version: 17,
			gameVersion: "3.2.6",
			timestamp: 1765009050000,
			activeGameMode: "standard",
			inventory: {
				items: [
					[1000, 4], // sigil
					[800, 3], // flask (potion)
					[850, 12], // elixir
				],
				totalFound: [
					[1000, 4],
					[800, 3],
					[850, 20],
					[1450, 1], // aspect
					[1451, 2], // aspect
				],
			},
		});
		const save = evaluateSaveState(decodeSaveString(encoded), catalog);

		const saveCounts = countDiscoveredByCategory(catalog.items, save);
		expect(saveCounts.all).toBe(5);
		expect(saveCounts.flasks).toBe(1);
		expect(saveCounts.elixirs).toBe(1);
		expect(saveCounts.sigils).toBe(1);
		expect(saveCounts.aspects).toBe(2);
		expect(saveCounts.materials).toBe(0);
		expect(saveCounts.market).toBe(0);
	});

	it("performs case-insensitive substring search across item name and description", () => {
		const byName = filterAndSortItems(catalog.items, { search: "perfect circle" });
		expect(byName.some((i) => i.id === 1000)).toBe(true);

		const byDescription = filterAndSortItems(catalog.items, {
			search: "flawless line turns endlessly",
		});
		expect(byDescription.map((i) => i.id)).toContain(1000);

		const blankQuery = filterAndSortItems(catalog.items, { search: "   " });
		expect(blankQuery).toHaveLength(405);

		const noMatch = filterAndSortItems(catalog.items, {
			search: "nonexistent-arcane-xyz-999",
		});
		expect(noMatch).toHaveLength(0);
	});

	it("filters by ownership, discovery, and Legacy Item status in both Codex mode (null save) and Save mode", () => {
		// Synthetic Legacy Item check alongside real catalog items
		const syntheticLegacy: ItemDef = {
			id: 999901,
			name: "Ancient Deprecated Relic",
			rarity: "legendary",
			category: "artifact",
			description: "No longer obtainable in current world.",
			stackable: false,
			sellValue: 500,
			tier: null,
			isLegacy: true,
			acquisitionSources: [],
		};
		const pool = [...catalog.items, syntheticLegacy];

		// Codex mode (save = null)
		expect(filterAndSortItems(pool, { status: "all" }, null)).toHaveLength(406);
		expect(filterAndSortItems(pool, { status: "owned" }, null)).toEqual([]);
		expect(filterAndSortItems(pool, { status: "discovered" }, null)).toEqual([]);
		expect(filterAndSortItems(pool, { status: "unowned" }, null)).toHaveLength(406);
		expect(filterAndSortItems(pool, { status: "undiscovered" }, null)).toHaveLength(406);
		expect(filterAndSortItems(pool, { status: "legacy" }, null).map((i) => i.id)).toEqual([
			999901,
		]);

		// Save mode: item 1000 owned (qty 4), item 1450 discovered previously (totalFound 1, current qty 0)
		const encoded = encodeSaveString({
			version: 17,
			gameVersion: "3.2.6",
			timestamp: 1765009000000,
			activeGameMode: "standard",
			inventory: {
				items: [
					[1000, 4],
					[850, 12],
				],
				totalFound: [
					[1000, 4],
					[850, 20],
					[1450, 1],
				],
			},
		});
		const save = evaluateSaveState(decodeSaveString(encoded), catalog);

		const owned = filterAndSortItems(catalog.items, { status: "owned" }, save);
		expect(owned.map((i) => i.id)).toEqual([850, 1000]);

		const unowned = filterAndSortItems(catalog.items, { status: "unowned" }, save);
		expect(unowned).toHaveLength(403);
		expect(unowned.some((i) => i.id === 1450)).toBe(true);

		const discovered = filterAndSortItems(catalog.items, { status: "discovered" }, save);
		expect(discovered.map((i) => i.id)).toEqual([850, 1000, 1450]);

		const undiscovered = filterAndSortItems(catalog.items, { status: "undiscovered" }, save);
		expect(undiscovered).toHaveLength(402);
		expect(undiscovered.some((i) => i.id === 1450)).toBe(false);
	});

	it("sorts items by default (id asc), name (alphabetical), owned (qty desc then id), and sellValue (desc then id)", () => {
		const encoded = encodeSaveString({
			version: 17,
			gameVersion: "3.2.6",
			timestamp: 1765009100000,
			activeGameMode: "standard",
			inventory: {
				items: [
					[1451, 2],
					[1454, 9],
					[1450, 2],
				],
				totalFound: [
					[1451, 2],
					[1454, 9],
					[1450, 2],
				],
			},
		});
		const save = evaluateSaveState(decodeSaveString(encoded), catalog);

		const defaultAspects = filterAndSortItems(
			catalog.items,
			{ category: "aspects", sort: "default" },
			save,
		);
		expect(defaultAspects.map((i) => i.id)).toEqual([1450, 1451, 1452, 1453, 1454]);

		const byName = filterAndSortItems(
			catalog.items,
			{ category: "aspects", sort: "name" },
			save,
		);
		const expectedNames = [...defaultAspects]
			.sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id)
			.map((i) => i.id);
		expect(byName.map((i) => i.id)).toEqual(expectedNames);

		const byOwned = filterAndSortItems(
			catalog.items,
			{ category: "aspects", sort: "owned" },
			save,
		);
		// 1454 (9), then tied at 2 -> 1450, 1451, then tied at 0 -> 1452, 1453
		expect(byOwned.map((i) => i.id)).toEqual([1454, 1450, 1451, 1452, 1453]);

		const bySellValue = filterAndSortItems(
			catalog.items,
			{ category: "sigils", sort: "sellValue" },
			null,
		);
		for (let i = 1; i < bySellValue.length; i++) {
			expect(bySellValue[i - 1].sellValue).toBeGreaterThanOrEqual(bySellValue[i].sellValue);
			if (bySellValue[i - 1].sellValue === bySellValue[i].sellValue) {
				expect(bySellValue[i - 1].id).toBeLessThan(bySellValue[i].id);
			}
		}
	});

	it("verifies Used In reverse-index consumers and resolves Sigil Passive & Acquisition descriptions", () => {
		// Sigil of the Perfect Circle (1000) is used in Aspect of the Circle (1450)
		const consumers1000 = catalog.usedInByItemId.get(1000) ?? [];
		expect(consumers1000.length).toBeGreaterThan(0);
		const aspectConsumer = consumers1000.find(
			(c) => c.kind === "aspect" && c.route === "/items/1450",
		);
		expect(aspectConsumer).toBeDefined();
		expect(aspectConsumer?.label).toBe("Aspect of the Circle");

		// Every Sigil Passive produces non-empty Combat and Skilling passive labels
		expect(catalog.sigilPassives).toHaveLength(38);
		for (const sigil of catalog.sigilPassives) {
			const resolved = resolveSigilPassiveDescriptions(sigil, catalog);
			expect(resolved.combatLabel.length).toBeGreaterThan(0);
			expect(resolved.skillingLabel.length).toBeGreaterThan(0);
		}
		const circleSigil = catalog.sigilPassives.find((s) => s.itemId === 1000)!;
		const circleLabels = resolveSigilPassiveDescriptions(circleSigil, catalog);
		expect(circleLabels.combatLabel).toContain("Spell Damage");
		expect(circleLabels.combatLabel).toContain("1.1");
		expect(circleLabels.skillingLabel).toContain("All Essence Gain");

		// Acquisition source descriptor generates navigable routes for actions, locations, and items
		const item1000 = catalog.itemById.get(1000)!;
		const described1000 = item1000.acquisitionSources.map((s) =>
			describeAcquisitionSource(s, catalog),
		);
		expect(described1000.some((d) => d.route?.startsWith("/skills?skill=10"))).toBe(true);

		const item1450 = catalog.itemById.get(1450)!;
		const described1450 = item1450.acquisitionSources.map((s) =>
			describeAcquisitionSource(s, catalog),
		);
		expect(described1450.some((d) => d.badge === "Aspect Forge")).toBe(true);
		expect(described1450.some((d) => d.route === "/items/1000")).toBe(true);
	});

	it("computes effective Direct Sell Value with SALE_PRICE (2050), TOME_SALE_VALUE (2935), and DIRECT_SALE_VALUE (2936)", () => {
		const tome = catalog.itemById.get(700)!;
		const mat = catalog.itemById.get(556)!;

		// Codex mode returns raw sellValue
		expect(evaluateItemSellValue(catalog, null, tome).effectiveValue).toBe(tome.sellValue);

		const encoded = encodeSaveString({
			version: 17,
			gameVersion: "3.2.6",
			timestamp: 1765009200000,
			activeGameMode: "standard",
			conceptUpgrades: { upgrades: { "3036": 4 } }, // x1.20 Sale Price (2050)
			worldEngine: { allocated: [61053, 61054] }, // x5 Tome Sale Value (2935), x2 Direct Sale Value (2936)
		});
		const save = evaluateSaveState(decodeSaveString(encoded), catalog);

		expect(evaluateItemSellValue(catalog, save, mat).effectiveValue).toBeCloseTo(
			mat.sellValue * 1.2 * 2,
			4,
		);
		expect(evaluateItemSellValue(catalog, save, tome).effectiveValue).toBeCloseTo(
			tome.sellValue * 1.2 * 5 * 2,
			4,
		);
	});
});
