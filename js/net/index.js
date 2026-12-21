import { firebaseConfig } from '../firebase-config.js';

/**
 * Picks how rooms are shared between players:
 * - Firebase Realtime Database when js/firebase-config.js is filled in (real online play)
 * - localStorage otherwise (test mode: tabs of the same browser only)
 *
 * Both return the same interface:
 *   mode, now(), createRoom(code, game, data), claimSeat(code, seatKey, player),
 *   get(code), watch(code, cb), push(code, move), setLive(code, path, value), presence(code, seatKey)
 */
export async function getNet(forceLocal = false) {
  const c = firebaseConfig || {};
  if (!forceLocal && c.apiKey && c.databaseURL) {
    const m = await import('./firebase.js');
    return m.create(c);
  }
  const m = await import('./local.js');
  return m.create();
}
