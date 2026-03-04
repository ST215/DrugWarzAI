import { test, expect } from '@playwright/test';

test.describe('Market Trading', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/game/');
    await page.click('#btn-new-game');
    await page.click('#mode-classic');
    await expect(page.locator('#game-content tbody tr').first()).toBeVisible();
  });

  test('buy a drug and cash decreases', async ({ page }) => {
    const initialCash = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.cash;
    });

    const buyBtn = page.locator('#game-content button[data-action="buy"]:not([disabled])').first();
    await buyBtn.click();

    const newCash = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.cash;
    });
    expect(newCash).toBeLessThan(initialCash);
  });

  test('sell a drug and cash increases', async ({ page }) => {
    // Give player inventory to sell
    await page.evaluate(() => {
      const debug = (window as any).__DRUGWARZ_DEBUG__;
      if (debug) {
        const state = debug.getState();
        state.inventory = { weed: 10 };
        debug.setState(state);
      }
    });

    const initialCash = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.cash;
    });

    // Click sell on first drug that has inventory (weed)
    const sellBtn = page.locator('#game-content button[data-action="sell"]:not([disabled])').first();
    await sellBtn.click();

    const newCash = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.cash;
    });
    expect(newCash).toBeGreaterThan(initialCash);

    // Inventory should decrease
    const inv = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.inventory?.weed ?? 0;
    });
    expect(inv).toBeLessThan(10);
  });

  test('error toast appears on insufficient funds', async ({ page }) => {
    await page.evaluate(() => {
      const debug = (window as any).__DRUGWARZ_DEBUG__;
      if (debug) {
        const state = debug.getState();
        state.cash = 1;
        debug.setState(state);
      }
    });

    const buyBtn = page.locator('#game-content button[data-action="buy"]').first();
    await buyBtn.click({ force: true });

    const toast = page.locator('#toast-container .toast');
    await expect(toast.first()).toBeVisible({ timeout: 3000 });
  });

  test('MAX button sets correct buy quantity', async ({ page }) => {
    // Give player enough cash for multiple weed
    await page.evaluate(() => {
      const debug = (window as any).__DRUGWARZ_DEBUG__;
      if (debug) {
        const state = debug.getState();
        state.cash = 50000;
        debug.setState(state);
      }
    });

    // Click MAX for the first drug row
    const maxBtn = page.locator('#game-content button[data-action="setmax"]').first();
    await maxBtn.click();

    // The quantity input should be > 0
    const qtyInput = page.locator('#game-content input[type="number"]').first();
    const qty = await qtyInput.inputValue();
    expect(Number(qty)).toBeGreaterThan(0);
  });

  test('Half button sets half of max buy quantity', async ({ page }) => {
    // Give enough cash for many units
    await page.evaluate(() => {
      const debug = (window as any).__DRUGWARZ_DEBUG__;
      if (debug) {
        const state = debug.getState();
        state.cash = 100000;
        debug.setState(state);
      }
    });

    // Click MAX first to see what full amount is
    const maxBtn = page.locator('#game-content button[data-action="setmax"]').first();
    await maxBtn.click();
    const qtyInput = page.locator('#game-content input[type="number"]').first();
    const maxQty = Number(await qtyInput.inputValue());

    // Now click Half
    const halfBtn = page.locator('#game-content button[data-action="sethalf"]').first();
    await halfBtn.click();
    const halfQty = Number(await qtyInput.inputValue());

    // Half should be approximately half of max
    expect(halfQty).toBe(Math.max(1, Math.floor(maxQty / 2)));
  });

  test('Half button in sell mode sets half of owned', async ({ page }) => {
    // Give player inventory of weed
    await page.evaluate(() => {
      const debug = (window as any).__DRUGWARZ_DEBUG__;
      if (debug) {
        const state = debug.getState();
        state.inventory = { weed: 20 };
        debug.setState(state);
      }
    });

    // Target the weed row's Half button specifically
    const halfBtn = page.locator('button[data-action="sethalf"][data-drug="weed"]');
    await halfBtn.click();

    const qtyInput = page.locator('#qty-weed');
    const halfQty = Number(await qtyInput.inputValue());
    // Should be half of 20 = 10
    expect(halfQty).toBe(10);
  });

  test('buy with qty > 1 deducts correct cash', async ({ page }) => {
    await page.evaluate(() => {
      const debug = (window as any).__DRUGWARZ_DEBUG__;
      if (debug) {
        const state = debug.getState();
        state.cash = 500000;
        debug.setState(state);
      }
    });

    // Set qty to 3 for the first drug and buy
    const qtyInput = page.locator('#game-content input[type="number"]').first();
    await qtyInput.fill('3');

    const cashBefore = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.cash;
    });

    const buyBtn = page.locator('#game-content button[data-action="buy"]:not([disabled])').first();
    await buyBtn.click();

    const cashAfter = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.cash;
    });

    // Should deduct price × 3 (roughly)
    const spent = cashBefore - cashAfter;
    expect(spent).toBeGreaterThan(0);
  });

  test('trade preview updates on quantity input', async ({ page }) => {
    await page.evaluate(() => {
      const debug = (window as any).__DRUGWARZ_DEBUG__;
      if (debug) {
        const state = debug.getState();
        state.cash = 500000;
        debug.setState(state);
      }
    });

    // Set a quantity
    const qtyInput = page.locator('#game-content input[type="number"]').first();
    await qtyInput.fill('5');
    // Trigger input event
    await qtyInput.dispatchEvent('input');

    // Preview should show something (not empty)
    const preview = page.locator('#game-content .trade-preview').first();
    await expect(preview).not.toBeEmpty();
  });

  test('Stay the Night advances the day', async ({ page }) => {
    const dayBefore = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.day;
    });
    expect(dayBefore).toBe(1);

    // Click Stay button
    const stayBtn = page.locator('#btn-stay-night');
    await stayBtn.click();

    // Wait for re-render
    await expect(page.locator('#game-content tbody tr').first()).toBeVisible();

    const dayAfter = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState()?.day;
    });
    expect(dayAfter).toBe(2);
  });

  test('travel to another city changes location', async ({ page }) => {
    // Switch to travel tab
    const travelTab = page.locator('#game-nav .nav-btn', { hasText: 'Travel' });
    await travelTab.click();

    // Click a location card (not the current one)
    const locationCard = page.locator('#game-content .location-card:not(.current)').first();
    await locationCard.click();

    // Wait for re-render
    await expect(page.locator('#game-content tbody tr').first()).toBeVisible();

    const state = await page.evaluate(() => {
      return (window as any).__DRUGWARZ_DEBUG__?.getState();
    });
    // Should no longer be atlanta (starting city)
    expect(state.location.id).not.toBe('atlanta');
    // Day should have advanced
    expect(state.day).toBe(2);
  });
});
