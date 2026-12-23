// Guess the Movie: 5, 7 or 10 clues per film, trickiest first. Films get harder as the game goes on.
// Solo or two players; in a two-player game both see the same clue and each gets one guess per clue.
// Each player can show the game in English or Malayalam. That choice stays on their own device.
import { h, toast } from '../../ui.js';
import { shuffle } from '../../rng.js';

// The film lists are big, so each one is loaded only when a room needs it (see load below).
export const LANGS = {
  ml: { name: 'Malayalam', native: 'മലയാളം', file: () => import('./ml.js') },
  ta: { name: 'Tamil', native: 'தமிழ்', file: () => import('./ta.js') },
};

export async function loadLang(code) {
  const lang = LANGS[code] || LANGS.ml;
  if (!lang.movies) {
    const mod = await lang.file();
    lang.movies = mod.default;
    lang.other = mod.OTHER_TITLES || [];
  }
  return lang;
}

// ---------- English or Malayalam on screen ----------
const SHOW_KEY = 'kk:movies:show';
let roomShow = null; // the room creator's choice, used until this player picks their own
const savedShow = () => {
  try {
    const v = localStorage.getItem(SHOW_KEY);
    return v === 'en' || v === 'ml' ? v : null;
  } catch {
    return null;
  }
};
export const shown = () => savedShow() || roomShow || 'en';
const inMl = () => shown() === 'ml';

const enPts = (n) => `${n} point${n === 1 ? '' : 's'}`;
const mlPts = (n) => `${n} പോയിന്റ്`;

