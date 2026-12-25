import { expect, test } from "@playwright/test";
import { makeAt1Save } from "./helpers/at1";
import { expectNoHorizontalOverflow } from "./helpers/layout";

test.describe("Region-Grouped Locations & Drop Tables (#19)", () => {
	test("displays all 64 locations and 15 dungeons by region, composes filters/search, deep-links ?loc, opens drop popovers, and navigates to /items/:id in Codex mode", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/locations");

		await expect(page.getByRole("heading", { name: /Locations/i })).toBeVisible();
		await expect(page.getByTestId("locations-result-count")).toHaveText(
			"Showing 64 of 64 Locations",
		);
		// Initial batch lazy-loads 12 location cards with sentinel visible
		await expect(page.locator('[data-testid^="location-card-"]')).toHaveCount(12);
		await expect(page.getByTestId("locations-load-more-sentinel")).toBeVisible();

		// Scrolling the app container lazy-loads all 64 locations and 15 dungeons across all 4 regions
		for (const expectedCount of [24, 36, 48, 60, 64]) {
			await page.getByTestId("app-scroll-container").evaluate((el) => {
				el.scrollTop = el.scrollHeight;
			});
			await expect(page.locator('[data-testid^="location-card-"]')).toHaveCount(
				expectedCount,
			);
		}
		await expect(page.locator('[data-testid^="location-card-"]')).toHaveCount(64);
		await expect(page.locator('[data-testid^="dungeon-badge-"]')).toHaveCount(15);

		// All 4 region sections render cleanly with no horizontal overflow
		await expect(page.getByTestId("region-section-neutral")).toBeVisible();
		await expect(page.getByTestId("region-section-fire")).toBeVisible();
		await expect(page.getByTestId("region-section-ice")).toBeVisible();
		await expect(page.getByTestId("region-section-lightning")).toBeVisible();
		await expectNoHorizontalOverflow(page);

		// Split-screen width (840px) has zero horizontal overflow
		await page.setViewportSize({ width: 840, height: 900 });
		await expectNoHorizontalOverflow(page);
		await page.setViewportSize({ width: 1280, height: 900 });

		// Region tab filtering + Dungeons only toggle compose cleanly
		const dungeonsToggle = page.getByTestId("locations-dungeons-toggle");
		const dungeonsSwitch = dungeonsToggle.getByRole("switch");
		await expect(dungeonsToggle).not.toHaveAttribute("aria-checked", /.+/);
		await expect(dungeonsSwitch).not.toBeChecked();
		await dungeonsToggle.click();
		await expect(dungeonsSwitch).toBeChecked();
		await expect(page.getByTestId("locations-result-count")).toHaveText(
			"Showing 15 of 64 Locations",
		);
		await expect(page.locator('[data-testid^="location-card-"]')).toHaveCount(12);
		await page.getByTestId("app-scroll-container").evaluate((el) => {
			el.scrollTop = el.scrollHeight;
		});
		await expect(page.locator('[data-testid^="location-card-"]')).toHaveCount(15);

		await page.getByTestId("locations-region-fire").click();
		await expect(page.getByTestId("locations-result-count")).toHaveText(
			"Showing 5 of 64 Locations",
		);
		await expect(page.getByTestId("location-card-104")).toBeVisible();

		// Reset filters returns to all 64
		await page.getByRole("button", { name: "Reset filters" }).click();
		await expect(page.getByTestId("locations-result-count")).toHaveText(
			"Showing 64 of 64 Locations",
		);

		// Search by dropped Item name ("Ember Shard", item 1300) surfaces Molten Cavern (104)
		const searchInput = page.getByTestId("locations-search-input");
		await searchInput.fill("Ember Shard");
		await expect(page.getByTestId("location-card-104")).toBeVisible();
		await expect(page.getByTestId("location-card-1")).toBeHidden();

		// Open drop Stat Breakdown popover in Codex mode -> shows Base Value
		await page.getByTestId("drop-chance-104-1300").click();
		const popover = page.getByTestId("stat-breakdown-popover");
		await expect(popover).toBeVisible();
		await expect(popover).toContainText("Drop Chance");
		await expect(popover).toContainText(/Codex mode/i);
		await expect(popover).toContainText("Base Value");
		await page.keyboard.press("Escape");
		await expect(popover).toBeHidden();

		// Clicking dropped item navigates straight to /items/1300
		await page.getByTestId("drop-item-link-104-1300").click();
		await expect(page).toHaveURL(/\/items\/1300$/);
		await expect(page.getByRole("heading", { name: "Ember Shard" })).toBeVisible();

		// Switching to List mode and clicking through from /items/1300 Acquisition link to /locations?loc=104 focuses and highlights Molten Cavern
		await page.getByTestId("acquisition-mode-list").click();
		await page
			.getByTestId("acquisition-graph-slot")
			.getByRole("link", { name: /Molten Cavern/i })
			.click();
		await expect(page).toHaveURL(/\/locations\?loc=104$/);
		await expect(page.getByTestId("location-card-104")).toHaveAttribute(
			"data-highlighted",
			"true",
		);
		await expect(page.getByTestId("location-card-104")).toBeFocused();
	});

	test("overlays live Conquest status, Diplomacy reductions, active Tonic & Astral loot/Soul breakdowns, and owned counts when a save is imported", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/locations");

		const combatSave = makeAt1Save({
			version: 17,
			gameVersion: "3.2.6",
			timestamp: 1765025000000,
			activeGameMode: "standard",
			player: { gold: 100000, guildMarks: 30 },
			unlock: { unlockedSkills: [1, 16] },
			xp: {
				locationExperience: [
					{ skillId: 16, locationId: 204, actionLevel: 20, experience: 0 },
				],
			},
			map: {
				currentLocationId: 204,
				locationProgress: [
					{ locationId: 1, victories: 10, conquered: true },
					{ locationId: 204, victories: 5, conquered: false },
					{ locationId: 304, victories: 75, conquered: true },
				],
			},
			conceptUpgrades: {
				upgrades: {
					"3033": 2, // Treasure Sense: x1.10 Combat Drop Rate
					"3020": 2, // Soul Siphon: x1.10 Souls
				},
			},
			worldEngine: {
				allocated: [61061, 61062, 61064], // Ice Spoils, Lightning Souls, Richer Spoils
			},
			inventory: {
				items: [
					[775, 10], // Quickening Tonic
					[1060, 1], // Sigil of Neutral Damping
					[312, 42], // Owned drop item on Crystal Caves (204)
				],
				totalFound: [
					[775, 10],
					[1060, 1],
					[312, 42],
				],
			},
			battle: {
				loadout: {
					tonicId: 775,
				},
			},
		});

		await page.getByTestId("open-import-dialog").first().click();
		await page.getByTestId("save-paste-input").fill(combatSave);
		await page.getByTestId("save-import-submit").click();

		// Active Tonic badge appears immediately and defaults to save's Quickening Tonic
		await expect(page.getByTestId("locations-active-tonic")).toContainText("Quickening Tonic");

		// Simulate an unowned Combat Tonic (Soul Harvest Tonic: x5 Souls) and verify live Souls update, then Reset to save's Quickening Tonic
		const defaultSoulsText = await page.getByTestId("loc-souls-1").textContent();
		await page.getByTestId("locations-active-tonic").click();
		await page.getByTestId("tonic-option-782").click();
		await expect(page.getByTestId("locations-active-tonic")).toContainText(
			"Soul Harvest Tonic",
		);
		await expect(page.getByTestId("locations-active-tonic")).toContainText("(0)");
		await expect(page.getByTestId("loc-souls-1")).not.toHaveText(defaultSoulsText ?? "");

		await page.getByTestId("locations-active-tonic").click();
		await page.getByTestId("tonic-reset-btn").click();
		await page.keyboard.press("Escape");
		await expect(page.getByTestId("locations-active-tonic")).toContainText("Quickening Tonic");
		await expect(page.getByTestId("loc-souls-1")).toHaveText(defaultSoulsText ?? "");

		// Conquered status filter shows exactly loc 1 & loc 304
		const statusSelect = page.getByTestId("locations-status-filter");
		await statusSelect.selectOption("conquered");
		await expect(page.getByTestId("locations-result-count")).toHaveText(
			"Showing 2 of 64 Locations",
		);
		await expect(page.getByTestId("location-card-1")).toBeVisible();
		await expect(page.getByTestId("location-card-304")).toBeVisible();

		// Thunder Hollow (304) Souls popover shows Lightning Souls, Soul Siphon, Sigil, and Quickening Tonic
		await page.getByTestId("loc-souls-304").click();
		const soulsPopover = page.getByTestId("stat-breakdown-popover");
		await expect(soulsPopover).toBeVisible();
		await expect(soulsPopover).toContainText("Lightning Souls");
		await expect(soulsPopover).toContainText("Soul Siphon");
		await expect(soulsPopover).toContainText("Quickening Tonic");
		await expect(soulsPopover).toContainText("Effective Value");
		await page.keyboard.press("Escape");

		// Check Crystal Caves (204) via search: conquest progress, Diplomacy Lv 20, owned qty, and Ice Spoils drop qty breakdown
		await statusSelect.selectOption("all");
		await page.getByTestId("locations-search-input").fill("Crystal Caves");
		await expect(page.getByTestId("location-card-204")).toBeVisible();
		await expect(page.getByTestId("location-conquest-204")).toContainText("5/");
		await expect(page.getByTestId("location-card-204")).toContainText("Diplomacy Lv 20");
		await expect(page.getByTestId("drop-item-owned-204-312")).toHaveText("42");

		// Open Drop Quantity popover on Crystal Caves -> shows Ice Spoils, Richer Spoils, Quickening Tonic
		await page.getByTestId("drop-qty-204-312").click();
		const qtyPopover = page.getByTestId("stat-breakdown-popover");
		await expect(qtyPopover).toBeVisible();
		await expect(qtyPopover).toContainText("Ice Spoils");
		await expect(qtyPopover).toContainText("Richer Spoils");
		await expect(qtyPopover).toContainText("Quickening Tonic");
		await expect(qtyPopover).toContainText("Effective Value");
		await page.keyboard.press("Escape");

		// Open Enemy DPS popover -> shows Diplomacy Loc Lv 20 DPS Reduction
		await page.getByTestId("loc-dps-204").click();
		const dpsPopover = page.getByTestId("stat-breakdown-popover");
		await expect(dpsPopover).toBeVisible();
		await expect(dpsPopover).toContainText("Diplomacy Loc Lv 20");
		await expect(dpsPopover).toContainText("Sigil of Neutral Damping");
	});

	test("renders compact toolbar, scrollable region tabs, flat drop rows with Stat Breakdown popovers, and zero horizontal overflow on mobile (390x844)", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto("/locations");

		// Compact toolbar renders without the removed subtitle paragraph
		const toolbar = page.getByTestId("locations-toolbar");
		await expect(toolbar).toBeVisible();
		await expect(page.getByRole("heading", { name: /^Locations$/i })).toBeVisible();
		await expect(toolbar).not.toContainText("Browse all");
		await expect(page.getByTestId("locations-search-input")).toBeVisible();
		await expect(page.getByTestId("locations-dungeons-toggle")).toBeVisible();
		await expect(page.getByTestId("locations-result-count")).toHaveText(
			"Showing 64 of 64 Locations",
		);
		await expectNoHorizontalOverflow(page);

		// Region tab filtering works cleanly with zero horizontal overflow
		await page.getByTestId("locations-region-fire").click();
		await expect(page.getByTestId("region-section-fire")).toBeVisible();
		await expect(page.getByTestId("region-section-neutral")).toBeHidden();
		await expect(page.getByRole("button", { name: "Reset filters" })).toBeVisible();
		await expectNoHorizontalOverflow(page);

		// Return to All regions via region tab
		await page.getByTestId("locations-region-all").click();
		await expect(page.getByTestId("locations-result-count")).toHaveText(
			"Showing 64 of 64 Locations",
		);
		await expectNoHorizontalOverflow(page);

		// Search for a dropped Item to inspect flat drop rows and clickable Stat Breakdown popovers on mobile
		await page.getByTestId("locations-search-input").fill("Ember Shard");
		await expect(page.getByTestId("location-card-104")).toBeVisible();
		await expect(page.getByTestId("drop-row-104-1300")).toBeVisible();
		await expect(page.getByTestId("drop-item-link-104-1300")).toBeVisible();
		await expectNoHorizontalOverflow(page);

		// Drop Chance Stat Breakdown popover opens and dismisses cleanly
		await page.getByTestId("drop-chance-104-1300").click();
		const popover = page.getByTestId("stat-breakdown-popover");
		await expect(popover).toBeVisible();
		await expect(popover).toContainText("Drop Chance");
		await expect(popover).toContainText("Base Value");
		await page.keyboard.press("Escape");
		await expect(popover).toBeHidden();

		// Drop Quantity Stat Breakdown popover opens and dismisses cleanly
		await page.getByTestId("drop-qty-104-1300").click();
		await expect(popover).toBeVisible();
		await expect(popover).toContainText("Drop Quantity");
		await expect(popover).toContainText("Base Value");
		await page.keyboard.press("Escape");
		await expect(popover).toBeHidden();
		await expectNoHorizontalOverflow(page);
	});
});
