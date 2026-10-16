// ============================================
// DRUG WARZ - Animations (anime.js v4)
// ============================================

// @ts-expect-error animejs v4 ESM bundle has no type declarations
import { animate, stagger } from '../node_modules/animejs/dist/bundles/anime.esm.min.js';

interface Particle {
  x: number; y: number; vx: number; vy: number; r: number; alpha: number;
}

// ---- Screen Transitions ----
export function animateScreenIn(screenEl: HTMLElement): void {
  screenEl.classList.add('active');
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
  if (children.length === 0) return;
  animate(children, {
    opacity: [0, 1],
    translateY: [12, 0],
    duration: 300,
    ease: 'outQuart',
    delay: stagger(40),
  });
}

// ---- Flash element (for buys/sells) ----
export function flashElement(el: HTMLElement, color: string = 'rgba(74,158,255,0.2)'): void {
  animate(el, {
    backgroundColor: [color, 'transparent'],
    duration: 400,
    ease: 'outQuart',
  });
}

// ---- Shake (for errors, damage) ----
export function shake(el: HTMLElement): void {
  animate(el, {
    translateX: [-6, 5, -4, 3, -1, 0],
    duration: 350,
    ease: 'inOutSine',
  });
}

// ---- Pulse (for important elements) ----
export function pulse(el: HTMLElement): void {
  animate(el, {
    scale: [1, 1.05, 1],
    duration: 300,
    ease: 'inOutSine',
  });
}

// ---- Event modal entrance ----
export function animateEventIn(overlayEl: HTMLElement, modalEl: HTMLElement): void {
  overlayEl.classList.add('active');
  animate(modalEl, {
    scale: [0.85, 1],
    opacity: [0, 1],
    duration: 350,
    ease: 'outBack',
  });
}

// ---- Event modal exit ----
export function animateEventOut(overlayEl: HTMLElement, modalEl: HTMLElement): Promise<void> {
  return new Promise<void>(resolve => {
    animate(modalEl, {
      scale: [1, 0.9],
      opacity: [1, 0],
      duration: 200,
      ease: 'inQuart',
      onComplete: () => {
        overlayEl.classList.remove('active');
        resolve();
      },
    });
  });
}