const STR = {
  en: {
    pts: enPts,
    filmLang: (code) => h('span', {}, LANGS[code].name, ' ', h('span', { class: `native ${code}`, lang: code }, LANGS[code].native)),
    tier: { 1: 'Easy', 2: 'Medium', 3: 'Hard' },
    movieOf: (i, n) => `Movie ${i} of ${n}`,
    locked: (i, p) => `Clue ${i} · worth ${enPts(p)}`,
    placeholder: 'Type the movie name…',
    guessLabel: 'Your guess',
    guessFor: (p) => `Guess for ${enPts(p)}`,
    nextClue: 'Next clue',
    giveUp: 'Give up',
    pass: 'Pass',
    typeFirst: 'Type a movie name first, or pass.',
    waitGuess: (name) => `Waiting for ${name} to guess or pass…`,
    you: 'You',
    passed: 'passed',
    clueN: (i) => `clue ${i}`,
    notThisTime: 'Not this time!',
    nobody: 'Nobody got it!',
    correct: (p) => `Correct! +${enPts(p)}`,
    youGot: (p) => `You got it! +${enPts(p)}`,
    gotIt: (name, p) => `${name} got it! +${enPts(p)}`,
    waitFor: (name) => `Waiting for ${name}…`,
    lastMovie: 'Last movie →',
    nextMovie: 'Next movie →',
    scored: (a, b) => `You scored ${a} of ${b}`,
    missed: 'Missed',
    result: (who, clue, p) => `${who} · clue ${clue} · +${enPts(p)}`,
    clueOf: (i, n, p) => `Clue ${i} of ${n} · ${enPts(p)} for the right answer`,
    waitShort: (name) => `Waiting for ${name}…`,
    movieDone: (i, n) => `Movie ${i} of ${n} done`,
    praise: ['Film buff! 🌟', 'Great job! 🎉', 'Nice work!', 'Keep watching! 🍿'],
    again: 'Play again',
    game: 'Game',
    rules: [
      'Each film has 5, 7 or 10 clues: you choose. The first clues are tricky riddles that could fit several films. They get clearer as you go.',
      'Guess early for more points. With 5 clues a right answer is worth 5 points on the first clue, then 4, 3, 2 and 1. With 10 clues it starts at 10.',
      'You get one guess per clue. A wrong guess or a pass shows the next clue.',
      'With two players, you both see the same clue. The first right answer wins the points, and once you have both guessed wrong or passed, the next clue appears.',
      'The first films are big hits everyone knows. Later films are harder, and their clues stay tricky right to the end.',
      'Spelling doesn’t have to be perfect: pick a title from the suggestions, or type it the way it sounds. Malayalam titles can be typed in Malayalam script too.',
      'Switch between English and മലയാളം with the buttons at the top. Each player chooses for their own screen.',
    ],
    opt: {
      mode: 'Players', solo: 'Just me', soloNote: 'Play on your own', duo: 'Two players', duoNote: 'Invite a friend with a code',
      lang: 'Films', ml: 'Malayalam', ta: 'Tamil', hi: 'Hindi', te: 'Telugu', from2000: 'Films from 2000 on', soon: 'Coming soon',
      clues: 'Clues per movie',
      cluesHelp: 'The first clues are tricky and the last ones are easy. 7 and 10 clues are for Malayalam films for now.',
      rounds: 'Number of movies',
      roundsHelp: 'Films get harder as you go: the first third are easy, then medium, then hard.',
    },
  },
  ml: {
    pts: mlPts,
    filmLang: (code) => h('span', { class: 'native ml' }, { ml: 'മലയാളം', ta: 'തമിഴ്' }[code] || LANGS[code].name),
    tier: { 1: 'എളുപ്പം', 2: 'ഇടത്തരം', 3: 'കടുപ്പം' },
    movieOf: (i, n) => `സിനിമ ${i} / ${n}`,
    locked: (i, p) => `സൂചന ${i} · ${mlPts(p)}`,
    placeholder: 'സിനിമയുടെ പേര് ടൈപ്പ് ചെയ്യൂ…',
    guessLabel: 'നിങ്ങളുടെ ഉത്തരം',
    guessFor: (p) => `ഉത്തരം പറയൂ · ${mlPts(p)}`,
    nextClue: 'അടുത്ത സൂചന',
    giveUp: 'ഉത്തരം കാണിക്കൂ',
    pass: 'പാസ്',
    typeFirst: 'ആദ്യം ഒരു സിനിമയുടെ പേര് ടൈപ്പ് ചെയ്യൂ, അല്ലെങ്കിൽ പാസ് ചെയ്യൂ.',
    waitGuess: (name) => `${name} ഉത്തരം പറയുന്നതും കാത്ത്…`,
    you: 'നിങ്ങൾ',
    passed: 'പാസ്',
    clueN: (i) => `സൂചന ${i}`,
    notThisTime: 'ഇത്തവണ കിട്ടിയില്ല!',
    nobody: 'ആർക്കും കിട്ടിയില്ല!',
    correct: (p) => `ശരിയുത്തരം! +${mlPts(p)}`,
    youGot: (p) => `നിങ്ങൾ കണ്ടുപിടിച്ചു! +${mlPts(p)}`,
    gotIt: (name, p) => `${name} കണ്ടുപിടിച്ചു! +${mlPts(p)}`,
    waitFor: (name) => `${name} റെഡിയാകുന്നതും കാത്ത്…`,
    lastMovie: 'അവസാന സിനിമ →',
    nextMovie: 'അടുത്ത സിനിമ →',
    scored: (a, b) => `നിങ്ങൾക്ക് ${b}-ൽ ${a} പോയിന്റ്`,
    missed: 'കിട്ടിയില്ല',
    result: (who, clue, p) => `${who} · സൂചന ${clue} · +${mlPts(p)}`,
    clueOf: (i, n, p) => `സൂചന ${i} / ${n} · ശരിയുത്തരത്തിന് ${mlPts(p)}`,
    waitShort: (name) => `${name}-നെ കാത്തിരിക്കുന്നു…`,
    movieDone: (i, n) => `സിനിമ ${i} / ${n} കഴിഞ്ഞു`,
    praise: ['സിനിമാപ്രാന്തൻ തന്നെ! 🌟', 'കിടിലൻ! 🎉', 'കൊള്ളാം!', 'ഇനിയും പടം കാണണം! 🍿'],
    again: 'വീണ്ടും കളിക്കാം',
    game: 'കളി',
    rules: [
      'ഓരോ സിനിമയ്ക്കും 5, 7 അല്ലെങ്കിൽ 10 സൂചനകൾ. എത്ര വേണമെന്ന് നിങ്ങൾ തീരുമാനിക്കൂ. ആദ്യ സൂചനകൾ പല സിനിമകൾക്കും ചേരുന്ന കുസൃതിച്ചോദ്യങ്ങളാണ്; പോകുംതോറും വ്യക്തമാകും.',
      'നേരത്തെ ഉത്തരം പറഞ്ഞാൽ കൂടുതൽ പോയിന്റ്. 5 സൂചനകളുള്ള കളിയിൽ ആദ്യ സൂചനയിൽ ശരിയുത്തരത്തിന് 5, പിന്നെ 4, 3, 2, 1. 10 സൂചനകളാണെങ്കിൽ 10-ൽ തുടങ്ങും.',
      'ഓരോ സൂചനയ്ക്കും ഒരു തവണ ഉത്തരം പറയാം. ഉത്തരം തെറ്റിയാലോ പാസ് ചെയ്താലോ അടുത്ത സൂചന വരും.',
      'രണ്ടുപേർ കളിക്കുമ്പോൾ രണ്ടുപേർക്കും ഒരേ സൂചന. ആദ്യം ശരിയുത്തരം പറയുന്നയാൾക്ക് പോയിന്റ്. രണ്ടുപേരും തെറ്റിക്കുകയോ പാസ് ചെയ്യുകയോ ചെയ്താൽ അടുത്ത സൂചന.',
      'ആദ്യത്തെ സിനിമകൾ എല്ലാവർക്കും അറിയാവുന്ന ഹിറ്റുകൾ. പിന്നീടുള്ളവ കടുപ്പം; അവയുടെ സൂചനകൾ അവസാനം വരെ കുസൃതി തന്നെ.',
      'സ്പെല്ലിംഗ് കൃത്യമാകണമെന്നില്ല: നിർദ്ദേശങ്ങളിൽ നിന്ന് പേര് തിരഞ്ഞെടുക്കാം, അല്ലെങ്കിൽ കേൾക്കുന്നതുപോലെ ടൈപ്പ് ചെയ്യാം. മലയാളം സിനിമകളുടെ പേര് മലയാളത്തിലും ടൈപ്പ് ചെയ്യാം.',
      'മുകളിലെ ബട്ടൺ കൊണ്ട് English-ഉം മലയാളവും മാറ്റാം. ഓരോരുത്തർക്കും സ്വന്തം സ്ക്രീനിൽ ഇഷ്ടമുള്ള ഭാഷ.',
    ],
    opt: {
      mode: 'കളിക്കുന്നത്', solo: 'ഞാൻ മാത്രം', soloNote: 'ഒറ്റയ്ക്ക് കളിക്കാം', duo: 'രണ്ടുപേർ', duoNote: 'കോഡ് അയച്ച് ഒരാളെ വിളിക്കാം',
      lang: 'സിനിമകൾ', ml: 'മലയാളം', ta: 'തമിഴ്', hi: 'ഹിന്ദി', te: 'തെലുങ്ക്', from2000: '2000 മുതലുള്ളവ', soon: 'ഉടൻ വരുന്നു',
      clues: 'ഒരു സിനിമയ്ക്ക് എത്ര സൂചനകൾ',
      cluesHelp: 'ആദ്യ സൂചനകൾ കുസൃതി, അവസാനത്തേത് എളുപ്പം. 7, 10 സൂചനകൾ ഇപ്പോൾ മലയാളം സിനിമകൾക്ക് മാത്രം.',
      rounds: 'എത്ര സിനിമകൾ',
      roundsHelp: 'പോകുംതോറും സിനിമകൾ കടുപ്പമാകും: ആദ്യത്തെ മൂന്നിലൊന്ന് എളുപ്പം, പിന്നെ ഇടത്തരം, ഒടുവിൽ കടുപ്പം.',
    },
  },
};
const T = () => STR[shown()];

