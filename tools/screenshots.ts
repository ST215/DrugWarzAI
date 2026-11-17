// Capture real screenshots of the game for the homepage and blog.
//
//   bun run dev            # in another terminal (serves http://localhost:8080)
//   bun run screenshots    # writes src/assets/shots/* and src/content/blog/images/v0-8/*
//
// Plays the actual game engine in the page to reach each moment (a few days
// in, a story card, a fight…) rather than faking the UI.
import { chromium, type Page, type Browser } from '@playwright/test';
import { mkdirSync, mkdtempSync, cpSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE_URL || 'http://localhost:8080';
// Shots are taken into a temp folder and copied into src/ at the very end:
// the dev server reloads the page whenever a file under src/ changes, which
// would throw away the game being photographed.
const DEST = { home: join(ROOT, 'src/assets/shots'), blog: join(ROOT, 'src/content/blog/images/v0-8') };
const TMP = mkdtempSync(join(tmpdir(), 'drugwarz-shots-'));
const HOME = join(TMP, 'home');
const BLOG = join(TMP, 'blog');
mkdirSync(HOME, { recursive: true });
mkdirSync(BLOG, { recursive: true });

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const LAPTOP = { viewport: { width: 1200, height: 820 }, deviceScaleFactor: 2 };

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

async function open(browser: Browser, device: object, motion: 'reduce' | 'no-preference' = 'reduce'): Promise<Page> {
  const ctx = await browser.newContext({ ...device, reducedMotion: motion });
  // Taking pictures shouldn't count as visits
  await ctx.route(/cloudflareinsights|goatcounter|gc\.zgo\.at/, r => r.abort());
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
  // Every run opens on the "Day One" card; answer it and carry on
  await page.waitForSelector('#event-overlay.active .ev-choice');
  await page.locator('.ev-choice').nth(0).click();
  await wait(700);
  await page.click('#btn-dismiss-event');
  await page.waitForSelector('#game-content tbody tr');
  await wait(500);
}

/** Land in a particular city (answering whatever the night throws up with the cautious option) */
async function flyTo(page: Page, cityId: string, extra = ''): Promise<void> {
  await patch(page, `
    if (s.location.id !== arg.cityId) {
      s.cash = Math.max(s.cash, 20000);
      const r = g.travel(s, arg.cityId);
      const queue = [...(r.events || [])];
      while (queue.length) { const e = queue.shift(); if (e.choices?.length) { const o = g.resolveEventChoice(s, e, e.defaultChoice ?? 0); if (o.events) queue.push(...o.events); } }
    }
    s.combat = null; s.pendingEvents = []; s.health = Math.max(s.health, 80);
    ${extra}
    s.feedSeen = Math.max(0, s.eventsLog.length - 3);
  `, { cityId });
  await tab(page, 'market');
}

/** Play storyline chapters in the engine: [storylet id, choice index] pairs, a few days apart */
async function playChapters(page: Page, steps: [string, number][], fresh = false): Promise<void> {
  await patch(page, `
    // fresh: forget whatever storylines the warm-up days happened to start
    if (${fresh}) { s.director.arcs = {}; s.director.flags = {}; s.teammates = s.teammates.filter(t => !t.loyal); }
    for (const [id, choice] of arg) {
      const ev = g.fireStorylet(s, id, undefined, true);
      if (ev) g.resolveEventChoice(s, ev, choice);
      s.combat = null; s.health = 100; s.gameOver = false;
      s.day += 3;
    }
    s.pendingEvents = [];
    s.storySeen = 0;
  `, steps);
}

/** A grid of illustrations (story scenes or city skylines) rendered straight from scenes.ts */
async function gallery(page: Page, kind: 'scenes' | 'cities', ids: string[], cols: number, cellHeight: number, file: string): Promise<void> {
  await page.evaluate(async ({ kind, ids, cols, cellHeight }) => {
    const m: any = await import(String('/js/scenes.js'));
    const data: any = await import(String('/js/data.js'));
    document.body.innerHTML = `<div id="g" style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px;padding:8px;background:#05060a"></div>`;
    const g = document.getElementById('g')!;
    for (const id of ids) {
      const cell = document.createElement('div');
      const name = kind === 'cities' ? data.LOCATIONS.find((l: any) => l.id === id)?.name : '';
      cell.style.cssText = 'position:relative;border-radius:10px;overflow:hidden';
      cell.innerHTML = `<canvas style="display:block;width:100%;height:${cellHeight}px"></canvas>${name ? `<span style="position:absolute;left:10px;bottom:6px;font:400 22px 'Bebas Neue',sans-serif;letter-spacing:.05em;color:#fff;text-shadow:0 1px 8px #000">${name}</span>` : ''}`;
      g.appendChild(cell);
      const canvas = cell.querySelector('canvas')!;
      if (kind === 'cities') m.mountCity(canvas, id, { heat: id === 'nyc' ? 90 : 0 });
      else m.mountScene(canvas, id, { city: 'tijuana' });
    }
  }, { kind, ids, cols, cellHeight });
  await wait(1600);
  await shot(page, file, '#g');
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
  console.log('  ✓', file.replace(TMP + '/', ''));
}

async function main() {
  const browser = await chromium.launch();

  console.log('Title screen');
  {
    const page = await open(browser, DESKTOP, 'no-preference');
    await wait(2400);
    await shot(page, join(BLOG, 'title.png'));
    await page.context().close();
    const phone = await open(browser, PHONE, 'no-preference');
    await wait(2400);
    await shot(phone, join(BLOG, 'title-phone.png'));
    await phone.context().close();
  }

  console.log('Desktop: market under the skyline, feed docked');
  {
    const page = await open(browser, DESKTOP);
    await newGame(page, 'endless', 'street');
    await simulate(page, 18, { cash: 40_000 });
    await flyTo(page, 'miami', 's.heat = 30;');
    await shot(page, join(HOME, 'hero-desktop.png'));
    await shot(page, join(BLOG, 'market-desktop.png'));
    await page.context().close();
  }

  console.log('Phone: day one, a storyline chapter, its ending');
  {
    const page = await open(browser, PHONE);
    await page.click('#btn-new-game');
    await page.click('[data-pace="street"]');
    await page.click('#mode-endless');
    await page.waitForSelector('#event-overlay.active .ev-choice');
    await wait(900);
    await shot(page, join(BLOG, 'prologue.png'));
    await page.locator('.ev-choice').nth(0).click();
    await wait(700);
    await page.click('#btn-dismiss-event');
    await wait(600);
    await shot(page, join(HOME, 'step-debt.png'));

    await simulate(page, 9, { cash: 30_000, usaOnly: true });
    await playChapters(page, [['kid_1', 0], ['kid_2', 1]], true);
    await story(page, 'kid_3');
    await shot(page, join(HOME, 'hero-phone.png'));
    await shot(page, join(HOME, 'step-story.png'));
    await shot(page, join(BLOG, 'chapter.png'));
    await page.locator('.ev-choice').nth(2).click();
    await wait(800);
    await page.click('#btn-dismiss-event');
    await wait(600);

    await playChapters(page, [['okafor_1', 0], ['okafor_2', 2], ['okafor_3', 1], ['okafor_4', 0]]);
    await story(page, 'okafor_5_ally');
    await page.locator('.ev-choice').nth(0).click();
    await wait(900);
    await shot(page, join(BLOG, 'ending.png'));
    await page.click('#btn-dismiss-event');
    await wait(600);

    await flyTo(page, 'nyc', 's.heat = 92;');
    await shot(page, join(BLOG, 'market-hot.png'));
    await page.context().close();
  }

  console.log('Story tab, travel cards, the end of a run');
  {
    const page = await open(browser, LAPTOP);
    await newGame(page, 'endless', 'street');
    await simulate(page, 14, { cash: 80_000 });
    await playChapters(page, [
      ['paulie_1', 0], ['paulie_2', 1], ['paulie_3', 0], ['paulie_4', 0],
      ['kid_1', 0], ['kid_2', 1], ['kid_3', 2], ['kid_4', 1],
      ['okafor_1', 0], ['okafor_2', 2], ['okafor_3', 1],
      ['nia_1', 0], ['nia_2', 1],
      ['vale_1', 1],
    ], true);
    await tab(page, 'story');
    await shot(page, join(BLOG, 'story-tab.png'), '#game-content');
    await tab(page, 'travel');
    await shot(page, join(BLOG, 'travel-cards.png'), '#game-content');

    await playChapters(page, [['kid_5_school', 0], ['okafor_4', 0], ['okafor_5_ally', 0]]);
    await tab(page, 'finance');
    await page.click('#btn-retire');
    await page.click('#confirm-yes');
    await page.waitForSelector('.recap');
    await wait(900);
    await shot(page, join(BLOG, 'recap.png'), '.recap');
    await page.context().close();
  }

  console.log('Arriving somewhere, and a fight');
  {
    const live = await open(browser, PHONE, 'no-preference');
    await newGame(live, 'endless', 'street');
    await patch(live, `s.cash = 50000;`);
    await tab(live, 'travel');
    await live.evaluate(() => (document.querySelector('[data-loc="bangkok"]') as HTMLElement).click());
    await wait(2050);
    await shot(live, join(BLOG, 'arrival.png'), '.event-modal');
    await live.context().close();

    const desk = await open(browser, LAPTOP, 'no-preference');
    await newGame(desk, 'endless', 'street');
    await patch(desk, `s.cash = 9000; s.weapon = data.WEAPONS.find(w => w.id === 'pistol'); s.ammo = 12; s.armor = 10;`);
    await story(desk, 'night_robbery');
    await desk.locator('.ev-choice').first().click();
    await wait(900);
    await desk.click('#btn-dismiss-event');
    await wait(1100);
    // Catch a round with the tracers still in the air
    for (let i = 0; i < 6; i++) {
      await desk.click('#combat-fight');
      await wait(110);
      await shot(desk, join(BLOG, 'fight.png'), '.event-modal');
      const hit = await desk.evaluate(() => /You hit/.test(document.querySelector('#cb-log .new')?.textContent || '') || /You hit/.test(document.querySelector('#cb-log')?.textContent?.slice(0, 120) || ''));
      if (hit || !(await desk.locator('#combat-fight').count())) break;
      await wait(700);
    }
    await desk.context().close();
  }

  console.log('Bank: lenders');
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
    await page.context().close();
  }

  console.log('Market close-up');
  {
    const page = await open(browser, LAPTOP);
    await newGame(page, 'endless', 'street');
    await simulate(page, 8, { cash: 30_000, usaOnly: true });
    await flyTo(page, 'la', 's.heat = 20;');
    await shot(page, join(HOME, 'step-market.png'), '#game-content');
    await page.context().close();
  }

  console.log('The pictures themselves');
  {
    const page = await open(browser, { viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 });
    await gallery(page, 'scenes', ['corner', 'diner', 'cops', 'bar', 'kitchen', 'lab', 'hospital', 'docks', 'truck', 'office', 'canal', 'market'], 3, 150, join(BLOG, 'scenes.png'));
    await page.goto(`${BASE}/game/`);
    await gallery(page, 'cities', ['miami', 'nyc', 'la', 'chicago', 'detroit', 'portland', 'medellin', 'tijuana', 'kabul', 'amsterdam', 'bangkok', 'lagos'], 3, 118, join(BLOG, 'cities.png'));
    await page.context().close();
  }

  await browser.close();

  for (const [from, to] of [[HOME, DEST.home], [BLOG, DEST.blog]]) {
    mkdirSync(to, { recursive: true });
    cpSync(from, to, { recursive: true });
    console.log(`Copied ${readdirSync(from).length} images to ${to.replace(ROOT + '/', '')}`);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
