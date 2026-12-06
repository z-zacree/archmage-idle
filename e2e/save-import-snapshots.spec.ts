import { expect, test } from '@playwright/test';

const XOR_KEY = 'ArchmageTycoon2026xK9';

function makeAt1Save(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload).replace(/[\u0100-\uFFFF]/g, (ch) => {
    return '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0');
  });
  let xored = '';
  for (let i = 0; i < json.length; i++) {
    xored += String.fromCharCode((json.charCodeAt(i) & 0xff) ^ XOR_KEY.charCodeAt(i % XOR_KEY.length));
  }
  return 'AT1:' + Buffer.from(xored, 'binary').toString('base64');
}

test.describe('AT1 Save Import, Guardrails, Snapshots & Overview Dashboard (#15)', () => {
  test('imports AT1 saves via paste and .txt file, persists across reload, diffs snapshots, and enforces Turbo/version/corruption guardrails', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 920, height: 900 });
    await page.goto('/');

    const baselineSave = makeAt1Save({
      version: 17,
      gameVersion: '3.0.10',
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
      gameVersion: '3.0.10',
      timestamp: 1765002000000,
      activeGameMode: 'turbo',
      player: { gold: 999999 },
    });
    await page.getByTestId('save-paste-input').fill(turboSave);
    await page.getByTestId('save-import-submit').click();
    await expect(page.getByTestId('save-import-error')).toContainText(/Turbo mode/i);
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

    // Version mismatch banner appears and is dismissible
    const banner = page.getByTestId('version-mismatch-banner');
    await expect(banner).toContainText('3.1.0');
    await expect(banner).toContainText('3.0.10');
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
  });
});
