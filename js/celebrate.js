// Celebrations: the gift for a win, an encouraging card after a loss or a draw, and cheers for
// good moves. Every theme has its own prize, effects, words and sounds.
import { h } from './ui.js';
import { play } from './sound.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const theme = () => document.documentElement.dataset.theme || 'classic';
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- each theme's words, prize and effects ----------
const FX = {
  classic: {
    prize: '🏆', effect: 'confetti', colors: ['#c9a13b', '#e6c66a', '#2f6b3f', '#b8372b', '#fffaf0'],
    win: ['Well played!', 'A fine victory!', 'Magnificent!'],
    lose: ['Good game! The next one is yours.', 'So close. Play another?', 'Well fought!'],
    draw: ['Honours even!', 'A perfect tie.'], loseIcon: '🤝', drawIcon: '🤝',
    nice: ['Nice!', 'Well done!', 'Good move!'], great: ['Superb!', 'Brilliant!', 'Excellent!'],
    run: (n) => `${n} in a row!`,
  },
  modern: {
    prize: '🏅', effect: 'shapes', colors: ['#4f46e5', '#8b5cf6', '#db2777', '#0ea5e9', '#f59e0b', '#10b981'],
    win: ['Victory!', 'You nailed it.', 'Clean win.'],
    lose: ['Nice try. Rematch?', 'Close one. Run it back?', 'Good effort. Go again?'],
    draw: ['Dead even.', 'All square.'], loseIcon: '💪', drawIcon: '⚖️',
    nice: ['Nice move', 'Smart', '+1'], great: ['Great move!', 'Outstanding', 'Big play'],
    run: (n) => `${n} in a row`,
  },
  retro: {
    prize: '👾', effect: 'pixels', colors: ['#ff3ea5', '#00e5ff', '#ffd23f', '#3dff8a', '#ffffff'],
    win: ['YOU WIN!', 'HIGH SCORE!', 'LEVEL CLEAR!'],
    lose: ['GAME OVER. INSERT COIN?', 'CONTINUE? 10… 9… 8…', 'TRY AGAIN, PLAYER!'],
    draw: ['DRAW GAME!', 'TIME OVER. NO WINNER.'], loseIcon: '👾', drawIcon: '🎮',
    nice: ['+1UP', 'NICE!', 'BONUS!'], great: ['COMBO!', 'PERFECT!', 'POWER UP!'],
    run: (n) => `COMBO x${n}`,
  },
  simple: {
    prize: '', effect: 'none', colors: [],
    win: ['You won.'], lose: ['You lost. Try again?'], draw: ['It’s a draw.'], loseIcon: '↻', drawIcon: '=',
    nice: ['Good move'], great: ['Great move'], run: (n) => `${n} in a row`,
  },
  jazzy: {
    prize: '🥳', effect: 'party', colors: ['#ff2e88', '#ff8a00', '#ffd166', '#00a99d', '#c026d3', '#6d28d9'],
    emoji: ['🎉', '🎊', '✨', '🎈', '💥', '⭐', '🪅'],
    win: ['Woohoo! You won!', 'Party time!', 'You rock!'],
    lose: ['Oof! Shake it off and go again 💃', 'Next round is yours!', 'So close! Again?'],
    draw: ['Tie! Fist bump!', 'Nobody wins, everybody dances!'], loseIcon: '💃', drawIcon: '🤜🤛',
    nice: ['🔥 Nice!', '⭐ Sweet!', '💥 Boom!'], great: ['🚀 Amazing!', '🤩 Wow!', '🎯 Bullseye!'],
    run: (n) => `🔥 x${n} On fire!`,
  },
  complex: {
    prize: '💠', effect: 'fireworks', colors: ['#3dd6c6', '#ffb347', '#5aa9ff', '#ff6b4a', '#93f2e8'],
    win: ['VICTORY CONFIRMED', 'MISSION COMPLETE', 'TARGET ACHIEVED'],
    lose: ['Defeat logged. Recalibrate and go again.', 'Analysing… the next round favours you.', 'Systems ready for a rematch.'],
    draw: ['STALEMATE', 'EQUILIBRIUM REACHED'], loseIcon: '🛰️', drawIcon: '⚖️',
    nice: ['+1 GAIN', 'EFFICIENT', 'LOCKED IN'], great: ['CRITICAL HIT', 'OPTIMAL MOVE', 'OVERDRIVE'],
    run: (n) => `STREAK x${n}`,
  },
  beautiful: {
    prize: '💐', effect: 'petals', colors: ['#f9a8d4', '#fbcfe8', '#f472b6', '#c4b5fd', '#fde68a', '#ffffff'],
    win: ['Beautifully played!', 'You won! 🌸', 'A lovely victory!'],
    lose: ['Every game makes you better 🌱', 'A lovely game. Another?', 'Bloom again next round 🌷'],
    draw: ['A sweet tie 💞', 'Perfectly matched.'], loseIcon: '🌱', drawIcon: '🌸',
    nice: ['Lovely!', 'Pretty move!', 'Sweet!'], great: ['Wonderful!', 'Gorgeous!', 'Dazzling!'],
    run: (n) => `${n} in a row, wonderful!`,
  },
  elegant: {
    prize: '🥂', effect: 'glitter', colors: ['#c9a24a', '#e6cd8b', '#fff3c4', '#b8902f'],
    win: ['Victory', 'Splendidly played', 'Bravo'],
    lose: ['A fine game. Shall we play another?', 'Well contested.', 'Until the next game.'],
    draw: ['Honours even', 'A gentleman’s draw'], loseIcon: '🎩', drawIcon: '🤝',
    nice: ['Bravo', 'Well judged', 'Fine move'], great: ['Masterful', 'Exquisite', 'Superb'],
    run: (n) => `Encore, ×${n}`,
  },
};
const fxOf = () => FX[theme()] || FX.classic;

