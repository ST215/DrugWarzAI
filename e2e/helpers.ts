import { expect, type Page } from '@playwright/test';

/**
 * Start a run the way a player does: New Game, pick a mode, then answer the
 * opening card ("Day One") that every run begins with.
 */
export async function startGame(page: Page, mode: 'classic' | 'endless' = 'classic', opening = 2): Promise<void> {
  await page.click('#btn-new-game');
  await page.click(`#mode-${mode}`);
  await expect(page.locator('#event-overlay.active .ev-choice').first()).toBeVisible();
  await page.locator('.ev-choice').nth(opening).click();
  await page.click('#btn-dismiss-event');
  await expect(page.locator('#event-overlay')).not.toHaveClass(/active/);
  await expect(page.locator('#game-content tbody tr').first()).toBeVisible();
}
