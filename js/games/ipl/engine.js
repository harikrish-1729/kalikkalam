// IPL Auction: the rules, with no drawing. Every choice here is worked out from the game's state alone
// (no clock, no Math.random), so every browser builds exactly the same auction and matches from the same moves.
import { PLAYERS } from './players.js';

export const TEAMS = [
  { id: 'CSK', name: 'Chennai Super Kings', color: '#f2c200' },
  { id: 'DC', name: 'Delhi Capitals', color: '#2561c4' },
  { id: 'GT', name: 'Gujarat Titans', color: '#22345c' },
  { id: 'KKR', name: 'Kolkata Knight Riders', color: '#4b2a7a' },
  { id: 'LSG', name: 'Lucknow Super Giants', color: '#2aa1d8' },
  { id: 'MI', name: 'Mumbai Indians', color: '#0b4ea2' },
  { id: 'PBKS', name: 'Punjab Kings', color: '#d71920' },
  { id: 'RR', name: 'Rajasthan Royals', color: '#e73895' },
  { id: 'RCB', name: 'Royal Challengers Bengaluru', color: '#9e1b24' },
  { id: 'SRH', name: 'Sunrisers Hyderabad', color: '#f26522' },
];

// Money is counted in lakhs: 100 = ₹1 crore.
export const PURSE = 5000;
export const SQUAD = 15;
export const MIN_PRICE = 20; // the lowest base price, and what a player handed out at the end costs
export const QUOTA = { os: 5, un: 2, in: 8 }; // overseas, uncapped Indian, capped Indian: 15 in all
export const KEEPERS = 2;
export const XI_OVERSEAS = 4;
export const SERIES_WINS = 3; // best of 5
export const CLOCK_MS = 25000; // with a friend: time to bid or pass before your turn passes
export const SKIP_N = 10; // "skip" passes on this many players
export const AWAY_AFTER = 2; // a friend whose time runs out this many times in a row is put on auto-bid
export const SETS = [
  { k: 'M', name: 'Marquee', base: 200, note: 'Legends' },
  { k: 'A', name: 'Set A', base: 100, note: 'The best, then and now' },
  { k: 'B', name: 'Set B', base: 50 },
  { k: 'C', name: 'Set C', base: 30 },
  { k: 'D', name: 'Set D', base: 20 },
  { k: 'E', name: 'Uncapped', base: 20, note: 'Never played for India' },
];
const SET_INDEX = Object.fromEntries(SETS.map((x, i) => [x.k, i]));
export const ROLE_NAME = { BAT: 'Batter', WK: 'Wicket-keeper', AR: 'All-rounder', BOWL: 'Bowler' };

const TYPE = PLAYERS.map((P) => (P.s === 'E' ? 'un' : P.c === 'IND' ? 'in' : 'os'));
export const typeOf = (p) => TYPE[p];
export const isKeeper = (p) => PLAYERS[p].r === 'WK';
export const baseOf = (p) => SETS[SET_INDEX[PLAYERS[p].s]].base;
export const setOf = (p) => SET_INDEX[PLAYERS[p].s];
export const increment = (price) => (price < 100 ? 5 : price < 200 ? 10 : price < 500 ? 20 : 25);

/** "₹2.4 Cr" or "₹50 L". */
export function money(l) {
  if (l < 100) return `₹${l} L`;
  const cr = Math.round(l) / 100;
  return `₹${Number.isInteger(cr) ? cr : cr.toFixed(2).replace(/0$/, '')} Cr`;
}

// ---------- the numbers a match is judged on ----------
export const batOK = (P) => P.i >= 10 && P.runs >= 100 && P.avg != null;
export const bowlOK = (P) => P.w >= 10;
export const catchRate = (P) => Math.round((100 * P.ct) / P.m) / 100;
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// How good each player is, 0 to 1, as the computer sees it: their numbers, plus a little for their name.
const FAME = { M: 1, A: 0.85, B: 0.6, C: 0.45, D: 0.35, E: 0.3 };
export const STRENGTH = PLAYERS.map((P) => {
  const bat = batOK(P) ? clamp((P.avg - 15) / 30) * 0.6 + clamp((P.sr - 115) / 55) * 0.4 : 0;
  const bowl = bowlOK(P) ? clamp((36 - P.ba) / 16) * 0.6 + clamp((26 - P.bs) / 12) * 0.4 : 0;
  if (P.r === 'BAT') return bat;
  if (P.r === 'BOWL') return bowl;
  if (P.r === 'WK') return 0.5 * clamp((catchRate(P) - 0.2) / 0.6) + 0.5 * bat;
  return clamp(0.5 * bat + 0.5 * bowl + 0.1);
});
export const BAT_SCORE = PLAYERS.map((P) => (batOK(P) ? clamp((P.avg - 15) / 30) * 0.6 + clamp((P.sr - 115) / 55) * 0.4 : 0));
export const BOWL_SCORE = PLAYERS.map((P) => (bowlOK(P) ? clamp((36 - P.ba) / 16) * 0.6 + clamp((26 - P.bs) / 12) * 0.4 : 0));
// The same for the version 2 rules (see rulesAt): strike rate counts most for batting, economy for bowling.
const BAT_V1 = BAT_SCORE, BOWL_V1 = BOWL_SCORE;
const BAT_SCORE2 = PLAYERS.map((P) => (batOK(P) ? clamp((P.sr - 115) / 55) * 0.5 + clamp((P.avg - 15) / 30) * 0.4 + clamp((P.hs - 40) / 80) * 0.1 : 0));
const BOWL_SCORE2 = PLAYERS.map((P) => (bowlOK(P) ? clamp((9.5 - P.ec) / 2.5) * 0.4 + clamp((26 - P.bs) / 12) * 0.3 + clamp((36 - P.ba) / 16) * 0.3 : 0));
const RATING = PLAYERS.map((P, i) => 0.55 * STRENGTH[i] + 0.45 * FAME[P.s]);
const BY_RATING = PLAYERS.map((P, i) => i).sort((a, b) => RATING[b] - RATING[a] || a - b);

