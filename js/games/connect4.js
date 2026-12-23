import { h } from '../ui.js';

const W = 7;
const H = 6;

function findLine(g, r, c, p) {
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const cells = [[r, c]];
    for (const sign of [1, -1]) {
      let rr = r + dr * sign;
      let cc = c + dc * sign;
      while (rr >= 0 && rr < H && cc >= 0 && cc < W && g[rr * W + cc] === p) {
        cells.push([rr, cc]);
        rr += dr * sign;
        cc += dc * sign;
      }
    }
    if (cells.length >= 4) return cells.map(([a, b]) => a * W + b);
  }
  return null;
}

export default {
  id: 'connect4',
  name: 'Four in a Row',
  icon: '🔴',
  type: 'Turn-based',
  blurb: 'Drop coins into the columns and line up four of your colour.',
  rules: [
    'Take turns dropping a coin into one of the 7 columns. It falls to the lowest empty space.',
    'Line up four of your coins across, down or diagonally to win.',
    'If the board fills up first, it’s a draw.',
  ],

  init(rng, first) {
    return { g: Array(W * H).fill(null), turn: first, line: null, last: null };
  },

  apply(s, m, by) {
    if (m.t !== 'drop' || by !== s.turn) return null;
    const c = m.c;
    if (!Number.isInteger(c) || c < 0 || c >= W) return null;
    let r = H - 1;
    while (r >= 0 && s.g[r * W + c] != null) r--;
    if (r < 0) return null;
    s.g[r * W + c] = by;
    s.last = r * W + c;
    s.line = findLine(s.g, r, c, by);
    s.turn = 1 - by;
    return s;
  },

  status(s) {
    if (s.line) return { over: true, turn: null, winner: s.g[s.line[0]] };
    if (s.g.every((x) => x != null)) return { over: true, turn: null, winner: null };
    return { over: false, turn: s.turn, winner: null };
  },

  roles() {
    return ['Red coins', 'Green coins'];
  },

  render(el, s, ctx) {
    const animate = el.__applied != null && ctx.applied === el.__applied + 1 && el.__round === ctx.round;
    el.__applied = ctx.applied;
    el.__round = ctx.round;
    el.replaceChildren(h('div', { class: 'c4', role: 'group', 'aria-label': 'Four in a Row board' }, Array.from({ length: W }, (_, c) => h('button', {
      class: 'c4col',
      disabled: !(ctx.canMove && s.g[c] == null),
      'aria-label': `Drop in column ${c + 1}`,
      onclick: () => ctx.send({ t: 'drop', c }),
    }, Array.from({ length: H }, (_, r) => {
      const i = r * W + c;
      const v = s.g[i];
      return h('span', { class: 'slot' }, v == null ? null : h('span', {
        class: `coin p${v}` + (animate && i === s.last ? ' drop' : '') + (s.line && s.line.includes(i) ? ' win' : ''),
        style: `--r:${r}`,
      }));
    })))));
  },
};
