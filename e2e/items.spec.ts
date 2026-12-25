import { expect, test, type Page } from '@playwright/test';
import { makeAt1Save } from './helpers/at1';
import { expectNoHorizontalOverflow } from './helpers/layout';

async function getRenderedItemIds(page: Page): Promise<number[]> {
  return page.locator('[data-testid^="item-entry-"]').evaluateAll((els) =>
    els.map((el) => Number(el.getAttribute('data-testid')?.replace('item-entry-', ''))),
  );
}

async function getRenderedSectionIds(page: Page): Promise<string[]> {
  return page.locator('[data-testid^="items-section-"]').evaluateAll((els) =>
    els.map((el) => el.getAttribute('data-testid')?.replace('items-section-', '') ?? ''),
  );
}

const EXPECTED_CATEGORY_COUNTS: ReadonlyArray<readonly [string, string, number]> = [
  ['all', 'All', 405],
  ['materials', 'Materials', 25],
  ['market', 'Market', 63],
  ['essences', 'Essences', 9],
  ['reagents', 'Reagents', 18],
  ['documents', 'Documents', 17],
  ['runes', 'Runes', 24],
  ['tomes', 'Spell Tomes', 33],
  ['tonics', 'Tonics', 8],
  ['flasks', 'Flasks', 8],
  ['elixirs', 'Elixirs', 8],
  ['sigils', 'Sigils', 38],
  ['artifacts', 'Artifacts', 149],
  ['aspects', 'Aspects', 5],
];

