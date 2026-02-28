import { test, expect } from '@playwright/test';
import path from 'path';

const SCREENSHOT_DIR = path.resolve('assets/blog');
const BASE = 'http://localhost:8090';

test.describe('Screenshots for blog', () => {
  test('capture game screens', async ({ browser }) => {
    test.setTimeout(90000);
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

    // 1. Landing page
    await page.goto(`${BASE}/`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/landing.png` });

    // 2. Game start screen
    await page.goto(`${BASE}/game/`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/game-start.png` });

    // 3. Start game
    await page.click('#btn-new-game');
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/mode-select.png` });

    // Click mode card via JS
    await page.evaluate(() => {
      document.querySelector('#mode-classic')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await page.waitForTimeout(1000);

    // Verify game loaded
    await expect(page.locator('#game-content')).toBeVisible({ timeout: 5000 });

    // 4. Market view
    await page.screenshot({ path: `${SCREENSHOT_DIR}/market.png` });

    // 5. Buy some drugs
    try {
      await page.locator('#game-content button[data-action="buy"]:not([disabled])').first().click({ timeout: 2000 });
      await page.waitForTimeout(200);
      await page.locator('#game-content button[data-action="buy"]:not([disabled])').first().click({ timeout: 2000 });
      await page.waitForTimeout(200);
    } catch {}

    // Helper to switch tab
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

    // Travel to trigger potential combat
    await page.locator('#game-nav .nav-btn', { hasText: 'Travel' }).first().click();
    await page.waitForTimeout(400);
    try {
      await page.locator('button[data-action="travel"], .location-card button').first().click({ timeout: 3000 });
      await page.waitForTimeout(2000);
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after-travel.png` });
    } catch {}

    // History page
    await page.goto(`${BASE}/history/`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/history.png` });

    await context.close();
  });
});
