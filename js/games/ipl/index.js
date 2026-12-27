import { h, svg } from '../../ui.js';
import { PLAYERS, STATS_SOURCE } from './players.js';
import {
  TEAMS, SETS, ROLE_NAME, SQUAD, QUOTA, XI_OVERSEAS, SERIES_WINS, CLOCK_MS, SKIP_N, AWAY_AFTER,
  typeOf, isKeeper, setOf, increment, money, catchRate, batOK, bowlOK,
  newAuction, settle, auctionMove, mustChoose, canBuy, chance, skipping, buzz,
  okXI, playMatch, bestXI, bestChange, counterXI, judge, rulesAt, EDGE,
} from './engine.js';
import { LEAGUE_MIN, STAGE_NAME, makeFixtures, newTable, standings, nextFixture, record, finish, finishWords, ordinal } from './league.js';

// IPL Auction: ten franchises bid for 200 real players (the computer runs the teams nobody plays),
// then the two sides play a best-of-5 series decided by the players' real IPL numbers.

const TEAM_INDEX = Object.fromEntries(TEAMS.map((t, i) => [t.id, i]));
const ROLE_SHORT = { BAT: 'BAT', WK: 'WK', AR: 'AR', BOWL: 'BOWL' };

// A playing XI travels hidden, so it isn't shown on screen before the toss.
const hideXI = (xi) => btoa(xi.join('.')).split('').reverse().join('');
function showXI(x) {
  try {
    const xi = atob(String(x).split('').reverse().join('')).split('.').map(Number);
    return xi.every(Number.isInteger) ? xi : null;
  } catch {
    return null;
  }
}

const squadOf = (s, t) => s.teams[t].squad;

// The match being played lives in the series, or in the league when the players chose a league.
const box = (s) => s.league || s.series;
// The version of the match rules a series or league plays under (see rulesAt in engine.js): set when it starts, kept to the end.
const rulesOf = (s) => (box(s) && box(s).v) || 2;
/** The team on side k of the match being played: a league match names its two teams; a series is mine[0] v mine[1]. */
const teamOn = (s, k) => { const g = box(s) && box(s).g; return g && g.teams ? g.teams[k] : s.mine[k]; };
/** Whether a person (not the computer) picks for side k: side 0 is always seat 0's team, side 1 the friend's. */
const humanSide = (s, teams, k) => (k === 0 ? teams[0] === s.mine[0] : !!s.duo && teams[1] === s.mine[1]);
const human = (s, k) => humanSide(s, [teamOn(s, 0), teamOn(s, 1)], k);

function startSeries(s, at) {
  s.phase = 'series';
  s.series = { wins: [0, 0], no: 0, history: [], g: null, v: rulesAt(at) };
  newMatch(s);
}

function newMatch(s) {
  const se = s.series;
  const before = se.g;
  se.no++;
  se.g = { phase: 'pick', xi: [null, null], ch: [null, null], toss: chance(s.seed, 99, se.no) < 0.5 ? 0 : 1, res: null };
  if (!s.duo) {
    // The computer learns: after the first match it picks its XI against the one you last played.
    const squad = squadOf(s, s.mine[1]);
    se.g.xi[1] = before && before.final ? counterXI(squad, before.final[0], s.seed, se.no, se.v) : bestXI(squad, [], se.v);
  }
}

function afterAuction(s, at) {
  if (s.phase !== 'done') return;
  if (s.duo) startSeries(s, at);
  else s.phase = 'rival';
}

// ----- the league (see league.js) -----

/** A league match's two teams on their sides: seat 0's team on side 0, the friend's on side 1, so a seat's side is its number. */
const arrange = (s, a, b) => (b === s.mine[0] || (s.duo && a === s.mine[1]) ? [b, a] : [a, b]);
const hasHuman = (s, f) => [f.a, f.b].some((t) => t === s.mine[0] || (s.duo && t === s.mine[1]));

/** Starting a league instead of the series: on your own once the auction is over, with a friend before match 1 begins. */
function leagueMove(s, m, by, at) {
  if (by !== 0 || !Array.isArray(m.teams)) return null;
  if (s.phase === 'series') {
    const se = s.series;
    if (!s.duo || se.no !== 1 || se.history.length || !se.g || se.g.phase !== 'pick' || se.g.xi[0] || se.g.xi[1]) return null;
  }
  const teams = [...new Set(m.teams)];
  if (teams.length !== m.teams.length || teams.length < LEAGUE_MIN || teams.length > TEAMS.length) return null;
  if (!teams.every((t) => Number.isInteger(t) && TEAMS[t])) return null;
  if (!teams.includes(s.mine[0]) || (s.duo && !teams.includes(s.mine[1]))) return null;
  startLeague(s, teams.sort((a, b) => a - b), at);
  return s;
}

function startLeague(s, teams, at) {
  s.phase = 'league';
  s.series = null;
  s.league = {
    v: rulesAt(at), teams, fx: makeFixtures(teams, s.seed), i: 0, no: 0, tab: newTable(teams),
    res: [], last: {}, stage: 'league', po: [], top: null, champ: null, g: null,
  };
  leagueNext(s);
}

/** A computer team's XI against another computer team: its best, now and then resting a player for variety. */
function cpuXI(s, t, salt) {
  const L = s.league;
  const squad = squadOf(s, t);
  const base = bestXI(squad, [], L.v);
  if (chance(s.seed, 171, salt, t) >= 0.4) return base;
  const xi = bestXI(squad, [base[Math.floor(chance(s.seed, 172, salt, t) * base.length)]], L.v);
  return okXI(squad, xi) ? xi : base;
}

/** Plays the matches between computer teams up to the next one a player is in, or to the end of the season. */
function leagueNext(s) {
  const L = s.league;
  L.g = null;
  for (let guard = 0; guard < 200; guard++) {
    const f = nextFixture(L);
    if (!f) { s.phase = 'over'; return; }
    if (hasHuman(s, f)) { startLeagueMatch(s, f); return; }
    const salt = 300 + L.res.length;
    const xa = cpuXI(s, f.a, salt), xb = cpuXI(s, f.b, salt);
    const res = playMatch(xa, xb, chance(s.seed, 173, salt) < 0.5 ? 0 : 1, L.v);
    L.last[f.a] = xa;
    L.last[f.b] = xb;
    record(L, f.k, [f.a, f.b], res, s.seed);
  }
}

function startLeagueMatch(s, f) {
  const L = s.league;
  L.no++;
  const teams = arrange(s, f.a, f.b);
  const g = { phase: 'pick', k: f.k, teams, xi: [null, null], ch: [null, null], toss: chance(s.seed, 199, L.no) < 0.5 ? 0 : 1, res: null };
  for (const k of [0, 1]) {
    if (humanSide(s, teams, k)) continue;
    // As in a series, the computer picks its XI to beat the one its opponent played last.
    const squad = squadOf(s, teams[k]);
    const last = L.last[teams[1 - k]];
    g.xi[k] = last ? counterXI(squad, last, s.seed, 500 + L.no, L.v) : bestXI(squad, [], L.v);
  }
  L.g = g;
}

function leagueFinish(s) {
  const L = s.league;
  const g = L.g;
  const final = [0, 1].map((k) => {
    const xi = g.xi[k].slice();
    const c = g.ch[k];
    if (c && c.out >= 0) xi[c.out] = c.in;
    return xi;
  });
  g.final = final;
  g.res = playMatch(final[0], final[1], g.toss, L.v);
  g.phase = 'result';
  g.teams.forEach((t, k) => { L.last[t] = final[k]; });
  record(L, g.k, g.teams, g.res, s.seed);
  const seats = [0, 1].filter((k) => humanSide(s, g.teams, k));
  s.ev++;
  s.log.push({ n: s.ev, kind: 'match', winner: seats.includes(g.res.winner) ? g.res.winner : -1, seats });
  if (s.log.length > 12) s.log.shift();
  if (L.stage === 'done') s.phase = 'over';
}

function finishMatch(s) {
  const se = s.series;
  const g = se.g;
  const final = [0, 1].map((seat) => {
    const xi = g.xi[seat].slice();
    const c = g.ch[seat];
    if (c && c.out >= 0) xi[c.out] = c.in;
    return xi;
  });
  g.final = final;
  se.last = final; // the next match's XI starts from these
  g.res = playMatch(final[0], final[1], g.toss, se.v);
  g.phase = 'result';
  se.wins[g.res.winner]++;
  se.history.push({ no: se.no, won: g.res.won, winner: g.res.winner, so: !!g.res.so, ...(g.res.starsBy ? { stars: true } : {}) });
  s.ev++;
  s.log.push({ n: s.ev, kind: 'match', winner: g.res.winner });
  if (s.log.length > 12) s.log.shift();
  if (se.wins[g.res.winner] >= SERIES_WINS) s.phase = 'over';
}

function seriesMove(s, m, seat) {
  const se = box(s);
  const g = se && se.g;
  if (!g) return null;
  const league = !!s.league;
  if (league && (m.t === 'xi' || m.t === 'swap') && !human(s, seat)) return null; // not this player's match
  const squad = squadOf(s, teamOn(s, seat));
  if (m.t === 'xi') {
    if (g.phase !== 'pick' || g.xi[seat]) return null;
    const xi = showXI(m.x);
    if (!xi || !okXI(squad, xi)) return null;
    g.xi[seat] = xi;
    if (g.xi[0] && g.xi[1]) {
      g.phase = 'change';
      if (league) {
        for (const k of [0, 1]) {
          if (human(s, k)) continue;
          const c = chance(s.seed, 194, se.no, k) < 0.35 ? { out: -1, in: -1 } : bestChange(squadOf(s, teamOn(s, k)), g.xi[k], g.xi[1 - k], g.toss, k, se.v);
          g.ch[k] = { out: c.out, in: c.in };
        }
      } else if (!s.duo) {
        // The computer usually makes the change that helps it most, but a third of the time it keeps faith with its XI.
        const c = chance(s.seed, 94, s.series.no) < 0.35 ? { out: -1, in: -1 } : bestChange(squadOf(s, s.mine[1]), g.xi[1], g.xi[0], g.toss, 1, se.v);
        g.ch[1] = { out: c.out, in: c.in };
      }
    }
    return s;
  }
  if (m.t === 'swap') {
    if (g.phase !== 'change' || g.ch[seat]) return null;
    const out = Number.isInteger(m.out) ? m.out : -1;
    if (out >= 0) {
      if (out > 10 || !Number.isInteger(m.in) || g.xi[seat].includes(m.in)) return null;
      const xi = g.xi[seat].slice();
      xi[out] = m.in;
      if (!okXI(squad, xi)) return null;
      g.ch[seat] = { out, in: m.in };
    } else g.ch[seat] = { out: -1, in: -1 };
    if (g.ch[0] && g.ch[1]) (league ? leagueFinish : finishMatch)(s);
    return s;
  }
  if (m.t === 'next') {
    if (g.phase !== 'result' || s.phase !== (league ? 'league' : 'series')) return null;
    if (league) leagueNext(s);
    else newMatch(s);
    return s;
  }
  return null;
}

function freshState(seed, duo, mine, resets) {
  const s = newAuction(seed, duo, mine);
  s.resets = resets;
  return s;
}