/** A number from 0 to 1 that depends only on its inputs: the same in every browser. */
export function chance(...xs) {
  let x = 0x9e3779b9;
  for (const v of xs) {
    x = Math.imul(x ^ (v | 0), 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
  }
  return (x >>> 0) / 4294967296;
}

// ---------- the auction ----------
const rolesIn = (squad) => {
  const c = { BAT: 0, WK: 0, AR: 0, BOWL: 0, os: 0, un: 0, in: 0 };
  for (const p of squad) {
    c[PLAYERS[p].r]++;
    c[typeOf(p)]++;
  }
  return c;
};

/** The order players come up in: all 200 in a random order, different every auction. */
function lotOrder(seed) {
  const ids = PLAYERS.map((P, i) => i);
  const key = ids.map((i) => chance(seed, 3, i));
  return ids.sort((a, b) => key[a] - key[b] || a - b);
}

export function newAuction(seed, duo, mine) {
  return {
    phase: duo ? 'teams' : 'auction',
    duo, seed,
    mine: [mine[0], mine[1] == null ? null : mine[1]],
    teams: TEAMS.map(() => ({ purse: PURSE, squad: [], paid: [] })),
    own: PLAYERS.map(() => -1),
    order: lotOrder(seed),
    li: -1, round: 1, queue: [], unsold: [],
    lot: null,
    auto: [false, false], skip: [-1, -1],
    away: [0, 0], // timeouts in a row; after AWAY_AFTER the computer bids for that person
    recent: [],
    ev: 0, log: [],
    prev: null,
    series: null,
  };
}

const TYPES = ['os', 'un', 'in'];
const KEEPER_IDS = PLAYERS.map((P, i) => i).filter((i) => PLAYERS[i].r === 'WK');

// What each team has, worked out once and kept until the next sale (squads only grow, so their total size says
// whether anything has changed). Nothing here is saved in the game: it only saves working the same thing out again.
const memo = new WeakMap();
function memoOf(s) {
  let ver = 0;
  for (const team of s.teams) ver += team.squad.length;
  let m = memo.get(s);
  if (!m || m.ver !== ver) {
    const free = { os: 0, un: 0, in: 0 };
    for (const i of KEEPER_IDS) if (s.own[i] < 0) free[TYPE[i]]++;
    m = { ver, counts: s.teams.map((team) => rolesIn(team.squad)), free, keep: new Map() };
    memo.set(s, m);
  }
  return m;
}
const countsOf = (s, t) => memoOf(s).counts[t];

/** Could every team still get its 2 keepers, if team t bought player p? (A small matching of teams to keepers.)
 * The answer turns only on the team and the kind of player (overseas, uncapped or capped; keeper or not). */
function keepersStillWork(s, t, p) {
  const m = memoOf(s);
  const k = isKeeper(p);
  const ty = TYPE[p];
  const key = t * 8 + TYPES.indexOf(ty) * 2 + (k ? 1 : 0);
  if (m.keep.has(key)) return m.keep.get(key);
  const ok = keepersMatch(s, m, t, ty, k);
  m.keep.set(key, ok);
  return ok;
}

function keepersMatch(s, m, t, ty, k) {
  const free = { ...m.free };
  if (k) free[ty]--; // he's one of the free keepers, and he'd be gone
  const teams = [];
  s.teams.forEach((team, i) => {
    const c = i === t ? { ...m.counts[i] } : m.counts[i];
    if (i === t) { c[ty]++; if (k) c.WK++; }
    const need = Math.max(0, KEEPERS - c.WK);
    if (need) teams.push({ need, room: TYPES.map((u) => Math.max(0, QUOTA[u] - c[u])) });
  });
  if (!teams.length) return true;
  // Max flow: each team -> the kinds of player it still has places for -> the keepers of that kind left.
  const cap = TYPES.map((u) => free[u]);
  const got = teams.map(() => [0, 0, 0]);
  let total = 0;
  const needTotal = teams.reduce((a, x) => a + x.need, 0);
  for (let i = 0; i < teams.length; i++) {
    for (let n = 0; n < teams[i].need; n++) {
      // Find a path: team i -> kind u (room left) -> either a free keeper of kind u, or take one from team j who can move to another kind.
      const seenU = [false, false, false];
      const seenT = teams.map(() => false);
      const tryTeam = (a) => {
        for (let u = 0; u < 3; u++) {
          if (seenU[u] || got[a][u] >= teams[a].room[u]) continue;
          seenU[u] = true;
          if (cap[u] > 0) { cap[u]--; got[a][u]++; return true; }
          for (let j = 0; j < teams.length; j++) {
            if (j === a || seenT[j] || !got[j][u]) continue;
            seenT[j] = true;
            got[j][u]--; cap[u]++;
            if (tryTeam(j)) { cap[u]--; got[a][u]++; return true; }
            got[j][u]++; cap[u]--;
          }
        }
        return false;
      };
      seenT[i] = true;
      if (tryTeam(i)) total++;
      else return false;
    }
  }
  return total === needTotal;
}

/** Could team t buy player p at all (places, kinds, keepers), money aside? */
export function roomFor(s, t, p) {
  const team = s.teams[t];
  if (team.squad.length >= SQUAD || s.own[p] >= 0) return false;
  const c = countsOf(s, t);
  const ty = TYPE[p];
  if (c[ty] >= QUOTA[ty]) return false;
  return keepersStillWork(s, t, p);
}

/** Can this team buy player p for this price, and still finish a squad that keeps every rule? */
export function canBuy(s, t, p, price, room = null) {
  const team = s.teams[t];
  const ok = room ? room[t] : roomFor(s, t, p);
  if (!ok) return false;
  return team.purse - price >= MIN_PRICE * (SQUAD - team.squad.length - 1);
}

/** Which teams have room for the player up now (worked out once per player, since squads only change at the hammer). */
const roomsFor = (s, p) => s.teams.map((_, t) => roomFor(s, t, p));

// ---------- how the computer's teams behave ----------
// Every auction gives each team its own leanings, and its mood shifts every 30 players, so no two auctions
// (and no two stretches of one auction) play out alike.
const ROLES = ['BAT', 'WK', 'AR', 'BOWL'];
const phaseOf = (s) => (s.round === 2 ? 9 : Math.floor(Math.max(0, s.li) / 30));

/** A computer team's mood just now: how keen it is, how much it chases stars, how often it waits to bid late or jumps the price. */
export function moodOf(s, t) {
  const ph = phaseOf(s);
  return {
    agg: 0.8 + 0.45 * chance(s.seed, 21, t, ph),
    star: 0.75 + 0.6 * chance(s.seed, 23, t),
    lurk: 0.02 + 0.12 * chance(s.seed, 24, t, ph),
    jump: 0.003 + 0.017 * chance(s.seed, 25, t, ph),
  };
}
const roleLean = (s, t, role) => 0.85 + 0.35 * chance(s.seed, 22, t, ROLES.indexOf(role));

/** Some players set the room alight (two teams fall for him), some leave it cold (and a star can go cheap). */
export function heatOf(s, p) {
  const x = chance(s.seed, 31, p, s.round);
  return x < 0.13 ? 'cold' : x < 0.31 ? 'hot' : 'calm';
}
const hotTeams = (s, p) => [Math.floor(chance(s.seed, 32, p, s.round) * TEAMS.length), Math.floor(chance(s.seed, 33, p, s.round) * TEAMS.length)];

const rawValue = (p) => baseOf(p) + RATING[p] * RATING[p] * 1500;
// What the 150 best players would cost at those prices, set against all the money in the room.
const MARKET = (PURSE * TEAMS.length) / PLAYERS.map((_, p) => rawValue(p)).sort((a, b) => b - a).slice(0, 150).reduce((a, b) => a + b, 0);
/** What a player would fetch in an ordinary auction: the yardstick for steals and shocks. */
export const plainValue = (p) => rawValue(p) * MARKET;

/** The teams know the whole list. A player is worth less while plenty of better players of his kind are still to come
 * for the places left, and more when he's one of the last good ones. */
function scarcity(s, p) {
  if (s.round === 2) return 1;
  const ty = typeOf(p);
  const r = RATING[p];
  let ahead = 0;
  for (let i = s.li + 1; i < s.order.length; i++) {
    const q = s.order[i];
    if (typeOf(q) === ty && RATING[q] > r) ahead++;
  }
  let places = 0;
  for (let t = 0; t < s.teams.length; t++) places += Math.max(0, QUOTA[ty] - countsOf(s, t)[ty]);
  const x = ahead / Math.max(1, places);
  // x under 1: he'd make a squad if everyone took the best; over 1: there are enough better players for every place.
  if (x < 0.5) return 1.35 - 0.5 * x;
  if (x < 0.85) return 1.1 - 1.6 * (x - 0.5);
  if (x < 1.1) return 0.54 - 1.8 * (x - 0.85);
  return 0.08; // he'll most likely be left over, and come back cheap at the end
}

/** The most this team will pay for player p (in lakhs), when the computer bids for it. */
export function valueFor(s, t, p) {
  const team = s.teams[t];
  const left = SQUAD - team.squad.length;
  if (!left) return 0;
  const cap = team.purse - MIN_PRICE * (left - 1);
  const P = PLAYERS[p];
  const c = countsOf(s, t);
  const r = RATING[p];
  const mood = moodOf(s, t);
  let v = plainValue(p) * (s.lot && s.lot.p === p ? s.lot.sc : scarcity(s, p));
  const want = { BAT: 4, WK: 2, AR: 3, BOWL: 5 }[P.r];
  v *= c[P.r] < want ? 1.15 : c[P.r] === want ? 0.75 : 0.45;
  if (P.r === 'WK' && c.WK < KEEPERS) v *= 1.15;
  const ty = typeOf(p);
  if (QUOTA[ty] - c[ty] === 1 && ty !== 'un') v *= 0.85; // the last place of its kind: worth thinking about
  v *= mood.agg * roleLean(s, t, P.r) * (1 + (mood.star - 1) * r);
  const heat = heatOf(s, p);
  if (heat === 'cold') v *= 0.45 + 0.3 * chance(s.seed, 34, p, t);
  else if (heat === 'hot' && hotTeams(s, p).includes(t)) v *= 1.5 + 0.7 * chance(s.seed, 35, p, t);
  if (chance(s.seed, 36, p, t, s.round) < 0.05) v *= 1.4 + 0.5 * chance(s.seed, 37, p, t); // a team that just loves him
  const fair = PURSE / SQUAD;
  const perSlot = cap / left;
  v *= Math.min(1.8, Math.max(0.35, perSlot / fair));
  v *= 0.7 + 0.6 * chance(s.seed, 7, t, p, s.round);
  if (s.round === 2) v *= 0.5;
  return Math.max(0, Math.min(cap, Math.floor(v)));
}

/** The talk in the room about the player up now: usually right about who is keen, not always. */
export function buzz(s) {
  const lot = s.lot;
  if (!lot) return null;
  const p = lot.p;
  if (chance(s.seed, 61, p, s.round) < 0.3) return null; // nobody's saying anything
  const bots = TEAMS.map((_, t) => t).filter((t) => humanSeat(s, t) < 0);
  let pick;
  if (chance(s.seed, 62, p, s.round) < 0.65) {
    let best = -1;
    for (const t of bots) if (best < 0 || valueFor(s, t, p) > valueFor(s, best, p)) best = t;
    pick = best;
  } else pick = bots[Math.floor(chance(s.seed, 63, p, s.round) * bots.length)];
  if (pick == null || pick < 0) return null;
  const kind = Math.floor(chance(s.seed, 64, p, s.round) * 4);
  return { t: pick, kind };
}

const nextPrice = (lot) => (lot.lead < 0 ? lot.price : lot.price + increment(lot.price));
const humanSeat = (s, t) => (s.mine[0] === t ? 0 : s.duo && s.mine[1] === t ? 1 : -1);
/** Where the auction is: player li of round 1 or 2, as one number. */
export const spot = (s) => (s.round - 1) * 1000 + s.li;
export const skipping = (s, seat) => s.skip[seat] > spot(s);

function note(s, e) {
  s.ev++;
  s.log.push({ n: s.ev, ...e });
  if (s.log.length > 12) s.log.shift();
}

/** Does this person need to choose (bid or pass) on the player up now? */
export function mustChoose(s, seat, room = null) {
  const lot = s.lot;
  if (s.phase !== 'auction' || !lot || (seat === 1 && !s.duo)) return false;
  const t = s.mine[seat];
  if (t == null || s.auto[seat] || lot.pass[seat] || lot.lead === t || skipping(s, seat)) return false;
  const price = nextPrice(lot);
  if (lot.max[seat] >= price) return false; // their "bid up to" covers it
  return canBuy(s, t, lot.p, price, room);
}

function openLot(s, at) {
  for (;;) {
    let p;
    if (s.round === 1) {
      s.li++;
      if (s.li >= s.order.length) {
        // The players nobody bought come back once, cheaper, for teams that still have places of their kind.
        s.round = 2;
        s.li = -1;
        s.queue = s.unsold.slice();
        continue;
      }
      p = s.order[s.li];
    } else {
      s.li++;
      if (s.li >= s.queue.length) return false;
      p = s.queue[s.li];
    }
    const base = s.round === 2 ? MIN_PRICE : baseOf(p);
    const room = roomsFor(s, p);
    if (!s.teams.some((_, t) => canBuy(s, t, p, base, room))) {
      if (s.round === 1) s.unsold.push(p); // nobody has room for him: he waits for the end
      continue;
    }
    s.lot = { p, base, price: base, lead: -1, pass: [false, false], max: [0, 0], at: at || 0, k: 0, n: 0, wake: 0, who: 0, sc: scarcity(s, p), steps: [] };
    return true;
  }
}

export const STEPS_KEPT = 14;
/** A bid: kind 1 is a late bid as the hammer was coming down, kind 2 a jump of several steps at once. */
function bidFor(s, t, price, kind = 0) {
  const lot = s.lot;
  lot.lead = t;
  lot.price = price;
  lot.k++;
  lot.n++;
  lot.who |= 1 << t;
  lot.steps.push(kind ? [t, price, kind] : [t, price]);
  if (lot.steps.length > STEPS_KEPT) lot.steps.shift();
}

/** The computer's teams (and anyone on auto-bid or with a "bid up to") bid until nobody automatic will go higher.
 * Who bids next is anyone's guess; a keen team may jump the price; and a team lying low comes in only as the hammer
 * is about to fall, after both people have had their say. */
function autoBids(s, room) {
  const lot = s.lot;
  // Squads don't change while a player is up, so each team's mind is made up once for him.
  const vals = s.teams.map((_, t) => valueFor(s, t, lot.p));
  const moods = s.teams.map((_, t) => moodOf(s, t));
  for (let guard = 0; guard < 600; guard++) {
    const price = nextPrice(lot);
    const live = [], lying = [];
    for (let t = 0; t < s.teams.length; t++) {
      if (t === lot.lead) continue;
      const seat = humanSeat(s, t);
      const bot = seat < 0 || s.auto[seat];
      const will = bot ? vals[t] : lot.max[seat];
      if (will < price || !canBuy(s, t, lot.p, price, room)) continue;
      const low = bot && lot.lead >= 0 && !(lot.wake & (1 << t)) && chance(s.seed, 51, lot.p, s.round, t) < moods[t].lurk;
      (low ? lying : live).push({ t, will, bot });
    }
    let pick, kind = 0;
    if (live.length) pick = live[Math.floor(chance(s.seed, 41, lot.p, s.round, lot.n) * live.length)];
    else if (lying.length && ![0, 1].some((seat) => mustChoose(s, seat, room))) {
      pick = lying[Math.floor(chance(s.seed, 44, lot.p, s.round, lot.n) * lying.length)];
      lot.wake |= 1 << pick.t;
      kind = 1;
    } else return;
    let bid = price;
    if (pick.bot && !kind && chance(s.seed, 42, lot.p, s.round, lot.n) < moods[pick.t].jump * (lot.n < 1 ? 6 : 1)) {
      const want = 2 + Math.floor(chance(s.seed, 43, lot.p, s.round, lot.n) * 4);
      let x = price;
      for (let i = 1; i < want && x + increment(x) <= pick.will; i++) x += increment(x);
      if (x > price && canBuy(s, pick.t, lot.p, x, room)) { bid = x; kind = 2; }
    }
    bidFor(s, pick.t, bid, kind);
  }
}

/** A word for how a player went, if it was out of the ordinary. */
function tagFor(s, lot) {
  const v = plainValue(lot.p);
  if (lot.lead < 0) return setOf(lot.p) <= 1 && s.round === 1 ? 'unsold-star' : '';
  const last = lot.steps[lot.steps.length - 1];
  if (last && last[2] === 1) return 'late';
  if (lot.price >= 2.2 * v && lot.price >= 500) return 'shock';
  if (s.round === 1 && v >= 300 && lot.price <= 0.4 * v) return 'steal';
  if (lot.n >= 40) return 'war';
  return '';
}

function buy(s, t, p, price, how, tag = '') {
  const team = s.teams[t];
  team.squad.push(p);
  team.paid.push(price);
  team.purse -= price;
  s.own[p] = t;
  s.recent.push(tag ? { p, t, price, how, tag, r: s.round } : { p, t, price, how, r: s.round });
  if (s.recent.length > 10) s.recent.shift();
  note(s, { kind: 'sold', p, t, price });
}

function hammer(s) {
  const lot = s.lot;
  const tag = tagFor(s, lot);
  // Kept so the screen can still play out the last bids on a player after the hammer.
  s.prev = { round: s.round, li: s.li, p: lot.p, base: lot.base, steps: lot.steps, n: lot.n };
  if (lot.lead >= 0) buy(s, lot.lead, lot.p, lot.price, 'sold', tag);
  else {
    if (s.round === 1) s.unsold.push(lot.p);
    s.recent.push(tag ? { p: lot.p, t: -1, price: 0, how: 'unsold', tag, r: s.round } : { p: lot.p, t: -1, price: 0, how: 'unsold', r: s.round });
    if (s.recent.length > 10) s.recent.shift();
  }
  s.lot = null;
}

/** Hand out the players still needed at the lowest price, best first, so every team has 15. */
function allot(s) {
  for (let guard = 0; guard < 400; guard++) {
    let left = false;
    for (let t = 0; t < s.teams.length; t++) {
      const team = s.teams[t];
      if (team.squad.length >= SQUAD) continue;
      left = true;
      const c = countsOf(s, t);
      // The best player left that this team may take, a keeper first while it's short of keepers.
      const free = (p) => s.own[p] < 0 && c[TYPE[p]] < QUOTA[TYPE[p]];
      let pick = -1;
      if (c.WK < KEEPERS) pick = BY_RATING.find((p) => isKeeper(p) && free(p) && canBuy(s, t, p, MIN_PRICE)) ?? -1;
      if (pick < 0) pick = BY_RATING.find((p) => free(p) && canBuy(s, t, p, MIN_PRICE)) ?? -1;
      if (pick < 0) pick = BY_RATING.find(free) ?? -1;
      if (pick < 0) continue; // nobody of a kind this team may take is left
      buy(s, t, pick, Math.min(MIN_PRICE, team.purse), 'allotted');
    }
    if (!left) return;
  }
}

/** Run the auction forward until a person has to choose, or it's over. */
export function settle(s, at) {
  for (let guard = 0; guard < 2000 && s.phase === 'auction'; guard++) {
    if (!s.lot && !openLot(s, at)) {
      allot(s);
      s.lot = null;
      s.phase = 'done';
      note(s, { kind: 'done' });
      return s;
    }
    const room = roomsFor(s, s.lot.p);
    autoBids(s, room);
    if ([0, 1].some((seat) => mustChoose(s, seat, room))) return s;
    hammer(s);
  }
  return s;
}

/** A friend's time ran out. After AWAY_AFTER in a row the computer bids for them, so the other person isn't kept waiting on every player. */
function goneQuiet(s, seat) {
  const away = s.away || (s.away = [0, 0]);
  away[seat]++;
  if (s.duo && away[seat] >= AWAY_AFTER && !s.auto[seat]) {
    s.auto[seat] = true;
    if (s.lot) s.lot.max[seat] = 0;
    note(s, { kind: 'away', seat });
  }
}

/** A person's move during the auction. Returns false if it isn't allowed now. */
export function auctionMove(s, m, seat) {
  const lot = s.lot;
  const t = s.mine[seat];
  const at = Number(m.at) || 0;
  const away = s.away || (s.away = [0, 0]);
  if (m.idle && m.t !== 'pass') return false;
  switch (m.t) {
    case 'bid': {
      if (!lot || lot.lead === t || s.auto[seat]) return false;
      const price = nextPrice(lot);
      if (!canBuy(s, t, lot.p, price)) return false;
      lot.pass[seat] = false;
      bidFor(s, t, price);
      lot.at = at;
      break;
    }
    case 'max': {
      const v = Math.floor(Number(m.v));
      if (!lot || !Number.isFinite(v) || s.auto[seat] || v < nextPrice(lot) || v > PURSE) return false;
      lot.max[seat] = v;
      lot.pass[seat] = false;
      lot.at = at;
      break;
    }
    case 'pass':
      if (!lot || lot.lead === t || lot.pass[seat] || s.auto[seat]) return false;
      lot.pass[seat] = true;
      lot.max[seat] = 0;
      if (m.idle) goneQuiet(s, seat); // their own clock ran out
      break;
    case 'timeout': {
      // A friend who has gone quiet: once their time is well up, either player may move things on.
      const other = m.seat === 0 || m.seat === 1 ? m.seat : -1;
      if (!lot || other < 0 || m.k !== lot.k || m.p !== lot.p || !lot.at || !at || at - lot.at < CLOCK_MS) return false;
      if (!mustChoose(s, other)) return false;
      lot.pass[other] = true;
      goneQuiet(s, other);
      break;
    }
    case 'skip':
      if (m.off) {
        if (!skipping(s, seat)) return false;
        s.skip[seat] = -1;
      } else {
        if (!lot) return false;
        s.skip[seat] = s.round === 1 ? spot(s) + SKIP_N : 2000;
      }
      break;
    case 'auto':
      if (s.auto[seat] === !!m.on) return false;
      s.auto[seat] = !!m.on;
      if (lot) lot.max[seat] = 0;
      break;
    default:
      return false;
  }
  if (m.t !== 'timeout' && !m.idle) away[seat] = 0; // they're here
  if (lot) lot.k++;
  return settle(s, at);
}

// ---------- matches ----------
const cmp = (a, b, margin, higher) => {
  if (a == null && b == null) return null;
  if (a == null) return 1;
  if (b == null) return 0;
  if (Math.abs(a - b) <= margin) return null;
  return (a > b) === higher ? 0 : 1;
};
const f1 = (x) => (x == null ? '–' : (Math.round(x * 10) / 10).toFixed(1));

/** Batting: average first; if the averages are within 1 run, strike rate decides. */
function judgeBat(A, B) {
  const okA = batOK(A), okB = batOK(B);
  if (!okA || !okB) {
    if (!okA && !okB) return { w: null, how: 'bat', note: 'Neither has enough IPL batting' };
    return { w: okA ? 0 : 1, how: 'bat', note: `${okA ? B.n : A.n} hasn’t batted enough in the IPL` };
  }
  let w = cmp(A.avg, B.avg, 1, true);
  if (w != null) return { w, how: 'bat', note: `Batting average ${f1(A.avg)} v ${f1(B.avg)}` };
  w = cmp(A.sr, B.sr, 1, true);
  if (w != null) return { w, how: 'bat', note: `Averages close (${f1(A.avg)} v ${f1(B.avg)}); strike rate ${f1(A.sr)} v ${f1(B.sr)}` };
  return { w: null, how: 'bat', note: `Level: average ${f1(A.avg)} v ${f1(B.avg)}, strike rate ${f1(A.sr)} v ${f1(B.sr)}` };
}

/** Bowling: bowling average first (lower is better); if within 1 run, bowling strike rate decides. */
function judgeBowl(A, B) {
  const okA = bowlOK(A), okB = bowlOK(B);
  if (!okA || !okB) {
    if (!okA && !okB) return { w: null, how: 'bowl', note: 'Neither has 10 IPL wickets' };
    return { w: okA ? 0 : 1, how: 'bowl', note: `${okA ? B.n : A.n} has fewer than 10 IPL wickets` };
  }
  let w = cmp(A.ba, B.ba, 1, false);
  if (w != null) return { w, how: 'bowl', note: `Bowling average ${f1(A.ba)} v ${f1(B.ba)}` };
  w = cmp(A.bs, B.bs, 0.5, false);
  if (w != null) return { w, how: 'bowl', note: `Averages close (${f1(A.ba)} v ${f1(B.ba)}); strike rate ${f1(A.bs)} v ${f1(B.bs)}` };
  return { w: null, how: 'bowl', note: `Level: bowling average ${f1(A.ba)} v ${f1(B.ba)}, strike rate ${f1(A.bs)} v ${f1(B.bs)}` };
}

/** Two keepers: catches a match first; if within 0.02, batting average. */
function judgeKeep(A, B) {
  const ca = catchRate(A), cb = catchRate(B);
  let w = cmp(ca, cb, 0.02, true);
  if (w != null) return { w, how: 'keep', note: `Catches a match ${ca.toFixed(2)} v ${cb.toFixed(2)}` };
  const okA = batOK(A), okB = batOK(B);
  w = cmp(okA ? A.avg : null, okB ? B.avg : null, 1, true);
  if (w != null) return { w, how: 'keep', note: `Catches close (${ca.toFixed(2)} v ${cb.toFixed(2)}); batting average ${f1(A.avg)} v ${f1(B.avg)}` };
  return { w: null, how: 'keep', note: `Level: catches ${ca.toFixed(2)} v ${cb.toFixed(2)}, average ${f1(A.avg)} v ${f1(B.avg)}` };
}

/** Two all-rounders: four numbers (batting average and strike rate, bowling average and strike rate); most wins. */
function judgeAll(A, B) {
  const pts = [0, 0];
  const add = (w) => { if (w != null) pts[w]++; };
  const ba = batOK(A), bb = batOK(B), wa = bowlOK(A), wb = bowlOK(B);
  add(cmp(ba ? A.avg : null, bb ? B.avg : null, 1, true));
  add(cmp(ba ? A.sr : null, bb ? B.sr : null, 1, true));
  add(cmp(wa ? A.ba : null, wb ? B.ba : null, 1, false));
  add(cmp(wa ? A.bs : null, wb ? B.bs : null, 0.5, false));
  const w = pts[0] === pts[1] ? null : pts[0] > pts[1] ? 0 : 1;
  return { w, how: 'all', note: `${pts[0]}–${pts[1]} on batting average and strike rate, bowling average and strike rate` };
}

// ---------- version 2 of the rules ----------
// A series keeps the rules it started with. Version 2 began at RULES_V2_AT; a series that started before then (by the
// time on the move that started it) keeps version 1, so a game already under way reads the same after an update.
export const RULES_V2_AT = Date.UTC(2026, 11, 27, 9, 20); // just after these rules went live
export const rulesAt = (at) => (at > 1.5e12 && at < RULES_V2_AT ? 1 : 2);

const f2 = (x) => (x == null ? '–' : (Math.round(x * 100) / 100).toFixed(2));
const tallyOf = (results) => {
  const pts = [0, 0];
  for (const w of results) if (w != null) pts[w]++;
  return pts;
};
const winnerOf = (pts) => (pts[0] === pts[1] ? null : pts[0] > pts[1] ? 0 : 1);
// "Almost the same": differences this small don't count.
const NEAR = { sr: 3, avg: 1.5, ec: 0.15, bs: 1, ba: 1, ct: 0.03 };
// The big-match edge: a Marquee player's numbers count as 4% better, a Set A player's 2% better (a higher strike rate,
// a lower economy, and so on). Enough to win a close call, not enough to beat a clearly better player.
export const EDGE = { M: 1.04, A: 1.02 };
const edgeOf = (P, on) => (on && EDGE[P.s]) || 1;
const up = (k, x) => (x == null ? null : x * k); // higher is better
const dn = (k, x) => (x == null ? null : x / k); // lower is better

/** Batting: strike rate and average; if they come out even (close, or one each), the higher highest score. */
function judgeBat2(A, B, on = true) {
  const kA = edgeOf(A, on), kB = edgeOf(B, on);
  const okA = batOK(A), okB = batOK(B);
  if (!okA || !okB) {
    if (!okA && !okB) return { w: null, how: 'bat', note: 'Neither has enough IPL batting' };
    return { w: okA ? 0 : 1, how: 'bat', note: `${okA ? B.n : A.n} hasn’t batted enough in the IPL` };
  }
  const sr = cmp(up(kA, A.sr), up(kB, B.sr), NEAR.sr, true);
  const avg = cmp(up(kA, A.avg), up(kB, B.avg), NEAR.avg, true);
  const nums = `strike rate ${f1(A.sr)} v ${f1(B.sr)}, average ${f1(A.avg)} v ${f1(B.avg)}`;
  const w = winnerOf(tallyOf([sr, avg]));
  if (w != null) return { w, how: 'bat', note: `Strike rate ${f1(A.sr)} v ${f1(B.sr)}, average ${f1(A.avg)} v ${f1(B.avg)}` };
  const hs = cmp(up(kA, A.hs), up(kB, B.hs), 0, true);
  const why = sr == null && avg == null ? 'Strike rate and average close' : 'One each on strike rate and average';
  if (hs != null) return { w: hs, how: 'bat', note: `${why} (${nums}); highest score ${A.hs} v ${B.hs}` };
  return { w: null, how: 'bat', note: `Level: ${nums}, highest score ${A.hs} v ${B.hs}` };
}

/** Bowling: economy, strike rate and average (lower is better); better on more of the three wins, else economy. */
function judgeBowl2(A, B, on = true) {
  const kA = edgeOf(A, on), kB = edgeOf(B, on);
  const okA = bowlOK(A), okB = bowlOK(B);
  if (!okA || !okB) {
    if (!okA && !okB) return { w: null, how: 'bowl', note: 'Neither has 10 IPL wickets' };
    return { w: okA ? 0 : 1, how: 'bowl', note: `${okA ? B.n : A.n} has fewer than 10 IPL wickets` };
  }
  const pts = tallyOf([
    cmp(dn(kA, A.ec), dn(kB, B.ec), NEAR.ec, false),
    cmp(dn(kA, A.bs), dn(kB, B.bs), NEAR.bs, false),
    cmp(dn(kA, A.ba), dn(kB, B.ba), NEAR.ba, false),
  ]);
  const nums = `economy ${f2(A.ec)} v ${f2(B.ec)}, strike rate ${f1(A.bs)} v ${f1(B.bs)}, average ${f1(A.ba)} v ${f1(B.ba)}`;
  const w = winnerOf(pts);
  if (w != null) return { w, how: 'bowl', note: `${Math.max(...pts)}–${Math.min(...pts)}: ${nums}` };
  const ec = cmp(dn(kA, A.ec), dn(kB, B.ec), 0, false);
  if (ec != null) return { w: ec, how: 'bowl', note: `Even, so economy decides: ${nums}` };
  return { w: null, how: 'bowl', note: `Level: ${nums}` };
}

/** Two keepers: catches a match, batting strike rate and batting average; most wins, else the higher highest score. */
function judgeKeep2(A, B, on = true) {
  const kA = edgeOf(A, on), kB = edgeOf(B, on);
  const ca = catchRate(A), cb = catchRate(B);
  const okA = batOK(A), okB = batOK(B);
  const pts = tallyOf([
    cmp(up(kA, ca), up(kB, cb), NEAR.ct, true),
    cmp(okA ? up(kA, A.sr) : null, okB ? up(kB, B.sr) : null, NEAR.sr, true),
    cmp(okA ? up(kA, A.avg) : null, okB ? up(kB, B.avg) : null, NEAR.avg, true),
  ]);
  const nums = `catches ${ca.toFixed(2)} v ${cb.toFixed(2)} a match, strike rate ${f1(okA ? A.sr : null)} v ${f1(okB ? B.sr : null)}, average ${f1(okA ? A.avg : null)} v ${f1(okB ? B.avg : null)}`;
  const w = winnerOf(pts);
  if (w != null) return { w, how: 'keep', note: `${Math.max(...pts)}–${Math.min(...pts)}: ${nums}` };
  const hs = cmp(okA ? up(kA, A.hs) : null, okB ? up(kB, B.hs) : null, 0, true);
  if (hs != null) return { w: hs, how: 'keep', note: `Even (${nums}); highest score ${A.hs} v ${B.hs}` };
  return { w: null, how: 'keep', note: `Level: ${nums}` };
}

/** Two all-rounders: a batting contest and a bowling contest. Win both (or one, with the other level) to win; one each
 * goes to whoever is better on more of the five numbers (strike rate, average; economy, bowling strike rate, average). */
function judgeAll2(A, B, on = true) {
  const kA = edgeOf(A, on), kB = edgeOf(B, on);
  const bat = judgeBat2(A, B, on), bowl = judgeBowl2(A, B, on);
  const ba = batOK(A), bb = batOK(B), wa = bowlOK(A), wb = bowlOK(B);
  const nums = `batting: strike rate ${f1(ba ? A.sr : null)} v ${f1(bb ? B.sr : null)}, average ${f1(ba ? A.avg : null)} v ${f1(bb ? B.avg : null)}; `
    + `bowling: economy ${f2(wa ? A.ec : null)} v ${f2(wb ? B.ec : null)}, strike rate ${f1(wa ? A.bs : null)} v ${f1(wb ? B.bs : null)}, average ${f1(wa ? A.ba : null)} v ${f1(wb ? B.ba : null)}`;
  if (bat.w != null && bat.w === bowl.w) return { w: bat.w, how: 'all', note: `Better batting and bowling (${nums})` };
  if (bat.w == null && bowl.w == null) return { w: null, how: 'all', note: `Level on batting and bowling (${nums})` };
  if (bat.w == null || bowl.w == null) {
    return { w: bat.w == null ? bowl.w : bat.w, how: 'all', note: `${bat.w == null ? 'Better bowling, batting level' : 'Better batting, bowling level'} (${nums})` };
  }
  const pts = tallyOf([
    cmp(ba ? up(kA, A.sr) : null, bb ? up(kB, B.sr) : null, NEAR.sr, true),
    cmp(ba ? up(kA, A.avg) : null, bb ? up(kB, B.avg) : null, NEAR.avg, true),
    cmp(wa ? dn(kA, A.ec) : null, wb ? dn(kB, B.ec) : null, NEAR.ec, false),
    cmp(wa ? dn(kA, A.bs) : null, wb ? dn(kB, B.bs) : null, NEAR.bs, false),
    cmp(wa ? dn(kA, A.ba) : null, wb ? dn(kB, B.ba) : null, NEAR.ba, false),
  ]);
  const w = winnerOf(pts);
  const split = `Batting to ${bat.w === 0 ? A.n : B.n}, bowling to ${bowl.w === 0 ? A.n : B.n}`;
  return { w, how: 'all', note: `${split}; ${w == null ? 'level' : `${Math.max(...pts)}–${Math.min(...pts)}`} on the five numbers (${nums})` };
}

/** A version 2 contest with the big-match edge; says so when the edge changed the outcome. */
function withEdge(fn, A, B) {
  const r = fn(A, B, true);
  const kA = edgeOf(A, true), kB = edgeOf(B, true);
  if (kA === kB) return r;
  const plain = fn(A, B, false);
  if (plain.w === r.w) return r;
  const star = kA > kB ? A : B;
  return { ...r, edge: true, note: `${r.note} · ${star.n}’s big-match edge (${star.s === 'M' ? 'Marquee' : 'Set A'}) makes the difference` };
}

/** Who wins position `pos` (0–10): the role rule if both play the same role, else batting for 1–7 and bowling for 8–11.
 * `v` is the version of the rules the series plays under. */
export function judge(a, b, pos, v = 2) {
  const A = PLAYERS[a], B = PLAYERS[b];
  const [bat, bowl, keep, all] = v === 1
    ? [judgeBat, judgeBowl, judgeKeep, judgeAll]
    : [judgeBat2, judgeBowl2, judgeKeep2, judgeAll2].map((fn) => (X, Y) => withEdge(fn, X, Y));
  if (A.r === B.r) {
    if (A.r === 'BAT') return bat(A, B);
    if (A.r === 'BOWL') return bowl(A, B);
    if (A.r === 'WK') return keep(A, B);
    return all(A, B);
  }
  return pos < 7 ? bat(A, B) : bowl(A, B);
}

/** Is this a playing XI the rules allow, from this squad? */
export function okXI(squad, xi) {
  if (!Array.isArray(xi) || xi.length !== 11 || new Set(xi).size !== 11) return false;
  if (!xi.every((p) => Number.isInteger(p) && squad.includes(p))) return false;
  if (xi.filter((p) => typeOf(p) === 'os').length > XI_OVERSEAS) return false;
  return xi.some(isKeeper);
}

/** The three best strike rates in an XI (batters with enough innings), averaged: the Super Over. */
export function superOver(xi) {
  const srs = xi.map((p) => PLAYERS[p]).filter(batOK).map((P) => P.sr).sort((x, y) => y - x).slice(0, 3);
  return srs.length ? srs.reduce((x, y) => x + y, 0) / srs.length : 0;
}

/** Play a match: position against position. */
export function playMatch(xa, xb, toss, v = 2) {
  const rows = xa.map((a, i) => ({ a, b: xb[i], ...judge(a, xb[i], i, v) }));
  const won = [0, 1].map((w) => rows.filter((r) => r.w === w).length);
  let winner = won[0] === won[1] ? null : won[0] > won[1] ? 0 : 1;
  let so = null;
  if (winner == null && v !== 1) {
    // Level on positions: the side with more Marquee and Set A players wins; if that's level too, more Marquee players.
    const stars = [xa, xb].map((xi) => xi.filter((p) => EDGE[PLAYERS[p].s]).length);
    const marquee = [xa, xb].map((xi) => xi.filter((p) => PLAYERS[p].s === 'M').length);
    const by = stars[0] !== stars[1] ? stars : marquee[0] !== marquee[1] ? marquee : null;
    if (by) return { rows, won, winner: by[0] > by[1] ? 0 : 1, so: null, stars, marquee, starsBy: by === stars ? 'stars' : 'marquee' };
  }
  if (winner == null) {
    so = [superOver(xa), superOver(xb)];
    winner = Math.abs(so[0] - so[1]) < 0.005 ? toss : so[0] > so[1] ? 0 : 1;
  }
  return { rows, won, winner, so };
}

/** The computer's playing XI: a keeper, its best batters for 1–7 and best bowlers for 8–11, at most 4 from overseas. */
export function bestXI(squad, avoid = [], v = 2) {
  const BAT_SCORE = v === 1 ? BAT_V1 : BAT_SCORE2, BOWL_SCORE = v === 1 ? BOWL_V1 : BOWL_SCORE2;
  const pool = squad.filter((p) => !avoid.includes(p));
  const os = (xi) => xi.filter((p) => typeOf(p) === 'os').length;
  const can = (xi, p) => !xi.includes(p) && (typeOf(p) !== 'os' || os(xi) < XI_OVERSEAS);
  const keepers = pool.filter(isKeeper).sort((x, y) => STRENGTH[y] - STRENGTH[x]);
  const top = [];
  const tail = [];
  if (keepers.length) top.push(keepers[0]);
  const bowlers = pool.filter((p) => PLAYERS[p].r === 'BOWL' || PLAYERS[p].r === 'AR').sort((x, y) => BOWL_SCORE[y] - BOWL_SCORE[x]);
  for (const p of bowlers) if (tail.length < 4 && can([...top, ...tail], p)) tail.push(p);
  const batters = pool.filter((p) => !tail.includes(p)).sort((x, y) => BAT_SCORE[y] - BAT_SCORE[x]);
  for (const p of batters) if (top.length < 7 && can([...top, ...tail], p)) top.push(p);
  for (const p of pool) if (top.length + tail.length < 11 && can([...top, ...tail], p)) (top.length < 7 ? top : tail).push(p);
  const order = [...top.slice(1).sort((x, y) => BAT_SCORE[y] - BAT_SCORE[x])];
  order.splice(Math.min(4, order.length), 0, top[0]); // the keeper bats at 5
  const xi = [...order, ...tail].slice(0, 11);
  return xi;
}

/** The computer's XI for the next match, worked out against the XI it last faced. It looks at its best XI, that XI
 * without each of its players in turn, and with neighbours in the order swapped; usually it takes the one that does
 * best, but now and then one of the next best, so it can't be read. */
export function counterXI(squad, theirs, seed, no, v = 2) {
  const base = bestXI(squad, [], v);
  const tries = [base];
  for (const p of base) tries.push(bestXI(squad, [p], v));
  for (let i = 0; i < 10; i++) {
    const xi = base.slice();
    [xi[i], xi[i + 1]] = [xi[i + 1], xi[i]];
    tries.push(xi);
  }
  const seen = new Set();
  const scored = [];
  tries.forEach((xi, i) => {
    const key = xi.join('.');
    if (seen.has(key) || !okXI(squad, xi)) return;
    seen.add(key);
    const r = playMatch(theirs, xi, 1, v);
    scored.push({ xi, v: r.won[1] - r.won[0], tie: chance(seed, 97, no, i) });
  });
  scored.sort((a, b) => b.v - a.v || b.tie - a.tie);
  const pick = chance(seed, 96, no) < 0.55 ? 0 : Math.floor(chance(seed, 95, no) * Math.min(4, scored.length));
  return scored[pick].xi;
}

/** The one change after seeing the other XI that wins the most positions (no change if none helps). */
export function bestChange(squad, mine, theirs, toss, mySide, v = 2) {
  const score = (xi) => {
    const r = mySide === 0 ? playMatch(xi, theirs, toss, v) : playMatch(theirs, xi, toss, v);
    return r.won[mySide] - r.won[1 - mySide];
  };
  let best = { out: -1, in: -1, v: score(mine) };
  const bench = squad.filter((p) => !mine.includes(p));
  for (let pos = 0; pos < 11; pos++) {
    for (const p of bench) {
      const xi = mine.slice();
      xi[pos] = p;
      if (!okXI(squad, xi)) continue;
      const v = score(xi);
      if (v > best.v) best = { out: pos, in: p, v };
    }
  }
  return best;
}
