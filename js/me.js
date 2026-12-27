// The signed-in player's pages: signing in, the dashboard, and the "Continue playing" list.
import { GAMES, byId } from './games/index.js';
import { authMessage } from './account.js';
import { movesOf, roomOpts, seatOf, replay, namesOf } from './rooms.js';
import { h, toast } from './ui.js';
import { currentTheme, themeOf, openThemePicker } from './theme.js';

// Sign-in with Google is off for now: players sign up with an email address and a password.
// To offer it, turn on Google in Firebase (Authentication → Sign-in method), add the site's
// domain under Authentication → Settings → Authorized domains, and set this to true.
const GOOGLE = false;

const GOOGLE_G = () => {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 48 48');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'g-logo');
  for (const [fill, d] of [
    ['#EA4335', 'M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z'],
    ['#4285F4', 'M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z'],
    ['#FBBC05', 'M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z'],
    ['#34A853', 'M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z'],
  ]) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('fill', fill);
    p.setAttribute('d', d);
    s.append(p);
  }
  return s;
};

// ---------- signing in ----------
/**
 * env: { account, mount, home: url of the games list, dashUrl, setName, done() (go back where the player was) }
 */
export function loginPage(env) {
  const { account } = env;
  document.title = 'Sign in · Kalikkalam';
  if (account.user) {
    env.mount(h('section', { class: 'panel auth' },
      h('h1', {}, 'You’re signed in'),
      h('p', {}, 'Signed in as ', h('b', {}, account.user.name), account.user.email ? ` (${account.user.email})` : '', '.'),
      h('div', { class: 'row' },
        h('a', { class: 'btn primary', href: env.dashUrl }, 'My games and scores'),
        h('button', { class: 'btn', onclick: () => signOut(env) }, 'Sign out')),
      h('p', {}, h('a', { class: 'back', href: env.home }, '← All games'))));
    return;
  }

  let mode = 'in'; // 'in' = sign in, 'up' = create account
  const err = h('p', { class: 'auth-err', role: 'alert' });
  const nameIn = h('input', { id: 'acname', maxlength: 20, autocomplete: 'nickname', placeholder: 'e.g. Anu' });
  const emailIn = h('input', { id: 'acemail', type: 'email', autocomplete: 'email', inputmode: 'email', placeholder: 'you@example.com', required: true });
  const pwIn = h('input', { id: 'acpw', type: 'password', autocomplete: 'current-password', minlength: 6, required: true });
  const nameField = h('div', { class: 'field' }, h('label', { for: 'acname' }, 'Your name (your friends see this)'), nameIn);
  const submit = h('button', { class: 'btn primary big' }, 'Sign in');
  const forgot = h('button', { type: 'button', class: 'linkbtn', onclick: () => resetPw() }, 'Forgot your password?');
  const tabIn = h('button', { type: 'button', role: 'tab', onclick: () => setMode('in') }, 'Sign in');
  const tabUp = h('button', { type: 'button', role: 'tab', onclick: () => setMode('up') }, 'Create account');

  const busy = (on) => {
    for (const b of [submit, gbtn, tabIn, tabUp]) if (b) b.disabled = on;
  };
  const setMode = (m) => {
    mode = m;
    nameField.hidden = m !== 'up';
    nameIn.required = m === 'up';
    forgot.hidden = m !== 'in';
    submit.textContent = m === 'up' ? 'Create account' : 'Sign in';
    pwIn.autocomplete = m === 'up' ? 'new-password' : 'current-password';
    tabIn.setAttribute('aria-selected', String(m === 'in'));
    tabUp.setAttribute('aria-selected', String(m === 'up'));
    err.textContent = '';
  };
  const finish = () => {
    env.setName(account.user.name);
    env.done();
  };
  const fail = (e) => {
    console.warn(e);
    err.textContent = authMessage(e);
    busy(false);
  };

  const gbtn = !GOOGLE ? null : h('button', {
    type: 'button',
    class: 'btn gbtn',
    onclick: async () => {
      err.textContent = '';
      busy(true);
      try {
        await account.google();
        finish();
      } catch (e) {
        fail(e);
      }
    },
  }, GOOGLE_G(), 'Continue with Google');

  async function resetPw() {
    err.textContent = '';
    if (!emailIn.value.trim()) {
      err.textContent = 'Type your email address above first.';
      emailIn.focus();
      return;
    }
    try {
      await account.reset(emailIn.value);
      toast('If there’s an account for that email, a reset link is on its way.');
    } catch (e) {
      fail(e);
    }
  }

  const form = h('form', {
    class: 'auth-form',
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      if (mode === 'up' && !nameIn.value.trim()) {
        err.textContent = 'Type the name your friends will see.';
        nameIn.focus();
        return;
      }
      busy(true);
      try {
        if (mode === 'up') await account.signUp(nameIn.value, emailIn.value, pwIn.value);
        else await account.signIn(emailIn.value, pwIn.value);
        finish();
      } catch (e2) {
        fail(e2);
      }
    },
  },
  nameField,
  h('div', { class: 'field' }, h('label', { for: 'acemail' }, 'Email'), emailIn),
  h('div', { class: 'field' }, h('label', { for: 'acpw' }, 'Password (at least 6 characters)'), pwIn),
  err,
  submit,
  forgot);

  // Google sign-in is blocked inside the WhatsApp and Instagram in-app browsers.
  const inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\//i.test(navigator.userAgent);
  env.mount(h('section', { class: 'panel auth' },
    h('h1', {}, 'Sign in'),
    h('p', { class: 'hint' }, 'Signing in keeps your games and scores, so you can carry on a game from any phone or computer. You can still play without it.'),
    account.mode === 'local' ? h('p', { class: 'banner' }, h('b', {}, 'Test mode. '), 'Accounts are kept in this browser only.') : null,
    GOOGLE && inApp ? h('p', { class: 'banner' }, 'Google sign-in doesn’t work inside WhatsApp or Instagram. Open this page in Chrome or Safari, or use email below.') : null,
    gbtn,
    GOOGLE ? h('p', { class: 'auth-or' }, h('span', {}, 'or with email')) : null,
    h('div', { class: 'tabs', role: 'tablist' }, tabIn, tabUp),
    form,
    h('p', {}, h('a', { class: 'back', href: env.home }, '← Back to the games'))));
  setMode('in');
}

