// ============================================
// DRUG WARZ - Animations (anime.js v4.5)
// ============================================
// Everything that moves goes through here. Springs for things you touch,
// timelines for things that tell a story (event cards, fights, travel),
// scrambled text for the "street terminal" feel. Respects reduced motion.

import {
  animate, stagger, createTimeline, createDraggable, createDrawable, createMotionPath, scrambleText, spring,
// @ts-expect-error served from /vendor (copied from node_modules at build; Pages uploads skip node_modules)
} from '../vendor/anime.esm.min.js';

interface Particle {
  x: number; y: number; vx: number; vy: number; r: number; alpha: number;
}

/** Users who asked for less motion get instant state changes */
export function reducedMotion(): boolean {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

const SNAPPY = spring({ bounce: 0.28, duration: 420 });
const SOFT = spring({ bounce: 0.12, duration: 380 });

// ---- Screen Transitions ----
export function animateScreenIn(screenEl: HTMLElement): void {
  screenEl.classList.add('active');
  if (reducedMotion()) return;
  animate(screenEl, {
    opacity: [0, 1],
    translateY: [15, 0],
    duration: 350,
    ease: 'outQuart',
    // A leftover transform turns the screen into a containing block and
    // breaks position:fixed children (the phone tab bar)
    onComplete: () => { screenEl.style.transform = ''; },
  });
}

export function animateScreenOut(screenEl: HTMLElement): Promise<void> {
  return new Promise<void>(resolve => {
    if (reducedMotion()) { screenEl.classList.remove('active'); resolve(); return; }
    animate(screenEl, {
      opacity: [1, 0],
      translateY: [0, -10],
      duration: 200,
      ease: 'inQuart',
      onComplete: () => {
        screenEl.classList.remove('active');
        resolve();
      },
    });
  });
}

// ---- Stagger children in ----
export function staggerIn(parentEl: HTMLElement, selector: string = ':scope > *'): void {
  const children = parentEl.querySelectorAll(selector);
  if (children.length === 0 || reducedMotion()) return;
  animate(children, {
    opacity: [0, 1],
    translateY: [12, 0],
    duration: 300,
    ease: 'outQuart',
    delay: stagger(28, { start: 40 }),
  });
}

// ---- Flash element (for buys/sells) ----
export function flashElement(el: HTMLElement, color: string = 'rgba(74,158,255,0.2)'): void {
  animate(el, {
    backgroundColor: [color, 'rgba(0,0,0,0)'],
    duration: 500,
    ease: 'outQuart',
    onComplete: () => { el.style.backgroundColor = ''; },
  });
}

// ---- Shake (for errors, damage) ----
export function shake(el: HTMLElement, strength: number = 1): void {
  if (reducedMotion()) return;
  animate(el, {
    translateX: [-6, 5, -4, 3, -1, 0].map(v => v * strength),
    duration: 380,
    ease: 'inOutSine',
    onComplete: () => { el.style.transform = ''; },
  });
}

// ---- Pulse (for important elements) ----
export function pulse(el: HTMLElement): void {
  if (reducedMotion()) return;
  animate(el, {
    scale: [1, 1.08, 1],
    duration: 360,
    ease: 'inOutSine',
  });
}

// ---- Scrambled text: the street-terminal reveal ----
export function scramble(el: Element | null, opts: { text?: string; chars?: string; duration?: number; delay?: number } = {}): void {
  if (!el || reducedMotion()) { if (el && opts.text != null) el.textContent = opts.text; return; }
  animate(el, {
    innerHTML: scrambleText({
      text: opts.text,
      chars: opts.chars || 'A-Z0-9#%&$*',
      cursor: '▌',
      perturbation: 0.25,
      ...(opts.duration ? { duration: opts.duration } : {}),
    }),
    delay: opts.delay || 0,
  });
}

// ---- Event modal entrance: overlay, card spring, then the contents in order ----
export function animateEventIn(overlayEl: HTMLElement, modalEl: HTMLElement): void {
  overlayEl.classList.add('active');
  modalEl.style.opacity = '';
  modalEl.style.transform = '';
  if (reducedMotion()) return;
  const phone = window.matchMedia('(max-width: 700px)').matches;
  const tl = createTimeline({ defaults: { ease: 'outQuart' } });
  tl.add(modalEl, phone
    ? { translateY: ['40%', '0%'], opacity: [0, 1], ease: SOFT }
    : { scale: [0.92, 1], translateY: [24, 0], opacity: [0, 1], ease: SNAPPY });
  const parts = modalEl.querySelectorAll(':scope > .ev-top, :scope > .ev-icon, :scope > .ev-message, :scope > .ev-details, :scope > .chips, :scope > .ev-chose, :scope > .digest-list > li, :scope > .cb-versus, :scope > .cb-odds');
  if (parts.length) tl.add(parts, { opacity: [0, 1], translateY: [10, 0], duration: 320, delay: stagger(45) }, '-=260');
  const choices = modalEl.querySelectorAll(':scope .ev-choice, :scope > .ev-continue, :scope > .ev-skip, :scope .cb-act');
  if (choices.length) tl.add(choices, { opacity: [0, 1], translateY: [14, 0], scale: [0.98, 1], duration: 300, delay: stagger(55) }, '-=200');
  const title = modalEl.querySelector(':scope > .ev-title');
  if (title) scramble(title, { text: title.textContent || '', duration: 520, delay: 80 });
}

// ---- Event modal exit ----
export function animateEventOut(overlayEl: HTMLElement, modalEl: HTMLElement): Promise<void> {
  return new Promise<void>(resolve => {
    const done = () => {
      overlayEl.classList.remove('active');
      modalEl.style.opacity = '';
      modalEl.style.transform = '';
      resolve();
    };
    if (reducedMotion()) { done(); return; }
    animate(modalEl, {
      scale: [1, 0.96],
      opacity: [1, 0],
      duration: 170,
      ease: 'inQuart',
      onComplete: done,
    });
  });
}

/** Swap a card's contents in place (choice → outcome) without closing the overlay */
export function swapCard(modalEl: HTMLElement, render: () => void): void {
  if (reducedMotion()) { render(); return; }
  animate(modalEl, {
    opacity: [1, 0], translateY: [0, -8], duration: 140, ease: 'inQuad',
    onComplete: () => {
      render();
      animateEventIn(modalEl.parentElement as HTMLElement, modalEl);
    },
  });
}

/** Phones: flick a card sideways to dismiss it (the button still works) */
export function swipeToDismiss(modalEl: HTMLElement, onDismiss: () => void): () => void {
  if (!window.matchMedia('(pointer: coarse)').matches || reducedMotion()) return () => {};
  let gone = false;
  let released = false;
  let drag: any = null;
  // Wait for the entrance animation so the draggable starts from rest, in px
  const timer = setTimeout(() => {
    if (released) return;
    modalEl.style.transform = '';
    drag = createDraggable(modalEl, {
      y: false,
      dragThreshold: 8,
      snap: 0,
      releaseStiffness: 260,
      onDrag: (d: { x: number }) => { modalEl.style.opacity = String(Math.max(0.35, 1 - Math.abs(d.x) / 320)); },
      onRelease: (d: { x: number; velocity: number }) => {
        if (gone) return;
        if (Math.abs(d.x) > 110 || (Math.abs(d.x) > 40 && d.velocity > 1.2)) {
          gone = true;
          drag.disable();
          animate(modalEl, { translateX: d.x > 0 ? 480 : -480, opacity: 0, duration: 200, ease: 'outQuad', onComplete: () => { drag.revert(); modalEl.style.transform = ''; modalEl.style.opacity = ''; onDismiss(); } });
        } else {
          modalEl.style.opacity = '';
        }
      },
    });
  }, 650);
  return () => {
    released = true;
    clearTimeout(timer);
    if (drag && !gone) drag.revert();
    drag = null;
    modalEl.style.opacity = '';
  };
}

// ---- Fights ----
/** A number that pops off a fighter and floats away */
export function floatText(anchor: HTMLElement | null, text: string, cls: string): void {
  if (!anchor) return;
  const el = document.createElement('span');
  el.className = `float-text ${cls}`;
  el.textContent = text;
  anchor.appendChild(el);
  if (reducedMotion()) { setTimeout(() => el.remove(), 700); return; }
  animate(el, {
    translateY: [0, -46],
    translateX: [0, (Math.random() - 0.5) * 30],
    scale: [{ to: 1.35, duration: 120 }, { to: 1, duration: 500 }],
    opacity: [{ to: 1, duration: 80 }, { to: 0, duration: 420, delay: 380 }],
    ease: 'outQuart',
    onComplete: () => el.remove(),
  });
}

/** Red flash and a kick when someone takes a hit */
export function hitFighter(sideEl: HTMLElement | null, heavy: boolean): void {
  if (!sideEl || reducedMotion()) return;
  sideEl.classList.add('hit');
  setTimeout(() => sideEl.classList.remove('hit'), 260);
  animate(sideEl, {
    translateX: [0, heavy ? -9 : -5, heavy ? 7 : 4, -2, 0],
    rotate: [0, heavy ? -2 : -1, heavy ? 1.5 : 0.5, 0],
    duration: 340,
    ease: 'outQuad',
    onComplete: () => { sideEl.style.transform = ''; },
  });
}

/** Ease a health bar from where it was to where it is now */
export function slideBar(fill: HTMLElement | null, fromPct: number): void {
  if (!fill || reducedMotion()) return;
  const to = fill.style.width;
  fill.style.width = `${fromPct}%`;
  animate(fill, { width: to, duration: 520, ease: 'outExpo' });
}

/** Win/lose stinger across the combat card */
export function combatStinger(modalEl: HTMLElement, text: string, cls: string): Promise<void> {
  return new Promise(resolve => {
    const el = document.createElement('div');
    el.className = `cb-stinger ${cls}`;
    el.textContent = text;
    modalEl.appendChild(el);
    if (reducedMotion()) { setTimeout(() => { el.remove(); resolve(); }, 400); return; }
    const tl = createTimeline({ onComplete: () => { el.remove(); resolve(); } });
    tl.add(el, { scale: [2.2, 1], opacity: [0, 1], duration: 360, ease: 'outBack' })
      .add(el, { letterSpacing: ['0.1em', '0.4em'], duration: 500, ease: 'outQuad' }, '-=120')
      .add(el, { opacity: 0, duration: 220, ease: 'inQuad' }, '+=120');
  });
}

// ---- Travel: a route that draws itself, a plane that flies it ----
export function animateTravelModal(overlayEl: HTMLElement, fromCity: string, toCity: string, fromCoords: { x: number; y: number } | undefined, toCoords: { x: number; y: number } | undefined): Promise<void> {
  return new Promise<void>(resolve => {
    const modal = overlayEl.querySelector('.event-modal') as HTMLElement;
    modal.className = 'event-modal travel-card';
    modal.onclick = null;

    const fx = fromCoords?.x ?? 50, fy = fromCoords?.y ?? 50;
    const tx = toCoords?.x ?? 50, ty = toCoords?.y ?? 50;
    // Bow the route upward like a flight arc
    const dist = Math.hypot(tx - fx, ty - fy);
    const cx = (fx + tx) / 2, cy = Math.max(4, (fy + ty) / 2 - dist * 0.35);
    const d = `M${fx},${fy} Q${cx},${cy} ${tx},${ty}`;

    modal.innerHTML = `
      <div class="ev-top"><span class="ev-kicker">✈️ Travel</span></div>
      <div class="travel-route"><span>${fromCity}</span><span class="travel-arrow">→</span><span class="travel-to">${toCity}</span></div>
      <div class="travel-map" id="travel-map">
        <svg class="travel-path-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="${d}" class="travel-path-ghost" vector-effect="non-scaling-stroke"/>
          <path d="${d}" class="travel-path" id="travel-path" vector-effect="non-scaling-stroke"/>
        </svg>
        <div class="travel-dot travel-dot-from" style="left:${fx}%;top:${fy}%;"></div>
        <div class="travel-dot travel-dot-to" style="left:${tx}%;top:${ty}%;"></div>
        <div class="travel-label travel-label-from" style="left:${fx}%;top:${fy + 5}%;">${fromCity}</div>
        <div class="travel-label travel-label-to" style="left:${tx}%;top:${ty + 5}%;">${toCity}</div>
        <div class="travel-plane" id="travel-plane"><span>✈️</span></div>
      </div>
      <div class="travel-status" id="travel-status">Departing ${fromCity}…</div>
      <div class="travel-skip">Tap to skip</div>
    `;

    overlayEl.classList.add('active');
    const planeEl = modal.querySelector('#travel-plane') as HTMLElement;
    const statusEl = modal.querySelector('#travel-status') as HTMLElement;
    const pathEl = modal.querySelector('#travel-path') as SVGPathElement;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      overlayEl.removeEventListener('click', finish);
      statusEl.classList.add('arrived');
      statusEl.textContent = `Arrived in ${toCity}`;
      animate(modal, {
        scale: [1, 0.97],
        opacity: [1, 0],
        duration: 170,
        delay: 120,
        ease: 'inQuart',
        onComplete: () => {
          overlayEl.classList.remove('active');
          modal.style.opacity = '';
          modal.style.transform = '';
          resolve();
        },
      });
    };
    overlayEl.addEventListener('click', finish);

    if (reducedMotion()) { setTimeout(finish, 350); return; }

    const tl = createTimeline({ onComplete: () => setTimeout(finish, 160) });
    tl.add(modal, { opacity: [0, 1], scale: [0.95, 1], duration: 260, ease: SNAPPY })
      .add(createDrawable(pathEl), { draw: ['0 0', '0 1'], duration: 820, ease: 'inOutQuad' }, 120)
      .add(planeEl, { ...createMotionPath(pathEl), duration: 820, ease: 'inOutQuad' }, 120)
      .add(modal.querySelector('.travel-dot-to'), { scale: [1, 2.2, 1], duration: 360, ease: 'outQuad' }, 860)
      .call(() => { statusEl.textContent = 'In transit…'; }, 300)
      .call(() => scramble(statusEl, { text: `Approaching ${toCity}…`, duration: 360 }), 620);
  });
}