const OPTIONS = [
  {
    key: 'mode', label: 'Who’s playing', default: 'duo',
    choices: [
      { v: 'duo', label: 'Two friends', note: 'The computer runs the other 8 teams' },
      { v: 'solo', label: 'Just me', note: 'Against 9 computer teams' },
    ],
  },
  {
    key: 'team', label: 'Your team', default: 'CSK',
    choices: TEAMS.map((t) => ({ v: t.id, label: t.id, note: t.name })),
    help: 'With a friend, they pick their own team when they join.',
  },
];

export default {
  id: 'ipl',
  name: 'IPL Auction',
  icon: '🏏',
  type: 'Auction · 1 or 2 players',
  blurb: 'Build a squad from 200 real IPL players with ₹50 crore, then beat your friend on real batting and bowling numbers.',
  roundWord: 'Season',
  // apply never changes the state when it refuses a move (checked by tests), so rooms.js needn't copy it for every move.
  inPlace: true,
  againLabel: 'New season',
  options: OPTIONS,
  rules: [
    'Ten teams bid for 200 players: you and your friend each run a team, and the computer runs the other 8 (on your own, all 9). Every team has ₹50 crore.',
    'The 200 players come up in a random order, new every auction. Each has a base price by set: Marquee legends ₹2 crore, Set A (the best, then and now) ₹1 crore, Set B ₹50 lakh, Set C ₹30 lakh, Set D and the uncapped players ₹20 lakh.',
    'The computer’s teams have moods that change as the auction goes on. Some players start a bidding war, some leave the room cold and go cheap, a team may jump the price, and a team lying low can come in just as the hammer falls. The talk in the room is usually right about who is keen, but not always.',
    'Each team buys exactly 15: 5 from overseas, 2 uncapped Indians and 8 capped Indians, with at least 2 wicket-keepers. Players nobody buys come back at the end for ₹20 lakh, and any places still empty are filled at ₹20 lakh.',
    `Bid, pass, or set "bid up to" a price and the bidding is done for you. "Skip ${SKIP_N} players" passes on the next ${SKIP_N}, and "Auto-bid" lets the computer bid for your team, which finishes the auction fast. With a friend, you have ${CLOCK_MS / 1000} seconds to choose; if your time runs out ${AWAY_AFTER === 2 ? 'twice' : `${AWAY_AFTER} times`} in a row, the computer bids for you until you’re back.`,
    'Then a best-of-5 series between your two teams (on your own, against a computer team you choose). Or play a league: pick 4 to 10 teams, and each plays every other twice, with 2 points for a win. The table is sorted on points, then net positions (positions won minus lost). The top four go to IPL-style playoffs: 1st v 2nd in Qualifier 1, whose winner goes to the final and whose loser gets a second chance; 3rd v 4th in the Eliminator, whose loser is out; the Eliminator’s winner v Qualifier 1’s loser in Qualifier 2; then the Final for the cup. With a friend, the series starts by itself and the host can switch to a league before match 1 begins.',
    'In every match, each side picks a playing XI in batting order 1 to 11 (at most 4 overseas, at least 1 keeper), kept secret until the toss. Drag players by the dots to set the order, or use the arrows. Your last XI is filled in for the next match.',
    'At the toss both XIs are shown, and each side may change one player, still in secret. On your own, the computer studies the XI you played last time and picks its next XI to beat it, so keep it guessing.',
    'Position 1 plays position 1, and so on. Two batters: strike rate and batting average; if they come out even (both almost the same, or one each), the higher highest score wins. Two bowlers: economy, bowling strike rate and bowling average; better on more of the three wins, and if even, the better economy.',
    'Two keepers: catches a match, batting strike rate and batting average; better on more of the three wins, and if even, the higher highest score. Two all-rounders: a batting contest and a bowling contest, as above; win both, or one with the other level. One each goes to whoever is better on more of the five numbers. Different roles: batting for positions 1–7, bowling for 8–11.',
    '“Almost the same” means within 3 for strike rate, 1.5 for batting average, 0.15 for economy, 1 for bowling strike rate and average, and 0.03 catches a match.',
    'Big-match edge: Marquee players’ numbers count as 4% better and Set A players’ as 2% better (★ in the XI), enough to win a close call but not to beat a clearly better player.',
    'The side that wins more of the 11 positions wins the match. If that’s level, the side with more Marquee and Set A players in its XI wins, then the one with more Marquee players; if still level, a Super Over, won by the side whose three best strike rates are higher.',
    'All numbers are real IPL career stats (2008–2026). Batting counts after 10 innings and 100 runs, bowling after 10 wickets. "Start over" begins a fresh auction at any time.',
  ],

  init(rng, first, opts = {}, prev = null) {
    const seed = Math.floor(rng() * 2 ** 31);
    const duo = opts.mode !== 'solo';
    const team = TEAM_INDEX[opts.team] ?? 0;
    const s = freshState(seed, duo, [team, null], 0);
    if (duo && prev && Number.isInteger(prev.mine?.[1])) s.lastTeam = prev.mine[1]; // shown in the team picker
    if (!duo) settle(s, 0);
    return s;
  },

  apply(s, m, by) {
    if (!m || typeof m.t !== 'string' || (by !== 0 && by !== 1) || (by === 1 && !s.duo)) return null;
    const at = Number(m.at) || 0;
    if (m.t === 'reset') {
      if (s.phase === 'teams') return null;
      const seed = Math.floor(chance(s.seed, 1234, s.resets + 1) * 2 ** 31);
      const next = freshState(seed, s.duo, [s.mine[0], s.duo ? s.mine[1] : null], s.resets + 1);
      next.phase = 'auction';
      return settle(next, at);
    }
    if (s.phase === 'teams') {
      if (m.t !== 'team' || by !== 1 || !Number.isInteger(m.i) || !TEAMS[m.i] || m.i === s.mine[0]) return null;
      s.mine[1] = m.i;
      s.phase = 'auction';
      return settle(s, at);
    }
    if (s.phase === 'auction') {
      const r = auctionMove(s, m, by);
      if (!r) return null;
      afterAuction(s, at);
      return s;
    }
    if (s.phase === 'rival') {
      if (m.t === 'league') return leagueMove(s, m, by, at);
      if (m.t !== 'rival' || by !== 0 || !Number.isInteger(m.i) || !TEAMS[m.i] || m.i === s.mine[0]) return null;
      s.mine[1] = m.i;
      startSeries(s, at);
      return s;
    }
    if (s.phase === 'series') return m.t === 'league' ? leagueMove(s, m, by, at) : seriesMove(s, m, by);
    if (s.phase === 'league') return seriesMove(s, m, by);
    return null;
  },

  status(s) {
    if (s.phase !== 'over') return { over: false, winner: null, turn: null };
    if (s.league) {
      // On your own you win by lifting the cup; with a friend, whoever's team finished higher wins.
      const L = s.league;
      if (!s.duo) return { over: true, winner: L.champ === s.mine[0] ? 0 : null, turn: null };
      const f = [0, 1].map((x) => finish(L, s.mine[x], s.seed));
      return { over: true, winner: f[0] < f[1] ? 0 : 1, turn: null };
    }
    const w = s.series.wins[0] >= SERIES_WINS ? 0 : 1;
    return { over: true, winner: s.duo || w === 0 ? w : null, turn: null };
  },

  cheer(a, b, seat) {
    const t = b.mine[seat];
    const news = b.log.filter((e) => e.n > a.ev);
    // A league match only cheers or groans for the players in it.
    const mine = (e) => e.kind === 'match' && (!e.seats || e.seats.includes(seat));
    if (news.some((e) => mine(e) && e.winner === seat)) return 'great';
    if (news.some((e) => mine(e) && e.winner !== seat)) return 'miss';
    if (news.some((e) => e.kind === 'sold' && e.t === t)) return 'nice';
    return null;
  },

  score(s) {
    return [0, 1].map((seat) => {
      const t = s.mine[seat];
      if (t == null) return null;
      if (s.league) {
        const L = s.league;
        if (L.champ === t) return `${TEAMS[t].id} · 🏆 champions`;
        if (L.stage === 'done') return `${TEAMS[t].id} · ${finishWords(L, t, s.seed, true)}`;
        const place = standings(L, s.seed).findIndex((r) => r.t === t);
        return L.res.length ? `${TEAMS[t].id} · ${L.tab[t].pts} pts · ${ordinal(place)}` : `${TEAMS[t].id} · league`;
      }
      if (s.series) return `${TEAMS[t].id} · ${s.series.wins[seat]} won`;
      const team = s.teams[t];
      return `${TEAMS[t].id} · ${money(team.purse)} · ${team.squad.length}/${SQUAD}`;
    });
  },

  // Matches won: both sides with a friend, yours (out of all matches) on your own.
  summary(s) {
    if (s.league) {
      // Matches won; plus each player's season in a few words for the dashboard (notes) and the end of the game.
      const L = s.league;
      const seats = s.duo ? [0, 1] : [0];
      const wins = (t) => L.res.filter((r) => r.w === t).length;
      const played = (t) => L.res.filter((r) => r.a === t || r.b === t).length;
      return {
        pts: seats.map((x) => wins(s.mine[x])), max: played(s.mine[0]), league: true,
        fin: seats.map((x) => finish(L, s.mine[x], s.seed)),
        words: seats.map((x) => finishWords(L, s.mine[x], s.seed)),
        notes: seats.map((x) => `League: ${finishWords(L, s.mine[x], s.seed, true)}`),
      };
    }
    const w = s.series ? s.series.wins : [0, 0];
    return { pts: s.duo ? w.slice() : [w[0]], max: w[0] + w[1] };
  },

  result(e, seat, names, solo) {
    const st = e.summary;
    if (!st) return null;
    if (!Array.isArray(st.pts)) return null;
    if (st.league && Array.isArray(st.fin) && Array.isArray(st.words)) {
      const x = solo ? 0 : seat;
      if (solo) return { kind: st.fin[0] === 0 ? 'win' : 'lose', sub: st.fin[0] === 0 ? 'You won the cup!' : `You ${st.words[0]}.` };
      const sub = `You ${st.words[x]}; ${names[1 - x] || 'your friend'} ${st.words[1 - x]}.`;
      return { kind: st.fin[x] < st.fin[1 - x] ? 'win' : 'lose', sub };
    }
    const w = solo ? [st.pts[0] || 0, (st.max || 0) - (st.pts[0] || 0)] : st.pts;
    const mine = w[seat] ?? w[0], theirs = solo ? w[1] : w[1 - seat];
    const won = mine > theirs;
    return { kind: won ? 'win' : 'lose', sub: `${won ? 'You won' : 'You lost'} the series ${mine}–${theirs}.` };
  },

  soloScore: (g) => {
    if (typeof g.note === 'string') return g.note;
    const theirs = (g.max || 0) - (g.mine || 0);
    return `${g.mine >= SERIES_WINS ? 'won' : 'lost'} the series ${g.mine || 0}–${theirs}`;
  },
  soloStats(list) {
    const leagues = list.filter((g) => typeof g.note === 'string' && g.note.startsWith('League'));
    const series = list.filter((g) => !leagues.includes(g));
    const won = series.filter((g) => g.mine >= SERIES_WINS).length;
    const wins = won === 0 ? 'no series won yet' : `won the series ${won === 1 ? 'once' : `${won} times`}`;
    const cups = leagues.filter((g) => g.note.includes('won the cup')).length;
    const nl = `${leagues.length} league${leagues.length === 1 ? '' : 's'}`;
    const lg = cups === 0 ? `${nl}, no cup yet` : `${cups === 1 ? 'the cup once' : `${cups} cups`} in ${nl}`;
    const bits = [series.length || !leagues.length ? wins : null, leagues.length ? lg : null].filter(Boolean).join(', ');
    return `IPL Auction against the computer: ${list.length} season${list.length === 1 ? '' : 's'}, ${bits}.`;
  },

  soloOver(s) {
    if (s.league) {
      const L = s.league;
      return L.champ === s.mine[0] ? `You won the cup! ${TEAMS[s.mine[0]].name} are the champions.`
        : `${TEAMS[L.champ].name} won the cup. You ${finishWords(L, s.mine[0], s.seed)}.`;
    }
    const w = s.series.wins;
    return w[0] > w[1] ? `You won the series ${w[0]}–${w[1]} against ${TEAMS[s.mine[1]].name}!` : `${TEAMS[s.mine[1]].name} won the series ${w[1]}–${w[0]}.`;
  },
  overNote(s, ctx) {
    if (s.league) {
      // With a friend, whoever's team went further wins the season: say so when neither won the cup.
      const L = s.league;
      if (!s.duo || s.mine.includes(L.champ)) return `${TEAMS[L.champ].id} won the cup.`;
      const w = finish(L, s.mine[0], s.seed) < finish(L, s.mine[1], s.seed) ? 0 : 1;
      return `${TEAMS[s.mine[w]].id} went further; ${TEAMS[L.champ].id} won the cup.`;
    }
    const w = s.series.wins;
    const win = w[0] > w[1] ? 0 : 1;
    return `${TEAMS[s.mine[win]].id} won the series ${Math.max(...w)}–${Math.min(...w)}.`;
  },

  progress(s) {
    if (s.phase === 'teams') return 'Picking teams';
    if (s.phase === 'auction') {
      const n = s.round === 1 ? s.li + 1 : s.order.length;
      return s.round === 1 ? `Auction: player ${n} of ${s.order.length}` : 'Auction: unsold players';
    }
    if (s.phase === 'rival') return 'Choosing an opponent';
    if (s.league) {
      const L = s.league;
      const f = nextFixture(L);
      if (L.stage === 'league') return `League: match ${Math.min(L.i + 1, L.fx.length)} of ${L.fx.length}`;
      return f ? `Playoffs: ${STAGE_NAME[f.k]}` : 'League over';
    }
    const se = s.series;
    return `Match ${se.no} · series ${se.wins[0]}–${se.wins[1]}`;
  },

  note(s, ctx) {
    if (!ctx.ready) return null;
    const seat = ctx.seat;
    if (seat == null) return null;
    if (s.phase === 'teams') return seat === 1 ? 'Pick your team.' : `Waiting for ${ctx.names[1]} to pick a team…`;
    if (s.phase === 'auction') {
      // Kept to the squad, not the player up now: the board plays the bidding out a bid at a time.
      const team = s.teams[s.mine[seat]];
      const auto = s.auto[seat] ? ' Auto-bid is on.' : '';
      return `${TEAMS[s.mine[seat]].name}: ${team.squad.length} of ${SQUAD} players, ${money(team.purse)} left.${auto}`;
    }
    if (s.phase === 'rival') return 'The auction is over. Pick an opponent for a series, or the teams for a league.';
    if (s.phase === 'league') {
      const L = s.league;
      const g = L.g;
      if (!g) return null;
      const title = `${STAGE_NAME[g.k]}: ${TEAMS[g.teams[0]].id} v ${TEAMS[g.teams[1]].id}`;
      const plays = humanSide(s, g.teams, seat);
      const other = humanSide(s, g.teams, 1 - seat) ? ctx.names[1 - seat] : TEAMS[g.teams[1 - seat]].id;
      const r = g.res;
      if (g.phase === 'result') return `${TEAMS[g.teams[r.winner]].id} won${r.so ? ' in a Super Over' : r.starsBy ? ' on star players' : `, ${Math.max(...r.won)}–${Math.min(...r.won)}`} (${title}).`;
      if (!plays) return `${title}. Waiting for ${ctx.names[1 - seat]}…`;
      if (g.phase === 'pick') return g.xi[seat] ? `Waiting for ${other} to pick their XI…` : `${title}: pick your playing XI.`;
      return g.ch[seat] ? `Waiting for ${other} to make their change…` : `${TEAMS[g.teams[g.toss]].id} won the toss. Both XIs are out: make one change, or keep yours.`;
    }
    if (s.phase === 'series') {
      const g = s.series.g;
      const other = s.duo ? ctx.names[1 - seat] : TEAMS[s.mine[1]].id;
      if (g.phase === 'pick') return g.xi[seat] ? `Waiting for ${other} to pick their XI…` : `Match ${s.series.no}: pick your playing XI.`;
      if (g.phase === 'change') return g.ch[seat] ? `Waiting for ${other} to make their change…` : `${TEAMS[s.mine[g.toss]].id} won the toss. Both XIs are out: make one change, or keep yours.`;
      const r = g.res;
      return `${TEAMS[s.mine[r.winner]].id} won match ${s.series.no}${r.so ? ' in a Super Over' : r.starsBy ? ' on star players' : `, ${Math.max(...r.won)}–${Math.min(...r.won)}`}.`;
    }
    return null;
  },

  render(el, s, ctx) {
    el.__s = s;
    el.__ctx = ctx;
    draw(el);
    if (!el.__tick) el.__tick = setInterval(() => tick(el), 500);
  },
};

