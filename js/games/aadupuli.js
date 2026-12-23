import { h, svg } from '../ui.js';

// Enter or the space bar works like a click, for players using the keyboard.
const keys = (fn) => (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fn();
  }
};

// The 23-point "mountain" board: an apex, three wide rows crossed by a rectangle, and a base row.
// Point numbers: 0 apex · row 1: 1–6 · row 2: 7–12 · row 3: 13–18 · base: 19–22.
// In rows 1–3 the first and last points are the rectangle's sides; the middle four sit on the lines from the apex.
const APEX = [50, 4];
const ROW_Y = [40, 62, 84];
const BASE_Y = 106;
const BASE_X = [4, 35, 65, 96];
const WING_X = [-6, 106];
const lineX = (k, y) => APEX[0] + (BASE_X[k] - APEX[0]) * ((y - APEX[1]) / (BASE_Y - APEX[1]));

const POS = [APEX];
for (const y of ROW_Y) {
  POS.push([WING_X[0], y]);
  for (let k = 0; k < 4; k++) POS.push([lineX(k, y), y]);
  POS.push([WING_X[1], y]);
}
for (let k = 0; k < 4; k++) POS.push([BASE_X[k], BASE_Y]);

const LINES = [
  ...[0, 1, 2, 3].map((k) => [0, 2 + k, 8 + k, 14 + k, 19 + k]), // from the apex down
  [1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12], [13, 14, 15, 16, 17, 18], [19, 20, 21, 22], // across
  [1, 7, 13], [6, 12, 18], // rectangle sides
];
const STEPS = Array.from({ length: 23 }, () => []);
const JUMPS = Array.from({ length: 23 }, () => []); // [over, to]
for (const line of LINES) {
  for (let i = 0; i < line.length; i++) {
    if (i + 1 < line.length) { STEPS[line[i]].push(line[i + 1]); STEPS[line[i + 1]].push(line[i]); }
    if (i + 2 < line.length) { JUMPS[line[i]].push([line[i + 1], line[i + 2]]); JUMPS[line[i + 2]].push([line[i + 1], line[i]]); }
  }
}

const EMPTY = 0;
const TIGER = 1;
const GOAT = 2;
const GOATS = 15;
const TIGER_TARGET = 6;
const DRAW_PLIES = 60;

function legal(s) {
  const out = [];
  if (s.turn === s.goatSeat) {
    if (s.toPlace > 0) {
      s.pts.forEach((v, i) => { if (v === EMPTY) out.push({ t: 'place', p: i }); });
      return out;
    }
    s.pts.forEach((v, i) => {
      if (v !== GOAT) return;
      for (const j of STEPS[i]) if (s.pts[j] === EMPTY) out.push({ t: 'mv', f: i, to: j });
    });
    return out;
  }
  s.pts.forEach((v, i) => {
    if (v !== TIGER) return;
    for (const j of STEPS[i]) if (s.pts[j] === EMPTY) out.push({ t: 'mv', f: i, to: j });
    for (const [over, to] of JUMPS[i]) if (s.pts[over] === GOAT && s.pts[to] === EMPTY) out.push({ t: 'mv', f: i, to, cap: over });
  });
  return out;
}