// ---- Price Ticker Flash ----
export function animatePriceChange(el: HTMLElement, direction: string): void {
  const cls = direction === 'up' ? 'ticker-flash-up' : 'ticker-flash-down';
  el.classList.add(cls);
  el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
}

/** New day: changed prices scramble in like a departures board */
export function tickerFlash(containerEl: HTMLElement): void {
  const cells = containerEl.querySelectorAll('.bloomberg-price-cell');
  cells.forEach((cell: Element, i: number) => {
    const changeEl = cell.querySelector('.bloomberg-change');
    if (!changeEl) return;
    const isUp = changeEl.classList.contains('change-up');
    const isDown = changeEl.classList.contains('change-down');
    if (isUp || isDown) {
      const row = cell.closest('tr');
      if (row) animatePriceChange(row as HTMLElement, isUp ? 'up' : 'down');
      const price = cell.querySelector('.price');
      if (price) scramble(price, { text: price.textContent || '', chars: '0-9', duration: 380, delay: Math.min(i, 10) * 25 });
    }
  });
}

// ---- Feed panel (bottom sheet on phones, side drawer on desktop) ----
export function openSheet(panel: HTMLElement, backdrop: HTMLElement, onClose: () => void): () => void {
  panel.classList.add('open');
  backdrop.classList.add('open');
  const phone = window.matchMedia('(max-width: 900px)').matches;
  let drag: any = null;
  let released = false;
  // Drag the sheet down by its header to close (phones). Created after the
  // slide-in finishes so it starts from the resting position, not offscreen.
  const attachDrag = () => {
    if (released || !phone || reducedMotion()) return;
    panel.style.transform = '';
    drag = createDraggable(panel, {
      x: false,
      y: { modifier: (v: number) => Math.max(0, v) },
      trigger: panel.querySelector('.feed-top'),
      snap: 0,
      onRelease: (d: { y: number; velocity: number }) => {
        if (d.y > 140 || (d.y > 50 && d.velocity > 1.2)) onClose();
      },
    });
  };
  if (reducedMotion()) {
    attachDrag();
  } else {
    animate(panel, phone
      ? { translateY: ['100%', '0%'], ease: SOFT, onComplete: attachDrag }
      : { translateX: ['100%', '0%'], ease: SOFT });
    animate(panel.querySelectorAll('.feed-item, .feed-day'), { opacity: [0, 1], translateY: [8, 0], duration: 260, delay: stagger(14, { start: 120, ease: 'outQuad' }), ease: 'outQuad' });
  }
  return () => { released = true; if (drag) { drag.revert(); drag = null; } };
}