// Words the rest of the site uses around the board, in Malayalam (English is the site's default).
const SHELL_ML = {
  title: 'ഏതാ ഈ സിനിമ?',
  allGames: '← എല്ലാ കളികളും',
  yourName: 'നിങ്ങളുടെ പേര്',
  namePh: 'ഉദാ: അനു',
  startGame: 'കളി തുടങ്ങാം',
  howToPlay: 'എങ്ങനെ കളിക്കാം',
  room: 'റൂം',
  copyTitle: 'ക്ഷണ ലിങ്ക് കോപ്പി ചെയ്യൂ',
  sendCode: 'ഈ കോഡോ ലിങ്കോ സുഹൃത്തിന് അയയ്ക്കൂ',
  copyLink: 'ലിങ്ക് കോപ്പി ചെയ്യൂ',
  share: 'ഷെയർ…',
  shareHint: 'ഹോം പേജിൽ കോഡ് ടൈപ്പ് ചെയ്തും ചേരാം. സുഹൃത്ത് ചേർന്നാലുടൻ കളി തുടങ്ങും.',
  invited: (name, game) => [h('b', {}, name), ' നിങ്ങളെ ', h('b', {}, game), ' കളിക്കാൻ വിളിക്കുന്നു.'],
  joinGame: 'കളിയിൽ ചേരാം',
  watching: 'ഈ റൂമിൽ ഇപ്പോൾ തന്നെ രണ്ടുപേരുണ്ട്. നിങ്ങൾക്ക് കാണാം.',
  waitFriend: 'സുഹൃത്ത് ചേരുന്നതും കാത്തിരിക്കുന്നു…',
  waitSecond: 'രണ്ടാമത്തെയാളെ കാത്തിരിക്കുന്നു…',
  wellPlayed: 'നന്നായി കളിച്ചു!',
  youWin: 'നിങ്ങൾ ജയിച്ചു! 🎉',
  wins: (name) => `${name} ജയിച്ചു!`,
  draw: 'സമനില!',
  isOffline: (name) => ` · ${name} ഓഫ്‌ലൈനാണ്`,
  waitingChip: 'കാത്തിരിക്കുന്നു…',
  you: 'നിങ്ങൾ',
  offline: 'ഓഫ്‌ലൈൻ',
  winsTitle: 'ഈ റൂമിൽ ജയിച്ച കളികൾ',
  draws: (n) => ` · ${n} സമനില`,
  linkCopied: 'ലിങ്ക് കോപ്പി ചെയ്തു. സുഹൃത്തിന് അയയ്ക്കൂ!',
  copyThis: 'ഈ ലിങ്ക് കോപ്പി ചെയ്ത് സുഹൃത്തിന് അയയ്ക്കൂ:',
  close: 'അടയ്ക്കുക',
  moveFailed: 'അയയ്ക്കാൻ പറ്റിയില്ല. ഇന്റർനെറ്റ് കണക്ഷൻ നോക്കൂ.',
  seatTaken: 'രണ്ടാമത്തെ സീറ്റ് മറ്റൊരാൾ എടുത്തു.',
  inviteMsg: (what) => `കളിക്കളത്തിൽ എന്റെ കൂടെ “${what}” കളിക്കാൻ വരൂ!`,
  roomGone: 'ഈ റൂം ഇപ്പോൾ ലഭ്യമല്ല.',
  // The result card and the cheers for good guesses
  soloPts: (got, max) => `${max}-ൽ ${got} പോയിന്റ്.`,
  evenly: (who, sc) => `രണ്ടുപേരും ഒപ്പത്തിനൊപ്പം${sc ? ` (${sc.trim()})` : ''}.`,
  beat: (who, sc, n) => `ജയം നിങ്ങൾക്ക്${sc ? ` (${sc.trim()})` : ''}!${n >= 2 ? ` തുടർച്ചയായി ${n} ജയം!` : ''}`,
  wonThis: (who, sc) => `ഇത്തവണ ${who} ജയിച്ചു${sc ? ` (${sc.trim()})` : ''}.`,
  fx: {
    win: ['ജയിച്ചു!', 'കിടിലൻ ജയം!', 'ഗംഭീരം!'],
    lose: ['നന്നായി പൊരുതി! അടുത്തത് നിങ്ങളുടേത്.', 'ഇത്തിരിയുടെ കുറവ്. ഒന്നൂടെ?', 'സാരമില്ല, ഒന്നൂടെ നോക്കാം!'],
    draw: ['സമനില!', 'ഒപ്പത്തിനൊപ്പം!'],
    nice: ['കൊള്ളാം!', 'നന്നായി!', 'അടിപൊളി!'],
    great: ['കിടിലൻ!', 'സൂപ്പർ!', 'തകർത്തു!'],
    run: (n) => `തുടർച്ചയായി ${n}!`,
    close: 'അടയ്ക്കുക',
  },
};

