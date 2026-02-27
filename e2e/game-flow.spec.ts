import { test, expect } from '@playwright/test';

test.describe('Game Flow', () => {
  test('start new classic game and see market tab with prices', async ({ page }) => {
    await page.goto('/game/');

    // Title screen should show New Game button
    await expect(page.locator('#btn-new-game')).toBeVisible();
    await page.click('#btn-new-game');

    // Mode selection screen — click the Classic card
    await expect(page.locator('#mode-classic')).toBeVisible();
    await page.click('#mode-classic');

    // Should be in game with market tab showing drug rows
    await expect(page.locator('#game-content tbody tr').first()).toBeVisible();
    const rows = page.locator('#game-content tbody tr');
    await expect(rows).toHaveCount(12);
  });

  test('save and continue preserves game state', async ({ page }) => {
    await page.goto('/game/');
    await page.click('#btn-new-game');
    await page.click('#mode-classic');

    // Wait for the game to be loaded
    await expect(page.locator('#game-content')).toBeVisible();

    // Get the current day via debug hook
    const day = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.day;
    });
    expect(day).toBe(1);

    // Reload the page
    await page.reload();

    // Should see Continue button on title screen
    await expect(page.locator('#btn-continue')).toBeVisible();
    await page.click('#btn-continue');

    // Should still be day 1 in the game
    await expect(page.locator('#game-content')).toBeVisible();
    const dayAfter = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.day;
    });
    expect(dayAfter).toBe(1);
  });

  test('debug hook can modify game state', async ({ page }) => {
    await page.goto('/game/');
    await page.click('#btn-new-game');
    await page.click('#mode-classic');

    await expect(page.locator('#game-content')).toBeVisible();

    // Use debug hook to modify state
    await page.evaluate(() => {
      const debug = (window as any).__DRUGWARZ_DEBUG__;
      if (debug) {
        const state = debug.getState();
        state.cash = 999999;
        debug.setState(state);
      }
    });

    const cash = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.cash;
    });
    expect(cash).toBe(999999);

    // HUD should show updated cash
    await expect(page.locator('#game-hud')).toContainText('999,999');
  });
});