async function signOut(env) {
  try {
    await env.account.signOut();
  } catch (e) {
    console.warn(e);
  }
  location.href = env.home;
}

// ---------- rooms in progress ----------
/** Everything the lists need about one room, read fresh from the server. Null if it's gone. */
async function roomInfo(net, code, uid) {
  const room = await net.get(code);
  const game = room && byId(room.game);
  if (!game) return null;
  const opts = roomOpts(game, movesOf(room));
  // Only the film list: the room's display language matters inside the room, not in these lists.
  if (game.load) await game.load({ lang: opts.lang });
  const v = replay(game, room);
  const players = room.players || {};
  const solo = v.opts.mode === 'solo';
  return {
    code, game, v,
    st: game.status(v.st),
    seat: seatOf(room, null, uid),
    names: namesOf(room),
    solo,
    ready: solo ? !!players.p0 : !!(players.p0 && players.p1),
    hasFriend: !!players.p1,
  };
}

function roomLine(info) {
  const { st, seat, names, solo, ready, game, v } = info;
  const parts = [];
  if (game.progress) parts.push(game.progress(v.st));
  if (!ready) parts.push('waiting for your friend to join');
  else if (solo) {
    if (!parts.length) parts.push('in progress');
  } else if (st.turn === seat) parts.push('your turn');
  else if (st.turn != null) parts.push(`${names[st.turn]}’s turn`);
  else if (!parts.length) parts.push('in progress');
  const text = parts.join(' · ');
  return {
    who: solo ? 'On your own' : info.hasFriend ? `with ${names[1 - seat]}` : 'Friend not joined yet',
    text: text.charAt(0).toUpperCase() + text.slice(1),
    mine: ready && (solo || st.turn === seat),
  };
}

/**
 * The player's unfinished games, newest first, as cards that open the room.
 * Fills `box` when the rooms have loaded; `max` limits how many are shown.
 */
export async function fillContinue(box, env, max = 50) {
  const { net, account, roomUrl } = env;
  const uid = account.user.uid;
  let list = [];
  try {
    const rooms = await account.rooms();
    const infos = await Promise.all(rooms.map((r) => roomInfo(net, r.key, uid).catch(() => null)));
    list = infos.filter((x) => x && x.seat != null && !x.st.over).slice(0, max);
  } catch (e) {
    console.warn(e);
    box.replaceChildren(h('p', { class: 'hint' }, 'Couldn’t load your games just now.'));
    return 0;
  }
  if (!list.length) {
    box.replaceChildren(h('p', { class: 'hint' }, 'No games in progress. If a game gets interrupted, you can carry on from here.'));
    return 0;
  }
  box.replaceChildren(h('div', { class: 'cont' }, list.map((info) => {
    const line = roomLine(info);
    return h('a', { class: 'cont-card' + (line.mine ? ' mine' : ''), href: roomUrl(info.code) },
      h('span', { class: 'gicon', 'aria-hidden': 'true' }, info.game.icon),
      h('span', { class: 'cont-main' },
        h('b', {}, info.game.name),
        h('span', { class: 'cont-who' }, line.who),
        h('span', { class: 'cont-st' }, line.text)),
      h('span', { class: 'cont-go' }, 'Continue →'));
  })));
  return list.length;
}