// ---- Travel Modal Animation ----
export function animateTravelModal(overlayEl: HTMLElement, fromCity: string, toCity: string, fromCoords: { x: number; y: number } | undefined, toCoords: { x: number; y: number } | undefined): Promise<void> {
  return new Promise<void>(resolve => {
    const modal = overlayEl.querySelector('.event-modal') as HTMLElement;
    modal.className = 'event-modal';

    // Build the map with dots and plane
    const mapW = 100, mapH = 100;
    const fx = fromCoords?.x ?? 50, fy = fromCoords?.y ?? 50;
    const tx = toCoords?.x ?? 50, ty = toCoords?.y ?? 50;

    modal.innerHTML = `
      <div class="event-title info">✈️ Traveling</div>
      <div class="travel-route">${fromCity} → ${toCity}</div>
      <div class="travel-map" id="travel-map">
        <svg class="travel-path-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          <line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="rgba(74,158,255,0.3)" stroke-width="0.5" stroke-dasharray="2,2"/>
        </svg>
        <div class="travel-dot travel-dot-from" style="left:${fx}%;top:${fy}%;" title="${fromCity}"></div>
        <div class="travel-dot travel-dot-to" style="left:${tx}%;top:${ty}%;" title="${toCity}"></div>
        <div class="travel-plane" id="travel-plane" style="left:${fx}%;top:${fy}%;">✈️</div>
        <div class="travel-label travel-label-from" style="left:${fx}%;top:${fy + 5}%;">${fromCity}</div>
        <div class="travel-label travel-label-to" style="left:${tx}%;top:${ty + 5}%;">${toCity}</div>
      </div>
      <div class="travel-status" id="travel-status">Departing ${fromCity}...</div>
    `;

    overlayEl.classList.add('active');
    animate(modal, {
      scale: [0.85, 1],
      opacity: [0, 1],
      duration: 300,
      ease: 'outBack',
    });

    const planeEl = modal.querySelector('#travel-plane') as HTMLElement;
    const statusEl = modal.querySelector('#travel-status') as HTMLElement;

    // Calculate rotation angle
    const dx = tx - fx;
    const dy = ty - fy;
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);
    planeEl.style.transform = `translate(-50%, -50%) rotate(${angle}deg)`;

    // Status updates
    const timers = [
      setTimeout(() => { statusEl.textContent = 'In transit...'; }, 350),
      setTimeout(() => { statusEl.textContent = `Approaching ${toCity}...`; }, 800),
    ];

    // Short enough to repeat a hundred times a game; tap anywhere to skip
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      overlayEl.removeEventListener('click', finish);
      statusEl.textContent = `Arrived in ${toCity}`;
      statusEl.style.color = 'var(--green)';
      animate(modal, {
        scale: [1, 0.95],
        opacity: [1, 0],
        duration: 180,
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

    animate(planeEl, {
      left: [`${fx}%`, `${tx}%`],
      top: [`${fy}%`, `${ty}%`],
      duration: 1000,
      ease: 'inOutQuad',
      onComplete: () => { setTimeout(finish, 220); },
    });
  });
}

// ---- Price Ticker Flash ----
export function animatePriceChange(el: HTMLElement, direction: string): void {
  const cls = direction === 'up' ? 'ticker-flash-up' : 'ticker-flash-down';
  el.classList.add(cls);
  el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
}

export function tickerFlash(containerEl: HTMLElement): void {
  const cells = containerEl.querySelectorAll('.bloomberg-price-cell');
  cells.forEach((cell: Element) => {
    const changeEl = cell.querySelector('.bloomberg-change');
    if (!changeEl) return;
    const isUp = changeEl.classList.contains('change-up');
    const isDown = changeEl.classList.contains('change-down');
    if (isUp || isDown) {
      const row = cell.closest('tr');
      if (row) animatePriceChange(row, isUp ? 'up' : 'down');
    }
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
  }

  resize(): void {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  init(count: number = 40): void {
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
  const obj = { val: fromVal };
  animate(obj, {
    val: toVal,
    duration,
    ease: 'outQuart',
    onUpdate: () => {
      element.textContent = format(obj.val);
    },
  });
}

// ---- Toast animation ----
export function showToast(container: HTMLElement, message: string, type: string = 'info', duration: number = 2500): void {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.add('show');
  });

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ---- Sound effects via Web Audio API ----
let audioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext {
  if (!audioCtx) {
    audioCtx = new AudioContext();
  }
  return audioCtx;
}

export function playBuy() {
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(600, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(900, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.12);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.12);
  } catch {}
}

export function playSell() {
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(800, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(1200, ctx.currentTime + 0.06);
    osc.frequency.linearRampToValueAtTime(1000, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.15);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.15);
  } catch {}
}

export function playTravel() {
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(300, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(500, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.2);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.2);
  } catch {}
}

export function playAlert() {
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(200, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(100, ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.35);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.35);
  } catch {}
}

export function playCook() {
  try {
    const ctx = getAudioCtx();
    // Bubbling sound — two oscillators with slight detune
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.frequency.setValueAtTime(400, ctx.currentTime);
    osc1.frequency.linearRampToValueAtTime(600, ctx.currentTime + 0.1);
    osc1.frequency.linearRampToValueAtTime(500, ctx.currentTime + 0.2);
    osc2.frequency.setValueAtTime(420, ctx.currentTime);
    osc2.frequency.linearRampToValueAtTime(620, ctx.currentTime + 0.1);
    osc2.frequency.linearRampToValueAtTime(520, ctx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25);
    osc1.start(ctx.currentTime);
    osc2.start(ctx.currentTime);
    osc1.stop(ctx.currentTime + 0.25);
    osc2.stop(ctx.currentTime + 0.25);
  } catch {}
}