export function closeSheet(panel: HTMLElement, backdrop: HTMLElement): Promise<void> {
  return new Promise(resolve => {
    backdrop.classList.remove('open');
    const done = () => { panel.classList.remove('open'); panel.style.transform = ''; resolve(); };
    if (reducedMotion()) { done(); return; }
    const phone = window.matchMedia('(max-width: 900px)').matches;
    animate(panel, phone ? { translateY: '100%', duration: 220, ease: 'inQuad' } : { translateX: '100%', duration: 220, ease: 'inQuad' }).then(done);
  });
}

/** Wiggle the phone icon when news lands */
export function buzz(el: HTMLElement | null): void {
  if (!el || reducedMotion()) return;
  animate(el, { rotate: [0, -14, 12, -8, 5, 0], duration: 520, ease: 'inOutSine', onComplete: () => { el.style.transform = ''; } });
}

// ---- Title screen ----
export function animateTitle(container: HTMLElement): void {
  if (reducedMotion()) return;
  const title = container.querySelector('.game-title');
  const words = container.querySelectorAll('.game-title > span');
  if (words.length) words.forEach((w, i) => scramble(w, { text: w.textContent || '', chars: 'A-Z#%$&', duration: 700, delay: 120 + i * 160 }));
  else if (title) scramble(title, { text: title.textContent || '', duration: 700 });
  animate(container.querySelectorAll('.title-subtitle, .title-tagline, .title-buttons > *'), {
    opacity: [0, 1], translateY: [12, 0], delay: stagger(70, { start: 420 }), duration: 420, ease: 'outQuart',
  });
}

