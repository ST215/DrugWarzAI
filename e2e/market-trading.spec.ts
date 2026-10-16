import { test, expect, type Page } from '@playwright/test';

const getState = (page: Page) => page.evaluate(() => (window as any).__DRUGWARZ_DEBUG__?.getState());
const patchState = (page: Page, patch: Record<string, unknown>) =>
  page.evaluate((p) => {
    const debug = (window as any).__DRUGWARZ_DEBUG__;
    const state = debug.getState();
    Object.assign(state, p);
    debug.setState(state);
  }, patch);

/** Open the trade sheet for a drug the way a player would: tap its row */
async function openTrade(page: Page, drugId: string) {
  await page.locator(`#game-content tr[data-drug="${drugId}"] .drug-name`).click();
  await expect(page.locator('.trade-sheet')).toBeVisible();
}

test.describe('Market Trading', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/game/');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/game/');
    await page.click('#btn-new-game');
    await page.click('#mode-classic');
    await expect(page.locator('#game-content tbody tr').first()).toBeVisible();
  });

  test('buying from the trade sheet spends cash and fills the stash', async ({ page }) => {
    await patchState(page, { cash: 50_000 });
    await openTrade(page, 'weed');
    await page.click('#ts-confirm');
    const state = await getState(page);
    expect(state.cash).toBeLessThan(50_000);
    expect(state.inventory.weed).toBeGreaterThan(0);
  });

  test('the sheet defaults to max affordable and presets change it', async ({ page }) => {
    await patchState(page, { cash: 100_000 });
    await openTrade(page, 'weed');
    const qty = page.locator('#ts-qty');
    const max = Number(await qty.inputValue());
    expect(max).toBeGreaterThan(1);
    await page.locator('.ts-presets [data-set]', { hasText: '½' }).click();
    expect(Number(await qty.inputValue())).toBe(Math.floor(max / 2));
    await expect(page.locator('#ts-confirm')).toHaveText(`Buy ${Math.floor(max / 2)}`);
  });

  test('selling from the sheet pays out', async ({ page }) => {
    await patchState(page, { inventory: { weed: 10 }, stockPurity: { weed: 60 } });
    const before = (await getState(page)).cash;
    await openTrade(page, 'weed');
    await expect(page.locator('#ts-confirm')).toHaveText('Sell 10');
    await page.click('#ts-confirm');
    const state = await getState(page);
    expect(state.cash).toBeGreaterThan(before);
    expect(state.inventory.weed ?? 0).toBe(0);
  });

  test('typing a quantity updates the preview', async ({ page }) => {
    await patchState(page, { cash: 500_000 });
    await openTrade(page, 'weed');
    await page.locator('#ts-qty').fill('3');
    await expect(page.locator('#ts-confirm')).toHaveText('Buy 3');
    await expect(page.locator('#ts-preview')).toContainText('Cost');
  });

  test('cancel closes the sheet without trading', async ({ page }) => {
    await patchState(page, { cash: 50_000 });
    await openTrade(page, 'weed');
    await page.click('#ts-cancel');
    await expect(page.locator('.trade-sheet')).toBeHidden();
    expect((await getState(page)).cash).toBe(50_000);
  });

  test('Lay low advances the day', async ({ page }) => {
    expect((await getState(page)).day).toBe(1);
    await page.click('#btn-stay-night');
    await expect(page.locator('#game-content tbody tr').first()).toBeVisible();
    expect((await getState(page)).day).toBe(2);
  });

  test('travel to another city changes location', async ({ page }) => {
    await page.locator('#game-nav .nav-btn[data-tab="travel"]').click();
    await page.locator('#game-content .location-card:not(.current)').first().click();
    await expect(page.locator('#game-content tbody tr').first()).toBeVisible();
    const state = await getState(page);
    expect(state.location.id).not.toBe('atlanta');
    expect(state.day).toBe(2);
  });
});
