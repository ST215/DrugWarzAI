// ============================================
// DRUG WARZ - Scenes
// ============================================
// The pictures: one small illustration per story scene, a skyline for every
// city, and the title backdrop. All drawn in code with the Painter kit — the
// game ships no image files for these. A <canvas data-scene="alley"> or
// <canvas data-city="miami"> anywhere in the page is picked up by
// hydrateScenes() and animated until it leaves the document.

import { Painter, rgba, mix, hash, INK, SODIUM, WARM, PINK, CYAN, RED, BLUE, GREEN, VIOLET, NEON_FONT } from './paint.ts';

export interface SceneOptions {
  /** City id: tints the far skyline and picks city details */
  city?: string;
  /** 0–100: sirens show up in city pictures as it climbs */
  heat?: number;
  seed?: number;
}

type Scene = (p: Painter, o: SceneOptions) => void;

// ---- shared bits ----
const NIGHT = ['#05060f', '#0b1230', '#1a2150'];

/** A dim city in the distance, behind whatever the scene is about */
function farCity(p: Painter, base: number, height: number, color = '#0a1024', win = '#ffd9a0', lit = 0.25): void {
  p.skyline({ base, min: height * 0.3, max: height, color, win, lit, wMin: 10, wMax: 26, cell: 4, antenna: 0.1 });
}

function wetStreet(p: Painter, y: number, tint = '#0b0e1a'): void {
  p.ground(y, tint, '#020306');
}

// ============================================
// STORY SCENES
// ============================================
const alley: Scene = (p) => {
  const { w, h } = p, G = h * 0.82;
  const L = w * 0.35, R = w * 0.67;
  p.sky(['#04050d', '#0d1238', '#2c1f60']);
  p.stars(14, h * 0.3, 0.5);
  farCity(p, G, h * 0.52, '#0c0f2a', WARM, 0.32);
  p.fog(G * 0.82, h * 0.42, '#4a3a9a', 0.28);
  // Two buildings and the gap between them
  p.rect(0, 0, L, G, '#07080f');
  p.rect(R, 0, w - R, G, '#06070d');
  for (let y = 5; y < G; y += 7) { p.rect(0, y, L, 1, 'rgba(255,255,255,0.028)'); p.rect(R, y, w - R, 1, 'rgba(255,255,255,0.028)'); }
  p.rect(L - 1.5, 0, 1.5, G, rgba(SODIUM, 0.22));
  p.rect(R, 0, 1.5, G, rgba(SODIUM, 0.14));
  p.pane(w * 0.05, h * 0.13, w * 0.08, h * 0.13, WARM, 0.6, 3);
  p.pane(w * 0.2, h * 0.13, w * 0.08, h * 0.13, WARM, 0.08, 3);
  p.pane(w * 0.05, h * 0.38, w * 0.08, h * 0.13, CYAN, 0.28, 3);
  p.pane(w * 0.2, h * 0.38, w * 0.08, h * 0.13, WARM, 0.4, 3);
  // Fire escape and a side door on the right
  for (let i = 0; i < 3; i++) { const y = h * (0.16 + i * 0.19); p.rect(R + w * 0.04, y, w * 0.2, 2, '#020204'); for (let k = 0; k < 6; k++) p.rect(R + w * 0.04 + k * w * 0.04, y - h * 0.07, 1, h * 0.07, '#020204'); p.rect(R + w * 0.04, y - h * 0.07, w * 0.2, 1, '#020204'); }
  p.line(R + w * 0.07, h * 0.16, R + w * 0.2, h * 0.35, '#020204', 1.5);
  p.line(R + w * 0.2, h * 0.35, R + w * 0.07, h * 0.54, '#020204', 1.5);
  p.pane(R + w * 0.24, h * 0.56, w * 0.055, G - h * 0.56, PINK, 0.3);
  p.neon('BAR', R + w * 0.267, h * 0.47, h * 0.075, PINK, { flicker: 5 });
  wetStreet(p, G);
  p.lamp(w * 0.6, G, h * 0.5, SODIUM, -1);
  p.figure(w * 0.5, G + 2, h * 0.37, { hat: 'fedora', rim: SODIUM, face: 1 });
  // Dumpster, and steam from a grate
  p.rect(w * 0.1, G - h * 0.14, w * 0.14, h * 0.14, '#04050a');
  p.rect(w * 0.095, G - h * 0.155, w * 0.15, 3, '#0d0f18');
  p.smoke(w * 0.42, G, 5, '#8a94b8', h * 0.3, 0.1);
  p.reflections();
  p.rain(70);
  p.vignette();
};

const corner: Scene = (p) => {
  const { w, h } = p, G = h * 0.8;
  p.sky(['#05060f', '#141040', '#3a1d5c']);
  p.stars(20, h * 0.3, 0.5);
  farCity(p, G, h * 0.5, '#0b0d24', WARM, 0.3);
  // The store on the corner
  p.rect(0, h * 0.14, w * 0.6, G - h * 0.14, '#090a13');
  p.rect(0, h * 0.12, w * 0.61, 3, '#12131f');
  for (let i = 0; i < 4; i++) p.pane(w * (0.05 + i * 0.14), h * 0.2, w * 0.07, h * 0.13, i === 1 ? CYAN : WARM, i % 2 ? 0.25 : 0.5, 3);
  p.pane(w * 0.06, h * 0.5, w * 0.3, G - h * 0.5 - 4, '#ffe2a8', 0.8);
  for (let i = 1; i < 4; i++) p.rect(w * (0.06 + i * 0.075), h * 0.5, 1.5, G - h * 0.5 - 4, '#090a13');
  p.rect(w * 0.42, h * 0.52, w * 0.1, G - h * 0.52, '#04050a');
  p.pane(w * 0.435, h * 0.55, w * 0.07, h * 0.12, '#ffe2a8', 0.45);
  p.poly([w * 0.04, h * 0.5, w * 0.38, h * 0.5, w * 0.4, h * 0.44, w * 0.02, h * 0.44], '#3a1220');
  p.neon('BODEGA', w * 0.21, h * 0.37, h * 0.11, PINK, { flicker: 1 });
  p.neon('24H', w * 0.47, h * 0.45, h * 0.07, CYAN);
  wetStreet(p, G);
  p.lamp(w * 0.68, G, h * 0.56, SODIUM, 1);
  // Kid on a bike
  const bx = w * 0.8, by = G + 1, s = h * 0.1;
  p.ctx.strokeStyle = INK; p.ctx.lineWidth = 1.6;
  for (const dx of [-s, s]) { p.ctx.beginPath(); p.ctx.arc(bx + dx, by - s * 0.6, s * 0.6, 0, Math.PI * 2); p.ctx.stroke(); }
  p.line(bx - s, by - s * 0.6, bx, by - s * 1.3, INK, 1.6); p.line(bx, by - s * 1.3, bx + s, by - s * 0.6, INK, 1.6);
  p.line(bx - s * 0.2, by - s * 0.6, bx, by - s * 1.3, INK, 1.6);
  p.figure(bx - s * 0.1, by - s * 0.9, h * 0.24, { hat: 'cap', coat: false, rim: SODIUM, face: -1 });
  p.smoke(w * 0.9, G, 4, '#9aa4c8', h * 0.25, 0.1);
  p.reflections();
  p.rain(40, -0.12, 0.2);
  p.vignette(0.5);
};

const car: Scene = (p) => {
  const { w, h } = p, G = h * 0.8;
  p.sky(['#04050c', '#0a1232', '#1c2a5e']);
  p.stars(25, h * 0.35, 0.5);
  farCity(p, G, h * 0.42, '#090c20', '#9fc0ff', 0.25);
  p.rect(0, h * 0.1, w * 0.2, G - h * 0.1, '#07080f');
  p.rect(w * 0.84, h * 0.2, w * 0.16, G - h * 0.2, '#07080f');
  p.pane(w * 0.88, h * 0.3, w * 0.05, h * 0.1, WARM, 0.4, 3);
  p.fog(G * 0.9, h * 0.35, '#2a3a7a', 0.25);
  wetStreet(p, G);
  p.lamp(w * 0.16, G, h * 0.56, SODIUM, 1);
  p.car(w * 0.52, G + 2, w * 0.36, { lights: true });
  // Driver's door hanging open
  p.poly([w * 0.5, G - h * 0.2, w * 0.56, G - h * 0.2, w * 0.6, G - h * 0.04, w * 0.52, G - h * 0.04], 'rgba(20,24,40,0.9)');
  p.smoke(w * 0.33, G - 3, 5, '#aab4d8', h * 0.22, 0.16);
  p.reflections();
  p.rain(40, -0.1, 0.18);
  p.vignette();
};

const cops: Scene = (p) => {
  const { w, h } = p, G = h * 0.8;
  const on = Math.floor(p.t * 5) % 2 === 0;
  p.sky(['#04050c', '#0b0f2a', '#1a1c48']);
  farCity(p, G, h * 0.45, '#090b1e', WARM, 0.25);
  p.rect(0, h * 0.08, w * 0.34, G - h * 0.08, '#08090f');
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) p.pane(w * (0.04 + i * 0.1), h * (0.15 + r * 0.19), w * 0.055, h * 0.1, WARM, (r + i) % 3 === 0 ? 0.5 : 0.08, 3);
  wetStreet(p, G);
  // The whole street goes red, then blue
  p.glow(w * 0.62, G - h * 0.3, w * 0.75, on ? RED : BLUE, 0.3);
  p.car(w * 0.62, G + 2, w * 0.38, { kind: 'cruiser', flip: true });
  p.figure(w * 0.33, G + 2, h * 0.4, { hat: 'cap', coat: false, rim: on ? RED : BLUE, face: -1, arm: 'out' });
  p.figure(w * 0.16, G + 2, h * 0.38, { hat: 'hood', rim: on ? RED : BLUE, face: 1 });
  p.reflections(1.3);
  p.rain(60);
  p.vignette();
};

