// ============================================
// DRUG WARZ - Animations (anime.js v4)
// ============================================

import { animate, stagger } from '../node_modules/animejs/dist/bundles/anime.esm.min.js';

// ---- Screen Transitions ----
export function animateScreenIn(screenEl) {
  screenEl.classList.add('active');
  animate(screenEl, {
    opacity: [0, 1],
    translateY: [15, 0],
    duration: 350,
    ease: 'outQuart',
  });
}

export function animateScreenOut(screenEl) {
  return new Promise(resolve => {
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
export function staggerIn(parentEl, selector = ':scope > *') {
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
export function flashElement(el, color = 'rgba(74,158,255,0.2)') {
  animate(el, {
    backgroundColor: [color, 'transparent'],
    duration: 400,
    ease: 'outQuart',
  });
}

// ---- Shake (for errors, damage) ----
export function shake(el) {
  animate(el, {
    translateX: [-6, 5, -4, 3, -1, 0],
    duration: 350,
    ease: 'inOutSine',
  });
}

// ---- Pulse (for important elements) ----
export function pulse(el) {
  animate(el, {
    scale: [1, 1.05, 1],
    duration: 300,
    ease: 'inOutSine',
  });
}

// ---- Event modal entrance ----
export function animateEventIn(overlayEl, modalEl) {
  overlayEl.classList.add('active');
  animate(modalEl, {
    scale: [0.85, 1],
    opacity: [0, 1],
    duration: 350,
    ease: 'outBack',
  });
}

// ---- Event modal exit ----
export function animateEventOut(overlayEl, modalEl) {
  return new Promise(resolve => {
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

// ---- Particles background ----
export class ParticleBackground {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.running = false;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  init(count = 40) {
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

  loop() {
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

  stop() {
    this.running = false;
  }
}

// ---- Toast animation ----
export function showToast(container, message, type = 'info', duration = 2500) {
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
let audioCtx = null;

function getAudioCtx() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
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
