// ============================================
// DRUG WARZ - Painter
// ============================================
// A small drawing kit for the game's illustrations: night skies, skylines
// with lit windows, rain, fog, neon, lamps, silhouettes, cars, water. Every
// picture in the game (story cards, city banners, the title) is composed from
// these in scenes.ts — no image files.
//
// Everything is redrawn each frame from a seeded random stream, so a scene is
// the same picture every frame except for the parts that read the clock
// (rain, flicker, strobes, smoke).

type RGB = [number, number, number];
const parsed = new Map<string, RGB>();

function rgb(hex: string): RGB {
  let v = parsed.get(hex);
  if (!v) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    parsed.set(hex, v);
  }
  return v;
}

/** Hex colour with alpha */
export function rgba(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
}

/** Blend two hex colours (0 = a, 1 = b) */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b);
  const m = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `rgb(${m(r1, r2)},${m(g1, g2)},${m(b1, b2)})`;
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable number from a string (city ids → seeds) */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export const INK = '#04050a';
export const SODIUM = '#ffb45e';
export const WARM = '#ffd9a0';
export const PINK = '#ff3d8b';
export const CYAN = '#3de2ff';
export const RED = '#ff453a';
export const BLUE = '#4a9eff';
export const GREEN = '#3ddc84';
export const VIOLET = '#b06bff';

export const NEON_FONT = '"Tilt Neon", "IBM Plex Mono", sans-serif';

export interface SkylineOptions {
  base: number;
  min: number;
  max: number;
  wMin?: number;
  wMax?: number;
  color: string;
  /** Window colour; omit for a plain silhouette */
  win?: string;
  /** Share of windows that are lit (0–1) */
  lit?: number;
  from?: number;
  to?: number;
  /** Chance of an empty lot between buildings */
  gap?: number;
  antenna?: number;
  /** Window cell size in px */
  cell?: number;
}

export interface FigureOptions {
  color?: string;
  hat?: 'fedora' | 'cap' | 'hood' | 'none';
  coat?: boolean;
  /** 1 faces right, -1 faces left */
  face?: 1 | -1;
  /** Edge light colour on the side the figure faces */
  rim?: string;
  arm?: 'down' | 'out' | 'up';
}

export interface CarOptions {
  color?: string;
  kind?: 'sedan' | 'cruiser' | 'suv' | 'van';
  flip?: boolean;
  lights?: boolean;
  /** Body paint for vans drawn in colour (ice-cream truck, ambulance) */
  paint?: string;
}

export class Painter {
  ctx: CanvasRenderingContext2D;
  w = 0;
  h = 0;
  /** Seconds since the scene started */
  t = 0;
  /** Where the ground starts, for reflections */
  groundY = 0;
  private rnd = mulberry(1);
  private lights: { x: number; color: string; r: number; a: number }[] = [];

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  begin(w: number, h: number, t: number, seed: number): void {
    this.w = w; this.h = h; this.t = t;
    this.rnd = mulberry(seed);
    this.lights = [];
    this.groundY = h;
    this.ctx.clearRect(0, 0, w, h);
  }

