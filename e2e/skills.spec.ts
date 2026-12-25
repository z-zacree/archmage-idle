import { expect, test } from "@playwright/test";
import { makeAt1Save } from "./helpers/at1";
import { expectNoHorizontalOverflow } from "./helpers/layout";

test.describe("Bonus Engine, Stat Breakdown Popovers & Core Card-Grid Skills View (#18, #26)", () => {
	test("renders 13-skill rail, collapsible milestones, Hide Locked toggle, category pills, deep-links, Codex popovers, and structured Item rows without a save", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1024, height: 900 });
		await page.goto("/skills");

		// 13-skill rail has all 13 skills
		await expect(page.locator('[data-testid^="skill-rail-"]')).toHaveCount(13);

		// Default skill is Research (1) with collapsible milestones starting collapsed
		await expect(page.getByTestId("skill-rail-1")).toHaveAttribute("data-active", "true");
		const milestonesToggle = page.getByTestId("milestones-toggle");
		await expect(milestonesToggle).toBeVisible();
		await expect(milestonesToggle).toHaveAttribute("aria-expanded", "false");
		await expect(page.locator('[data-testid^="milestone-"]')).toHaveCount(0);

		// Expand milestones -> all 10 (Lv 10 -> 100) appear, then collapse again cleanly
		await milestonesToggle.click();
		await expect(milestonesToggle).toHaveAttribute("aria-expanded", "true");
		await expect(page.locator('[data-testid^="milestone-"]')).toHaveCount(10);
		await milestonesToggle.click();
		await expect(milestonesToggle).toHaveAttribute("aria-expanded", "false");
		await expect(page.locator('[data-testid^="milestone-"]')).toHaveCount(0);

		await expect(page.getByTestId("field-research-summary")).toBeVisible();

		// Hide Locked toggle is OFF by default -> both locked skills (e.g. Mercantile 14 with unlock cost) & locked actions visible
		const hideLockedBtn = page.getByTestId("hide-locked-toggle");
		const hideLockedSwitch = hideLockedBtn.getByRole("switch");
		await expect(hideLockedBtn).not.toHaveAttribute("aria-checked", /.+/);
		await expect(hideLockedSwitch).not.toBeChecked();
		await expect(page.getByTestId("skill-rail-14")).toBeVisible();
		await expect(page.getByTestId("skill-rail-14")).toHaveAttribute("data-locked", "true");
		await expect(page.getByTestId("skill-rail-14")).toContainText("50M");
		await expect(page.getByTestId("skill-rail-9")).toContainText("24M");
		await expect(page.getByTestId("skill-rail-16")).toContainText("230M");
		await expect(page.getByTestId("action-card-1")).toBeVisible();
		await expect(page.getByTestId("action-card-12")).toBeVisible();
		await expect(page.getByTestId("action-card-12")).toHaveAttribute("data-locked", "true");

		// Toggle Hide Locked ON -> locked skills AND locked actions are hidden cleanly
		await hideLockedBtn.click();
		await expect(hideLockedSwitch).toBeChecked();
		await expect(page.getByTestId("skill-rail-14")).toBeHidden();
		await expect(page.getByTestId("action-card-1")).toBeVisible();
		await expect(page.getByTestId("action-card-12")).toBeHidden();
		await hideLockedBtn.click();
		await expect(page.getByTestId("skill-rail-14")).toBeVisible();
		await expect(page.getByTestId("action-card-12")).toBeVisible();

		// Open Stat Breakdown popover in Codex mode -> shows Base Value
		await page.getByTestId("stat-time-1").click();
		const popover = page.getByTestId("stat-breakdown-popover");
		await expect(popover).toBeVisible();
		await expect(popover).toContainText("Action Time");
		await expect(popover).toContainText("2s");
		await expect(popover).toContainText(/Codex mode/i);
		await page.keyboard.press("Escape");
		await expect(popover).toBeHidden();

		// Interactive Elixir & Cauldron pickers work in Codex mode across skills and update stats live
		await expect(page.getByTestId("active-elixir-badge")).toContainText("Elixir: None");
		await expect(page.getByTestId("active-cauldron-badge")).toContainText("Cauldron: Off");
		const baseXpText = await page.getByTestId("stat-xp-1").textContent();

		await page.getByTestId("active-elixir-badge").click();
		await page.getByTestId("elixir-option-862").click(); // Greater Wisp Elixir (x1.25 XP)
		await expect(page.getByTestId("active-elixir-badge")).toContainText("Greater Wisp Elixir");

		await page.getByTestId("active-cauldron-badge").click();
		await page.getByTestId("cauldron-element-fire").click();
		await page.getByTestId("cauldron-tier-6").click();
		await page.getByTestId("cauldron-hearth-toggle").click();
		await page.getByTestId("cauldron-crucible-toggle").click();
		await expect(page.getByTestId("active-cauldron-badge")).toContainText("Cauldron T6");
		await page.keyboard.press("Escape");

		const boostedXpText = await page.getByTestId("stat-xp-1").textContent();
		expect(boostedXpText).not.toBe(baseXpText);

		// Cauldron persists globally on specialized skills (e.g. Scavenging) while Elixir stays per-skill
		await page.getByTestId("skill-rail-12").click();
		await expect(page.getByTestId("active-cauldron-badge")).toContainText("Cauldron T6");
		await expect(page.getByTestId("active-elixir-badge")).toContainText("Elixir: None");

		// Reset Cauldron and return to Research to reset Research Elixir
		await page.getByTestId("active-cauldron-badge").click();
		await page.getByTestId("cauldron-reset-btn").click();
		await page.keyboard.press("Escape");
		await expect(page.getByTestId("active-cauldron-badge")).toContainText("Cauldron: Off");

		await page.getByTestId("skill-rail-1").click();
		await page.getByTestId("active-elixir-badge").click();
		await page.getByTestId("elixir-reset-btn").click();
		await page.keyboard.press("Escape");
		await expect(page.getByTestId("stat-xp-1")).toHaveText(baseXpText ?? "");

		// Switch to Runecraft (3) -> URL updates, category pills filter Tomes vs Fire
		await page.getByTestId("skill-rail-3").click();
		await expect(page).toHaveURL(/\/skills\?skill=3/);
		await expect(page.getByTestId("category-pill-tomes")).toBeVisible();
		await page.getByTestId("category-pill-tomes").click();
		await expect(page.getByTestId("action-card-200")).toBeHidden();
		await expect(page.getByTestId("action-card-1031")).toBeVisible();

		// Deep-link directly to /skills?skill=5&action=410 (Alchemy -> Pale Marrow Flask)
		await page.goto("/skills?skill=5&action=410");
		await expect(page.getByTestId("skill-rail-5")).toHaveAttribute("data-active", "true");
		await expect(page.getByTestId("category-pill-potions")).toHaveText("Flasks");
		const paleMarrowCard = page.getByTestId("action-card-410");
		await expect(paleMarrowCard).toBeVisible();
		await expect(page.getByTestId("stat-success-410")).toContainText("20%");

		// Alchemy selectable reagents are collapsed by default behind a single expandable row
		const reagentsToggle = page.getByTestId("reagents-toggle-410");
		await expect(reagentsToggle).toBeVisible();
		await expect(reagentsToggle).toHaveAttribute("aria-expanded", "false");
		await expect(paleMarrowCard.getByTestId("item-chip-371")).toHaveCount(0);
		await reagentsToggle.click();
		await expect(reagentsToggle).toHaveAttribute("aria-expanded", "true");
		await expect(paleMarrowCard.getByTestId("item-chip-371")).toBeVisible();
		await reagentsToggle.click();
		await expect(reagentsToggle).toHaveAttribute("aria-expanded", "false");
		await expect(paleMarrowCard.getByTestId("item-chip-371")).toHaveCount(0);

		// Switch to Attunement (15) & Academy (17)
		await page.getByTestId("skill-rail-15").click();
		await expect(page.getByTestId("attunement-mana-summary")).toBeVisible();
		await expect(page.getByTestId("stat-mana-1200")).toContainText("7");

		await page.getByTestId("skill-rail-17").click();
		await expect(page.getByTestId("action-card-1414")).toBeVisible();
		await expect(page.getByTestId("stat-wizxp-1414")).toBeVisible();

		// Clicking a specialized station skill (e.g. Chronomancy 9) renders unlock requirements & collapsible 10 milestones
		await page.getByTestId("skill-rail-9").click();
		await expect(page.getByTestId("skill-unlock-requirements")).toContainText("24M");
		await expect(page.getByTestId("skill-unlock-requirements")).toContainText(
			"Requires Appraisal",
		);
		await expect(page.getByTestId("skill-unlock-requirements")).toContainText("Guild Rank 3+");
		await expect(page.getByTestId("chronomancy-station")).toBeVisible();
		await expect(page.getByTestId("milestones-toggle")).toHaveAttribute(
			"aria-expanded",
			"false",
		);
		await expect(page.locator('[data-testid^="milestone-"]')).toHaveCount(0);
		await page.getByTestId("milestones-toggle").click();
		await expect(page.locator('[data-testid^="milestone-"]')).toHaveCount(10);

		// Clicking a structured item row on Research navigates to /items/:id
		await page.getByTestId("skill-rail-1").click();
		await page.getByTestId("action-card-1").getByTestId("item-chip-556").click();
		await expect(page).toHaveURL(/\/items\/556/);
	});

	test("overlays live Effective Values, itemized Kobalte Stat Breakdown popovers, and owned item counts on structured rows when a save is imported", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1024, height: 900 });
		await page.goto("/skills?skill=1");

		const richSave = makeAt1Save({
			version: 17,
			gameVersion: "3.2.6",
			timestamp: 1765010000000,
			activeGameMode: "standard",
			player: { gold: 250000, guildMarks: 120 },
			unlock: { unlockedSkills: [1, 3, 5, 15, 17] },
			actionUnlock: { unlockedActions: [1, 2, 200, 205, 210, 410, 621, 1200, 1220, 1240, 1414] },
			xp: {
				actionExperience: [
					{ actionId: 1, actionLevel: 50, experience: 0 },
					{ actionId: 200, actionLevel: 30, experience: 0 },
					{ actionId: 205, actionLevel: 30, experience: 0 },
					{ actionId: 210, actionLevel: 30, experience: 0 },
					{ actionId: 621, actionLevel: 30, experience: 0 },
					{ actionId: 1200, actionLevel: 40, experience: 0 },
					{ actionId: 1220, actionLevel: 40, experience: 0 },
					{ actionId: 1240, actionLevel: 40, experience: 0 },
					{ actionId: 410, actionLevel: 25, experience: 0 },
				],
			},
			shop: {
				fieldResearchPurchased: true,
			},
			research: {
				fieldResearchSpendRate: 10,
			},
			conceptUpgrades: {
				upgrades: {
					"3000": 4, // +20% Research XP
				},
			},
			guildShop: {
				purchases: {
					"6": 2, // +10% additive Global XP
				},
			},
			mercantile: {
				purchasedNodes: {
					"7": 4, // +10% Alchemy Success
				},
			},
			cauldron: {
				unlocked: true,
				burningEnabled: true,
				hearthUnlocked: true,
				crucibleUnlocked: true,
				hearthEnabled: true,
				crucibleEnabled: true,
				currentElement: "fire",
				currentTier: 5, // x3.0 Global XP
			},
			elixirs: {
				selectedElixirs: { "1": 866 }, // Elder Scholar Elixir: x1.25 yield
			},
			inventory: {
				items: [
					[556, 420], // Field Notes
					[562, 150], // Field Research stock
					[866, 30], // Elder Scholar Elixir
					[882, 25], // Warp Tokens
				],
				totalFound: [
					[556, 420],
					[562, 150],
					[866, 30],
					[882, 25],
				],
			},
			iap: {
				purchasedPacks: [100], // VIP 1 -> x6 Field Research boost
			},
		});

		// Import save via Save Import dialog
		await page.getByTestId("open-import-dialog").first().click();
		await page.getByTestId("save-paste-input").fill(richSave);
		await page.getByTestId("save-import-submit").click();

		// Active Elixir, Cauldron, and Field Research live summaries appear
		await expect(page.getByTestId("active-elixir-badge")).toContainText("Elder Scholar");
		await expect(page.getByTestId("active-cauldron-badge")).toContainText("Cauldron T6");
		await expect(page.getByTestId("field-research-summary")).toContainText("×6.00");

		// Simulate unowned Primordial Ember Elixir & toggle Cauldron Off, verify live stat updates, then Reset to save defaults
		const defaultTimeText = await page.getByTestId("stat-time-1").textContent();
		const defaultXpText = await page.getByTestId("stat-xp-1").textContent();
		await page.getByTestId("active-elixir-badge").click();
		await page.getByTestId("elixir-option-871").click(); // Primordial Ember Elixir (0 owned)
		await expect(page.getByTestId("active-elixir-badge")).toContainText(
			"Primordial Ember Elixir",
		);
		await expect(page.getByTestId("active-elixir-badge")).toContainText("(0 owned)");
		await expect(page.getByTestId("stat-time-1")).not.toHaveText(defaultTimeText ?? "");

		await page.getByTestId("active-cauldron-badge").click();
		await page.getByTestId("cauldron-active-toggle").click();
		await page.keyboard.press("Escape");
		await expect(page.getByTestId("active-cauldron-badge")).toContainText("Cauldron: Off");
		await expect(page.getByTestId("stat-xp-1")).not.toHaveText(defaultXpText ?? "");

		await page.getByTestId("active-elixir-badge").click();
		await page.getByTestId("elixir-reset-btn").click();
		await page.keyboard.press("Escape");
		await page.getByTestId("active-cauldron-badge").click();
		await page.getByTestId("cauldron-reset-btn").click();
		await page.keyboard.press("Escape");
		await expect(page.getByTestId("active-elixir-badge")).toContainText("Elder Scholar");
		await expect(page.getByTestId("active-cauldron-badge")).toContainText("Cauldron T6");
		await expect(page.getByTestId("stat-xp-1")).toHaveText(defaultXpText ?? "");

		// Owned quantity shows on structured Item row inside Study Basics card
		await expect(
			page.getByTestId("action-card-1").getByTestId("item-chip-owned-556"),
		).toHaveText("Owned: 420");

		// Open XP Stat Breakdown popover on Study Basics -> verify Base, itemized factors, Combined, Effective Total
		await page.getByTestId("stat-xp-1").click();
		const xpPopover = page.getByTestId("stat-breakdown-popover");
		await expect(xpPopover).toBeVisible();
		await expect(xpPopover).toContainText("Base");
		await expect(xpPopover).toContainText("Cauldron T6 Fire");
		await expect(xpPopover).toContainText("Guild Shop");
		await expect(xpPopover).toContainText("Studious Mind");
		await expect(xpPopover).toContainText("Combined");
		await expect(xpPopover).toContainText("Effective Value");
		await page.keyboard.press("Escape");

		// Open Output Stat Breakdown popover -> verify AL 50 (+50%) + Elder Scholar Elixir (×1.25 yield)
		await page.getByTestId("stat-output-1").click();
		const outPopover = page.getByTestId("stat-breakdown-popover");
		await expect(outPopover).toBeVisible();
		await expect(outPopover).toContainText("Action Lv 50 Bonus");
		await expect(outPopover).toContainText("Elder Scholar Elixir");
		await expect(outPopover).toContainText("×1.25");
		await page.keyboard.press("Escape");

		// Check Alchemy (5) live Brew Success Rate breakdown includes Mercantile Licensed Distilleries
		await page.getByTestId("skill-rail-5").click();
		await page.getByTestId("stat-success-410").click();
		const srPopover = page.getByTestId("stat-breakdown-popover");
		await expect(srPopover).toBeVisible();
		await expect(srPopover).toContainText("Licensed Distilleries");
		await page.keyboard.press("Escape");

		// Check Attunement (15) Mana reduction breakdown at AL 40 (-20% mana cost: 7 -> 5.6)
		// and elemental Action Level progress bar colors (Fire/Ice/Lightning)
		await page.getByTestId("skill-rail-15").click();
		await expect(page.getByTestId("action-progress-bar-1200")).toHaveCSS(
			"background-color",
			"rgb(239, 83, 80)",
		);
		await expect(page.getByTestId("action-progress-bar-1220")).toHaveCSS(
			"background-color",
			"rgb(56, 189, 248)",
		);
		await expect(page.getByTestId("action-progress-bar-1240")).toHaveCSS(
			"background-color",
			"rgb(250, 204, 21)",
		);
		await expect(page.getByTestId("stat-mana-1200")).toContainText("5.6");
		await page.getByTestId("stat-mana-1200").click();
		const manaPopover = page.getByTestId("stat-breakdown-popover");
		await expect(manaPopover).toBeVisible();
		await expect(manaPopover).toContainText("Action Lv 40 Bonus");
		await expect(manaPopover).toContainText("-20%");
		await page.keyboard.press("Escape");

		// Check Runecraft (3) elemental Action Level progress bar colors (runes + elemental spell tomes)
		await page.getByTestId("skill-rail-3").click();
		await expect(page.getByTestId("action-progress-bar-200")).toHaveCSS(
			"background-color",
			"rgb(239, 83, 80)",
		);
		await expect(page.getByTestId("action-progress-bar-205")).toHaveCSS(
			"background-color",
			"rgb(56, 189, 248)",
		);
		await expect(page.getByTestId("action-progress-bar-210")).toHaveCSS(
			"background-color",
			"rgb(250, 204, 21)",
		);
		await page.getByTestId("category-pill-tomes").click();
		await expect(page.getByTestId("action-progress-bar-621")).toHaveCSS(
			"background-color",
			"rgb(56, 189, 248)",
		);
	});

	test("renders searchable SkillRail dropdown, collapsible milestones, and zero horizontal overflow on mobile (390x844)", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto("/skills");

		// Desktop left rail is hidden; mobile searchable dropdown trigger is visible
		await expect(page.getByTestId("skills-rail")).toBeHidden();
		const trigger = page.getByTestId("skill-rail-dropdown-trigger");
		await expect(trigger).toBeVisible();
		await expect(trigger).toContainText("Research");
		await expect(trigger).toHaveAttribute("aria-expanded", "false");
		await expectNoHorizontalOverflow(page);

		// Open dropdown, filter by "Alch", select Alchemy (5), verify auto-close & skill switch
		await trigger.click();
		await expect(trigger).toHaveAttribute("aria-expanded", "true");
		const searchInput = page.getByTestId("skill-rail-dropdown-search");
		await expect(searchInput).toBeVisible();
		await expect(page.getByTestId("skill-rail-dropdown-list")).toBeVisible();

		await searchInput.fill("Alch");
		await expect(page.getByTestId("skill-rail-option-5")).toBeVisible();
		await expect(page.getByTestId("skill-rail-option-1")).toHaveCount(0);

		await page.getByTestId("skill-rail-option-5").click();
		await expect(page).toHaveURL(/\/skills\?skill=5/);
		await expect(page.getByTestId("skill-rail-dropdown-list")).toHaveCount(0);
		await expect(trigger).toHaveAttribute("aria-expanded", "false");
		await expect(trigger).toContainText("Alchemy");

		// Expand milestones on mobile and verify zero horizontal overflow
		const milestonesToggle = page.getByTestId("milestones-toggle");
		await expect(milestonesToggle).toHaveAttribute("aria-expanded", "false");
		await milestonesToggle.click();
		await expect(milestonesToggle).toHaveAttribute("aria-expanded", "true");
		await expect(page.locator('[data-testid^="milestone-"]')).toHaveCount(10);
		await expectNoHorizontalOverflow(page);
	});
});
