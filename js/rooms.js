// Reading a room: its settings, who sits where, and the game rebuilt from its moves.
// Used by the room page and by the "Continue playing" list and dashboard.
import { rngFor } from './rng.js';

export const movesOf = (room) => {
  const all = (room && room.moves) || {};
  return Object.keys(all).sort().map((k) => all[k]);
};

/** A game's settings: its defaults, overridden by the room's first "setup" move. */
export function roomOpts(game, moves) {
  const opts = {};
  for (const o of game.options || []) opts[o.key] = o.default;
  const setup = moves.find((m) => m && m.t === 'setup' && m.by === 0);
  return { ...opts, ...((setup && setup.opts) || {}) };
}

/** Which seat (0 or 1) belongs to this browser's player id, or to this signed-in account. */
export function seatOf(room, id, uid = null) {
  if (!room || !room.players) return null;
  for (const s of [0, 1]) {
    const p = room.players['p' + s];
    if (p && ((id && p.id === id) || (uid && p.uid === uid))) return s;
  }
  return null;
}

/**
 * Rebuild the game from the room's move list. Both players run the same
 * moves through the same rules, so they always see the same board.
 * `lastBy` is the seat that made the last move. `ended` lists every finished round: its winner (null for a draw), when it ended,
 * and the game's own summary of it (Guess the Movie: the points).
 */
export function replay(game, room, safe = false) {
  // Moves are tried on a copy, so a refused move can't leave the board half changed. A game that promises never to
  // change the state when it refuses a move (inPlace) skips the copy; if one of its moves ever throws, start again
  // the careful way.
  const inPlace = !safe && game.inPlace === true;
  const moves = movesOf(room);
  const opts = roomOpts(game, moves);
  let round = 0;
  let applied = 0;
  let draws = 0;
  const wins = [0, 0];
  const ended = [];
  let lastBy = null;
  let st = game.init(rngFor(room.seed, 0), 0, opts);
  for (const m of moves) {
    if (!m || typeof m !== 'object' || m.t === 'setup') continue;
    if (m.t === 'new') {
      if (game.status(st).over) {
        round++;
        applied++;
        st = game.init(rngFor(room.seed, round), round % 2, opts, st);
      }
      continue;
    }
    if (m.by !== 0 && m.by !== 1) continue;
    if (game.status(st).over) continue;
    let next = null;
    try {
      next = game.apply(inPlace ? st : structuredClone(st), m, m.by);
    } catch (e) {
      if (inPlace) return replay(game, room, true);
      console.warn('Ignoring a move that could not be applied', m, e);
    }
    if (!next) continue;
    st = next;
    applied++;
    lastBy = m.by;
    const s = game.status(st);
    if (s.over) {
      const winner = s.winner === 0 || s.winner === 1 ? s.winner : null;
      if (winner == null) draws++;
      else wins[winner]++;
      ended.push({ round, winner, at: Number(m.at) || 0, summary: game.summary ? game.summary(st) : null });
    }
  }
  return { st, round, applied, wins, draws, opts, ended, lastBy };
}

/** Names for the two seats, with stand-ins for empty ones. */
export const namesOf = (room) => {
  const p = (room && room.players) || {};
  return [p.p0?.name || 'Player 1', p.p1?.name || 'Player 2'];
};