const diner: Scene = (p) => {
  const { w, h } = p, G = h * 0.82;
  p.sky(['#04050d', '#0d1238', '#2a1f58']);
  p.stars(22, h * 0.25, 0.5);
  farCity(p, G, h * 0.5, '#0a0c22', WARM, 0.2);
  // Long low diner with one big window
  p.rect(w * 0.06, h * 0.3, w * 0.88, G - h * 0.3, '#0a1416');
  p.rect(w * 0.04, h * 0.27, w * 0.92, 4, '#1c2e30');
  const wx = w * 0.12, wy = h * 0.4, ww = w * 0.62, wh = h * 0.28;
  p.pane(wx, wy, ww, wh, '#ffeeb0', 0.92);
  p.rect(wx, wy + wh * 0.72, ww, wh * 0.28, 'rgba(60,30,10,0.55)');
  // Two people in a booth, and somebody at the counter
  p.bust(wx + ww * 0.3, wy + wh * 0.76, h * 0.085, '#120c08');
  p.bust(wx + ww * 0.52, wy + wh * 0.76, h * 0.085, '#120c08', true);
  p.bust(wx + ww * 0.86, wy + wh * 0.8, h * 0.07, '#1a120c');
  p.rect(wx + ww * 0.39, wy + wh * 0.6, 4, 5, '#fff');
  p.smoke(wx + ww * 0.4, wy + wh * 0.58, 3, '#ffffff', h * 0.1, 0.25);
  for (let i = 1; i < 4; i++) p.rect(wx + ww * i / 4, wy, 2, wh, '#0a1416');
  p.pane(w * 0.8, h * 0.42, w * 0.08, G - h * 0.42, '#ffeeb0', 0.5);
  p.neon('DINER', w * 0.36, h * 0.17, h * 0.15, RED, { flicker: 2 });
  p.neon('OPEN', w * 0.84, h * 0.34, h * 0.07, CYAN);
  p.light(wx + ww / 2, G, w * 0.4, '#ffeeb0', 0.5);
  wetStreet(p, G);
  p.reflections(1.2);
  p.rain(45, -0.15, 0.22);
  p.vignette(0.5);
};

const bar: Scene = (p) => {
  const { w, h } = p;
  p.sky(['#140812', '#1c0a1c', '#07050a']);
  // Back bar: three shelves of bottles lit from behind
  const sx = w * 0.14, sw = w * 0.72;
  p.glow(w * 0.5, h * 0.4, w * 0.5, '#7a2a8a', 0.35);
  p.glow(w * 0.3, h * 0.45, w * 0.3, CYAN, 0.12);
  const bottle = ['#ffb45e', '#3ddc84', '#3de2ff', '#ff3d8b', '#ffe9a8', '#b06bff'];
  for (let row = 0; row < 3; row++) {
    const y = h * (0.32 + row * 0.13);
    p.rect(sx, y, sw, 2, '#2a1830');
    for (let x = sx + 4; x < sx + sw - 4; x += p.r(6, 10)) {
      const bh = p.r(h * 0.05, h * 0.1), col = p.pick(bottle), a = p.r(0.35, 0.9);
      p.rect(x, y - bh, 4, bh, rgba(col, a));
      p.rect(x + 1, y - bh - 3, 2, 3, rgba(col, a));
    }
  }
  p.neon('COCKTAILS', w * 0.5, h * 0.14, h * 0.1, PINK, { flicker: 3 });
  // Hanging lamps
  for (const lx of [0.22, 0.5, 0.78]) {
    p.line(w * lx, 0, w * lx, h * 0.2, '#000', 1);
    p.poly([w * lx - 7, h * 0.24, w * lx + 7, h * 0.24, w * lx + 3, h * 0.19, w * lx - 3, h * 0.19], '#000');
    p.beam(w * lx, h * 0.24, Math.PI / 2, 0.5, h * 0.55, WARM, 0.16);
    p.glow(w * lx, h * 0.25, 10, WARM, 0.9);
  }
  // The bar itself, and the regulars
  p.rect(0, h * 0.74, w, h * 0.26, '#07040a');
  p.rect(0, h * 0.74, w, 2, 'rgba(255,200,150,0.25)');
  p.bust(w * 0.2, h * 0.86, h * 0.13, '#030205', true);
  p.bust(w * 0.47, h * 0.9, h * 0.15, '#030205');
  p.bust(w * 0.7, h * 0.87, h * 0.13, '#030205');
  p.rect(w * 0.32, h * 0.69, 5, h * 0.05, rgba(WARM, 0.5));
  p.rect(w * 0.58, h * 0.7, 6, h * 0.04, rgba(CYAN, 0.4));
  p.smoke(w * 0.6, h * 0.6, 6, '#c8b8d8', h * 0.45, 0.08);
  p.vignette(0.6);
};

const office: Scene = (p) => {
  const { w, h } = p;
  p.sky(['#05060c', '#07080f']);
  // A wall of window with the city behind the blinds
  const wx = w * 0.06, wy = h * 0.08, ww = w * 0.88, wh = h * 0.58;
  p.ctx.save();
  p.ctx.beginPath(); p.ctx.rect(wx, wy, ww, wh); p.ctx.clip();
  p.sky(['#0a1440', '#1c2f78', '#4a3a8a'], wy + wh);
  p.skyline({ base: wy + wh, min: wh * 0.25, max: wh * 0.8, color: '#0a0f2a', win: WARM, lit: 0.45, wMin: 14, wMax: 34, cell: 5 });
  p.skyline({ base: wy + wh, min: wh * 0.1, max: wh * 0.45, color: '#060918', win: '#9fc0ff', lit: 0.3, wMin: 18, wMax: 40, cell: 5 });
  p.ctx.fillStyle = 'rgba(0,0,0,0.6)';
  for (let y = wy; y < wy + wh; y += 6) p.ctx.fillRect(wx, y, ww, 2.6);
  p.ctx.restore();
  for (let i = 1; i < 4; i++) p.rect(wx + ww * i / 4 - 1.5, wy, 3, wh, '#05060c');
  // Light through the blinds, lying across the floor
  p.ctx.save();
  p.ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const y = h * 0.7 + i * h * 0.04;
    p.poly([wx + i * 6, y, wx + ww * 0.7 + i * 6, y, wx + ww * 0.7 + i * 14, y + h * 0.018, wx + i * 14, y + h * 0.018], 'rgba(120,150,255,0.06)');
  }
  p.ctx.restore();
  // Desk, banker's lamp, somebody at the glass
  p.figure(w * 0.24, h * 0.94, h * 0.6, { rim: '#6a84ff', face: 1 });
  p.rect(w * 0.42, h * 0.76, w * 0.5, h * 0.24, '#040409');
  p.rect(w * 0.42, h * 0.76, w * 0.5, 2, 'rgba(160,180,255,0.18)');
  p.rect(w * 0.7, h * 0.66, 2, h * 0.1, '#0a0a0a');
  p.poly([w * 0.66, h * 0.66, w * 0.76, h * 0.66, w * 0.74, h * 0.62, w * 0.68, h * 0.62], '#1f6b3a');
  p.glow(w * 0.71, h * 0.68, h * 0.3, GREEN, 0.35);
  p.glow(w * 0.71, h * 0.76, h * 0.22, WARM, 0.4);
  p.rect(w * 0.52, h * 0.745, w * 0.1, 3, 'rgba(255,255,255,0.35)');
  p.vignette(0.6);
};

const home: Scene = (p) => {
  const { w, h } = p, G = h * 0.84;
  p.sky(['#06060c', '#090a12']);
  // Window with the city glow, far left
  p.pane(w * 0.07, h * 0.2, w * 0.17, h * 0.34, '#3a5cc8', 0.5, 5);
  p.rect(w * 0.155, h * 0.2, 2, h * 0.34, '#06060c');
  // Bed and a dresser, barely there
  p.rect(w * 0.05, G - h * 0.16, w * 0.36, h * 0.16, '#04050a');
  p.rect(w * 0.05, G - h * 0.26, w * 0.04, h * 0.26, '#04050a');
  p.rect(w * 0.06, G - h * 0.19, w * 0.12, h * 0.04, '#0e1020');
  // The doorway: hallway light pouring in
  const dx = w * 0.6, dw = w * 0.17, dy = h * 0.14;
  p.pane(dx, dy, dw, G - dy, '#ffe6b8', 0.95);
  p.ctx.save();
  p.ctx.globalCompositeOperation = 'lighter';
  p.poly([dx, G, dx + dw, G, dx + dw + w * 0.1, h, dx - w * 0.5, h], 'rgba(255,220,160,0.16)');
  p.ctx.restore();
  p.poly([dx + dw, dy, dx + dw + w * 0.09, dy + h * 0.05, dx + dw + w * 0.09, G + h * 0.04, dx + dw, G], '#07070d');
  p.rect(0, G, w, h - G, 'rgba(0,0,0,0.35)');
  p.figure(dx + dw * 0.5, G + 2, h * 0.56, { hat: 'hood', color: '#020203' });
  p.vignette(0.65);
};

const kitchen: Scene = (p) => {
  const { w, h } = p, G = h * 0.9;
  p.sky(['#2a180c', '#3a2212', '#160c06']);
  // Window at dusk
  p.pane(w * 0.68, h * 0.14, w * 0.2, h * 0.32, '#8a5cc8', 0.55);
  p.rect(w * 0.775, h * 0.14, 2, h * 0.32, '#1a0f08'); p.rect(w * 0.68, h * 0.29, w * 0.2, 2, '#1a0f08');
  p.poly([w * 0.66, h * 0.12, w * 0.72, h * 0.12, w * 0.69, h * 0.48, w * 0.66, h * 0.48], '#5a2a1a');
  p.poly([w * 0.9, h * 0.12, w * 0.84, h * 0.12, w * 0.87, h * 0.48, w * 0.9, h * 0.48], '#5a2a1a');
  // Stove with a pot going
  p.rect(w * 0.06, h * 0.56, w * 0.24, G - h * 0.56, '#120a06');
  p.rect(w * 0.06, h * 0.56, w * 0.24, 2, 'rgba(255,220,180,0.2)');
  p.rect(w * 0.13, h * 0.48, w * 0.09, h * 0.08, '#070403');
  p.glow(w * 0.175, h * 0.57, 12, BLUE, 0.8);
  p.smoke(w * 0.175, h * 0.47, 6, '#fff3e0', h * 0.32, 0.2);
  p.figure(w * 0.36, G, h * 0.6, { coat: false, color: '#0c0604', rim: WARM, face: 1 });
  // Lamp over the table
  p.line(w * 0.6, 0, w * 0.6, h * 0.24, '#070403', 1.2);
  p.poly([w * 0.55, h * 0.31, w * 0.65, h * 0.31, w * 0.62, h * 0.24, w * 0.58, h * 0.24], '#b8442a');
  p.beam(w * 0.6, h * 0.31, Math.PI / 2, 0.7, h * 0.5, WARM, 0.3);
  p.glow(w * 0.6, h * 0.33, h * 0.35, WARM, 0.55);
  p.rect(w * 0.44, h * 0.7, w * 0.36, h * 0.03, '#2a160a');
  p.rect(w * 0.44, h * 0.7, w * 0.36, 1.5, 'rgba(255,220,170,0.5)');
  p.rect(w * 0.47, h * 0.73, 3, G - h * 0.73, '#170c05'); p.rect(w * 0.77, h * 0.73, 3, G - h * 0.73, '#170c05');
  for (const cx of [0.52, 0.68]) { p.ctx.fillStyle = '#f4e8d8'; p.ctx.beginPath(); p.ctx.ellipse(w * cx, h * 0.695, w * 0.035, 2.5, 0, 0, Math.PI * 2); p.ctx.fill(); }
  // An empty chair, pulled out
  p.rect(w * 0.84, h * 0.56, 3, G - h * 0.56, '#0c0604'); p.rect(w * 0.84, h * 0.72, w * 0.07, 3, '#0c0604'); p.rect(w * 0.905, h * 0.72, 3, G - h * 0.72, '#0c0604');
  p.rect(0, G, w, h - G, '#0c0604');
  p.vignette(0.55);
};

