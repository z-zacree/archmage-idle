import { expect, test } from "@playwright/test";
import { makeAt1Save } from "./helpers/at1";

test.describe("Specialized Skills #21: Appraisal, Mercantile, Scavenging & Diplomacy", () => {
	test("renders Appraisal Study/Identify, Mercantile Funding/Tree, Scavenging & Diplomacy location master-detail, and links drops & tribute items to /items/:id", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });

		// 1. Appraisal (13): Study (11) & Identify (64 artifacts) tab switching + clickable Curio/Unique links
		await page.goto("/skills?skill=13");
		await expect(page.getByTestId("appraisal-station")).toBeVisible();
		await expect(page.getByTestId("appraisal-study-view").locator("article")).toHaveCount(11);

		await page.getByTestId("appraisal-tab-identify").click();
		await expect(page.getByTestId("appraisal-identify-view")).toBeVisible();
		await expect(
			page.getByTestId("appraisal-identify-view").locator("article"),
		).toHaveCount(64);
		await expect(page.getByTestId("appraisal-curio-link-21001")).toBeVisible();

		// 2. Mercantile (14): Funding (10) & Skill Tree (32 nodes) tab switching
		await page.getByTestId("skill-rail-14").click();
		await expect(page.getByTestId("mercantile-station")).toBeVisible();
		await expect(page.getByTestId("mercantile-funding-view").locator("article")).toHaveCount(
			10,
		);

		await page.getByTestId("mercantile-tab-tree").click();
		await expect(page.getByTestId("mercantile-tree-view")).toBeVisible();
		await expect(page.locator('[data-testid^="mercantile-node-"]')).toHaveCount(32);

		// 3. Scavenging (12): Searchable location list + drop item navigation to /items/:id
		await page.getByTestId("skill-rail-12").click();
		await expect(page.getByTestId("scavenging-station")).toBeVisible();
		await page.getByTestId("scavenging-search-input").fill("Molten Cavern");
		await page.getByTestId("scav-loc-104").click();
		await expect(page.getByTestId("scavenging-detail")).toContainText("Molten Cavern");
		await page.getByTestId("scav-drop-link-1300").click();
		await expect(page).toHaveURL(/\/items\/1300$/);

		// 4. Diplomacy (16): Searchable location list + tribute item navigation to /items/:id
		await page.goto("/skills?skill=16");
		await expect(page.getByTestId("diplomacy-station")).toBeVisible();
		await page.getByTestId("diplomacy-search-input").fill("Molten Cavern");
		await page.getByTestId("dip-loc-104").click();
		await expect(page.getByTestId("diplomacy-detail")).toContainText("Molten Cavern");
		await page.getByTestId("dip-tribute-item-600").click();
		await expect(page).toHaveURL(/\/items\/600$/);
	});

	test("overlays live save-state Scavenging artifact chances, Diplomacy tribute/DPS/HP reductions, and Hide Locked filtering", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/skills?skill=12");

		const stationSave = makeAt1Save({
			version: 17,
			gameVersion: "3.0.10",
			timestamp: 1765045000000,
			activeGameMode: "standard",
			unlock: { unlockedSkills: [1, 12, 13, 14, 16] },
			actionUnlock: { unlockedActions: [970, 1100, 1101] },
			map: {
				locationProgress: [
					{ locationId: 1, victories: 10, conquered: true },
					{ locationId: 100, victories: 51, conquered: true },
				],
			},
			xp: {
				actionExperience: [{ actionId: 970, actionLevel: 55, experience: 0 }],
				locationExperience: [
					{ skillId: 12, locationId: 1, actionLevel: 100, experience: 0 },
					{ skillId: 12, locationId: 100, actionLevel: 30, experience: 0 },
					{ skillId: 16, locationId: 104, actionLevel: 40, experience: 0 },
				],
			},
			guildShop: { purchases: { "22": 2 } },
			shop: { diplomacyRangeLevel: 1, diplomacySpilloverLevel: 2 },
			mercantile: { purchasedNodes: { "1": 2, "4": 4, "6": 4 } },
			worldEngine: { allocated: [61022, 61046] },
			battle: { loadout: { skillingArtifactId: 1215 } },
			inventory: { items: [[1351, 500], [600, 250]] },
		});

		await page.getByTestId("open-import-dialog").first().click();
		await page.getByTestId("save-paste-input").fill(stationSave);
		await page.getByTestId("save-import-submit").click();

		// Scavenging: Verdant Clearing shows Adjacent XP Synergy +30%, Lens of Fortune, Stockpile Allowance 11, and Artifact popover
		await expect(page.getByTestId("scavenging-detail")).toContainText("Stockpile Allowance: 11");
		await expect(page.getByTestId("scavenging-detail")).toContainText("Adjacent XP Synergy: +30%");
		await expect(page.getByTestId("scavenging-detail")).toContainText("Lens of Fortune");
		await page.getByTestId("scav-detail-artifact-chance").click();
		await expect(page.getByTestId("stat-breakdown-popover")).toContainText(
			"Scavenging Lv 100 Bonus",
		);
		await page.keyboard.press("Escape");

		// Hide Locked hides unconquered locations in Scavenging (leaving only loc 1 & 100)
		await page.getByTestId("hide-locked-toggle").click();
		await expect(page.locator('[data-testid^="scav-loc-"]')).toHaveCount(2);
		await page.getByTestId("hide-locked-toggle").click();

		// Diplomacy: Molten Cavern (104) is in range (Lv 40 -> -20% Tribute, -20% Enemy DPS)
		await page.getByTestId("skill-rail-16").click();
		await page.getByTestId("diplomacy-search-input").fill("Molten Cavern");
		await page.getByTestId("dip-loc-104").click();
		await expect(page.getByTestId("dip-detail-tribute-red")).toContainText("-20%");
		await expect(page.getByTestId("dip-enemy-dps-card")).toContainText("-20%");
		await page.getByTestId("dip-detail-xp").click();
		await expect(page.getByTestId("stat-breakdown-popover")).toContainText(
			"Frontier Diplomacy",
		);
	});
});