// ---------- particles, drawn on one canvas over the page ----------
let cv = null;
let cx = null;
let W = 0;
let H = 0;
let parts = [];
let raf = 0;
let last = 0;

function size() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function canvas() {
  if (!cv) {
    cv = h('canvas', { class: 'fx-canvas', 'aria-hidden': 'true' });
    cx = cv.getContext('2d');
    window.addEventListener('resize', () => cv && size());
  }
  if (!cv.isConnected) document.body.append(cv);
  size();
}
function add(p) {
  parts.push(p);
  if (!raf) raf = requestAnimationFrame(tick);
}
function tick(t) {
  const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016);
  last = t;
  cx.clearRect(0, 0, W, H);
  const now = parts;
  parts = [];
  for (const p of now) {
    p.age += dt;
    if (p.age < 0) { parts.push(p); continue; } // waiting to start
    if (p.step(dt) !== false) parts.push(p);
  }
  if (parts.length) raf = requestAnimationFrame(tick);
  else {
    raf = 0;
    last = 0;
    cx.clearRect(0, 0, W, H);
  }
}
const fade = (p) => Math.max(0, Math.min(1, (p.life - p.age) / 0.6));

/** A particle that falls or flies with simple physics. draw(p) paints it at (0,0). */
function body(o) {
  return {
    age: -(o.delay || 0), vx: 0, vy: 0, g: 400, drag: 0.6, rot: 0, vr: 0, life: 4, ...o,
    step(dt) {
      this.vy += this.g * dt;
      const k = Math.max(0, 1 - this.drag * dt);
      this.vx *= k;
      this.vy *= k;
      if (this.sway) this.vx += Math.sin(this.age * this.sway) * 40 * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.rot += this.vr * dt;
      if (this.age > this.life || this.y > H + 60 || this.y < -400) return false;
      cx.save();
      cx.globalAlpha = fade(this) * (this.alpha ? this.alpha(this) : 1);
      cx.translate(this.snap ? Math.round(this.x / 4) * 4 : this.x, this.snap ? Math.round(this.y / 4) * 4 : this.y);
      cx.rotate(this.rot);
      this.draw(this);
      cx.restore();
      return true;
    },
  };
}

const confettiPiece = (x, y, vx, vy, c, delay = 0) => body({
  x, y, vx, vy, c, delay, g: 380, drag: 1.1, vr: rand(-7, 7), life: rand(3, 5), flip: rand(0, TAU), w: rand(7, 12), hh: rand(4, 7),
  draw(p) {
    cx.scale(1, Math.cos(p.age * 9 + p.flip));
    cx.fillStyle = p.c;
    cx.fillRect(-p.w / 2, -p.hh / 2, p.w, p.hh);
  },
});

