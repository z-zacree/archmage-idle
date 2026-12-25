import { expect, test } from "@playwright/test";
import { makeAt1Save } from "./helpers/at1";
import { expectNoHorizontalOverflow } from "./helpers/layout";

test.describe("Responsive Top Navigation Shell, Mobile Bottom Nav & Overview (#25)", () => {
	test("renders slim top nav without left sidebar at desktop and split-view widths and deep-links all 4 views", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 820, height: 900 });
		await page.goto("/");

		// No left sidebar or collapse toggle
		await expect(page.getByTestId("app-sidebar")).toHaveCount(0);
		await expect(page.getByTestId("sidebar-toggle")).toHaveCount(0);

		// Slim top header + desktop nav visible; mobile bottom nav hidden
		const header = page.getByTestId("app-header");
		await expect(header).toBeVisible();
		await expect(page.getByTestId("desktop-nav")).toBeVisible();
		await expect(page.getByTestId("mobile-bottom-nav")).toBeHidden();

		// Codex-first landing without save gate
		await expect(page.getByRole("heading", { name: /Arcane Observatory/i })).toBeVisible();
		await expect(page.getByTestId("codex-mode-badge")).toContainText(/Codex/i);

		// Catalog summary tiles reflect extracted v3.2.6 roster in Codex mode
		await expect(page.getByTestId("summary-skills")).toContainText("13");
		await expect(page.getByTestId("summary-items")).toContainText("405");
		await expect(page.getByTestId("summary-locations")).toContainText("64");
		await expect(page.getByTestId("summary-dungeons")).toContainText("15");

		// No horizontal overflow at split-view (820px) and wide desktop (1280px)
		await expectNoHorizontalOverflow(page);
		await page.setViewportSize({ width: 1280, height: 900 });
		await expectNoHorizontalOverflow(page);
		await page.setViewportSize({ width: 820, height: 900 });

		// Scrolling keeps slim top header pinned at y = 0
		await page.getByTestId("app-scroll-container").evaluate((el) => {
			el.scrollTop = 400;
		});
		const headerBox = await header.boundingBox();
		expect(headerBox?.y).toBe(0);

		// Deep-linkable route navigation across all 4 views
		await page.getByTestId("nav-skills").click();
		await expect(page).toHaveURL(/\/skills$/);
		await expect(page.getByRole("heading", { name: /Skills/i })).toBeVisible();

		const railSkillIds = await page
			.locator('[data-testid^="skill-rail-"]')
			.evaluateAll((els) =>
				els.map((el) => Number(el.getAttribute("data-testid")?.replace("skill-rail-", ""))),
			);
		expect(railSkillIds).toEqual([1, 15, 3, 8, 6, 10, 5, 17, 12, 13, 9, 14, 16]);

		await page.getByTestId("nav-items").click();
		await expect(page).toHaveURL(/\/items$/);
		await expect(page.getByRole("heading", { name: /Items/i })).toBeVisible();

		await page.getByTestId("nav-locations").click();
		await expect(page).toHaveURL(/\/locations$/);
		await expect(page.getByRole("heading", { name: /Locations/i })).toBeVisible();

		await page.getByTestId("nav-overview").click();
		await expect(page).toHaveURL(/\/$/);
	});

	test("uses a single-line top bar with one compact save button and fixed bottom tab bar on mobile (390x844)", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto("/");

		await expect(page.getByTestId("app-sidebar")).toHaveCount(0);
		await expect(page.getByTestId("desktop-nav")).toBeHidden();
		await expect(page.getByTestId("open-import-dialog")).toBeHidden();
		await expect(page.getByTestId("clear-active-save-btn")).toHaveCount(0);

		// Single compact Save/Codex button on single-line header + fixed bottom tab bar
		const header = page.getByTestId("app-header");
		const headerBox = await header.boundingBox();
		expect(headerBox?.height).toBeLessThanOrEqual(60);

		const mobileSaveBtn = page.getByTestId("mobile-save-btn");
		await expect(mobileSaveBtn).toBeVisible();
		await expect(mobileSaveBtn).toContainText(/Import Save/i);

		const bottomNav = page.getByTestId("mobile-bottom-nav");
		await expect(bottomNav).toBeVisible();
		await expectNoHorizontalOverflow(page);

		// Bottom tab navigation across routes
		await page.getByTestId("mobile-nav-skills").click();
		await expect(page).toHaveURL(/\/skills$/);
		await expectNoHorizontalOverflow(page);

		await page.getByTestId("mobile-nav-items").click();
		await expect(page).toHaveURL(/\/items$/);
		await expectNoHorizontalOverflow(page);

		await page.getByTestId("mobile-nav-locations").click();
		await expect(page).toHaveURL(/\/locations$/);
		await expectNoHorizontalOverflow(page);

		await page.getByTestId("mobile-nav-overview").click();
		await expect(page).toHaveURL(/\/$/);

		// Import a Standard save via mobile Save button -> Catalog summary tiles hide, Save badge updates, return to Codex via dialog
		const sampleSave = makeAt1Save({
			version: 17,
			gameVersion: "3.1.0",
			timestamp: 1765090000000,
			activeGameMode: "standard",
			player: { gold: 42000, guildMarks: 15 },
			unlock: { unlockedSkills: [1, 15] },
		});

		await expect(page.getByTestId("catalog-summary-section")).toBeVisible();
		await mobileSaveBtn.click();
		await expectNoHorizontalOverflow(page);

		await page.getByTestId("save-paste-input").fill(sampleSave);
		await page.getByTestId("save-import-submit").click();

		// Catalog summary tiles hide in save mode; version mismatch banner and Overview dashboard fit mobile
		await expect(page.getByTestId("catalog-summary-section")).toHaveCount(0);
		await expect(page.getByTestId("overview-gold")).toContainText("42,000");
		await expect(page.getByTestId("version-mismatch-banner")).toBeVisible();
		await expect(mobileSaveBtn).toContainText(/Save · \d+\.\d%/);
		await expectNoHorizontalOverflow(page);

		// Return to Codex Mode from SaveImportDialog on mobile
		await mobileSaveBtn.click();
		await page.getByTestId("dialog-clear-active-save-btn").click();
		await expect(page.getByTestId("catalog-summary-section")).toBeVisible();
		await expect(mobileSaveBtn).toContainText(/Load Save/i);
		await expectNoHorizontalOverflow(page);
	});
});