const docks: Scene = (p) => {
  const { w, h } = p, G = h * 0.72;
  p.sky(['#05070f', '#141a3a', '#4a3040', '#8a5a3a']);
  p.stars(18, h * 0.25, 0.4);
  farCity(p, G, h * 0.22, '#0a0c1c', SODIUM, 0.3);
  p.crane(w * 0.2, G, h * 0.55, '#05060c', 1);
  p.crane(w * 0.44, G, h * 0.48, '#05060c', 1);
  p.containers(w * 0.02, G, 6, 3, w * 0.045, h * 0.07);
  // Freighter
  p.poly([w * 0.56, G - h * 0.1, w * 1.02, G - h * 0.1, w * 1.02, G + h * 0.02, w * 0.6, G + h * 0.02], '#06070d');
  p.rect(w * 0.86, G - h * 0.26, w * 0.09, h * 0.16, '#06070d');
  for (let i = 0; i < 3; i++) p.rect(w * 0.875 + i * w * 0.025, G - h * 0.23, w * 0.012, 3, rgba(WARM, 0.8));
  p.containers(w * 0.62, G - h * 0.1, 5, 2, w * 0.04, h * 0.055);
  p.fog(G - h * 0.03, h * 0.22, '#a06a4a', 0.2);
  p.water(G, '#0a1020', '#020308', SODIUM);
  for (const lx of [0.1, 0.33, 0.52]) { p.rect(w * lx, G - h * 0.38, 1.5, h * 0.38, '#05060c'); p.light(w * lx, G - h * 0.38, h * 0.3, SODIUM, 0.8); }
  p.rect(0, G - 3, w * 0.58, 5, '#05060c');
  p.figure(w * 0.38, G, h * 0.26, { hat: 'fedora', rim: SODIUM });
  p.rect(w * 0.4, G - h * 0.07, 6, 5, INK);
  p.reflections();
  p.vignette(0.5);
};

const yacht: Scene = (p) => {
  const { w, h } = p, G = h * 0.62;
  p.sky(['#030511', '#0a1238', '#1f2a70']);
  p.stars(60, G * 0.9, 0.8);
  p.moon(w * 0.78, h * 0.2, h * 0.07);
  // Far shore
  p.ridge(G, h * 0.02, h * 0.1, '#060a1c', 50);
  for (let i = 0; i < 26; i++) { const x = p.r(w), c = p.pick([WARM, WARM, PINK, CYAN]); p.light(x, G - p.r(1, h * 0.05), 5, c, 0.7); }
  p.water(G, '#081030', '#02030a', '#cfe0ff');
  // Moon path on the water
  for (let i = 0; i < 16; i++) { const y = G + 3 + i * (h - G) / 17, ww = 6 + i * 3 + Math.sin(p.t * 2 + i) * 4; p.rect(w * 0.78 - ww / 2, y, ww, 1.2, rgba('#f4ecd8', 0.5 - i * 0.025)); }
  // The yacht
  const x = w * 0.36, L = w * 0.42, bob = Math.sin(p.t * 0.8) * 1.2, y = G + 4 + bob;
  p.poly([x - L * 0.5, y - h * 0.07, x + L * 0.55, y - h * 0.07, x + L * 0.42, y + h * 0.03, x - L * 0.45, y + h * 0.03], '#e8ecf4');
  p.rect(x - L * 0.5, y - h * 0.012, L * 0.98, 2, '#1a2a50');
  p.poly([x - L * 0.36, y - h * 0.15, x + L * 0.26, y - h * 0.15, x + L * 0.34, y - h * 0.07, x - L * 0.4, y - h * 0.07], '#cfd6e4');
  p.poly([x - L * 0.24, y - h * 0.21, x + L * 0.12, y - h * 0.21, x + L * 0.18, y - h * 0.15, x - L * 0.28, y - h * 0.15], '#b8c0d0');
  p.rect(x - L * 0.06, y - h * 0.3, 1.5, h * 0.09, '#b8c0d0');
  for (let i = 0; i < 9; i++) p.rect(x - L * 0.33 + i * L * 0.066, y - h * 0.125, L * 0.04, h * 0.03, rgba('#ffcf80', 0.95));
  for (let i = 0; i < 5; i++) p.rect(x - L * 0.2 + i * L * 0.066, y - h * 0.19, L * 0.04, h * 0.025, rgba('#ffcf80', 0.9));
  p.light(x - L * 0.05, y - h * 0.12, L * 0.5, '#ffcf80', 0.5);
  // Party lights strung bow to stern
  for (let i = 0; i <= 10; i++) { const t = i / 10, lx = x - L * 0.48 + t * L * 0.98, ly = y - h * 0.3 + Math.abs(t - 0.45) * h * 0.4; p.glow(lx, ly, 4, p.pick([PINK, CYAN, WARM, GREEN]), 0.9); }
  if (Math.sin(p.t * 3) > 0) p.glow(x - L * 0.06, y - h * 0.3, 5, RED, 0.9);
  p.reflections(0.9);
  p.vignette(0.5);
};

const lab: Scene = (p) => {
  const { w, h } = p, B = h * 0.72;
  p.sky(['#041014', '#06181c', '#020608']);
  // Shelves of jars and a duct
  for (let r = 0; r < 2; r++) {
    const y = h * (0.18 + r * 0.16);
    p.rect(w * 0.05, y, w * 0.4, 2, '#0e2a30');
    for (let x = w * 0.06; x < w * 0.44; x += p.r(9, 15)) { const jh = p.r(h * 0.05, h * 0.1); p.rect(x, y - jh, 6, jh, rgba(p.pick([CYAN, GREEN, '#8ab0c0']), p.r(0.12, 0.35))); }
  }
  p.rect(w * 0.6, 0, w * 0.1, h * 0.12, '#081a1e'); p.rect(w * 0.55, h * 0.12, w * 0.2, h * 0.04, '#0a2228');
  p.pane(w * 0.82, h * 0.14, w * 0.1, h * 0.2, '#3a5cc8', 0.3, 4);
  // Bench
  p.rect(0, B, w, h - B, '#03090b');
  p.rect(0, B, w, 2, 'rgba(120,240,255,0.25)');
  const c = p.ctx;
  const liquid = (x: number, y: number, r: number, col: string) => {
    p.glow(x, y, r * 3.2, col, 0.45);
    for (let i = 0; i < 4; i++) { const ph = (p.t * 0.5 + p.r()) % 1, bx = x + p.r(-r * 0.5, r * 0.5); c.fillStyle = rgba('#ffffff', (1 - ph) * 0.7); c.beginPath(); c.arc(bx, y + r * 0.5 - ph * r * 1.6, 1 + ph, 0, Math.PI * 2); c.fill(); }
  };
  // Round flask
  let x = w * 0.2, r = h * 0.1;
  c.strokeStyle = 'rgba(200,240,255,0.5)'; c.lineWidth = 1.2;
  c.fillStyle = rgba(CYAN, 0.75); c.beginPath(); c.arc(x, B - r, r, 0.1, Math.PI - 0.1); c.fill();
  c.beginPath(); c.arc(x, B - r, r, 0, Math.PI * 2); c.stroke(); c.strokeRect(x - r * 0.25, B - r * 2.7, r * 0.5, r * 0.8);
  liquid(x, B - r, r, CYAN);
  // Erlenmeyer
  x = w * 0.42; r = h * 0.12;
  c.fillStyle = rgba(PINK, 0.75); c.beginPath(); c.moveTo(x - r, B); c.lineTo(x + r, B); c.lineTo(x + r * 0.55, B - r * 0.9); c.lineTo(x - r * 0.55, B - r * 0.9); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(x - r, B); c.lineTo(x + r, B); c.lineTo(x + r * 0.22, B - r * 1.7); c.lineTo(x + r * 0.22, B - r * 2.3); c.lineTo(x - r * 0.22, B - r * 2.3); c.lineTo(x - r * 0.22, B - r * 1.7); c.closePath(); c.stroke();
  liquid(x, B - r * 0.5, r, PINK);
  // Tall cylinder of the good stuff: it shifts colour like oil on water
  x = w * 0.64;
  const aur = mix(mix(CYAN, VIOLET, 0.5 + 0.5 * Math.sin(p.t * 0.9)), PINK, 0.3 + 0.3 * Math.sin(p.t * 0.6 + 2));
  c.fillStyle = aur; c.globalAlpha = 0.85; c.fillRect(x - 7, B - h * 0.3, 14, h * 0.3); c.globalAlpha = 1;
  c.strokeRect(x - 7, B - h * 0.42, 14, h * 0.42);
  p.glow(x, B - h * 0.18, h * 0.42, VIOLET, 0.4 + 0.15 * Math.sin(p.t * 0.9));
  p.glow(x, B - h * 0.18, h * 0.3, CYAN, 0.25 + 0.15 * Math.sin(p.t * 0.6 + 2));
  // Burner, tubing, a beaker
  c.beginPath(); c.moveTo(w * 0.2, B - h * 0.27); c.bezierCurveTo(w * 0.26, B - h * 0.5, w * 0.36, B - h * 0.5, w * 0.42, B - h * 0.27); c.stroke();
  c.strokeRect(w * 0.8, B - h * 0.16, w * 0.07, h * 0.16);
  c.fillStyle = rgba(GREEN, 0.6); c.fillRect(w * 0.8 + 1, B - h * 0.09, w * 0.07 - 2, h * 0.09);
  p.glow(w * 0.835, B - h * 0.06, h * 0.2, GREEN, 0.3);
  p.smoke(w * 0.42, B - h * 0.3, 5, '#d8f4ff', h * 0.3, 0.14);
  p.vignette(0.6);
};