const KIND = {
  riddle: ['🧩', 'Riddle', 'കടങ്കഥ'],
  fun: ['😄', 'Just for fun', 'ഒരു തമാശ'],
  setting: ['📍', 'Setting', 'കഥാപശ്ചാത്തലം'],
  genre: ['🎞️', 'Kind of film', 'ഏതുതരം പടം'],
  year: ['📅', 'Release', 'റിലീസ്'],
  hit: ['💰', 'Box office', 'ബോക്സ് ഓഫീസ്'],
  music: ['🎵', 'Music', 'പാട്ടുകൾ'],
  story: ['📖', 'Story', 'കഥ'],
  climax: ['🎬', 'Climax', 'ക്ലൈമാക്സ്'],
  scene: ['🎥', 'Famous scene', 'പ്രശസ്ത രംഗം'],
  dialogue: ['💬', 'Famous line', 'ഹിറ്റ് ഡയലോഗ്'],
  character: ['🧑', 'Characters', 'കഥാപാത്രങ്ങൾ'],
  cast: ['🎭', 'Cast & crew', 'താരങ്ങൾ'],
  trivia: ['💡', 'Trivia', 'അറിയാമോ?'],
  award: ['🏆', 'Awards', 'പുരസ്കാരങ്ങൾ'],
  controversy: ['🔥', 'Controversy', 'വിവാദം'],
};
export const KINDS = Object.keys(KIND);

