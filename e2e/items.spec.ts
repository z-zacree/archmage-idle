import { expect, test, type Page } from '@playwright/test';
import { makeAt1Save } from './helpers/at1';

async function expectNoHorizontalOverflow(page: Page) {
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasOverflow).toBe(false);
}

async function getRenderedItemIds(page: Page): Promise<number[]> {
  return page.locator('[data-testid^="item-entry-"]').evaluateAll((els) =>
    els.map((el) => Number(el.getAttribute('data-testid')?.replace('item-entry-', ''))),
  );
}

const EXPECTED_CATEGORY_COUNTS: ReadonlyArray<readonly [string, string, number]> = [
  ['all', 'All', 405],
  ['materials', 'Materials', 34],
  ['reagents', 'Reagents', 18],
  ['documents', 'Documents', 17],
  ['runes', 'Runes', 24],
  ['tomes', 'Tomes', 33],
  ['alchemy', 'Alchemy', 24],
  ['sigils', 'Sigils', 38],
  ['aspects', 'Aspects', 5],
  ['artifacts', 'Artifacts', 149],
  ['market', 'Market', 63],
];

test.describe('Items Directory & Item Detail with Used In Panel (#16)', () => {
  test('renders all 405 items in Codex mode, toggles Grid/List layouts, and avoids horizontal overflow at 1280px and 840px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/items');

    await expect(page.getByRole('heading', { name: /Items Codex/i })).toBeVisible();
    await expect(page.getByTestId('codex-mode-badge')).toContainText(/Codex/i);

    // All 405 Catalog items are indexed, and the grid lazy-loads in batches of 48
    await expect(page.getByTestId('items-result-count')).toHaveText('Showing 405 of 405 Items');
    await expect(page.locator('[data-testid^="item-entry-"]')).toHaveCount(48);
    await expect(page.getByTestId('items-load-more-sentinel')).toBeVisible();

    // Scrolling the app container lazy-loads additional items automatically
    await page.getByTestId('app-scroll-container').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(page.locator('[data-testid^="item-entry-"]')).toHaveCount(96);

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
  });

  test('composes all 11 category tabs, instant text search, status filters, and sorting accurately', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/items');

    const resultCount = page.getByTestId('items-result-count');
    const searchInput = page.getByTestId('items-search-input');
    const statusSelect = page.getByTestId('items-status-filter');
    const sortSelect = page.getByTestId('items-sort-select');

    // 1. All 11 category tabs display expected labels, counts, and filter results
    for (const [id, label, count] of EXPECTED_CATEGORY_COUNTS) {
      const tab = page.getByTestId(`items-cat-${id}`);
      await expect(tab).toBeVisible();
      await expect(tab).toContainText(label);
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(resultCount).toHaveText(`Showing ${count} of 405 Items`);
      await expect(page.locator('[data-testid^="item-entry-"]')).toHaveCount(Math.min(count, 48));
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

    // 3. Ownership / Discovery / Legacy status filters in Codex mode (no save loaded)
    await statusSelect.selectOption('owned');
    await expect(resultCount).toHaveText('Showing 0 of 405 Items');
    await expect(page.getByText(/Import an AT1: save export/i)).toBeVisible();

    await statusSelect.selectOption('discovered');
    await expect(resultCount).toHaveText('Showing 0 of 405 Items');

    await statusSelect.selectOption('unowned');
    await expect(resultCount).toHaveText('Showing 405 of 405 Items');

    await statusSelect.selectOption('undiscovered');
    await expect(resultCount).toHaveText('Showing 405 of 405 Items');

    await statusSelect.selectOption('legacy');
    await expect(resultCount).toHaveText('Showing 0 of 405 Items');

    await statusSelect.selectOption('all');
    await expect(resultCount).toHaveText('Showing 405 of 405 Items');

    // 4. Sorting: Default (Catalog Order), Name (A-Z), Sell Value (desc)
    await page.getByTestId('items-cat-aspects').click();
    expect(await getRenderedItemIds(page)).toEqual([1450, 1451, 1452, 1453, 1454]);

    await sortSelect.selectOption('name');
    // Aspect of the Circle, Hexagon, Pentagon, Square, Triangle
    expect(await getRenderedItemIds(page)).toEqual([1450, 1454, 1453, 1452, 1451]);

    await page.getByTestId('items-cat-all').click();
    await sortSelect.selectOption('sellValue');
    const topBySellValue = (await getRenderedItemIds(page)).slice(0, 3);
    expect(topBySellValue).toEqual([1029, 576, 1028]);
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

    // 4. Verify Elixir (850), Potion (800), Tonic (770), Spell Tome (700) detail cards & Skill Action Used-In navigation
    await page.goto('/items/850');
    await expect(page.getByTestId('item-special-effects')).toContainText(/Elixir/i);

    await page.goto('/items/800');
    await expect(page.getByTestId('item-special-effects')).toContainText(/Potion/i);

    await page.goto('/items/770');
    await expect(page.getByTestId('item-special-effects')).toContainText(/Tonic/i);

    await page.goto('/items/700');
    await expect(page.getByTestId('item-special-effects')).toContainText(/Spell Tome/i);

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

  test('updates Owned Qty, Owned/Discovered filters, Owned sort, and item detail metadata immediately on AT1 Standard save import', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/items');

    const standardSave = makeAt1Save({
      version: 17,
      gameVersion: '3.0.10',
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

    // Immediately switches to Save mode and renders Owned Qty + Discovered/Save-One badges
    await expect(page.getByTestId('active-save-badge')).toBeVisible();

    // Owned / Unowned / Discovered / Undiscovered filters update immediately
    const resultCount = page.getByTestId('items-result-count');
    const statusSelect = page.getByTestId('items-status-filter');
    const sortSelect = page.getByTestId('items-sort-select');

    await statusSelect.selectOption('discovered');
    await expect(resultCount).toHaveText('Showing 4 of 405 Items');
    expect(await getRenderedItemIds(page)).toEqual([1000, 1450, 1451, 1454]);

    const sigilEntry = page.getByTestId('item-entry-1000');
    await expect(sigilEntry).toContainText('Owned: 4');
    await expect(sigilEntry).toContainText('Discovered');
    await expect(sigilEntry).toContainText('Save-One');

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

    // Navigate to /items/1000 via Required Sigils link -> shows Owned: 4, Discovered, Save-One
    await page.getByTestId('item-special-effects').getByRole('link', { name: /Sigil of the Perfect Circle/i }).click();
    await expect(page).toHaveURL(/\/items\/1000$/);
    await expect(page.getByText('Owned: 4')).toBeVisible();
    await expect(page.getByText('Discovered', { exact: true })).toBeVisible();
    await expect(page.getByText('Save-One', { exact: true })).toBeVisible();

    // Clearing active save updates /items/1000 back to Codex mode immediately, and re-importing updates it immediately
    await page.getByTestId('clear-active-save-btn').click();
    await expect(page.getByTestId('codex-mode-badge')).toBeVisible();
    await expect(page.getByText('Owned: 4')).toBeHidden();

    const updatedSave = makeAt1Save({
      version: 17,
      gameVersion: '3.0.10',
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
    await expect(page.getByText('Discovered', { exact: true })).toBeVisible();
  });
});
