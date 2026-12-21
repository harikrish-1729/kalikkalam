// Every game is a plain object with the same shape:
//   id, name, icon, type, blurb, rules[], kerala?, ml? (Malayalam name), live?
//   init(rng, first)       -> a fresh game state; `first` is the seat (0 or 1) who starts
//   apply(state, move, by) -> the new state, or null if the move isn't allowed
//   status(state)          -> { over, winner: 0 | 1 | null, turn: 0 | 1 | null }
//   render(el, state, ctx) -> draws the board into `el`; ctx.send(move) plays a move
//   roles?(state), score?(state), note?(state, ctx), overNote?(state, ctx)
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

export const GAMES = [memory, word, tictactoe, ultimate, connect4, checkers, dots, pallanguzhi, aadupuli, vadamvali];

export const byId = (id) => GAMES.find((g) => g.id === id) || null;