// ---------- clues ----------
// Films written for this version have 10 clues, trickiest first. A game with fewer clues
// shows a spread of them that still starts tricky and ends with clue 10.
export const CLUE_COUNTS = [5, 7, 10];
const PICK = { 5: [0, 2, 4, 7, 9], 7: [0, 2, 4, 5, 6, 7, 9], 10: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] };
export function cluesFor(m, want) {
  if (m.clues.length >= 10) return (PICK[want] || PICK[5]).map((i) => m.clues[i]);
  return m.clues.slice(0, Math.min(want, m.clues.length)); // films that still have only five clues
}
const clueText = (c) => (inMl() && c[2] ? c[2] : c[1]);

const langOf = (s) => LANGS[s.lang] || LANGS.ml;
const movieById = (s, id) => langOf(s).movies.find((m) => m.id === id);
const current = (s) => movieById(s, s.list[s.i]);
const countOf = (s, m) => cluesFor(m, s.want || 5).length;
const pts = (s, m, clue) => countOf(s, m) + 1 - clue;
const maxScore = (s) => s.list.reduce((sum, id) => sum + countOf(s, movieById(s, id)), 0);
const seats = (s) => (s.solo ? [0] : [0, 1]);
/** Difficulty for each film of the game: the first third easy, then medium, then hard. */
const tierAt = (i, n) => 1 + Math.min(2, Math.floor((3 * i) / n));
const nameOf = (m) => (inMl() && m.mlTitle ? m.mlTitle : m.title);

// ---------- matching typed guesses ----------
// Loose spelling: Dhrishyam = Drishyam, Thanmathra = Tanmatra, Om = Ohm is listed as an alias.
// Malayalam script is matched too, ignoring spaces and the two ways of typing chillu letters.
const ML_SCRIPT = /[\u0D00-\u0D7F]/;
const CHILLU = [['\u0D23', '\u0D7A'], ['\u0D28', '\u0D7B'], ['\u0D30', '\u0D7C'], ['\u0D32', '\u0D7D'], ['\u0D33', '\u0D7E'], ['\u0D15', '\u0D7F']];
export function looseKey(str) {
  let s = String(str || '').normalize('NFC');
  if (ML_SCRIPT.test(s)) {
    for (const [c, chillu] of CHILLU) s = s.split(`${c}\u0D4D\u200D`).join(chillu);
    return s
      .replace(/\u0D7B\u0D4D\u0D31/g, '\u0D28\u0D4D\u0D31') // ൻ്റ = ന്റ
      .replace(/\u0D4C/g, '\u0D57') // two ways of writing the "au" sign
      .replace(/[^\u0D00-\u0D7F0-9]/g, '');
  }
  return s
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and')
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]/g, '')
    .replace(/([bcdgkpst])h/g, '$1')
    .replace(/w/g, 'v')
    .replace(/(.)\1+/g, '$1');
}
export const keysOf = (m) => [m.title, m.mlTitle, ...(m.aka || [])].filter(Boolean).map(looseKey);
export const isRight = (m, guess) => {
  const k = looseKey(guess);
  return k.length > 0 && keysOf(m).includes(k);
};

// ---------- game ----------
function init(rng, first, opts = {}, prev = null) {
  const lang = LANGS[opts.lang] ? opts.lang : 'ml';
  const n = Math.max(3, Math.min(20, Number(opts.rounds) || 10));
  const want = CLUE_COUNTS.includes(Number(opts.clues)) ? Number(opts.clues) : 5;
  const movies = LANGS[lang].movies;
  // Order of choice in each difficulty: films this player has never seen (shuffled), then films
  // seen before, the longest-ago first, and last of all films already played in this room.
  const used = [...(prev && prev.used ? prev.used : []), ...(prev && prev.list ? prev.list : [])];
  const usedAt = new Map(used.map((id, i) => [id, i]));
  const seenAt = new Map((Array.isArray(opts.skip) ? opts.skip : []).map((id, i) => [id, i]));
  const queues = {};
  for (const t of [1, 2, 3]) {
    const all = movies.filter((m) => m.tier === t).map((m) => m.id);
    const fresh = all.filter((id) => !usedAt.has(id) && !seenAt.has(id));
    const seen = all.filter((id) => !usedAt.has(id) && seenAt.has(id)).sort((a, b) => seenAt.get(a) - seenAt.get(b));
    const again = all.filter((id) => usedAt.has(id)).sort((a, b) => usedAt.get(a) - usedAt.get(b));
    queues[t] = [...shuffle(fresh, rng), ...seen, ...again];
  }
  const list = [];
  for (let i = 0; i < n; i++) list.push(queues[tierAt(i, n)].shift());
  return {
    lang, n, want, solo: opts.mode === 'solo',
    list, used: used.slice(-500),
    i: 0, clue: 1, phase: 'guess',
    tried: [false, false], ready: [false, false],
    guesses: [], scores: [0, 0], log: [],
  };
}