const hospital: Scene = (p) => {
  const { w, h } = p, G = h * 0.82;
  p.sky(['#04060f', '#0a1434', '#1c2a60']);
  farCity(p, G, h * 0.4, '#090c20', '#9fc0ff', 0.2);
  // The building, with rows of ward windows
  p.rect(w * 0.3, h * 0.06, w * 0.7, G - h * 0.06, '#0a1020');
  for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) p.pane(w * (0.33 + i * 0.075), h * (0.11 + r * 0.12), w * 0.045, h * 0.07, '#cfe6ff', p.r() < 0.5 ? 0.55 : 0.08);
  // Canopy and sliding doors
  p.rect(w * 0.42, h * 0.5, w * 0.44, h * 0.045, '#e8eef8');
  p.pane(w * 0.52, h * 0.56, w * 0.24, G - h * 0.56, '#d8f2ff', 0.95);
  p.rect(w * 0.638, h * 0.56, 2, G - h * 0.56, '#0a1020');
  p.neon('EMERGENCY', w * 0.64, h * 0.44, h * 0.085, RED);
  p.rect(w * 0.9, h * 0.38, h * 0.1, h * 0.1, '#f4f6fa');
  p.rect(w * 0.9 + h * 0.04, h * 0.395, h * 0.02, h * 0.07, RED); p.rect(w * 0.9 + h * 0.015, h * 0.42, h * 0.07, h * 0.02, RED);
  p.light(w * 0.64, G, w * 0.3, '#d8f2ff', 0.55);
  wetStreet(p, G);
  // Ambulance, lights going
  const on = Math.floor(p.t * 4) % 2 === 0;
  p.car(w * 0.18, G + 2, w * 0.3, { kind: 'van', paint: '#dfe5ee', lights: false });
  p.rect(w * 0.06, G - h * 0.22, w * 0.15, h * 0.035, RED);
  p.light(w * 0.14, G - h * 0.335, w * (on ? 0.3 : 0.08), RED, on ? 0.8 : 0.3);
  p.light(w * 0.2, G - h * 0.335, w * (on ? 0.08 : 0.26), '#ffffff', on ? 0.3 : 0.7);
  p.figure(w * 0.46, G + 2, h * 0.3, { coat: false, color: '#06101c', rim: '#d8f2ff', face: 1 });
  p.reflections(1.2);
  p.rain(50);
  p.vignette(0.5);
};

const rooftop: Scene = (p) => {
  const { w, h } = p, R = h * 0.8;
  p.sky(['#040612', '#0d1444', '#3a2470', '#7a3a78']);
  p.stars(40, h * 0.4, 0.7);
  p.moon(w * 0.16, h * 0.2, h * 0.06);
  p.skyline({ base: R, min: h * 0.2, max: h * 0.62, color: '#0b0f2c', win: WARM, lit: 0.4, wMin: 16, wMax: 38 });
  p.fog(R * 0.8, h * 0.3, '#5a3a8a', 0.22);
  p.skyline({ base: R + 4, min: h * 0.08, max: h * 0.36, color: '#060818', win: '#9fc0ff', lit: 0.35, wMin: 20, wMax: 46 });
  p.heli(w * 0.62, h * 0.2, h * 0.045);
  // The roof you're standing on
  p.rect(0, R, w, h - R, '#030409');
  p.rect(0, R - h * 0.035, w, h * 0.035, '#06070f');
  p.rect(0, R - h * 0.035, w, 1.5, 'rgba(160,140,255,0.2)');
  // Water tower
  const tx = w * 0.15, tb = R - h * 0.035;
  for (const dx of [-12, 0, 12]) p.line(tx + dx, tb, tx + dx * 0.7, tb - h * 0.2, INK, 1.5);
  p.rect(tx - 15, tb - h * 0.36, 30, h * 0.17, '#05060c');
  p.poly([tx - 17, tb - h * 0.36, tx + 17, tb - h * 0.36, tx, tb - h * 0.44], '#05060c');
  // Antenna
  p.line(w * 0.9, tb, w * 0.9, tb - h * 0.34, INK, 1.5);
  if (Math.sin(p.t * 2.4) > 0) p.glow(w * 0.9, tb - h * 0.34, 7, RED, 1);
  p.figure(w * 0.52, tb + 1, h * 0.34, { hat: 'fedora', rim: '#b08aff', face: 1 });
  p.vignette(0.5);
};

const phone: Scene = (p) => {
  const { w, h } = p, c = p.ctx;
  p.sky(['#05060e', '#0a0c1c', '#04050a']);
  // City lights, out of focus
  for (let i = 0; i < 26; i++) { const col = p.pick([WARM, PINK, CYAN, BLUE, SODIUM, RED]); p.glow(p.r(w), p.r(h * 0.6), p.r(8, 26), col, p.r(0.08, 0.22)); }
  // Table edge
  p.rect(0, h * 0.74, w, h * 0.26, '#07080e');
  p.rect(0, h * 0.74, w, 1.5, 'rgba(255,255,255,0.08)');
  // A burner phone, ringing
  const ring = (p.t * 1.1) % 1;
  c.save();
  c.translate(w * 0.5, h * 0.5);
  c.rotate(-0.12 + Math.sin(p.t * 38) * 0.012 * (Math.sin(p.t * 3.2) > 0 ? 1 : 0));
  const pw = h * 0.44, ph = h * 0.78;
  c.fillStyle = '#0b0c12'; roundRect(c, -pw / 2, -ph / 2, pw, ph, 9); c.fill();
  const g = c.createLinearGradient(0, -ph / 2, 0, ph / 2);
  g.addColorStop(0, '#1a3a5c'); g.addColorStop(1, '#0c1a30');
  c.fillStyle = g; roundRect(c, -pw / 2 + 4, -ph / 2 + 8, pw - 8, ph - 22, 5); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.85)'; c.font = `600 ${h * 0.065}px ${NEON_FONT}`; c.textAlign = 'center';
  c.fillText('UNKNOWN', 0, -ph * 0.2);
  c.fillStyle = 'rgba(255,255,255,0.45)'; c.font = `${h * 0.045}px "IBM Plex Mono", monospace`;
  c.fillText('no caller ID', 0, -ph * 0.1);
  for (let i = 0; i < 3; i++) { const rr = ((ring + i / 3) % 1); c.strokeStyle = rgba(GREEN, (1 - rr) * 0.7); c.lineWidth = 1.5; c.beginPath(); c.arc(0, ph * 0.14, h * 0.05 + rr * h * 0.13, 0, Math.PI * 2); c.stroke(); }
  c.fillStyle = GREEN; c.beginPath(); c.arc(0, ph * 0.14, h * 0.05, 0, Math.PI * 2); c.fill();
  c.restore();
  p.glow(w * 0.5, h * 0.5, h * 0.7, '#3a7ac8', 0.3);
  p.glow(w * 0.5, h * 0.78, h * 0.4, '#3a7ac8', 0.25);
  p.vignette(0.6);
};

const hangar: Scene = (p) => {
  const { w, h } = p, G = h * 0.76;
  p.sky(['#03040c', '#0a1030', '#1f2452']);
  p.stars(70, G, 0.85);
  p.ridge(G, h * 0.03, h * 0.14, '#070a18', 60);
  // The hangar: one work lamp inside
  const hx = w * 0.3, hw = w * 0.44, hh = h * 0.46;
  const c = p.ctx;
  c.fillStyle = '#080a14'; c.beginPath(); c.ellipse(hx, G, hw / 2, hh, 0, Math.PI, 0); c.fill();
  c.fillStyle = rgba(WARM, 0.85); c.beginPath(); c.ellipse(hx, G, hw * 0.34, hh * 0.68, 0, Math.PI, 0); c.fill();
  p.glow(hx, G - hh * 0.3, hw * 0.6, WARM, 0.45);
  p.light(hx, G, hw * 0.5, WARM, 0.5);
  p.figure(hx - hw * 0.1, G + 1, h * 0.24, { color: '#140c04' });
  p.rect(hx + hw * 0.03, G - h * 0.09, h * 0.11, h * 0.09, '#140c04');
  p.ground(G, '#0a0c16', '#020308');
  // A small plane with no tail number
  const px = w * 0.74, py = G - h * 0.05;
  c.fillStyle = INK;
  c.beginPath(); c.ellipse(px, py - h * 0.03, w * 0.13, h * 0.035, -0.05, 0, Math.PI * 2); c.fill();
  p.poly([px - w * 0.12, py - h * 0.04, px - w * 0.15, py - h * 0.13, px - w * 0.1, py - h * 0.13, px - w * 0.06, py - h * 0.04], INK);
  p.rect(px - w * 0.03, py - h * 0.055, w * 0.16, 2.5, INK);
  p.line(px - w * 0.02, py, px - w * 0.02, py + h * 0.05, INK, 1.5); p.line(px + w * 0.07, py, px + w * 0.07, py + h * 0.05, INK, 1.5);
  if (Math.sin(p.t * 4) > 0.3) p.glow(px + w * 0.13, py - h * 0.03, 6, GREEN, 0.9);
  // Runway lights running off toward nothing
  for (let i = 0; i < 9; i++) { const t = i / 8, y = G + 4 + t * t * (h - G - 6); p.light(w * (0.55 + t * 0.5), y, 3 + t * 5, BLUE, 0.8); p.light(w * (0.5 - t * 0.6), y, 3 + t * 5, BLUE, 0.8); }
  p.reflections(0.6);
  p.vignette(0.5);
};