// ---- Particles background ----
export class ParticleBackground {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  particles: Particle[];
  running: boolean;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.particles = [];
    this.running = false;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    // Don't burn battery drawing a hidden tab
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.running = false;
      else if (!this.running && this.particles.length) { this.running = true; this.loop(); }
    });
  }

  resize(): void {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  init(count: number = 40): void {
    if (reducedMotion()) count = Math.min(count, 12);
    this.particles = [];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random() * this.canvas.width,
        y: Math.random() * this.canvas.height,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3,
        r: Math.random() * 1.5 + 0.5,
        alpha: Math.random() * 0.15 + 0.05,
      });
    }
    if (!this.running) {
      this.running = true;
      this.loop();
    }
  }

  loop(): void {
    if (!this.running) return;
    const { ctx, canvas, particles } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0) p.x = canvas.width;
      if (p.x > canvas.width) p.x = 0;
      if (p.y < 0) p.y = canvas.height;
      if (p.y > canvas.height) p.y = 0;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${p.alpha})`;
      ctx.fill();
    }

    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 120) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(255,255,255,${0.03 * (1 - dist / 120)})`;
          ctx.stroke();
        }
      }
    }

    requestAnimationFrame(() => this.loop());
  }

  stop(): void {
    this.running = false;
  }
}

