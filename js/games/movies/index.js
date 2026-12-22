// Guess the Movie: five clues per film, hardest first. Films get harder as the game goes on.
// Solo or two players; in a two-player game both see the same clue and each gets one guess per clue.
import { h, toast } from '../../ui.js';
import { shuffle } from '../../rng.js';
import ml, { OTHER_TITLES as mlOther } from './ml.js';
import ta, { OTHER_TITLES as taOther } from './ta.js';

export const LANGS = {
  ml: { name: 'Malayalam', native: 'മലയാളം', movies: ml, other: mlOther },
  ta: { name: 'Tamil', native: 'தமிழ்', movies: ta, other: taOther },
};

const CLUES = 5;
const TIER = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
const KIND = {
  year: ['📅', 'Release'],
  hit: ['💰', 'Box office'],
  music: ['🎵', 'Music'],
  story: ['📖', 'Story'],
  climax: ['🎬', 'Climax'],
  cast: ['🎭', 'Cast & crew'],
  trivia: ['💡', 'Trivia'],
  award: ['🏆', 'Awards'],
  controversy: ['🔥', 'Controversy'],
};
const pts = (clue) => CLUES + 1 - clue;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const langOf = (s) => LANGS[s.lang] || LANGS.ml;
const movieById = (s, id) => langOf(s).movies.find((m) => m.id === id);
const current = (s) => movieById(s, s.list[s.i]);
const seats = (s) => (s.solo ? [0] : [0, 1]);
/** Difficulty for each film of the game: the first third easy, then medium, then hard. */
const tierAt = (i, n) => 1 + Math.min(2, Math.floor((3 * i) / n));

// ---------- matching typed guesses ----------
// Loose spelling: Dhrishyam = Drishyam, Thanmathra = Tanmatra, Om = Ohm is listed as an alias.
export function looseKey(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and')
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]/g, '')
    .replace(/([bcdgkpst])h/g, '$1')
    .replace(/w/g, 'v')
    .replace(/(.)\1+/g, '$1');
}
const keysOf = (m) => [m.title, ...(m.aka || [])].map(looseKey);
export const isRight = (m, guess) => {
  const k = looseKey(guess);
  return k.length > 0 && keysOf(m).includes(k);
};

// ---------- game ----------
function init(rng, first, opts = {}, prev = null) {
  const lang = LANGS[opts.lang] ? opts.lang : 'ml';
  const n = Math.max(3, Math.min(20, Number(opts.rounds) || 10));
  const movies = LANGS[lang].movies;
  // Films this player saw recently, or played earlier in this room, go to the back of the queue.
  const used = [...(prev && prev.used ? prev.used : []), ...(prev && prev.list ? prev.list : [])];
  const avoid = new Set([...(Array.isArray(opts.skip) ? opts.skip : []), ...used]);
  const queues = {};
  for (const t of [1, 2, 3]) {
    const all = movies.filter((m) => m.tier === t).map((m) => m.id);
    queues[t] = [...shuffle(all.filter((id) => !avoid.has(id)), rng), ...shuffle(all.filter((id) => avoid.has(id)), rng)];
  }
  const list = [];
  for (let i = 0; i < n; i++) list.push(queues[tierAt(i, n)].shift());
  return {
    lang, n, solo: opts.mode === 'solo',
    list, used: used.slice(-60),
    i: 0, clue: 1, phase: 'guess',
    tried: [false, false], ready: [false, false],
    guesses: [], scores: [0, 0], log: [],
  };
}

function finishMovie(s, by, clue) {
  const p = by == null ? 0 : pts(clue);
  if (by != null) s.scores[by] += p;
  s.log.push({ id: s.list[s.i], by, clue, pts: p });
  s.phase = s.i === s.n - 1 ? 'end' : 'reveal';
  s.ready = [false, false];
}

