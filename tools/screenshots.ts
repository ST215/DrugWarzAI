// Capture real screenshots of the game for the homepage and blog.
//
//   bun run dev            # in another terminal (serves http://localhost:8080)
//   bun run screenshots    # writes src/assets/shots/* and src/content/blog/images/v0-7/*
//
// Plays the actual game engine in the page to reach each moment (a few days
// in, a story card, a fight…) rather than faking the UI.
import { chromium, type Page, type Browser } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE_URL || 'http://localhost:8080';
const HOME = join(ROOT, 'src/assets/shots');
const BLOG = join(ROOT, 'src/content/blog/images/v0-7');
mkdirSync(HOME, { recursive: true });
mkdirSync(BLOG, { recursive: true });

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const LAPTOP = { viewport: { width: 1200, height: 820 }, deviceScaleFactor: 2 };

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

async function open(browser: Browser, device: object, motion: 'reduce' | 'no-preference' = 'reduce'): Promise<Page> {
  const ctx = await browser.newContext({ ...device, reducedMotion: motion });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('  page error:', e.message));
  await page.goto(`${BASE}/game/`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // Toasts are transient; keep them out of the pictures
  await page.addStyleTag({ content: '#toast-container { display: none !important; } .game-hud { position: static !important; }' });
  return page;
}

async function newGame(page: Page, mode: 'classic' | 'endless' = 'endless', pace = 'street'): Promise<void> {
  await page.click('#btn-new-game');
  await page.click(`[data-pace="${pace}"]`);
  await page.click(`#mode-${mode}`);
  await page.waitForSelector('#game-content tbody tr');
  await wait(400);
}