const truck: Scene = (p) => {
  const { w, h } = p, G = h * 0.8;
  p.sky(['#2a1a5e', '#8a3a8a', '#ff7a8a', '#ffc890']);
  p.glow(w * 0.75, G, w * 0.5, '#ffb070', 0.5);
  // A quiet street of small houses
  for (let i = 0; i < 6; i++) {
    const x = i * w * 0.19 - 10, bw = w * 0.15, bh = h * p.r(0.16, 0.24);
    p.rect(x, G - bh, bw, bh, '#2a1440');
    p.poly([x - 4, G - bh, x + bw + 4, G - bh, x + bw / 2, G - bh - h * 0.1], '#22103a');
    p.pane(x + bw * 0.25, G - bh * 0.7, bw * 0.2, bh * 0.28, WARM, 0.7);
  }
  for (const tx of [0.12, 0.47, 0.9]) { p.rect(w * tx - 1.5, G - h * 0.2, 3, h * 0.2, '#1a0c2a'); p.circle(w * tx, G - h * 0.26, h * 0.1, '#241040'); }
  p.ground(G, '#2a1a40', '#100818');
  // The truck: cream and pink, a cone on the roof
  const x = w * 0.48, L = w * 0.42;
  p.car(x, G + 2, L, { kind: 'van', paint: '#f4e2d4', lights: false });
  p.rect(x - L * 0.5, G - L * 0.2, L * 0.86, L * 0.06, '#ff7aa8');
  p.pane(x - L * 0.36, G - L * 0.44, L * 0.36, L * 0.17, '#fff2b0', 0.95);
  for (let i = 0; i < 6; i++) p.rect(x - L * 0.38 + i * L * 0.068, G - L * 0.5, L * 0.034, L * 0.06, i % 2 ? '#ff7aa8' : '#ffffff');
  p.poly([x - L * 0.12, G - L * 0.56, x + L * 0.0, G - L * 0.56, x - L * 0.06, G - L * 0.42], '#e0a060');
  p.circle(x - L * 0.06, G - L * 0.6, L * 0.065, '#ffb0c8'); p.circle(x - L * 0.06, G - L * 0.68, L * 0.05, '#fff6e0');
  p.light(x + L * 0.5, G - L * 0.12, L * 0.12, '#fff2c8', 0.8);
  // The jingle
  const c = p.ctx;
  c.font = `${h * 0.11}px sans-serif`; c.textAlign = 'center';
  for (let i = 0; i < 4; i++) { const ph = (p.t * 0.3 + i / 4) % 1; c.fillStyle = `rgba(255,255,255,${(1 - ph) * 0.8})`; c.fillText(i % 2 ? '♪' : '♫', x - L * 0.1 + Math.sin(ph * 6 + i) * 12 + i * 8, G - L * 0.72 - ph * h * 0.3); }
  p.figure(x + L * 0.72, G + 2, h * 0.34, { coat: false, color: '#1a0c2a', rim: '#ffb070', face: -1, arm: 'up' });
  p.reflections(0.5);
  p.vignette(0.35);
};

const island: Scene = (p) => {
  const { w, h } = p, G = h * 0.64;
  p.sky(['#1a1050', '#6a2a7a', '#ff6a6a', '#ffc070']);
  p.stars(20, h * 0.25, 0.5);
  const sx = w * 0.3;
  p.glow(sx, G, w * 0.5, '#ffb060', 0.6);
  p.ctx.save(); p.ctx.beginPath(); p.ctx.rect(0, 0, w, G); p.ctx.clip();
  p.circle(sx, G + h * 0.02, h * 0.15, '#fff0c0');
  p.ctx.restore();
  p.water(G, '#7a3a6a', '#140a2a', '#ffd9a0');
  for (let i = 0; i < 14; i++) { const y = G + 2 + i * (h - G) / 15, ww = 10 + i * 5 + Math.sin(p.t * 1.8 + i) * 5; p.rect(sx - ww / 2, y, ww, 1.4, rgba('#fff0c0', 0.6 - i * 0.035)); }
  // The island
  const ix = w * 0.68;
  p.ctx.fillStyle = '#0a0618'; p.ctx.beginPath(); p.ctx.ellipse(ix, G + 2, w * 0.24, h * 0.09, 0, Math.PI, 0); p.ctx.fill();
  p.palm(ix - w * 0.1, G - h * 0.05, h * 0.34, 0.12, '#0a0618');
  p.palm(ix + w * 0.02, G - h * 0.08, h * 0.42, -0.1, '#0a0618');
  p.palm(ix + w * 0.12, G - h * 0.05, h * 0.3, 0.2, '#0a0618');
  p.rect(ix - w * 0.03, G - h * 0.13, w * 0.07, h * 0.06, '#0a0618');
  p.light(ix, G - h * 0.1, 10, WARM, 0.95);
  p.reflections(0.8);
  p.vignette(0.4);
};

const desert: Scene = (p, o) => {
  const { w, h } = p, G = h * 0.78;
  const asia = o.city === 'kabul' || o.city === 'kandahar';
  p.sky(asia ? ['#0a0a22', '#3a2850', '#a8603a', '#f0b060'] : ['#03040e', '#0c1038', '#3a1f5a', '#a84a4a']);
  p.stars(asia ? 30 : 90, G * 0.8, 0.9);
  if (!asia) p.moon(w * 0.84, h * 0.16, h * 0.05);
  p.ridge(G, h * 0.18, h * 0.42, asia ? '#3a2030' : '#160f2e', 70, !asia);
  p.ridge(G, h * 0.06, h * 0.2, asia ? '#22121e' : '#0c0a1e', 50, !asia);
  p.ground(G, asia ? '#1e1016' : '#0c0916', '#040308');
  // One building with a light on
  const bx = w * 0.34, bw = w * 0.3, bh = h * 0.2;
  p.rect(bx, G - bh, bw, bh, '#07050c');
  p.rect(bx - 3, G - bh - 3, bw + 6, 4, '#0c0914');
  p.pane(bx + bw * 0.4, G - bh * 0.72, bw * 0.16, bh * 0.72, WARM, 0.9);
  p.pane(bx + bw * 0.1, G - bh * 0.7, bw * 0.16, bh * 0.3, WARM, 0.5);
  p.light(bx + bw * 0.48, G, bw * 0.5, WARM, 0.5);
  if (asia) {
    // A well and a bare tree
    p.rect(w * 0.74, G - h * 0.07, w * 0.07, h * 0.07, '#07050c');
    p.line(w * 0.745, G - h * 0.07, w * 0.745, G - h * 0.2, '#07050c', 2); p.line(w * 0.805, G - h * 0.07, w * 0.805, G - h * 0.2, '#07050c', 2);
    p.line(w * 0.735, G - h * 0.2, w * 0.815, G - h * 0.2, '#07050c', 2);
    p.line(w * 0.14, G, w * 0.15, G - h * 0.3, '#07050c', 2.5); p.line(w * 0.15, G - h * 0.2, w * 0.2, G - h * 0.34, '#07050c', 1.5); p.line(w * 0.148, G - h * 0.24, w * 0.1, G - h * 0.36, '#07050c', 1.5);
  } else {
    p.neon('TACOS', bx + bw * 0.5, G - bh - h * 0.1, h * 0.1, PINK, { flicker: 4 });
    p.cactus(w * 0.14, G, h * 0.26); p.cactus(w * 0.82, G, h * 0.34); p.cactus(w * 0.9, G, h * 0.16);
  }
  p.figure(bx + bw * 0.78, G + 1, h * 0.22, { hat: asia ? 'none' : 'fedora', rim: WARM, face: -1 });
  p.fog(G, h * 0.16, asia ? '#f0b060' : '#5a3a7a', 0.15);
  p.reflections(0.4);
  p.vignette(0.5);
};

const market: Scene = (p) => {
  const { w, h } = p, G = h * 0.92;
  p.sky(['#12041a', '#2a0a2e', '#3a1420']);
  farCity(p, h * 0.62, h * 0.4, '#1a0a26', '#ffcf80', 0.35);
  // Stalls either side, lit from underneath
  for (const [x0, x1, col] of [[0, 0.34, '#b8242a'], [0.36, 0.64, '#1f6a6a'], [0.66, 1, '#b87a1a']] as const) {
    p.poly([w * x0, h * 0.44, w * x1, h * 0.44, w * (x1 - 0.02), h * 0.34, w * (x0 + 0.02), h * 0.34], col);
    for (let x = w * x0; x < w * x1; x += 12) p.poly([x, h * 0.44, x + 6, h * 0.44, x + 6 - (x - w * (x0 + x1) / 2) * 0.03, h * 0.34, x - (x - w * (x0 + x1) / 2) * 0.03, h * 0.34], 'rgba(255,255,255,0.14)');
    p.glow(w * (x0 + x1) / 2, h * 0.6, w * 0.22, '#ffcf80', 0.5);
    p.rect(w * x0 + 4, h * 0.7, w * (x1 - x0) - 8, G - h * 0.7, '#14080c');
  }
  // Three strings of lanterns
  const lantern = ['#ff5a3a', '#ffb03a', '#ffe07a', '#ff3d8b'];
  for (let s = 0; s < 3; s++) {
    const y0 = h * (0.08 + s * 0.08), sag = h * 0.08;
    p.ctx.strokeStyle = 'rgba(0,0,0,0.6)'; p.ctx.lineWidth = 1; p.ctx.beginPath(); p.ctx.moveTo(0, y0); p.ctx.quadraticCurveTo(w / 2, y0 + sag * 2, w, y0); p.ctx.stroke();
    for (let i = 1; i < 12; i++) {
      const t = (i + s * 0.33) / 12, x = t * w, y = y0 + 4 * t * (1 - t) * sag + Math.sin(p.t * 1.2 + i + s) * 1.2, col = p.pick(lantern);
      p.glow(x, y + 4, 13, col, 0.7);
      p.ctx.fillStyle = col; p.ctx.beginPath(); p.ctx.ellipse(x, y + 4, 3.2, 4.2, 0, 0, Math.PI * 2); p.ctx.fill();
    }
  }
  p.neon('44', w * 0.5, h * 0.39, h * 0.075, '#ffe07a');
  p.smoke(w * 0.2, h * 0.68, 5, '#fff0e0', h * 0.4, 0.14);
  p.smoke(w * 0.82, h * 0.68, 5, '#fff0e0', h * 0.4, 0.14);
  // The crowd
  for (let i = 0; i < 13; i++) p.bust(w * (0.02 + i * 0.08) + p.r(-6, 6), G + p.r(0, h * 0.06), h * p.r(0.075, 0.11), '#07030a', p.r() < 0.2);
  p.rect(0, G + h * 0.02, w, h, '#07030a');
  p.vignette(0.5);
};

