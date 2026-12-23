import { h } from '../ui.js';

// 14 pits: 0–6 belong to seat 0, 7–13 to seat 1. Sowing goes 0 → 13 and around (anticlockwise).
const PITS = 14;
const START = 5;
const sideOf = (i) => (i < 7 ? 0 : 1);
const sideEmpty = (pits, p) => pits.slice(p * 7, p * 7 + 7).every((n) => n === 0);

// Seed positions inside a pit (golden-angle spiral), as % of the pit's size.
const SPOTS = Array.from({ length: 16 }, (_, k) => {
  const a = k * 2.39996;
  const rad = 7 + 24 * Math.sqrt(k / 16);
  return [50 + rad * Math.cos(a), 50 + rad * Math.sin(a), (k * 47) % 180];
});

export default {
  id: 'pallanguzhi',
  name: 'Pallanguzhi',
  ml: 'പല്ലാങ്കുഴി',
  kerala: true,
  icon: '🥥',
  type: 'Turn-based',
  blurb: 'The traditional pit-and-seed board game. Sow seeds round the board and capture them.',
  rules: [
    `The board has 14 pits, 7 on each side, with ${START} seeds in every pit. Your pits are the bottom row.`,
    'On your turn, pick one of your pits. Its seeds are sown one by one into the following pits, going anticlockwise round the board.',
    'When the last seed drops, pick up the seeds from the next pit and keep sowing.',
    'If the next pit is empty, you capture all the seeds in the pit after it, and your turn ends. If both are empty, your turn just ends.',
    'Pasu: whenever a pit reaches exactly 4 seeds while sowing, the owner of that pit takes those 4 seeds.',
    'When a player has no seeds left on their side at the start of their turn, the game ends. Seeds left on the board go to the side they’re on. Most seeds wins.',
  ],

  init(rng, first) {
    return { pits: Array(PITS).fill(START), stores: [0, 0], turn: first, trace: null, done: false, lastNote: '' };
  },

  apply(s, m, by) {
    if (m.t !== 'sow' || by !== s.turn || s.done) return null;
    const p = m.p;
    if (!Number.isInteger(p) || p < 0 || p >= PITS || sideOf(p) !== by || s.pits[p] === 0) return null;

    const trace = [];
    const snap = (hi, kind) => trace.push({ p: s.pits.slice(), st: s.stores.slice(), hi, kind });
    let hand = s.pits[p];
    s.pits[p] = 0;
    let pos = p;
    let guard = 0;
    let captured = 0;
    let pasu = 0;
    snap(p, 'pick');
    for (;;) {
      while (hand > 0) {
        pos = (pos + 1) % PITS;
        s.pits[pos]++;
        hand--;
        snap(pos, 'sow');
        if (s.pits[pos] === 4) {
          s.stores[sideOf(pos)] += 4;
          if (sideOf(pos) === by) pasu += 4;
          s.pits[pos] = 0;
          snap(pos, 'pasu');
        }
      }
      const next = (pos + 1) % PITS;
      if (s.pits[next] > 0 && guard++ < 200) {
        hand = s.pits[next];
        s.pits[next] = 0;
        pos = next;
        snap(next, 'pick');
        continue;
      }
      const after = (next + 1) % PITS;
      if (s.pits[next] === 0 && s.pits[after] > 0) {
        captured = s.pits[after];
        s.stores[by] += captured;
        s.pits[after] = 0;
        snap(after, 'cap');
      }
      break;
    }
    s.trace = trace;
    s.lastNote = [captured ? `captured ${captured}` : '', pasu ? `pasu +${pasu}` : ''].filter(Boolean).join(', ');
    s.lastBy = by;
    s.turn = 1 - by;
    if (sideEmpty(s.pits, s.turn)) {
      // Game over: seeds left on the board go to whoever's side they're on.
      for (let i = 0; i < PITS; i++) {
        s.stores[sideOf(i)] += s.pits[i];
        s.pits[i] = 0;
      }
      s.done = true;
    }
    return s;
  },

  status(s) {
    if (s.done) {
      const [a, b] = s.stores;
      return { over: true, turn: null, winner: a === b ? null : a > b ? 0 : 1 };
    }
    return { over: false, turn: s.turn, winner: null };
  },

  cheer(a, b, seat) {
    const d = b.stores[seat] - a.stores[seat];
    return d >= 8 ? 'great' : d > 0 ? 'nice' : null;
  },

  score(s) {
    return s.stores.map((n) => `${n} seeds`);
  },

  note(s, ctx) {
    if (!s.lastNote || s.lastBy == null) return null;
    const who = s.lastBy === ctx.seat ? 'You' : ctx.names[s.lastBy];
    const next = s.turn === ctx.seat ? 'Your turn' : `${ctx.names[s.turn]}’s turn`;
    return `${who} ${s.lastNote}. ${next}`;
  },

  render(el, s, ctx) {
    const me = ctx.seat === 1 ? 1 : 0;
    const opp = 1 - me;
    const mine = Array.from({ length: 7 }, (_, k) => me * 7 + k); // left → right along the bottom
    const theirs = Array.from({ length: 7 }, (_, k) => opp * 7 + 6 - k); // right → left along the top
    const animate = el.__applied != null && ctx.applied === el.__applied + 1 && el.__round === ctx.round && s.trace && s.trace.length > 1;
    el.__applied = ctx.applied;
    el.__round = ctx.round;
    clearInterval(el.__timer);
    el.__busy = false;

    const pit = (i, pits, hi, kind) => {
      const n = pits[i];
      const can = !el.__busy && ctx.canMove && sideOf(i) === ctx.seat && n > 0;
      return h('button', {
        class: 'pit' + (can ? ' can' : '') + (hi === i ? ` hi ${kind}` : ''),
        disabled: !can,
        'aria-label': `${ctx.seat != null && sideOf(i) === ctx.seat ? 'Your' : `${ctx.names[sideOf(i)]}’s`} pit with ${n} seed${n === 1 ? '' : 's'}`,
        onclick: () => { if (!el.__busy) ctx.send({ t: 'sow', p: i }); },
      },
      SPOTS.slice(0, Math.min(n, 16)).map(([x, y, a]) => h('span', { class: 'seed', style: `left:${x}%;top:${y}%;--a:${a}deg` })),
      h('span', { class: 'n' + (n ? '' : ' zero') }, String(n)));
    };

    const draw = (pits, stores, hi, kind) => {
      el.replaceChildren(h('div', { class: 'pz' },
        h('div', { class: 'pz-side' }, h('span', {}, `${ctx.names[opp]}’s pits`), h('span', {}, 'Captured ', h('b', {}, String(stores[opp])))),
        h('div', { class: 'pz-row' }, theirs.map((i) => pit(i, pits, hi, kind))),
        h('div', { class: 'pz-mid' }),
        h('div', { class: 'pz-row' }, mine.map((i) => pit(i, pits, hi, kind))),
        h('div', { class: 'pz-side' }, h('span', {}, ctx.seat == null ? `${ctx.names[me]}’s pits` : 'Your pits'), h('span', {}, 'Captured ', h('b', {}, String(stores[me]))))));
    };

    if (!animate) {
      draw(s.pits, s.stores, null, '');
      return;
    }
    // Replay the last move seed by seed.
    const frames = s.trace;
    const dt = Math.max(45, Math.min(190, 5000 / frames.length));
    let k = 0;
    el.__busy = true;
    draw(frames[0].p, frames[0].st, frames[0].hi, frames[0].kind);
    el.__timer = setInterval(() => {
      k++;
      if (k >= frames.length) {
        clearInterval(el.__timer);
        el.__busy = false;
        draw(s.pits, s.stores, null, '');
        return;
      }
      const f = frames[k];
      draw(f.p, f.st, f.hi, f.kind);
    }, dt);
  },
};