// ---- Animated Counter ----
export function animateCounter(
  element: HTMLElement, fromVal: number, toVal: number, duration: number = 600,
  format: (n: number) => string = n => '$' + Math.round(n).toLocaleString(),
): void {
  if (reducedMotion()) { element.textContent = format(toVal); return; }
  const obj = { val: fromVal };
  animate(obj, {
    val: toVal,
    duration,
    ease: 'outQuart',
    onUpdate: () => {
      element.textContent = format(obj.val);
    },
  });
  // Money going up glows green, going down glows red
  element.classList.remove('tick-up', 'tick-down');
  void element.offsetWidth;
  element.classList.add(toVal >= fromVal ? 'tick-up' : 'tick-down');
}

// ---- Toasts ----
export function showToast(container: HTMLElement, message: string, type: string = 'info', duration: number = 2600): void {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.setAttribute('role', 'status');
  toast.textContent = message;
  container.appendChild(toast);
  // Keep the stack short on small screens
  while (container.children.length > 3) container.firstElementChild?.remove();

  const phone = window.matchMedia('(max-width: 900px)').matches;
  if (reducedMotion()) {
    toast.classList.add('show');
  } else {
    animate(toast, phone ? { translateY: [-24, 0], opacity: [0, 1], ease: SNAPPY } : { translateX: ['110%', '0%'], opacity: [0, 1], ease: SNAPPY });
  }
  setTimeout(() => {
    if (!toast.isConnected) return;
    if (reducedMotion()) { toast.remove(); return; }
    animate(toast, { opacity: 0, translateY: phone ? -12 : 0, translateX: phone ? 0 : 40, duration: 220, ease: 'inQuad', onComplete: () => toast.remove() });
  }, duration);
}

