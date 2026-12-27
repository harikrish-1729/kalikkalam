// IPL Auction: the league after the auction. Every team picked plays every other twice, then the top four play
// IPL-style playoffs: Qualifier 1 (1st v 2nd, the winner goes to the final), the Eliminator (3rd v 4th, the loser is
// out), Qualifier 2 (Q1's loser v the Eliminator's winner) and the Final.
// Everything here is a pure function of the state and the room's seed, so every browser works out the same league.

import { chance } from './engine.js';

export const LEAGUE_MIN = 4;
export const WIN_PTS = 2;
export const STAGE_NAME = { league: 'League', q1: 'Qualifier 1', el: 'Eliminator', q2: 'Qualifier 2', final: 'Final' };

/** Every team plays every other twice: the circle method for the first half, then the same rounds with home and
 * away swapped. Teams are put in a seeded order first, so the fixture list is different every season. */
export function makeFixtures(teams, seed) {
  const list = teams.slice().sort((a, b) => chance(seed, 61, a) - chance(seed, 61, b) || a - b);
  if (list.length % 2) list.push(-1); // a bye
  const n = list.length;
  const rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const round = [];
    for (let i = 0; i < n / 2; i++) {
      const a = list[i], b = list[n - 1 - i];
      if (a >= 0 && b >= 0) round.push(r % 2 ? [b, a] : [a, b]);
    }
    rounds.push(round);
    list.splice(1, 0, list.pop()); // keep the first, turn the rest
  }
  const first = rounds.flat();
  const second = rounds.flat().map(([a, b]) => [b, a]);
  return [...first, ...second];
}

export function newTable(teams) {
  const tab = {};
  for (const t of teams) tab[t] = { p: 0, w: 0, l: 0, pts: 0, net: 0, pf: 0, form: [] };
  return tab;
}

/** The points table, best first: points, then net positions (won minus lost, like net run rate), then positions won,
 * then a seeded draw so nothing depends on the team's number. */
export function standings(L, seed) {
  return L.teams.map((t) => ({ t, ...L.tab[t] }))
    .sort((x, y) => y.pts - x.pts || y.net - x.net || y.pf - x.pf || chance(seed, 177, y.t) - chance(seed, 177, x.t));
}

/** The next match to play: a league fixture, then the playoffs as they are made; null once the final is played. */
export function nextFixture(L) {
  if (L.stage === 'league') {
    const f = L.fx[L.i];
    return f ? { k: 'league', a: f[0], b: f[1] } : null;
  }
  if (L.stage === 'playoffs') {
    const p = L.po.find((x) => x.w == null);
    return p ? { k: p.k, a: p.a, b: p.b } : null;
  }
  return null;
}

/** Records a result. `sides` are the two teams as they played (side 0, side 1), `res` is playMatch's answer. */
export function record(L, k, sides, res, seed) {
  const w = sides[res.winner], l = sides[1 - res.winner];
  const entry = { k, a: sides[0], b: sides[1], w, won: res.won.slice(), ...(res.so ? { so: true } : {}), ...(res.starsBy ? { stars: true } : {}) };
  L.res.push(entry);
  if (k === 'league') {
    sides.forEach((t, x) => {
      const row = L.tab[t];
      row.p++;
      row.pf += res.won[x];
      row.net += res.won[x] - res.won[1 - x];
      if (t === w) { row.w++; row.pts += WIN_PTS; } else row.l++;
      row.form.push(t === w ? 'W' : 'L');
      if (row.form.length > 5) row.form.shift();
    });
    L.i++;
    if (L.i >= L.fx.length) startPlayoffs(L, seed);
    return;
  }
  const p = L.po.find((x) => x.k === k && x.w == null);
  p.w = w;
  p.l = l;
  p.won = res.won.slice();
  const by = (key) => L.po.find((x) => x.k === key);
  const q1 = by('q1'), el = by('el');
  if (q1.w != null && el.w != null && !by('q2')) L.po.push({ k: 'q2', a: q1.l, b: el.w });
  const q2 = by('q2');
  if (q2 && q2.w != null && !by('final')) L.po.push({ k: 'final', a: q1.w, b: q2.w });
  const fin = by('final');
  if (fin && fin.w != null) {
    L.champ = fin.w;
    L.stage = 'done';
  }
}

function startPlayoffs(L, seed) {
  const top = standings(L, seed).slice(0, 4).map((r) => r.t);
  L.top = top;
  L.stage = 'playoffs';
  L.po = [{ k: 'q1', a: top[0], b: top[1] }, { k: 'el', a: top[2], b: top[3] }];
}

/** Where a team finished: 0 champions, 1 lost the final, 2 out in Qualifier 2, 3 out in the Eliminator, then 4 + its
 * league place for the rest. Lower is better; no two teams share a number. */
export function finish(L, t, seed) {
  if (L.champ === t) return 0;
  const lostIn = (key) => L.po.some((p) => p.k === key && p.l === t);
  if (lostIn('final')) return 1;
  if (lostIn('q2')) return 2;
  if (lostIn('el')) return 3;
  return 4 + standings(L, seed).findIndex((r) => r.t === t);
}

const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'];
export const ordinal = (i) => ORD[i] || `${i + 1}th`;

/** A team's season in words: "went out in Qualifier 2" for "You …", or short ("out in Qualifier 2") for the dashboard. */
export function finishWords(L, t, seed, short = false) {
  const f = finish(L, t, seed);
  if (f === 0) return 'won the cup';
  if (f === 1) return 'lost the final';
  if (f === 2) return short ? 'out in Qualifier 2' : 'went out in Qualifier 2';
  if (f === 3) return short ? 'out in the Eliminator' : 'went out in the Eliminator';
  return short ? `${ordinal(f - 4)} of ${L.teams.length}` : `finished ${ordinal(f - 4)} of ${L.teams.length} in the league`;
}
