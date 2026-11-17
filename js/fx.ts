// ============================================
// DRUG WARZ - Effects
// ============================================
// Short-lived things that fly across the screen: cash when a sale lands,
// confetti for milestones and endings, muzzle flashes, tracers and sparks in
// a fight. One full-screen canvas above everything, created on first use and
// only animating while something is in the air. No-ops under reduced motion.

type Shape = 'bill' | 'chip' | 'dot' | 'spark' | 'tracer' | 'flash';

interface Particle {
  shape: Shape;
  x: number; y: number;
  vx: number; vy: number;
  /** Seconds lived, and seconds to live */
  age: number; life: number;
  size: number;
  color: string;
  rot: number; spin: number;
  gravity: number;
  /** Tracers: where the streak ends up */
  tx?: number; ty?: number;
  /** Seconds before it appears */
  delay: number;
}

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let parts: Particle[] = [];
let running = false;
let last = 0;

function still(): boolean {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

function ensure(): boolean {
  if (still()) return false;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'fx-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    ctx = canvas.getContext?.('2d') ?? null;
    window.addEventListener('resize', fit);
    fit();
  }
  return !!ctx;
}

function fit(): void {
  if (!canvas || !ctx) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function add(p: Partial<Particle> & { shape: Shape; x: number; y: number }): void {
  parts.push({ vx: 0, vy: 0, age: 0, life: 1, size: 4, color: '#fff', rot: 0, spin: 0, gravity: 0, delay: 0, ...p });
  if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); }
}

function tick(now: number): void {
  if (!ctx || !canvas) { running = false; return; }
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  parts = parts.filter(p => p.age < p.life);
  for (const p of parts) {
    if (p.delay > 0) { p.delay -= dt; continue; }
    p.age += dt;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.rot += p.spin * dt;
    draw(ctx, p);
  }
  if (parts.length) requestAnimationFrame(tick);
  else { running = false; ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); }
}

function draw(c: CanvasRenderingContext2D, p: Particle): void {
  const k = p.age / p.life;
  const fade = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
  c.save();
  c.globalAlpha = Math.max(0, fade);
  switch (p.shape) {
    case 'bill':
      c.translate(p.x, p.y); c.rotate(p.rot);
      // A flutter: the bill narrows as it turns edge-on
      c.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(p.rot * 1.7)));
      c.fillStyle = p.color; c.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(-p.size * 0.25, -p.size * 0.28, p.size * 0.5, p.size * 0.56);
      break;
    case 'chip':
      c.translate(p.x, p.y); c.rotate(p.rot);
      c.scale(1, 0.3 + 0.7 * Math.abs(Math.cos(p.rot * 2.1)));
      c.fillStyle = p.color; c.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
      break;
    case 'dot':
      c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.size * (1 - k * 0.5), 0, Math.PI * 2); c.fill();
      break;
    case 'spark': {
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = p.color; c.lineWidth = p.size; c.lineCap = 'round';
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); c.stroke();
      break;
    }
    case 'tracer': {
      // A streak that runs from where it started to (tx, ty)
      const tx = p.tx ?? p.x, ty = p.ty ?? p.y;
      const head = Math.min(1, k * 1.35), tail = Math.max(0, head - 0.3);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 1 - Math.max(0, k - 0.75) / 0.25;
      const g = c.createLinearGradient(p.x + (tx - p.x) * tail, p.y + (ty - p.y) * tail, p.x + (tx - p.x) * head, p.y + (ty - p.y) * head);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, p.color);
      c.strokeStyle = g; c.lineWidth = p.size; c.lineCap = 'round';
      c.beginPath(); c.moveTo(p.x + (tx - p.x) * tail, p.y + (ty - p.y) * tail); c.lineTo(p.x + (tx - p.x) * head, p.y + (ty - p.y) * head); c.stroke();
      break;
    }
    case 'flash': {
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 1 - k;
      const r = p.size * (0.6 + k * 0.6);
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, p.color); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      break;
    }
  }
  c.restore();
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function centre(el: Element | null): { x: number; y: number } | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Bills flutter out of an element (the cash readout when a sale lands). `amount` sets how many. */
export function cashBurst(el: Element | null, amount: number): void {
  const at = centre(el);
  if (!at || !ensure()) return;
  const n = Math.round(Math.min(46, 5 + Math.log10(Math.max(10, amount)) * 5));
  for (let i = 0; i < n; i++) {
    add({
      shape: 'bill', x: at.x + rnd(-14, 14), y: at.y + rnd(-4, 6), vx: rnd(-150, 190), vy: rnd(-260, -40), gravity: 620,
      life: rnd(0.9, 1.5), size: rnd(5, 8), color: Math.random() < 0.8 ? '#3ddc84' : '#8af0b4', rot: rnd(0, 6), spin: rnd(-7, 7), delay: i * 0.012,
    });
  }
}

