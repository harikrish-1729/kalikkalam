// Signing in is optional. A signed-in player can carry on a game from any phone or computer,
// and gets a dashboard of games played, won and lost against each friend.
//
// Online: Firebase Authentication (Google, or email and password). Each player's own records live in
// the Realtime Database under users/<uid>, which only that player can read or write.
// Test mode (?local=1, or no Firebase settings): accounts and records are kept in this browser.
//
// Both give the same interface:
//   mode, user ({ uid, name, email } or null),
//   google() (not offered for now, see GOOGLE in me.js), signIn(email, password), signUp(name, email, password), reset(email), signOut(),
//   saveRoom(code, { game, at }), rooms(), record(key, entry), games(), prefs(), savePrefs({ theme, sound })
import { firebaseConfig } from './firebase-config.js';

const ROOMS_SHOWN = 40; // newest rooms kept in the "Continue playing" list
const GAMES_SHOWN = 2000; // newest finished games counted on the dashboard

const sortNewest = (list) => list.sort((a, b) => (b.at || 0) - (a.at || 0));

export async function getAccount(forceLocal = false) {
  const c = firebaseConfig || {};
  const acct = !forceLocal && c.apiKey && c.databaseURL ? await firebaseAccount(c) : localAccount();
  await acct.ready;
  return acct;
}

// ---------- online: Firebase ----------
async function firebaseAccount(config) {
  const { firebaseApp, SDK } = await import('./net/fb.js');
  const A = await import(`${SDK}/firebase-auth.js`);
  const D = await import(`${SDK}/firebase-database.js`);
  const app = firebaseApp(config);
  const auth = A.getAuth(app);
  const db = D.getDatabase(app);
  const toUser = (u) => (u ? { uid: u.uid, name: u.displayName || (u.email || '').split('@')[0] || 'Player', email: u.email || '' } : null);

  const api = { mode: 'firebase', user: null };
  api.ready = new Promise((resolve) => {
    A.onAuthStateChanged(auth, (u) => {
      api.user = toUser(u);
      resolve();
    });
  });
  const mine = (path) => D.ref(db, `users/${api.user.uid}/${path}`);
  const newest = async (path, n) => {
    const snap = await D.get(D.query(mine(path), D.orderByChild('at'), D.limitToLast(n)));
    const out = [];
    snap.forEach((c) => { out.push({ key: c.key, ...c.val() }); });
    return sortNewest(out);
  };

  Object.assign(api, {
    async google() {
      const cred = await A.signInWithPopup(auth, new A.GoogleAuthProvider());
      api.user = toUser(cred.user);
    },
    async signIn(email, password) {
      const cred = await A.signInWithEmailAndPassword(auth, email.trim(), password);
      api.user = toUser(cred.user);
    },
    async signUp(name, email, password) {
      const cred = await A.createUserWithEmailAndPassword(auth, email.trim(), password);
      await A.updateProfile(cred.user, { displayName: name.trim() });
      api.user = toUser(cred.user);
    },
    reset: (email) => A.sendPasswordResetEmail(auth, email.trim()),
    async signOut() {
      await A.signOut(auth);
      api.user = null;
    },
    saveRoom: (code, data) => D.update(mine(`rooms/${code}`), data),
    rooms: () => newest('rooms', ROOMS_SHOWN),
    record: (key, entry) => D.set(mine(`games/${key}`), entry),
    games: () => newest('games', GAMES_SHOWN),
    prefs: async () => (await D.get(mine('prefs'))).val() || {},
    savePrefs: (p) => D.update(mine('prefs'), p),
  });
  return api;
}

