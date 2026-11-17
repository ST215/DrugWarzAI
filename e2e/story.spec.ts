import { test, expect, type Page } from '@playwright/test';
import { startGame } from './helpers';

/** True when a canvas has had something drawn on it */
const painted = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => {
  const canvas = el as HTMLCanvasElement;
  const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
  let lit = 0;
  for (let i = 0; i < data.length; i += 4 * 97) if (data[i] + data[i + 1] + data[i + 2] > 24) lit++;
  return lit > 20;
});

test.describe('Story and pictures', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/game/');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/game/');
  });

  test('the title screen draws its city', async ({ page }) => {
    await expect(page.locator('.game-title')).toBeVisible();
    await expect.poll(() => painted(page, '#backdrop')).toBe(true);
  });

  test('every run opens on an illustrated card with three ways to start', async ({ page }) => {
    await page.click('#btn-new-game');
    await page.click('#mode-classic');
    await expect(page.locator('.ev-title')).toHaveText('Day One');
    await expect(page.locator('.ev-choice')).toHaveCount(3);
    expect(await painted(page, '.ev-scene canvas')).toBe(true);
    await page.locator('.ev-choice').nth(1).click();
    await page.click('#btn-dismiss-event');
    const space = await page.evaluate(() => (window as any).__DRUGWARZ_DEBUG__.getState().inventorySize);
    expect(space).toBe(115);
  });

  test('the market shows the city you are in', async ({ page }) => {
    await startGame(page);
    await expect(page.locator('.city-name')).toHaveText('Atlanta');
    expect(await painted(page, '.city-banner canvas')).toBe(true);
  });

  test('a storyline chapter shows who it is about, and the Story tab keeps the journal', async ({ page }) => {
    await startGame(page);
    await page.evaluate(() => (window as any).__DRUGWARZ_DEBUG__.story('kid_1'));
    await expect(page.locator('.ev-kicker')).toContainText('The Kid · Chapter 1 of 5');
    await expect(page.locator('.ev-arc-who')).toHaveText('Deuce');
    await expect(page.locator('.ev-pips i.on')).toHaveCount(1);
    await page.locator('.ev-choice').nth(1).click();
    await page.click('#btn-dismiss-event');
    await expect(page.locator('#event-overlay')).not.toHaveClass(/active/);

    // A dot on the tab until you read it
    const tab = page.locator('#game-nav [data-tab="story"]');
    await expect(tab.locator('.nav-badge')).toHaveCount(1);
    await tab.click();
    await expect(page.locator('.arc-card')).toHaveCount(7);
    await expect(page.locator('.arc-card.active .arc-title')).toHaveText('The Kid');
    await expect(page.locator('.arc-card.active .arc-log li')).toHaveCount(1);
    await expect(page.locator('.arc-card.locked')).toHaveCount(6);
    await expect(tab.locator('.nav-badge')).toHaveCount(0);
  });

  test("a storyline's last chapter names its ending and leaves something behind", async ({ page }) => {
    await startGame(page);
    await page.evaluate(() => (window as any).__DRUGWARZ_DEBUG__.story('paulie_4'));
    await page.locator('.ev-choice').nth(0).click();
    await expect(page.locator('.ev-ending b')).toHaveText('Family');
    await page.click('#btn-dismiss-event');
    await page.click('#game-nav [data-tab="story"]');
    await expect(page.locator('.story-perks')).toContainText('Vinnie lends at half his usual rate');
    await page.click('#game-nav [data-tab="team"]');
    await expect(page.locator('#game-content')).toContainText('Paulie');
  });

  test('help lives under Stats now', async ({ page }) => {
    await startGame(page);
    await page.click('#game-nav [data-tab="stats"]');
    await page.click('#help-fold summary');
    await expect(page.locator('#help-fold .help-section').first()).toBeVisible();
  });
});