export default {
  id: 'aadupuli',
  name: 'Aadu Puli',
  ml: 'ആടുപുലി',
  kerala: true,
  icon: '🐯',
  type: 'Turn-based',
  blurb: 'Goats and Tigers. Three tigers hunt, fifteen goats try to trap them.',
  rules: [
    'One player has 3 tigers 🐯, the other has 15 goats 🐐. You swap sides every round.',
    'The tigers start on the board. Goats move first.',
    'Goats: first place your goats one per turn on any empty point. Once all 15 are on the board, move one goat a step along a line on each turn.',
    'Tigers: move one step along a line, or jump over a goat in a straight line to an empty point to capture it.',
    `The tigers win by capturing ${TIGER_TARGET} goats. The goats win by trapping the tigers so none can move.`,
    `If ${DRAW_PLIES / 2} moves each pass with no capture once all goats are placed, it’s a draw.`,
  ],

  init(rng, first) {
    const pts = Array(23).fill(EMPTY);
    pts[0] = pts[3] = pts[4] = TIGER;
    return { pts, goatSeat: first, toPlace: GOATS, captured: 0, turn: first, quiet: 0, last: null };
  },

  apply(s, m, by) {
    if (by !== s.turn) return null;
    const mv = legal(s).find((x) => x.t === m.t && (x.t === 'place' ? x.p === m.p : x.f === m.f && x.to === m.to));
    if (!mv) return null;
    if (mv.t === 'place') {
      s.pts[mv.p] = GOAT;
      s.toPlace--;
      s.last = [mv.p];
    } else {
      s.pts[mv.to] = s.pts[mv.f];
      s.pts[mv.f] = EMPTY;
      s.last = [mv.f, mv.to];
      if (mv.cap != null) {
        s.pts[mv.cap] = EMPTY;
        s.captured++;
        s.quiet = 0;
      } else if (s.toPlace === 0) {
        s.quiet++;
      }
    }
    s.turn = 1 - by;
    return s;
  },

  status(s) {
    const tigerSeat = 1 - s.goatSeat;
    if (s.captured >= TIGER_TARGET) return { over: true, turn: null, winner: tigerSeat };
    if (!legal(s).length) return { over: true, turn: null, winner: s.turn === tigerSeat ? s.goatSeat : tigerSeat };
    if (s.quiet >= DRAW_PLIES) return { over: true, turn: null, winner: null };
    return { over: false, turn: s.turn, winner: null };
  },

  roles(s) {
    return [0, 1].map((i) => (i === s.goatSeat ? 'Goats 🐐' : 'Tigers 🐯'));
  },

  // The tiger player catching a goat
  cheer: (a, b, seat) => (seat !== b.goatSeat && b.captured > a.captured ? 'nice' : null),

  score(s) {
    return [0, 1].map((i) => (i === s.goatSeat ? `${s.toPlace} to place` : `${s.captured} of ${TIGER_TARGET} caught`));
  },

  note(s, ctx) {
    if (!ctx.canMove) return null;
    if (s.turn === s.goatSeat) return s.toPlace > 0 ? `Your turn: place a goat (${s.toPlace} left)` : 'Your turn: move a goat';
    return 'Your turn: move a tiger or jump a goat';
  },

  overNote(s) {
    return s.captured >= TIGER_TARGET ? 'The tigers caught enough goats.' : s.quiet >= DRAW_PLIES ? '' : 'The tigers are trapped.';
  },

  render(el, s, ctx) {
    el.__sel = null;
    const moves = ctx.canMove ? legal(s) : [];
    const placing = ctx.canMove && s.turn === s.goatSeat && s.toPlace > 0;

    const draw = () => {
      const sel = el.__sel;
      const targets = placing
        ? moves.map((m) => ({ to: m.p }))
        : sel != null ? moves.filter((m) => m.f === sel) : [];
      const movable = new Set(placing ? [] : moves.map((m) => m.f));
      const parts = [svg('rect', { class: 'bg', x: -12, y: -3, width: 124, height: 117, rx: 6 })];
      for (const line of LINES) {
        for (let i = 0; i + 1 < line.length; i++) {
          const [x1, y1] = POS[line[i]];
          const [x2, y2] = POS[line[i + 1]];
          parts.push(svg('line', { class: 'ln', x1, y1, x2, y2 }));
        }
      }
      POS.forEach(([x, y], i) => {
        const v = s.pts[i];
        const tg = targets.find((t) => t.to === i);
        if (v === EMPTY) {
          parts.push(svg('circle', {
            class: 'pt' + (tg ? ' tg' : '') + (tg && tg.cap != null ? ' cap' : ''),
            cx: x, cy: y, r: tg ? 2.6 : 1.8,
            role: tg ? 'button' : null,
            tabindex: tg ? '0' : null,
            'aria-label': tg ? (placing ? 'Place a goat here' : 'Move here') : null,
            onclick: tg ? () => send(tg) : null,
            onkeydown: tg ? keys(() => send(tg)) : null,
          }));
          if (tg) parts.push(svg('circle', { cx: x, cy: y, r: 5, fill: 'transparent', style: 'cursor:pointer', onclick: () => send(tg) }));
          return;
        }
        const can = movable.has(i);
        parts.push(svg('g', {
          class: 'pcg' + (can ? ' can' : '') + (sel === i ? ' sel' : '') + (s.last && s.last.includes(i) ? ' last' : ''),
          role: can ? 'button' : null,
          tabindex: can ? '0' : null,
          'aria-label': (v === TIGER ? 'Tiger' : 'Goat') + (can ? (sel === i ? ', picked' : ', can move') : ''),
          onclick: can ? () => { el.__sel = el.__sel === i ? null : i; draw(); } : null,
          onkeydown: can ? keys(() => { el.__sel = el.__sel === i ? null : i; draw(); el.querySelector(`[data-pt="${i}"]`)?.focus(); }) : null,
          'data-pt': i,
        },
        svg('circle', { class: 'pc0 ' + (v === TIGER ? 'tiger' : 'goat'), cx: x, cy: y, r: 4.3 }),
        svg('text', { x, y: y + 0.3 }, v === TIGER ? '🐯' : '🐐')));
      });
      el.replaceChildren(h('div', { class: 'ap-wrap' },
        h('div', { class: 'ap' }, svg('svg', { viewBox: '-14 -5 128 121', role: 'group', 'aria-label': 'Goats and tigers board' }, parts)),
        h('p', { class: 'ap-info' }, `Goats captured: ${s.captured} of ${TIGER_TARGET} · Goats still to place: ${s.toPlace}`)));
    };

    const send = (tg) => {
      if (placing) ctx.send({ t: 'place', p: tg.to });
      else ctx.send({ t: 'mv', f: tg.f, to: tg.to });
    };

    const froms = [...new Set(moves.filter((m) => m.t === 'mv').map((m) => m.f))];
    if (froms.length === 1) el.__sel = froms[0];
    draw();
  },
};