// ---------- test mode: this browser only ----------
// The signed-in account is kept per tab (so two test tabs can be two different players)
// and remembered for the next tab. Passwords are stored hashed, never as typed.
function localAccount() {
  const LIST = 'kk:acct:list';
  const ME = 'kk:acct:me';
  const accounts = () => JSON.parse(localStorage.getItem(LIST) || '{}');
  const fail = (code) => Object.assign(new Error(code), { code });
  const hash = async (text) => {
    if (!crypto.subtle) return `plain:${text.length}:${[...text].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7)}`;
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`kalikkalam:${text}`));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  };
  const okEmail = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
  const find = (uid) => Object.values(accounts()).find((a) => a.uid === uid) || null;
  const toUser = (a) => (a ? { uid: a.uid, name: a.name, email: a.email } : null);
  const remember = (uid) => {
    sessionStorage.setItem(ME, uid);
    localStorage.setItem(ME, uid);
  };
  const keyFor = (kind, k) => `kk:acct:${api.user.uid}:${kind}:${k}`;
  const scan = (kind) => {
    const pre = `kk:acct:${api.user.uid}:${kind}:`;
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(pre)) out.push({ key: k.slice(pre.length), ...JSON.parse(localStorage.getItem(k)) });
    }
    return sortNewest(out);
  };

  const api = {
    mode: 'local',
    user: toUser(find(sessionStorage.getItem(ME) || localStorage.getItem(ME))),
    ready: Promise.resolve(),
    async google() {
      throw fail('auth/test-mode-google');
    },
    async signIn(email, password) {
      const a = accounts()[email.trim().toLowerCase()];
      if (!a || a.pw !== (await hash(password))) throw fail('auth/invalid-credential');
      remember(a.uid);
      api.user = toUser(a);
    },
    async signUp(name, email, password) {
      const e = email.trim().toLowerCase();
      if (!okEmail(e)) throw fail('auth/invalid-email');
      if (password.length < 6) throw fail('auth/weak-password');
      const all = accounts();
      if (all[e]) throw fail('auth/email-already-in-use');
      const a = { uid: 'test-' + Math.random().toString(36).slice(2, 12), name: name.trim(), email: e, pw: await hash(password) };
      all[e] = a;
      localStorage.setItem(LIST, JSON.stringify(all));
      remember(a.uid);
      api.user = toUser(a);
    },
    async reset(email) {
      if (!okEmail(email.trim())) throw fail('auth/invalid-email');
    },
    async signOut() {
      sessionStorage.removeItem(ME);
      localStorage.removeItem(ME);
      api.user = null;
    },
    async saveRoom(code, data) {
      const k = keyFor('room', code);
      localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), ...data }));
    },
    rooms: async () => scan('room').slice(0, ROOMS_SHOWN),
    async record(key, entry) {
      localStorage.setItem(keyFor('game', key), JSON.stringify(entry));
    },
    games: async () => scan('game').slice(0, GAMES_SHOWN),
    prefs: async () => JSON.parse(localStorage.getItem(`kk:acct:${api.user.uid}:prefs`) || '{}'),
    async savePrefs(p) {
      const k = `kk:acct:${api.user.uid}:prefs`;
      localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), ...p }));
    },
  };
  return api;
}

/** A sign-in error in plain words. Returns '' when there is nothing to say (the player closed the window). */
export function authMessage(e) {
  const code = (e && e.code) || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return '';
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email and password don’t match. Check them, or create an account.';
    case 'auth/email-already-in-use':
      return 'There’s already an account with this email. Sign in instead.';
    case 'auth/weak-password':
      return 'Use at least 6 characters for the password.';
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'That email address doesn’t look right.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Couldn’t reach the server. Check your internet connection.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in window. Allow pop-ups for this site, or use email.';
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported':
      return 'Google sign-in doesn’t work in this browser (for example inside WhatsApp or Instagram). Open this page in Chrome or Safari, or use email.';
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return 'This way of signing in isn’t switched on yet. Ask the site owner.';
    case 'auth/unauthorized-domain':
      return 'Google sign-in isn’t allowed on this web address yet. Use email instead.';
    case 'auth/test-mode-google':
      return 'Google sign-in works on the live site. In test mode, use email and password.';
    default:
      return 'Couldn’t sign in. Please try again.';
  }
}
