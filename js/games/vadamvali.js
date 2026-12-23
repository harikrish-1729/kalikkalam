import { h } from '../ui.js';

const WIN = 25; // pull this many taps ahead to win
const LIMIT = 20000; // otherwise whoever is ahead after 20 seconds wins
const LEAD = 3500; // countdown after both players are ready
const GRACE = 4000; // if seat 0 has gone quiet this long after time is up, seat 1 may call the result
const SETTLE = 1200; // when time is up, wait this long for the last pulls from the other player to arrive

function counts(el) {
  const s = el.__s;
  const ctx = el.__ctx;
  const me = ctx.seat === 1 ? 1 : 0;
  const opp = 1 - me;
  const live = ctx.live || {};
  if (s.done && s.final) return [s.final[me], s.final[opp]];
  return [Math.max(live['p' + me] || 0, ctx.seat === me ? el.__count : 0), live['p' + opp] || 0];
}

function refresh(el) {
  const s = el.__s;
  const ctx = el.__ctx;
  const ui = el.__ui;
  if (!ui) return;
  const [a, b] = counts(el);
  const diff = Math.max(-WIN, Math.min(WIN, a - b));
  ui.wrap.style.transform = `translateX(${-(diff / WIN) * 38}%)`;
  const me = ctx.seat === 1 ? 1 : 0;
  ui.tA.textContent = ctx.seat == null ? ctx.names[me] : 'You';
  ui.tB.textContent = ctx.names[1 - me];
  ui.nA.textContent = `${a} pull${a === 1 ? '' : 's'}`;
  ui.nB.textContent = `${b} pull${b === 1 ? '' : 's'}`;

  const now = ctx.now();
  let big = '';
  let timer = '';
  if (s.startAt && !s.done) {
    if (now < s.startAt) big = String(Math.ceil((s.startAt - now) / 1000));
    else {
      if (now < s.startAt + 700) big = 'Pull!';
      timer = now >= s.startAt + LIMIT ? 'Time’s up!' : `${Math.ceil((s.startAt + LIMIT - now) / 1000)}s left`;
    }
  }
  ui.count.textContent = big;
  ui.timer.textContent = timer;

  const playing = ctx.seat != null;
  ui.ready.hidden = !(playing && ctx.ready && !s.startAt && !s.ready[ctx.seat]);
  ui.pull.hidden = !(playing && s.startAt && !s.done);
  ui.pull.disabled = !(playing && s.startAt && !s.done && now >= s.startAt && now < s.startAt + LIMIT);
  ui.help.textContent = !playing ? ''
    : s.done ? ''
      : !s.startAt ? (s.ready[ctx.seat] ? `Waiting for ${ctx.names[1 - ctx.seat]}…` : 'Both players press “I’m ready”. Then a countdown starts.')
        : now >= s.startAt + LIMIT ? 'Counting the pulls…'
          : 'Tap the button as fast as you can, or press the space bar.';
}

function judge(el) {
  // Seat 0's browser keeps score and announces the result, so both players see the same winner.
  // If seat 0 has left (closed the tab, lost the connection), seat 1 calls it once time is up.
  const s = el.__s;
  const ctx = el.__ctx;
  if (!ctx || (ctx.seat !== 0 && ctx.seat !== 1) || !ctx.ready || !s.startAt || s.done) return;
  const now = ctx.now();
  if (now < s.startAt || now < (el.__judged || 0)) return;
  if (ctx.seat === 1 && now < s.startAt + LIMIT + GRACE + 1000) return;
  const live = ctx.live || {};
  const c0 = Math.max(ctx.seat === 0 ? el.__count : 0, live.p0 || 0);
  const c1 = Math.max(ctx.seat === 1 ? el.__count : 0, live.p1 || 0);
  const d = c0 - c1;
  let w;
  if (Math.abs(d) >= WIN) w = d > 0 ? 0 : 1;
  else if (now >= s.startAt + LIMIT + SETTLE) w = d === 0 ? -1 : d > 0 ? 0 : 1;
  else return;
  el.__judged = now + 3000; // try again later if the result somehow doesn't land
  ctx.setLive(ctx.seat === 0 ? c0 : c1);
  ctx.send({ t: 'result', w, a: c0, b: c1 });
}

function tap(el) {
  const s = el.__s;
  const ctx = el.__ctx;
  const now = ctx && ctx.now();
  // Pulls count from "Pull!" until the time is up, the same for both players.
  if (!ctx || ctx.seat == null || !s.startAt || s.done || now < s.startAt || now >= s.startAt + LIMIT) return;
  el.__count++;
  if (!el.__flush) {
    el.__flush = setTimeout(() => {
      el.__flush = null;
      el.__ctx.setLive(el.__count);
    }, 80);
  }
  refresh(el);
  judge(el);
}

