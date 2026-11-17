// Render every illustration to PNGs for a visual check:
//   bun tools/gallery.ts <out-dir> [scenes|cities|title] [names…]
// Needs the dev server (bun run dev).
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.BASE_URL || 'http://localhost:8080';
const [outDir, what = 'scenes', ...names] = process.argv.slice(2);
if (!outDir) { console.error('usage: bun tools/gallery.ts <out-dir> [scenes|cities|title] [names…]'); process.exit(1); }
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
await ctx.route(/cloudflareinsights|goatcounter|gc\.zgo\.at/, r => r.abort());
const page = await ctx.newPage();
page.on('pageerror', e => console.error('page error:', e.message));
page.on('console', m => { if (m.type() === 'error') console.error('console:', m.text()); });
await page.goto(`${BASE}/game/`);

if (what === 'title') {
  for (const [name, w, h] of [['title-desktop', 1280, 800], ['title-phone', 390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(async () => {
      const m: any = await import(String('/js/scenes.js'));
      document.body.innerHTML = '<canvas id="t" style="position:fixed;inset:0;width:100vw;height:100vh"></canvas>';
      m.mountTitle(document.getElementById('t'));
    });
    await page.waitForTimeout(2600);
    await page.screenshot({ path: join(outDir, `${name}.png`) });
    console.log('✓', join(outDir, `${name}.png`));
  }
} else {
  const list: string[] = await page.evaluate(async ({ what, names }) => {
    const m: any = await import(String('/js/scenes.js'));
    const data: any = await import(String('/js/data.js'));
    const all: string[] = what === 'cities' ? data.LOCATIONS.map((l: any) => l.id) : m.SCENE_IDS;
    const ids = names.length ? all.filter(id => names.includes(id)) : all;
    document.body.innerHTML = '<div id="g" style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:10px;background:#000"></div>';
    const g = document.getElementById('g')!;
    for (const id of ids) {
      const cell = document.createElement('div');
      cell.style.cssText = 'position:relative;border-radius:10px;overflow:hidden';
      cell.innerHTML = `<canvas style="display:block;width:100%;height:${what === 'cities' ? 130 : 170}px"></canvas><span style="position:absolute;left:8px;top:6px;font:600 11px monospace;color:#fff;text-shadow:0 1px 3px #000">${id}</span>`;
      g.appendChild(cell);
      const canvas = cell.querySelector('canvas')!;
      if (what === 'cities') m.mountCity(canvas, id, { heat: id === 'nyc' ? 90 : 0 }); else m.mountScene(canvas, id, { city: id === 'desert' ? 'tijuana' : undefined });
    }
    return ids;
  }, { what, names });
  await page.waitForTimeout(1800);
  const per = 9;
  for (let i = 0; i < list.length; i += per) {
    await page.evaluate(({ i, per }) => { document.querySelectorAll<HTMLElement>('#g > div').forEach((el, n) => { el.style.display = n >= i && n < i + per ? '' : 'none'; }); }, { i, per });
    await page.waitForTimeout(300);
    const file = join(outDir, `${what}-${i / per + 1}.png`);
    await page.locator('#g').screenshot({ path: file });
    console.log('✓', file);
  }
}
await browser.close();
