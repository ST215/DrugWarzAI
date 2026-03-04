import { test, expect } from '@playwright/test';
import path from 'path';

const SCREENSHOT_DIR = path.resolve('assets/blog');

test.describe('Screenshots for blog', () => {
  test('capture game screens', async ({ page }) => {
    test.setTimeout(90000);

    // Start game first (same flow as other working E2E tests)
    await page.goto('/game/');
    await page.click('#btn-new-game');
    await page.click('#mode-classic');
    await expect(page.locator('#game-content tbody tr').first()).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(500);

    // Market view (Half/MAX buttons visible)
    await page.screenshot({ path: `${SCREENSHOT_DIR}/market.png` });

    // Buy some drugs to populate inventory
    try {
      await page.locator('#game-content button[data-action="buy"]:not([disabled])').first().click({ timeout: 2000 });
      await page.waitForTimeout(200);
      await page.locator('#game-content button[data-action="buy"]:not([disabled])').first().click({ timeout: 2000 });
      await page.waitForTimeout(200);
    } catch {}

    // Helper to switch tab and screenshot
    const switchTab = async (label: string, filename: string) => {
      await page.locator('#game-nav .nav-btn', { hasText: label }).first().click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SCREENSHOT_DIR}/${filename}.png` });
    };

    await switchTab('Inventory', 'inventory');
    await switchTab('Travel', 'travel-map');
    await switchTab('Shop', 'shop');
    await switchTab('Team', 'team');
    await switchTab('Bank', 'finance');
    await switchTab('Stats', 'stats');

    // Travel to another city
    await page.locator('#game-nav .nav-btn', { hasText: 'Travel' }).first().click();
    await page.waitForTimeout(400);
    try {
      await page.locator('.location-card:not(.current)').first().click({ timeout: 3000 });
      await page.waitForTimeout(2000);
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after-travel.png` });
    } catch {}

    // Landing page
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/landing.png` });

    // History page
    await page.goto('/history/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/history.png` });
  });
});
