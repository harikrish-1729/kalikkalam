// Test mode and single-player rooms: rooms live in localStorage, so two tabs of the same browser can play.
// The room itself (game, seed, players) has one key; every move and every live value has a key of its
// own, so two tabs writing at the same moment never undo each other's write.
const PREFIX = 'kk:local:';
const MAX_AGE = 14 * 24 * 3600 * 1000; // rooms older than two weeks are cleared away

const roomKey = (code) => PREFIX + code;
const subKey = (code, kind, k) => `${PREFIX}${code}:${kind}:${k}`;
const codeOfKey = (key) => key.slice(PREFIX.length).split(':')[0];
const parse = (v) => {
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};

function allKeys() {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(PREFIX)) out.push(k);
  }
  return out;
}

/** The room as stored, without its moves and live values. */
const readRoom = (code) => parse(localStorage.getItem(roomKey(code)));

/** The whole room: the stored room plus its moves and live values. */
function read(code) {
  const room = readRoom(code);
  if (!room) return null;
  const pre = PREFIX + code + ':';
  for (const k of allKeys()) {
    if (!k.startsWith(pre)) continue;
    const [kind, ...rest] = k.slice(pre.length).split(':');
    const v = parse(localStorage.getItem(k));
    if (v == null) continue;
    if (kind === 'm') {
      (room.moves = room.moves || {})[rest.join(':')] = v;
    } else if (kind === 'l') {
      const parts = rest.join(':').split('/');
      let o = (room.live = room.live || {});
      for (const p of parts.slice(0, -1)) o = o[p] = o[p] || {};
      o[parts[parts.length - 1]] = v;
    }
  }
  return room;
}

/**
 * Clear away rooms older than two weeks. When storage is full (`squeeze`), the older half of the
 * rooms go as well, except the room in `keep`. Returns how many rooms were removed.
 */
function prune(keep = null, squeeze = false) {
  const keys = allKeys();
  const rooms = keys
    .filter((k) => !k.slice(PREFIX.length).includes(':'))
    .map((k) => [codeOfKey(k), (parse(localStorage.getItem(k)) || {}).created || 0])
    .filter(([c]) => c !== keep)
    .sort((a, b) => a[1] - b[1]);
  const cutoff = Date.now() - MAX_AGE;
  const half = squeeze ? Math.ceil(rooms.length / 2) : 0;
  const gone = new Set(rooms.filter(([, t], i) => t < cutoff || i < half).map(([c]) => c));
  // Moves left behind by a room that no longer exists go too.
  const live = new Set(keys.filter((k) => !k.slice(PREFIX.length).includes(':')).map(codeOfKey));
  for (const k of keys) {
    const c = codeOfKey(k);
    if (gone.has(c) || !live.has(c)) localStorage.removeItem(k);
  }
  for (const c of gone) localStorage.removeItem('kk:id:' + c);
  return gone.size;
}

export function create() {
  const listeners = new Map();

  const notify = (code) => {
    const set = listeners.get(code);
    if (!set || !set.size) return;
    const room = read(code);
    for (const cb of set) cb(room);
  };
  // Write one key. If storage is full, clear away old rooms and try once more.
  const store = (code, key, value) => {
    const v = JSON.stringify(value);
    try {
      localStorage.setItem(key, v);
    } catch (e) {
      if (!prune(code, true)) throw e;
      localStorage.setItem(key, v);
    }
  };

  try {
    prune();
  } catch {
    // Storage can be off (private browsing); rooms simply won't be cleared.
  }

  // Changes made in other tabs arrive as `storage` events.
  window.addEventListener('storage', (e) => {
    if (e.key && e.key.startsWith(PREFIX)) notify(codeOfKey(e.key));
  });

  let n = 0;
  return {
    mode: 'local',
    now: () => Date.now(),

    async createRoom(code, game, data) {
      if (readRoom(code)) return false;
      store(code, roomKey(code), { game, seed: data.seed, created: Date.now(), players: { p0: data.p0 } });
      notify(code);
      return true;
    },

    async claimSeat(code, seatKey, player) {
      const r = readRoom(code);
      if (!r) return false;
      r.players = r.players || {};
      const cur = r.players[seatKey];
      if (cur && cur.id !== player.id) return false;
      r.players[seatKey] = { ...(cur || {}), ...player };
      store(code, roomKey(code), r);
      notify(code);
      return true;
    },

    async get(code) {
      return read(code);
    },

    watch(code, cb) {
      if (!listeners.has(code)) listeners.set(code, new Set());
      listeners.get(code).add(cb);
      setTimeout(() => cb(read(code)));
      return () => listeners.get(code).delete(cb);
    },

    async push(code, move) {
      if (!readRoom(code)) return;
      const key = String(Date.now()).padStart(15, '0') + String(n++).padStart(4, '0') + Math.random().toString(36).slice(2, 6);
      store(code, subKey(code, 'm', key), { ...move, at: Date.now() });
      notify(code);
    },

    async setLive(code, path, value) {
      if (!readRoom(code)) return;
      store(code, subKey(code, 'l', path), value);
      notify(code);
    },

    presence() {},
  };
}