function apply(s, m, by) {
  if (!seats(s).includes(by)) return null;
  if (m.t === 'guess' || m.t === 'skip') {
    if (s.phase !== 'guess' || s.tried[by]) return null;
    const g = m.t === 'guess' ? String(m.g || '').trim().slice(0, 60) : null;
    if (m.t === 'guess' && !g) return null;
    if (g && isRight(current(s), g)) {
      s.guesses.push({ by, g, clue: s.clue, ok: true });
      finishMovie(s, by, s.clue);
      return s;
    }
    s.guesses.push({ by, g, clue: s.clue });
    s.tried[by] = true;
    if (seats(s).every((p) => s.tried[p])) {
      if (s.clue < CLUES) {
        s.clue++;
        s.tried = [false, false];
      } else {
        finishMovie(s, null, CLUES);
      }
    }
    return s;
  }
  if (m.t === 'next') {
    if (s.phase !== 'reveal' || s.ready[by]) return null;
    s.ready[by] = true;
    if (seats(s).every((p) => s.ready[p])) {
      s.i++;
      s.clue = 1;
      s.phase = 'guess';
      s.tried = [false, false];
      s.ready = [false, false];
      s.guesses = [];
    }
    return s;
  }
  return null;
}

function status(s) {
  const over = s.phase === 'end';
  let winner = null;
  if (over && !s.solo && s.scores[0] !== s.scores[1]) winner = s.scores[0] > s.scores[1] ? 0 : 1;
  let turn = null;
  if (!over) {
    const waiting = seats(s).filter((p) => !(s.phase === 'guess' ? s.tried[p] : s.ready[p]));
    if (waiting.length === 1) turn = waiting[0];
  }
  return { over, winner, turn };
}

// ---------- remembering what this browser has already played ----------
const SEEN_KEY = (lang) => `kk:movies:seen:${lang}`;
const readSeen = (lang) => {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY(lang)) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
function markSeen(lang, id) {
  const seen = readSeen(lang).filter((x) => x !== id);
  seen.push(id);
  localStorage.setItem(SEEN_KEY(lang), JSON.stringify(seen.slice(-80)));
}

// ---------- drawing ----------
const resultText = (s, e, names, seat) => {
  if (e.by == null) return s.solo ? 'Missed' : 'Nobody got it';
  const who = e.by === seat ? 'You' : names[e.by];
  return `${who} · clue ${e.clue} · +${plural(e.pts, 'point')}`;
};

function clueCard(c, idx, open, isNew) {
  if (!open) {
    return h('li', { class: 'mv-clue locked' },
      h('span', { class: 'mv-num' }, String(idx + 1)),
      h('span', { class: 'mv-lock' }, `Clue ${idx + 1} · worth ${plural(pts(idx + 1), 'point')}`));
  }
  const [icon, label] = KIND[c[0]] || ['💬', 'Clue'];
  return h('li', { class: 'mv-clue' + (isNew ? ' new' : '') },
    h('span', { class: 'mv-num' }, String(idx + 1)),
    h('div', { class: 'mv-ctext' },
      h('span', { class: 'mv-kind' }, h('span', { 'aria-hidden': 'true' }, icon), ' ', label),
      h('p', {}, c[1])));
}