/** Play `days` days in the engine: sensible trades, cautious answers, fights to the end */
async function simulate(page: Page, days: number, opts: { cash?: number; usaOnly?: boolean } = {}): Promise<void> {
  await page.evaluate(async ({ days, opts }) => {
    const g: any = await import(String('/js/game.js'));
    const data: any = await import(String('/js/data.js'));
    const D = (window as any).__DRUGWARZ_DEBUG__;
    const s = D.getState();
    if (opts.cash) s.cash = opts.cash;
    const cities = data.LOCATIONS.filter((l: any) => !opts.usaOnly || l.region === 'usa');
    for (let d = 0; d < days && !s.gameOver; d++) {
      for (const id of Object.keys(s.inventory)) {
        const before = s.cash;
        const r = g.sellDrug(s, id, s.inventory[id]);
        if (r.success) g.logFeed(s, r.message, 'trade', 'good', [`+${g.shortMoney(s.cash - before)}`]);
      }
      const best = data.DRUGS.map((dr: any) => ({ id: dr.id, z: g.getPriceSignal(dr.id, s.prices[dr.id]) })).sort((a: any, b: any) => a.z - b.z)[0];
      const qty = Math.min(g.getInventorySpace(s), Math.floor((s.cash * 0.6) / s.prices[best.id]));
      if (qty > 0) {
        const before = s.cash;
        const r = g.buyDrug(s, best.id, qty);
        if (r.success) g.logFeed(s, r.message, 'trade', 'info', [`-${g.shortMoney(before - s.cash)}`]);
      }
      if (s.debt > 0 && s.cash > s.debt * 1.5) g.payDebt(s, s.debt);
      const options = cities.filter((l: any) => l.id !== s.location.id && (l.travelCost || 0) < s.cash * 0.2);
      const r = g.travel(s, options[Math.floor(Math.random() * options.length)].id);
      const queue = [...(r.events || [])];
      while (queue.length) {
        const e = queue.shift();
        if (e.choices?.length) { const o = g.resolveEventChoice(s, e, e.defaultChoice ?? 0); if (o.events) queue.push(...o.events); }
      }
      for (let n = 0; s.combat && n < 40; n++) g.combatAction(s, s.health < 45 ? 'surrender' : 'fight');
      s.combat = null;
      if (s.health < 50) s.health = 80;
    }
    s.pendingEvents = [];
    s.feedSeen = Math.max(0, s.eventsLog.length - 4);
    D.setState(s);
  }, { days, opts });
  await page.evaluate(() => document.querySelector('[data-tab="market"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await wait(500);
}

async function patch(page: Page, fn: string, arg: unknown = null): Promise<void> {
  await page.evaluate(async ({ fn, arg }) => {
    const g: any = await import(String('/js/game.js'));
    const data: any = await import(String('/js/data.js'));
    const D = (window as any).__DRUGWARZ_DEBUG__;
    const s = D.getState();
    // eslint-disable-next-line no-new-func
    await new Function('s', 'g', 'data', 'arg', fn)(s, g, data, arg);
    D.setState(s);
  }, { fn, arg });
  await wait(300);
}

async function tab(page: Page, id: string): Promise<void> {
  await page.click(`#game-nav [data-tab="${id}"]`);
  await wait(450);
}

async function story(page: Page, id: string): Promise<void> {
  await page.evaluate((id) => (window as any).__DRUGWARZ_DEBUG__.story(id), id);
  await page.waitForSelector('#event-overlay.active .ev-choice');
  await wait(700);
}

async function shot(page: Page, file: string, selector?: string): Promise<void> {
  if (selector) await page.locator(selector).first().screenshot({ path: file });
  else await page.screenshot({ path: file });
  console.log('  ✓', file.replace(ROOT + '/', ''));
}

async function main() {
  const browser = await chromium.launch();

  console.log('Desktop: market with the feed docked');
  {
    const page = await open(browser, DESKTOP);
    await newGame(page, 'endless', 'street');
    await simulate(page, 18, { cash: 40_000 });
    await shot(page, join(HOME, 'hero-desktop.png'));
    await shot(page, join(BLOG, 'desktop-feed.png'));
    await page.context().close();
  }

  console.log('Phone: day one, story cards, outcome, feed');
  {
    const page = await open(browser, PHONE);
    await page.click('#btn-new-game');
    await wait(400);
    await shot(page, join(BLOG, 'pace-picker.png'));
    await page.click('[data-pace="street"]');
    await page.click('#mode-endless');
    await page.waitForSelector('#game-content tbody tr');
    await wait(500);
    await shot(page, join(HOME, 'step-debt.png'));

    await story(page, 'too_good');
    await shot(page, join(HOME, 'hero-phone.png'));
    await shot(page, join(BLOG, 'story-card.png'));
    await page.locator('.ev-choice').nth(1).click();
    await wait(700);
    await shot(page, join(BLOG, 'outcome-card.png'));
    await page.click('#btn-dismiss-event');
    await wait(500);

    await simulate(page, 10, { cash: 60_000, usaOnly: true });
    await story(page, 'rival_truce');
    await shot(page, join(HOME, 'step-story.png'));

    // Pick the bold option and keep the outcome
    await page.locator('.ev-choice').nth(1).click();
    await wait(700);
    await page.click('#btn-dismiss-event');
    await wait(500);

    await page.click('#hud-feed');
    await wait(800);
    await shot(page, join(BLOG, 'feed-sheet.png'));
    await page.click('#feed-close');
    await wait(500);
    await page.context().close();
  }

  console.log('Phone: a pile of events with skip');
  {
    const page = await open(browser, PHONE);
    await newGame(page, 'endless', 'warzone');
    await simulate(page, 4, { cash: 30_000, usaOnly: true });
    let captured = { digest: false, skip: false };
    for (let i = 0; i < 25 && !(captured.digest && captured.skip); i++) {
      await tab(page, 'travel');
      const cards = page.locator('.location-card:not(.current)');
      await cards.nth(Math.floor(Math.random() * Math.min(6, await cards.count()))).click();
      await wait(1800);
      for (let guard = 0; guard < 12; guard++) {
        if (!(await page.locator('#event-overlay.active').count())) break;
        if (!captured.digest && await page.locator('.ev-digest').count()) { await shot(page, join(BLOG, 'morning-report.png')); captured.digest = true; }
        if (!captured.skip && await page.locator('.ev-choice').count() && await page.locator('#btn-skip-rest').count()) { await shot(page, join(BLOG, 'skip-rest.png')); captured.skip = true; }
        if (await page.locator('#combat-fight').count()) { await page.click('#combat-surrender'); await wait(1500); continue; }
        const choice = page.locator('.ev-choice:not([disabled])');
        if (await choice.count()) { await choice.last().click(); await wait(600); continue; }
        if (await page.locator('#btn-dismiss-event').count()) { await page.click('#btn-dismiss-event'); await wait(500); continue; }
        break;
      }
    }
    await page.context().close();
  }

  console.log('Fights and plug odds');
  {
    const page = await open(browser, PHONE);
    await newGame(page, 'endless', 'street');
    await patch(page, `
      const plug = data.NPC_DEALERS[0];
      s.location = data.LOCATIONS.find(l => l.id === plug.location);
      s.dealers[plug.id].status = 'hostile';
      s.cash = 25000; s.debt = 0; s.loan = null;
    `);
    await tab(page, 'plugs');
    await page.click('[data-dealer-confront]');
    await wait(700);
    await shot(page, join(BLOG, 'plug-odds.png'));
    await page.click('#confirm-no');
    await wait(500);
    await page.context().close();

    const desk = await open(browser, LAPTOP);
    await newGame(desk, 'endless', 'street');
    await patch(desk, `s.cash = 9000; s.weapon = data.WEAPONS.find(w => w.id === 'bat'); s.armor = 10;`);
    await story(desk, 'night_robbery');
    await desk.locator('.ev-choice').first().click();
    await wait(700);
    await desk.click('#btn-dismiss-event');
    await wait(700);
    await desk.click('#combat-fight');
    await wait(450);
    await shot(desk, join(BLOG, 'fight.png'), '.event-modal');
    await desk.context().close();
  }

  console.log('Bank: lenders and security');
  {
    const page = await open(browser, LAPTOP);
    await newGame(page, 'endless', 'street');
    await patch(page, `
      s.cash = 64000000; s.debt = 0; s.loan = null;
      s.lenderRep = { vinnie: 2, kessler: 1 };
      g.borrowLoan(s, 20000000, 'meridian');
      s.day = 140; s.loan.borrowedDay = 136; s.loan.dueDay = 150;
      s.security = 2;
    `);
    await tab(page, 'finance');
    await shot(page, join(HOME, 'step-empire.png'), '.lenders-card');
    await shot(page, join(BLOG, 'lenders.png'), '.lenders-card');
    await shot(page, join(BLOG, 'security.png'), '.security-card');
    await page.context().close();
  }

  console.log('Market and travel');
  {
    const page = await open(browser, LAPTOP);
    await newGame(page, 'endless', 'street');
    await simulate(page, 8, { cash: 30_000, usaOnly: true });
    await shot(page, join(HOME, 'step-market.png'), '#game-content');
    await page.context().close();

    const live = await open(browser, LAPTOP, 'no-preference');
    await newGame(live, 'endless', 'street');
    await patch(live, `s.cash = 50000;`);
    await tab(live, 'travel');
    await live.locator('.location-card', { hasText: 'Bangkok' }).first().click();
    await wait(780);
    await shot(live, join(BLOG, 'travel.png'), '.event-modal');
    await live.context().close();
  }

  await browser.close();
}

main().catch(e => { console.error(e); process.exit(1); });
