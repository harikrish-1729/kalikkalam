// Online rooms backed by Firebase Realtime Database.
import { firebaseApp } from './fb.js';
import {
  getDatabase, ref, get, set, update, push, onValue, runTransaction, onDisconnect, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const clean = (v) => JSON.parse(JSON.stringify(v)); // Firebase rejects `undefined` values

export function create(config) {
  const app = firebaseApp(config);
  const db = getDatabase(app);
  let offset = 0;
  onValue(ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });

  return {
    mode: 'firebase',
    now: () => Date.now() + offset,

    async createRoom(code, game, data) {
      const res = await runTransaction(
        ref(db, `rooms/${code}/game`),
        (cur) => (cur === null ? game : undefined),
        { applyLocally: false },
      );
      if (!res.committed) return false;
      await update(ref(db, `rooms/${code}`), {
        seed: data.seed,
        created: serverTimestamp(),
        'players/p0': clean(data.p0),
      });
      return true;
    },

    async claimSeat(code, seatKey, player) {
      const res = await runTransaction(
        ref(db, `rooms/${code}/players/${seatKey}`),
        (cur) => (cur && cur.id !== player.id ? undefined : { ...(cur || {}), ...clean(player) }),
        { applyLocally: false },
      );
      return res.committed;
    },

    async get(code) {
      const s = await get(ref(db, `rooms/${code}`));
      return s.val();
    },

    watch(code, cb) {
      return onValue(ref(db, `rooms/${code}`), (s) => cb(s.val()), (err) => {
        console.error(err);
        cb(null);
      });
    },

    async push(code, move) {
      await push(ref(db, `rooms/${code}/moves`), { ...clean(move), at: serverTimestamp() });
    },

    async setLive(code, path, value) {
      await set(ref(db, `rooms/${code}/live/${path}`), value);
    },

    presence(code, seatKey) {
      const online = ref(db, `rooms/${code}/players/${seatKey}/online`);
      onValue(ref(db, '.info/connected'), (s) => {
        if (s.val() !== true) return;
        // Refused only when this seat belongs to an account that isn't signed in here; play still works.
        onDisconnect(online).set(false).catch(() => {});
        set(online, true).catch(() => {});
      });
    },
  };
}