test.describe('Items Directory & Item Detail with Used In Panel (#16 / #29)', () => {
  test('renders grouped 13-category directory in Codex mode, toggles Grid/List layouts, and avoids horizontal overflow at 1280px, 840px, and 390px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/items');

    await expect(page.getByRole('heading', { name: 'Items', exact: true })).toBeVisible();
    await expect(page.getByTestId('codex-mode-badge')).toContainText(/Codex/i);
    await expect(page.getByTestId('items-discovery-progress')).toHaveCount(0);

    // All 405 Catalog items are indexed, grouped by canonical 13-category order, lazy-loading in batches of 48
    await expect(page.getByTestId('items-result-count')).toHaveText('Showing 405 of 405 Items');
    await expect(page.locator('[data-testid^="item-entry-"]')).toHaveCount(48);
    await expect(page.getByTestId('items-load-more-sentinel')).toBeVisible();

    // First 48 items span Materials (25) + Market (23 of 63) in exact in-game order
    expect(await getRenderedSectionIds(page)).toEqual(['materials', 'market']);
    await expect(page.getByTestId('items-section-materials')).toContainText('Materials');
    await expect(page.getByTestId('items-section-materials')).toContainText('25');
    await expect(page.getByTestId('items-section-market')).toContainText('Market');
    await expect(page.getByTestId('items-section-market')).toContainText('63');

    // Scrolling the app container lazy-loads additional items and reveals Essences next in canonical order
    await page.getByTestId('app-scroll-container').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(page.locator('[data-testid^="item-entry-"]')).toHaveCount(96);
    expect(await getRenderedSectionIds(page)).toEqual(['materials', 'market', 'essences']);

    const results = page.getByTestId('items-results');
    const gridBtn = page.getByTestId('items-layout-grid');
    const listBtn = page.getByTestId('items-layout-list');

    // Starts in Grid layout with no horizontal overflow at desktop (1280px)
    await expect(results).toHaveAttribute('data-layout', 'grid');
    await expect(gridBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(listBtn).toHaveAttribute('aria-pressed', 'false');
    await expectNoHorizontalOverflow(page);

    // Switch to List layout at desktop (1280px)
    await listBtn.click();
    await expect(results).toHaveAttribute('data-layout', 'list');
    await expect(listBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(gridBtn).toHaveAttribute('aria-pressed', 'false');
    await expectNoHorizontalOverflow(page);

    // Resize to split-screen width (840px) and verify both List and Grid have no horizontal overflow
    await page.setViewportSize({ width: 840, height: 900 });
    await expectNoHorizontalOverflow(page);

    await gridBtn.click();
    await expect(results).toHaveAttribute('data-layout', 'grid');
    await expectNoHorizontalOverflow(page);

    // Resize to mobile (390x844) and verify /items and /items/1000 render cleanly with zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await expectNoHorizontalOverflow(page);

    await listBtn.click();
    await expect(results).toHaveAttribute('data-layout', 'list');
    await expectNoHorizontalOverflow(page);

    await page.goto('/items/1000');
    await expect(page.getByRole('heading', { name: 'Sigil of the Perfect Circle' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('composes all 14 category tabs, instant text search, status filters, and flat sorting accurately', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/items');

    const resultCount = page.getByTestId('items-result-count');
    const searchInput = page.getByTestId('items-search-input');
    const statusSelect = page.getByTestId('items-status-filter');
    const sortSelect = page.getByTestId('items-sort-select');

    // 1. All 14 category tabs display expected labels, counts, and filter results in exact in-game order
    for (const [id, label, count] of EXPECTED_CATEGORY_COUNTS) {
      const tab = page.getByTestId(`items-cat-${id}`);
      await expect(tab).toBeVisible();
      await expect(tab).toContainText(label);
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(resultCount).toHaveText(`Showing ${count} of 405 Items`);
      await expect(page.locator('[data-testid^="item-entry-"]')).toHaveCount(Math.min(count, 48));
      if (id === 'all') {
        expect((await getRenderedSectionIds(page)).length).toBeGreaterThan(0);
      } else {
        await expect(page.locator('[data-testid^="items-section-"]')).toHaveCount(0);
      }
    }

    // 2. Instant text search (name & description) composed with category tabs
    await page.getByTestId('items-cat-all').click();
    await searchInput.fill('perfect circle');
    await expect(resultCount).toHaveText('Showing 1 of 405 Items');
    await expect(page.getByTestId('item-entry-1000')).toBeVisible();

    // Description match
    await searchInput.fill('flawless line turns endlessly');
    await expect(resultCount).toHaveText('Showing 1 of 405 Items');
    await expect(page.getByTestId('item-entry-1000')).toBeVisible();

    // Category + search composition (empty in Aspects for Sigil description, 1 match for "circle")
    await page.getByTestId('items-cat-aspects').click();
    await expect(resultCount).toHaveText('Showing 0 of 405 Items');
    await expect(page.getByText('No items match the current filters.')).toBeVisible();

    await searchInput.fill('circle');
    await expect(resultCount).toHaveText('Showing 1 of 405 Items');
    await expect(page.getByTestId('item-entry-1450')).toBeVisible();

    // Reset filters returns to all 405 items
    await page.getByRole('button', { name: 'Reset filters' }).click();
    await expect(resultCount).toHaveText('Showing 405 of 405 Items');
    await expect(searchInput).toHaveValue('');

    // 3. In Codex mode (no save loaded), save-only status options are disabled and empty Legacy option is hidden
    await expect(statusSelect.locator('option[value="owned"]')).toBeDisabled();
    await expect(statusSelect.locator('option[value="unowned"]')).toBeDisabled();
    await expect(statusSelect.locator('option[value="discovered"]')).toBeDisabled();
    await expect(statusSelect.locator('option[value="undiscovered"]')).toBeDisabled();
    await expect(statusSelect.locator('option[value="legacy"]')).toHaveCount(0);
    await expect(resultCount).toHaveText('Showing 405 of 405 Items');

    // 4. Sorting: switching to Name, Owned Qty, or Sell Value under All flattens category sections
    await sortSelect.selectOption('name');
    await expect(page.locator('[data-testid^="items-section-"]')).toHaveCount(0);

    await sortSelect.selectOption('owned');
    await expect(page.locator('[data-testid^="items-section-"]')).toHaveCount(0);

    await sortSelect.selectOption('sellValue');
    await expect(page.locator('[data-testid^="items-section-"]')).toHaveCount(0);
    const topBySellValue = (await getRenderedItemIds(page)).slice(0, 3);
    expect(topBySellValue).toEqual([1029, 576, 1028]);

    // Switching back to Catalog Order restores grouped sections under All
    await sortSelect.selectOption('default');
    expect(await getRenderedSectionIds(page)).toEqual(['materials', 'market']);

    // Aspects default order vs Name order
    await page.getByTestId('items-cat-aspects').click();
    expect(await getRenderedItemIds(page)).toEqual([1450, 1451, 1452, 1453, 1454]);

    await sortSelect.selectOption('name');
    // Aspect of the Circle, Hexagon, Pentagon, Square, Triangle
    expect(await getRenderedItemIds(page)).toEqual([1450, 1454, 1453, 1452, 1451]);
  });

  test('navigates to item detail, deep-links to Sigil 1000 & Used In Aspect 1450, and renders graceful not-found for /items/999999', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });

    // 1. Clicking an item entry in /items navigates to /items/:id
    await page.goto('/items');
    await page.getByTestId('items-cat-sigils').click();
    await page.getByTestId('item-entry-1000').click();
    await expect(page).toHaveURL(/\/items\/1000$/);
    await expect(page.getByRole('heading', { name: 'Sigil of the Perfect Circle' })).toBeVisible();

    // 2. Direct deep-link to /items/1000 displays Combat & Skilling Sigil Passives and Used In panel
    await page.goto('/items/1000');
    await expect(page.getByRole('heading', { name: 'Sigil of the Perfect Circle' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const specialEffects = page.getByTestId('item-special-effects');
    await expect(specialEffects).toBeVisible();
    await expect(specialEffects).toContainText('Sigil Passives');
    await expect(specialEffects).toContainText('Combat Sigil Passive');
    await expect(specialEffects).toContainText(/Spell Damage/i);
    await expect(specialEffects).toContainText('Skilling Sigil Passive');
    await expect(specialEffects).toContainText('All Essence Gain x1.14');

    const acqSlot = page.getByTestId('acquisition-graph-slot');
    await expect(acqSlot).toBeVisible();
    await expect(acqSlot).toHaveAttribute('data-view-mode', 'graph');
    await expect(page.getByTestId('acquisition-graph-canvas')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('used-in-panel')).toHaveCount(0);

    // Switch to List mode -> reveals 7/5 split with direct sources list and Used In panel
    await page.getByTestId('acquisition-mode-list').click();
    await expect(acqSlot).toHaveAttribute('data-view-mode', 'list');
    await expect(acqSlot).toContainText('Sigilry Scribing');

    const usedInPanel = page.getByTestId('used-in-panel');
    await expect(usedInPanel).toBeVisible();
    const aspectLink = usedInPanel.getByTestId('used-in-link-aspect:1450:1000');
    await expect(aspectLink).toBeVisible();
    await expect(aspectLink).toContainText('Aspect of the Circle');

    // 3. Clicking the Used In entry navigates to /items/1450 with Aspect multiplier & forging tier
    await aspectLink.click();
    await expect(page).toHaveURL(/\/items\/1450$/);
    await expect(page.getByRole('heading', { name: 'Aspect of the Circle' })).toBeVisible();

    const aspectCard = page.getByTestId('item-special-effects');
    await expect(aspectCard).toContainText(/Aspect Combat & Barrier Multiplier/i);
    await expect(aspectCard).toContainText('Tier 1');
    await expect(aspectCard).toContainText('Shape: Circle');
    await expect(aspectCard).toContainText('×1.25');
    await expect(aspectCard).toContainText('Required Sigils (6)');
    await expect(aspectCard).toContainText('Elemental Dungeon Boss Drops (3)');
    await expectNoHorizontalOverflow(page);

    // 4. Verify Elixir (850), Flask (800), Tonic (770), Spell Tome (700) detail cards & Skill Action Used-In navigation
    await page.goto('/items/850');
    await expect(page.getByTestId('item-special-effects')).toContainText(/Elixir/i);

    await page.goto('/items/800');
    await expect(page.getByTestId('item-special-effects')).toContainText(/Flask/i);

    await page.goto('/items/770');
    await expect(page.getByTestId('item-special-effects')).toContainText(/Tonic/i);

    await page.goto('/items/700');
    await expect(page.getByTestId('item-special-effects')).toContainText(/Spell Tome/i);
    await expect(page.getByTestId('tome-skilling-bonus')).toBeVisible();

    await page.goto('/items/556');
    const actionUsedIn = page.getByTestId('used-in-panel').getByRole('link', { name: /Basic Fire Rune/i });
    await expect(actionUsedIn).toBeVisible();
    await actionUsedIn.click();
    await expect(page).toHaveURL(/\/skills\?skill=3&action=200/);

    // 5. Invalid item ID renders a graceful not-found state with back navigation
    await page.goto('/items/999999');
    const notFound = page.getByTestId('item-not-found');
    await expect(notFound).toBeVisible();
    await expect(notFound).toContainText('Item Not Found');
    await expect(notFound).toContainText('999999');

    await notFound.getByRole('link', { name: /Back to Items Codex/i }).click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(page.getByTestId('items-result-count')).toHaveText('Showing 405 of 405 Items');
  });

  test('updates discovery progress, section counts, dimmed undiscovered items, Owned Qty, and detail metadata on AT1 Standard save import', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/items');

    const standardSave = makeAt1Save({
      version: 17,
      gameVersion: '3.2.6',
      timestamp: 1765010000000,
      activeGameMode: 'standard',
      player: { gold: 25000, guildMarks: 15 },
      inventory: {
        items: [
          [1000, 4, 1], // Owned (qty 4) + Save-One locked
          [1451, 2], // Owned (qty 2)
          [1454, 9], // Owned (qty 9)
        ],
        totalFound: [
          [1000, 4],
          [1451, 2],
          [1454, 9],
          [1450, 1], // Previously discovered, currently 0 owned
        ],
      },
    });

    // Import AT1 Standard save via UI while on /items
    await page.getByTestId('open-import-dialog').first().click();
    await page.getByTestId('save-paste-input').fill(standardSave);
    await page.getByTestId('save-import-submit').click();

    // Immediately switches to Save mode, showing discovery progress strip and discovered/total section counts
    await expect(page.getByTestId('active-save-badge')).toBeVisible();
    const progressStrip = page.getByTestId('items-discovery-progress');
    await expect(progressStrip).toBeVisible();
    await expect(progressStrip).toContainText('Items Discovered');
    await expect(progressStrip).toContainText('4 / 405');
    await expect(progressStrip).toContainText('%');

    await expect(page.getByTestId('items-section-materials')).toContainText('0 / 25');
    await expect(page.getByTestId('items-section-market')).toContainText('0 / 63');

    // Undiscovered items remain named, visible, dimmed, and clickable (never masked as ?)
    const firstUndiscovered = page.locator('[data-testid^="item-entry-"][data-undiscovered="true"]').first();
    await expect(firstUndiscovered).toBeVisible();
    await expect(firstUndiscovered).not.toContainText('?');
    await expect(firstUndiscovered).toHaveAttribute('href', /^\/items\/\d+$/);

    // Owned / Unowned / Discovered / Undiscovered filters update immediately
    const resultCount = page.getByTestId('items-result-count');
    const statusSelect = page.getByTestId('items-status-filter');
    const sortSelect = page.getByTestId('items-sort-select');

    await statusSelect.selectOption('discovered');
    await expect(resultCount).toHaveText('Showing 4 of 405 Items');
    expect(await getRenderedSectionIds(page)).toEqual(['sigils', 'aspects']);
    await expect(page.getByTestId('items-section-sigils')).toContainText('1 / 38');
    await expect(page.getByTestId('items-section-aspects')).toContainText('3 / 5');
    expect(await getRenderedItemIds(page)).toEqual([1000, 1450, 1451, 1454]);

    // Owned > 0 shows Owned: N + Save-One without redundant Discovered badge
    const sigilEntry = page.getByTestId('item-entry-1000');
    await expect(sigilEntry).toContainText('Owned: 4');
    await expect(sigilEntry).not.toContainText('Discovered');
    await expect(sigilEntry).toContainText('Save-One');

    // Owned === 0 && discovered shows Owned: 0 + subtle Discovered badge
    const aspectCircleEntry = page.getByTestId('item-entry-1450');
    await expect(aspectCircleEntry).toContainText('Owned: 0');
    await expect(aspectCircleEntry).toContainText('Discovered');

    await statusSelect.selectOption('owned');
    await expect(resultCount).toHaveText('Showing 3 of 405 Items');
    expect(await getRenderedItemIds(page)).toEqual([1000, 1451, 1454]);

    await statusSelect.selectOption('unowned');
    await expect(resultCount).toHaveText('Showing 402 of 405 Items');

    await statusSelect.selectOption('undiscovered');
    await expect(resultCount).toHaveText('Showing 401 of 405 Items');

    // Compose Category (Aspects) + Owned Qty sort
    await statusSelect.selectOption('all');
    await page.getByTestId('items-cat-aspects').click();
    await sortSelect.selectOption('owned');
    // 1454 (9), 1451 (2), then 0-owned in ID order: 1450, 1452, 1453
    expect(await getRenderedItemIds(page)).toEqual([1454, 1451, 1450, 1452, 1453]);

    // Compose Category (Aspects) + Discovered + Search ("circle")
    await statusSelect.selectOption('discovered');
    await page.getByTestId('items-search-input').fill('circle');
    await expect(resultCount).toHaveText('Showing 1 of 405 Items');
    await expect(page.getByTestId('item-entry-1450')).toBeVisible();

    // Navigate to /items/1450 -> shows Owned: 0, Discovered, and Sigil 1000 progress 4/1
    await page.getByTestId('item-entry-1450').click();
    await expect(page).toHaveURL(/\/items\/1450$/);
    await expect(page.getByText('Owned: 0')).toBeVisible();
    await expect(page.getByText('Discovered', { exact: true })).toBeVisible();
    await expect(page.getByTestId('item-special-effects')).toContainText('4/1');

    // Navigate to /items/1000 via Required Sigils link -> shows Owned: 4, Save-One, without redundant Discovered badge
    await page.getByTestId('item-special-effects').getByRole('link', { name: /Sigil of the Perfect Circle/i }).click();
    await expect(page).toHaveURL(/\/items\/1000$/);
    await expect(page.getByText('Owned: 4')).toBeVisible();
    await expect(page.getByText('Discovered', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Save-One', { exact: true })).toBeVisible();

    // Clearing active save updates /items/1000 back to Codex mode immediately, and re-importing updates it immediately
    await page.getByTestId('clear-active-save-btn').click();
    await expect(page.getByTestId('codex-mode-badge')).toBeVisible();
    await expect(page.getByText('Owned: 4')).toBeHidden();

    const updatedSave = makeAt1Save({
      version: 17,
      gameVersion: '3.2.6',
      timestamp: 1765010060000,
      activeGameMode: 'standard',
      inventory: {
        items: [[1000, 12]],
        totalFound: [[1000, 12]],
      },
    });
    await page.getByTestId('open-import-dialog').first().click();
    await page.getByTestId('save-paste-input').fill(updatedSave);
    await page.getByTestId('save-import-submit').click();

    await expect(page.getByText('Owned: 12')).toBeVisible();
    await expect(page.getByText('Discovered', { exact: true })).toHaveCount(0);
  });
});
