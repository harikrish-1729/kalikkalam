// Data and logic checks for Guess the Movie. Run from the repo root: node tools/movies/check.mjs
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const G = await import('../../js/games/movies/index.js');
const game = G.default;
const { looseKey, isRight, keysOf, LANGS, KINDS, cluesFor, loadLang } = G;
import { rngFor } from '../../js/rng.js';
let problems = 0;
const bad = (...a) => { problems++; console.log('PROBLEM', ...a); };

// Names that must not appear in the first six clues of a new-style film.
const NAMES = ['mohanlal', 'mammootty', 'dileep', 'jayaram', 'suresh gopi', 'prithviraj', 'fahadh', 'dulquer', 'nivin',
  'tovino', 'kunchacko', 'biju menon', 'jayasurya', 'indrajith', 'asif ali', 'basil', 'manju', 'shobana', 'samyuktha',
  'kavya', 'meera jasmine', 'nayanthara', 'parvathy', 'shaji kailas', 'sathyan', 'priyadarshan', 'lal jose', 'kamal',
  'lohithadas', 'siddique', 'rafi', 'joshiy', 'ranjith', 'sibi malayil', 'fazil', 'vinayan', 'innocent', 'jagathy',
  'thilakan', 'sreenivasan', 'mukesh', 'kalabhavan mani', 'salim kumar', 'vidyasagar', 'raveendran', 'johnson',
  'ouseppachan', 'ilaiyaraaja', 'mohan sithara', 'jeethu', 'anwar rasheed', 'aashiq', 'dileesh', 'lijo'];
const WORDLIKE = ['innocent', 'basil', 'manju'];
const ML_NAMES = ['മോഹൻലാൽ', 'മമ്മൂട്ടി', 'ദിലീപ്', 'ജയറാം', 'സുരേഷ് ഗോപി', 'പൃഥ്വിരാജ്', 'ഫഹദ്', 'ദുൽഖർ', 'നിവിൻ', 'ടൊവിനോ',
  'കുഞ്ചാക്കോ', 'ബിജു മേനോൻ', 'ജയസൂര്യ', 'മഞ്ജു', 'ശോഭന', 'സംയുക്ത', 'കാവ്യ', 'ഷാജി കൈലാസ്', 'സത്യൻ', 'പ്രിയദർശൻ',
  'ലാൽ ജോസ്', 'കമൽ', 'ലോഹിതദാസ്', 'രഞ്ജിത്ത്', 'സിബി മലയിൽ', 'ഫാസിൽ', 'വിനയൻ', 'ഇന്നസെന്റ്', 'ജഗതി', 'തിലകൻ',
  'ശ്രീനിവാസൻ', 'വിദ്യാസാഗർ', 'രവീന്ദ്രൻ', 'ജോൺസൺ', 'ഔസേപ്പച്ചൻ', 'ഇളയരാജ'];

const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// A Malayalam word without its final vowel sign, virama, anusvara or chillu, so inflected forms still match.
const mlStem = (w) => w.normalize('NFC').replace(/[\u0D02\u0D03\u0D3E-\u0D4D\u0D57\u0D7A-\u0D7F]+$/u, '');