// ---------- dashboard ----------
const RESULT_WORD = { win: 'Won', loss: 'Lost', draw: 'Draw' };

function when(at) {
  if (!at) return '';
  const d = new Date(at);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '–');

/** Totals of won, lost and drawn for a list of games against friends. */
function tally(list) {
  const t = { played: list.length, win: 0, loss: 0, draw: 0 };
  for (const g of list) if (t[g.result] != null) t[g.result]++;
  return t;
}

const table = (head, rows, cls = '') => h('div', { class: 'dash-scroll' }, h('table', { class: 'dash-table ' + cls },
  h('thead', {}, h('tr', {}, head.map((c, i) => h('th', { scope: 'col', class: i ? 'n' : '' }, c)))),
  h('tbody', {}, rows)));

/** "Theme: Retro · Change", kept up to date when the player picks another. */
function themeLine() {
  const name = h('b', {}, themeOf(currentTheme()).name);
  let shown = false;
  const show = () => {
    if (name.isConnected) shown = true;
    else if (shown) return window.removeEventListener('kk:theme', show); // the dashboard was left
    name.textContent = themeOf(currentTheme()).name;
  };
  window.addEventListener('kk:theme', show);
  return h('p', { class: 'dash-pref' }, h('span', {}, 'Theme: ', name, ' (saved in your account)'),
    h('button', { type: 'button', class: 'btn', onclick: () => openThemePicker() }, '🎨 Change theme'));
}

