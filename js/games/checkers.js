import { h } from '../ui.js';

// Board squares hold: 0 empty, 1 red piece, 2 red king, 3 green piece, 4 green king.
// Red (seat 0) starts at the bottom and moves up; green (seat 1) starts at the top.
const owner = (v) => (v === 1 || v === 2 ? 0 : v === 3 || v === 4 ? 1 : -1);
const isKing = (v) => v === 2 || v === 4;
const inb = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const DRAW_PLIES = 80; // 40 moves each with only kings moving and no captures

function dirsFor(v) {
  if (isKing(v)) return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  return v === 1 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
}

function pieceMoves(b, i) {
  const v = b[i];
  const p = owner(v);
  const r = i >> 3;
  const c = i & 7;
  const caps = [];
  const steps = [];
  for (const [dr, dc] of dirsFor(v)) {
    const r1 = r + dr;
    const c1 = c + dc;
    if (!inb(r1, c1)) continue;
    const j = r1 * 8 + c1;
    if (b[j] === 0) steps.push({ f: i, to: j });
    else if (owner(b[j]) === 1 - p) {
      const r2 = r1 + dr;
      const c2 = c1 + dc;
      if (inb(r2, c2) && b[r2 * 8 + c2] === 0) caps.push({ f: i, to: r2 * 8 + c2, cap: j });
    }
  }
  return { caps, steps };
}

/** Every legal move for player p. Captures are compulsory. */
export function legal(s, p) {
  if (s.chain != null) return pieceMoves(s.b, s.chain).caps;
  const caps = [];
  const steps = [];
  for (let i = 0; i < 64; i++) {
    if (owner(s.b[i]) !== p) continue;
    const m = pieceMoves(s.b, i);
    caps.push(...m.caps);
    steps.push(...m.steps);
  }
  return caps.length ? caps : steps;
}

export default {
  id: 'checkers',
  name: 'Checkers',
  icon: '⛀',
  type: 'Turn-based',
  blurb: 'Jump over your friend’s pieces, crown kings and clear the board.',
  rules: [
    'Pieces move one square diagonally forward onto a dark square.',
    'Jump over an opponent’s piece diagonally to capture it. Capturing is compulsory when you can.',
    'If your piece can keep jumping after a capture, it must keep going.',
    'Reach the far row to become a king (♛). Kings move and capture backwards too.',
    'You win when your friend has no pieces or no legal moves left.',
    'After 40 moves each with no captures and no ordinary piece moved, the game is a draw.',
  ],

  init(rng, first) {
    const b = Array(64).fill(0);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if ((r + c) % 2 !== 1) continue;
        if (r < 3) b[r * 8 + c] = 3;
        else if (r > 4) b[r * 8 + c] = 1;
      }
    }
    return { b, turn: first, chain: null, quiet: 0, last: null, taken: [0, 0] };
  },

  apply(s, m, by) {
    if (m.t !== 'mv' || by !== s.turn) return null;
    const mv = legal(s, by).find((x) => x.f === m.f && x.to === m.to);
    if (!mv) return null;
    const v = s.b[mv.f];
    s.b[mv.to] = v;
    s.b[mv.f] = 0;
    s.last = [mv.f, mv.to];
    let promoted = false;
    const row = mv.to >> 3;
    if (v === 1 && row === 0) { s.b[mv.to] = 2; promoted = true; }
    if (v === 3 && row === 7) { s.b[mv.to] = 4; promoted = true; }
    if (mv.cap != null) {
      s.b[mv.cap] = 0;
      s.taken[by]++;
      s.quiet = 0;
      if (!promoted && pieceMoves(s.b, mv.to).caps.length) {
        s.chain = mv.to; // same player keeps jumping
        return s;
      }
    } else {
      s.quiet = isKing(v) ? s.quiet + 1 : 0;
    }
    s.chain = null;
    s.turn = 1 - by;
    return s;
  },

  status(s) {
    if (s.quiet >= DRAW_PLIES) return { over: true, turn: null, winner: null };
    if (!legal(s, s.turn).length) return { over: true, turn: null, winner: 1 - s.turn };
    return { over: false, turn: s.turn, winner: null };
  },

  roles() {
    return ['Red pieces', 'Green pieces'];
  },

  cheer(a, b, seat) {
    const d = b.taken[seat] - a.taken[seat];
    return d >= 2 ? 'great' : d > 0 ? 'nice' : null;
  },

  score(s) {
    return s.taken.map((n) => `${n} captured`);
  },

  note(s, ctx) {
    if (!ctx.canMove) return null;
    if (s.chain != null) return 'Keep jumping!';
    if (legal(s, ctx.seat).some((m) => m.cap != null)) return 'Your turn: you must capture';
    return null;
  },

  render(el, s, ctx) {
    el.__sel = null;
    const flip = ctx.seat === 1; // each player sees their own pieces at the bottom
    const moves = ctx.canMove ? legal(s, ctx.seat) : [];

    const draw = () => {
      const sel = s.chain != null && ctx.canMove ? s.chain : el.__sel;
      const targets = sel != null ? moves.filter((m) => m.f === sel).map((m) => m.to) : [];
      const movable = new Set(moves.map((m) => m.f));
      const cells = [];
      for (let vr = 0; vr < 8; vr++) {
        for (let vc = 0; vc < 8; vc++) {
          const r = flip ? 7 - vr : vr;
          const c = flip ? 7 - vc : vc;
          const i = r * 8 + c;
          const dark = (r + c) % 2 === 1;
          const v = s.b[i];
          const cls = ['sq', dark ? 'd' : 'l'];
          if (s.last && s.last.includes(i)) cls.push('lastm');
          if (movable.has(i)) cls.push('can');
          if (sel === i) cls.push('sel');
          if (targets.includes(i)) cls.push('tg');
          cells.push(h('button', {
            class: cls.join(' '),
            disabled: !dark,
            tabindex: dark ? null : '-1',
            'aria-label': `Row ${8 - vr}, column ${vc + 1}${v ? `, ${owner(v) === ctx.seat ? 'your' : `${ctx.names[owner(v)]}’s`} ${isKing(v) ? 'king' : 'piece'}` : ''}`,
            onclick: () => click(i),
          }, v ? h('span', { class: `pc p${owner(v)}` }, isKing(v) ? '♛' : null) : null));
        }
      }
      el.replaceChildren(h('div', { class: 'ck' }, cells));
    };

    const click = (i) => {
      if (!ctx.canMove) return;
      const sel = s.chain != null ? s.chain : el.__sel;
      if (sel != null) {
        const mv = moves.find((m) => m.f === sel && m.to === i);
        if (mv) {
          ctx.send({ t: 'mv', f: mv.f, to: mv.to });
          return;
        }
      }
      if (s.chain == null) {
        el.__sel = moves.some((m) => m.f === i) ? i : null;
        draw();
      }
    };

    // If only one piece can move, pick it for the player.
    const froms = [...new Set(moves.map((m) => m.f))];
    if (froms.length === 1) el.__sel = froms[0];
    draw();
  },
};