const SHAPES = ['circle', 'square', 'tri', 'ring'];
const shapePiece = (x, y, vx, vy, c, kind) => body({
  x, y, vx, vy, c, kind, g: 520, drag: 1.4, vr: rand(-5, 5), life: rand(2.2, 3.4), s: rand(6, 12),
  draw(p) {
    cx.fillStyle = p.c;
    cx.strokeStyle = p.c;
    cx.lineWidth = 3;
    cx.beginPath();
    if (p.kind === 'circle') cx.arc(0, 0, p.s / 2, 0, TAU);
    else if (p.kind === 'square') cx.rect(-p.s / 2, -p.s / 2, p.s, p.s);
    else if (p.kind === 'tri') { cx.moveTo(0, -p.s / 1.6); cx.lineTo(p.s / 1.8, p.s / 2.4); cx.lineTo(-p.s / 1.8, p.s / 2.4); cx.closePath(); }
    else { cx.arc(0, 0, p.s / 2, 0, TAU); cx.stroke(); return; }
    cx.fill();
  },
});

const pixel = (x, y, vx, vy, c, sz = 8) => body({
  x, y, vx, vy, c, sz, g: 700, drag: 0.4, snap: true, life: rand(1.4, 2.4),
  alpha: (p) => (Math.floor(p.age * 12) % 5 === 0 ? 0.35 : 1),
  draw(p) {
    cx.fillStyle = p.c;
    cx.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz);
  },
});