const canal: Scene = (p) => {
  const { w, h } = p, G = h * 0.62;
  p.sky(['#061420', '#0f3a52', '#3a7a82', '#f0b878']);
  p.stars(14, h * 0.2, 0.4);
  // A row of narrow houses, each with its own gable
  let x = -6;
  const c = p.ctx;
  while (x < w + 10) {
    const bw = p.r(w * 0.07, w * 0.11), bh = p.r(h * 0.3, h * 0.44), top = G - bh, kind = p.r(), col = p.pick(['#10141e', '#161018', '#0c1618', '#18120e']);
    c.fillStyle = col; c.fillRect(x, top, bw, bh);
    c.beginPath();
    if (kind < 0.4) { c.moveTo(x, top); c.lineTo(x + bw / 2, top - bw * 0.5); c.lineTo(x + bw, top); }
    else if (kind < 0.75) { c.moveTo(x, top); c.lineTo(x + bw * 0.2, top); c.lineTo(x + bw * 0.2, top - bw * 0.18); c.lineTo(x + bw * 0.38, top - bw * 0.18); c.lineTo(x + bw * 0.38, top - bw * 0.36); c.lineTo(x + bw * 0.62, top - bw * 0.36); c.lineTo(x + bw * 0.62, top - bw * 0.18); c.lineTo(x + bw * 0.8, top - bw * 0.18); c.lineTo(x + bw * 0.8, top); c.lineTo(x + bw, top); }
    else { c.moveTo(x, top); c.quadraticCurveTo(x + bw * 0.15, top - bw * 0.1, x + bw * 0.3, top - bw * 0.35); c.quadraticCurveTo(x + bw / 2, top - bw * 0.6, x + bw * 0.7, top - bw * 0.35); c.quadraticCurveTo(x + bw * 0.85, top - bw * 0.1, x + bw, top); }
    c.closePath(); c.fill();
    for (let wy = top + 6; wy < G - 8; wy += h * 0.085) for (let i = 0; i < 3; i++) {
      const lit = p.r() < 0.55, a = p.r(0.5, 1);
      if (lit) { const wx = x + bw * (0.14 + i * 0.27); c.fillStyle = rgba('#ffd890', a); c.fillRect(wx, wy, bw * 0.17, h * 0.05); p.light(wx + bw * 0.08, wy, 3, '#ffd890', 0.25); }
    }
    x += bw + 1;
  }
  p.rect(0, G - 2, w, 4, '#05080c');
  p.water(G, '#0c2a36', '#02080c', '#ffd890');
  // Bridge, with a string of lights and a parked bike
  const bx = w * 0.72, br = w * 0.17;
  c.fillStyle = '#05080c'; c.beginPath(); c.moveTo(bx - br * 1.3, G - 2); c.quadraticCurveTo(bx, G - h * 0.2, bx + br * 1.3, G - 2); c.lineTo(bx + br * 1.3, G + h * 0.04); c.lineTo(bx + br * 0.75, G + h * 0.04);
  c.quadraticCurveTo(bx, G - h * 0.1, bx - br * 0.75, G + h * 0.04); c.lineTo(bx - br * 1.3, G + h * 0.04); c.closePath(); c.fill();
  for (let i = 0; i <= 8; i++) { const t = i / 8, lx = bx - br * 1.1 + t * br * 2.2, ly = G - 4 - 4 * t * (1 - t) * h * 0.1; p.light(lx, ly, 5, WARM, 0.9); }
  c.strokeStyle = '#05080c'; c.lineWidth = 1.3;
  for (const dx of [-5, 5]) { c.beginPath(); c.arc(bx + dx, G - h * 0.125, 4, 0, Math.PI * 2); c.stroke(); }
  p.line(bx - 5, G - h * 0.125, bx + 1, G - h * 0.17, '#05080c', 1.3); p.line(bx + 1, G - h * 0.17, bx + 5, G - h * 0.125, '#05080c', 1.3);
  // Houseboat
  const hy = G + h * 0.05 + Math.sin(p.t * 0.9) * 1;
  p.rect(w * 0.1, hy - h * 0.09, w * 0.3, h * 0.09, '#0a0f14');
  p.rect(w * 0.08, hy, w * 0.34, h * 0.03, '#05080c');
  for (let i = 0; i < 4; i++) p.rect(w * (0.125 + i * 0.065), hy - h * 0.065, w * 0.04, h * 0.04, rgba('#ffd890', 0.95));
  p.light(w * 0.25, hy - h * 0.04, w * 0.14, '#ffd890', 0.5);
  p.smoke(w * 0.37, hy - h * 0.1, 4, '#d8e8f0', h * 0.2, 0.12);
  p.reflections(1.1);
  p.vignette(0.45);
};

/** Your own stash house at night: the default backdrop for fights and anything without a place of its own */
const street: Scene = (p, o) => {
  cityScape(p, o.city || 'atlanta', { heat: o.heat });
};

const SCENES: Record<string, Scene> = {
  alley, corner, car, cops, diner, bar, office, home, kitchen, docks, yacht, lab, hospital, rooftop, phone, hangar, truck,
  island, desert, market, canal, street,
};

export const SCENE_IDS = Object.keys(SCENES);

// ============================================
// CITIES
// ============================================
type Biome = 'metro' | 'coast' | 'industrial' | 'forest' | 'mountain' | 'desert' | 'canal' | 'port' | 'temple';

interface CityLook {
  sky: string[];
  biome: Biome;
  /** Building and window colours */
  ink: string;
  win: string;
  /** Height of the tallest towers as a share of the picture */
  tall: number;
  lit: number;
  sun?: string;
  moon?: boolean;
  stars?: number;
  rain?: boolean;
  haze: string;
}

const CITY_LOOK: Record<string, CityLook> = {
  miami: { sky: ['#1a0a4a', '#7a1f7a', '#ff5c8a', '#ffb870'], biome: 'coast', ink: '#12082a', win: '#ffe0a0', tall: 0.5, lit: 0.5, sun: '#ffd9a0', haze: '#ff6a9a' },
  nyc: { sky: ['#04060f', '#0a1840', '#22408a'], biome: 'metro', ink: '#070b1c', win: '#ffd9a0', tall: 0.82, lit: 0.55, moon: true, stars: 30, haze: '#3a5ac8' },
  la: { sky: ['#1f0f4a', '#7a2a6a', '#ff7a4a', '#ffc870'], biome: 'coast', ink: '#160a26', win: '#ffe0a0', tall: 0.42, lit: 0.45, sun: '#ffe0a0', haze: '#ff8a5a' },
  chicago: { sky: ['#050c1c', '#10305e', '#3a6a9a'], biome: 'metro', ink: '#060e1e', win: '#cfe2ff', tall: 0.78, lit: 0.5, stars: 20, haze: '#4a80c0' },
  detroit: { sky: ['#0e0808', '#3a1a12', '#8a4420', '#c88040'], biome: 'industrial', ink: '#0c0707', win: '#ffb060', tall: 0.5, lit: 0.25, haze: '#a85a2a' },
  atlanta: { sky: ['#120a30', '#4a1f6a', '#c85a7a', '#ffa870'], biome: 'metro', ink: '#100824', win: '#ffe0a0', tall: 0.62, lit: 0.45, haze: '#c85a8a' },
  houston: { sky: ['#140e06', '#4a3010', '#b8742a', '#f0b050'], biome: 'industrial', ink: '#0e0a05', win: '#ffd080', tall: 0.58, lit: 0.4, haze: '#c88a3a' },
  portland: { sky: ['#06120e', '#0e2c24', '#2a5a4c'], biome: 'forest', ink: '#050f0c', win: '#ffe0a0', tall: 0.4, lit: 0.4, rain: true, haze: '#3a7a68' },
  medellin: { sky: ['#06140e', '#103a2a', '#3a8a5a', '#f0c870'], biome: 'mountain', ink: '#06120c', win: '#ffe0a0', tall: 0.36, lit: 0.6, haze: '#5aaa70' },
  bogota: { sky: ['#070c1c', '#1a2850', '#4a5e8a', '#a8a0b8'], biome: 'mountain', ink: '#080c18', win: '#ffe6b0', tall: 0.4, lit: 0.5, stars: 15, haze: '#6a7aa8' },
  caracas: { sky: ['#1a0606', '#5e1414', '#c8482a', '#ffb060'], biome: 'mountain', ink: '#140606', win: '#ffd080', tall: 0.5, lit: 0.6, sun: '#ffd080', haze: '#d85a3a' },
  tijuana: { sky: ['#180a22', '#5e1f4c', '#e0603a', '#ffc470'], biome: 'desert', ink: '#120818', win: '#ffd080', tall: 0.22, lit: 0.55, sun: '#ffd9a0', haze: '#e0704a' },
  sinaloa: { sky: ['#03050e', '#0c1234', '#2a2f66'], biome: 'desert', ink: '#06081a', win: '#ffd080', tall: 0.16, lit: 0.4, moon: true, stars: 90, haze: '#3a3f7a' },
  kabul: { sky: ['#1c1408', '#5e4318', '#c89a48', '#ffe2a8'], biome: 'mountain', ink: '#161006', win: '#ffe6b0', tall: 0.18, lit: 0.35, sun: '#fff0c8', haze: '#d8a850' },
  kandahar: { sky: ['#1c0a06', '#6a2610', '#d0622a', '#ffb468'], biome: 'desert', ink: '#140805', win: '#ffd080', tall: 0.14, lit: 0.3, sun: '#ffd9a0', haze: '#e0703a' },
  amsterdam: { sky: ['#061420', '#0f3a52', '#3a7a82', '#f0b878'], biome: 'canal', ink: '#0a1218', win: '#ffd890', tall: 0.36, lit: 0.55, haze: '#4a8a92' },
  marseille: { sky: ['#0a1238', '#2a408e', '#c86a8e', '#ffc494'], biome: 'port', ink: '#0a0e24', win: '#ffe0a0', tall: 0.3, lit: 0.5, sun: '#ffe0b0', haze: '#c87a9a' },
  bangkok: { sky: ['#1a0624', '#6a1254', '#ff4d7a', '#ffc450'], biome: 'temple', ink: '#14061c', win: '#ffd080', tall: 0.6, lit: 0.6, sun: '#ffe090', haze: '#ff5a8a' },
  lagos: { sky: ['#1c0e05', '#7a3c10', '#e88c2a', '#ffd478'], biome: 'port', ink: '#140a04', win: '#ffd080', tall: 0.34, lit: 0.5, sun: '#fff0b0', haze: '#f09a3a' },
};