function checkData(code) {
  const ml = LANGS[code].movies;
  const other = LANGS[code].other;
  const ids = new Set();
  for (const m of ml) {
    if (ids.has(m.id)) bad('duplicate id', m.id);
    ids.add(m.id);
    if (![1, 2, 3].includes(m.tier)) bad('tier', m.id);
    if (!(m.year >= 2000 && m.year <= 2026)) bad('year', m.id, m.year);
    const isNew = m.clues.length === 10;
    if (!isNew && m.clues.length !== 5) bad('clue count', m.id, m.clues.length);
    if (isNew && !m.mlTitle) bad('no Malayalam title', m.id);
    for (const c of m.clues) {
      const [kind, en, mal] = c;
      if (!KINDS.includes(kind)) bad('kind', m.id, kind);
      if (!en || en.length < 8) bad('short clue', m.id, en);
      if (/'/.test(en) || (mal && /'/.test(mal))) bad('straight apostrophe', m.id, en);
      if (/"/.test(en) || (mal && /"/.test(mal))) bad('straight double quote (use “ ”)', m.id, en);
      for (const t of [en, mal || '']) {
        const open = (t.match(/“/g) || []).length;
        if (open !== (t.match(/”/g) || []).length) bad('unbalanced “ ” quotes', m.id, t);
      }
      if (isNew) {
        if (c.length !== 3 || !mal || mal.length < 8) bad('missing Malayalam', m.id, en);
        else if (!/[\u0D00-\u0D7F]/.test(mal)) bad('Malayalam clue has no Malayalam', m.id, mal);
        if (mal && /[\u0900-\u0CFF\u0D80-\u0DFF]/.test(mal)) bad('another Indic script in a Malayalam clue', m.id, mal);
      }
    }
  }

  const keys = new Map();
  for (const m of ml) {
    if (!isRight(m, m.title)) bad('title does not match', m.id);
    if (m.mlTitle && !isRight(m, m.mlTitle)) bad('Malayalam title does not match', m.id);
    for (const a of m.aka) if (!isRight(m, a)) bad('alias does not match', m.id, a);
    for (const k of new Set(keysOf(m))) {
      if (keys.has(k) && keys.get(k) !== m.id) bad('same key', m.id, keys.get(k), k);
      keys.set(k, m.id);
    }
    // No title word before the last clue (before clue 5 for old films)
    const last = m.clues.length === 10 ? 9 : 4;
    const words = plain(m.title).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
    const mlWords = (m.mlTitle || '').split(/\s+/).map(mlStem).filter((w) => w.length >= 2 && !/^(\p{L})\u0D4D\1$/u.test(w)); // a lone doubled consonant (ന്ന from ന്നാ) is not a word
    m.clues.slice(0, last).forEach(([, en, mal], i) => {
      for (const w of words) if (new RegExp(`\\b${w}\\b`).test(plain(en))) bad(`clue ${i + 1} names "${w}"`, m.id, en);
      if (mal) for (const w of mlWords) if (mal.normalize('NFC').includes(w)) bad(`clue ${i + 1} names "${w}"`, m.id, mal);
    });
    // New-style films: no star or director names in the first six clues
    if (m.clues.length === 10) {
      m.clues.slice(0, 6).forEach(([, en, mal], i) => {
        // Names that are also ordinary words only count with a capital letter: "Innocent", not "innocent".
        for (const n of NAMES) {
          const hit = WORDLIKE.includes(n) ? new RegExp(`\\b${n[0].toUpperCase() + n.slice(1)}\\b`).test(en) : new RegExp(`\\b${n}`).test(plain(en));
          if (hit) bad(`clue ${i + 1} names ${n}`, m.id, en);
        }
        for (const n of ML_NAMES) if (mal.includes(n)) bad(`clue ${i + 1} names ${n}`, m.id, mal);
      });
    }
  }
  for (const a of ml) for (const b of ml) {
    if (a === b) continue;
    for (const t of [b.title, b.mlTitle, ...b.aka].filter(Boolean)) if (isRight(a, t)) bad('cross match', a.id, b.id, t);
  }
  const realKeys = new Set(ml.flatMap((m) => [m.title, ...m.aka].map(looseKey)));
  for (const t of other) {
    const k = looseKey(t);
    const exact = ml.some((m) => looseKey(m.title) === k);
    if (!exact && realKeys.has(k)) bad('decoy is an alias of a real film', t);
  }
  const dr = ml.find((m) => m.id === 'drishyam');
  if (dr) {
    for (const g of ['drishyam', 'Dhrishyam', 'DRISHYAM ', 'drishyaam']) if (!isRight(dr, g)) bad('loose', g);
    if (isRight(dr, 'Drishyam 2')) bad('drishyam 2 matched drishyam');
  }
  // Malayalam script: spaces and old-style chillu letters don't matter
  const nara = ml.find((m) => m.id === 'narasimham');
  if (nara) for (const g of ['നരസിംഹം', ' നരസിംഹം ']) if (!isRight(nara, g)) bad('Malayalam match', g);
  const kk = ml.find((m) => m.id === 'kochukochu');
  if (kk) {
    for (const g of ['കൊച്ചുകൊച്ചുസന്തോഷങ്ങൾ', 'കൊച്ചു കൊച്ചു സന്തോഷങ്ങള്\u200D']) if (!isRight(kk, g)) bad('Malayalam match', g);
  }

  const perYear = {};
  for (const m of ml) perYear[m.year] = (perYear[m.year] || 0) + 1;
  const short = [];
  for (let y = 2000; y <= 2026; y++) if ((perYear[y] || 0) < 15) short.push(`${y}:${perYear[y] || 0}`);
  return { short, perYear };
}

// Clue spreads: 5 and 7 clues start with clue 1 and end with clue 10, in order
for (const n of [5, 7, 10]) {
  const fake = { clues: Array.from({ length: 10 }, (_, i) => ['story', `c${i}`, `c${i}`]) };
  const got = cluesFor(fake, n).map((c) => Number(c[1].slice(1)));
  if (got.length !== n || got[0] !== 0 || got[n - 1] !== 9 || got.some((x, i) => i && x <= got[i - 1])) bad('spread', n, got);
}

