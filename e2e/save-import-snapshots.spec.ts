import { expect, test } from '@playwright/test';
import { makeAt1Save } from './helpers/at1';

test.describe('AT1 Save Import, Guardrails, Snapshots & Overview Dashboard (#15)', () => {
  test('imports AT1 saves via paste and .txt file, persists across reload, diffs snapshots, and enforces Turbo/version/corruption guardrails', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 920, height: 900 });
    await page.goto('/');

    const baselineSave = makeAt1Save({
      version: 17,
      gameVersion: '3.2.6',
      timestamp: 1765001000000,
      activeGameMode: 'standard',
      player: { gold: 12500, guildMarks: 30 },
      unlock: { unlockedSkills: [1, 15] },
      xp: {
        actionExperience: [
          { actionId: 1, actionLevel: 25, experience: 0 },
          { actionId: 1200, actionLevel: 15, experience: 0 },
        ],
      },
      inventory: {
        items: [[556, 80, 1]],
        totalFound: [[556, 80]],
      },
      map: {
        locationProgress: [{ locationId: 1, victories: 10, conquered: true }],
      },
      quests: {
        quests: [
          [0, { questId: 0, status: 'completed' }],
          [1, { questId: 1, status: 'completed' }],
          [2, { questId: 2, status: 'completed' }],
        ],
      },
    });

    // 1. Open Save Import dialog and paste baseline AT1 save
    await page.getByTestId('open-import-dialog').first().click();
    await page.getByTestId('save-paste-input').fill(baselineSave);
    await page.getByTestId('save-import-submit').click();

    await expect(page.getByTestId('active-save-badge')).toBeVisible();
    await expect(page.getByTestId('catalog-summary-section')).toHaveCount(0);
    await expect(page.getByTestId('overview-gold')).toContainText('12,500');
    await expect(page.getByTestId('completion-total')).toBeVisible();

    // 2. Reload browser -> active save & snapshots restore from localStorage
    await page.reload();
    await expect(page.getByTestId('overview-gold')).toContainText('12,500');

    // 3. Guardrails: Corrupted text & Turbo mode rejected without wiping active save
    await page.getByTestId('open-import-dialog').first().click();
    await page.getByTestId('save-paste-input').fill('AT1:not-valid-base64!!!');
    await page.getByTestId('save-import-submit').click();
    await expect(page.getByTestId('save-import-error')).toBeVisible();

    const turboSave = makeAt1Save({
      version: 17,
      gameVersion: '3.2.6',
      timestamp: 1765002000000,
      activeGameMode: 'turbo',
      player: { gold: 999999 },
    });
    await page.getByTestId('save-paste-input').fill(turboSave);
    await page.getByTestId('save-import-submit').click();
    await expect(page.getByTestId('save-import-error')).toContainText(/Turbo mode/i);

    // Major version mismatch (v2.x or v4.x against v3.2.6) is rejected without wiping active save
    const majorMismatchSave = makeAt1Save({
      version: 17,
      gameVersion: '4.0.0',
      timestamp: 1765003000000,
      activeGameMode: 'standard',
      player: { gold: 888888 },
    });
    await page.getByTestId('save-paste-input').fill(majorMismatchSave);
    await page.getByTestId('save-import-submit').click();
    await expect(page.getByTestId('save-import-error')).toContainText(/major version/i);
    await page.getByTestId('close-import-dialog').click();
    await expect(page.getByTestId('overview-gold')).toContainText('12,500');

    // 4. Import a newer version-mismatched Standard save via .txt file upload
    const newerSave = makeAt1Save({
      version: 18,
      gameVersion: '3.1.0',
      timestamp: 1765005000000,
      activeGameMode: 'standard',
      player: { gold: 48000, guildMarks: 95 },
      unlock: { unlockedSkills: [1, 15, 3] },
      xp: {
        actionExperience: [
          { actionId: 1, actionLevel: 65, experience: 0 },
          { actionId: 2, actionLevel: 40, experience: 0 },
          { actionId: 1200, actionLevel: 35, experience: 0 },
        ],
      },
      inventory: {
        items: [
          [556, 300, 1],
          [310, 50],
        ],
        totalFound: [
          [556, 300],
          [310, 50],
        ],
      },
      map: {
        locationProgress: [
          { locationId: 1, victories: 10, conquered: true },
          { locationId: 100, victories: 25, conquered: true },
        ],
      },
    });

    await page.getByTestId('open-import-dialog').first().click();
    await page.getByTestId('save-file-input').setInputFiles({
      name: 'archmage-save.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(newerSave, 'utf8'),
    });

    // Version mismatch banner appears, warns about accuracy, and is dismissible
    const banner = page.getByTestId('version-mismatch-banner');
    await expect(banner).toContainText('3.1.0');
    await expect(banner).toContainText('3.2.6');
    await expect(banner).toContainText(/might not be accurate/i);
    await page.getByTestId('dismiss-version-banner').click();
    await expect(banner).toBeHidden();

    // 5. Overview dashboard reflects newer save AND Compare vs. Snapshot diff card shows positive deltas!
    await expect(page.getByTestId('overview-gold')).toContainText('48,000');
    await expect(page.getByTestId('snapshot-diff-card')).toBeVisible();
    await expect(page.getByTestId('diff-gold')).toContainText('+35,500');
    await expect(page.getByTestId('diff-locations')).toContainText('+1');

    // 6. Skill grid tile navigates to /skills?skill=1
    await page.getByTestId('overview-skill-1').click();
    await expect(page).toHaveURL(/\/skills\?skill=1/);
    await page.getByTestId('nav-overview').click();

    // 7. Restore baseline snapshot & Clear Active Save back to Codex mode
    await page.getByTestId('open-import-dialog').first().click();
    await page.getByTestId('snapshot-restore-btn').nth(1).click();
    await expect(page.getByTestId('overview-gold')).toContainText('12,500');

    await page.getByTestId('clear-active-save-btn').click();
    await expect(page.getByTestId('codex-mode-badge')).toContainText(/Codex/i);
    await expect(page.getByTestId('catalog-summary-section')).toBeVisible();
  });

  test('blocks new imports at 20 snapshots and lets the user delete the last save from the warning box', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 920, height: 900 });

    const seededSnapshots = Array.from({ length: 20 }, (_, i) => {
      const ts = 1765020000000 - i * 1000;
      const rawText = makeAt1Save({
        version: 17,
        gameVersion: '3.2.6',
        timestamp: ts,
        activeGameMode: 'standard',
        player: { gold: 1000 + (20 - i) * 100, guildMarks: 10 },
      });
      return {
        id: `snap_${ts}`,
        name: `Seeded Save #${20 - i}`,
        timestamp: ts,
        importedAt: ts,
        rawText,
        summary: {
          completionPercent: 1.5,
          sumSkillLevels: 13,
          conqueredLocations: 1,
          gold: 1000 + (20 - i) * 100,
          ownedDistinctItems: 0,
          totalItemUnits: 0,
          activeGameMode: 'standard',
          gameVersion: '3.2.6',
        },
      };
    });

    await page.addInitScript((state) => {
      window.localStorage.setItem('archmage-idle-companion:v1:session', JSON.stringify(state));
    }, { activeSnapshotId: seededSnapshots[0].id, snapshots: seededSnapshots });

    await page.goto('/');
    await page.getByTestId('open-import-dialog').first().click();

    // At 20/20 snapshots: warning box is visible with Delete Last Save button and submit is disabled
    const warningBox = page.getByTestId('save-import-error');
    await expect(warningBox).toBeVisible();
    await expect(warningBox).toContainText(/20-snapshot limit/i);
    await expect(page.getByTestId('save-import-submit')).toBeDisabled();
    await expect(page.getByTestId('snapshot-row')).toHaveCount(20);

    // Clicking Delete Last Save removes the oldest snapshot and re-enables importing
    await page.getByTestId('delete-last-snapshot-btn').click();
    await expect(page.getByTestId('snapshot-row')).toHaveCount(19);
    await expect(warningBox).toBeHidden();
    await expect(page.getByTestId('save-import-submit')).toBeEnabled();

    // Importing a 20th save now succeeds cleanly
    const freshSave = makeAt1Save({
      version: 17,
      gameVersion: '3.2.6',
      timestamp: 1765099000000,
      activeGameMode: 'standard',
      player: { gold: 77777, guildMarks: 25 },
    });
    await page.getByTestId('save-paste-input').fill(freshSave);
    await page.getByTestId('save-import-submit').click();
    await expect(page.getByTestId('overview-gold')).toContainText('77,777');
  });
});
