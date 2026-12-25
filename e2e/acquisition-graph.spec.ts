import { expect, test } from "@playwright/test";
import { makeAt1Save } from "./helpers/at1";
import { expectNoHorizontalOverflow } from "./helpers/layout";

test.describe("Sigma.js Bidirectional Acquisition Graph", () => {
	test("renders full-width WebGL2 Sigma graph with game-styled source cards by default, persists Graph/List toggle across reloads, and avoids overflow across desktop, split-screen, and mobile", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/items/311"); // Major Fire Essence

		const slot = page.getByTestId("acquisition-graph-slot");
		const canvasHost = page.getByTestId("acquisition-graph-canvas");
		await expect(slot).toBeVisible();
		await expect(slot).toHaveAttribute("data-view-mode", "graph");
		await expect(canvasHost).toBeVisible({ timeout: 15000 });
		await expect(canvasHost.locator("canvas").first()).toBeVisible({ timeout: 15000 });
		await expect(page.getByTestId("acquisition-graph-nodes-layer")).toBeVisible();
		await expect(page.getByTestId("used-in-panel")).toHaveCount(0);
		await expectNoHorizontalOverflow(page);

		// Verify split-screen (840px) and mobile (390px) have zero horizontal overflow
		await page.setViewportSize({ width: 840, height: 900 });
		await expectNoHorizontalOverflow(page);

		await page.setViewportSize({ width: 390, height: 844 });
		await expectNoHorizontalOverflow(page);

		await page.setViewportSize({ width: 1280, height: 900 });

		// Toggle to List mode -> restores 7/5 split with Used In panel and persists in localStorage
		await page.getByTestId("acquisition-mode-list").click();
		await expect(slot).toHaveAttribute("data-view-mode", "list");
		await expect(page.getByTestId("used-in-panel")).toBeVisible();
		await expect(canvasHost).toHaveCount(0);

		await page.reload();
		await expect(page.getByTestId("acquisition-graph-slot")).toHaveAttribute(
			"data-view-mode",
			"list",
		);
		await expect(page.getByTestId("used-in-panel")).toBeVisible();

		// Switch back to Graph mode and confirm persistence across reload
		await page.getByTestId("acquisition-mode-graph").click();
		await expect(page.getByTestId("acquisition-graph-slot")).toHaveAttribute(
			"data-view-mode",
			"graph",
		);
		await page.reload();
		await expect(page.getByTestId("acquisition-graph-slot")).toHaveAttribute(
			"data-view-mode",
			"graph",
		);
		await expect(page.getByTestId("acquisition-graph-canvas")).toBeVisible({ timeout: 15000 });
	});

	test("keeps node text visible on hover, opens persistent detail window on single-click, expands via + / - icon buttons, toggles secondary sources, and fast-navigates on double-click", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/items/311"); // Major Fire Essence

		const canvasHost = page.getByTestId("acquisition-graph-canvas");
		const nodesLayer = page.getByTestId("acquisition-graph-nodes-layer");
		await expect(canvasHost).toBeVisible({ timeout: 15000 });
		await expect(canvasHost.locator("canvas").first()).toBeVisible({ timeout: 15000 });
		await expect(nodesLayer).toBeVisible();
		const rootCard = nodesLayer.getByTestId("graph-card-root:item:311");
		await expect(rootCard).toBeVisible({ timeout: 15000 });

		const initialCount = Number(await canvasHost.getAttribute("data-node-count"));
		expect(initialCount).toBeGreaterThan(5);

		// No plaintext [+] markers anywhere in node cards — expand controls are crisp SVG icon buttons
		await expect(nodesLayer).not.toContainText("[+]");

		// Verify all rendered node cards fit cleanly without overlapping, upstream right-aligns, downstream left-aligns, and cards scale with zoom
		const cardGeom = await nodesLayer
			.locator('[data-testid^="graph-node-"]')
			.evaluateAll((els) =>
				els.map((wrapper) => {
					const card = wrapper.querySelector('[data-testid^="graph-card-"]')!;
					const r = card.getBoundingClientRect();
					return {
						dir: wrapper.getAttribute("data-node-direction"),
						left: r.left,
						right: r.right,
						top: r.top,
						bottom: r.bottom,
						width: r.width,
					};
				}),
			);
		expect(cardGeom.length).toBe(9); // 3 grouped upstream sources + 1 target + 5 direct downstream uses
		for (let i = 0; i < cardGeom.length; i++) {
			for (let j = i + 1; j < cardGeom.length; j++) {
				const a = cardGeom[i];
				const b = cardGeom[j];
				const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
				const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
				expect(overlapX > 1 && overlapY > 1).toBe(false);
			}
		}

		// Left-side (upstream) cards are right-aligned along the exact same right edge
		const upstreamRights = cardGeom.filter((c) => c.dir === "upstream").map((c) => c.right);
		expect(upstreamRights.length).toBe(3);
		expect(Math.max(...upstreamRights) - Math.min(...upstreamRights)).toBeLessThan(1.5);

		// Right-side (downstream) cards are left-aligned along the exact same left edge
		const downstreamLefts = cardGeom.filter((c) => c.dir === "downstream").map((c) => c.left);
		expect(downstreamLefts.length).toBe(5);
		expect(Math.max(...downstreamLefts) - Math.min(...downstreamLefts)).toBeLessThan(1.5);

		// Zooming in scales node cards up proportionally; tinkering with configs preserves zoom; Fit restores full-graph scale
		const baseWidth = (await rootCard.boundingBox())!.width;
		await page.getByTestId("graph-zoom-in").click();
		await expect
			.poll(async () => (await rootCard.boundingBox())?.width ?? 0, { timeout: 3000 })
			.toBeGreaterThan(baseWidth * 1.2);
		const zoomedInWidth = (await rootCard.boundingBox())!.width;

		// Switching metric mode & stage while zoomed in must NOT reset the camera zoom
		await page.getByTestId("acquisition-metric-rate").click();
		await page.getByTestId("graph-stage-picker").click();
		await page.getByTestId("graph-stage-option-fire").click();
		const widthAfterConfig = (await rootCard.boundingBox())!.width;
		expect(Math.abs(widthAfterConfig - zoomedInWidth)).toBeLessThan(3);
		await page.getByTestId("graph-reset-overrides").click();
		await page.getByTestId("acquisition-metric-drop").click();

		await page.getByTestId("graph-fit").click();
		await expect
			.poll(async () => Math.abs(((await rootCard.boundingBox())?.width ?? 0) - baseWidth), {
				timeout: 3000,
			})
			.toBeLessThan(3);

		// Upstream >3 sources render as single source-colored group cards (Combat Drop, Scavenging, Attunement)
		const combatGroupCard = page.getByTestId("graph-card-up:grp:root:item:311:combat_drop");
		await expect(combatGroupCard).toBeVisible();
		await expect(combatGroupCard).toContainText("Combat Drop");
		await expect(combatGroupCard).toContainText("17 Locations");

		// 1. Hovering a downstream Action card keeps text visible and does NOT flicker the detail window
		const superFireNode = nodesLayer
			.locator('[data-node-direction="downstream"]')
			.filter({ hasText: "Super Fire Rune" })
			.first();
		const superFireCard = superFireNode.locator('[data-testid^="graph-card-"]');
		await superFireCard.hover();
		await expect(superFireCard).toBeVisible();
		await expect(superFireCard).toContainText("Super Fire Rune");
		await expect(page.getByTestId("acquisition-node-inspector")).toHaveCount(0);

		// 2. Single-clicking the node card selects it and maintains the persistent detail window even after moving mouse away
		await superFireCard.click();
		const inspector = page.getByTestId("acquisition-node-inspector");
		await expect(inspector).toBeVisible();
		await expect(inspector).toContainText("Super Fire Rune");
		await expect(inspector.getByTestId("acquisition-node-open-link")).toBeVisible();

		// Move mouse into the detail window -> stays visible and interactive!
		await inspector.hover();
		await expect(inspector).toBeVisible();
		await expect(canvasHost).toHaveAttribute("data-expanded-count", "0");

		// 3. Clicking the dedicated + SVG icon button expands the node rightward to Super Fire Rune Item
		const superFireExpandBtn = superFireNode.locator('[data-testid^="graph-expand-"]');
		await expect(superFireExpandBtn).toBeVisible();
		await superFireExpandBtn.click();
		await expect(canvasHost).toHaveAttribute("data-expanded-count", "1");
		const afterExpandCount = Number(await canvasHost.getAttribute("data-node-count"));
		expect(afterExpandCount).toBeGreaterThan(initialCount);

		// 4. Clicking Reset collapses back to direct 1-hop sources & uses and clears selection
		const resetBtn = page.getByTestId("graph-reset");
		await expect(resetBtn).toBeEnabled();
		await resetBtn.click();
		await expect(canvasHost).toHaveAttribute("data-expanded-count", "0");
		await expect(resetBtn).toBeDisabled();
		await expect(inspector).toHaveCount(0);

		// 5. Clicking the + icon button on a collapsed >3 source group node fans out all 7 Attunement Actions
		const actionGroupExpand = page.getByTestId(
			"graph-expand-up:grp:root:item:311:action:15",
		);
		await expect(actionGroupExpand).toBeVisible();
		await actionGroupExpand.click();
		await expect(canvasHost).toHaveAttribute("data-expanded-count", "1");
		const afterGroupCount = Number(await canvasHost.getAttribute("data-node-count"));
		expect(afterGroupCount).toBe(initialCount + 7);

		// 5b. Switch to Items / min farming rate mode -> shows expected items/min, HP/ea on Combat Drops, and ★ Best badge
		await expect(canvasHost).toHaveAttribute("data-metric-mode", "drop");
		await page.getByTestId("acquisition-metric-rate").click();
		await expect(canvasHost).toHaveAttribute("data-metric-mode", "rate");
		await expect(page.getByTestId("graph-card-up:grp:root:item:311:combat_drop")).toContainText(
			/Best .*HP\/ea/,
		);
		await expect(page.getByTestId("graph-card-up:grp:root:item:311:scavenging")).toContainText(
			/Best .*\/(m|h)/,
		);
		expect(
			await nodesLayer.locator('[data-testid^="graph-best-badge-"]').count(),
		).toBeGreaterThanOrEqual(2);

		// Expand Combat Drop group in rate mode -> cards show /kill and HP/ea metrics, and detail card shows Expected / Kill & HP / Item
		await page.getByTestId("graph-expand-up:grp:root:item:311:combat_drop").click();
		const firstCombatCard = nodesLayer
			.locator('[data-testid^="graph-card-up:loc:combat_drop:"]')
			.first();
		await expect(firstCombatCard).toContainText("/kill");
		await expect(firstCombatCard).toContainText("HP/ea");
		await firstCombatCard.click();
		await expect(page.getByTestId("acquisition-node-inspector")).toContainText("HP / Item");

		// Switch back to Drop Rate mode
		await page.getByTestId("acquisition-metric-drop").click();
		await expect(canvasHost).toHaveAttribute("data-metric-mode", "drop");

		// 5c. Simulation dropdowns: Combat Stage (beside Show secondary sources), Elixir, Cauldron, Flask, Tonic
		await page.getByTestId("acquisition-metric-rate").click();
		const attCardBefore = await page
			.getByTestId("graph-card-up:grp:root:item:311:action:15")
			.textContent();

		// Combat Stage -> Fire (boosts Fire Attunement via Elemental Synergy)
		await page.getByTestId("graph-stage-picker").click();
		await expect(page.getByTestId("graph-stage-popover")).toBeVisible();
		await page.getByTestId("graph-stage-option-fire").click();
		await expect(page.getByTestId("graph-stage-picker")).toContainText("Stage: Fire");
		const attCardAfterFire = await page
			.getByTestId("graph-card-up:grp:root:item:311:action:15")
			.textContent();
		expect(attCardAfterFire).not.toBe(attCardBefore);

		// Elixir -> Primordial Ember Elixir (871)
		await page.getByTestId("graph-elixir-picker").click();
		await expect(page.getByTestId("graph-elixir-popover")).toBeVisible();
		await page.getByTestId("graph-elixir-option-871").click();
		await expect(page.getByTestId("graph-elixir-picker")).toContainText(
			"Primordial Ember Elixir",
		);

		// Cauldron -> Lightning T6
		await page.getByTestId("active-cauldron-badge").click();
		await expect(page.getByTestId("cauldron-picker-popover")).toBeVisible();
		await page.getByTestId("cauldron-element-lightning").click();
		await page.getByTestId("cauldron-tier-6").click();
		await page.keyboard.press("Escape");
		await expect(page.getByTestId("active-cauldron-badge")).toContainText("Cauldron T6");

		// Flask -> Phoenixwrath Flask (819)
		await page.getByTestId("graph-flask-picker").click();
		await expect(page.getByTestId("graph-flask-popover")).toBeVisible();
		await page.getByTestId("graph-flask-option-819").click();
		await expect(page.getByTestId("graph-flask-picker")).toContainText("Phoenixwrath Flask");

		// Tonic -> Grandmaster Tonic (787)
		await page.getByTestId("locations-active-tonic").click();
		await expect(page.getByTestId("tonic-picker-popover")).toBeVisible();
		await page.getByTestId("tonic-option-787").click();
		await expect(page.getByTestId("locations-active-tonic")).toContainText("Grandmaster Tonic");

		// Reset all overrides cleanly in one click
		await expect(page.getByTestId("graph-reset-overrides")).toBeVisible();
		await page.getByTestId("graph-reset-overrides").click();
		await expect(page.getByTestId("graph-stage-picker")).toContainText("Stage: Neutral");
		await expect(page.getByTestId("graph-elixir-picker")).toContainText("Elixir: None");
		await expect(page.getByTestId("active-cauldron-badge")).toContainText("Cauldron: Off");
		await expect(page.getByTestId("graph-flask-picker")).toContainText("Flask: None");
		await expect(page.getByTestId("locations-active-tonic")).toContainText("Tonic: None");

		// Return to Drop Rate mode for subsequent checks
		await page.getByTestId("acquisition-metric-drop").click();
		await expect(canvasHost).toHaveAttribute("data-metric-mode", "drop");

		// 6. Toggle "Show secondary sources" -> reveals secondary sources
		await resetBtn.click();
		const beforeSecCount = Number(await canvasHost.getAttribute("data-node-count"));
		await page.getByTestId("acquisition-secondary-toggle").click();
		await expect(canvasHost).toHaveAttribute("data-secondary-revealed", "true");
		const afterSecCount = Number(await canvasHost.getAttribute("data-node-count"));
		expect(afterSecCount).toBeGreaterThan(beforeSecCount);

		// 7. Secondary-only item (Glass Shard #760) auto-reveals secondary sources with badge even when toggle is OFF
		await page.goto("/items/760");
		await expect(page.getByTestId("acquisition-secondary-only-badge")).toBeVisible({
			timeout: 15000,
		});
		await expect(page.getByTestId("acquisition-graph-canvas")).toHaveAttribute(
			"data-secondary-revealed",
			"true",
		);
		expect(
			await page
				.getByTestId("acquisition-graph-nodes-layer")
				.locator('[data-node-direction="upstream"]')
				.count(),
		).toBeGreaterThan(0);

		// 8. Double-clicking a navigable Location card (Molten Cavern on Ember Shard #1300) fast-navigates to /locations?loc=104
		await page.goto("/items/1300");
		await expect(
			page.getByTestId("acquisition-graph-canvas").locator("canvas").first(),
		).toBeVisible({ timeout: 15000 });
		const moltenCard1300 = page
			.getByTestId("acquisition-graph-nodes-layer")
			.locator('[data-testid^="graph-card-"]')
			.filter({ hasText: "Molten Cavern" })
			.first();
		await expect(moltenCard1300).toBeVisible();
		await moltenCard1300.dblclick();
		await expect(page).toHaveURL(/\/locations\?loc=104$/);
	});

	test("reflects live save-aware ownership, conquered status, and Effective Values when an AT1 save is imported", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/items/1300"); // Ember Shard

		await expect(
			page.getByTestId("acquisition-graph-canvas").locator("canvas").first(),
		).toBeVisible({ timeout: 15000 });

		const saveStr = makeAt1Save({
			version: 17,
			gameVersion: "3.2.6",
			timestamp: 1765030000000,
			activeGameMode: "standard",
			map: {
				currentLocationId: 104,
				locationProgress: [{ locationId: 104, victories: 100, conquered: true }],
			},
			inventory: {
				items: [[1300, 42]],
				totalFound: [[1300, 42]],
			},
		});

		await page.getByTestId("open-import-dialog").first().click();
		await page.getByTestId("save-paste-input").fill(saveStr);
		await page.getByTestId("save-import-submit").click();
		await expect(page.getByTestId("active-save-badge")).toBeVisible();

		// Single-click Molten Cavern card -> persistent detail window displays Conquered status from the active save
		const moltenCard = page
			.getByTestId("acquisition-graph-nodes-layer")
			.locator('[data-testid^="graph-card-"]')
			.filter({ hasText: "Molten Cavern" })
			.first();
		await moltenCard.click();

		const inspector = page.getByTestId("acquisition-node-inspector");
		await expect(inspector).toBeVisible();
		await expect(inspector).toContainText("Conquered");
	});
});
