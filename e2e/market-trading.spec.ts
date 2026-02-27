import { test, expect } from '@playwright/test';

test.describe('Market Trading', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/game/');
    await page.click('#btn-new-game');
    await page.click('#mode-classic');
    await expect(page.locator('#game-content tbody tr').first()).toBeVisible();
  });

  test('buy a drug and cash decreases', async ({ page }) => {
    // Get initial cash
    const initialCash = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.cash;
    });

    // Click the first enabled buy button
    const buyBtn = page.locator('#game-content button[data-action="buy"]:not([disabled])').first();
    await buyBtn.click();

    // Cash should have decreased
    const newCash = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.cash;
    });
    expect(newCash).toBeLessThan(initialCash);
  });

  test('error toast appears on insufficient funds', async ({ page }) => {
    // Give player very little cash — just enough that some buttons stay enabled
    // but not enough to actually buy
    await page.evaluate(() => {
      const debug = (window as any).__DRUGWARZ_DEBUG__;
      if (debug) {
        const state = debug.getState();
        state.cash = 1; // $1 won't buy anything
        debug.setState(state);
      }
    });

    // After setState re-renders, find a buy button.
    // With $1 cash, all buttons should be disabled since even the cheapest drug costs more.
    // Force-click the first buy button to trigger the error path.
    const buyBtn = page.locator('#game-content button[data-action="buy"]').first();
    await buyBtn.click({ force: true });

    // Toast should appear
    const toast = page.locator('#toast-container .toast');
    await expect(toast.first()).toBeVisible({ timeout: 3000 });
  });
});
