// Quick look at the running game: bun tools/peek.ts <out-dir> <step> [<step>…]
//
// Steps run in order on one page. Each is one of:
//   phone | desktop | laptop     start a fresh page at that size (default phone)
//   motion                       same page from now on animates (default: reduced motion)
//   title | new[:mode[:pace]]    title screen / start a game
//   sim:<days>[:cash]            play days in the engine
//   tab:<id>                     switch tab
//   story:<id>                   fire a storylet
//   choose:<n>                   pick choice n on the open card
//   dismiss                      press Continue
//   js:<code>                    run code with (s, g, data, D) then re-render
//   eval:<code>                  run code in the page, print the result
//   wait:<ms>
//   shot:<name>[:selector]       save <out-dir>/<name>.png
import { chromium, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.BASE_URL || 'http://localhost:8080';
const [outDir, ...steps] = process.argv.slice(2);
if (!outDir) { console.error('usage: bun tools/peek.ts <out-dir> <step>…'); process.exit(1); }
mkdirSync(outDir, { recursive: true });

const SIZES: Record<string, object> = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  laptop: { viewport: { width: 1200, height: 820 }, deviceScaleFactor: 1 },
};
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch();
let page: Page | null = null;
let motion: 'reduce' | 'no-preference' = 'reduce';

async function open(size: string): Promise<Page> {
  if (page) await page.context().close();
  const ctx = await browser.newContext({ ...SIZES[size], reducedMotion: motion });
  // Local poking shouldn't show up in the site's analytics
  await ctx.route(/cloudflareinsights|goatcounter|gc\.zgo\.at/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => console.error('  page error:', e.message));
  p.on('console', m => { if (m.type() === 'error') console.error('  console error:', m.text()); });
  await p.goto(`${BASE}/game/`);
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await wait(500);
  return p;
}

for (const step of steps) {
  const [cmd, ...rest] = step.split(':');
  const arg = rest.join(':');
  if (cmd in SIZES) { page = await open(cmd); continue; }
  if (cmd === 'motion') { motion = 'no-preference'; continue; }
  if (!page) page = await open('phone');
  switch (cmd) {
    case 'title': break;
    case 'new': {
      const [mode = 'endless', pace = 'street'] = rest;
      await page.click('#btn-new-game');
      await page.click(`[data-pace="${pace}"]`);
      await page.click(`#mode-${mode}`);
      await page.waitForSelector('#game-content tbody tr');
      await wait(500);
      break;
    }
    case 'sim': {
      const [days, cash] = rest;
      await page.evaluate(async ({ days, cash }) => {
        const g: any = await import(String('/js/game.js'));
        const data: any = await import(String('/js/data.js'));
        const D = (window as any).__DRUGWARZ_DEBUG__;
        const s = D.getState();
        if (cash) s.cash = cash;
        for (let d = 0; d < days && !s.gameOver; d++) {
          for (const id of Object.keys(s.inventory)) g.sellDrug(s, id, s.inventory[id]);
          const best = data.DRUGS.map((dr: any) => ({ id: dr.id, z: g.getPriceSignal(dr.id, s.prices[dr.id]) })).sort((a: any, b: any) => a.z - b.z)[0];
          const qty = Math.min(g.getInventorySpace(s), Math.floor((s.cash * 0.6) / s.prices[best.id]));
          if (qty > 0) g.buyDrug(s, best.id, qty);
          if (s.debt > 0 && s.cash > s.debt * 1.5) g.payDebt(s, s.debt);
          const options = data.LOCATIONS.filter((l: any) => l.id !== s.location.id && (l.travelCost || 0) < s.cash * 0.2);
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
        D.setState(s);
      }, { days: Number(days), cash: cash ? Number(cash) : 0 });
      await wait(400);
      break;
    }
    case 'tab': await page.click(`#game-nav [data-tab="${arg}"]`); await wait(450); break;
    case 'story':
      await page.evaluate((id) => (window as any).__DRUGWARZ_DEBUG__.story(id), arg);
      await page.waitForSelector('#event-overlay.active .ev-choice', { timeout: 4000 }).catch(() => console.error(`  story ${arg}: no card`));
      await wait(700);
      break;
    case 'choose': await page.locator('.ev-choice').nth(Number(arg)).click(); await wait(800); break;
    case 'dismiss': await page.click('#btn-dismiss-event'); await wait(600); break;
    case 'click': await page.click(arg); await wait(500); break;
    case 'js':
      await page.evaluate(async (code) => {
        const g: any = await import(String('/js/game.js'));
        const data: any = await import(String('/js/data.js'));
        const D = (window as any).__DRUGWARZ_DEBUG__;
        const s = D.getState();
        // eslint-disable-next-line no-new-func
        await new Function('s', 'g', 'data', 'D', code)(s, g, data, D);
        if (s) D.setState(s);
      }, arg);
      await wait(300);
      break;
    case 'eval': console.log(await page.evaluate(arg)); break;
    case 'wait': await wait(Number(arg)); break;
    case 'shot': {
      const [name, ...sel] = rest;
      const file = join(outDir, `${name}.png`);
      if (sel.length) await page.locator(sel.join(':')).first().screenshot({ path: file });
      else await page.screenshot({ path: file });
      console.log('  ✓', file);
      break;
    }
    default: console.error(`unknown step: ${step}`);
  }
}
await browser.close();