// ---------- drawing ----------

const flag = (P) => (P.c === 'IND' ? null : h('span', { class: 'ipl-c', title: 'Overseas' }, P.c));
// Marquee and Set A players get the big-match edge in matches played under the current rules.
const star = (s, P) => (rulesOf(s) !== 1 && EDGE[P.s]
  ? h('span', { class: 'ipl-star', title: P.s === 'M' ? 'Marquee: big-match edge' : 'Set A: big-match edge', 'aria-label': P.s === 'M' ? 'Marquee' : 'Set A' }, '★')
  : null);
const teamTag = (t, extra = '') => h('span', { class: 'ipl-team' + extra },
  h('i', { class: 'ipl-sw', style: { background: TEAMS[t].color }, 'aria-hidden': 'true' }), TEAMS[t].id);
const f1 = (x) => (x == null ? '–' : (Math.round(x * 10) / 10).toFixed(1));

/** The numbers a player is judged on, in a line (`v`: the rules version). */
function statLine(P, v = 2) {
  const bits = [];
  if (v === 1) {
    if (batOK(P)) bits.push(`avg ${f1(P.avg)}, SR ${f1(P.sr)}`);
    if (bowlOK(P)) bits.push(`${P.w} wkts at ${f1(P.ba)}`);
  } else {
    if (batOK(P)) bits.push(`SR ${f1(P.sr)}, avg ${f1(P.avg)}, best ${P.hs}`);
    if (bowlOK(P)) bits.push(`econ ${P.ec.toFixed(2)}, bowl SR ${f1(P.bs)}, bowl avg ${f1(P.ba)}`);
  }
  if (P.r === 'WK') bits.push(`${catchRate(P).toFixed(2)} catches a match`);
  // Say so when a player can't be judged on what his place in the XI asks of him, so nobody picks him there by mistake.
  if (P.r !== 'BOWL' && !batOK(P)) bits.push('too few innings to judge his batting');
  if (P.r !== 'BAT' && P.r !== 'WK' && !bowlOK(P)) bits.push('too few wickets to judge his bowling');
  return bits.join(' · ') || `${P.m} matches`;
}

function playerCard(p) {
  const P = PLAYERS[p];
  const set = SETS[setOf(p)];
  const cell = (label, v) => h('div', { class: 'ipl-st' }, h('span', {}, label), h('b', {}, v));
  return h('div', { class: 'ipl-card' },
    h('div', { class: 'ipl-who' },
      h('h3', {}, P.n),
      h('div', { class: 'ipl-tags' },
        h('span', { class: 'ipl-role' }, ROLE_NAME[P.r]),
        flag(P) || h('span', { class: 'ipl-c in' }, P.s === 'E' ? 'Uncapped' : 'India'),
        h('span', { class: 'ipl-set' }, set.name),
        h('span', { class: 'ipl-yrs' }, `IPL ${P.y}`))),
    h('div', { class: 'ipl-stats' },
      cell('Matches', P.m), cell('Runs', P.runs), cell('Average', f1(P.avg)), cell('Strike rate', f1(P.sr)),
      cell('50s / 100s', `${P.f} / ${P.h}`), cell('Best', P.hs),
      cell('Wickets', P.w), cell('Bowl avg', f1(P.ba)), cell('Bowl SR', f1(P.bs)), cell('Economy', P.ec == null ? '–' : P.ec.toFixed(2)),
      cell('Catches', P.ct), P.r === 'WK' ? cell('Stumpings', P.st) : cell('Best bowling', P.bb || '–')));
}

/** A player's full IPL numbers in a popup, with who bought them. */
function showPlayer(s, p) {
  const P = PLAYERS[p];
  const t = s.own ? s.own[p] : -1;
  const i = t >= 0 ? s.teams[t].squad.indexOf(p) : -1;
  const owner = t >= 0 && i >= 0
    ? h('p', { class: 'ipl-owner' }, teamTag(t), ` ${TEAMS[t].name} · ${s.teams[t].paid[i] != null ? money(s.teams[t].paid[i]) : ''}`)
    : h('p', { class: 'ipl-owner hint' }, s.phase === 'auction' ? 'Not sold yet.' : 'Not in a squad.');
  const close = h('button', { class: 'btn primary', type: 'button', onclick: () => box.close() }, 'Close');
  const box = h('dialog', { class: 'ipl-pdlg', 'aria-label': `${P.n}: IPL career numbers` },
    playerCard(p), owner,
    h('p', { class: 'hint' }, `Judged on: ${statLine(P, rulesOf(s))}${rulesOf(s) !== 1 && EDGE[P.s] ? ` · big-match edge (${P.s === 'M' ? 'Marquee, 4%' : 'Set A, 2%'})` : ''}.`),
    h('div', { class: 'row' }, close));
  box.addEventListener('close', () => box.remove());
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); }); // a tap outside the box closes it
  document.body.append(box);
  box.showModal();
  close.focus();
}

/** A player's name: tap it to see their numbers. */
const pname = (s, p) => h('button', { type: 'button', class: 'ipl-pname', 'aria-haspopup': 'dialog', title: 'See their IPL numbers', onclick: () => showPlayer(s, p) }, PLAYERS[p].n);

/** A team as the board shows it: while a player's bids are still being played back, his sale isn't counted yet. */
function teamNow(s, t, held) {
  const team = s.teams[t];
  if (!held || held.t !== t) return team;
  const i = team.squad.lastIndexOf(held.p);
  if (i < 0) return team;
  return { ...team, purse: team.purse + team.paid[i], squad: team.squad.filter((_, j) => j !== i), paid: team.paid.filter((_, j) => j !== i) };
}

/** The sale of `hold`, the player still being played back, if he was sold. */
function heldSale(s, hold) {
  if (hold == null) return null;
  const r = s.recent[s.recent.length - 1];
  return r && r.p === hold && r.t >= 0 ? r : null;
}