// ---- Sound effects via Web Audio API ----
// All synthesized — no audio files to license or download.
let audioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext {
  if (!audioCtx) audioCtx = new AudioContext();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function tone(type: OscillatorType, from: number, to: number, dur: number, vol: number, delay = 0): void {
  try {
    const ctx = getAudioCtx();
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur * 0.8);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.start(t);
    osc.stop(t + dur);
  } catch { /* audio unavailable */ }
}

function noise(dur: number, vol: number, filterFreq: number, delay = 0): void {
  try {
    const ctx = getAudioCtx();
    const t = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    src.start(t);
  } catch { /* audio unavailable */ }
}

export function playBuy() { tone('sine', 600, 900, 0.12, 0.08); }
export function playSell() { tone('sine', 800, 1200, 0.08, 0.06); tone('sine', 1200, 1000, 0.1, 0.05, 0.07); }
export function playTravel() { tone('triangle', 300, 520, 0.22, 0.06); }
export function playAlert() { tone('square', 200, 100, 0.35, 0.05); }
export function playCook() { tone('sine', 400, 600, 0.25, 0.05); tone('sine', 420, 620, 0.25, 0.04); }
/** Phone buzz: news in the feed */
export function playNotify() { tone('square', 140, 130, 0.07, 0.03); tone('square', 140, 130, 0.07, 0.03, 0.11); }
/** Gunshot-ish: a filtered noise burst with a thump */
export function playHit(heavy = false) { noise(heavy ? 0.22 : 0.14, heavy ? 0.22 : 0.14, heavy ? 1800 : 2600); tone('sine', 120, 50, 0.12, heavy ? 0.12 : 0.07); }
/** Card choice tap */
export function playTap() { tone('triangle', 900, 700, 0.05, 0.035); }
export function playWin() { [0, 0.09, 0.18].forEach((d, i) => tone('triangle', 520 * (1 + i * 0.26), 540 * (1 + i * 0.26), 0.16, 0.06, d)); }
export function playLose() { tone('sawtooth', 220, 70, 0.6, 0.06); }