/** Confetti from the top of the screen: milestones and storyline endings */
export function confetti(colors: string[] = ['#ffd60a', '#ff9f0a', '#fff2c8'], count = 90): void {
  if (!ensure()) return;
  const w = window.innerWidth;
  for (let i = 0; i < count; i++) {
    add({
      shape: 'chip', x: rnd(w * 0.1, w * 0.9), y: rnd(-40, -5), vx: rnd(-70, 70), vy: rnd(60, 260), gravity: 260,
      life: rnd(1.8, 3), size: rnd(5, 9), color: colors[i % colors.length], rot: rnd(0, 6), spin: rnd(-8, 8), delay: rnd(0, 0.5),
    });
  }
}

/**
 * One exchange in a fight, from one fighter's card to the other's.
 * Guns throw tracers and a muzzle flash; blades and bats throw a slash.
 * A hit sparks on the target; a miss sails past.
 */
export function shotFx(from: Element | null, to: Element | null, o: { hit: boolean; heavy?: boolean; gun?: boolean; rounds?: number }): void {
  const a = centre(from), b = centre(to);
  if (!a || !b || !ensure()) return;
  const dir = Math.sign(b.x - a.x) || 1;
  const hot = o.heavy ? '#ff8a3a' : '#ffd9a0';
  if (o.gun) {
    const rounds = o.rounds ?? (o.heavy ? 3 : 2);
    add({ shape: 'flash', x: a.x + dir * 22, y: a.y, size: o.heavy ? 80 : 54, color: hot, life: 0.14 });
    for (let i = 0; i < rounds; i++) {
      const miss = !o.hit || i > 0 && Math.random() < 0.35;
      const ty = b.y + (miss ? rnd(-90, -50) * (Math.random() < 0.5 ? 1 : -0.8) : rnd(-10, 10));
      add({ shape: 'tracer', x: a.x + dir * 20, y: a.y + rnd(-4, 4), tx: b.x + (miss ? dir * 140 : 0), ty, size: o.heavy ? 3 : 2, color: hot, life: 0.2, delay: i * 0.05 });
    }
  } else {
    // A swing: one fat arc across the target
    add({ shape: 'tracer', x: b.x - dir * 34, y: b.y - 30, tx: b.x + dir * 30 + (o.hit ? 0 : dir * 30), ty: b.y + 28, size: o.heavy ? 6 : 4, color: '#ffffff', life: 0.16 });
  }
  if (!o.hit) return;
  const n = o.heavy ? 20 : 11;
  for (let i = 0; i < n; i++) {
    const ang = rnd(0, Math.PI * 2), sp = rnd(90, o.heavy ? 420 : 300);
    add({ shape: 'spark', x: b.x, y: b.y, vx: Math.cos(ang) * sp + dir * 80, vy: Math.sin(ang) * sp - 60, gravity: 700, life: rnd(0.25, 0.5), size: rnd(1.2, 2.4), color: i % 3 ? hot : '#ffffff', delay: o.gun ? 0.09 : 0.05 });
  }
  for (let i = 0; i < (o.heavy ? 9 : 5); i++) {
    add({ shape: 'dot', x: b.x, y: b.y, vx: rnd(-90, 90) + dir * 120, vy: rnd(-220, -40), gravity: 900, life: rnd(0.4, 0.7), size: rnd(1.5, 3.2), color: '#ff453a', delay: o.gun ? 0.09 : 0.05 });
  }
  add({ shape: 'flash', x: b.x, y: b.y, size: o.heavy ? 70 : 44, color: '#ff453a', life: 0.16, delay: o.gun ? 0.09 : 0.05 });
}