const emojiPiece = (x, y, vx, vy, e, s = 28, delay = 0) => body({
  x, y, vx, vy, e, s, delay, g: 520, drag: 0.7, vr: rand(-4, 4), life: rand(2.4, 3.6),
  draw(p) {
    cx.font = `${p.s}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillText(p.e, 0, 0);
  },
});

const balloon = (x, c, delay) => body({
  x, y: H + 60, vx: rand(-15, 15), vy: rand(-170, -120), c, delay, g: 0, drag: 0, sway: rand(1.5, 2.5), life: 7,
  draw(p) {
    cx.strokeStyle = 'rgba(80,60,90,.5)';
    cx.lineWidth = 1.2;
    cx.beginPath();
    cx.moveTo(0, 24);
    cx.quadraticCurveTo(6, 40, -2, 58);
    cx.stroke();
    cx.fillStyle = p.c;
    cx.beginPath();
    cx.ellipse(0, 0, 18, 23, 0, 0, TAU);
    cx.fill();
    cx.fillStyle = 'rgba(255,255,255,.45)';
    cx.beginPath();
    cx.ellipse(-6, -8, 4, 7, -0.4, 0, TAU);
    cx.fill();
    cx.fillStyle = p.c;
    cx.beginPath();
    cx.moveTo(-4, 24); cx.lineTo(4, 24); cx.lineTo(0, 19);
    cx.fill();
  },
});

const petal = (x, y, c, delay = 0, up = false) => body({
  x, y, c, delay, vx: rand(-30, 30), vy: up ? rand(-160, -60) : rand(30, 70), g: up ? 60 : 12, drag: 0.3,
  sway: rand(1.2, 2.4), vr: rand(-2, 2), life: up ? 2.2 : rand(5, 8), s: rand(7, 12),
  draw(p) {
    const gr = cx.createLinearGradient(-p.s, 0, p.s, 0);
    gr.addColorStop(0, p.c);
    gr.addColorStop(1, '#ffffff');
    cx.fillStyle = gr;
    cx.beginPath();
    cx.ellipse(0, 0, p.s, p.s * 0.55, 0, 0, TAU);
    cx.fill();
  },
});

const heart = (x, y, c, delay = 0) => body({
  x, y, c, delay, vx: rand(-40, 40), vy: rand(-160, -80), g: 30, drag: 0.4, life: 2.4, s: rand(7, 11), sway: 2,
  draw(p) {
    const s = p.s;
    cx.fillStyle = p.c;
    cx.beginPath();
    cx.moveTo(0, s * 0.35);
    cx.bezierCurveTo(-s * 1.2, -s * 0.4, -s * 0.4, -s * 1.1, 0, -s * 0.45);
    cx.bezierCurveTo(s * 0.4, -s * 1.1, s * 1.2, -s * 0.4, 0, s * 0.35);
    cx.fill();
  },
});

function starPath(r) {
  cx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rr = i % 2 ? r * 0.28 : r;
    cx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  cx.closePath();
}
const glint = (x, y, c, o = {}) => body({
  x, y, c, g: 18, drag: 0.2, vy: rand(20, 55), vx: rand(-10, 10), vr: rand(-1, 1), life: rand(3, 6), s: rand(2.5, 5.5), tw: rand(4, 9), ...o,
  alpha: (p) => 0.45 + 0.55 * Math.abs(Math.sin(p.age * p.tw)),
  draw(p) {
    cx.fillStyle = p.c;
    cx.shadowColor = p.c;
    cx.shadowBlur = 8;
    starPath(p.s);
    cx.fill();
  },
});

/** A spark with a fading trail, for fireworks. */
const spark = (x, y, vx, vy, c, life = 1.3) => ({
  x, y, vx, vy, c, life, age: 0, px: x, py: y,
  step(dt) {
    this.px = this.x;
    this.py = this.y;
    this.vy += 160 * dt;
    this.vx *= 1 - 1.6 * dt;
    this.vy *= 1 - 1.6 * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.age > this.life) return false;
    cx.save();
    cx.globalCompositeOperation = 'lighter';
    cx.globalAlpha = Math.max(0, 1 - this.age / this.life);
    cx.strokeStyle = this.c;
    cx.lineWidth = 2;
    cx.beginPath();
    cx.moveTo(this.px - this.vx * 0.03, this.py - this.vy * 0.03);
    cx.lineTo(this.x, this.y);
    cx.stroke();
    cx.restore();
    return true;
  },
});
const rocket = (x, toY, colors, delay) => ({
  x, y: H + 10, toY, age: -delay, vy: -Math.sqrt(2 * 900 * (H - toY)),
  step(dt) {
    this.vy += 900 * dt;
    this.y += this.vy * dt;
    if (this.vy >= -40 || this.y <= this.toY) {
      const c = pick(colors);
      const c2 = pick(colors);
      const n = 64;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(-0.05, 0.05);
        const sp = rand(180, 320);
        add(spark(this.x, this.y, Math.cos(a) * sp, Math.sin(a) * sp, i % 3 ? c : c2, rand(1, 1.6)));
      }
      return false;
    }
    cx.save();
    cx.globalCompositeOperation = 'lighter';
    cx.fillStyle = '#fff7d6';
    cx.beginPath();
    cx.arc(this.x, this.y, 2.5, 0, TAU);
    cx.fill();
    cx.restore();
    return true;
  },
});
const ring = (x, y, c, delay = 0, max = 90) => ({
  x, y, c, age: -delay, life: 0.7, max,
  step() {
    if (this.age > this.life) return false;
    const k = this.age / this.life;
    cx.save();
    cx.globalAlpha = 1 - k;
    cx.strokeStyle = this.c;
    cx.lineWidth = 3 * (1 - k) + 1;
    cx.beginPath();
    cx.arc(this.x, this.y, 10 + k * this.max, 0, TAU);
    cx.stroke();
    cx.restore();
    return true;
  },
});

/** The big effect for a win, from point (x, y) (the gift). */
function bigEffect(x, y) {
  const f = fxOf();
  const C = f.colors;
  switch (f.effect) {
    case 'confetti':
      for (let i = 0; i < 90; i++) add(confettiPiece(x, y, rand(-420, 420), rand(-700, -250), pick(C), rand(0, 0.15)));
      for (let i = 0; i < 70; i++) add(confettiPiece(rand(0, W), rand(-200, -20), rand(-40, 40), rand(40, 160), pick(C), rand(0.2, 1.6)));
      break;
    case 'shapes':
      for (let i = 0; i < 110; i++) {
        const a = rand(0, TAU);
        const sp = rand(200, 650);
        add(shapePiece(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 200, pick(C), pick(SHAPES)));
      }
      break;
    case 'pixels':
      for (let wave = 0; wave < 3; wave++) {
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * TAU;
          const sp = 260 + wave * 120;
          const p = pixel(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 120, pick(C), 8 + wave * 2);
          p.age = -wave * 0.18;
          add(p);
        }
      }
      break;
    case 'party':
      for (let i = 0; i < 26; i++) {
        add(emojiPiece(0, H, rand(250, 520), rand(-900, -600), pick(f.emoji), rand(22, 34), rand(0, 0.5)));
        add(emojiPiece(W, H, -rand(250, 520), rand(-900, -600), pick(f.emoji), rand(22, 34), rand(0, 0.5)));
      }
      for (let i = 0; i < 60; i++) add(confettiPiece(x, y, rand(-480, 480), rand(-760, -260), pick(C), rand(0, 0.2)));
      for (let i = 0; i < 9; i++) add(balloon(rand(W * 0.08, W * 0.92), pick(C), rand(0.1, 1.4)));
      break;
    case 'fireworks':
      for (let i = 0; i < 7; i++) add(rocket(rand(W * 0.12, W * 0.88), rand(H * 0.12, H * 0.45), C, i * 0.35));
      add(ring(x, y, C[0], 0, 160));
      add(ring(x, y, C[1], 0.15, 220));
      break;
    case 'petals':
      for (let i = 0; i < 60; i++) add(petal(rand(0, W), rand(-200, -10), pick(C), rand(0, 2.5)));
      for (let i = 0; i < 18; i++) add(heart(x + rand(-30, 30), y, pick(['#f472b6', '#fb7185', '#e879f9']), rand(0, 0.6)));
      break;
    case 'glitter':
      for (let i = 0; i < 110; i++) add(glint(rand(0, W), rand(-H * 0.6, 0), pick(C), { delay: rand(0, 1.5) }));
      for (let i = 0; i < 40; i++) {
        const a = rand(0, TAU);
        const sp = rand(60, 260);
        add(glint(x, y, pick(C), { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 40, drag: 1.6, life: rand(1.6, 2.6) }));
      }
      break;
    default:
  }
}

/** The small effect for a cheer, at (x, y). */
function smallEffect(x, y, great) {
  const f = fxOf();
  const C = f.colors;
  const n = great ? 2 : 1;
  switch (f.effect) {
    case 'confetti':
      for (let i = 0; i < 14 * n; i++) add(confettiPiece(x, y, rand(-180, 180), rand(-360, -140), pick(C)));
      break;
    case 'shapes':
      for (let i = 0; i < 12 * n; i++) { const a = rand(0, TAU); add(shapePiece(x, y, Math.cos(a) * 220, Math.sin(a) * 220 - 100, pick(C), pick(SHAPES))); }
      break;
    case 'pixels':
      for (let i = 0; i < 14 * n; i++) { const a = (i / (14 * n)) * TAU; add(pixel(x, y, Math.cos(a) * 200, Math.sin(a) * 200 - 80, pick(C), 6)); }
      break;
    case 'party':
      for (let i = 0; i < 5 * n; i++) add(emojiPiece(x, y, rand(-200, 200), rand(-420, -220), pick(f.emoji), 24));
      break;
    case 'fireworks':
      add(ring(x, y, C[0]));
      if (great) add(ring(x, y, C[1], 0.12, 130));
      for (let i = 0; i < 16 * n; i++) { const a = (i / (16 * n)) * TAU; add(spark(x, y, Math.cos(a) * 200, Math.sin(a) * 200, pick(C), 0.8)); }
      break;
    case 'petals':
      for (let i = 0; i < 5 * n; i++) add(petal(x + rand(-20, 20), y, pick(C), 0, true));
      for (let i = 0; i < 3 * n; i++) add(heart(x + rand(-20, 20), y, '#f472b6'));
      break;
    case 'glitter':
      for (let i = 0; i < 14 * n; i++) { const a = rand(0, TAU); const sp = rand(40, 150); add(glint(x, y, pick(C), { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 30, drag: 1.8, life: 1.3 })); }
      break;
    default:
  }
}

// ---------- the win gift and the cards ----------
let layer = null;
let layerTimer = 0;
let fxTimers = [];

export function closeFx() {
  clearTimeout(layerTimer);
  for (const t of fxTimers) clearTimeout(t);
  fxTimers = [];
  if (layer) {
    layer.remove();
    layer = null;
  }
  document.removeEventListener('keydown', onKey);
}
function onKey(e) {
  if (e.key === 'Escape') closeFx();
}
const later = (ms, fn) => fxTimers.push(setTimeout(fn, ms));

/**
 * Show the result of a game.
 * kind: 'win' | 'lose' | 'draw'. opts: { title?, sub?, againLabel?, onAgain?, preview? }
 */
export function celebrate(kind, opts = {}) {
  closeFx();
  parts = []; // a fresh start: no leftovers from an earlier effect
  // opts.words: the same phrases in another language, for a game shown in Malayalam.
  const f = { ...fxOf(), ...(opts.words || {}) };
  const th = theme();
  const motion = !still();
  const buttons = [];
  if (opts.onAgain) {
    buttons.push(h('button', { type: 'button', class: 'btn primary', onclick: () => { closeFx(); opts.onAgain(); } }, opts.againLabel || 'Play again'));
  }
  if (opts.preview) {
    buttons.push(h('button', {
      type: 'button', class: 'btn',
      onclick: async () => { closeFx(); (await import('./theme.js')).openThemePicker(); },
    }, 'Pick another theme'));
  }
  buttons.push(h('button', { type: 'button', class: 'btn', onclick: closeFx }, f.close || 'Close'));

  if (kind === 'win') {
    const gift = h('div', { class: 'fx-gift', 'aria-hidden': 'true' },
      h('div', { class: 'fx-box' }, h('span', { class: 'fx-base' }), h('span', { class: 'fx-lid' })),
      h('div', { class: 'fx-prize' }, f.prize),
      h('span', { class: 'fx-check' }));
    // The tick for the Simple theme
    gift.querySelector('.fx-check').innerHTML = '<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="M15 27 l7 7 l15 -16"/></svg>';
    const card = h('div', { class: 'fx-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fx-title', tabindex: '-1' },
      gift,
      h('h2', { class: 'fx-title', id: 'fx-title' }, opts.title || pick(f.win)),
      opts.sub ? h('p', { class: 'fx-sub' }, opts.sub) : null,
      h('div', { class: 'fx-btns' }, buttons));
    layer = h('div', { class: `fx-layer win${motion ? '' : ' still'}`, onclick: (e) => { if (e.target === layer) closeFx(); } }, card);
    document.body.append(layer);
    card.focus({ preventScroll: true });
    document.addEventListener('keydown', onKey);
    const open = motion && th !== 'simple' ? 1050 : 150; // the moment the gift opens
    later(open, () => {
      play(th, 'win');
      if (!motion) return;
      canvas();
      const r = gift.getBoundingClientRect();
      bigEffect(r.left + r.width / 2, r.top + r.height * 0.4);
    });
    return;
  }

  // Losing or a draw: an encouraging card at the bottom that goes away by itself.
  const card = h('div', { class: 'fx-card small', role: 'status' },
    h('div', { class: 'fx-icon', 'aria-hidden': 'true' }, kind === 'draw' ? f.drawIcon : f.loseIcon),
    h('div', { class: 'fx-words' },
      h('p', { class: 'fx-title' }, opts.title || pick(kind === 'draw' ? f.draw : f.lose)),
      opts.sub ? h('p', { class: 'fx-sub' }, opts.sub) : null),
    h('div', { class: 'fx-btns' }, buttons));
  layer = h('div', { class: `fx-layer sheet ${kind}${motion ? '' : ' still'}` }, card);
  document.body.append(layer);
  document.addEventListener('keydown', onKey);
  play(th, kind === 'draw' ? 'draw' : 'lose');
  layerTimer = setTimeout(closeFx, 9000);
}

/**
 * A cheer for a good move, shown over `anchor` (the board).
 * level: 'nice' | 'great'; run: how many good moves in a row (2 or more shows the streak).
 */
export function cheer(anchor, level = 'nice', run = 1, words = null) {
  const f = { ...fxOf(), ...(words || {}) };
  const th = theme();
  const great = level === 'great' || run >= 3;
  const r = anchor && anchor.getBoundingClientRect();
  const visible = r && r.bottom > 0 && r.top < window.innerHeight;
  const x = visible ? r.left + r.width / 2 : window.innerWidth / 2;
  const y = visible ? Math.max(70, r.top + Math.min(r.height * 0.3, 160)) : window.innerHeight / 3;
  const text = run >= 2 ? f.run(run) : pick(great ? f.great : f.nice);
  const pop = h('div', { class: `fx-cheer${great ? ' great' : ''}`, role: 'status', style: `left:${x}px;top:${y}px` }, text);
  document.body.append(pop);
  setTimeout(() => pop.remove(), 1600);
  play(th, great ? 'great' : 'nice');
  if (!still()) {
    canvas();
    smallEffect(x, y, great);
  }
}