function buildSkeleton(el) {
  const ui = {
    root: h('div', { class: 'mv' }),
    top: h('div', { class: 'mv-top' }),
    dots: h('div', { class: 'mv-dots' }),
    clues: h('ol', { class: 'mv-clues' }),
    guesses: h('div', { class: 'mv-guesses' }),
    wait: h('p', { class: 'mv-wait' }),
    reveal: h('div', { class: 'mv-reveal-slot' }),
    summary: h('div', { class: 'mv-summary-slot' }),
    input: h('input', {
      class: 'mv-input', type: 'text', placeholder: 'Type the movie name…', autocomplete: 'off',
      autocapitalize: 'words', spellcheck: 'false', 'aria-label': 'Your guess', maxlength: 60,
    }),
    sugg: h('ul', { class: 'mv-sugg', role: 'listbox', hidden: true }),
    guessBtn: h('button', { class: 'btn primary', type: 'submit' }, 'Guess'),
    skipBtn: h('button', { class: 'btn', type: 'button' }, 'Pass'),
    pick: -1,
    movieKey: null,
    shownClues: 0,
    ctx: null,
    s: null,
  };
  ui.form = h('form', { class: 'mv-play' },
    h('div', { class: 'mv-field' }, ui.input, ui.sugg),
    h('div', { class: 'mv-btns' }, ui.guessBtn, ui.skipBtn));

  const closeSugg = () => { ui.sugg.hidden = true; ui.pick = -1; };
  const choose = (title) => {
    ui.input.value = title;
    closeSugg();
    ui.input.focus();
  };
  const showSugg = () => {
    const q = looseKey(ui.input.value);
    if (!ui.s || ui.input.value.trim().length < 2 || !q) return closeSugg();
    const lang = langOf(ui.s);
    if (!lang._titles) {
      const seen = new Set();
      lang._titles = [...lang.movies.map((m) => m.title), ...lang.other]
        .filter((t) => { const k = looseKey(t); if (seen.has(k)) return false; seen.add(k); return true; })
        .map((t) => ({ t, k: looseKey(t), words: t.split(/[\s:–-]+/).map(looseKey) }))
        .sort((a, b) => a.t.localeCompare(b.t));
    }
    const found = [];
    for (const x of lang._titles) {
      let rank = -1;
      if (x.k.startsWith(q)) rank = 0;
      else if (x.words.some((w) => w.startsWith(q))) rank = 1;
      else if (q.length >= 3 && x.k.includes(q)) rank = 2;
      if (rank >= 0) found.push([rank, x.t]);
    }
    found.sort((a, b) => a[0] - b[0]);
    const top = found.slice(0, 6).map((f) => f[1]);
    if (!top.length || (top.length === 1 && looseKey(top[0]) === q && ui.input.value === top[0])) return closeSugg();
    ui.pick = -1;
    ui.sugg.replaceChildren(...top.map((t) => h('li', {
      role: 'option',
      onmousedown: (e) => { e.preventDefault(); choose(t); },
    }, t)));
    ui.sugg.hidden = false;
  };
  const movePick = (d) => {
    const items = [...ui.sugg.children];
    if (ui.sugg.hidden || !items.length) return;
    // Positions run from -1 (just the typed text) to the last suggestion, and wrap around.
    const slots = items.length + 1;
    ui.pick = ((ui.pick + 1 + d + slots) % slots) - 1;
    items.forEach((li, i) => li.classList.toggle('on', i === ui.pick));
  };
  ui.input.addEventListener('input', showSugg);
  ui.input.addEventListener('blur', () => setTimeout(closeSugg, 120));
  ui.input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); movePick(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); movePick(-1); }
    else if (e.key === 'Escape') closeSugg();
    else if (e.key === 'Enter' && !ui.sugg.hidden && ui.sugg.children.length) {
      // With suggestions open, Enter picks one (the first, unless another is highlighted)
      // instead of sending half a title. A second Enter sends the guess.
      e.preventDefault();
      choose(ui.sugg.children[Math.max(0, ui.pick)].textContent);
    }
  });
  ui.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const g = ui.input.value.trim();
    if (!g) {
      toast('Type a movie name first, or pass.');
      ui.input.focus();
      return;
    }
    closeSugg();
    ui.ctx.send({ t: 'guess', g });
    ui.input.value = '';
  });
  ui.skipBtn.addEventListener('click', () => {
    closeSugg();
    ui.ctx.send({ t: 'skip' });
  });

  ui.root.append(ui.top, ui.dots, ui.reveal, ui.summary, ui.clues, ui.guesses, ui.form, ui.wait);
  el.replaceChildren(ui.root);
  el._mv = ui;
  return ui;
}