  /** Random number: r() in 0–1, r(a) in 0–a, r(a, b) in a–b */
  r(a = 1, b?: number): number {
    const v = this.rnd();
    return b === undefined ? v * a : a + v * (b - a);
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.rnd() * arr.length)];
  }

  // ---- sky ----
  /** Vertical gradient from the top of the picture down to `to` (default: the whole picture) */
  sky(colors: readonly string[], to = this.h): void {
    const g = this.ctx.createLinearGradient(0, 0, 0, to);
    colors.forEach((c, i) => g.addColorStop(i / Math.max(1, colors.length - 1), c));
    this.ctx.fillStyle = g;
    this.ctx.fillRect(0, 0, this.w, this.h);
  }

  stars(count: number, maxY: number, alpha = 0.8): void {
    const c = this.ctx;
    for (let i = 0; i < count; i++) {
      const x = this.r(this.w), y = this.r(maxY), s = this.r() < 0.12 ? 1.6 : 1, ph = this.r(6.28);
      const tw = 0.55 + 0.45 * Math.sin(this.t * 1.3 + ph);
      c.fillStyle = `rgba(255,255,255,${alpha * tw * (1 - y / maxY * 0.7)})`;
      c.fillRect(x, y, s, s);
    }
  }

  moon(x: number, y: number, r: number, color = '#f4ecd8'): void {
    this.glow(x, y, r * 5, color, 0.22);
    const c = this.ctx;
    c.fillStyle = color;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.08)';
    c.beginPath(); c.arc(x - r * 0.3, y - r * 0.2, r * 0.22, 0, Math.PI * 2); c.arc(x + r * 0.25, y + r * 0.3, r * 0.15, 0, Math.PI * 2); c.fill();
  }

  // ---- light ----
  /** Soft additive glow */
  glow(x: number, y: number, r: number, color: string, a = 1): void {
    if (r <= 0 || a <= 0) return;
    const c = this.ctx;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, a));
    g.addColorStop(0.35, rgba(color, a * 0.4));
    g.addColorStop(1, rgba(color, 0));
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }

  /** A glow that also shows up in the wet ground */
  light(x: number, y: number, r: number, color: string, a = 1): void {
    this.glow(x, y, r, color, a);
    this.lights.push({ x, color, r, a });
  }

  /** A beam: headlights, searchlights, lamp cones. `angle` in radians, 0 = pointing right */
  beam(x: number, y: number, angle: number, spread: number, len: number, color: string, a = 0.3): void {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    const g = c.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, rgba(color, a));
    g.addColorStop(1, rgba(color, 0));
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, -1.5); c.lineTo(len, -spread * len); c.lineTo(len, spread * len); c.lineTo(0, 1.5);
    c.closePath(); c.fill();
    c.restore();
  }

  // ---- shapes ----
  rect(x: number, y: number, w: number, h: number, color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, w, h);
  }

  poly(points: number[], color: string): void {
    const c = this.ctx;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath(); c.fill();
  }

  line(x1: number, y1: number, x2: number, y2: number, color: string, width = 1): void {
    const c = this.ctx;
    c.strokeStyle = color; c.lineWidth = width;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  }

  circle(x: number, y: number, r: number, color: string): void {
    const c = this.ctx;
    c.fillStyle = color;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }

  /** A row of buildings with lit windows. Windows flicker on and off over time, a few at a time. */
  skyline(o: SkylineOptions): void {
    const c = this.ctx;
    const wMin = o.wMin ?? 14, wMax = o.wMax ?? 34, cell = o.cell ?? 5;
    let x = o.from ?? -8;
    const to = o.to ?? this.w + 8;
    while (x < to) {
      const bw = this.r(wMin, wMax), bh = this.r(o.min, o.max);
      const skip = this.r() < (o.gap ?? 0);
      const cap = this.r(), ant = this.r(), antH = this.r(5, 16), lit = (o.lit ?? 0.4) * this.r(0.4, 1.5);
      if (skip) { x += bw * 0.5; continue; }
      const top = o.base - bh;
      c.fillStyle = o.color;
      c.fillRect(x, top, bw, bh + 2);
      if (cap < 0.35) c.fillRect(x + bw * 0.15, top - 3, bw * 0.4, 3);
      else if (cap < 0.5) c.fillRect(x + bw * 0.3, top - 6, bw * 0.4, 6);
      if (ant < (o.antenna ?? 0.12)) {
        c.fillRect(x + bw * 0.5, top - antH, 1, antH);
        if (Math.sin(this.t * 2.2 + x) > 0.2) this.glow(x + bw * 0.5, top - antH, 4, RED, 0.9);
      }
      if (o.win) {
        for (let wy = top + 4; wy < o.base - 3; wy += cell + 2) {
          for (let wx = x + 3; wx < x + bw - 3; wx += cell) {
            const on = this.r(), bright = this.r(), tw = this.r();
            if (on > lit) continue;
            // About one window in twelve goes dark for a while, then comes back
            if (tw < 0.08 && Math.sin(this.t * 0.6 + tw * 900) < -0.3) continue;
            c.fillStyle = rgba(o.win, 0.3 + bright * 0.7);
            c.fillRect(wx, wy, cell - 3, cell - 2);
          }
        }
      }
      x += bw + this.r(0, 2);
    }
  }

  /** A ragged ridge line filled down to `base` */
  ridge(base: number, min: number, max: number, color: string, step = 40, flat = false): void {
    const c = this.ctx;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-10, base);
    let x = -10;
    let y = base - this.r(min, max);
    c.lineTo(x, y);
    while (x < this.w + 10) {
      const nx = x + this.r(step * 0.5, step * 1.4);
      const ny = base - this.r(min, max);
      if (flat) { c.lineTo(x + (nx - x) * 0.2, ny); c.lineTo(nx - (nx - x) * 0.2, ny); }
      else c.lineTo(nx, ny);
      x = nx; y = ny;
    }
    c.lineTo(this.w + 10, base); c.closePath(); c.fill();
  }

  // ---- weather ----
  rain(count: number, slant = -0.18, alpha = 0.3): void {
    const c = this.ctx;
    c.strokeStyle = `rgba(190,210,255,${alpha})`;
    c.lineWidth = 1;
    c.beginPath();
    for (let i = 0; i < count; i++) {
      const x0 = this.r(this.w * 1.3), y0 = this.r(this.h), sp = this.r(260, 420), len = this.r(6, 14);
      const y = (y0 + this.t * sp) % (this.h + 20) - 10;
      const x = x0 + y * slant;
      c.moveTo(x, y); c.lineTo(x + len * slant, y + len);
    }
    c.stroke();
  }

  /** A drifting band of mist */
  fog(y: number, height: number, color: string, alpha = 0.25): void {
    const c = this.ctx;
    const g = c.createLinearGradient(0, y - height / 2, 0, y + height / 2);
    g.addColorStop(0, rgba(color, 0)); g.addColorStop(0.5, rgba(color, alpha)); g.addColorStop(1, rgba(color, 0));
    c.fillStyle = g;
    c.fillRect(0, y - height / 2, this.w, height);
    for (let i = 0; i < 3; i++) {
      const ph = this.r(6.28), sp = this.r(4, 10), ry = this.r(-0.2, 0.2);
      const x = ((this.r(this.w) + this.t * sp) % (this.w + 200)) - 100;
      c.save();
      c.translate(x, y + ry * height);
      c.scale(2.6, 0.5);
      this.glow(0, 0, height * 0.9, color, alpha * (0.5 + 0.3 * Math.sin(this.t * 0.4 + ph)));
      c.restore();
    }
  }

  /** Puffs rising from a point: exhaust, steam, chimney smoke */
  smoke(x: number, y: number, count: number, color: string, rise = 40, alpha = 0.22): void {
    const c = this.ctx;
    for (let i = 0; i < count; i++) {
      const off = this.r(), sway = this.r(-1, 1);
      const ph = (this.t * 0.22 + off) % 1;
      c.fillStyle = rgba(color, (1 - ph) * alpha);
      c.beginPath();
      c.arc(x + sway * 10 * ph + Math.sin(ph * 5 + off * 9) * 3, y - ph * rise, 3 + ph * rise * 0.28, 0, Math.PI * 2);
      c.fill();
    }
  }

  // ---- ground and water ----
  /** Wet pavement from `y` down. Call reflections() after the lights are placed. */
  ground(y: number, top: string, bottom: string): void {
    const c = this.ctx;
    this.groundY = y;
    const g = c.createLinearGradient(0, y, 0, this.h);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    c.fillStyle = g;
    c.fillRect(0, y, this.w, this.h - y);
  }

  /** Streaks under every light() placed so far */
  reflections(strength = 1): void {
    const c = this.ctx;
    const depth = this.h - this.groundY;
    if (depth <= 2) return;
    c.save();
    c.beginPath(); c.rect(0, this.groundY, this.w, depth); c.clip();
    for (const l of this.lights) {
      c.save();
      c.translate(l.x, this.groundY);
      c.scale(0.55, Math.max(1.2, depth / Math.max(8, l.r) * 1.4));
      this.glow(0, 0, l.r, l.color, Math.min(0.5, l.a * 0.45) * strength);
      c.restore();
    }
    c.restore();
  }

  /** Open water from `y` down, with moving glints */
  water(y: number, top: string, bottom: string, glint = '#ffffff'): void {
    this.ground(y, top, bottom);
    const c = this.ctx;
    const depth = this.h - y;
    for (let i = 0; i < Math.round(this.w / 7); i++) {
      const x = this.r(this.w), d = this.r(), len = this.r(4, 16), ph = this.r(6.28);
      const yy = y + 2 + d * d * depth;
      c.fillStyle = rgba(glint, (0.05 + 0.1 * d) * (0.5 + 0.5 * Math.sin(this.t * 1.6 + ph)));
      c.fillRect(x + Math.sin(this.t * 0.7 + ph) * 3, yy, len * (0.4 + d), 1);
    }
  }

  // ---- props ----
  lamp(x: number, base: number, height: number, color = SODIUM, dir: 1 | -1 = 1): void {
    const c = this.ctx;
    const top = base - height, hx = x + dir * height * 0.18;
    c.fillStyle = INK;
    c.fillRect(x - 1, top, 2, height);
    c.fillRect(Math.min(x, hx), top, Math.abs(hx - x) + 1, 2);
    c.fillRect(hx - 3, top, 6, 3);
    this.beam(hx, top + 3, Math.PI / 2, 0.42, height * 1.05, color, 0.2);
    this.light(hx, top + 4, height * 0.5, color, 0.75);
  }

  /** Neon lettering. `flicker` > 0 makes the tube stutter now and then. */
  neon(text: string, x: number, y: number, size: number, color: string, o: { align?: CanvasTextAlign; flicker?: number; font?: string } = {}): void {
    const c = this.ctx;
    let a = 1;
    if (o.flicker) {
      const n = Math.sin(this.t * 11 + o.flicker * 10) * Math.sin(this.t * 6.1 + o.flicker * 3);
      a = n > 0.9 ? 0.25 : n < -0.95 ? 0.6 : 1;
    }
    c.save();
    c.font = `${size}px ${o.font ?? NEON_FONT}`;
    c.textAlign = o.align ?? 'center';
    c.textBaseline = 'middle';
    c.shadowColor = rgba(color, a);
    c.shadowBlur = size * 0.9;
    c.fillStyle = rgba(color, a);
    c.fillText(text, x, y);
    c.shadowBlur = size * 0.35;
    c.fillStyle = rgba(mixHex(color, '#ffffff', 0.72), a);
    c.fillText(text, x, y);
    const width = c.measureText(text).width;
    c.restore();
    const cx = o.align === 'left' ? x + width / 2 : o.align === 'right' ? x - width / 2 : x;
    this.lights.push({ x: cx, color, r: Math.max(size * 2, width * 0.7), a: 0.55 * a });
  }

  /** A standing person in silhouette */
  figure(x: number, base: number, h: number, o: FigureOptions = {}): void {
    const c = this.ctx;
    const f = o.face ?? 1;
    const col = o.color ?? INK;
    const draw = (dx: number, color: string) => {
      const X = x + dx;
      const sh = base - h * 0.8, hip = base - h * 0.46, hem = o.coat === false ? hip : base - h * 0.24;
      const sw = h * 0.15, hw = h * 0.1, headR = h * 0.082, headY = base - h * 0.9;
      c.fillStyle = color;
      // legs
      c.fillRect(X - hw * 0.95, hip, hw * 0.8, base - hip);
      c.fillRect(X + hw * 0.15, hip, hw * 0.8, base - hip);
      // shoes
      c.fillRect(X - hw * 0.95 + (f > 0 ? 0 : -2), base - 2, hw * 0.8 + 2, 2);
      c.fillRect(X + hw * 0.15 + (f > 0 ? 0 : -2), base - 2, hw * 0.8 + 2, 2);
      // torso / coat
      c.beginPath();
      c.moveTo(X - sw, sh + 2); c.quadraticCurveTo(X - sw, sh - 2, X - sw * 0.5, sh - 3);
      c.lineTo(X + sw * 0.5, sh - 3); c.quadraticCurveTo(X + sw, sh - 2, X + sw, sh + 2);
      c.lineTo(X + (o.coat === false ? hw : sw * 1.05), hem); c.lineTo(X - (o.coat === false ? hw : sw * 1.05), hem);
      c.closePath(); c.fill();
      // head
      c.beginPath(); c.arc(X + f * h * 0.012, headY, headR, 0, Math.PI * 2); c.fill();
      c.fillRect(X - headR * 0.4, headY + headR * 0.7, headR * 0.8, headR * 0.7);
      // hat
      if (o.hat === 'fedora') {
        c.fillRect(X - headR * 1.7, headY - headR * 0.55, headR * 3.4, headR * 0.32);
        c.fillRect(X - headR * 0.95, headY - headR * 1.5, headR * 1.9, headR * 1.05);
      } else if (o.hat === 'cap') {
        c.beginPath(); c.arc(X, headY - headR * 0.15, headR * 1.05, Math.PI, 0); c.fill();
        c.fillRect(X + (f > 0 ? 0 : -headR * 1.9), headY - headR * 0.3, headR * 1.9, headR * 0.3);
      } else if (o.hat === 'hood') {
        c.beginPath(); c.arc(X, headY, headR * 1.3, Math.PI * 0.95, Math.PI * 2.05); c.lineTo(X + sw * 0.7, sh); c.lineTo(X - sw * 0.7, sh); c.closePath(); c.fill();
      }
      // arm
      if (o.arm === 'out') {
        c.lineWidth = h * 0.055; c.strokeStyle = color; c.lineCap = 'round';
        c.beginPath(); c.moveTo(X + f * sw * 0.7, sh + h * 0.06); c.lineTo(X + f * (sw + h * 0.22), sh + h * 0.1); c.stroke();
      } else if (o.arm === 'up') {
        c.lineWidth = h * 0.055; c.strokeStyle = color; c.lineCap = 'round';
        c.beginPath(); c.moveTo(X + f * sw * 0.7, sh + h * 0.05); c.lineTo(X + f * (sw + h * 0.08), sh - h * 0.2); c.stroke();
      }
    };
    if (o.rim) draw(f * 1.4, rgba(o.rim, 0.55));
    draw(0, col);
  }

  /** Head and shoulders, for people seen through windows or from behind */
  bust(x: number, y: number, s: number, color = INK, hat = false): void {
    const c = this.ctx;
    c.fillStyle = color;
    c.beginPath(); c.arc(x, y - s * 1.25, s * 0.48, 0, Math.PI * 2); c.fill();
    c.beginPath();
    c.moveTo(x - s, y); c.quadraticCurveTo(x - s, y - s * 0.75, x - s * 0.3, y - s * 0.82);
    c.lineTo(x + s * 0.3, y - s * 0.82); c.quadraticCurveTo(x + s, y - s * 0.75, x + s, y);
    c.closePath(); c.fill();
    if (hat) { c.fillRect(x - s * 0.8, y - s * 1.55, s * 1.6, s * 0.14); c.fillRect(x - s * 0.45, y - s * 1.95, s * 0.9, s * 0.45); }
  }

  /** A car in profile, centred on x, wheels on `base`. Faces right unless flipped. */
  car(x: number, base: number, L: number, o: CarOptions = {}): void {
    const c = this.ctx;
    const dir = o.flip ? -1 : 1;
    const kind = o.kind ?? 'sedan';
    const wr = L * 0.085;
    const b = -wr * 0.55;
    const H = L * (kind === 'suv' ? 0.36 : kind === 'van' ? 0.5 : 0.29);
    const col = o.color ?? INK;
    c.save();
    c.translate(x, base);
    c.scale(dir, 1);
    c.fillStyle = o.paint ?? col;
    c.beginPath();
    if (kind === 'van') {
      c.moveTo(-L / 2, b); c.lineTo(-L / 2, b - H); c.lineTo(L * 0.2, b - H);
      c.quadraticCurveTo(L * 0.32, b - H, L * 0.36, b - H * 0.62);
      c.lineTo(L * 0.48, b - H * 0.5); c.quadraticCurveTo(L / 2, b - H * 0.45, L / 2, b - H * 0.25);
      c.lineTo(L / 2, b);
    } else {
      c.moveTo(-L / 2, b); c.lineTo(-L / 2, b - H * 0.5);
      c.quadraticCurveTo(-L / 2, b - H * 0.64, -L * 0.42, b - H * 0.66);
      c.lineTo(-L * 0.3, b - H * 0.68);
      c.quadraticCurveTo(-L * 0.21, b - H * 1.1, -L * 0.08, b - H * 1.12);
      c.lineTo(L * 0.09, b - H * 1.12);
      c.quadraticCurveTo(L * 0.19, b - H * 1.08, L * 0.27, b - H * 0.7);
      c.lineTo(L * 0.44, b - H * 0.62);
      c.quadraticCurveTo(L / 2, b - H * 0.56, L / 2, b - H * 0.34);
      c.lineTo(L / 2, b);
    }
    c.closePath(); c.fill();
    // glass
    c.fillStyle = o.paint ? 'rgba(10,14,24,0.85)' : 'rgba(120,150,200,0.13)';
    c.beginPath();
    if (kind === 'van') {
      c.moveTo(L * 0.22, b - H * 0.92); c.lineTo(L * 0.3, b - H * 0.9); c.lineTo(L * 0.34, b - H * 0.62); c.lineTo(L * 0.22, b - H * 0.62);
    } else {
      c.moveTo(-L * 0.27, b - H * 0.7); c.quadraticCurveTo(-L * 0.19, b - H * 1.02, -L * 0.07, b - H * 1.04);
      c.lineTo(L * 0.08, b - H * 1.04); c.quadraticCurveTo(L * 0.16, b - H * 1.0, L * 0.23, b - H * 0.7);
    }
    c.closePath(); c.fill();
    if (kind !== 'van') { c.fillStyle = o.paint ?? col; c.fillRect(-L * 0.015, b - H * 1.06, L * 0.03, H * 0.38); }
    // wheels
    for (const wx of [-L * 0.3, L * 0.31]) {
      c.fillStyle = '#020204';
      c.beginPath(); c.arc(wx, -wr, wr, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(150,160,180,0.25)';
      c.beginPath(); c.arc(wx, -wr, wr * 0.45, 0, Math.PI * 2); c.fill();
    }
    c.restore();

    const front = x + dir * L / 2, rear = x - dir * L / 2, ly = base + b - H * 0.42;
    if (o.lights !== false) {
      this.beam(front, ly, dir > 0 ? 0.06 : Math.PI - 0.06, 0.2, L * 1.5, '#fff2c8', 0.35);
      this.light(front, ly, L * 0.16, '#fff2c8', 0.95);
      this.light(rear, ly - H * 0.06, L * 0.13, RED, 0.8);
    }
    if (kind === 'cruiser') {
      const bar = base + b - H * 1.16, on = Math.floor(this.t * 5) % 2 === 0;
      c.fillStyle = INK;
      c.fillRect(x - L * 0.07, bar - 1, L * 0.14, 3);
      this.light(x - L * 0.045, bar, L * (on ? 0.55 : 0.12), RED, on ? 0.85 : 0.3);
      this.light(x + L * 0.045, bar, L * (on ? 0.12 : 0.55), BLUE, on ? 0.3 : 0.85);
    }
  }

  palm(x: number, base: number, h: number, lean = 0.15, color = INK): void {
    const c = this.ctx;
    const tx = x + h * lean, ty = base - h;
    c.strokeStyle = color; c.lineCap = 'round';
    c.lineWidth = Math.max(1.5, h * 0.045);
    c.beginPath(); c.moveTo(x, base); c.quadraticCurveTo(x + h * lean * 0.2, base - h * 0.6, tx, ty); c.stroke();
    c.lineWidth = Math.max(1, h * 0.028);
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * 0.95 + (i / 6) * Math.PI * 0.9 + this.r(-0.08, 0.08);
      const len = h * this.r(0.34, 0.46);
      const ex = tx + Math.cos(a) * len, ey = ty + Math.sin(a) * len * 0.55 + len * 0.42;
      c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + Math.cos(a) * len * 0.6, ty + Math.sin(a) * len * 0.75, ex, ey); c.stroke();
    }
  }

  pine(x: number, base: number, h: number, color = INK): void {
    const c = this.ctx;
    c.fillStyle = color;
    c.fillRect(x - 1, base - h * 0.2, 2, h * 0.2);
    for (let i = 0; i < 3; i++) {
      const y0 = base - h * (0.15 + i * 0.26), w = h * (0.26 - i * 0.06);
      c.beginPath(); c.moveTo(x - w, y0); c.lineTo(x, y0 - h * 0.38); c.lineTo(x + w, y0); c.closePath(); c.fill();
    }
  }

  cactus(x: number, base: number, h: number, color = INK): void {
    const c = this.ctx;
    c.strokeStyle = color; c.lineCap = 'round'; c.lineWidth = Math.max(2, h * 0.14);
    c.beginPath(); c.moveTo(x, base); c.lineTo(x, base - h); c.stroke();
    c.lineWidth = Math.max(1.5, h * 0.1);
    c.beginPath(); c.moveTo(x, base - h * 0.45); c.lineTo(x - h * 0.24, base - h * 0.45); c.lineTo(x - h * 0.24, base - h * 0.72); c.stroke();
    c.beginPath(); c.moveTo(x, base - h * 0.3); c.lineTo(x + h * 0.22, base - h * 0.3); c.lineTo(x + h * 0.22, base - h * 0.58); c.stroke();
  }

  /** A dockside gantry crane */
  crane(x: number, base: number, h: number, color = INK, dir: 1 | -1 = 1): void {
    const c = this.ctx;
    c.strokeStyle = color; c.lineWidth = Math.max(1.2, h * 0.03); c.lineCap = 'butt';
    const w = h * 0.26, top = base - h;
    c.beginPath();
    c.moveTo(x - w / 2, base); c.lineTo(x - w / 4, top + h * 0.25);
    c.moveTo(x + w / 2, base); c.lineTo(x + w / 4, top + h * 0.25);
    c.moveTo(x - w / 2, base - h * 0.3); c.lineTo(x + w / 2, base - h * 0.3);
    c.moveTo(x - w * 0.9 * dir, top + h * 0.25); c.lineTo(x + dir * h * 0.85, top + h * 0.25);
    c.moveTo(x, top + h * 0.25); c.lineTo(x, top);
    c.moveTo(x, top); c.lineTo(x + dir * h * 0.8, top + h * 0.25);
    c.moveTo(x, top); c.lineTo(x - w * 0.9 * dir, top + h * 0.25);
    c.moveTo(x + dir * h * 0.55, top + h * 0.25); c.lineTo(x + dir * h * 0.55, top + h * 0.6);
    c.stroke();
    c.fillStyle = color;
    c.fillRect(x + dir * h * 0.55 - 3, top + h * 0.6, 6, 4);
    if (Math.sin(this.t * 2 + x) > 0) this.glow(x, top, 4, RED, 0.9);
  }

  /** Stacked shipping containers */
  containers(x: number, base: number, cols: number, rows: number, cw: number, ch: number): void {
    const colors = ['#3a1512', '#12263a', '#3a2c10', '#1c3020', '#2a2a30'];
    for (let cI = 0; cI < cols; cI++) {
      const stack = 1 + Math.floor(this.r(rows));
      for (let rI = 0; rI < stack; rI++) {
        const col = this.pick(colors);
        this.rect(x + cI * (cw + 1), base - (rI + 1) * (ch + 1), cw, ch, col);
        this.rect(x + cI * (cw + 1), base - (rI + 1) * (ch + 1), cw, 1, 'rgba(255,255,255,0.06)');
      }
    }
  }

  /** A helicopter with a sweeping searchlight */
  heli(x: number, y: number, s: number, color = INK, beamColor = '#dfeaff'): void {
    const c = this.ctx;
    const bob = Math.sin(this.t * 1.1) * s * 0.15;
    const Y = y + bob;
    this.beam(x, Y + s * 0.3, Math.PI / 2 + Math.sin(this.t * 0.6) * 0.45, 0.13, this.h * 0.75, beamColor, 0.28);
    c.fillStyle = color;
    c.beginPath(); c.ellipse(x, Y, s, s * 0.45, 0, 0, Math.PI * 2); c.fill();
    c.fillRect(x - s * 2.4, Y - s * 0.12, s * 1.6, s * 0.2);
    c.fillRect(x - s * 2.5, Y - s * 0.55, s * 0.15, s * 0.6);
    c.fillRect(x - s * 0.08, Y - s * 0.75, s * 0.16, s * 0.4);
    c.fillStyle = rgba('#aab4c8', 0.35 + 0.25 * Math.sin(this.t * 40));
    c.fillRect(x - s * 1.9, Y - s * 0.8, s * 3.8, 1.2);
    if (Math.sin(this.t * 5) > 0) this.glow(x - s * 2.4, Y - s * 0.5, s * 0.8, RED, 0.9);
  }

  /** A lit window with optional blinds */
  pane(x: number, y: number, w: number, h: number, color: string, a = 0.85, blinds = 0): void {
    const c = this.ctx;
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, rgba(color, a)); g.addColorStop(1, rgba(color, a * 0.6));
    c.fillStyle = g;
    c.fillRect(x, y, w, h);
    if (blinds > 0) {
      c.fillStyle = 'rgba(0,0,0,0.55)';
      for (let yy = y; yy < y + h; yy += blinds) c.fillRect(x, yy, w, blinds * 0.45);
    }
    this.glow(x + w / 2, y + h / 2, Math.max(w, h) * 0.9, color, a * 0.25);
  }

  /** Darken the corners so the eye stays in the middle */
  vignette(strength = 0.55): void {
    const c = this.ctx;
    const g = c.createRadialGradient(this.w / 2, this.h * 0.45, Math.min(this.w, this.h) * 0.3, this.w / 2, this.h * 0.5, Math.max(this.w, this.h) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${strength})`);
    c.fillStyle = g;
    c.fillRect(0, 0, this.w, this.h);
  }
}

function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b);
  const m = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  return `#${m(r1, r2)}${m(g1, g2)}${m(b1, b2)}`;
}