let total = 0;
function play(code, ml, mode, seed, clues) {
  const rng = rngFor(seed, 99);
  let s = game.init(rngFor(seed, 0), 0, { mode, lang: code, rounds: 10, clues });
  const ps = mode === 'solo' ? [0] : [0, 1];
  let steps = 0;
  while (!game.status(s).over) {
    if (++steps > 1000) { bad('stuck', mode, seed, s.phase); return; }
    const by = ps[Math.floor(rng() * ps.length)];
    const m = ml.find((x) => x.id === s.list[s.i]);
    let mv;
    if (s.phase === 'reveal') mv = { t: 'next' };
    else {
      const r = rng();
      const right = m.mlTitle && rng() < 0.5 ? m.mlTitle : m.title;
      mv = r < 0.2 ? { t: 'guess', g: right } : r < 0.6 ? { t: 'guess', g: 'nonsense' } : { t: 'skip' };
    }
    const n = game.apply(JSON.parse(JSON.stringify(s)), mv, by);
    if (n) s = n;
  }
  const sum = [0, 0];
  for (const e of s.log) {
    if (e.by != null) sum[e.by] += e.pts;
    const m = ml.find((x) => x.id === e.id);
    const max = cluesFor(m, clues).length;
    if (e.by != null && e.pts !== max + 1 - e.clue) bad('points', e.id, e.pts, e.clue, max);
    if (e.clue > max) bad('clue past the end', e.id, e.clue, max);
  }
  if (sum[0] !== s.scores[0] || sum[1] !== s.scores[1]) bad('score mismatch', mode, seed);
  if (s.log.length !== 10) bad('log length', s.log.length);
  if (mode === 'solo') total += s.scores[0];
}

for (const code of Object.keys(LANGS)) {
  await loadLang(code);
  const ml = LANGS[code].movies;
  const { short, perYear } = checkData(code);
  for (const n of [5, 10, 15, 20]) {
    for (let seed = 0; seed < 50; seed++) {
      let prev = null;
      const seenRoom = new Set();
      for (let round = 0; round < 3; round++) {
        const s = game.init(rngFor(seed, round), round % 2, { mode: 'duo', lang: code, rounds: n }, prev);
        if (s.list.length !== n || new Set(s.list).size !== n || s.list.some((x) => !x)) bad('list', n, s.list);
        const tiers = s.list.map((id) => ml.find((m) => m.id === id).tier);
        for (let i = 1; i < n; i++) if (tiers[i] < tiers[i - 1]) bad('tier order', tiers);
        for (const id of s.list) { if (seenRoom.has(id)) bad('repeat in room', code, n, round, id); seenRoom.add(id); }
        prev = s;
      }
    }
  }
  // Films seen before come after unseen ones, and the longest-ago seen come first
  {
    const easy = ml.filter((m) => m.tier === 1).map((m) => m.id);
    const skip = easy.slice(0, easy.length - 2); // all but two easy films seen, oldest first
    const s = game.init(rngFor(7, 0), 0, { mode: 'solo', lang: code, rounds: 15, skip });
    const firstFive = s.list.slice(0, 5);
    const unseen = easy.slice(-2);
    if (!unseen.every((id) => firstFive.slice(0, 2).includes(id))) bad('unseen films not first', firstFive, unseen);
    if (firstFive[2] !== skip[0] || firstFive[3] !== skip[1]) bad('oldest seen not next', firstFive, skip.slice(0, 3));
  }
  // A month of daily solo games: how often does a film come back while unseen ones remain?
  {
    let seen = [];
    let early = 0;
    for (let day = 0; day < 30; day++) {
      const s = game.init(rngFor(1000 + day, 0), 0, { mode: 'solo', lang: code, rounds: 10, skip: seen.slice(-450) });
      for (const id of s.list) {
        if (seen.includes(id)) {
          const t = ml.find((m) => m.id === id).tier;
          const unseenLeft = ml.filter((m) => m.tier === t && !seen.includes(m.id)).length;
          if (unseenLeft > 0) early++;
        }
        seen = seen.filter((x) => x !== id).concat(id);
      }
    }
    if (early) bad('film repeated while unseen films remained', code, early);
  }

  for (const clues of [5, 7, 10]) {
    total = 0;
    for (let seed = 0; seed < 100; seed++) { play(code, ml, 'solo', seed, clues); play(code, ml, 'duo', seed, clues); }
    if (clues === 5) console.log(`${code}: ${ml.length} films (tiers ${[1, 2, 3].map((t) => ml.filter((m) => m.tier === t).length).join('/')}), avg random solo score ${(total / 100).toFixed(1)}`);
  }
  const fresh = ml.filter((m) => m.clues.length === 10);
  if (fresh.length) console.log(`  new-style films: ${fresh.length} (${[...new Set(fresh.map((m) => m.year))].join(', ')})`);
  if (code === 'ml') console.log(short.length ? `  years under 15: ${short.join(' ')}` : '  every year from 2000 has 15+');
  else console.log('  per year: ' + Object.entries(perYear).map(([y, n]) => `${y}:${n}`).join(' '));
}
console.log(problems ? `${problems} problems` : 'all good');
