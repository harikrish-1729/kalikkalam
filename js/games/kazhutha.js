import { h } from '../ui.js';
import { shuffle } from '../rng.js';
import { SHELL_ML } from './ml-words.js';

// Kazhutha (Donkey), the Kerala card game: get rid of all your cards; the last one holding cards is the Kazhutha.
// Two friends (or one, on their own) share the table with 2, 3 or 4 computer players. The computer's cards are
// played inside the rules below, so every browser works out exactly the same table from the same moves.
// Each player can show the game in English or Malayalam; that choice stays on their own device.

// Cards are numbers 0–51: suit = c / 13 (♠ ♥ ♣ ♦), rank = c % 13 + 2 (2 … 14, so Ace is high).
// Sorting the numbers sorts a hand by suit, then by rank, with the colours alternating.
const SUITS = ['♠', '♥', '♣', '♦'];
const FACE = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const suitOf = (c) => Math.floor(c / 13);
const rankOf = (c) => (c % 13) + 2;
const ACE_OF_SPADES = 12;
const short = (c) => `${FACE[rankOf(c)] || rankOf(c)}${SUITS[suitOf(c)]}`;
const isRed = (c) => suitOf(c) % 2 === 1;

const BOT_COUNTS = [2, 3, 4];
const LEVELS = ['easy', 'medium', 'hard'];
const BOTS = ['Appu', 'Ammini', 'Kuttan', 'Pappan'];
const STEP_MS = 450; // the computer's cards land one after another, this far apart
const LOG_MAX = 12;
const HIST_MAX = 6; // finished rounds kept, so the ones played between your turns can all be shown

const sortHand = (hand) => hand.sort((a, b) => a - b);

// ---------- English or Malayalam on screen ----------
const SHOW_KEY = 'kk:kazhutha:show';
let roomShow = null; // the room creator's choice, used until this player picks their own
const savedShow = () => {
  try {
    const v = localStorage.getItem(SHOW_KEY);
    return v === 'en' || v === 'ml' ? v : null;
  } catch {
    return null;
  }
};
const shown = () => savedShow() || roomShow || 'en';

const ord = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
const ORD_ML = ['', 'ഒന്നാമതായി', 'രണ്ടാമതായി', 'മൂന്നാമതായി', 'നാലാമതായി', 'അഞ്ചാമതായി', 'ആറാമതായി'];
const BOTS_ML = { Appu: 'അപ്പു', Ammini: 'അമ്മിണി', Kuttan: 'കുട്ടൻ', Pappan: 'പപ്പൻ' };

