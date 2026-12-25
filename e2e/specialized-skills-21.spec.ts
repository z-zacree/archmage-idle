import { expect, test } from "@playwright/test";
import { makeAt1Save } from "./helpers/at1";
import { expectNoHorizontalOverflow } from "./helpers/layout";

test.describe("Specialized Skills #21: Appraisal, Mercantile, Scavenging & Diplomacy", () => {
	test("renders Appraisal Study/Identify, Mercantile Funding/Tree, Scavenging & Diplomacy location master-detail, and links drops & tribute items to /items/:id", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });

		// 1. Appraisal (13): Study (11) & Identify (64 artifacts) tab switching via accessible roles + clickable Curio/Location links
		await page.goto("/skills?skill=13");
		await expect(page.getByTestId("appraisal-station")).toBeVisible();
		await expect(page.getByRole("tab", { name: /Study \(11\)/ })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await expect(page.getByTestId("appraisal-study-1100")).toBeVisible();

		await page.getByRole("tab", { name: /Identify \(64\)/ }).click();
		await expect(page.getByTestId("appraisal-identify-view")).toBeVisible();
		await expect(page.getByTestId("appraisal-artifact-1")).toBeVisible();
		await expect(page.getByTestId("appraisal-curio-link-21001")).toBeVisible();

		// Deep-link to Identify action (1101) opens directly on Identify tab
		await page.goto("/skills?skill=13&action=1101");
		await expect(page.getByTestId("appraisal-identify-view")).toBeVisible();

		// 2. Mercantile (14): Funding (10) & Skill Tree (32 nodes) tab switching + Upgrade Discount popover
		await page.getByTestId("skill-rail-14").click();
		await expect(page.getByTestId("mercantile-station")).toBeVisible();
		await expect(page.getByTestId("mercantile-funding-970")).toBeVisible();
		await expect(page.getByTestId("mercantile-upgrade-discount")).toBeVisible();

		await page.getByRole("tab", { name: /Skill Tree \(32 Nodes\)/ }).click();
		await expect(page.getByTestId("mercantile-tree-view")).toBeVisible();
		await expect(page.getByTestId("mercantile-node-1")).toBeVisible();
		await expect(page.getByTestId("mercantile-node-32")).toBeVisible();

		// 3. Scavenging (12): Desktop 64-Location left rail (no mobile dropdown), Dungeon material drops + boss-material note, & drop navigation to /items/:id
		await page.getByTestId("skill-rail-12").click();
		await expect(page.getByTestId("scavenging-station")).toBeVisible();
		await expect(page.getByTestId("scav-loc-dropdown-trigger")).toHaveCount(0);
		await expect(page.locator('[data-testid^="scav-loc-"]')).toHaveCount(64);
		const scavSearch = page.getByRole("searchbox", { name: "Search Scavenging Locations" });
		await scavSearch.fill("Molten Cavern");
		await page.getByTestId("scav-loc-104").click();
		await expect(page.getByTestId("scav-drop-link-310")).toBeVisible();
		await expect(page.getByTestId("scav-dungeon-drops-note")).toBeVisible();

		await scavSearch.fill("Ember Fields");
		await page.getByTestId("scav-loc-100").click();
		await expect(page.getByTestId("scavenging-detail")).toContainText("Ember Fields");
		await page.getByTestId("scav-drop-link-310").click();
		await expect(page).toHaveURL(/\/items\/310$/);

		// 4. Diplomacy (16): Desktop 64-Location left rail (no mobile dropdown) + non-Gold Souls primary tribute & additional item tribute links
		await page.goto("/skills?skill=16");
		await expect(page.getByTestId("diplomacy-station")).toBeVisible();
		await expect(page.getByTestId("dip-loc-dropdown-trigger")).toHaveCount(0);
		await expect(page.locator('[data-testid^="dip-loc-"]')).toHaveCount(64);
		const dipSearch = page.getByRole("searchbox", { name: "Search Diplomacy Locations" });
		await dipSearch.fill("Icicle Forest");
		await page.getByTestId("dip-loc-202").click();
		await expect(page.getByTestId("dip-primary-tribute-item-3")).toBeVisible();

		await dipSearch.fill("Molten Cavern");
		await page.getByTestId("dip-loc-104").click();
		await expect(page.getByTestId("diplomacy-detail")).toContainText("Molten Cavern");
		await page.getByTestId("dip-tribute-item-600").click();
		await expect(page).toHaveURL(/\/items\/600$/);
	});

	test("overlays live save-state Appraisal, Mercantile, Scavenging & Diplomacy metrics and Hide Locked filtering", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/skills?skill=12");

		const stationSave = makeAt1Save({
			version: 17,
			gameVersion: "3.2.6",
			timestamp: 1765045000000,
			activeGameMode: "standard",
			unlock: { unlockedSkills: [1, 12, 13, 14, 16] },
			actionUnlock: { unlockedActions: [970, 1100, 1101, 1110] },
			map: {
				locationProgress: [
					{ locationId: 1, victories: 10, conquered: true },
					{ locationId: 100, victories: 51, conquered: true },
				],
			},
			xp: {
				actionExperience: [
					{ actionId: 970, actionLevel: 55, experience: 0 },
					{ actionId: 1110, actionLevel: 10, experience: 0 },
				],
				locationExperience: [
					{ skillId: 12, locationId: 1, actionLevel: 100, experience: 0 },
					{ skillId: 12, locationId: 100, actionLevel: 30, experience: 0 },
					{ skillId: 16, locationId: 104, actionLevel: 40, experience: 0 },
				],
			},
			guildShop: { purchases: { "22": 2 } },
			shop: { diplomacyRangeLevel: 1, diplomacySpilloverLevel: 2 },
			mercantile: { purchasedNodes: { "1": 2, "4": 4, "6": 4 } },
			worldEngine: { allocated: [61020, 61022, 61046, 61059] },
			battle: { loadout: { skillingArtifactId: 1215 } },
			inventory: { items: [[1351, 500], [600, 250], [20001, 13]] },
		});

		await page.getByTestId("open-import-dialog").first().click();
		await page.getByTestId("save-paste-input").fill(stationSave);
		await page.getByTestId("save-import-submit").click();

		// 1. Scavenging: Adjacent XP Synergy +32%, Material Output pill, Lens of Fortune, Stockpile Penalty badge, Artifact popover, Hide Locked & empty search state
		await expect(page.getByTestId("scavenging-detail")).toContainText("Stockpile Allowance: 11");
		await expect(page.getByTestId("scavenging-detail")).toContainText("Adjacent XP Synergy: +32%");
		await expect(page.getByTestId("scav-detail-material-output")).toBeVisible();
		await expect(page.getByTestId("scavenging-detail")).toContainText("Lens of Fortune");
		await expect(page.getByTestId("scav-artifact-stockpile-status")).toContainText(
			"Penalty Active",
		);
		await page.getByTestId("scav-detail-artifact-chance").click();
		await expect(page.getByTestId("stat-breakdown-popover")).toContainText(
			"Scavenging Lv 100 Bonus",
		);
		await expect(page.getByTestId("stat-breakdown-popover")).toContainText(
			"Stockpile Penalty",
		);
		await page.keyboard.press("Escape");

		await page.getByTestId("hide-locked-toggle").click();
		await expect(page.getByTestId("scav-loc-1")).toBeVisible();
		await expect(page.getByTestId("scav-loc-100")).toBeVisible();
		await expect(page.getByTestId("scav-loc-200")).toHaveCount(0);

		const scavSearch = page.getByRole("searchbox", { name: "Search Scavenging Locations" });
		await scavSearch.fill("NoSuchTileXYZ");
		await expect(page.getByTestId("scavenging-detail-empty")).toBeVisible();
		await scavSearch.fill("");
		await page.getByTestId("hide-locked-toggle").click();

		// 2. Appraisal: Curio Study XP badge + Hide Locked filters Study actions
		await page.getByTestId("skill-rail-13").click();
		await expect(page.getByTestId("appraisal-curio-study-xp")).toBeVisible();
		await page.getByTestId("hide-locked-toggle").click();
		await expect(page.getByTestId("appraisal-study-1100")).toBeVisible();
		await expect(page.getByTestId("appraisal-study-1110")).toBeVisible();
		await expect(page.getByTestId("appraisal-study-1105")).toHaveCount(0);
		await page.getByTestId("hide-locked-toggle").click();

		// 3. Mercantile: Owned Merchant Seals, active AL 50+ band, doubled Commodity Swap qty (61059), active Tree node effect
		await page.getByTestId("skill-rail-14").click();
		await expect(page.getByTestId("mercantile-seals-owned")).toContainText("500");
		await expect(page.getByTestId("mercantile-swap-qty")).toBeVisible();
		await expect(page.getByTestId("funding-band-970-50")).toHaveAttribute("data-active", "true");
		await page.getByRole("tab", { name: /Skill Tree \(32 Nodes\)/ }).click();
		await expect(page.getByTestId("mercantile-node-1")).toContainText("Active: ×1.049");

		// 4. Diplomacy: Molten Cavern (104) is in range (Lv 40 -> -20% Tribute, -20% Enemy DPS) + Frontier Diplomacy popover
		await page.getByTestId("skill-rail-16").click();
		await page.getByRole("searchbox", { name: "Search Diplomacy Locations" }).fill("Molten Cavern");
		await page.getByTestId("dip-loc-104").click();
		await expect(page.getByTestId("dip-detail-tribute-red")).toContainText("-20%");
		await expect(page.getByTestId("dip-enemy-dps-card")).toContainText("-20%");
		await page.getByTestId("dip-detail-xp").click();
		await expect(page.getByTestId("stat-breakdown-popover")).toContainText(
			"Frontier Diplomacy",
		);
	});

	for (const viewport of [
		{ label: "split-view (820x900)", width: 820, height: 900 },
		{ label: "mobile (390x844)", width: 390, height: 844 },
	]) {
		test(`renders searchable Location dropdown, element/name search, Hide Locked filtering, and zero horizontal overflow on ${viewport.label}`, async ({
			page,
		}) => {
			await page.setViewportSize({ width: viewport.width, height: viewport.height });

			// 1. Scavenging (12) below lg: dropdown replaces desktop rail
			await page.goto("/skills?skill=12");
			await expect(page.getByTestId("scavenging-station")).toBeVisible();
			await expect(page.getByTestId("scavenging-search-input")).toHaveCount(0);

			const scavTrigger = page.getByTestId("scav-loc-dropdown-trigger");
			await expect(scavTrigger).toBeVisible();
			await expect(scavTrigger).toContainText("Verdant Clearing");
			await expect(scavTrigger).toContainText("Lv 1");
			await expect(scavTrigger).toHaveAttribute("aria-expanded", "false");
			await expectNoHorizontalOverflow(page);

			// Open dropdown, filter by element ("fire"), then by Location name ("Molten Cavern")
			await scavTrigger.click();
			await expect(scavTrigger).toHaveAttribute("aria-expanded", "true");
			const scavDropdownSearch = page.getByTestId("scav-loc-dropdown-search");
			await expect(scavDropdownSearch).toBeVisible();
			await expect(page.getByTestId("scav-loc-dropdown-list")).toBeVisible();

			await scavDropdownSearch.fill("fire");
			await expect(page.getByTestId("scav-loc-option-104")).toBeVisible();
			await expect(page.getByTestId("scav-loc-option-100")).toBeVisible();
			await expect(page.getByTestId("scav-loc-option-1")).toHaveCount(0);

			await scavDropdownSearch.fill("Molten Cavern");
			await page.getByTestId("scav-loc-option-104").click();
			await expect(page.getByTestId("scav-loc-dropdown-list")).toHaveCount(0);
			await expect(scavTrigger).toHaveAttribute("aria-expanded", "false");
			await expect(scavTrigger).toContainText("Molten Cavern");
			await expect(page.getByTestId("scavenging-detail")).toContainText("Molten Cavern");
			await expect(page.getByTestId("scav-drop-link-310")).toBeVisible();
			await expect(page.getByTestId("scav-dungeon-drops-note")).toBeVisible();
			await expectNoHorizontalOverflow(page);

			// Toggle Hide Locked ON -> locked Molten Cavern is filtered out, active selection falls back to unlocked Verdant Clearing
			await page.getByTestId("hide-locked-toggle").click();
			await expect(scavTrigger).toContainText("Verdant Clearing");
			await expect(page.getByTestId("scavenging-detail")).toContainText("Verdant Clearing");
			await scavTrigger.click();
			await expect(page.getByTestId("scav-loc-option-1")).toBeVisible();
			await expect(page.getByTestId("scav-loc-option-104")).toHaveCount(0);
			await page.keyboard.press("Escape");
			await expect(page.getByTestId("scav-loc-dropdown-list")).toHaveCount(0);
			await page.getByTestId("hide-locked-toggle").click();
			await expectNoHorizontalOverflow(page);

			// 2. Diplomacy (16) below lg: dropdown replaces desktop rail
			await page.goto("/skills?skill=16");
			await expect(page.getByTestId("diplomacy-station")).toBeVisible();
			await expect(page.getByTestId("diplomacy-search-input")).toHaveCount(0);

			const dipTrigger = page.getByTestId("dip-loc-dropdown-trigger");
			await expect(dipTrigger).toBeVisible();
			await expect(dipTrigger).toContainText("Verdant Clearing");
			await expect(dipTrigger).toContainText("Lv 1");
			await expect(dipTrigger).toHaveAttribute("aria-expanded", "false");
			await expectNoHorizontalOverflow(page);

			// Open dropdown, filter by element ("ice"), select Icicle Forest (202)
			await dipTrigger.click();
			await expect(dipTrigger).toHaveAttribute("aria-expanded", "true");
			const dipDropdownSearch = page.getByTestId("dip-loc-dropdown-search");
			await expect(dipDropdownSearch).toBeVisible();
			await expect(page.getByTestId("dip-loc-dropdown-list")).toBeVisible();

			await dipDropdownSearch.fill("ice");
			await expect(page.getByTestId("dip-loc-option-202")).toBeVisible();
			await expect(page.getByTestId("dip-loc-option-1")).toHaveCount(0);

			await dipDropdownSearch.fill("Icicle Forest");
			await page.getByTestId("dip-loc-option-202").click();
			await expect(page.getByTestId("dip-loc-dropdown-list")).toHaveCount(0);
			await expect(dipTrigger).toHaveAttribute("aria-expanded", "false");
			await expect(dipTrigger).toContainText("Icicle Forest");
			await expect(page.getByTestId("diplomacy-detail")).toContainText("Icicle Forest");
			await expect(page.getByTestId("dip-primary-tribute-item-3")).toBeVisible();
			await expectNoHorizontalOverflow(page);

			// Toggle Hide Locked ON -> filters locked Diplomacy Locations cleanly
			await page.getByTestId("hide-locked-toggle").click();
			await expect(dipTrigger).toContainText("Verdant Clearing");
			await dipTrigger.click();
			await expect(page.getByTestId("dip-loc-option-1")).toBeVisible();
			await expect(page.getByTestId("dip-loc-option-202")).toHaveCount(0);
			await page.keyboard.press("Escape");
			await expectNoHorizontalOverflow(page);
		});
	}

	test("handles live save-state Location dropdown filtering, empty Hide Locked state, and zero horizontal overflow on mobile (390x844)", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto("/skills?skill=12");

		// Save where Scavenging (12) is unlocked with conquered Locations 1 & 100 and Diplomacy (16) has Molten Cavern (104) in range
		const mobileSave = makeAt1Save({
			version: 17,
			gameVersion: "3.2.6",
			timestamp: 1765045000000,
			activeGameMode: "standard",
			unlock: { unlockedSkills: [1, 12, 16] },
			map: {
				locationProgress: [
					{ locationId: 1, victories: 10, conquered: true },
					{ locationId: 100, victories: 51, conquered: true },
				],
			},
			xp: {
				locationExperience: [
					{ skillId: 12, locationId: 1, actionLevel: 100, experience: 0 },
					{ skillId: 12, locationId: 100, actionLevel: 30, experience: 0 },
					{ skillId: 16, locationId: 104, actionLevel: 40, experience: 0 },
				],
			},
			guildShop: { purchases: { "22": 2 } },
			shop: { diplomacyRangeLevel: 1, diplomacySpilloverLevel: 2 },
			battle: { loadout: { skillingArtifactId: 1215 } },
			inventory: { items: [[600, 250], [20001, 13]] },
		});

		await page.getByTestId("mobile-save-btn").click();
		await page.getByTestId("save-paste-input").fill(mobileSave);
		await page.getByTestId("save-import-submit").click();

		// Scavenging mobile dropdown displays live level and filters by Hide Locked
		const scavTrigger = page.getByTestId("scav-loc-dropdown-trigger");
		await expect(scavTrigger).toContainText("Verdant Clearing");
		await expect(scavTrigger).toContainText("Lv 100");
		await expect(page.getByTestId("scav-artifact-stockpile-status")).toContainText(
			"Penalty Active",
		);
		await expectNoHorizontalOverflow(page);

		await page.getByTestId("hide-locked-toggle").click();
		await scavTrigger.click();
		await expect(page.getByTestId("scav-loc-option-1")).toBeVisible();
		await expect(page.getByTestId("scav-loc-option-100")).toBeVisible();
		await expect(page.getByTestId("scav-loc-option-200")).toHaveCount(0);
		await page.getByTestId("scav-loc-option-100").click();
		await expect(scavTrigger).toContainText("Ember Fields");
		await expect(scavTrigger).toContainText("Lv 30");
		await expect(page.getByTestId("scavenging-detail")).toContainText("Ember Fields");
		await expectNoHorizontalOverflow(page);

		// Switch to Diplomacy via mobile SkillRail dropdown while Hide Locked is active
		await page.getByTestId("skill-rail-dropdown-trigger").click();
		await page.getByTestId("skill-rail-option-16").click();
		await expect(page.getByTestId("diplomacy-station")).toBeVisible();

		const dipTrigger = page.getByTestId("dip-loc-dropdown-trigger");
		await dipTrigger.click();
		await expect(page.getByTestId("dip-loc-option-104")).toBeVisible();
		await expect(page.getByTestId("dip-loc-option-315")).toHaveCount(0);
		await page.getByTestId("dip-loc-option-104").click();
		await expect(dipTrigger).toContainText("Molten Cavern");
		await expect(dipTrigger).toContainText("Lv 40");
		await expect(page.getByTestId("dip-tribute-item-600")).toBeVisible();
		await expectNoHorizontalOverflow(page);

		// Importing a save with zero conquered Locations while Hide Locked is ON renders clean empty state
		const noConquestSave = makeAt1Save({
			version: 17,
			gameVersion: "3.2.6",
			timestamp: 1765046000000,
			activeGameMode: "standard",
			unlock: { unlockedSkills: [1, 12] },
			map: { locationProgress: [] },
		});
		await page.getByTestId("skill-rail-dropdown-trigger").click();
		await page.getByTestId("skill-rail-option-12").click();
		await page.getByTestId("mobile-save-btn").click();
		await page.getByTestId("save-paste-input").fill(noConquestSave);
		await page.getByTestId("save-import-submit").click();
		await expect(page.getByTestId("scavenging-detail-empty")).toBeVisible();
		await expectNoHorizontalOverflow(page);
	});
});
