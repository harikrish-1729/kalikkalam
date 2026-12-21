// Test mode: rooms live in localStorage, so two tabs of the same browser can play.
const PREFIX = 'kk:local:';

export function create() {
  const read = (code) => JSON.parse(localStorage.getItem(PREFIX + code) || 'null');
  const listeners = new Map();

  const notify = (code) => {
    const set = listeners.get(code);
    if (!set) return;
    for (const cb of set) cb(read(code));
  };
  const write = (code, room) => {
    localStorage.setItem(PREFIX + code, JSON.stringify(room));
    notify(code);
  };

  // Changes made in other tabs arrive as `storage` events.
  window.addEventListener('storage', (e) => {
    if (e.key && e.key.startsWith(PREFIX)) notify(e.key.slice(PREFIX.length));
  });

  let n = 0;
  return {
    mode: 'local',
    now: () => Date.now(),

    async createRoom(code, game, data) {
      if (read(code)) return false;
      write(code, { game, seed: data.seed, created: Date.now(), players: { p0: data.p0 } });
      return true;
    },

    async claimSeat(code, seatKey, player) {
      const r = read(code);
      if (!r) return false;
      r.players = r.players || {};
      const cur = r.players[seatKey];
      if (cur && cur.id !== player.id) return false;
      r.players[seatKey] = { ...(cur || {}), ...player };
      write(code, r);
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
      const r = read(code);
      if (!r) return;
      r.moves = r.moves || {};
      const key = String(Date.now()).padStart(15, '0') + String(n++).padStart(4, '0') + Math.random().toString(36).slice(2, 6);
      r.moves[key] = { ...move, at: Date.now() };
      write(code, r);
    },

    async setLive(code, path, value) {
      const r = read(code);
      if (!r) return;
      const parts = path.split('/');
      let o = (r.live = r.live || {});
      for (const p of parts.slice(0, -1)) o = o[p] = o[p] || {};
      o[parts[parts.length - 1]] = value;
      write(code, r);
    },

    presence() {},
  };
}
