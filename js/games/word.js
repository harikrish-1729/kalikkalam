import { h, svg } from '../ui.js';

const MAX_WRONG = 6;
const WORDS = {
  'Kerala food': ['APPAM', 'PUTTU', 'PAYASAM', 'SADHYA', 'AVIAL', 'SAMBAR', 'PAPPADAM', 'IDIYAPPAM', 'PAZHAMPORI', 'KAPPA', 'THORAN', 'OLAN', 'ERISSERY', 'UNNIYAPPAM'],
  'Place in Kerala': ['MUNNAR', 'KOCHI', 'ALAPPUZHA', 'KOZHIKODE', 'THRISSUR', 'KANNUR', 'WAYANAD', 'KOVALAM', 'VARKALA', 'KUMARAKOM', 'THEKKADY', 'KOLLAM', 'PALAKKAD', 'IDUKKI', 'MALAPPURAM'],
  'Kerala culture': ['KATHAKALI', 'THEYYAM', 'ONAM', 'VISHU', 'POOKALAM', 'CHENDA', 'MOHINIYATTAM', 'VALLAMKALI', 'THIRUVATHIRA', 'KASAVU', 'NILAVILAKKU', 'PULIKALI'],
  Nature: ['COCONUT', 'MONSOON', 'BACKWATERS', 'ELEPHANT', 'LAGOON', 'PEACOCK', 'JACKFRUIT', 'CARDAMOM', 'PEPPER', 'RAINBOW', 'WATERFALL', 'MANGROVE', 'HORNBILL', 'KINGFISHER'],
  Things: ['HOUSEBOAT', 'UMBRELLA', 'BICYCLE', 'LANTERN', 'GUITAR', 'PENCIL', 'ROCKET', 'CAMERA', 'BLANKET', 'TELESCOPE', 'LADDER', 'TRUMPET', 'COMPASS', 'KITE'],
};
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

// Light scrambling so the word isn't readable at a glance in the network data.
const hide = (w) => btoa(w.split('').reverse().join(''));
const unhide = (x) => { try { return atob(x).split('').reverse().join(''); } catch { return ''; } };

const solved = (s) => s.word && [...new Set(s.word)].every((l) => s.guessed.includes(l));
const wrongCount = (s) => s.guessed.filter((l) => !s.word.includes(l)).length;

function lamp(lit) {
  // A nilavilakku (brass oil lamp): every wrong guess puts out one flame.
  const xs = [24, 40, 53, 67, 80, 96];
  const flame = (x, on) => svg('path', {
    class: 'flame' + (on ? '' : ' out'),
    d: `M${x} 44 C${x - 6} 38 ${x - 3} 30 ${x} 22 C${x + 3} 30 ${x + 6} 38 ${x} 44 Z`,
    fill: on ? 'url(#fire)' : null,
    style: on ? `animation-delay:${(x % 7) * -0.2}s` : null,
  });
  return svg('svg', { class: 'lamp', viewBox: '0 0 120 150', role: 'img', 'aria-label': `${lit} of ${MAX_WRONG} flames still burning` },
    svg('defs', {},
      svg('linearGradient', { id: 'brass', x1: 0, x2: 1 },
        svg('stop', { offset: '0', 'stop-color': '#9c7a22' }),
        svg('stop', { offset: '.45', 'stop-color': '#f0d684' }),
        svg('stop', { offset: '1', 'stop-color': '#a7801f' })),
      svg('radialGradient', { id: 'fire', cx: '.5', cy: '.75', r: '.7' },
        svg('stop', { offset: '0', 'stop-color': '#fff6c2' }),
        svg('stop', { offset: '.45', 'stop-color': '#ffc23d' }),
        svg('stop', { offset: '1', 'stop-color': '#e2541c' }))),
    // finial
    svg('path', { class: 'brass', d: 'M60 8 C64 14 64 20 60 24 C56 20 56 14 60 8 Z' }),
    svg('rect', { class: 'brass', x: 57, y: 24, width: 6, height: 24, rx: 2 }),
    // dish
    svg('path', { class: 'brass', d: 'M12 46 Q60 66 108 46 L104 52 Q60 72 16 52 Z' }),
    // stem with rings
    svg('rect', { class: 'brass', x: 55, y: 60, width: 10, height: 56, rx: 3 }),
    svg('ellipse', { class: 'brass', cx: 60, cy: 78, rx: 11, ry: 4 }),
    svg('ellipse', { class: 'brass', cx: 60, cy: 98, rx: 9, ry: 3.5 }),
    // base
    svg('path', { class: 'brass', d: 'M40 132 Q60 110 80 132 Z' }),
    svg('ellipse', { class: 'brass', cx: 60, cy: 136, rx: 32, ry: 7 }),
    xs.map((x, i) => flame(x, i < lit)));
}