const STR = {
  en: {
    suit: ['spades', 'hearts', 'clubs', 'diamonds'],
    face: { 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' },
    spoken: (rank, suit) => `${rank} of ${suit}`,
    bot: (name) => name,
    you: 'You',
    computer: ' (computer)',
    playingNow: ', playing now',
    cantPlay: ', can’t play this now',
    yourCards: 'Your cards',
    cards: (n) => `${n} card${n === 1 ? '' : 's'}`,
    away: (n) => `Got away ${ord(n)}`,
    donkey: 'Kazhutha!',
    thisRound: 'This round',
    thisRoundOf: (sym, name) => `This round: ${sym} ${name}`,
    lastRound: 'Last round',
    roundBefore: 'Round before',
    dirMine: 'Play goes left to right, then back to you.',
    dirAll: 'Play goes left to right.',
    level: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
    levelLine: (name) => `Computer: ${name}`,
    starts: (who, me) => `${who} ${me ? 'start' : 'starts'} the round.`,
    cutLine: (cutter, card, picker, me, n) => `${cutter} cut with ${card}: ${picker} ${me ? 'pick' : 'picks'} up ${n} cards.`,
    clearLine: (who) => `Everyone followed suit, so the cards are put aside. ${who} played highest.`,
    emptyHand: 'No cards left: you got away!',
    noteOut: (n) => `You got away ${ord(n)}! The others play on.`,
    noteAce: 'Your turn: you have the A♠, so you start with it.',
    noteLead: 'Your turn: start the round with any card.',
    noteFollow: (sym) => `Your turn: play a ${sym} card.`,
    noteCut: (sym) => `Your turn: no ${sym} left, so play any card to cut (vettu)!`,
    resDonkeySolo: 'You’re the Kazhutha this time!',
    resDonkey: (friend, p) => `You’re the Kazhutha this time! ${friend} got away ${ord(p)}.`,
    resSolo: (mine, n, donkey) => `You got away ${ord(mine)} of ${n}. ${donkey} is the Kazhutha!`,
    resFriendDonkey: (donkey, mine) => `${donkey} is the Kazhutha! You got away ${ord(mine)}.`,
    resAhead: (mine, friend, theirs, donkey) => `You got away ${ord(mine)}, before ${friend}. ${donkey} is the Kazhutha.`,
    resBehind: (friend, theirs, mine, donkey) => `${friend} got away ${ord(theirs)}, you ${ord(mine)}. ${donkey} is the Kazhutha.`,
    soloDonkey: 'You’re the Kazhutha! Better luck next game.',
    soloAway: (mine, n, donkey) => `You got away ${ord(mine)} of ${n}! ${donkey} is the Kazhutha.`,
    overMe: 'You’re the Kazhutha!',
    overOther: (who) => `${who} is the Kazhutha!`,
    overBot: (who) => `${who} is the Kazhutha.`,
    progress: (n, total) => `${n} of ${total} still holding cards`,
    game: 'Game',
    again: 'Play again',
    opt: {
      mode: 'Who’s playing', duo: 'Two friends', duoNote: 'Each on your own phone', solo: 'Just me', soloNote: 'Against the computer',
      bots: 'Computer players',
      botsHelp: 'With a friend, that makes a table of 4, 5 or 6. On your own, 3, 4 or 5.',
      level: 'Difficulty',
      easyNote: 'Plays like a beginner',
      mediumNote: 'Plays carefully',
      hardNote: 'Counts the cards',
    },
    rules: [
      'All 52 cards are dealt out. You and your friend each play your own hand; 2, 3 or 4 computer players (your choice) play the other seats.',
      'Pick how well the computer plays: Easy plays like a beginner, Medium plays carefully, and Hard keeps track of every card played and who has run out of a suit.',
      'In the first game, whoever has the Ace of spades starts by playing it. After that, the last game’s Kazhutha starts.',
      'Everyone plays one card in turn, and must follow the suit that was led if they can. Ace is high, 2 is low.',
      'If everyone follows suit, the cards are put aside and whoever played the highest card starts the next round.',
      'Vettu: if you have none of the suit led, play any other card. That stops the round at once: whoever played the highest card of the suit led picks up every card played in it, and starts the next round.',
      'When your hand is empty, you’ve got away. The last player still holding cards is the Kazhutha (the donkey)!',
      'Between you and your friend, whoever gets away first wins the game. If the last players run out in the same round, the one who played the highest card is the Kazhutha.',
    ],
  },
  ml: {
    suit: ['ഇസ്പേഡ്', 'ഹാർട്ട്', 'ക്ലാവർ', 'ഡയമണ്ട്'],
    face: { 11: 'ജാക്ക്', 12: 'ക്വീൻ', 13: 'കിങ്', 14: 'ഏസ്' },
    spoken: (rank, suit) => `${suit} ${rank}`,
    bot: (name) => BOTS_ML[name] || name,
    you: 'നിങ്ങൾ',
    computer: ' (കമ്പ്യൂട്ടർ)',
    playingNow: ', ഇപ്പോൾ കളിക്കുന്നു',
    cantPlay: ', ഇപ്പോൾ ഇടാൻ പറ്റില്ല',
    yourCards: 'നിങ്ങളുടെ കാർഡുകൾ',
    cards: (n) => `${n} കാർഡ്`,
    away: (n) => `${ORD_ML[n]} രക്ഷപ്പെട്ടു`,
    donkey: 'കഴുത!',
    thisRound: 'ഈ റൗണ്ട്',
    thisRoundOf: (sym, name) => `ഈ റൗണ്ട്: ${sym} ${name}`,
    lastRound: 'കഴിഞ്ഞ റൗണ്ട്',
    roundBefore: 'അതിനു മുമ്പുള്ളത്',
    dirMine: 'കളി ഇടത്തുനിന്ന് വലത്തോട്ട്, പിന്നെ നിങ്ങളിലേക്ക്.',
    dirAll: 'കളി ഇടത്തുനിന്ന് വലത്തോട്ട്.',
    level: { easy: 'എളുപ്പം', medium: 'ഇടത്തരം', hard: 'കടുപ്പം' },
    levelLine: (name) => `കമ്പ്യൂട്ടർ: ${name}`,
    starts: (who, me) => (me ? 'നിങ്ങൾ റൗണ്ട് തുടങ്ങൂ.' : `${who} റൗണ്ട് തുടങ്ങും.`),
    cutLine: (cutter, card, picker, me, n) => `${cutter} ${card} കൊണ്ട് വെട്ടി: ${picker} ${n} കാർഡുകൾ എടുത്തു.`,
    clearLine: (who) => `എല്ലാവരും അതേ തരം ഇട്ടു, കാർഡുകൾ മാറ്റിവെച്ചു. ഏറ്റവും വലിയ കാർഡ് ഇട്ടത്: ${who}.`,
    emptyHand: 'കാർഡുകൾ തീർന്നു: നിങ്ങൾ രക്ഷപ്പെട്ടു!',
    noteOut: (n) => `നിങ്ങൾ ${ORD_ML[n]} രക്ഷപ്പെട്ടു! ബാക്കിയുള്ളവർ കളി തുടരുന്നു.`,
    noteAce: 'നിങ്ങളുടെ ഊഴം: A♠ നിങ്ങളുടെ കൈയിലുണ്ട്, അതിട്ട് തുടങ്ങൂ.',
    noteLead: 'നിങ്ങളുടെ ഊഴം: ഏതെങ്കിലും കാർഡ് ഇട്ട് റൗണ്ട് തുടങ്ങൂ.',
    noteFollow: (sym) => `നിങ്ങളുടെ ഊഴം: ഒരു ${sym} കാർഡ് ഇടൂ.`,
    noteCut: (sym) => `നിങ്ങളുടെ ഊഴം: ${sym} ഇല്ല, ഏതെങ്കിലും കാർഡ് ഇട്ട് വെട്ടൂ!`,
    resDonkeySolo: 'ഇത്തവണ നിങ്ങളാണ് കഴുത!',
    resDonkey: (friend, p) => `ഇത്തവണ നിങ്ങളാണ് കഴുത! ${friend} ${ORD_ML[p]} രക്ഷപ്പെട്ടു.`,
    resSolo: (mine, n, donkey) => `${n} പേരിൽ നിങ്ങൾ ${ORD_ML[mine]} രക്ഷപ്പെട്ടു. ${donkey} ആണ് കഴുത!`,
    resFriendDonkey: (donkey, mine) => `${donkey} ആണ് കഴുത! നിങ്ങൾ ${ORD_ML[mine]} രക്ഷപ്പെട്ടു.`,
    resAhead: (mine, friend, theirs, donkey) => `നിങ്ങൾ ${ORD_ML[mine]}, ${friend} ${ORD_ML[theirs]} രക്ഷപ്പെട്ടു. ${donkey} ആണ് കഴുത.`,
    resBehind: (friend, theirs, mine, donkey) => `${friend} ${ORD_ML[theirs]}, നിങ്ങൾ ${ORD_ML[mine]} രക്ഷപ്പെട്ടു. ${donkey} ആണ് കഴുത.`,
    soloDonkey: 'നിങ്ങളാണ് കഴുത! അടുത്ത കളിയിൽ നോക്കാം.',
    soloAway: (mine, n, donkey) => `${n} പേരിൽ നിങ്ങൾ ${ORD_ML[mine]} രക്ഷപ്പെട്ടു! ${donkey} ആണ് കഴുത.`,
    overMe: 'നിങ്ങളാണ് കഴുത!',
    overOther: (who) => `${who} ആണ് കഴുത!`,
    overBot: (who) => `${who} ആണ് കഴുത.`,
    progress: (n, total) => `${total} പേരിൽ ${n} പേരുടെ കൈയിൽ ഇനിയും കാർഡുണ്ട്`,
    game: 'കളി',
    again: 'വീണ്ടും കളിക്കാം',
    opt: {
      mode: 'ആരൊക്കെ കളിക്കുന്നു', duo: 'രണ്ട് സുഹൃത്തുക്കൾ', duoNote: 'ഓരോരുത്തരും സ്വന്തം ഫോണിൽ', solo: 'ഞാൻ മാത്രം', soloNote: 'കമ്പ്യൂട്ടറിനോട്',
      bots: 'കമ്പ്യൂട്ടർ കളിക്കാർ',
      botsHelp: 'സുഹൃത്തിനൊപ്പമാണെങ്കിൽ ആകെ 4, 5 അല്ലെങ്കിൽ 6 പേർ. തനിച്ചാണെങ്കിൽ 3, 4 അല്ലെങ്കിൽ 5.',
      level: 'കാഠിന്യം',
      easyNote: 'തുടക്കക്കാരനെപ്പോലെ കളിക്കും',
      mediumNote: 'ശ്രദ്ധിച്ച് കളിക്കും',
      hardNote: 'കാർഡുകൾ എണ്ണി കളിക്കും',
    },
    rules: [
      'എല്ലാ 52 കാർഡുകളും എല്ലാവർക്കുമായി വീതിക്കും. നിങ്ങളും സുഹൃത്തും സ്വന്തം കാർഡുകൾ കളിക്കും; ബാക്കി സീറ്റുകളിൽ നിങ്ങൾ തിരഞ്ഞെടുക്കുന്ന 2, 3 അല്ലെങ്കിൽ 4 കമ്പ്യൂട്ടർ കളിക്കാർ.',
      'കമ്പ്യൂട്ടർ എത്ര നന്നായി കളിക്കണമെന്ന് തിരഞ്ഞെടുക്കാം: എളുപ്പം തുടക്കക്കാരനെപ്പോലെ, ഇടത്തരം ശ്രദ്ധിച്ച്, കടുപ്പം ഇട്ട ഓരോ കാർഡും ആരുടെ കൈയിൽ ഏത് തരം തീർന്നു എന്നും ഓർത്തുവെച്ച്.',
      'ആദ്യ കളിയിൽ ഇസ്പേഡ് ഏസ് (A♠) കൈയിലുള്ളയാൾ അതിട്ട് തുടങ്ങും. പിന്നീടുള്ള കളികൾ കഴിഞ്ഞ കളിയിലെ കഴുത തുടങ്ങും.',
      'ഓരോരുത്തരും ഊഴമനുസരിച്ച് ഓരോ കാർഡ് ഇടും. ആദ്യം ഇട്ട കാർഡിന്റെ അതേ തരം (♠ ♥ ♣ ♦) കൈയിലുണ്ടെങ്കിൽ അതുതന്നെ ഇടണം. ഏസ് ആണ് ഏറ്റവും വലുത്, 2 ഏറ്റവും ചെറുത്.',
      'എല്ലാവരും അതേ തരം ഇട്ടാൽ ആ കാർഡുകൾ മാറ്റിവെക്കും. ഏറ്റവും വലിയ കാർഡ് ഇട്ടയാൾ അടുത്ത റൗണ്ട് തുടങ്ങും.',
      'വെട്ട്: ആ തരം കൈയിൽ ഇല്ലെങ്കിൽ വേറെ ഏത് കാർഡും ഇടാം. അതോടെ റൗണ്ട് തീരും. ആ തരത്തിൽ ഏറ്റവും വലിയ കാർഡ് ഇട്ടയാൾ ആ റൗണ്ടിലെ എല്ലാ കാർഡുകളും എടുക്കണം, അയാൾ തന്നെ അടുത്ത റൗണ്ട് തുടങ്ങും.',
      'കൈയിലെ കാർഡുകൾ തീർന്നാൽ നിങ്ങൾ രക്ഷപ്പെട്ടു. അവസാനം വരെ കാർഡ് കൈയിൽ ബാക്കിയാവുന്നയാളാണ് കഴുത!',
      'നിങ്ങളിലും സുഹൃത്തിലും ആദ്യം രക്ഷപ്പെടുന്നയാൾ ആ കളി ജയിക്കും. അവസാനത്തെ കളിക്കാരുടെ കാർഡ് ഒരേ റൗണ്ടിൽ തീർന്നാൽ, ഏറ്റവും വലിയ കാർഡ് ഇട്ടയാളാണ് കഴുത.',
    ],
  },
};
const T = () => STR[shown()];
const spoken = (c) => {
  const t = T();
  return t.spoken(t.face[rankOf(c)] || String(rankOf(c)), t.suit[suitOf(c)]);
};

/** Who sits where: seat 0 first, the friend across the table, the computer in the other places. */
function seating(n, solo) {
  const seats = Array(n).fill(null);
  seats[0] = 0;
  if (!solo) seats[Math.floor(n / 2)] = 1;
  let b = 0;
  return { seats, names: seats.map((x) => (x == null ? BOTS[b++] : null)) };
}

const holding = (s) => s.hands.map((hd, p) => (hd.length ? p : -1)).filter((p) => p >= 0);

/** A new round of cards, led by `leader` (or the next player after them who still has cards). */
function startTrick(s, leader) {
  s.order = [];
  for (let i = 0; i < s.n; i++) {
    const p = (leader + i) % s.n;
    if (s.hands[p].length) s.order.push(p);
  }
  s.trick = [];
  s.led = null;
  s.turn = s.order[0];
}

/** The cards player p may play now. */
export function legal(s, p) {
  const hand = s.hands[p];
  if (!s.trick.length) return s.ace ? hand.filter((c) => c === ACE_OF_SPADES) : hand.slice();
  const follow = hand.filter((c) => suitOf(c) === s.led);
  return follow.length ? follow : hand.slice();
}

function note(s, e) {
  s.ev++;
  s.log.push({ n: s.ev, ...e });
  if (s.log.length > LOG_MAX) s.log.shift();
}

function play(s, p, c) {
  s.hands[p] = s.hands[p].filter((x) => x !== c);
  s.k++;
  s.trick.push({ p, c, k: s.k });
  if (s.trick.length === 1) {
    s.led = suitOf(c);
    s.ace = false;
  }
  if (suitOf(c) !== s.led) endTrick(s, p); // vettu: a different suit stops the round
  else if (s.trick.length === s.order.length) endTrick(s, null); // everyone followed
  else s.turn = s.order[s.trick.length];
}

function endTrick(s, cutter) {
  const cards = s.trick;
  const top = cards.filter((t) => suitOf(t.c) === s.led).reduce((a, b) => (rankOf(b.c) > rankOf(a.c) ? b : a));
  s.rounds++;
  if (cutter != null) {
    // Whoever played the highest card of the suit led picks up every card of this round.
    s.hands[top.p].push(...cards.map((t) => t.c));
    sortHand(s.hands[top.p]);
    s.voids[cutter] |= 1 << s.led;
    for (const t of cards) s.voids[top.p] &= ~(1 << suitOf(t.c));
    s.hist.push({ cards, pick: top.p, cut: cutter, top: top.p });
    note(s, { kind: 'pick', p: top.p, cut: cutter, count: cards.length });
  } else {
    s.hist.push({ cards, pick: null, cut: null, top: top.p });
    note(s, { kind: 'clear', p: top.p });
  }
  if (s.hist.length > HIST_MAX) s.hist.shift();
  // Anyone left with no cards has got away, in the order they played.
  for (const t of cards) {
    if (!s.hands[t.p].length && !s.out.includes(t.p)) {
      s.out.push(t.p);
      note(s, { kind: 'out', p: t.p });
    }
  }
  const left = holding(s);
  if (left.length <= 1) {
    // The last one holding cards is the Kazhutha. If the last players all run out in the same round,
    // the one who played the highest card takes the name.
    const donkey = left.length ? left[0] : top.p;
    s.out = s.out.filter((p) => p !== donkey);
    s.out.push(donkey);
    s.donkey = donkey;
    s.trick = [];
    s.order = [];
    s.led = null;
    s.turn = null;
    note(s, { kind: 'donkey', p: donkey });
    return;
  }
  // The highest card of the suit leads next (after a pick-up, that's the one who picked up).
  startTrick(s, top.p);
}

// ---------- How the computer chooses a card ----------
// Every level only uses its own cards and what everyone at the table has seen: the cards played, the
// cards put aside, and who has shown they're out of a suit. And every choice is worked out from the
// game's state alone (no clock, no Math.random), so every browser makes the very same choice.

/** Medium: sensible, careful play. (This was the only level before levels were added.) */
function steadyCard(s, p) {
  const ok = legal(s, p);
  if (ok.length === 1) return ok[0];
  const hand = s.hands[p];
  const others = s.order.filter((q) => q !== p);
  if (!s.trick.length) {
    // Lead low, from a suit nobody is known to be out of, longest suit first.
    let best = null;
    for (let u = 0; u < 4; u++) {
      const cards = hand.filter((c) => suitOf(c) === u);
      if (!cards.length) continue;
      const safe = !others.some((q) => s.voids[q] & (1 << u));
      const score = (safe ? 100 : 0) + cards.length;
      if (!best || score > best.score) best = { score, c: cards[0] };
    }
    return best.c;
  }
  const count = (c) => hand.filter((x) => suitOf(x) === suitOf(c)).length;
  if (suitOf(ok[0]) !== s.led) {
    // Vettu: throw away the highest card, from the shortest suit when two are equal.
    return ok.reduce((a, b) => (rankOf(b) > rankOf(a) || (rankOf(b) === rankOf(a) && count(b) < count(a)) ? b : a));
  }
  // Last to play: nobody can cut after this, so it's safe to get rid of the highest card.
  if (s.trick.length === s.order.length - 1) return ok[ok.length - 1];
  // Otherwise stay under the highest card so far, if possible; if not, go as low as possible.
  const high = Math.max(...s.trick.filter((t) => suitOf(t.c) === s.led).map((t) => rankOf(t.c)));
  const under = ok.filter((c) => rankOf(c) < high);
  return under.length ? under[under.length - 1] : ok[0];
}

/** A number from 0 to 1 that depends only on the game so far, the same in every browser. */
function chance(s, p) {
  let x = Math.imul(s.seed ^ (s.k * 0x9e3779b1), 0x85ebca6b) ^ Math.imul(p + 1, 0xc2b2ae35);
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
  return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
}

/** Easy: a beginner. Often plays whatever card comes to hand, and doesn't watch for a vettu. */
function easyCard(s, p) {
  const ok = legal(s, p);
  if (ok.length === 1) return ok[0];
  const r = chance(s, p);
  if (r < EASY_CARELESS) return ok[Math.floor((r / EASY_CARELESS) * ok.length)];
  return steadyCard(s, p);
}

/**
 * Hard: counts cards. It works out which cards are still in other hands (anyone could, from what has
 * been played and put aside; which hand each one is in stays hidden), guesses how likely a vettu is,
 * leads into a player who is out of a suit when someone else will be caught, and sheds its dangerous
 * high cards when it's safe.
 */
function sharpCard(s, p) {
  const ok = legal(s, p);
  if (ok.length === 1) return ok[0];
  const hand = s.hands[p];
  const after = s.order.slice(s.order.indexOf(p) + 1); // still to play in this round, in order
  const unseen = [];
  s.hands.forEach((hd, q) => { if (q !== p) unseen.push(...hd); });
  const unseenOf = (u) => unseen.filter((c) => suitOf(c) === u);
  const mineOf = (u) => hand.filter((c) => suitOf(c) === u);
  const isVoid = (q, u) => (s.voids[q] & (1 << u)) !== 0;
  // How likely it is that nobody in `players` is out of suit u (a rough guess, from hand sizes alone).
  const allFollow = (players, u) => {
    const total = unseen.length;
    const have = unseenOf(u).length;
    let pr = 1;
    for (const q of players) {
      if (isVoid(q, u)) return 0;
      // The chance a hand of this size has none of the `have` cards: (total-have choose n) / (total choose n).
      let none = 1;
      for (let i = 0; i < s.hands[q].length; i++) none *= Math.max(0, total - have - i) / (total - i);
      pr *= 1 - none;
    }
    return pr;
  };

  if (!s.trick.length) {
    // Leading. Score each suit by its lowest card.
    const opp = s.order.slice(1);
    let best = null;
    for (let u = 0; u < 4; u++) {
      const mine = mineOf(u);
      if (!mine.length) continue;
      const c = mine[0];
      const out = unseenOf(u);
      const below = out.filter((x) => rankOf(x) < rankOf(c)).length;
      const firstVoid = opp.findIndex((q) => isVoid(q, u));
      let score;
      if (!out.length) score = -1000; // nobody else has this suit: the next player cuts and I pick up
      else if (firstVoid === 0) score = -500; // the next player is out of it and cuts my card at once
      else if (firstVoid > 0) {
        // Attack: the players before the one who's out must follow, and the highest of them picks up.
        score = below === 0 ? 300 + firstVoid * 10 : 40 - below * 15;
      } else {
        // Nobody known to be out: lead a low card from a suit the others are likely to follow.
        score = 100 + allFollow(opp, u) * 100 - below * 8 + mine.length;
      }
      if (!best || score > best.score) best = { score, c };
    }
    return best.c;
  }

  const led = s.led;
  if (suitOf(ok[0]) !== led) {
    // Vettu. Throw the most dangerous card: high, the best left of its suit, or the last of a suit
    // (which leaves this player free to cut that suit later).
    let best = null;
    for (const c of ok) {
      const u = suitOf(c);
      const higher = unseenOf(u).filter((x) => rankOf(x) > rankOf(c)).length;
      const score = rankOf(c) * 2 + (higher === 0 ? 6 : 0) - higher + (mineOf(u).length === 1 ? 5 : 0);
      if (!best || score > best.score) best = { score, c };
    }
    return best.c;
  }

  const high = Math.max(...s.trick.filter((t) => suitOf(t.c) === led).map((t) => rankOf(t.c)));
  const under = ok.filter((c) => rankOf(c) < high);
  const top = ok[ok.length - 1];
  if (!after.length) return top; // last to play: nobody can cut now, so shed the highest card
  const safe = allFollow(after, led);
  // Nearly sure everyone after will follow: shed the highest card, even if it leads the next round.
  if (safe >= HARD_SHED) return top;
  if (under.length) return under[under.length - 1]; // stay under the top card, shedding the biggest that does
  // Every card is over the top. If a vettu is sure, play the lowest so someone after may still go higher.
  return safe <= 0 ? ok[0] : safe >= HARD_RISK ? top : ok[0];
}

const PLAYERS = { easy: easyCard, medium: steadyCard, hard: sharpCard };
const EASY_CARELESS = 0.7;
const HARD_SHED = 0.85;
const HARD_RISK = 0.6;

/** The computer's choice for player p, at the table's level (medium for rooms made before levels). */
export function botCard(s, p, level = s.level) {
  return (PLAYERS[level] || steadyCard)(s, p);
}

/** Let the computer play until it's a person's turn or the game is over. */
function computerTurns(s) {
  for (let guard = 0; s.donkey == null && s.seats[s.turn] == null && guard < 5000; guard++) play(s, s.turn, botCard(s, s.turn));
  return s;
}

const tableSeat = (s, seat) => s.seats.indexOf(seat);
const placeOf = (s, p) => (p < 0 || !s.out.includes(p) ? null : s.out.indexOf(p) + 1);

/** "You", the friend's name or the computer player's name. */
function nameOf(s, p, ctx, me) {
  if (p === me) return T().you;
  const seat = s.seats[p];
  return seat == null ? T().bot(s.names[p]) : (ctx.names && ctx.names[seat]) || `Player ${seat + 1}`;
}

function cardFace(c, extra = {}) {
  const role = extra['aria-label'] ? { role: 'img' } : {};
  return h('span', { class: 'kz-card' + (isRed(c) ? ' red' : ''), ...role, ...extra },
    h('b', { class: 'kz-rank' }, FACE[rankOf(c)] || String(rankOf(c))),
    h('span', { class: 'kz-suit' }, SUITS[suitOf(c)]));
}

function options() {
  const o = T().opt;
  return [
    {
      key: 'mode', label: o.mode, default: 'duo',
      choices: [
        { v: 'duo', label: o.duo, note: o.duoNote },
        { v: 'solo', label: o.solo, note: o.soloNote },
      ],
    },
    {
      key: 'bots', label: o.bots, default: 2,
      choices: BOT_COUNTS.map((v) => ({ v, label: String(v) })),
      help: o.botsHelp,
    },
    {
      key: 'level', label: o.level, default: 'medium',
      choices: LEVELS.map((v) => ({ v, label: T().level[v], note: o[`${v}Note`] })),
    },
  ];
}

export default {
  id: 'kazhutha',
  name: 'Kazhutha',
  ml: 'കഴുത',
  kerala: true,
  icon: '♠️',
  type: 'Cards · 1 or 2 players',
  blurb: 'The Kerala card game. Get rid of all your cards; whoever is left holding cards is the Kazhutha!',
  get roundWord() { return T().game; }, // a 'round' is one set of cards played; a 'game' is one deal
  get againLabel() { return T().again; },
  get rules() { return T().rules; },
  get options() { return options(); },
  display: {
    choices: [['en', 'English'], ['ml', 'മലയാളം']],
    get: shown,
    set: (v) => {
      try { localStorage.setItem(SHOW_KEY, v); } catch { roomShow = v; }
    },
  },
  text: () => (shown() === 'ml' ? { ...SHELL_ML, title: 'കഴുത' } : null),
  // The room creator's language is shown to a friend who joins, until they pick their own.
  prepare: (opts) => ({ ...opts, show: shown() }),
  load: async (opts = {}) => {
    roomShow = opts.show === 'ml' || opts.show === 'en' ? opts.show : null;
  },

  init(rng, first, opts = {}, prev = null) {
    const solo = opts.mode === 'solo';
    const n = (solo ? 1 : 2) + (BOT_COUNTS.includes(opts.bots) ? opts.bots : 2);
    const { seats, names } = seating(n, solo);
    const deck = shuffle([...Array(52).keys()], rng);
    const level = LEVELS.includes(opts.level) ? opts.level : 'medium';
    const seed = Math.floor(rng() * 2 ** 31); // drawn after the deal, so the deal is the same as before levels
    const hands = Array.from({ length: n }, () => []);
    deck.forEach((c, i) => hands[i % n].push(c));
    hands.forEach(sortHand);
    // The first game opens with the Ace of spades; after that, last game's Kazhutha leads.
    const opener = prev && prev.n === n && prev.donkey != null ? prev.donkey : null;
    const s = {
      n, solo, seats, names, hands, level, seed,
      ace: opener == null,
      order: [], trick: [], led: null, turn: null,
      hist: [], out: [], donkey: null,
      voids: Array(n).fill(0),
      k: 0, rounds: 0, ev: 0, log: [],
    };
    startTrick(s, opener != null ? opener : hands.findIndex((hd) => hd.includes(ACE_OF_SPADES)));
    return computerTurns(s);
  },

  apply(s, m, by) {
    if (!m || m.t !== 'play' || s.donkey != null || s.turn == null) return null;
    const p = s.turn;
    if (s.seats[p] !== by || !Number.isInteger(m.c) || !legal(s, p).includes(m.c)) return null;
    play(s, p, m.c);
    return computerTurns(s);
  },

  status(s) {
    if (s.donkey == null) return { over: false, winner: null, turn: s.turn == null ? null : s.seats[s.turn] };
    let winner;
    if (s.solo) winner = s.seats[s.donkey] === 0 ? null : 0;
    else winner = placeOf(s, tableSeat(s, 0)) < placeOf(s, tableSeat(s, 1)) ? 0 : 1;
    return { over: true, winner, turn: null };
  },

  // Getting away is great; making someone else pick up with your vettu is nice; picking up yourself ends a run.
  cheer(a, b, seat) {
    const me = tableSeat(b, seat);
    const news = b.log.filter((e) => e.n > a.ev);
    if (news.some((e) => e.kind === 'out' && e.p === me)) return 'great';
    if (news.some((e) => e.kind === 'pick' && e.p === me)) return 'miss';
    if (news.some((e) => e.kind === 'pick' && e.cut === me)) return 'nice';
    return null;
  },

  score(s) {
    const t = T();
    return [0, 1].map((seat) => {
      const p = tableSeat(s, seat);
      if (p < 0) return null;
      if (s.donkey === p) return t.donkey;
      const place = placeOf(s, p);
      return place ? t.away(place) : t.cards(s.hands[p].length);
    });
  },

  summary(s) {
    const d = s.donkey;
    const sum = {
      n: s.n,
      place: [placeOf(s, tableSeat(s, 0)), placeOf(s, tableSeat(s, 1))],
      donkeySeat: s.seats[d],
      donkeyName: s.names[d],
    };
    // On your own, points for how early you got away: first is the most, the Kazhutha gets none.
    if (s.solo) {
      sum.pts = [s.n - sum.place[0]];
      sum.max = s.n - 1;
    }
    return sum;
  },

  // The popup at the end of a game.
  result(e, seat, names, solo) {
    const sm = e.summary;
    if (!sm || !sm.place) return null;
    const t = T();
    const donkey = sm.donkeySeat == null ? t.bot(sm.donkeyName) : names[sm.donkeySeat];
    const mine = sm.place[seat];
    const friend = names[1 - seat];
    const theirs = sm.place[1 - seat];
    if (sm.donkeySeat === seat) return { kind: 'lose', sub: solo ? t.resDonkeySolo : t.resDonkey(friend, theirs) };
    if (solo) return { kind: 'win', sub: t.resSolo(mine, sm.n, donkey) };
    if (sm.donkeySeat === 1 - seat) return { kind: 'win', sub: t.resFriendDonkey(donkey, mine) };
    if (mine < theirs) return { kind: 'win', sub: t.resAhead(mine, friend, theirs, donkey) };
    return { kind: 'lose', sub: t.resBehind(friend, theirs, mine, donkey) };
  },

  // The dashboard (in English): games on your own are kept as points (first away gets the most, the Kazhutha none).
  soloScore: (g) => (g.mine > 0 ? `got away ${ord(g.max + 1 - g.mine)} of ${g.max + 1}` : 'the Kazhutha'),
  soloStats(list) {
    const donkey = list.filter((g) => !(g.mine > 0)).length;
    const away = list.length - donkey;
    const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
    return `Kazhutha against the computer: ${list.length} game${list.length === 1 ? '' : 's'}, got away ${times(away)}, Kazhutha ${times(donkey)}.`;
  },

  soloOver(s) {
    const t = T();
    const me = tableSeat(s, 0);
    if (s.donkey === me) return t.soloDonkey;
    return t.soloAway(placeOf(s, me), s.n, t.bot(s.names[s.donkey]));
  },

  overNote(s, ctx) {
    const t = T();
    const seat = s.seats[s.donkey];
    if (seat == null) return t.overBot(t.bot(s.names[s.donkey]));
    return seat === ctx.seat ? t.overMe : t.overOther(ctx.names[seat]);
  },

  // For the "Continue playing" list, which is in English.
  progress: (s) => `${STR.en.progress(holding(s).length, s.n)} · ${STR.en.level[s.level] || 'Medium'}`,

  note(s, ctx) {
    if (ctx.seat == null || !ctx.ready) return null;
    const me = tableSeat(s, ctx.seat);
    if (me < 0) return null;
    const t = T();
    if (s.out.includes(me)) return t.noteOut(placeOf(s, me));
    if (s.turn !== me) return null;
    if (!s.trick.length) return s.ace ? t.noteAce : t.noteLead;
    if (s.hands[me].some((c) => suitOf(c) === s.led)) return t.noteFollow(SUITS[s.led]);
    return t.noteCut(SUITS[s.led]);
  },

  render(el, s, ctx) {
    const me = ctx.seat == null ? -1 : tableSeat(s, ctx.seat);
    // Cards played since the last update land one after another, so the computer's turns can be followed.
    // On opening the page mid-game, nothing replays.
    const seen = el.__round === ctx.round && el.__k != null ? el.__k : s.rounds === 0 && !s.out.length ? 0 : s.k;
    el.__round = ctx.round;
    el.__k = s.k;
    const delay = (k) => Math.max(0, k - seen - 1) * STEP_MS;
    const fresh = (k) => k > seen;
    const settle = s.k > seen ? delay(s.k) + 350 : 0;
    const land = (t) => ({ class: 'kz-slot' + (fresh(t.k) ? ' land' : ''), style: fresh(t.k) ? `animation-delay:${delay(t.k)}ms` : null });
    const who = (p) => nameOf(s, p, ctx, me);
    const t = T();

    // The other players, in the order they play after you.
    const start = me >= 0 ? me : 0;
    const ring = [...Array(s.n).keys()].map((i) => (start + i) % s.n);
    const seatBox = (p) => {
      const n = s.hands[p].length;
      const place = placeOf(s, p);
      const bot = s.seats[p] == null;
      const state = s.donkey === p ? t.donkey : place ? t.away(place) : t.cards(n);
      return h('div', {
        role: 'group',
        class: 'kz-seat' + (s.turn === p ? ' turn' : '') + (place ? ' out' : '') + (s.donkey === p ? ' donkey' : '') + (s.seats[p] != null ? ` p${s.seats[p]}` : ''),
        'aria-label': `${who(p)}${bot ? t.computer : ''}: ${state}${s.turn === p ? t.playingNow : ''}`,
      },
      h('span', { class: 'kz-backs', 'aria-hidden': 'true' }, n ? [...Array(Math.min(n, 5))].map(() => h('i', {})) : null),
      h('b', { class: 'kz-name' }, who(p), bot ? h('small', { 'aria-hidden': 'true' }, ' 🤖') : null),
      h('span', { class: 'kz-count', 'aria-hidden': 'true' }, state));
    };

    // Finished rounds: every one played since you last looked (in order), or else just the last one.
    const newer = s.hist.filter((l) => fresh(l.cards[l.cards.length - 1].k));
    const recent = newer.length ? newer : s.hist.slice(-1);
    const lastLine = (l, i) => {
      const text = l.pick != null
        ? t.cutLine(who(l.cut), short(l.cards[l.cards.length - 1].c), who(l.pick), l.pick === me, l.cards.length)
        : t.clearLine(who(l.top));
      return h('div', { class: 'kz-last' + (l.pick != null ? ' cut' : '') },
        h('span', { class: 'kz-label' }, i === recent.length - 1 ? t.lastRound : t.roundBefore),
        h('div', { class: 'kz-row sm' }, l.cards.map((t) => h('span', land(t),
          cardFace(t.c, { 'aria-label': `${who(t.p)}: ${spoken(t.c)}` }),
          h('small', { class: 'kz-by' }, who(t.p))))),
        h('p', {
          class: 'kz-what' + (fresh(l.cards[l.cards.length - 1].k) ? ' land' : ''),
          style: fresh(l.cards[l.cards.length - 1].k) ? `animation-delay:${delay(l.cards[l.cards.length - 1].k) + 200}ms` : null,
        }, text));
    };

    const trick = s.donkey != null ? null : h('div', { class: 'kz-trick' },
      h('span', { class: 'kz-label' }, s.led == null ? t.thisRound : t.thisRoundOf(SUITS[s.led], t.suit[s.led])),
      s.trick.length
        ? h('div', { class: 'kz-row' }, s.trick.map((t) => h('span', land(t),
          cardFace(t.c, { 'aria-label': `${who(t.p)}: ${spoken(t.c)}` }),
          h('small', { class: 'kz-by' }, who(t.p)))))
        : h('p', { class: 'kz-wait' }, s.turn == null ? '' : t.starts(who(s.turn), s.turn === me)));

    // Your hand: the cards you may play now stand out.
    let hand = null;
    if (me >= 0) {
      const mine = s.hands[me];
      const myTurn = ctx.canMove && s.turn === me;
      const ok = myTurn ? legal(s, me) : [];
      const locked = settle > 0;
      hand = h('div', { class: 'kz-hand' + (myTurn ? ' myturn' : '') + (locked ? ' wait' : ''), role: 'group', 'aria-label': t.yourCards },
        mine.length
          ? [0, 1, 2, 3].map((u) => mine.filter((c) => suitOf(c) === u)).filter((g) => g.length).map((g) => h('div', { class: 'kz-suitrow' },
            g.map((c) => {
              const can = ok.includes(c);
              return h('button', {
                type: 'button',
                class: 'kz-play' + (can ? ' can' : ''),
                disabled: !can,
                'aria-label': spoken(c) + (myTurn && !can ? t.cantPlay : ''),
                onclick: () => {
                  if (Date.now() < (el.__lock || 0)) return;
                  ctx.send({ t: 'play', c });
                },
              }, cardFace(c, { 'aria-hidden': 'true' }));
            })))
          : h('p', { class: 'kz-empty' }, s.donkey != null ? '' : t.emptyHand));
      el.__lock = Date.now() + settle;
      clearTimeout(el.__unlock);
      if (locked) el.__unlock = setTimeout(() => hand.classList.remove('wait'), settle);
    }

    el.replaceChildren(h('div', { class: 'kz' },
      h('div', { class: 'kz-seats' + (me >= 0 ? '' : ' all') }, (me >= 0 ? ring.slice(1) : ring).map(seatBox)),
      h('p', { class: 'kz-dir' }, me >= 0 ? t.dirMine : t.dirAll, ' ',
        h('span', { class: 'kz-level' }, t.levelLine(t.level[s.level] || t.level.medium))),
      h('div', { class: 'kz-felt' }, trick, recent.map(lastLine)),
      hand));
  },
};
