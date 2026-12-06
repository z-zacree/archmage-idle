import { expect, test } from '@playwright/test';

test.describe('Codex Shell & Overview (#14)', () => {
  test('opens directly in Codex mode at split-screen width with collapsible sidebar and deep-linkable routes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 820, height: 900 });
    await page.goto('/');

    // Codex-first landing without save gate
    await expect(page.getByRole('heading', { name: /Arcane Observatory/i })).toBeVisible();
    await expect(page.getByTestId('codex-mode-badge')).toContainText(/Codex/i);

    // Catalog summary tiles reflect extracted v3.0.10 roster
    await expect(page.getByTestId('summary-skills')).toContainText('13');
    await expect(page.getByTestId('summary-items')).toContainText('405');
    await expect(page.getByTestId('summary-locations')).toContainText('64');
    await expect(page.getByTestId('summary-dungeons')).toContainText('15');

    // No horizontal overflow at 820px split-screen width
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);

    // Collapsible sidebar toggles cleanly
    const sidebar = page.getByTestId('app-sidebar');
    await expect(sidebar).toHaveAttribute('data-collapsed', 'false');
    await page.getByTestId('sidebar-toggle').click();
    await expect(sidebar).toHaveAttribute('data-collapsed', 'true');
    await page.getByTestId('sidebar-toggle').click();
    await expect(sidebar).toHaveAttribute('data-collapsed', 'false');

    // Scrolling content keeps sidebar and header pinned in place
    await page.getByTestId('app-scroll-container').evaluate((el) => {
      el.scrollTop = 400;
    });
    const sidebarBox = await sidebar.boundingBox();
    expect(sidebarBox?.y).toBe(0);

    // Deep-linkable route navigation across all 4 views
    await page.getByTestId('nav-skills').click();
    await expect(page).toHaveURL(/\/skills$/);
    await expect(page.getByRole('heading', { name: /Skills/i })).toBeVisible();

    const railSkillIds = await page
      .locator('[data-testid^="skill-rail-"]')
      .evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-testid')?.replace('skill-rail-', ''))));
    expect(railSkillIds).toEqual([1, 15, 3, 8, 6, 10, 5, 17, 12, 13, 9, 14, 16]);

    await page.getByTestId('nav-items').click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(page.getByRole('heading', { name: /Items/i })).toBeVisible();

    await page.getByTestId('nav-locations').click();
    await expect(page).toHaveURL(/\/locations$/);
    await expect(page.getByRole('heading', { name: /Locations/i })).toBeVisible();

    await page.getByTestId('nav-overview').click();
    await expect(page).toHaveURL(/\/$/);
  });
});
