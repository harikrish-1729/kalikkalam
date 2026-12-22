import { h } from '../ui.js';
import { shuffle } from '../rng.js';

// Card pictures with their Malayalam names.
const ITEMS = [
  ['🐘', 'Aana'], ['🥥', 'Thenga'], ['🛶', 'Vallam'], ['🌴', 'Thengu'],
  ['🍌', 'Pazham'], ['🥭', 'Manga'], ['🐟', 'Meen'], ['🌺', 'Chembarathi'],
  ['☕', 'Chaya'], ['🪔', 'Vilakku'], ['🌧️', 'Mazha'], ['🦚', 'Mayil'],
  ['🪷', 'Thamara'], ['☂️', 'Kuda'], ['🐓', 'Kozhi'], ['🌶️', 'Mulaku'],
];
const PAIRS = 12;
const LOCK_MS = 1300; // time to look at a wrong pair before the next player can flip

export default {
  id: 'memory',
  name: 'Memory Match',
  icon: '🃏',
  type: 'Turn-based',
  blurb: 'Flip two cards at a time and find the matching pairs.',
  rules: [
    'On your turn, flip two cards.',
    'If they match, you keep the pair and go again.',
    'If they don’t match, they turn back over and it’s your friend’s turn.',
    'When every pair is found, the player with more pairs wins.',
    'Each card shows its Malayalam name, so you learn a word or two as you play.',
  ],

  init(rng, first) {
    const picks = shuffle([...ITEMS.keys()], rng).slice(0, PAIRS);
    const deck = shuffle([...picks, ...picks], rng);
    return { deck, owner: Array(deck.length).fill(-1), open: [], miss: null, turn: first, pairs: [0, 0] };
  },

  apply(s, m, by) {
    if (m.t !== 'flip' || by !== s.turn) return null;
    const i = m.i;
    if (!Number.isInteger(i) || i < 0 || i >= s.deck.length || s.owner[i] >= 0 || s.open.includes(i)) return null;
    s.miss = null;
    s.open.push(i);
    if (s.open.length === 2) {
      const [a, b] = s.open;
      s.open = [];
      if (s.deck[a] === s.deck[b]) {
        s.owner[a] = s.owner[b] = by;
        s.pairs[by]++;
      } else {
        s.miss = [a, b];
        s.turn = 1 - by;
      }
    }
    return s;
  },

  status(s) {
    const over = s.owner.every((o) => o >= 0);
    if (!over) return { over, turn: s.turn, winner: null };
    const [a, b] = s.pairs;
    return { over, turn: null, winner: a === b ? null : a > b ? 0 : 1 };
  },

  cheer: (a, b, seat) => (b.pairs[seat] > a.pairs[seat] ? 'nice' : null),

  score(s) {
    return s.pairs.map((n) => `${n} pair${n === 1 ? '' : 's'}`);
  },

  note(s, ctx) {
    if (s.open.length === 1) return s.turn === ctx.seat ? 'Now flip a second card' : null;
    return null;
  },

  render(el, s, ctx) {
    el.__s = s;
    el.__ctx = ctx;

    // Build the cards once per round, then only flip classes, so the flip animation runs.
    if (el.__round !== ctx.round || !el.__cards) {
      el.__round = ctx.round;
      el.__lock = 0;
      el.__cards = s.deck.map((d, i) => {
        return h('button', {
          class: 'mm-card',
          onclick: () => {
            const c = el.__ctx;
            const st = el.__s;
            if (!c.canMove || Date.now() < el.__lock) return;
            if (st.owner[i] >= 0 || st.open.includes(i)) return;
            c.send({ t: 'flip', i });
          },
        },
        h('span', { class: 'mm-inner' },
          h('span', { class: 'mm-back', 'aria-hidden': 'true' }, h('span', {}, '✦')),
          h('span', { class: 'mm-face', 'aria-hidden': 'true' })));
      });
      el.replaceChildren(h('div', { class: 'mm-grid' }, el.__cards));
      el.__applied = ctx.applied;
    }

    if (s.miss && el.__applied !== ctx.applied) el.__lock = Date.now() + LOCK_MS;
    el.__applied = ctx.applied;

    s.deck.forEach((d, i) => {
      const card = el.__cards[i];
      const owner = s.owner[i];
      const up = owner >= 0 || s.open.includes(i) || (s.miss && s.miss.includes(i));
      card.className = 'mm-card'
        + (up ? ' up' : '')
        + (owner >= 0 ? ` won p${owner}` : '')
        + (s.miss && s.miss.includes(i) ? ' miss' : '');
      card.disabled = !ctx.canMove || owner >= 0 || s.open.includes(i);
      // The picture is only put on the card while it's face up, so it can't be peeked at.
      const face = card.querySelector('.mm-face');
      clearTimeout(card.__clear);
      if (up && !face.firstChild) {
        face.append(h('span', { class: 'mm-emoji' }, ITEMS[d][0]), h('span', { class: 'mm-word' }, ITEMS[d][1]));
      } else if (!up && face.firstChild) {
        card.__clear = setTimeout(() => face.replaceChildren(), 500);
      }
      card.setAttribute('aria-label', up ? `${ITEMS[d][1]} card` : `Card ${i + 1}, face down`);
    });
  },
};
