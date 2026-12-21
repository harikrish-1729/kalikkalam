import { h, svg } from '../ui.js';

export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

/** The winning line on a 3×3 board of 0 / 1 / null (and 'd' for drawn boards), or null. */
export function lineWin(b) {
  for (const l of LINES) {
    const v = b[l[0]];
    if ((v === 0 || v === 1) && b[l[1]] === v && b[l[2]] === v) return l;
  }
  return null;
}

/** ✕ for seat 0, ◯ for seat 1. */
export function mark(p) {
  return p === 0
    ? svg('svg', { viewBox: '0 0 100 100', class: 'mark x', 'aria-hidden': 'true' }, svg('path', { d: 'M24 24 L76 76 M76 24 L24 76' }))
    : svg('svg', { viewBox: '0 0 100 100', class: 'mark o', 'aria-hidden': 'true' }, svg('circle', { cx: 50, cy: 50, r: 28 }));
}

export default {
  id: 'tictactoe',
  name: 'Tic-Tac-Toe',
  icon: '⭕',
  type: 'Turn-based',
  blurb: 'The classic. Get three in a row on a 3×3 grid.',
  rules: [
    'Take turns placing your mark (✕ or ◯) in an empty square.',
    'Get three in a row across, down or diagonally to win.',
    'If the grid fills up with no line, it’s a draw.',
    'The player who starts swaps every round.',
  ],

  init(rng, first) {
    return { b: Array(9).fill(null), turn: first, line: null, last: null };
  },

  apply(s, m, by) {
    if (m.t !== 'play' || by !== s.turn) return null;
    const i = m.i;
    if (!Number.isInteger(i) || i < 0 || i > 8 || s.b[i] != null) return null;
    s.b[i] = by;
    s.last = i;
    s.line = lineWin(s.b);
    s.turn = 1 - by;
    return s;
  },

  status(s) {
    if (s.line) return { over: true, turn: null, winner: s.b[s.line[0]] };
    if (s.b.every((x) => x != null)) return { over: true, turn: null, winner: null };
    return { over: false, turn: s.turn, winner: null };
  },

  roles() {
    return ['Plays ✕', 'Plays ◯'];
  },

  render(el, s, ctx) {
    el.replaceChildren(h('div', { class: 'ttt' }, s.b.map((v, i) => h('button', {
      class: 'cell' + (s.line && s.line.includes(i) ? ' win' : '') + (s.last === i ? ' last' : ''),
      disabled: !(ctx.canMove && v == null),
      'aria-label': `Square ${i + 1}: ${v == null ? 'empty' : v === 0 ? '✕' : '◯'}`,
      onclick: () => ctx.send({ t: 'play', i }),
    }, v == null ? null : mark(v)))));
  },
};
