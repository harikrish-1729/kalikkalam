import { svg, h } from '../ui.js';

const N = 5; // 5×5 boxes, 6×6 dots
const G = 60; // spacing
const M = 22; // margin
const SIZE = N * G + 2 * M;

// Horizontal edges: index r*N + c (r 0..N, c 0..N-1). Vertical: r*(N+1) + c (r 0..N-1, c 0..N).
const boxDone = (s, r, c) => s.h[r * N + c] >= 0 && s.h[(r + 1) * N + c] >= 0 && s.v[r * (N + 1) + c] >= 0 && s.v[r * (N + 1) + c + 1] >= 0;

export default {
  id: 'dots',
  name: 'Dots and Boxes',
  icon: '🔲',
  type: 'Turn-based',
  blurb: 'Draw lines between dots. Close a box to claim it and go again.',
  rules: [
    'Take turns drawing one line between two dots next to each other.',
    'If your line closes a box, the box is yours and you draw another line.',
    'When every box is taken, the player with more boxes wins.',
    'Watch out: drawing the third side of a box lets your friend close it.',
  ],

  init(rng, first) {
    return {
      h: Array((N + 1) * N).fill(-1),
      v: Array(N * (N + 1)).fill(-1),
      box: Array(N * N).fill(-1),
      pts: [0, 0],
      turn: first,
      last: null,
    };
  },

  apply(s, m, by) {
    if (m.t !== 'line' || by !== s.turn) return null;
    const arr = m.k === 'h' ? s.h : m.k === 'v' ? s.v : null;
    if (!arr || !Number.isInteger(m.i) || m.i < 0 || m.i >= arr.length || arr[m.i] >= 0) return null;
    arr[m.i] = by;
    s.last = [m.k, m.i];
    const near = m.k === 'h'
      ? [[Math.floor(m.i / N) - 1, m.i % N], [Math.floor(m.i / N), m.i % N]]
      : [[Math.floor(m.i / (N + 1)), (m.i % (N + 1)) - 1], [Math.floor(m.i / (N + 1)), m.i % (N + 1)]];
    let got = 0;
    for (const [r, c] of near) {
      if (r < 0 || r >= N || c < 0 || c >= N || s.box[r * N + c] >= 0) continue;
      if (boxDone(s, r, c)) {
        s.box[r * N + c] = by;
        s.pts[by]++;
        got++;
      }
    }
    if (!got) s.turn = 1 - by;
    return s;
  },

  status(s) {
    if (s.box.every((b) => b >= 0)) {
      const [a, b] = s.pts;
      return { over: true, turn: null, winner: a === b ? null : a > b ? 0 : 1 };
    }
    return { over: false, turn: s.turn, winner: null };
  },

  cheer(a, b, seat) {
    const d = b.pts[seat] - a.pts[seat];
    return d >= 2 ? 'great' : d > 0 ? 'nice' : null;
  },

  score(s) {
    return s.pts.map((n) => `${n} box${n === 1 ? '' : 'es'}`);
  },

  render(el, s, ctx) {
    const px = (c) => M + c * G;
    const parts = [];
    const initial = (p) => (ctx.names[p] || '?').trim().charAt(0).toUpperCase() || '?';

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const o = s.box[r * N + c];
        parts.push(svg('rect', { class: 'box' + (o >= 0 ? ` b${o}` : ''), x: px(c) + 4, y: px(r) + 4, width: G - 8, height: G - 8, rx: 6 }));
        if (o >= 0) parts.push(svg('text', { class: `bl b${o}`, x: px(c) + G / 2, y: px(r) + G / 2 }, initial(o)));
      }
    }

    const edge = (k, i, x1, y1, x2, y2) => {
      const o = k === 'h' ? s.h[i] : s.v[i];
      const isLast = s.last && s.last[0] === k && s.last[1] === i;
      const open = o < 0 && ctx.canMove;
      return svg('g', {
        class: 'edge' + (o >= 0 ? ` t${o}` : '') + (open ? ' open' : '') + (isLast ? ' last' : ''),
        role: open ? 'button' : null,
        tabindex: open ? '0' : null,
        'aria-label': open ? 'Draw this line' : null,
        onclick: open ? () => ctx.send({ t: 'line', k, i }) : null,
        onkeydown: open ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctx.send({ t: 'line', k, i }); } } : null,
      },
      svg('line', { class: 'vis', x1, y1, x2, y2 }),
      svg('line', { class: 'hit', x1: x1 + (x1 === x2 ? 0 : 8), y1: y1 + (y1 === y2 ? 0 : 8), x2: x2 - (x1 === x2 ? 0 : 8), y2: y2 - (y1 === y2 ? 0 : 8) }));
    };
    for (let r = 0; r <= N; r++) for (let c = 0; c < N; c++) parts.push(edge('h', r * N + c, px(c), px(r), px(c + 1), px(r)));
    for (let r = 0; r < N; r++) for (let c = 0; c <= N; c++) parts.push(edge('v', r * (N + 1) + c, px(c), px(r), px(c), px(r + 1)));
    for (let r = 0; r <= N; r++) for (let c = 0; c <= N; c++) parts.push(svg('circle', { class: 'dot', cx: px(c), cy: px(r), r: 5 }));

    el.replaceChildren(h('div', { class: 'dots' }, svg('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, role: 'group', 'aria-label': 'Dots and boxes board' }, parts)));
  },
};