export default {
  id: 'word',
  name: 'Word Guess',
  icon: '🔤',
  type: 'Turn-based',
  blurb: 'One player picks a secret word. The other guesses it letter by letter.',
  rules: [
    'One player chooses a secret word (or picks a random one) and can add a hint.',
    'The other player guesses one letter at a time.',
    `The lamp has ${MAX_WRONG} flames. Every wrong letter puts one out.`,
    'Guess the whole word before the lamp goes dark to win the round. If it goes dark, the word-setter wins.',
    'You swap roles every round.',
  ],
  againLabel: 'Next round',

  init(rng, first) {
    return { setter: first, word: null, hint: '', guessed: [] };
  },

  apply(s, m, by) {
    if (m.t === 'set') {
      if (by !== s.setter || s.word) return null;
      const w = unhide(m.w || '').toUpperCase();
      if (!/^[A-Z]{2,14}$/.test(w)) return null;
      s.word = w;
      s.hint = String(m.hint || '').slice(0, 40);
      return s;
    }
    if (m.t === 'guess') {
      if (by === s.setter || !s.word) return null;
      const l = String(m.l || '').toUpperCase();
      if (!/^[A-Z]$/.test(l) || s.guessed.includes(l)) return null;
      s.guessed.push(l);
      return s;
    }
    return null;
  },

  status(s) {
    const guesser = 1 - s.setter;
    if (!s.word) return { over: false, turn: s.setter, winner: null };
    if (solved(s)) return { over: true, turn: null, winner: guesser };
    if (wrongCount(s) >= MAX_WRONG) return { over: true, turn: null, winner: s.setter };
    return { over: false, turn: guesser, winner: null };
  },

  cheer(a, b, seat) {
    if (seat === b.setter || b.guessed.length <= a.guessed.length || !b.word) return null;
    const l = b.guessed[b.guessed.length - 1];
    const n = b.word.split('').filter((x) => x === l).length;
    return n >= 2 ? 'great' : n === 1 ? 'nice' : 'miss';
  },

  roles(s) {
    return [0, 1].map((i) => (i === s.setter ? 'Sets the word' : 'Guesses'));
  },

  note(s, ctx) {
    const guesser = 1 - s.setter;
    if (!s.word) return ctx.seat === s.setter ? 'Choose a secret word' : `${ctx.names[s.setter]} is choosing a secret word…`;
    return ctx.seat === guesser ? 'Guess a letter' : `${ctx.names[guesser]} is guessing…`;
  },

  overNote(s) {
    return `The word was ${s.word}.`;
  },

  render(el, s, ctx) {
    el.__s = s;
    el.__ctx = ctx;
    const guesser = 1 - s.setter;
    const over = !!s.word && (solved(s) || wrongCount(s) >= MAX_WRONG);

    // Physical keyboard for the guesser (added once).
    if (!el.__kb) {
      el.__kb = true;
      document.addEventListener('keydown', (e) => {
        const st = el.__s;
        const c = el.__ctx;
        if (!st || !c || !c.canMove || !st.word) return;
        if (e.target.closest && e.target.closest('input, textarea')) return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const l = e.key.toUpperCase();
        if (/^[A-Z]$/.test(l) && !st.guessed.includes(l)) c.send({ t: 'guess', l });
      });
    }

    // Choosing the word
    if (!s.word) {
      if (ctx.seat === s.setter && ctx.ready) {
        const wordIn = h('input', {
          id: 'secret', maxlength: 14, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
          placeholder: 'Letters only, e.g. COCONUT',
          oninput: (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); },
        });
        const hintIn = h('input', { id: 'hint', maxlength: 40, autocomplete: 'off', placeholder: 'e.g. Kerala food' });
        const err = h('p', { class: 'err', role: 'alert' });
        const random = () => {
          const cats = Object.keys(WORDS);
          const cat = cats[Math.floor(Math.random() * cats.length)];
          const list = WORDS[cat];
          wordIn.value = list[Math.floor(Math.random() * list.length)];
          hintIn.value = cat;
          err.textContent = '';
        };
        el.replaceChildren(h('div', { class: 'wg' },
          h('form', {
            class: 'wg-set panel',
            onsubmit: (e) => {
              e.preventDefault();
              const w = wordIn.value.trim();
              if (w.length < 2) { err.textContent = 'Type a word with at least 2 letters.'; return; }
              ctx.send({ t: 'set', w: hide(w), hint: hintIn.value.trim() });
            },
          },
          h('div', {}, h('label', { for: 'secret' }, `Secret word for ${ctx.names[guesser]} to guess`), wordIn),
          h('div', {}, h('label', { for: 'hint' }, 'Hint (optional)'), hintIn),
          err,
          h('div', { class: 'row' },
            h('button', { type: 'button', class: 'btn', onclick: random }, '🎲 Random word'),
            h('button', { class: 'btn primary' }, 'Start round')))));
        wordIn.focus();
      } else {
        el.replaceChildren(h('div', { class: 'wg' }, lamp(MAX_WRONG),
          h('p', { class: 'wg-wait' }, ctx.ready ? `${ctx.names[s.setter]} is choosing a secret word…` : 'The round starts when both players are here.')));
      }
      return;
    }

    const wrong = wrongCount(s);
    const showAll = over || ctx.seat === s.setter;
    const letters = s.word.split('').map((l) => {
      const got = s.guessed.includes(l);
      if (got) return h('span', {}, l);
      if (showAll) return h('span', { class: over ? 'missed' : 'dim' }, l);
      return h('span', { 'aria-label': 'blank' }, '');
    });
    const keyboard = h('div', { class: 'kb' }, ROWS.map((row) => h('div', { class: 'kb-row' },
      row.split('').map((l) => {
        const used = s.guessed.includes(l);
        const cls = used ? (s.word.includes(l) ? ' hit' : ' miss') : '';
        return h('button', {
          class: 'key' + cls,
          disabled: !ctx.canMove || used,
          'aria-label': l + (used ? (s.word.includes(l) ? ', in the word' : ', not in the word') : ''),
          onclick: () => ctx.send({ t: 'guess', l }),
        }, l);
      }))));

    el.replaceChildren(h('div', { class: 'wg' },
      h('div', { class: 'wg-top' },
        lamp(MAX_WRONG - wrong),
        h('div', {},
          h('div', { class: 'wg-lives' }, `${MAX_WRONG - wrong} flame${MAX_WRONG - wrong === 1 ? '' : 's'} left`),
          s.hint ? h('p', { class: 'wg-hint' }, 'Hint: ', h('b', {}, s.hint)) : null,
          h('p', { class: 'wg-hint' }, `${s.word.length} letters`))),
      h('div', { class: 'word', 'aria-label': 'The word' }, letters),
      keyboard,
      ctx.canMove ? h('p', { class: 'hint' }, 'Tip: you can type letters on your keyboard too.') : null));
  },
};
