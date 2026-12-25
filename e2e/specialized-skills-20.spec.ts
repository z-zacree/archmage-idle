import { expect, test } from "@playwright/test";
import { makeAt1Save } from "./helpers/at1";
import { expectNoHorizontalOverflow } from "./helpers/layout";

test.describe("Specialized Skills #20: Meditation, Summoning, Sigilry & Chronomancy", () => {
	test("renders all 4 specialized layouts in Codex mode, toggles Concept Upgrades & Sigilry substrates, hides locked entries, and links items to /items/:id", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });

		// 1. Meditation (6): 8 Concept Actions + 48 Concept Upgrades toggle + clickable Stone chips
		await page.goto("/skills?skill=6");
		await expect(page.getByTestId("meditation-station")).toBeVisible();
		await expect(page.locator('[data-testid^="action-card-50"]')).toHaveCount(8);

		await page.getByTestId("meditation-tab-upgrades").click();
		await expect(page.getByTestId("concept-upgrades-view")).toBeVisible();
		await expect(page.locator('[data-testid^="concept-upgrade-30"]')).toHaveCount(48);

		// Hide Locked hides AL > 1 Concept Upgrades in Codex mode
		await page.getByTestId("hide-locked-toggle").click();
		await expect(page.getByTestId("concept-upgrade-3000")).toBeVisible();
		await expect(page.getByTestId("concept-upgrade-3001")).toBeHidden();
		await page.getByTestId("hide-locked-toggle").click();
		await expect(page.getByTestId("concept-upgrade-3001")).toBeVisible();

		// 2. Summoning (8): Anchoring header + 6 Slots (Slot 1 expanded by default, locked slots 2-6 collapsed) + Expand All / Collapse All
		await page.getByTestId("skill-rail-8").click();
		await expect(page.getByTestId("summoning-station")).toBeVisible();
		await expect(page.getByTestId("summoning-anchoring-header")).toBeVisible();
		await expect(page.locator('[data-testid^="spirit-slot-"]')).toHaveCount(6);
		await expect(page.locator('[data-testid^="spirit-card-"]')).toHaveCount(8);
		await page.getByTestId("summoning-toggle-all-slots").click();
		await expect(page.locator('[data-testid^="spirit-card-"]')).toHaveCount(42);
		await page.getByTestId("summoning-toggle-all-slots").click();
		await expect(page.locator('[data-testid^="spirit-card-"]')).toHaveCount(0);

		// 3. Sigilry (10): 5 Shape cards + Paper/Stone/Bone/Essence substrate switching + 5 outcomes + Harmonization popover
		await page.getByTestId("skill-rail-10").click();
		await expect(page.getByTestId("sigilry-station")).toBeVisible();
		await expect(page.locator('[data-testid^="sigilry-shape-"]')).toHaveCount(5);
		await expect(page.getByTestId("sigilry-shape-circle")).toContainText("Scribe Paper Circle");

		// Switch substrate to Stone -> scribing actions update immediately
		await page.getByTestId("sigilry-substrate-stone").click();
		await expect(page.getByTestId("sigilry-shape-circle")).toContainText("Scribe Stone Circle");
		await expect(page.locator('[data-testid^="sigilry-outcome-901-"]')).toHaveCount(5);

		// Open Harmonization Stat Breakdown popover
		await page.getByTestId("sigilry-harm-circle").click();
		await expect(page.getByTestId("stat-breakdown-popover")).toContainText("Harmonization");
		await page.keyboard.press("Escape");

		// 4. Chronomancy (9): 4-Era Timeline + 5 Warp Actions + 9 Stabilize Actions
		await page.getByTestId("skill-rail-9").click();
		await expect(page.getByTestId("chronomancy-station")).toBeVisible();
		await expect(page.locator('[data-testid^="chrono-era-"]')).toHaveCount(4);
		await expect(page.getByTestId("chronomancy-warp-section").locator("article")).toHaveCount(5);
		await expect(
			page.getByTestId("chronomancy-stabilize-section").locator("article"),
		).toHaveCount(9);

		// Click Time Crystal item chip -> navigates to /items/881
		await page.getByTestId("chrono-crystal-805").click();
		await expect(page).toHaveURL(/\/items\/881$/);
	});

	test("overlays live save-state permanent Spirit badges, Sigilry Harmonization/Success popovers, and Chronomancy Era Stability Echo", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/skills?skill=8");

		const specializedSave = makeAt1Save({
			version: 17,
			gameVersion: "3.2.6",
			timestamp: 1765035000000,
			activeGameMode: "standard",
			unlock: { unlockedSkills: [1, 6, 8, 9, 10] },
			actionUnlock: { unlockedActions: [500, 700, 701, 704, 800, 805, 900] },
			xp: {
				actionExperience: [
					{ actionId: 500, actionLevel: 40, experience: 0 },
					{ actionId: 701, actionLevel: 100, experience: 0 },
					{ actionId: 704, actionLevel: 50, experience: 0 },
					{ actionId: 800, actionLevel: 50, experience: 0 },
					{ actionId: 900, actionLevel: 50, experience: 0 },
				],
			},
			conceptUpgrades: { upgrades: { "3000": 5, "3027": 5 } },
			spirits: { selectedSpirits: { "1": 4 }, unlockedSlotIds: [1, 2] },
			chronomancy: {
				eras: [
					{ id: 1, level: 50, stabilityPoints: 0 },
					{ id: 2, level: 51, stabilityPoints: 0 },
					{ id: 3, level: 0, stabilityPoints: 0 },
					{ id: 4, level: 0, stabilityPoints: 0 },
				],
			},
			worldEngine: { allocated: [61004, 61035, 61039] },
			inventory: { items: [[1030, 5], [1040, 2], [881, 50]] },
		});

		await page.getByTestId("open-import-dialog").first().click();
		await page.getByTestId("save-paste-input").fill(specializedSave);
		await page.getByTestId("save-import-submit").click();

		// Summoning: unslotted Glimmerfox (1) shows Permanently Active + Lv 100/100
		await expect(page.getByTestId("spirit-permanent-1")).toBeVisible();
		await expect(page.getByTestId("spirit-card-1")).toContainText("Lv 100/100");

		// Sigilry: Harmonization popover includes Concept 3027 & Success popover includes Steady Scribing
		await page.getByTestId("skill-rail-10").click();
		await page.getByTestId("sigilry-harm-circle").click();
		await expect(page.getByTestId("stat-breakdown-popover")).toContainText("Effective Value");
		await page.keyboard.press("Escape");

		await page.getByTestId("sigilry-success-circle").click();
		await expect(page.getByTestId("stat-breakdown-popover")).toContainText("Steady Scribing");
		await page.keyboard.press("Escape");

		// Click Perfect Circle Sigil outcome -> /items/1000
		await page.getByTestId("sigilry-outcome-link-1000").click();
		await expect(page).toHaveURL(/\/items\/1000$/);

		// Chronomancy: shows 101/400 Era Stability and Resonant Timeline in Echo popover
		await page.goto("/skills?skill=9");
		await expect(page.getByTestId("chronomancy-total-stability")).toContainText("101/400");
		await page.getByTestId("chronomancy-era-echo").click();
		await expect(page.getByTestId("stat-breakdown-popover")).toContainText("Resonant Timeline");
	});

	test("renders all 6 specialized stations cleanly on mobile (390×844) with zero horizontal overflow", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });

		// Meditation (6): Actions & Concept Upgrades
		await page.goto("/skills?skill=6");
		await expect(page.getByTestId("meditation-station")).toBeVisible();
		await expectNoHorizontalOverflow(page);
		await page.getByTestId("meditation-tab-upgrades").click();
		await expect(page.getByTestId("concept-upgrades-view")).toBeVisible();
		await expectNoHorizontalOverflow(page);

		// Summoning (8): Default collapsed locked slots + Expand All / Collapse All
		await page.goto("/skills?skill=8");
		await expect(page.getByTestId("summoning-station")).toBeVisible();
		await expect(page.locator('[data-testid^="spirit-card-"]')).toHaveCount(8);
		await expectNoHorizontalOverflow(page);
		await page.getByTestId("summoning-toggle-all-slots").click();
		await expect(page.locator('[data-testid^="spirit-card-"]')).toHaveCount(42);
		await expectNoHorizontalOverflow(page);
		await page.getByTestId("summoning-toggle-all-slots").click();
		await expect(page.locator('[data-testid^="spirit-card-"]')).toHaveCount(0);
		await expectNoHorizontalOverflow(page);

		// Sigilry (10): Default substrate + switching to Stone
		await page.goto("/skills?skill=10");
		await expect(page.getByTestId("sigilry-station")).toBeVisible();
		await expectNoHorizontalOverflow(page);
		await page.getByTestId("sigilry-substrate-stone").click();
		await expect(page.getByTestId("sigilry-shape-circle")).toContainText("Scribe Stone Circle");
		await expectNoHorizontalOverflow(page);

		// Chronomancy (9)
		await page.goto("/skills?skill=9");
		await expect(page.getByTestId("chronomancy-station")).toBeVisible();
		await expectNoHorizontalOverflow(page);

		// Appraisal (13): Study & Identify tabs
		await page.goto("/skills?skill=13");
		await expect(page.getByTestId("appraisal-station")).toBeVisible();
		await expectNoHorizontalOverflow(page);
		await page.getByTestId("appraisal-tab-identify").click();
		await expect(page.getByTestId("appraisal-identify-view")).toBeVisible();
		await expectNoHorizontalOverflow(page);

		// Mercantile (14): Funding & Skill Tree tabs
		await page.goto("/skills?skill=14");
		await expect(page.getByTestId("mercantile-station")).toBeVisible();
		await expectNoHorizontalOverflow(page);
		await page.getByTestId("mercantile-tab-tree").click();
		await expect(page.getByTestId("mercantile-tree-view")).toBeVisible();
		await expectNoHorizontalOverflow(page);
	});
});
