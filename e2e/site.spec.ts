import { test, expect } from '@playwright/test';

test.describe('Website', () => {
  test('home page links to the game and loads both analytics scripts', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toContainText('DRUG');
    await expect(page.locator('a.btn-primary').first()).toHaveAttribute('href', '/game/');
    await expect(page.locator('script[data-goatcounter]')).toHaveCount(1);
    // Ours, plus the one Cloudflare Pages injects when Web Analytics is enabled on the project
    expect(await page.locator('script[data-cf-beacon]').count()).toBeGreaterThanOrEqual(1);
  });

  test('each language has its own home page with a translation note', async ({ page }) => {
    await page.goto('/de/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(page.locator('.hero-tagline')).toHaveText('Billig kaufen. Teuer verkaufen. Überleben.');
    await expect(page.locator('.translation-note')).toBeVisible();
    await expect(page.locator('a.nav-play')).toHaveAttribute('href', '/de/game/');
  });

  test('the language menu keeps you on the same page', async ({ page }) => {
    await page.goto('/history/');
    await page.locator('.lang-select summary').click();
    await page.locator('.lang-menu a[hreflang="es"]').click();
    await expect(page).toHaveURL(/\/es\/history\/$/);
    await expect(page.locator('h1')).toHaveText('La historia de Drug Wars');
  });

  test('blog lists posts and a post renders with takeaways and figures', async ({ page }) => {
    await page.goto('/blog/');
    const first = page.locator('.post-card').first();
    await expect(first).toBeVisible();
    await first.click();
    await expect(page.locator('.takeaways li').first()).toBeVisible();
    await expect(page.locator('.prose h2').first()).toBeVisible();
  });

  test('the game is translated on /fr/game/', async ({ page }) => {
    await page.goto('/fr/game/');
    await expect(page.locator('#btn-new-game')).toHaveText('Nouvelle partie');
    await page.click('#btn-new-game');
    await page.click('#mode-classic');
    await expect(page.locator('#game-nav [data-tab="market"]')).toContainText('Marché');
  });

  test('RSS and robots are served', async ({ request }) => {
    expect((await request.get('/blog/rss.xml')).ok()).toBe(true);
    expect(await (await request.get('/robots.txt')).text()).toContain('sitemap-index.xml');
  });
});
