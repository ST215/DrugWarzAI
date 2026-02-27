import { test, expect } from '@playwright/test';

// Nav tab labels as they appear in the UI
const TABS = [
  { label: 'Market' },
  { label: 'Inventory' },
  { label: 'Travel' },
  { label: 'Shop' },
  { label: 'Team' },
  { label: 'Plugs' },
  { label: 'Bank' },
  { label: 'Stats' },
  { label: '?' },
];

test.describe('Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/game/');
    await page.click('#btn-new-game');
    await page.click('#mode-classic');
    await expect(page.locator('#game-content')).toBeVisible();
  });

  for (const tab of TABS) {
    test(`switch to ${tab.label} tab`, async ({ page }) => {
      // Click on the tab button in the nav
      const tabBtn = page.locator(`#game-nav .nav-btn`, { hasText: tab.label }).first();
      await tabBtn.click();

      // Wait a moment for content to update
      await page.waitForTimeout(200);

      // Game content should not be empty after switching
      const content = await page.locator('#game-content').innerHTML();
      expect(content.length).toBeGreaterThan(0);
    });
  }
});