export default {
  id: 'vadamvali',
  name: 'Vadamvali',
  ml: 'വടംവലി',
  kerala: true,
  live: true,
  icon: '🪢',
  type: 'Real-time',
  blurb: 'The Onam tug of war. Tap as fast as you can to pull the rope to your side.',
  rules: [
    'Both players press “I’m ready”. After a 3-second countdown, the pulling starts.',
    'Tap the big button (or press the space bar) as fast as you can. Every tap pulls the rope towards you.',
    `Pull the gold ribbon over your line, ${WIN} pulls ahead of your friend, to win.`,
    `If nobody gets there in ${LIMIT / 1000} seconds, whoever is ahead wins.`,
    'Works best on a good connection.',
  ],

  init() {
    return { ready: [false, false], startAt: null, done: false, winner: null, final: null };
  },

  apply(s, m, by) {
    if (m.t === 'ready') {
      if (s.done || s.ready[by]) return null;
      s.ready[by] = true;
      if (s.ready[0] && s.ready[1]) s.startAt = (Number(m.at) || 0) + LEAD;
      return s;
    }
    if (m.t === 'result') {
      if (!s.startAt || s.done) return null;
      // Seat 1 may only call it when seat 0 hasn't, well after the time limit.
      if (by !== 0 && !(by === 1 && Number(m.at) >= s.startAt + LIMIT + GRACE)) return null;
      s.done = true;
      s.winner = m.w === 0 || m.w === 1 ? m.w : null;
      s.final = [Number(m.a) || 0, Number(m.b) || 0];
      return s;
    }
    return null;
  },

  status(s) {
    if (s.done) return { over: true, turn: null, winner: s.winner };
    return { over: false, turn: null, winner: null };
  },

  score(s) {
    return s.final ? s.final.map((n) => `${n} pulls`) : [];
  },

  note(s, ctx) {
    if (!s.startAt) {
      if (ctx.seat == null) return 'Waiting for both players to get ready';
      return s.ready[ctx.seat] ? `Waiting for ${ctx.names[1 - ctx.seat]} to get ready…` : 'Press “I’m ready” to start';
    }
    return ctx.now() < s.startAt ? 'Get ready…' : 'Pull!';
  },

  render(el, s, ctx) {
    el.__s = s;
    el.__ctx = ctx;
    const me = ctx.seat === 1 ? 1 : 0;
    const opp = 1 - me;

    if (el.__round !== ctx.round || !el.__ui || el.__seat !== ctx.seat) {
      el.__round = ctx.round;
      el.__seat = ctx.seat;
      el.__count = 0;
      el.__judged = 0;
      const ui = {
        wrap: h('div', { class: 'vv-ropewrap' }, h('div', { class: 'vv-rope' }), h('div', { class: 'vv-ribbon' })),
        count: h('div', { class: 'vv-count', 'aria-live': 'assertive' }),
        // Names in each player's colour, mixed with the text colour so they stay readable in every theme
        tA: h('span', { style: `color:var(--p${me});color:color-mix(in srgb, var(--p${me}) 62%, var(--ink))` }),
        tB: h('span', { style: `color:var(--p${opp});color:color-mix(in srgb, var(--p${opp}) 62%, var(--ink))` }),
        nA: h('span'),
        nB: h('span'),
        timer: h('span'),
        help: h('p', { class: 'vv-help' }),
        ready: h('button', { class: 'btn primary', onclick: () => el.__ctx.send({ t: 'ready' }) }, 'I’m ready'),
        pull: h('button', {
          class: `vv-pull p${me}`,
          onpointerdown: (e) => { e.preventDefault(); tap(el); },
        }, 'PULL!'),
      };
      el.__ui = ui;
      el.replaceChildren(h('div', { class: 'vv' },
        h('div', { class: 'vv-teams' }, ui.tA, ui.tB),
        h('div', { class: 'vv-field' },
          h('div', { class: 'vv-mark', style: 'left:12%' }),
          h('div', { class: 'vv-mark mid', style: 'left:50%' }),
          h('div', { class: 'vv-mark', style: 'left:88%' }),
          ui.wrap,
          h('span', { class: 'vv-end left', style: `background:var(--p${me})`, 'aria-hidden': 'true' }),
          h('span', { class: 'vv-end right', style: `background:var(--p${opp})`, 'aria-hidden': 'true' }),
          ui.count),
        h('div', { class: 'vv-nums' }, ui.nA, ui.timer, ui.nB),
        ui.ready,
        ui.pull,
        ui.help));
    }

    if (!el.__tick) {
      el.__tick = setInterval(() => { refresh(el); judge(el); }, 100);
      document.addEventListener('keydown', (e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        if (e.target.closest && e.target.closest('input, textarea')) return;
        const st = el.__s;
        if (!st || !st.startAt || st.done) return;
        e.preventDefault();
        if (!e.repeat) tap(el);
      });
    }
    refresh(el);
    judge(el);
  },
};