function render(el, s, ctx) {
  const ui = el._mv && el.contains(el._mv.root) ? el._mv : buildSkeleton(el);
  ui.s = s;
  ui.ctx = ctx;
  const m = current(s);
  const { seat, names, ready } = ctx;
  const player = seat != null && seats(s).includes(seat);
  const other = seat === 0 ? 1 : 0;
  const lang = langOf(s);
  const done = s.phase !== 'guess';
  const movieKey = `${ctx.round}:${s.i}`;
  const newMovie = movieKey !== ui.movieKey;
  if (newMovie) {
    ui.movieKey = movieKey;
    ui.shownClues = 0;
    ui.input.value = '';
  }

  // Header: language, difficulty, which film
  ui.top.replaceChildren(
    h('span', { class: 'mv-lang' }, lang.name, ' ', h('span', { class: `native ${LANGS[s.lang] ? s.lang : 'ml'}`, lang: LANGS[s.lang] ? s.lang : 'ml' }, lang.native)),
    h('span', { class: `mv-tier t${m.tier}` }, TIER[m.tier]),
    h('span', { class: 'mv-count' }, `Movie ${s.i + 1} of ${s.n}`));

  // One dot per film: how each one went
  ui.dots.replaceChildren(...s.list.map((id, i) => {
    const e = s.log[i];
    let cls = 'mv-dot';
    if (i === s.i && !done) cls += ' now';
    if (e) cls += e.by == null ? ' miss' : s.solo ? ' hit' : ` p${e.by}`;
    return h('span', { class: cls, title: e ? `${i + 1}. ${movieById(s, id).title}` : `Movie ${i + 1}` });
  }));

  // Clues: only the ones already given are put on the page
  const open = !ready ? 0 : done ? CLUES : s.clue; // no head start before the friend joins
  ui.clues.replaceChildren(...m.clues.map((c, i) => clueCard(c, i, i < open, i < open && i >= ui.shownClues && !newMovie)));
  ui.shownClues = open;

  // Wrong guesses and passes so far
  const misses = s.guesses.filter((g) => !g.ok);
  ui.guesses.replaceChildren(...misses.map((g) => h('span', { class: `mv-miss p${g.by}` },
    s.solo ? '' : h('b', {}, g.by === seat ? 'You' : names[g.by], ': '),
    g.g ? h('s', {}, g.g) : h('i', {}, 'passed'),
    h('small', {}, ` · clue ${g.clue}`))));

  // Guess box
  const canGuess = ready && player && s.phase === 'guess' && !s.tried[seat];
  ui.form.hidden = !canGuess;
  ui.skipBtn.textContent = s.solo ? (s.clue < CLUES ? 'Next clue' : 'Give up') : 'Pass';
  ui.guessBtn.textContent = `Guess for ${plural(pts(s.clue), 'point')}`;
  if (canGuess && newMovie && ctx.applied > 0 && matchMedia('(pointer: fine)').matches) ui.input.focus();

  let wait = '';
  if (s.phase === 'guess' && player && ready && s.tried[seat]) wait = `Waiting for ${names[other]} to guess or pass…`;
  ui.wait.textContent = wait;
  ui.wait.hidden = !wait;

  // The answer, once the film is solved or all clues are used
  const newReveal = done && ui.revealKey !== movieKey;
  ui.revealKey = done ? movieKey : null;
  if (done) {
    if (player) markSeen(s.lang, m.id);
    const e = s.log[s.i];
    const win = e && e.by != null;
    const mine = win && e.by === seat;
    let head;
    if (!win) head = s.solo ? 'Not this time!' : 'Nobody got it!';
    else if (s.solo) head = `Correct! +${plural(e.pts, 'point')}`;
    else head = mine ? `You got it! +${plural(e.pts, 'point')}` : `${names[e.by]} got it! +${plural(e.pts, 'point')}`;
    let nextBtn = null;
    if (s.phase === 'reveal' && player) {
      const waiting = s.ready[seat];
      nextBtn = h('button', {
        class: 'btn primary', disabled: waiting,
        onclick: (ev) => { ev.currentTarget.disabled = true; ctx.send({ t: 'next' }); },
      }, waiting ? `Waiting for ${names[other]}…` : s.i + 1 === s.n - 1 ? 'Last movie →' : 'Next movie →');
    }
    ui.reveal.replaceChildren(h('div', { class: `mv-reveal${win ? (s.solo ? ' hit' : ` p${e.by}`) : ' miss'}` },
      h('p', { class: 'mv-head' }, head),
      h('p', { class: 'mv-answer' }, h('span', { class: 'mv-reel', 'aria-hidden': 'true' }, '🎞️'), ' ', m.title, h('small', {}, ` (${m.year})`)),
      nextBtn));
    if (newReveal) {
      const box = ui.reveal.getBoundingClientRect();
      if (box.top < 0 || box.bottom > innerHeight) ui.reveal.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  } else {
    ui.reveal.replaceChildren();
  }

  // Final summary
  if (s.phase === 'end') {
    const max = s.n * CLUES;
    ui.summary.replaceChildren(h('div', { class: 'mv-summary panel' },
      h('h3', {}, s.solo ? `You scored ${s.scores[0]} of ${max}` : `${names[0]} ${s.scores[0]} – ${s.scores[1]} ${names[1]}`),
      h('ol', {}, s.log.map((e) => {
        const mv = movieById(s, e.id);
        return h('li', { class: e.by == null ? 'miss' : s.solo ? 'hit' : `p${e.by}` },
          h('span', { class: 'mv-st' }, mv.title, h('small', {}, ` ${mv.year} · ${TIER[mv.tier]}`)),
          h('span', { class: 'mv-res' }, resultText(s, e, names, seat)));
      }))));
  } else {
    ui.summary.replaceChildren();
  }
}

function note(s, ctx) {
  const { seat, names } = ctx;
  const player = seat != null && seats(s).includes(seat);
  if (s.phase === 'guess') {
    if (player && s.tried[seat] && !s.solo) return `Waiting for ${names[seat === 0 ? 1 : 0]}…`;
    return `Clue ${s.clue} of ${CLUES} · ${plural(pts(s.clue), 'point')} for the right answer`;
  }
  return `Movie ${s.i + 1} of ${s.n} done`;
}

function prepare(opts) {
  return { ...opts, skip: readSeen(opts.lang || 'ml').slice(-60) };
}

export default {
  id: 'movies',
  name: 'Guess the Movie',
  icon: '🎬',
  type: 'Quiz · 1 or 2 players',
  blurb: 'Five clues, one film. The fewer clues you need, the more points you get.',
  againLabel: 'Play again',
  roundWord: 'Game',
  rules: [
    'Each film has 5 clues: the year, the cast, the music, the story, the box office, awards and more. They start hard and get easier.',
    'Guess after clue 1 for 5 points, after clue 2 for 4 points, and so on down to 1 point after clue 5.',
    'You get one guess per clue. A wrong guess or a pass shows the next clue.',
    'With two players, you both see the same clue. The first right answer wins the points, and once you have both guessed wrong or passed, the next clue appears.',
    'The first films are big hits everyone knows. Later films are harder.',
    'Spelling doesn’t have to be perfect: pick a title from the suggestions, or type it the way it sounds.',
  ],
  options: [
    {
      key: 'mode', label: 'Players', default: 'solo',
      choices: [
        { v: 'solo', label: 'Just me', note: 'Play on your own' },
        { v: 'duo', label: 'Two players', note: 'Invite a friend with a code' },
      ],
    },
    {
      key: 'lang', label: 'Language', default: 'ml',
      choices: [
        { v: 'ml', label: 'Malayalam', note: 'Films from 2000 on' },
        { v: 'ta', label: 'Tamil', note: 'Films from 2000 on' },
        { v: 'hi', label: 'Hindi', note: 'Coming soon', disabled: true },
        { v: 'te', label: 'Telugu', note: 'Coming soon', disabled: true },
      ],
    },
    {
      key: 'rounds', label: 'Number of movies', default: 10,
      choices: [5, 10, 15, 20].map((v) => ({ v, label: String(v) })),
      help: 'Films get harder as you go: the first third are easy, then medium, then hard.',
    },
  ],
  prepare,
  init, apply, status, render, note,
  score: (s) => (s.solo ? [`${plural(s.scores[0], 'point')}`] : s.scores.map((x) => plural(x, 'point'))),
  overNote: (s, ctx) => `${ctx.names[0]} ${s.scores[0]} – ${s.scores[1]} ${ctx.names[1]}.`,
  soloOver: (s) => {
    const max = s.n * CLUES;
    const r = s.scores[0] / max;
    const word = r >= 0.8 ? 'Film buff! 🌟' : r >= 0.6 ? 'Great job! 🎉' : r >= 0.4 ? 'Nice work!' : 'Keep watching! 🍿';
    return `You scored ${s.scores[0]} of ${max}. ${word}`;
  },
};