function finishMovie(s, by, clue) {
  const p = by == null ? 0 : pts(s, current(s), clue);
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
      if (s.clue < countOf(s, current(s))) {
        s.clue++;
        s.tried = [false, false];
      } else {
        finishMovie(s, null, s.clue);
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

// ---------- remembering what this browser has already seen ----------
// Oldest first. A new room puts these films after ones this player has never seen.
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
  try {
    const seen = readSeen(lang).filter((x) => x !== id);
    seen.push(id);
    localStorage.setItem(SEEN_KEY(lang), JSON.stringify(seen.slice(-600)));
  } catch {
    // Private browsing can refuse storage; the game still works.
  }
}

// ---------- drawing ----------
const resultText = (s, e, names, seat) => {
  const t = T();
  if (e.by == null) return s.solo ? t.missed : t.nobody;
  return t.result(e.by === seat ? t.you : names[e.by], e.clue, e.pts);
};

function clueCard(c, idx, open, isNew, worth) {
  const t = T();
  if (!open) {
    return h('li', { class: 'mv-clue locked' },
      h('span', { class: 'mv-num' }, String(idx + 1)),
      h('span', { class: 'mv-lock' }, t.locked(idx + 1, worth)));
  }
  const [icon, en, ml] = KIND[c[0]] || ['💬', 'Clue', 'സൂചന'];
  return h('li', { class: 'mv-clue' + (isNew ? ' new' : '') },
    h('span', { class: 'mv-num' }, String(idx + 1)),
    h('div', { class: 'mv-ctext' },
      h('span', { class: 'mv-kind' }, h('span', { 'aria-hidden': 'true' }, icon), ' ', inMl() ? ml : en),
      h('p', {}, clueText(c))));
}

// Titles for the suggestion list: real answers plus other real films, so the list of answers
// isn't given away. Typing in Malayalam script searches the Malayalam titles.
function titleIndex(lang, mal) {
  const key = mal ? '_mlTitles' : '_titles';
  if (!lang[key]) {
    const names = mal ? lang.movies.map((m) => m.mlTitle).filter(Boolean) : [...lang.movies.map((m) => m.title), ...lang.other];
    const seen = new Set();
    lang[key] = names
      .filter((t) => { const k = looseKey(t); if (seen.has(k)) return false; seen.add(k); return true; })
      .map((t) => ({ t, k: looseKey(t), words: t.split(/[\s:–-]+/).map(looseKey) }))
      .sort((a, b) => a.t.localeCompare(b.t));
  }
  return lang[key];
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
      class: 'mv-input', type: 'text', autocomplete: 'off',
      autocapitalize: 'words', spellcheck: 'false', maxlength: 60,
    }),
    sugg: h('ul', { class: 'mv-sugg', role: 'listbox', hidden: true }),
    guessBtn: h('button', { class: 'btn primary', type: 'submit' }, 'Guess'),
    skipBtn: h('button', { class: 'btn', type: 'button' }, 'Pass'),
    pick: -1,
    movieKey: null,
    seenKey: null,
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
    const index = titleIndex(langOf(ui.s), ML_SCRIPT.test(ui.input.value));
    const found = [];
    for (const x of index) {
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
    else if (e.key === 'Enter' && !e.isComposing && !ui.sugg.hidden && ui.sugg.children.length) {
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
      toast(T().typeFirst);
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
  const t = T();
  const m = current(s);
  const n = countOf(s, m);
  const { seat, names, ready } = ctx;
  const player = seat != null && seats(s).includes(seat);
  const other = seat === 0 ? 1 : 0;
  const done = s.phase !== 'guess';
  const movieKey = `${ctx.round}:${s.i}`;
  const newMovie = movieKey !== ui.movieKey;
  if (newMovie) {
    ui.movieKey = movieKey;
    ui.shownClues = 0;
    ui.input.value = '';
  }
  ui.root.setAttribute('lang', shown());
  ui.input.placeholder = t.placeholder;
  ui.input.setAttribute('aria-label', t.guessLabel);

  // Once this player has seen a film's first clue, new rooms will put it at the back of the queue.
  if (player && ready && ui.seenKey !== movieKey) {
    ui.seenKey = movieKey;
    markSeen(s.lang, m.id);
  }

  // Header: language, difficulty, which film
  ui.top.replaceChildren(
    h('span', { class: 'mv-lang' }, t.filmLang(LANGS[s.lang] ? s.lang : 'ml')),
    h('span', { class: `mv-tier t${m.tier}` }, t.tier[m.tier]),
    h('span', { class: 'mv-count' }, t.movieOf(s.i + 1, s.n)));

  // One dot per film: how each one went
  ui.dots.replaceChildren(...s.list.map((id, i) => {
    const e = s.log[i];
    let cls = 'mv-dot';
    if (i === s.i && !done) cls += ' now';
    if (e) cls += e.by == null ? ' miss' : s.solo ? ' hit' : ` p${e.by}`;
    return h('span', { class: cls, title: e ? `${i + 1}. ${nameOf(movieById(s, id))}` : t.movieOf(i + 1, s.n) });
  }));

  // Clues: only the ones already given are put on the page
  const open = !ready ? 0 : done ? n : s.clue; // no head start before the friend joins
  ui.clues.replaceChildren(...cluesFor(m, s.want || 5).map((c, i) =>
    clueCard(c, i, i < open, i < open && i >= ui.shownClues && !newMovie, n - i)));
  ui.shownClues = open;

  // Wrong guesses and passes so far
  const misses = s.guesses.filter((g) => !g.ok);
  ui.guesses.replaceChildren(...misses.map((g) => h('span', { class: `mv-miss p${g.by}` },
    s.solo ? '' : h('b', {}, g.by === seat ? t.you : names[g.by], ': '),
    g.g ? h('s', {}, g.g) : h('i', {}, t.passed),
    h('small', {}, ` · ${t.clueN(g.clue)}`))));

  // Guess box
  const canGuess = ready && player && s.phase === 'guess' && !s.tried[seat];
  ui.form.hidden = !canGuess;
  ui.skipBtn.textContent = s.solo ? (s.clue < n ? t.nextClue : t.giveUp) : t.pass;
  ui.guessBtn.textContent = t.guessFor(pts(s, m, s.clue));
  if (canGuess && newMovie && ctx.applied > 0 && matchMedia('(pointer: fine)').matches) ui.input.focus();

  let wait = '';
  if (s.phase === 'guess' && player && ready && s.tried[seat]) wait = t.waitGuess(names[other]);
  ui.wait.textContent = wait;
  ui.wait.hidden = !wait;

  // The answer, once the film is solved or all clues are used
  const newReveal = done && ui.revealKey !== movieKey;
  ui.revealKey = done ? movieKey : null;
  if (done) {
    const e = s.log[s.i];
    const win = e && e.by != null;
    const mine = win && e.by === seat;
    let head;
    if (!win) head = s.solo ? t.notThisTime : t.nobody;
    else if (s.solo) head = t.correct(e.pts);
    else head = mine ? t.youGot(e.pts) : t.gotIt(names[e.by], e.pts);
    let nextBtn = null;
    if (s.phase === 'reveal' && player) {
      const waiting = s.ready[seat];
      nextBtn = h('button', {
        class: 'btn primary', disabled: waiting,
        onclick: (ev) => { ev.currentTarget.disabled = true; ctx.send({ t: 'next' }); },
      }, waiting ? t.waitFor(names[other]) : s.i + 1 === s.n - 1 ? t.lastMovie : t.nextMovie);
    }
    const ml = inMl() && m.mlTitle;
    ui.reveal.replaceChildren(h('div', { class: `mv-reveal${win ? (s.solo ? ' hit' : ` p${e.by}`) : ' miss'}` },
      h('p', { class: 'mv-head' }, head),
      h('p', { class: 'mv-answer' }, h('span', { class: 'mv-reel', 'aria-hidden': 'true' }, '🎞️'), ' ',
        ml ? h('span', { lang: 'ml' }, m.mlTitle) : m.title,
        h('small', {}, ml ? ` · ${m.title} (${m.year})` : ` (${m.year})`)),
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
    ui.summary.replaceChildren(h('div', { class: 'mv-summary panel' },
      h('h3', {}, s.solo ? t.scored(s.scores[0], maxScore(s)) : `${names[0]} ${s.scores[0]} – ${s.scores[1]} ${names[1]}`),
      h('ol', {}, s.log.map((e) => {
        const mv = movieById(s, e.id);
        return h('li', { class: e.by == null ? 'miss' : s.solo ? 'hit' : `p${e.by}` },
          h('span', { class: 'mv-st' }, nameOf(mv), h('small', {}, ` ${mv.year} · ${t.tier[mv.tier]}`)),
          h('span', { class: 'mv-res' }, resultText(s, e, names, seat)));
      }))));
  } else {
    ui.summary.replaceChildren();
  }
}

function note(s, ctx) {
  const t = T();
  const { seat, names } = ctx;
  const player = seat != null && seats(s).includes(seat);
  if (s.phase === 'guess') {
    if (player && s.tried[seat] && !s.solo) return t.waitShort(names[seat === 0 ? 1 : 0]);
    const m = current(s);
    return t.clueOf(s.clue, countOf(s, m), pts(s, m, s.clue));
  }
  return t.movieDone(s.i + 1, s.n);
}

function prepare(opts) {
  return { ...opts, skip: readSeen(opts.lang || 'ml').slice(-450), show: shown() };
}

function options() {
  const o = T().opt;
  return [
    {
      key: 'mode', label: o.mode, default: 'solo',
      choices: [
        { v: 'solo', label: o.solo, note: o.soloNote },
        { v: 'duo', label: o.duo, note: o.duoNote },
      ],
    },
    {
      key: 'lang', label: o.lang, default: 'ml',
      choices: [
        { v: 'ml', label: o.ml, note: o.from2000 },
        { v: 'ta', label: o.ta, note: o.from2000 },
        { v: 'hi', label: o.hi, note: o.soon, disabled: true },
        { v: 'te', label: o.te, note: o.soon, disabled: true },
      ],
    },
    {
      key: 'clues', label: o.clues, default: 5,
      // Tamil films have five clues each for now.
      choices: CLUE_COUNTS.map((v) => ({ v, label: String(v), need: v > 5 ? { lang: 'ml' } : null })),
      help: o.cluesHelp,
    },
    {
      key: 'rounds', label: o.rounds, default: 10,
      choices: [5, 10, 15, 20].map((v) => ({ v, label: String(v) })),
      help: o.roundsHelp,
    },
  ];
}

export default {
  id: 'movies',
  name: 'Guess the Movie',
  icon: '🎬',
  type: 'Quiz · 1 or 2 players',
  blurb: 'Tricky clues that get easier as you go. The fewer you need, the more points you get.',
  get againLabel() { return T().again; },
  get roundWord() { return T().game; },
  get rules() { return T().rules; },
  get options() { return options(); },
  // English or Malayalam on screen, chosen by each player for their own device.
  display: {
    choices: [['en', 'English'], ['ml', 'മലയാളം']],
    get: shown,
    set: (v) => {
      try { localStorage.setItem(SHOW_KEY, v); } catch { roomShow = v; }
    },
  },
  text: () => (inMl() ? SHELL_ML : null),
  // Called before the room's moves are replayed: fetch the film list the room uses.
  load: async (opts = {}) => {
    roomShow = opts.show === 'ml' || opts.show === 'en' ? opts.show : null;
    await loadLang(opts.lang);
  },
  prepare,
  init, apply, status, render, note,
  score: (s) => (s.solo ? [T().pts(s.scores[0])] : s.scores.map((x) => T().pts(x))),
  // For the dashboard: the points each player got, and the most anyone could get.
  summary: (s) => ({ pts: s.scores.slice(0, s.solo ? 1 : 2), max: maxScore(s) }),
  progress: (s) => `Movie ${Math.min(s.i + 1, s.n)} of ${s.n}`,
  // Getting a film right (in the first two clues: great); a wrong typed guess ends a run.
  cheer(a, b, seat) {
    if (b.log.length > a.log.length) {
      const e = b.log[b.log.length - 1];
      return e.by === seat ? (e.clue <= 2 ? 'great' : 'nice') : null;
    }
    const g = b.guesses.length > a.guesses.length ? b.guesses[b.guesses.length - 1] : null;
    return g && g.by === seat && g.g && !g.ok ? 'miss' : null;
  },
  overNote: (s, ctx) => `${ctx.names[0]} ${s.scores[0]} – ${s.scores[1]} ${ctx.names[1]}.`,
  soloOver: (s) => {
    const t = T();
    const max = maxScore(s);
    const r = s.scores[0] / max;
    const word = t.praise[r >= 0.8 ? 0 : r >= 0.6 ? 1 : r >= 0.4 ? 2 : 3];
    return `${t.scored(s.scores[0], max)}. ${word}`;
  },
};
