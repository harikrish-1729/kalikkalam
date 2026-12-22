import { h } from '../ui.js';
import { lineWin, mark } from './tictactoe.js';

export default {
  id: 'ultimate',
  name: 'Ultimate Tic-Tac-Toe',
  icon: '#️⃣',
  type: 'Turn-based',
  blurb: 'Nine small games inside one big one. Your move decides where your friend plays next.',
  rules: [
    'The big board is made of 9 small tic-tac-toe boards.',
    'The square you pick inside a small board sends your friend to the matching small board. For example, playing in a top-right square sends them to the top-right board.',
    'Win a small board with three in a row to claim it.',
    'If you’re sent to a board that is already won or full, you can play in any open board.',
    'Claim three small boards in a row to win the game.',
  ],

  init(rng, first) {
    return { c: Array(81).fill(null), small: Array(9).fill(null), next: null, turn: first, line: null, last: null };
  },

  apply(s, m, by) {
    if (m.t !== 'play' || by !== s.turn) return null;
    const B = m.b;
    const C = m.c;
    if (![B, C].every((x) => Number.isInteger(x) && x >= 0 && x < 9)) return null;
    if (s.small[B] != null || (s.next != null && s.next !== B) || s.c[B * 9 + C] != null) return null;
    s.c[B * 9 + C] = by;
    s.last = B * 9 + C;
    const sub = s.c.slice(B * 9, B * 9 + 9);
    if (lineWin(sub)) s.small[B] = by;
    else if (sub.every((x) => x != null)) s.small[B] = 'd';
    s.line = lineWin(s.small);
    s.next = s.small[C] == null ? C : null;
    s.turn = 1 - by;
    return s;
  },

  status(s) {
    if (s.line) return { over: true, turn: null, winner: s.small[s.line[0]] };
    if (s.small.every((x) => x != null)) return { over: true, turn: null, winner: null };
    return { over: false, turn: s.turn, winner: null };
  },

  roles() {
    return ['Plays ✕', 'Plays ◯'];
  },

  cheer(a, b, seat) {
    const won = (s) => s.small.filter((x) => x === seat).length;
    return won(b) > won(a) ? 'great' : null;
  },

  score(s) {
    return [0, 1].map((p) => {
      const n = s.small.filter((x) => x === p).length;
      return `${n} board${n === 1 ? '' : 's'}`;
    });
  },

  note(s, ctx) {
    if (!ctx.canMove) return null;
    return s.next == null ? 'Your turn: play in any open board' : 'Your turn: play in the highlighted board';
  },

  render(el, s, ctx) {
    const over = !!s.line || s.small.every((x) => x != null);
    el.replaceChildren(h('div', { class: 'ut' + (over ? ' over' : '') }, Array.from({ length: 9 }, (_, B) => {
      const open = s.small[B] == null && (s.next == null || s.next === B);
      const active = !over && open;
      return h('div', {
        class: 'ub' + (active ? ' active' : '') + (s.small[B] != null ? ' done' : '') + (s.line && s.line.includes(B) ? ' win' : ''),
      },
      Array.from({ length: 9 }, (_, C) => {
        const v = s.c[B * 9 + C];
        return h('button', {
          class: 'cell' + (s.last === B * 9 + C ? ' last' : ''),
          disabled: !(ctx.canMove && open && v == null),
          'aria-label': `Board ${B + 1}, square ${C + 1}: ${v == null ? 'empty' : v === 0 ? '✕' : '◯'}`,
          onclick: () => ctx.send({ t: 'play', b: B, c: C }),
        }, v == null ? null : mark(v));
      }),
      s.small[B] === 0 || s.small[B] === 1 ? h('div', { class: 'ubig' }, mark(s.small[B])) : null);
    })));
  },
};