/** A city's skyline. Sirens appear at the street as heat climbs; a helicopter joins near the top. */
export function cityScape(p: Painter, cityId: string, o: { heat?: number } = {}): void {
  const look = CITY_LOOK[cityId] || CITY_LOOK.nyc;
  const { w, h } = p;
  const heat = o.heat ?? 0;
  const watery = look.biome === 'coast' || look.biome === 'canal' || look.biome === 'port' || cityId === 'chicago';
  const G = watery ? h * 0.76 : h * 0.9;
  const far = mix(look.ink, look.haze, 0.38), mid = mix(look.ink, look.haze, 0.16);

  p.sky(look.sky, G);
  if (look.stars) p.stars(look.stars, G * 0.7, 0.8);
  if (look.moon) p.moon(w * 0.82, h * 0.2, h * 0.055);
  if (look.sun) {
    const sx = w * 0.72;
    p.glow(sx, G, w * 0.45, look.sun, 0.5);
    p.ctx.save(); p.ctx.beginPath(); p.ctx.rect(0, 0, w, G); p.ctx.clip();
    p.circle(sx, G - h * 0.04, h * 0.1, look.sun);
    p.ctx.restore();
  }

  // Far layer: hills or a hazy second skyline
  if (look.biome === 'mountain' || look.biome === 'desert') {
    p.ridge(G, h * 0.3, h * 0.62, far, w * 0.14, look.biome === 'desert' && cityId !== 'kandahar');
    p.ridge(G, h * 0.14, h * 0.36, mid, w * 0.1);
    if (look.biome === 'mountain') {
      // Lights of the neighbourhoods climbing the hillsides
      for (let i = 0; i < Math.round(w / 5); i++) { const x = p.r(w), y = G - p.r(h * 0.04, h * 0.3), a = p.r(0.3, 0.9); p.rect(x, y, 1.5, 1.5, rgba(look.win, a * look.lit * 1.4)); }
    }
  } else {
    p.skyline({ base: G, min: h * look.tall * 0.25, max: h * look.tall * 0.75, color: far, win: look.win, lit: look.lit * 0.5, wMin: w * 0.02, wMax: w * 0.06, cell: 4, antenna: 0.05 });
  }
  p.fog(G - h * 0.08, h * 0.3, look.haze, 0.22);

  // The city itself
  const c = p.ctx;
  switch (look.biome) {
    case 'metro':
      p.skyline({ base: G, min: h * look.tall * 0.3, max: h * look.tall, color: mid, win: look.win, lit: look.lit, wMin: w * 0.025, wMax: w * 0.065, antenna: 0.3 });
      p.skyline({ base: G, min: h * 0.06, max: h * look.tall * 0.45, color: look.ink, win: look.win, lit: look.lit * 0.8, wMin: w * 0.035, wMax: w * 0.09 });
      break;
    case 'coast':
      p.skyline({ base: G, min: h * 0.08, max: h * look.tall, color: mid, win: look.win, lit: look.lit, wMin: w * 0.03, wMax: w * 0.07, gap: 0.15 });
      for (let i = 0; i < 7; i++) p.palm(p.r(w), G + 2, h * p.r(0.3, 0.52), p.r(-0.2, 0.2), look.ink);
      break;
    case 'industrial': {
      p.skyline({ base: G, min: h * 0.1, max: h * look.tall, color: mid, win: look.win, lit: look.lit, wMin: w * 0.03, wMax: w * 0.08, gap: 0.1 });
      for (let i = 0; i < 5; i++) {
        const x = w * (0.08 + i * 0.2) + p.r(-10, 10), sh = h * p.r(0.34, 0.56);
        p.rect(x, G - sh, w * 0.012 + 2, sh, look.ink);
        if (cityId === 'houston' && i % 2 === 0) { p.glow(x + 2, G - sh - 4, h * 0.12, '#ff8a2a', 0.8 + 0.2 * Math.sin(p.t * 9 + i)); p.circle(x + 2, G - sh - 3, 2.5, '#fff0c0'); }
        else p.smoke(x + 2, G - sh, 6, mix(look.haze, '#000000', 0.3), h * 0.4, 0.3);
      }
      p.skyline({ base: G, min: h * 0.05, max: h * 0.2, color: look.ink, win: look.win, lit: look.lit * 0.6, wMin: w * 0.05, wMax: w * 0.12 });
      break;
    }
    case 'forest': {
      p.skyline({ base: G, min: h * 0.1, max: h * look.tall, color: mid, win: look.win, lit: look.lit, wMin: w * 0.03, wMax: w * 0.07, gap: 0.2 });
      // A steel bridge across the river
      c.strokeStyle = look.ink; c.lineWidth = 2;
      c.beginPath(); c.moveTo(w * 0.36, G - h * 0.1); c.lineTo(w * 0.8, G - h * 0.1);
      c.moveTo(w * 0.42, G - h * 0.1); c.quadraticCurveTo(w * 0.58, G - h * 0.42, w * 0.74, G - h * 0.1); c.stroke();
      c.lineWidth = 1;
      for (let i = 0; i <= 8; i++) { const t = i / 8, x = w * (0.42 + t * 0.32); c.beginPath(); c.moveTo(x, G - h * 0.1); c.lineTo(x, G - h * 0.1 - 4 * t * (1 - t) * h * 0.32 * 0.5); c.stroke(); }
      p.rect(w * 0.42, G - h * 0.1, 3, h * 0.1, look.ink); p.rect(w * 0.74, G - h * 0.1, 3, h * 0.1, look.ink);
      for (let i = 0; i < 22; i++) p.pine(p.r(w), G + 2, h * p.r(0.18, 0.4), look.ink);
      break;
    }
    case 'mountain': {
      p.skyline({ base: G, min: h * 0.05, max: h * look.tall, color: look.ink, win: look.win, lit: look.lit, wMin: w * 0.02, wMax: w * 0.06, gap: 0.12, antenna: 0.05 });
      if (cityId === 'kabul') { p.rect(w * 0.3, G - h * 0.36, 3, h * 0.36, look.ink); p.circle(w * 0.3 + 1.5, G - h * 0.37, 4, look.ink); p.poly([w * 0.36, G, w * 0.5, G, w * 0.5, G - h * 0.14, w * 0.36, G - h * 0.14], look.ink); c.fillStyle = look.ink; c.beginPath(); c.arc(w * 0.43, G - h * 0.14, w * 0.045, Math.PI, 0); c.fill(); }
      if (cityId === 'bogota') { p.rect(w * 0.2, G - h * 0.52, 2, h * 0.08, look.ink); p.rect(w * 0.19, G - h * 0.5, w * 0.02 + 2, 2, look.ink); }
      break;
    }
    case 'desert': {
      p.skyline({ base: G, min: h * 0.04, max: h * look.tall, color: look.ink, win: look.win, lit: look.lit, wMin: w * 0.03, wMax: w * 0.08, gap: 0.3, antenna: 0 });
      if (cityId === 'kandahar') for (let i = 0; i < 3; i++) p.palm(w * (0.2 + i * 0.3) + p.r(-10, 10), G + 2, h * p.r(0.2, 0.3), 0.1, look.ink);
      else for (let i = 0; i < 5; i++) p.cactus(p.r(w), G + 2, h * p.r(0.14, 0.3), look.ink);
      if (cityId === 'tijuana') for (let x = 0; x < w; x += 5) p.rect(x, G - h * 0.12, 2, h * 0.12, rgba(look.ink, 0.9));
      break;
    }
    case 'canal': {
      let x = -6;
      while (x < w + 10) {
        const bw = p.r(w * 0.035, w * 0.06), bh = p.r(h * 0.22, h * look.tall), top = G - bh, kind = p.r();
        c.fillStyle = look.ink; c.fillRect(x, top, bw, bh);
        c.beginPath(); c.moveTo(x, top);
        if (kind < 0.5) c.lineTo(x + bw / 2, top - bw * 0.55);
        else { c.lineTo(x + bw * 0.25, top); c.lineTo(x + bw * 0.25, top - bw * 0.3); c.lineTo(x + bw * 0.75, top - bw * 0.3); c.lineTo(x + bw * 0.75, top); }
        c.lineTo(x + bw, top); c.closePath(); c.fill();
        for (let wy = top + 5; wy < G - 6; wy += 9) for (let i = 0; i < 2; i++) { const on = p.r() < look.lit, a = p.r(0.5, 1); if (on) { c.fillStyle = rgba(look.win, a); c.fillRect(x + bw * (0.2 + i * 0.4), wy, bw * 0.22, 5); } }
        x += bw + 1;
      }
      p.rect(w * 0.6, G - h * 0.62, 3, h * 0.62, look.ink); p.poly([w * 0.6 - 5, G - h * 0.5, w * 0.6 + 8, G - h * 0.5, w * 0.6 + 1.5, G - h * 0.7], look.ink);
      break;
    }
    case 'port': {
      p.skyline({ base: G, min: h * 0.06, max: h * look.tall, color: mid, win: look.win, lit: look.lit, wMin: w * 0.025, wMax: w * 0.06, gap: 0.1 });
      if (cityId === 'marseille') {
        // The basilica on its hill, and masts in the old port
        c.fillStyle = mid; c.beginPath(); c.moveTo(w * 0.1, G); c.quadraticCurveTo(w * 0.24, G - h * 0.3, w * 0.3, G - h * 0.34); c.quadraticCurveTo(w * 0.38, G - h * 0.3, w * 0.52, G); c.closePath(); c.fill();
        p.rect(w * 0.29, G - h * 0.5, w * 0.02, h * 0.16, look.ink); p.poly([w * 0.285, G - h * 0.5, w * 0.315, G - h * 0.5, w * 0.3, G - h * 0.58], look.ink);
        p.rect(w * 0.27, G - h * 0.4, w * 0.06, h * 0.06, look.ink);
        for (let i = 0; i < 16; i++) { const x = w * (0.45 + i * 0.035) + p.r(-3, 3), mh = h * p.r(0.12, 0.24); p.rect(x, G - mh, 1, mh, look.ink); p.rect(x - 4, G - 3, 9, 3, look.ink); }
      } else {
        p.crane(w * 0.18, G, h * 0.5, look.ink, 1); p.crane(w * 0.42, G, h * 0.42, look.ink, 1); p.crane(w * 0.86, G, h * 0.46, look.ink, -1);
        p.containers(w * 0.52, G, 7, 3, w * 0.03, h * 0.06);
      }
      break;
    }
    case 'temple': {
      p.skyline({ base: G, min: h * look.tall * 0.3, max: h * look.tall, color: mid, win: look.win, lit: look.lit, wMin: w * 0.025, wMax: w * 0.06, gap: 0.1, antenna: 0.2 });
      for (const [tx, th] of [[0.22, 0.5], [0.3, 0.34], [0.14, 0.34], [0.7, 0.42]] as const) {
        const x = w * tx, top = G - h * th;
        c.fillStyle = look.ink;
        c.beginPath(); c.moveTo(x - h * th * 0.2, G); c.quadraticCurveTo(x - h * th * 0.07, G - h * th * 0.5, x - 1, top); c.lineTo(x + 1, top); c.quadraticCurveTo(x + h * th * 0.07, G - h * th * 0.5, x + h * th * 0.2, G); c.closePath(); c.fill();
        for (let i = 1; i < 4; i++) p.rect(x - h * th * 0.16 * (1 - i / 5), G - h * th * i * 0.2, h * th * 0.32 * (1 - i / 5), 2, look.ink);
        p.glow(x, top, 5, '#ffd080', 0.9);
      }
      p.skyline({ base: G, min: h * 0.04, max: h * 0.16, color: look.ink, win: look.win, lit: look.lit, wMin: w * 0.03, wMax: w * 0.07 });
      break;
    }
  }

  // Street level: sirens when you're hot
  if (heat >= 55) {
    const n = heat >= 85 ? 3 : heat >= 70 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const x = w * (0.2 + i * 0.3) + Math.sin(p.t * 0.25 + i * 2) * w * 0.05;
      const on = Math.floor(p.t * 5 + i) % 2 === 0;
      p.light(x - 3, G - 3, h * 0.2, RED, on ? 0.9 : 0.25);
      p.light(x + 3, G - 3, h * 0.2, BLUE, on ? 0.25 : 0.9);
    }
  }
  if (heat >= 85) p.heli(w * (0.5 + 0.3 * Math.sin(p.t * 0.15)), h * 0.22, h * 0.04, look.ink);

  if (watery) {
    p.water(G, mix(look.sky[look.sky.length - 1], look.ink, 0.72), mix(look.ink, '#000000', 0.5), look.win);
    for (let i = 0; i < Math.round(w / 28); i++) p.light(p.r(w), G - 2, p.r(3, 6), look.win, p.r(0.3, 0.7));
    if (look.sun) for (let i = 0; i < 10; i++) { const y = G + 2 + i * (h - G) / 11, ww = 8 + i * 4 + Math.sin(p.t * 1.7 + i) * 4; p.rect(w * 0.72 - ww / 2, y, ww, 1.2, rgba(look.sun, 0.5 - i * 0.04)); }
    p.reflections(0.9);
  } else {
    p.ground(G, look.ink, '#020203');
    for (let i = 0; i < Math.round(w / 34); i++) p.light(p.r(w), G - 1, p.r(4, 8), i % 4 === 0 ? look.haze : look.win, p.r(0.4, 0.8));
    p.reflections(0.8);
  }
  if (look.rain) p.rain(Math.round(w / 5), -0.2, 0.22);
}