/** env: { net, account, mount, home, roomUrl, loginUrl } */
export async function dashboard(env) {
  const { account } = env;
  document.title = 'My games · Kalikkalam';
  if (!account.user) {
    location.replace(env.loginUrl);
    return;
  }
  const contBox = h('div', {}, h('p', { class: 'hint' }, 'Loading your games…'));
  const statsBox = h('div', {}, h('p', { class: 'loading' }, 'Loading your scores…'));
  env.mount(h('section', { class: 'dash' },
    h('div', { class: 'room-top' },
      h('a', { class: 'back', href: env.home }, '← All games'),
      h('h1', {}, 'Hello, ', account.user.name),
      h('button', { class: 'btn', onclick: () => signOut(env) }, 'Sign out')),
    themeLine(),
    h('h2', { class: 'sec' }, 'Continue playing'),
    contBox,
    statsBox));

  fillContinue(contBox, env);

  let games;
  try {
    games = await account.games();
  } catch (e) {
    console.warn(e);
    statsBox.replaceChildren(h('p', { class: 'hint' }, 'Couldn’t load your scores just now. Check your connection and reload.'));
    return;
  }
  const vs = games.filter((g) => g.result !== 'solo');
  const solo = games.filter((g) => g.result === 'solo');
  if (!games.length) {
    statsBox.replaceChildren(h('h2', { class: 'sec' }, 'Your scores'),
      h('p', { class: 'hint' }, 'No finished games yet. Play while signed in, and your wins and losses against each friend show up here.'));
    return;
  }

  // Totals
  const t = tally(vs);
  const tile = (n, label, cls = '') => h('div', { class: 'tile ' + cls }, h('b', {}, String(n)), h('span', {}, label));
  const tiles = h('div', { class: 'tiles' },
    tile(t.played, t.played === 1 ? 'game with friends' : 'games with friends'),
    tile(t.win, 'won', t.win ? 'win' : ''),
    tile(t.loss, 'lost', t.loss ? 'loss' : ''),
    tile(t.draw, t.draw === 1 ? 'draw' : 'draws'),
    tile(pct(t.win, t.played), 'win rate'),
    solo.length ? tile(solo.length, solo.length === 1 ? 'game on your own' : 'games on your own') : null);

  // Against each friend: by account when they were signed in, else by name.
  const friends = new Map();
  for (const g of vs) {
    const key = g.oppUid || `name:${String(g.opp || 'Player').toLowerCase()}`;
    if (!friends.has(key)) friends.set(key, { name: g.opp || 'Player', list: [] });
    friends.get(key).list.push(g); // newest first, so the first name seen is the latest
  }
  const friendRows = [...friends.values()]
    .map((f) => ({ ...f, t: tally(f.list), last: f.list[0].at }))
    .sort((a, b) => b.t.played - a.t.played || b.last - a.last)
    .map((f) => h('tr', {},
      h('th', { scope: 'row' }, f.name),
      h('td', { class: 'n' }, String(f.t.played)),
      h('td', { class: 'n' + (f.t.win ? ' win' : '') }, String(f.t.win)),
      h('td', { class: 'n' + (f.t.loss ? ' loss' : '') }, String(f.t.loss)),
      h('td', { class: 'n' }, String(f.t.draw)),
      h('td', { class: 'n muted' }, when(f.last))));

  // By game
  const gameRows = [];
  for (const g of GAMES) {
    const mine = vs.filter((x) => x.game === g.id);
    if (mine.length) {
      const gt = tally(mine);
      gameRows.push(h('tr', {},
        h('th', { scope: 'row' }, h('span', { class: 'ico-in', 'aria-hidden': 'true' }, g.icon), g.name),
        h('td', { class: 'n' }, String(gt.played)),
        h('td', { class: 'n' + (gt.win ? ' win' : '') }, String(gt.win)),
        h('td', { class: 'n' + (gt.loss ? ' loss' : '') }, String(gt.loss)),
        h('td', { class: 'n' }, String(gt.draw)),
        h('td', { class: 'n' }, pct(gt.win, gt.played))));
    }
  }
  // Games played on your own, a line for each game: its own words (Kazhutha), or best and average score.
  const pointsLine = (g, list) => {
    const scored = list.filter((x) => x.max > 0);
    const best = scored.reduce((b, x) => (!b || x.mine / x.max > b.mine / b.max ? x : b), null);
    const avg = scored.length ? scored.reduce((a, x) => a + x.mine / x.max, 0) / scored.length : 0;
    return `${g.name} on your own: ${list.length} game${list.length === 1 ? '' : 's'}`
      + (best ? `, best score ${best.mine} of ${best.max} (${pct(best.mine, best.max)}), average ${Math.round(avg * 100)}%.` : '.');
  };
  const soloLines = GAMES.map((g) => {
    const list = solo.filter((x) => x.game === g.id);
    if (!list.length) return null;
    return h('p', { class: 'dash-solo' },
      h('span', { class: 'ico-in', 'aria-hidden': 'true' }, g.icon),
      g.soloStats ? g.soloStats(list) : pointsLine(g, list));
  });

  // Recent games
  const recent = games.slice(0, 20).map((g) => {
    const game = byId(g.game);
    const soloScore = game && game.soloScore ? game.soloScore(g) : `${g.mine} of ${g.max}`;
    const score = typeof g.note === 'string' && g.note ? g.note : g.max ? (g.result === 'solo' ? soloScore : `${g.mine}–${g.theirs}`) : '';
    return h('li', { class: 'recent ' + g.result },
      h('span', { class: 'gicon sm', 'aria-hidden': 'true' }, game ? game.icon : '🎲'),
      h('span', { class: 'recent-main' },
        h('b', {}, game ? game.name : g.game),
        h('span', {}, g.result === 'solo' ? 'On your own' : `vs ${g.opp || 'Player'}`, score ? ` · ${score}` : '')),
      h('span', { class: 'res ' + g.result }, RESULT_WORD[g.result] || 'Played'),
      h('span', { class: 'recent-when' }, when(g.at)));
  });

  // replaceChildren would write a left-out part (null) as the word "null", so drop those first.
  statsBox.replaceChildren(...[
    h('h2', { class: 'sec' }, 'Your scores'),
    tiles,
    friendRows.length ? h('h3', { class: 'dash-h' }, 'Against each friend') : null,
    friendRows.length ? table(['Friend', 'Played', 'Won', 'Lost', 'Drawn', 'Last game'], friendRows, 'friends') : null,
    gameRows.length ? h('h3', { class: 'dash-h' }, 'By game') : null,
    gameRows.length ? table(['Game', 'Played', 'Won', 'Lost', 'Drawn', 'Win rate'], gameRows, 'bygame') : null,
    ...soloLines,
    h('h3', { class: 'dash-h' }, 'Recent games'),
    h('ol', { class: 'recents' }, recent),
  ].filter(Boolean));
}