function teamsTable(s, ctx, held = null) {
  const who = (t) => {
    const seat = s.mine.indexOf(t);
    if (seat < 0 || (seat === 1 && !s.duo)) return null;
    return h('small', { class: 'ipl-you' }, seat === ctx.seat ? 'you' : ctx.names[seat]);
  };
  return h('div', { class: 'ipl-tablewrap' },
    h('table', { class: 'ipl-teams' },
      h('caption', {}, 'Teams'),
      h('thead', {}, h('tr', {}, ['Team', 'Purse', 'Players', 'Overseas', 'Uncapped', 'Keepers'].map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, s.teams.map((_, t) => {
        const team = teamNow(s, t, held);
        const os = team.squad.filter((p) => typeOf(p) === 'os').length;
        const un = team.squad.filter((p) => typeOf(p) === 'un').length;
        const wk = team.squad.filter(isKeeper).length;
        const lead = s.lot && s.lot.lead === t;
        return h('tr', { class: (s.mine.includes(t) ? 'mine' : '') + (lead ? ' lead' : '') },
          h('th', { scope: 'row' }, teamTag(t), who(t)),
          h('td', {}, money(team.purse)),
          h('td', {}, `${team.squad.length}/${SQUAD}`),
          h('td', {}, `${os}/${QUOTA.os}`),
          h('td', {}, `${un}/${QUOTA.un}`),
          h('td', {}, `${wk}`));
      }))));
}

function squadList(s, t, title, held = null) {
  const team = teamNow(s, t, held);
  const rows = team.squad.map((p, i) => ({ p, paid: team.paid[i] }));
  const order = { WK: 0, BAT: 1, AR: 2, BOWL: 3 };
  rows.sort((a, b) => order[PLAYERS[a.p].r] - order[PLAYERS[b.p].r] || b.paid - a.paid);
  return h('div', { class: 'ipl-squad' },
    h('h4', {}, title || [teamTag(t), ' ', TEAMS[t].name], h('small', {}, ` ${team.squad.length}/${SQUAD} · ${money(team.purse)} left`)),
    rows.length
      ? h('ul', {}, rows.map(({ p, paid }) => {
        const P = PLAYERS[p];
        return h('li', {}, h('span', { class: 'ipl-r' }, ROLE_SHORT[P.r]), h('span', { class: 'ipl-n' }, pname(s, p), ' ', flag(P)), h('span', { class: 'ipl-p' }, money(paid)));
      }))
      : h('p', { class: 'hint' }, 'No players yet.'));
}

const TAG_WORD = { late: 'Late bid!', shock: 'Big money!', steal: 'Bargain!', war: 'Bidding war!', 'unsold-star': 'No takers!' };

/** The latest sales; `hold` is a player whose bidding is still being played back, so his result isn't given away yet. */
function recentList(s, hold = null) {
  const list = hold == null ? s.recent : s.recent.filter((r, i) => !(r.p === hold && i === s.recent.length - 1));
  if (!list.length) return null;
  return h('div', { class: 'ipl-recent' },
    h('h4', {}, 'Latest'),
    h('ul', {}, list.slice().reverse().map((r) => h('li', {},
      r.t < 0 ? [h('span', { class: 'ipl-tag unsold' }, 'Unsold'), ' ', pname(s, r.p)]
        : [h('span', { class: 'ipl-tag' }, r.how === 'allotted' ? 'Allotted' : 'Sold'), ' ', pname(s, r.p), ' to ', teamTag(r.t), ' for ', h('b', {}, money(r.price))],
      r.tag ? [' ', h('span', { class: `ipl-tag hot ${r.tag}` }, TAG_WORD[r.tag])] : null))));
}

function whyNot(s, seat) {
  const lot = s.lot;
  const t = s.mine[seat];
  const team = s.teams[t];
  if (lot.pass[seat]) return 'You passed on this player.';
  if (skipping(s, seat)) {
    const left = s.round === 1 ? s.skip[seat] - s.li : 0;
    return s.round === 1 ? `You’re skipping: ${left} more player${left === 1 ? '' : 's'} to go.` : 'You’re skipping the unsold players.';
  }
  if (team.squad.length >= SQUAD) return 'Your squad is full.';
  const ty = typeOf(lot.p);
  const have = team.squad.filter((p) => typeOf(p) === ty).length;
  if (have >= QUOTA[ty]) return `Your ${ty === 'os' ? 'overseas' : ty === 'un' ? 'uncapped' : 'capped Indian'} places are full.`;
  const price = lot.lead < 0 ? lot.price : lot.price + increment(lot.price);
  if (!canBuy(s, t, lot.p, price)) {
    const spare = team.purse - 20 * (SQUAD - team.squad.length - 1);
    return spare < price ? 'Not enough money left for this bid (₹20 lakh is kept for each empty place).' : 'You need to save a place for a wicket-keeper.';
  }
  return '';
}

// ----- playing the bidding out, a bid at a time -----
// The rules settle a player's bidding all at once; the screen plays it back so you can watch it happen.
const QUICK_KEY = 'kk:ipl:quick';
function quick() {
  try { return localStorage.getItem(QUICK_KEY) === '1'; } catch { return false; }
}
const SPEED = { step: 330, many: 160, going: 1200, sold: 1500 };
const lotKey = (s, round, li) => `${s.resets}:${round}:${li}`;

function lotsOf(s) {
  const cur = s.lot ? { key: lotKey(s, s.round, s.li), p: s.lot.p, base: s.lot.base, steps: s.lot.steps, n: s.lot.n, live: true } : null;
  const prev = s.prev ? { key: lotKey(s, s.prev.round, s.prev.li), p: s.prev.p, base: s.prev.base, steps: s.prev.steps, n: s.prev.n, live: false } : null;
  return { cur, prev };
}

function watcher(el, s) {
  const { cur } = lotsOf(s);
  let a = el.__anim;
  if (!a || a.resets !== s.resets || quick() || !cur) {
    a = el.__anim = { resets: s.resets, key: cur ? cur.key : null, shown: cur ? cur.n : 0, sold: null, until: 0 };
  }
  return a;
}

/** What the board shows right now: a player and the bids on him so far, or how the last player went. */
function frameOf(a, s) {
  const { cur, prev } = lotsOf(s);
  if (a.sold) return { sold: a.sold, L: prev && prev.p === a.sold.p ? prev : null };
  const L = cur && cur.key === a.key ? cur : prev && prev.key === a.key ? prev : null;
  if (!L) return { L: cur, shown: cur.n, live: true };
  const shown = Math.max(a.shown, L.n - L.steps.length);
  const next = shown < L.n ? L.steps[L.steps.length - (L.n - shown)] : null;
  return { L, shown, going: (next && next[2] === 1) || (!next && !L.live), live: L.live && shown >= L.n, left: L.n - shown };
}

function soldEntry(s, p) {
  for (let i = s.recent.length - 1; i >= 0; i--) if (s.recent[i].p === p) return s.recent[i];
  return null;
}

/** Move the playback on one beat; returns how long to wait before the next, or null once it has caught up. */
function beat(a, s, move) {
  const { cur, prev } = lotsOf(s);
  if (a.sold) {
    const ms = a.until - Date.now();
    if (!move) return Math.max(0, ms);
    a.sold = null;
    a.key = cur ? cur.key : null;
    a.shown = 0;
    return 0;
  }
  const L = cur && cur.key === a.key ? cur : prev && prev.key === a.key ? prev : null;
  if (!L) {
    // Whole players went by unseen (skipping): show how the last one went, then the player up now.
    if (!move) return 0;
    a.sold = s.recent[s.recent.length - 1] || null;
    a.until = Date.now() + SPEED.sold;
    if (!a.sold) { a.key = cur ? cur.key : null; a.shown = 0; }
    return 0;
  }
  const shown = Math.max(a.shown, L.n - L.steps.length);
  if (shown < L.n) {
    const next = L.steps[L.steps.length - (L.n - shown)];
    if (!move) return next[2] === 1 ? SPEED.going : L.n - shown > 6 ? SPEED.many : SPEED.step;
    a.shown = shown + 1;
    return 0;
  }
  if (!L.live) {
    if (!move) return SPEED.going;
    a.sold = soldEntry(s, L.p);
    a.until = Date.now() + SPEED.sold;
    if (!a.sold) { a.key = cur ? cur.key : null; a.shown = 0; }
    return 0;
  }
  return null;
}

function schedule(el) {
  clearTimeout(el.__timer);
  const s = el.__s;
  if (!s || s.phase !== 'auction' || !el.__anim || !document.body.contains(el)) return;
  const ms = beat(el.__anim, s, false);
  if (ms == null) return;
  el.__timer = setTimeout(() => {
    if (!el.__s || el.__s.phase !== 'auction') return;
    beat(el.__anim, el.__s, true);
    draw(el);
  }, ms);
}

function catchUp(el) {
  const s = el.__s;
  const { cur } = lotsOf(s);
  el.__anim = { resets: s.resets, key: cur ? cur.key : null, shown: cur ? cur.n : 0, sold: null, until: 0 };
  draw(el);
}

const BUZZ = [
  (id) => `Word in the room: ${id} have been asking about him.`,
  (id) => `Word in the room: ${id} are keen.`,
  (id) => `Word in the room: ${id} want him badly.`,
  (id) => `Word in the room: ${id} have been huddled over their notes.`,
];

const SHOW_STEPS = 6;

function bidBox(s, ctx, f) {
  const seat = ctx.seat;
  if (f.sold) {
    const r = f.sold;
    return h('div', { class: 'ipl-bid sold' + (r.t >= 0 && r.t === s.mine[seat] ? ' mine' : ''), 'aria-live': 'polite' },
      h('span', { class: 'ipl-hammer' }, r.t < 0 ? 'UNSOLD' : 'SOLD!'),
      r.t >= 0 ? [h('b', { class: 'ipl-price' }, money(r.price)), h('span', { class: 'ipl-leader' }, 'to ', teamTag(r.t), ' ', TEAMS[r.t].name)] : h('span', { class: 'ipl-leader' }, 'Nobody bid.'),
      r.tag ? h('span', { class: `ipl-tag hot ${r.tag}` }, TAG_WORD[r.tag]) : null);
  }
  const L = f.L;
  const shownSteps = L.steps.slice(0, L.steps.length - (L.n - f.shown));
  const last = shownSteps[shownSteps.length - 1];
  const price = last ? last[1] : L.base;
  const lead = last ? last[0] : -1;
  const flash = last && last[2] ? (last[2] === 1 ? 'late' : 'jump') : '';
  return h('div', { class: 'ipl-bid' + (lead >= 0 && s.mine[seat] === lead ? ' mine' : '') + (flash ? ` ${flash}` : '') },
    h('span', { class: 'ipl-bidlabel' }, lead < 0 ? 'No bids yet' : flash === 'late' ? 'A late bid!' : flash === 'jump' ? 'A jump bid!' : 'Highest bid'),
    h('b', { class: 'ipl-price' }, money(price)),
    lead >= 0 ? h('span', { class: 'ipl-leader' }, teamTag(lead), ' ', TEAMS[lead].name) : null,
    f.going ? h('span', { class: 'ipl-going', 'aria-live': 'polite' }, lead < 0 ? 'Any bids?' : 'Going once… going twice…') : null,
    shownSteps.length > 1 ? h('ol', { class: 'ipl-steps', 'aria-label': 'Latest bids' },
      f.shown > SHOW_STEPS ? h('li', { class: 'more' }, `+${f.shown - SHOW_STEPS} earlier`) : null,
      shownSteps.slice(-SHOW_STEPS).map(([t, x, k]) =>
        h('li', { class: k === 1 ? 'late' : k === 2 ? 'jump' : '' }, TEAMS[t].id, ' ', money(x), k === 1 ? ' (late)' : k === 2 ? ' (jump)' : ''))) : null);
}

function auctionView(el, s, ctx) {
  const lot = s.lot;
  const seat = ctx.seat;
  const me = seat === 0 || (seat === 1 && s.duo);
  const send = (m) => ctx.send(m);
  const a = watcher(el, s);
  const f = frameOf(a, s);
  const showP = f.L ? f.L.p : f.sold ? f.sold.p : lot.p;
  // While the last player's bids are still being played back, his result stays out of the lists below.
  const hold = !f.sold && f.L && !f.L.live ? f.L.p : null;
  const held = heldSale(s, hold);
  const onNow = f.L && f.L.live;
  const set = SETS[setOf(showP)];
  // The head counts the player on the board, which is the last one while his bids are played back.
  const past = (f.sold || (f.L && !f.L.live)) && s.prev && s.prev.p === showP ? s.prev : null;
  const round = past ? past.round : s.round;
  const n = (past ? past.li : s.li) + 1;
  const total = round === 1 ? s.order.length : s.queue.length;
  const head = h('div', { class: 'ipl-head' },
    h('div', {}, h('b', {}, round === 1 ? `Player ${n} of ${total}` : `Unsold players: a second chance (${n} of ${total})`),
      h('span', { class: 'hint' }, ` · ${set.name}${set.note ? ` (${set.note})` : ''} · base ${money(f.L ? f.L.base : set.base)}`)),
    h('div', { class: 'ipl-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': n, 'aria-label': 'Auction progress' },
      h('i', { style: { width: `${Math.round((100 * n) / total)}%` } })));

  const talk = onNow && f.live ? buzz(s) : null;
  const card = h('div', { class: 'ipl-cardwrap' }, playerCard(showP),
    talk ? h('p', { class: 'ipl-buzz' }, '🗣 ', BUZZ[talk.kind](TEAMS[talk.t].id)) : null);

  let controls = null;
  if (me) {
    const t = s.mine[seat];
    const choose = mustChoose(s, seat);
    const team = s.teams[t];
    const price = lot.lead < 0 ? lot.price : lot.price + increment(lot.price);
    const spare = team.purse - 20 * (SQUAD - team.squad.length - 1);
    const ups = [50, 100, 200, 500, 1000, 1500, 2000, 3000].filter((x) => x > price && x <= spare).slice(0, 3);
    let main;
    if (!f.live) {
      main = h('div', { class: 'ipl-act' },
        h('p', { class: 'ipl-msg' }, f.sold ? 'Next player coming up…' : 'Bidding…'),
        h('button', { class: 'btn small', 'data-k': 'ahead', onclick: () => catchUp(el) }, 'Skip ahead'));
    } else if (s.auto[seat]) main = h('p', { class: 'ipl-msg' }, `Auto-bid is on: the computer is bidding for ${TEAMS[t].name}.`);
    else if (lot.lead === t) main = h('p', { class: 'ipl-msg good' }, `You lead at ${money(lot.price)}.`, lot.max[seat] > lot.price ? ` You’ll go up to ${money(lot.max[seat])}.` : '');
    else if (choose) {
      main = h('div', { class: 'ipl-act' },
        h('button', { class: 'btn primary', 'data-k': 'bid', onclick: () => send({ t: 'bid' }) }, `Bid ${money(price)}`),
        ups.map((x) => h('button', { class: 'btn', 'data-k': `up${x}`, onclick: () => send({ t: 'max', v: x }), title: 'Keep bidding for me up to this price' }, `Up to ${money(x)}`)),
        h('button', { class: 'btn', 'data-k': 'pass', onclick: () => send({ t: 'pass' }) }, 'Pass'),
        s.duo ? h('span', { class: 'ipl-clock', 'aria-live': 'off' }, '') : null);
    } else {
      const other = 1 - seat;
      const waitFor = s.duo && mustChoose(s, other);
      main = h('p', { class: 'ipl-msg' }, whyNot(s, seat) || (waitFor ? '' : 'Waiting…'),
        waitFor ? h('span', { class: 'ipl-wait' }, ` Waiting for ${ctx.names[other]}… `, h('span', { class: 'ipl-clock2', 'aria-live': 'off' }, '')) : null);
    }
    const skip = skipping(s, seat);
    controls = h('div', { class: 'ipl-controls' }, main,
      h('div', { class: 'ipl-speed' },
        h('button', { class: 'btn small', 'data-k': 'skip', onclick: () => send(skip ? { t: 'skip', off: true } : { t: 'skip' }), disabled: s.auto[seat] },
          skip ? 'Stop skipping' : (s.round === 1 ? `Skip ${SKIP_N} players` : 'Skip the unsold players')),
        h('button', { class: 'btn small' + (s.auto[seat] ? ' on' : ''), 'data-k': 'auto', 'aria-pressed': String(!!s.auto[seat]), onclick: () => send({ t: 'auto', on: !s.auto[seat] }) },
          s.auto[seat] ? 'Auto-bid: on (tap to stop)' : 'Auto-bid for me'),
        h('label', { class: 'ipl-quick' }, h('input', {
          type: 'checkbox', 'data-k': 'quick', checked: !quick(),
          onchange: (e) => { try { localStorage.setItem(QUICK_KEY, e.target.checked ? '0' : '1'); } catch {} catchUp(el); },
        }), ' Show each bid'),
        h('span', { class: 'hint' }, s.auto[seat] ? '' : 'Auto-bid lets the computer buy for you and finishes the auction fast.')));
  }

  const gone = s.duo ? [0, 1].filter((x) => x !== seat && s.auto[x] && (s.away || [0, 0])[x] >= AWAY_AFTER) : [];
  return h('div', { class: 'ipl-auction' },
    head,
    gone.map((x) => h('p', { class: 'ipl-away', role: 'status' }, `${ctx.names[x]} seems to be away, so the computer is bidding for ${TEAMS[s.mine[x]].name} until they’re back.`)),
    s.duo && me && s.auto[seat] && (s.away || [0, 0])[seat] >= AWAY_AFTER
      ? h('p', { class: 'ipl-away', role: 'status' }, 'Your time ran out twice, so the computer has been bidding for you. Tap “Auto-bid: on” to bid yourself again.')
      : null,
    h('div', { class: 'ipl-stage' }, card, bidBox(s, ctx, f)),
    controls,
    leftOver(el, s, hold),
    h('div', { class: 'ipl-cols' },
      teamsTable(s, ctx, held),
      h('div', {}, me ? squadList(s, s.mine[seat], 'Your squad', held) : null, recentList(s, hold))));
}

const ROLE_FILTERS = [['all', 'All'], ['BAT', 'Batters'], ['WK', 'Keepers'], ['AR', 'All-rounders'], ['BOWL', 'Bowlers']];

/** Everyone not yet bought, with their main numbers: by set, then name, so it never gives away the order they come up in. */
function leftOver(el, s, hold = null) {
  const lot = s.lot;
  const st = el.__left || (el.__left = { role: 'all' });
  const later = new Set(s.round === 1 ? s.order.slice(s.li + 1) : s.queue.slice(s.li + 1));
  const left = PLAYERS.map((P, p) => p).filter((p) => s.own[p] < 0 && (!lot || p !== lot.p) && p !== hold);
  const count = (r) => (r === 'all' ? left.length : left.filter((p) => PLAYERS[p].r === r).length);
  const shown = left
    .filter((p) => st.role === 'all' || PLAYERS[p].r === st.role)
    .sort((a, b) => setOf(a) - setOf(b) || PLAYERS[a].n.localeCompare(PLAYERS[b].n));
  const status = (p) => (later.has(p)
    ? (s.round === 1 ? 'To come' : 'Back at ₹20 L')
    : s.round === 1 ? 'Unsold: back at the end for ₹20 L' : 'Unsold');
  const bat = (P) => (batOK(P) ? `${f1(P.sr)} · ${f1(P.avg)} · ${P.hs}` : '–');
  const bowl = (P) => (bowlOK(P) ? `${P.ec.toFixed(2)} · ${P.w}` : '–');
  return h('details', { class: 'ipl-left', 'data-k': 'left' },
    h('summary', {}, 'Players left ', h('small', {}, `(${left.length})`)),
    h('p', { class: 'hint' }, 'Everyone not bought yet, by set. Tap a name for all their numbers.'),
    h('div', { class: 'ipl-filters', role: 'group', 'aria-label': 'Show' }, ROLE_FILTERS.map(([r, label]) => h('button', {
      type: 'button', class: 'btn small' + (st.role === r ? ' on' : ''), 'aria-pressed': String(st.role === r), 'data-k': `left-${r}`,
      onclick: () => { st.role = r; draw(el); },
    }, `${label} (${count(r)})`))),
    shown.length
      ? h('div', { class: 'ipl-tablewrap' }, h('table', { class: 'ipl-lefttable' },
        h('thead', {}, h('tr', {},
          h('th', { scope: 'col' }, 'Player'), h('th', { scope: 'col' }, 'Set'),
          h('th', { scope: 'col' }, h('abbr', { title: 'Strike rate · batting average · highest score' }, 'Bat: SR · avg · best')),
          h('th', { scope: 'col' }, h('abbr', { title: 'Economy · wickets' }, 'Bowl: econ · wkts')),
          h('th', { scope: 'col' }, 'Status'))),
        h('tbody', {}, shown.map((p) => {
          const P = PLAYERS[p];
          return h('tr', {},
            h('td', {}, pname(s, p), ' ', flag(P), h('small', {}, ` ${ROLE_SHORT[P.r]}`)),
            h('td', {}, SETS[setOf(p)].k === 'E' ? 'Uncapped' : SETS[setOf(p)].name.replace('Set ', '')),
            h('td', { class: 'num' }, bat(P)),
            h('td', { class: 'num' }, bowl(P)),
            h('td', { class: 'ipl-status' }, status(p)));
        }))))
      : h('p', { class: 'hint' }, 'Nobody left in this group.'));
}

function allSquads(s, open = false) {
  return h('details', { class: 'ipl-all', open },
    h('summary', {}, 'All ten squads'),
    h('div', { class: 'ipl-allgrid' }, s.teams.map((_, t) => squadList(s, t))));
}

function teamPicker(s, ctx, mode) {
  const taken = s.mine[0];
  return h('div', { class: 'ipl-pick' },
    h('h3', {}, mode === 'rival' ? 'A best-of-5 series' : 'Pick your team'),
    mode === 'rival' ? h('p', { class: 'hint' }, 'Look through the squads below, then pick the computer team you’ll play a best-of-5 series against, or play a league instead.') : null,
    h('div', { class: 'ipl-teamgrid' }, TEAMS.map((tm, i) => h('button', {
      class: 'btn ipl-teambtn', disabled: i === taken,
      onclick: () => ctx.send(mode === 'rival' ? { t: 'rival', i } : { t: 'team', i }),
    }, teamTag(i), h('small', {}, i === taken ? `${tm.name} (taken)` : mode === 'team' && i === s.lastTeam ? `${tm.name} (your team last season)` : tm.name)))));
}

// ----- the series -----

const xiKey = (s) => `${s.resets}:${s.league ? 'L' : ''}${box(s).no}`;

/** What the match being played is called: "Match 2" in a series, "League · MI v CSK" or "Qualifier 1" in a league. */
function matchName(s) {
  const B = box(s);
  if (!s.league) return `Match ${B.no}`;
  const g = B.g;
  return g.k === 'league' ? `League: ${TEAMS[g.teams[0]].id} v ${TEAMS[g.teams[1]].id}` : STAGE_NAME[g.k];
}

function xiLine(s, p, i, extra, lead = null) {
  const P = PLAYERS[p];
  return h('li', { class: 'ipl-xirow' },
    lead,
    h('span', { class: 'ipl-pos' }, String(i + 1)),
    h('span', { class: 'ipl-n' }, pname(s, p), ' ', star(s, P), flag(P), h('small', {}, ` ${ROLE_SHORT[P.r]} · ${statLine(P, rulesOf(s))}`)),
    extra);
}

// ---------- dragging players in the XI builder ----------
// Pointer events, so it works with a mouse, a finger or a pen; the ↑ ↓ ✕ and Add buttons stay for keyboards.
const gripIcon = () => svg('svg', { viewBox: '0 0 10 16', width: 10, height: 16, 'aria-hidden': 'true', focusable: 'false' },
  [3, 8, 13].map((y) => [svg('circle', { cx: 2.5, cy: y, r: 1.5, fill: 'currentColor' }), svg('circle', { cx: 7.5, cy: y, r: 1.5, fill: 'currentColor' })]));

const inRect = (r, x, y, pad = 0) => x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;

/** Where a dragged player would land: put in at a place in the XI, swapped for someone, or dropped to the bench. */
function dropTarget(box, from, list, x, y) {
  const listEl = box.querySelector('.ipl-xilist');
  const rows = [...box.querySelectorAll('.ipl-xilist > li')];
  const bench = box.querySelector('.ipl-bench');
  if (from.kind === 'xi' && bench && inRect(bench.getBoundingClientRect(), x, y)) return { kind: 'out' };
  if (!listEl || !inRect(listEl.getBoundingClientRect(), x, y, 28)) return null;
  if (from.kind === 'bench' && list.length >= 11) {
    let j = rows.findIndex((r) => y < r.getBoundingClientRect().bottom);
    if (j < 0) j = rows.length - 1;
    return { kind: 'swap', j };
  }
  let j = rows.findIndex((r) => { const q = r.getBoundingClientRect(); return y < q.top + q.height / 2; });
  if (j < 0) j = rows.length;
  if (from.kind === 'xi' && (j === from.i || j === from.i + 1)) return null; // no move
  return { kind: 'put', j };
}

function markTarget(box, t) {
  for (const x of box.querySelectorAll('.drop-before, .drop-after, .drop-on, .drop-out')) x.classList.remove('drop-before', 'drop-after', 'drop-on', 'drop-out');
  if (!t) return;
  const rows = box.querySelectorAll('.ipl-xilist > li');
  if (t.kind === 'out') box.querySelector('.ipl-bench')?.classList.add('drop-out');
  else if (t.kind === 'swap') rows[t.j]?.classList.add('drop-on');
  else if (t.j < rows.length) rows[t.j].classList.add('drop-before');
  else rows[rows.length - 1]?.classList.add('drop-after');
}

/** Make the change a drop asks for; returns a note to show if it can't be made. */
function applyDrop(list, from, t) {
  const os = (xs) => xs.filter((p) => typeOf(p) === 'os').length;
  const tooMany = `That would make ${XI_OVERSEAS + 1} overseas players: take one out first.`;
  if (t.kind === 'out') { list.splice(from.i, 1); return null; }
  if (from.kind === 'xi') {
    const [p] = list.splice(from.i, 1);
    list.splice(t.j > from.i ? t.j - 1 : t.j, 0, p);
    return null;
  }
  if (t.kind === 'swap') {
    const next = list.slice();
    next[t.j] = from.p;
    if (os(next) > XI_OVERSEAS) return tooMany;
    list[t.j] = from.p;
    return null;
  }
  if (list.length >= 11) return 'Your XI is full: drop the player onto someone to swap them.';
  if (typeOf(from.p) === 'os' && os(list) >= XI_OVERSEAS) return tooMany;
  list.splice(t.j, 0, from.p);
  return null;
}

function dragStart(e, el, from) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const st = el.__xi;
  const handle = e.currentTarget;
  const row = handle.closest('li');
  const box = handle.closest('.ipl-xi');
  if (!st || !row || !box) return;
  e.preventDefault();
  const r = row.getBoundingClientRect();
  const ghost = row.cloneNode(true);
  ghost.classList.add('ipl-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  for (const b of ghost.querySelectorAll('button')) b.tabIndex = -1;
  Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px` });
  box.append(ghost);
  row.classList.add('ipl-dragging');
  box.classList.add('ipl-busy');
  const d = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: null, raf: 0, done: false };
  try { handle.setPointerCapture(e.pointerId); } catch {}
  const update = () => {
    ghost.style.transform = `translate(${d.x - d.x0}px, ${d.y - d.y0}px)`;
    d.t = dropTarget(box, from, st.list, d.x, d.y);
    markTarget(box, d.t);
  };
  // Near the top or bottom of the screen the page scrolls, so a long list can be dragged on a phone.
  const edge = () => {
    if (d.done) return;
    const m = 56;
    const dy = d.y < m ? -Math.ceil((m - d.y) / 4) : d.y > innerHeight - m ? Math.ceil((d.y - innerHeight + m) / 4) : 0;
    if (dy) { scrollBy(0, dy); update(); }
    d.raf = requestAnimationFrame(edge);
  };
  d.raf = requestAnimationFrame(edge);
  const finish = (commit) => {
    if (d.done) return;
    d.done = true;
    cancelAnimationFrame(d.raf);
    for (const [k, f] of handlers) handle.removeEventListener(k, f);
    ghost.remove();
    row.classList.remove('ipl-dragging');
    box.classList.remove('ipl-busy');
    markTarget(box, null);
    if (commit && d.t) {
      st.note = applyDrop(st.list, from, d.t);
      draw(el);
    }
  };
  const handlers = [
    ['pointermove', (ev) => { d.x = ev.clientX; d.y = ev.clientY; update(); }],
    ['pointerup', (ev) => { d.x = ev.clientX; d.y = ev.clientY; update(); finish(true); }],
    ['pointercancel', () => finish(false)],
    ['lostpointercapture', () => finish(false)],
  ];
  for (const [k, f] of handlers) handle.addEventListener(k, f);
}

function xiBuilder(el, s, ctx) {
  const seat = ctx.seat;
  const squad = squadOf(s, teamOn(s, seat));
  if (!el.__xi || el.__xi.key !== xiKey(s)) {
    // Start from the XI this team played last time, so a player's own changes carry over; else our suggestion.
    const last = s.league ? s.league.last[teamOn(s, seat)] : s.series.last && s.series.last[seat];
    const ok = last && okXI(squad, last);
    const best = bestXI(squad, [], rulesOf(s));
    el.__xi = { key: xiKey(s), list: ok ? last.slice() : best, fromLast: !!ok && last.join() !== best.join() };
  }
  const st = el.__xi;
  const list = st.list;
  const redraw = () => draw(el);
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; st.note = null; redraw(); };
  const grip = (from) => h('span', { class: 'ipl-grip', 'aria-hidden': 'true', title: 'Drag to move', onpointerdown: (e) => dragStart(e, el, from) }, gripIcon());
  const os = list.filter((p) => typeOf(p) === 'os').length;
  const keeper = list.some(isKeeper);
  const bench = squad.filter((p) => !list.includes(p));
  const ok = okXI(squad, list);
  return h('div', { class: 'ipl-xi' },
    h('h3', {}, s.league ? 'Your playing XI' : `${matchName(s)}: your playing XI`),
    h('p', { class: 'hint' }, 'Batting order 1–11. Positions 1–7 are judged on batting and 8–11 on bowling, unless both players there share a role. ',
      st.fromLast ? 'Your XI from last time is filled in (the computer studies it, so a change can catch it out). ' : 'We’ve suggested an XI: change it as you like. ',
      st.fromLast ? h('button', { type: 'button', class: 'btn small', 'data-k': 'suggest', onclick: () => { st.list = bestXI(squad, [], rulesOf(s)); st.fromLast = false; st.note = null; redraw(); } }, 'Use the suggested XI') : null),
    h('p', { class: 'hint' }, 'Drag a player by the dots to move him up or down. Drag someone from the bench onto a player to swap them, or drag a player to the bench to take him out. The ↑ ↓ ✕ and Add buttons do the same.'),
    h('p', { class: 'ipl-checks' },
      h('span', { class: list.length === 11 ? 'ok' : 'no' }, `${list.length}/11 players`), ' · ',
      h('span', { class: os <= XI_OVERSEAS ? 'ok' : 'no' }, `${os}/${XI_OVERSEAS} overseas`), ' · ',
      h('span', { class: keeper ? 'ok' : 'no' }, keeper ? 'keeper ✓' : 'needs a keeper')),
    st.note ? h('p', { class: 'ipl-note', role: 'status' }, st.note) : null,
    h('ol', { class: 'ipl-xilist' }, list.map((p, i) => xiLine(s, p, i, h('span', { class: 'ipl-xibtns' },
      h('button', { class: 'btn small', 'aria-label': `Move ${PLAYERS[p].n} up`, disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
      h('button', { class: 'btn small', 'aria-label': `Move ${PLAYERS[p].n} down`, disabled: i === list.length - 1, onclick: () => move(i, 1) }, '↓'),
      h('button', { class: 'btn small', 'data-k': `drop${i}`, 'aria-label': `Drop ${PLAYERS[p].n}`, onclick: () => { list.splice(i, 1); st.note = null; redraw(); } }, '✕')), grip({ kind: 'xi', i })))),
    bench.length ? h('div', { class: 'ipl-bench' }, h('h4', {}, 'Bench'),
      h('ul', {}, bench.map((p, bi) => h('li', { class: 'ipl-xirow' },
        grip({ kind: 'bench', p }),
        h('span', { class: 'ipl-n' }, pname(s, p), ' ', star(s, PLAYERS[p]), flag(PLAYERS[p]), h('small', {}, ` ${ROLE_SHORT[PLAYERS[p].r]} · ${statLine(PLAYERS[p], rulesOf(s))}`)),
        h('button', {
          class: 'btn small',
          'data-k': `add${bi}`,
          'aria-label': `Add ${PLAYERS[p].n}`,
          disabled: list.length >= 11 || (typeOf(p) === 'os' && os >= XI_OVERSEAS),
          title: typeOf(p) === 'os' && os >= XI_OVERSEAS ? `You already have ${XI_OVERSEAS} overseas players` : null,
          onclick: () => { list.push(p); st.note = null; redraw(); },
        }, 'Add'))))) : null,
    h('button', { class: 'btn primary', 'data-k': 'lock', disabled: !ok, onclick: () => ctx.send({ t: 'xi', x: hideXI(list) }) }, 'Lock in my XI'));
}

function matchTable(s, xa, xb, rows, seat) {
  // Always show this player's side on the left.
  const left = seat === 1 && human(s, 1) ? 1 : 0;
  const xs = [xa, xb];
  const tl = teamOn(s, left), tr = teamOn(s, 1 - left);
  return h('div', { class: 'ipl-tablewrap' }, h('table', { class: 'ipl-match' },
    h('thead', {}, h('tr', {},
      h('th', { scope: 'col' }, '#'),
      h('th', { scope: 'col' }, teamTag(tl)),
      h('th', { scope: 'col' }, teamTag(tr)),
      h('th', { scope: 'col' }, 'Who wins it'))),
    h('tbody', {}, xs[left].map((a, i) => {
      const r = rows ? rows[i] : judge(xa[i], xb[i], i, rulesOf(s));
      const w = r.w == null ? null : (r.w === left ? 0 : 1);
      // The note gives numbers left v right, so for the second player it comes from the judging seen from his side
      // (the same result: judging doesn't depend on which side is which).
      let note = r.note;
      if (left === 1) {
        const m = judge(xb[i], xa[i], i, rulesOf(s));
        if ((m.w == null ? null : m.w) === w) note = m.note;
      }
      const cellP = (p, won) => h('td', { class: won ? 'won' : '' }, pname(s, p), ' ', star(s, PLAYERS[p]), flag(PLAYERS[p]), h('small', {}, ` ${ROLE_SHORT[PLAYERS[p].r]}`));
      return h('tr', {},
        h('th', { scope: 'row' }, String(i + 1)),
        cellP(xs[left][i], w === 0),
        cellP(xs[1 - left][i], w === 1),
        h('td', { class: 'ipl-why' }, w == null ? 'Shared' : teamTag(w === 0 ? tl : tr), h('small', {}, ` ${note}`)));
    }))));
}

function tally(s, xa, xb, toss) {
  return playMatch(xa, xb, toss, rulesOf(s));
}

function changeBox(el, s, ctx) {
  const seat = ctx.seat;
  const g = box(s).g;
  const squad = squadOf(s, teamOn(s, seat));
  const xi = g.xi[seat];
  const key = xiKey(s);
  if (!el.__ch || el.__ch.key !== key) el.__ch = { key, out: -1, in: -1 };
  const st = el.__ch;
  const bench = squad.filter((p) => !xi.includes(p));
  const tryXI = xi.slice();
  if (st.out >= 0 && st.in >= 0) tryXI[st.out] = st.in;
  const legal = okXI(squad, tryXI);
  const xa = seat === 0 ? tryXI : g.xi[0];
  const xb = seat === 0 ? g.xi[1] : tryXI;
  const now = tally(s, xa, xb, g.toss);
  const redraw = () => draw(el);
  return h('div', { class: 'ipl-change' },
    h('h4', {}, 'Your one change'),
    h('div', { class: 'ipl-chrow' },
      h('label', {}, 'Take out ', h('select', { 'data-k': 'out', onchange: (e) => { st.out = Number(e.target.value); redraw(); } },
        h('option', { value: '-1' }, '(nobody)'),
        xi.map((p, i) => h('option', { value: String(i), selected: st.out === i }, `${i + 1}. ${PLAYERS[p].n}`)))),
      h('label', {}, 'Bring in ', h('select', { 'data-k': 'in', onchange: (e) => { st.in = Number(e.target.value); redraw(); } },
        h('option', { value: '-1' }, '(nobody)'),
        bench.map((p) => h('option', { value: String(p), selected: st.in === p }, `${PLAYERS[p].n} (${ROLE_SHORT[PLAYERS[p].r]})`))))),
    h('p', { class: 'hint' }, st.out >= 0 && st.in >= 0 && !legal
      ? 'That change would break the rules (at most 4 overseas, at least 1 keeper).'
      : `${st.out >= 0 && st.in >= 0 ? 'With this change' : 'As it stands'}: ${TEAMS[teamOn(s, seat)].id} would win ${now.won[seat]}, ${TEAMS[teamOn(s, 1 - seat)].id} ${now.won[1 - seat]} (if they don’t change).`),
    h('div', { class: 'ipl-act' },
      h('button', { class: 'btn primary', 'data-k': 'make', disabled: !(st.out >= 0 && st.in >= 0 && legal), onclick: () => ctx.send({ t: 'swap', out: st.out, in: st.in }) }, 'Make this change'),
      h('button', { class: 'btn', 'data-k': 'keep', onclick: () => ctx.send({ t: 'swap', out: -1 }) }, 'Keep my XI')));
}

/** The match being played, at whatever stage: picking XIs, the toss and one change, or the result. */
function matchParts(el, s, ctx, nextBtn) {
  const g = box(s).g;
  const seat = ctx.seat === 1 && s.duo ? 1 : 0;
  const plays = (ctx.seat === 0 || (ctx.seat === 1 && s.duo)) && human(s, seat);
  const [ta, tb] = [teamOn(s, 0), teamOn(s, 1)];
  const other = human(s, 1 - seat) ? ctx.names[1 - seat] : TEAMS[teamOn(s, 1 - seat)].id;
  const parts = [];
  if (g.phase === 'pick') {
    if (plays && !g.xi[seat]) parts.push(xiBuilder(el, s, ctx));
    else parts.push(h('p', { class: 'ipl-msg' }, plays ? 'Your XI is locked in. Both XIs are shown at the toss.' : 'The teams are picking their XIs.'));
    return parts;
  }
  parts.push(h('p', { class: 'ipl-toss' }, `🪙 ${TEAMS[teamOn(s, g.toss)].name} won the toss.`));
  if (g.phase === 'change') {
    parts.push(h('h4', {}, 'The two XIs'), matchTable(s, g.xi[0], g.xi[1], null, seat));
    if (plays && !g.ch[seat]) parts.push(changeBox(el, s, ctx));
    else parts.push(h('p', { class: 'ipl-msg' }, plays ? `Your choice is in. Waiting for ${other}…` : 'Both sides are making their change.'));
    return parts;
  }
  const r = g.res;
  const ch = [0, 1].map((x) => g.ch[x] && g.ch[x].out >= 0 ? `${TEAMS[teamOn(s, x)].id}: ${PLAYERS[g.xi[x][g.ch[x].out]].n} out, ${PLAYERS[g.ch[x].in].n} in` : `${TEAMS[teamOn(s, x)].id} kept their XI`);
  parts.push(h('p', { class: 'hint' }, `Changes: ${ch.join(' · ')}.`));
  // In a league the box around the match already names it.
  parts.push(h('h4', {}, `${s.league ? '' : `${matchName(s)}: `}${TEAMS[teamOn(s, r.winner)].name} win${r.so ? ' the Super Over' : ''}`),
    h('p', { class: 'ipl-result' }, `${TEAMS[ta].id} ${r.won[0]} positions, ${TEAMS[tb].id} ${r.won[1]}, ${11 - r.won[0] - r.won[1]} shared.`,
      r.so ? ` Super Over: best three strike rates ${f1(r.so[0])} v ${f1(r.so[1])}.` : '',
      r.starsBy === 'stars' ? ` Level, so the side with more Marquee and Set A players (★) wins: ${TEAMS[ta].id} ${r.stars[0]}, ${TEAMS[tb].id} ${r.stars[1]}.` : '',
      r.starsBy === 'marquee' ? ` Level, and level on Marquee and Set A players (${r.stars[0]} each), so more Marquee players wins: ${TEAMS[ta].id} ${r.marquee[0]}, ${TEAMS[tb].id} ${r.marquee[1]}.` : ''),
    matchTable(s, g.final[0], g.final[1], r.rows, seat));
  if (nextBtn) parts.push(nextBtn);
  return parts;
}

function seriesView(el, s, ctx) {
  const se = s.series;
  const g = se.g;
  const me = ctx.seat === 0 || (ctx.seat === 1 && s.duo);
  const [ta, tb] = [s.mine[0], s.mine[1]];
  const board = h('div', { class: 'ipl-series' },
    h('div', { class: 'ipl-score' },
      teamTag(ta), h('b', {}, ` ${se.wins[0]} – ${se.wins[1]} `), teamTag(tb),
      h('span', { class: 'hint' }, ` · match ${se.no} · first to ${SERIES_WINS}`)));
  const parts = [board];
  // With a friend the series starts by itself; until the first XI is locked, the host can make it a league instead.
  if (s.duo && se.no === 1 && !se.history.length && g.phase === 'pick' && !g.xi[0] && !g.xi[1]) {
    parts.push(ctx.seat === 0
      ? h('details', { class: 'ipl-lgoffer', 'data-k': 'lgoffer', open: !!lgState(el, s).open, ontoggle: (e) => { lgState(el, s).open = e.target.open; } },
        h('summary', {}, 'Rather play a league? Switch before match 1 starts'), leagueChooser(el, s, ctx))
      : h('p', { class: 'hint' }, `${ctx.names[0]} can still make this a league instead, until one of you locks in an XI.`));
  }
  const next = s.phase === 'series' && me && g.phase === 'result'
    ? h('button', { class: 'btn primary', 'data-k': 'next', onclick: () => ctx.send({ t: 'next' }) }, `Next: match ${se.no + 1}`) : null;
  parts.push(...matchParts(el, s, ctx, next));
  if (se.history.length) {
    parts.push(h('div', { class: 'ipl-hist' }, h('h4', {}, 'Series so far'),
      h('ul', {}, se.history.map((x) => h('li', {}, `Match ${x.no}: ${TEAMS[s.mine[x.winner]].id} won ${x.so ? 'a Super Over' : x.stars ? `on star players (${x.won[0]}–${x.won[1]} on positions)` : `${Math.max(...x.won)}–${Math.min(...x.won)}`}`)))));
  }
  parts.push(h('div', { class: 'ipl-cols' }, squadList(s, ta), squadList(s, tb)), allSquads(s));
  return h('div', {}, parts);
}

// ----- the league screens -----

/** The league picker's ticks (and whether its fold is open), kept between redraws for this season only. */
function lgState(el, s) {
  if (!el.__lg || el.__lg.key !== s.resets) el.__lg = { key: s.resets, picked: new Set(), open: false };
  return el.__lg;
}

/** Ticks for the teams in a league; your own team (and your friend's) are always in. */
function leagueChooser(el, s, ctx) {
  const fixed = s.duo ? [s.mine[0], s.mine[1]] : [s.mine[0]];
  const st = lgState(el, s);
  for (const t of fixed) st.picked.add(t);
  const n = st.picked.size;
  const left = LEAGUE_MIN - n;
  return h('div', { class: 'ipl-pick ipl-lgpick' },
    h('h3', {}, s.duo ? 'A league' : 'Or play a league'),
    h('p', { class: 'hint' }, `Pick at least ${LEAGUE_MIN} teams. Each plays every other twice, with 2 points for a win. The top four go to the playoffs: 1st v 2nd in Qualifier 1 (the winner goes to the final and the loser gets a second chance), 3rd v 4th in the Eliminator (the loser is out), then Qualifier 2 and the Final.`),
    h('div', { class: 'ipl-teamgrid', role: 'group', 'aria-label': 'Teams in the league' }, TEAMS.map((tm, i) => {
      const lock = fixed.includes(i);
      const on = st.picked.has(i);
      return h('label', { class: 'btn ipl-teambtn ipl-lgteam' + (on ? ' on' : '') },
        h('span', { class: 'ipl-lgrow' },
          h('input', {
            type: 'checkbox', checked: on, disabled: lock, 'data-k': `lg${i}`,
            onchange: (e) => { if (e.target.checked) st.picked.add(i); else st.picked.delete(i); draw(el); },
          }),
          teamTag(i)),
        h('small', {}, lock ? `${tm.name} (${i === s.mine[0] ? (ctx.seat === 0 ? 'you' : ctx.names[0]) : (ctx.seat === 1 ? 'you' : ctx.names[1])})` : tm.name));
    })),
    h('div', { class: 'ipl-act' },
      h('button', { type: 'button', class: 'btn small', 'data-k': 'lgall', onclick: () => { TEAMS.forEach((_, i) => st.picked.add(i)); draw(el); } }, 'All ten'),
      h('button', { type: 'button', class: 'btn small', 'data-k': 'lgnone', onclick: () => { st.picked = new Set(fixed); draw(el); } }, 'Clear')),
    h('p', { class: 'hint', 'aria-live': 'polite' }, left > 0
      ? `Tick ${left} more team${left === 1 ? '' : 's'}.`
      : `${n} teams: ${s.duo ? 'each of you plays' : 'you play'} ${2 * (n - 1)} league matches (${n * (n - 1)} in all), then the playoffs.`),
    h('button', {
      class: 'btn primary', 'data-k': 'lgstart', disabled: left > 0,
      onclick: () => ctx.send({ t: 'league', teams: [...st.picked].sort((a, b) => a - b) }),
    }, 'Start the league'));
}

/** Whether a team can still play another match this season. */
const stillIn = (L, t) => L.stage === 'league' || (L.stage === 'playoffs' && L.top.includes(t) && !L.po.some((p) => p.l === t && p.k !== 'q1'));

const formTag = (x) => h('span', { class: 'ipl-form ' + (x === 'W' ? 'w' : 'l'), 'aria-label': x === 'W' ? 'won' : 'lost' }, x);

function pointsTable(s, L) {
  const rows = standings(L, s.seed);
  const th = (x, title) => h('th', { scope: 'col' }, title ? h('abbr', { title }, x) : x);
  return h('div', { class: 'ipl-tablewrap' }, h('table', { class: 'ipl-points' },
    h('caption', {}, 'Points table'),
    h('thead', {}, h('tr', {}, th('#'), th('Team'), th('P', 'Played'), th('W', 'Won'), th('L', 'Lost'), th('Pts', 'Points'),
      th('Net', 'Positions won minus positions lost'), th('Form', 'Last five, latest on the right'))),
    h('tbody', {}, rows.map((r, i) => h('tr', { class: (i < 4 ? 'in4' : '') + (r.t === s.mine[0] ? ' mine' : s.duo && r.t === s.mine[1] ? ' mine1' : '') + (L.champ === r.t ? ' champ' : '') },
      h('td', {}, String(i + 1)),
      h('th', { scope: 'row' }, teamTag(r.t), L.champ === r.t ? ' 🏆' : ''),
      h('td', {}, String(r.p)), h('td', {}, String(r.w)), h('td', {}, String(r.l)),
      h('td', {}, h('b', {}, String(r.pts))),
      h('td', {}, r.net > 0 ? `+${r.net}` : String(r.net)),
      h('td', {}, h('span', { class: 'ipl-formcell' }, r.form.map(formTag))))))));
}

const resultWords = (r) => `${TEAMS[r.w].id} beat ${TEAMS[r.w === r.a ? r.b : r.a].id} ${r.so ? 'in a Super Over' : r.stars ? 'on star players' : `${Math.max(...r.won)}–${Math.min(...r.won)}`}`;

function playoffList(s, L) {
  const want = [
    ['q1', '1st v 2nd: the winner goes to the final'],
    ['el', '3rd v 4th: the loser is out'],
    ['q2', 'Loser of Qualifier 1 v winner of the Eliminator'],
    ['final', 'Winner of Qualifier 1 v winner of Qualifier 2'],
  ];
  return h('div', { class: 'ipl-po' }, h('h4', {}, 'Playoffs'),
    h('ol', {}, want.map(([k, note]) => {
      const p = L.po.find((x) => x.k === k);
      const live = L.g && L.g.k === k && L.g.phase !== 'result';
      return h('li', { class: p && p.w != null ? 'done' : live ? 'live' : '' },
        h('b', {}, STAGE_NAME[k]), ': ',
        p ? [teamTag(p.a), ' v ', teamTag(p.b)] : h('span', { class: 'hint' }, note),
        p && p.w != null ? h('span', {}, ` · ${TEAMS[p.w].id} won ${Math.max(...p.won)}–${Math.min(...p.won)}`) : live ? h('span', { class: 'hint' }, ' · playing now') : null);
    })));
}

function leagueView(el, s, ctx) {
  const L = s.league;
  const g = L.g;
  const me = ctx.seat === 0 || (ctx.seat === 1 && s.duo);
  const parts = [];
  const played = L.res.filter((r) => r.k === 'league').length;
  parts.push(h('div', { class: 'ipl-score' }, h('b', {}, L.stage === 'league' ? 'League stage' : L.stage === 'playoffs' ? 'Playoffs' : 'Season over'),
    h('span', { class: 'hint' }, ` · ${played} of ${L.fx.length} league matches played · ${L.teams.length} teams`)));
  if (L.champ != null) parts.push(h('p', { class: 'ipl-champ' }, '🏆 ', teamTag(L.champ), ` ${TEAMS[L.champ].name} are the champions!`));
  if (g) {
    const nf = nextFixture(L);
    const alive = [s.mine[0], ...(s.duo ? [s.mine[1]] : [])].some((t) => stillIn(L, t));
    const label = !nf || !alive ? 'See how the season ends' : g.k === 'league' && L.stage === 'playoffs' ? 'On to the playoffs' : 'Next match';
    const next = s.phase === 'league' && me && g.phase === 'result'
      ? h('button', { class: 'btn primary', 'data-k': 'next', onclick: () => ctx.send({ t: 'next' }) }, label) : null;
    parts.push(h('div', { class: 'ipl-lgmatch' },
      h('h3', {}, g.k === 'league' ? 'League match: ' : `${STAGE_NAME[g.k]}: `, teamTag(g.teams[0]), ' v ', teamTag(g.teams[1])),
      ...matchParts(el, s, ctx, next)));
  }
  if (L.stage !== 'league') parts.push(playoffList(s, L));
  parts.push(pointsTable(s, L), h('p', { class: 'hint' }, 'The top four (shaded) go to the playoffs. Ties on points go to net positions, then positions won.'));
  if (L.stage === 'league') {
    const soon = L.fx.slice(L.i + (g && g.phase !== 'result' ? 1 : 0), L.i + 7);
    if (soon.length) {
      parts.push(h('div', { class: 'ipl-hist' }, h('h4', {}, 'Coming up'),
        h('ul', {}, soon.map(([a, b]) => h('li', { class: hasHuman(s, { a, b }) ? 'mine' : '' }, teamTag(a), ' v ', teamTag(b))))));
    }
  }
  if (L.res.length) {
    parts.push(h('details', { class: 'ipl-hist', 'data-k': 'lgres' }, h('summary', {}, `All results (${L.res.length})`),
      h('ul', {}, L.res.slice().reverse().map((r) => h('li', { class: hasHuman(s, r) ? 'mine' : '' },
        h('small', {}, `${STAGE_NAME[r.k]} · `), resultWords(r))))));
  }
  parts.push(allSquads(s));
  return h('div', {}, parts);
}

/** The control that has the keyboard focus, so a redraw can give it back (draw replaces every element). */
function focusOf(el) {
  const a = document.activeElement;
  if (!a || a === el || !el.contains(a)) return null;
  return { k: a.getAttribute('data-k'), tag: a.tagName, label: a.getAttribute('aria-label') || a.textContent };
}
function refocus(el, f) {
  if (!f) return;
  const hit = (f.k && el.querySelector(`[data-k="${f.k}"]`))
    || [...el.querySelectorAll(f.tag)].find((x) => (x.getAttribute('aria-label') || x.textContent) === f.label);
  if (hit && !hit.disabled) hit.focus({ preventScroll: true });
}

function draw(el) {
  const s = el.__s;
  const ctx = el.__ctx;
  if (!s || !ctx) return;
  const me = ctx.seat === 0 || (ctx.seat === 1 && s.duo);
  let body;
  if (!ctx.ready && s.duo) body = h('p', { class: 'hint' }, 'The auction starts when your friend joins and picks a team.');
  else if (s.phase === 'teams') body = ctx.seat === 1 ? teamPicker(s, ctx, 'team') : h('p', { class: 'ipl-msg' }, `${TEAMS[s.mine[0]].name} is yours. Waiting for ${ctx.names[1]} to pick a team…`);
  else if (s.phase === 'auction' && s.lot) body = auctionView(el, s, ctx);
  else if (s.phase === 'rival') body = h('div', {}, ctx.seat === 0 ? [teamPicker(s, ctx, 'rival'), leagueChooser(el, s, ctx)] : null, allSquads(s, true));
  else if (s.league) body = leagueView(el, s, ctx);
  else if (s.series) body = seriesView(el, s, ctx);
  else body = h('p', { class: 'hint' }, 'Getting the auction ready…');
  const foot = h('div', { class: 'ipl-foot' },
    me && s.phase !== 'teams' && s.phase !== 'over' ? h('button', {
      class: 'btn small',
      onclick: () => { if (confirm('Start over with a fresh auction? This season’s squads and matches will be lost.')) ctx.send({ t: 'reset' }); },
    }, 'Start over') : null,
    h('span', { class: 'hint' }, ` ${s.resets ? `Started over ${s.resets === 1 ? 'once' : `${s.resets} times`}. ` : ''}${STATS_SOURCE}`));
  const focus = focusOf(el);
  const keyOf = (d) => d.getAttribute('data-k') || d.querySelector('summary')?.textContent;
  const opened = new Set([...el.querySelectorAll('details[open]')].map(keyOf));
  el.replaceChildren(h('div', { class: 'ipl' }, body, foot));
  for (const d of el.querySelectorAll('details')) if (opened.has(keyOf(d))) d.open = true;
  refocus(el, focus);
  schedule(el);
  tick(el);
}

/** The bidding clock with a friend: your own turn passes when your time is up, and a friend who has gone quiet is moved on. */
function tick(el) {
  const s = el.__s;
  const ctx = el.__ctx;
  if (!s || !ctx || !document.body.contains(el)) {
    if (el.__tick && !document.body.contains(el)) { clearInterval(el.__tick); el.__tick = null; }
    return;
  }
  if (!s.duo || s.phase !== 'auction' || !s.lot || !s.lot.at || !ctx.ready || ctx.seat == null) return;
  const lot = s.lot;
  const key = `${s.resets}:${s.round}:${s.li}:${lot.k}`;
  const left = CLOCK_MS - (ctx.now() - lot.at);
  const clock = el.querySelector('.ipl-clock');
  const mine = mustChoose(s, ctx.seat);
  if (clock) clock.textContent = mine ? `⏱ ${Math.max(0, Math.ceil(left / 1000))} s` : '';
  const clock2 = el.querySelector('.ipl-clock2');
  if (clock2) clock2.textContent = left > 0 ? `⏱ ${Math.ceil(left / 1000)} s` : 'moving on…';
  if (mine && left <= 0 && el.__autoKey !== key) {
    el.__autoKey = key;
    ctx.send({ t: 'pass', idle: true });
  }
  const other = 1 - ctx.seat;
  if (mustChoose(s, other) && left < -4000 && el.__waitKey !== key) {
    el.__waitKey = key;
    ctx.send({ t: 'timeout', seat: other, k: lot.k, p: lot.p });
  }
}