// ============================================
// TITLE
// ============================================
/** The menu backdrop: a rain-soaked city that fills the screen */
function titleScene(p: Painter): void {
  const { w, h } = p;
  const G = h * 0.84;
  const tall = h > w ? 0.42 : 0.6;
  p.sky(['#03040c', '#080d2c', '#1c1658', '#5a2478', '#c0486e'], G);
  p.stars(Math.round(w / 9), h * 0.42, 0.75);
  p.moon(w * 0.84, h > w ? h * 0.06 : h * 0.13, Math.min(w, h) * 0.035);
  p.glow(w * 0.5, G, w * 0.7, '#ff4d8a', 0.22);

  p.skyline({ base: G, min: h * tall * 0.35, max: h * tall, color: '#141446', win: '#ffcf90', lit: 0.3, wMin: w * 0.02, wMax: w * 0.05, cell: 5, antenna: 0.2 });
  p.fog(G - h * 0.16, h * 0.3, '#7a3a9a', 0.22);
  p.skyline({ base: G, min: h * tall * 0.2, max: h * tall * 0.72, color: '#0b0c2c', win: '#ffd9a0', lit: 0.45, wMin: w * 0.03, wMax: w * 0.07, cell: 6, antenna: 0.3 });
  p.fog(G - h * 0.06, h * 0.2, '#4a2a8a', 0.25);
  p.skyline({ base: G, min: h * tall * 0.1, max: h * tall * 0.42, color: '#05061a', win: '#9fd0ff', lit: 0.16, wMin: w * 0.04, wMax: w * 0.1, cell: 8 });

  // Signs along the street
  const sign = Math.max(11, Math.min(w, h) * 0.028);
  const signs: [string, number, number, string][] = [['HOTEL', 0.1, 0.25, PINK], ['PAWN', 0.31, 0.12, CYAN], ['LIQUOR', 0.69, 0.14, '#ffb03a'], ['24H', 0.9, 0.22, GREEN]];
  signs.forEach(([text, x, up, col], i) => p.neon(text, w * x, G - h * tall * up - sign, sign, col, { flicker: i + 1 }));

  p.heli(w * (0.5 + 0.42 * Math.sin(p.t * 0.07)), h * 0.16, Math.min(w, h) * 0.018, '#05061a');

  wetStreet(p, G, '#0c0a22');
  const lampH = Math.min(h * 0.2, 150);
  for (let i = 0; i < Math.ceil(w / 260) + 1; i++) p.lamp(w * 0.08 + i * 260, G + (h - G) * 0.12, lampH, SODIUM, i % 2 ? -1 : 1);
  p.figure(w * 0.08 + 262 + lampH * 0.1, G + (h - G) * 0.12 + 2, lampH * 0.62, { hat: 'fedora', rim: SODIUM, face: 1 });

  // A car comes through every so often
  const cycle = 14, ph = (p.t % cycle) / cycle;
  if (ph < 0.5) {
    const L = Math.min(w * 0.22, 230), x = -L + ph * 2 * (w + L * 2);
    p.car(x, G + (h - G) * 0.42, L, { lights: true });
  }
  p.reflections(1.1);
  p.rain(Math.round(w / 6), -0.2, 0.26);
  p.vignette(0.6);
}

// ============================================
// MOUNTING
// ============================================
function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function prefersStill(): boolean {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

type Draw = (p: Painter) => void;

const FRAME_MS = 1000 / 30;

/**
 * Size a canvas to its box and draw into it ~30 times a second until it
 * leaves the page. With reduced motion (or a hidden tab) it holds one frame.
 * Returns a function that stops it.
 */
function animate(canvas: HTMLCanvasElement, seed: number, draw: Draw, maxDpr = 2): () => void {
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return () => {};
  const painter = new Painter(ctx);
  let stopped = false, raf = 0, last = 0, w = 0, h = 0;
  const start = performance.now();

  const fit = (): boolean => {
    const box = canvas.getBoundingClientRect();
    const cw = Math.round(box.width), ch = Math.round(box.height);
    if (cw < 2 || ch < 2) return false;
    if (cw !== w || ch !== h) {
      w = cw; h = ch;
      const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return true;
  };
  const frame = (now: number) => {
    if (!fit()) return;
    painter.begin(w, h, (now - start) / 1000, seed);
    draw(painter);
  };
  const loop = (now: number) => {
    if (stopped) return;
    if (!canvas.isConnected) { stopped = true; return; }
    if (!document.hidden && now - last >= FRAME_MS - 2) { last = now; frame(now); }
    raf = requestAnimationFrame(loop);
  };

  frame(start);
  // The neon face may still be loading on the first frame
  document.fonts?.load(`20px ${NEON_FONT}`).then(() => { if (!stopped) frame(performance.now()); }).catch(() => {});
  if (!prefersStill()) raf = requestAnimationFrame(loop);
  else window.addEventListener('resize', () => { if (!stopped && canvas.isConnected) frame(performance.now()); });
  return () => { stopped = true; cancelAnimationFrame(raf); };
}

/** Draw a story scene into a canvas and keep it moving */
export function mountScene(canvas: HTMLCanvasElement, scene: string, o: SceneOptions = {}): () => void {
  const draw = SCENES[scene] || SCENES.alley;
  return animate(canvas, o.seed ?? hash(scene + (o.city || '')), p => draw(p, o));
}

/** Draw a city's skyline into a canvas and keep it moving */
export function mountCity(canvas: HTMLCanvasElement, cityId: string, o: { heat?: number } = {}): () => void {
  return animate(canvas, hash(cityId), p => { cityScape(p, cityId, o); p.vignette(0.35); });
}

/** The full-screen menu backdrop */
export function mountTitle(canvas: HTMLCanvasElement): () => void {
  return animate(canvas, 7, titleScene, 1.5);
}

const thumbs = new Map<string, string>();

/** A still picture of a city as a data URL (cached), for travel cards */
export function cityThumb(cityId: string, w = 320, h = 96): string {
  const key = `${cityId}:${w}x${h}`;
  const hit = thumbs.get(key);
  if (hit !== undefined) return hit;
  let url = '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w * 2; canvas.height = h * 2;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      const p = new Painter(ctx);
      p.begin(w, h, 2, hash(cityId));
      cityScape(p, cityId);
      url = canvas.toDataURL('image/jpeg', 0.82);
    }
  } catch { /* no canvas (tests, very old browsers): cards fall back to their colour bar */ }
  thumbs.set(key, url);
  return url;
}

const mounted = new WeakSet<HTMLCanvasElement>();

/** Start every <canvas data-scene> / <canvas data-city> under `root` that isn't running yet */
export function hydrateScenes(root: ParentNode = document): void {
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-scene], canvas[data-city]').forEach(canvas => {
    if (mounted.has(canvas)) return;
    mounted.add(canvas);
    const { scene, city, heat } = canvas.dataset;
    const opts = { city: city || undefined, heat: heat ? Number(heat) : undefined };
    if (scene) mountScene(canvas, scene, opts);
    else if (city) mountCity(canvas, city, opts);
  });
}
