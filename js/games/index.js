// Every game is a plain object with the same shape:
//   id, name, icon, type, blurb, rules[], kerala?, ml? (Malayalam name), live?
//   init(rng, first, opts?, prev?) -> a fresh game state; `first` is the seat (0 or 1) who starts,
//                            opts the room's settings, prev the state at the end of the last game
//   options?[], prepare?(opts), soloOver?(state), roundWord? -> games with a setup screen (see movies/)
//   result?(ended, seat, names, solo) -> { kind: 'win' | 'lose' | 'draw', sub } for the end-of-game popup
//   soloStats?(list)       -> the dashboard's line about this game's solo results
//   soloScore?(entry)      -> how one solo result reads in the dashboard's recent list
//   apply(state, move, by) -> the new state, or null if the move isn't allowed
//   inPlace?               -> true if apply never changes the state when it refuses a move: the replay then skips
//                            copying the state before every move (worth it for big states, such as IPL Auction's)
//   status(state)          -> { over, winner: 0 | 1 | null, turn: 0 | 1 | null }
//   render(el, state, ctx) -> draws the board into `el`; ctx.send(move) plays a move
//   roles?(state), score?(state), note?(state, ctx), overNote?(state, ctx)
//   summary?(state)        -> numbers kept on the dashboard when a game ends, e.g. { pts: [5, 3], max: 50 }
//   progress?(state)       -> how far a game has got, for the "Continue playing" list, e.g. "Movie 3 of 10"
//   cheer?(prev, next, seat) -> called after seat's own move: 'nice' or 'great' for a good one (a pair, a box, a capture),
//                            'miss' for a wrong guess (ends a run of good moves), else null
import memory from './memory.js';
import word from './word.js';
import tictactoe from './tictactoe.js';
import ultimate from './ultimate.js';
import connect4 from './connect4.js';
import checkers from './checkers.js';
import dots from './dots.js';
import pallanguzhi from './pallanguzhi.js';
import aadupuli from './aadupuli.js';
import vadamvali from './vadamvali.js';
import movies from './movies/index.js';
import kazhutha from './kazhutha.js';
import ipl from './ipl/index.js';

export const GAMES = [movies, ipl, memory, word, tictactoe, ultimate, connect4, checkers, dots, pallanguzhi, aadupuli, kazhutha, vadamvali];

export const byId = (id) => GAMES.find((g) => g.id === id) || null;
