import { GAMES, byId } from './games/index.js';
import { getNet } from './net/index.js';
import { getAccount } from './account.js';
import { loginPage, dashboard, fillContinue } from './me.js';
import { initTheme, themeButton, colorWords } from './theme.js';
import { celebrate, cheer, closeFx } from './celebrate.js';
import { movesOf, roomOpts, seatOf, replay } from './rooms.js';
import { h, toast, copyText } from './ui.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const forceLocal = params.get('local') === '1';
// Single-player rooms live only in this browser, so they never need the internet.
const soloRoom = params.get('solo') === '1';
const mount = (...nodes) => app.replaceChildren(...nodes.filter(Boolean));

let net;
// The signed-in player, if any. Signing in is optional; if accounts can't load, the site works without them.
let account;
try {
  [net, account] = await Promise.all([
    getNet(forceLocal || soloRoom),
    getAccount(forceLocal).catch((e) => {
      console.warn('Accounts are unavailable', e);
      return null;
    }),
  ]);
} catch (e) {
  console.error(e);
  mount(h('div', { class: 'panel problem' },
    h('h2', {}, 'Couldn’t reach the game server'),
    h('p', {}, 'Check your internet connection and reload the page.')));
  throw e;
}
const user = () => (account && account.user) || null;

// ---------- small helpers ----------
const NAME_KEY = 'kk:name';
// The name is kept per tab (so two test tabs can have different names) and remembered for next time.
// A signed-in player's account name comes before the name last typed on this device,
// which may have been someone else's on a shared phone.
const getName = () => (sessionStorage.getItem(NAME_KEY) || user()?.name || localStorage.getItem(NAME_KEY) || '').trim();
const setName = (n) => {
  const v = String(n).trim().slice(0, 20);
  sessionStorage.setItem(NAME_KEY, v);
  localStorage.setItem(NAME_KEY, v);
};
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0, 1
const genCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

function pageUrl(code, solo = false, play = null, view = null) {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  if (code) u.searchParams.set('room', code);
  if (play) u.searchParams.set('play', play);
  if (view) u.searchParams.set('view', view);
  if (solo) u.searchParams.set('solo', '1');
  if (forceLocal) u.searchParams.set('local', '1');
  return u.toString();
}

/** The sign-in page; afterwards the player comes back to `next` (this page's address by default). */
function loginUrl(next = location.search) {
  const u = new URL(pageUrl(null, false, null, 'login'));
  const n = new URLSearchParams(next);
  n.delete('local');
  n.delete('next');
  if (n.get('view') === 'login') n.delete('view');
  if (n.toString()) u.searchParams.set('next', n.toString());
  return u.toString();
}
/** Where to go after signing in: the page the player came from, on this site only. */
function afterLogin() {
  const n = new URLSearchParams(new URLSearchParams(location.search).get('next') || '');
  const u = new URL(pageUrl());
  for (const [k, v] of n) if (['room', 'play', 'view', 'solo'].includes(k)) u.searchParams.set(k, v);
  if (u.searchParams.get('view') === 'login') u.searchParams.delete('view');
  return u.toString();
}
const dashUrl = () => pageUrl(null, false, null, 'me');

/** The header's corner: the theme button, then "Sign in" or the signed-in player's name (their dashboard). */
function accountCorner() {
  const slot = document.querySelector('.top .tagline, .top .acct');
  if (slot && !document.querySelector('.top .themebtn')) slot.before(themeButton());
  if (!slot || !account) return;
  const u = user();
  slot.replaceWith(u
    ? h('a', { class: 'acct', href: dashUrl(), title: 'My games and scores' }, h('span', { class: 'acct-ico', 'aria-hidden': 'true' }, '👤'), h('span', { class: 'acct-name' }, u.name))
    : h('a', { class: 'acct', href: loginUrl() }, 'Sign in'));
}

/**
 * A word or sentence of the site, in the language a game is showing (if the game has its own words
 * for it), else the English given here. Functions get the extra arguments.
 */
function tr(game, key, en, ...args) {
  const words = game && game.text ? game.text() : null;
  const w = words && words[key] != null ? words[key] : en;
  return typeof w === 'function' ? w(...args) : w;
}

/** English / Malayalam buttons, for games that can be shown in either. */
function langSwitch(game, onChange) {
  if (!game.display) return null;
  const cur = game.display.get();
  return h('div', { class: 'langswitch', role: 'group', 'aria-label': 'Language' },
    game.display.choices.map(([v, label]) => h('button', {
      type: 'button', class: v === cur ? 'on' : '', 'aria-pressed': String(v === cur), lang: v,
      onclick: () => {
        if (v === game.display.get()) return;
        game.display.set(v);
        onChange();
      },
    }, label)));
}
const shownLang = (game) => (game.display ? game.display.get() : null);

function modeBanner() {
  if (net.mode !== 'local' || soloRoom) return null;
  return h('div', { class: 'banner' },
    h('b', {}, 'Test mode. '),
    'Rooms only work inside this browser: open a room link in a second tab to play both sides.',
    forceLocal ? ' Remove ?local=1 from the address to play online.' : ' To play with friends over the internet, add your Firebase settings (see README.md).');
}

function problem(title, text) {
  document.title = 'Kalikkalam';
  mount(h('div', { class: 'panel problem' },
    h('h2', {}, title),
    h('p', {}, text),
    h('a', { class: 'btn primary', href: pageUrl() }, 'Back to all games')));
}

// ---------- home page ----------
function home() {
  document.title = 'Kalikkalam · Games for two';
  const nameIn = h('input', {
    id: 'name', maxlength: 20, placeholder: 'e.g. Anu', value: getName(), autocomplete: 'nickname',
    oninput: (e) => setName(e.target.value),
  });
  const codeIn = h('input', {
    id: 'code', class: 'codein', maxlength: 5, placeholder: 'ABCDE', autocomplete: 'off',
    autocapitalize: 'characters', spellcheck: 'false', inputmode: 'text',
    oninput: (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); },
  });
  const join = (e) => {
    e.preventDefault();
    const c = codeIn.value.trim();
    if (c.length !== 5) {
      toast('Room codes have 5 letters and numbers');
      codeIn.focus();
      return;
    }
    location.href = pageUrl(c);
  };
  const card = (g) => h('button', {
    class: 'gcard' + (g.kerala ? ' kerala' : ''),
    onclick: (e) => (g.options ? setup(g) : create(g, e.currentTarget)),
  },
  h('span', { class: 'gicon', 'aria-hidden': 'true' }, g.icon),
  h('span', { class: 'gname' }, g.name, g.ml ? h('span', { class: 'ml', lang: 'ml' }, g.ml) : null),
  h('span', { class: 'gblurb' }, g.blurb),
  h('span', { class: 'gtag' }, g.type));

  let cont = null;
  if (user()) {
    const box = h('div', { class: 'cont-slot' });
    cont = h('section', { class: 'home-cont', hidden: true },
      h('h2', { class: 'sec' }, 'Continue playing', h('a', { class: 'sec-link', href: dashUrl() }, 'My scores →')),
      box);
    fillContinue(box, { net, account, roomUrl: (c) => pageUrl(c) }, 4).then((n) => { if (n) cont.hidden = false; });
  }
  mount(
    modeBanner(),
    h('section', { class: 'hero' },
      h('h1', {}, 'Play together, ', h('em', {}, 'anywhere')),
      h('p', {}, 'Pick a game and send the room code to a friend. You each play on your own phone or computer.'),
      account && !user()
        ? h('p', { class: 'hero-acct' }, h('a', { href: loginUrl() }, 'Sign in'), ' to carry on a game on any device and see your wins and losses.')
        : null),
    cont,
    h('section', { class: 'panel start' },
      h('div', { class: 'field' }, h('label', { for: 'name' }, 'Your name'), nameIn),
      h('form', { class: 'field', onsubmit: join },
        h('label', { for: 'code' }, 'Got a room code?'),
        h('div', { class: 'row' }, codeIn, h('button', { class: 'btn primary' }, 'Join')))),
    h('h2', { class: 'sec' }, 'Start a game'),
    h('div', { class: 'grid' }, GAMES.filter((g) => !g.kerala).map(card)),
    h('h2', { class: 'sec' }, 'Kerala games'),
    h('div', { class: 'grid' }, GAMES.filter((g) => g.kerala).map(card)),
  );
}

// Settings screen for games that have options (players, language, rounds…).
// `keep` holds the choices made so far, when the screen is redrawn in another language.
function setup(game, keep = null) {
  document.title = `${game.name} · Kalikkalam`;
  // Its own address, so the phone's Back button goes back to the list of games.
  if (new URLSearchParams(location.search).get('play') !== game.id) history.pushState(null, '', pageUrl(null, false, game.id));
  const nameIn = h('input', {
    id: 'setupname', maxlength: 20, placeholder: tr(game, 'namePh', 'e.g. Anu'),
    value: keep ? keep.name : getName(), autocomplete: 'nickname',
  });
  const options = game.options;
  const groups = options.map((o) => h('fieldset', { class: 'opt' },
    h('legend', {}, o.label),
    h('div', { class: 'opt-choices' }, o.choices.map((c, i) => h('label', { class: 'opt-choice' + (c.disabled ? ' off' : '') },
      h('input', {
        type: 'radio', name: o.key, value: String(i), disabled: !!c.disabled,
        checked: keep && o.key in keep.opts ? c.v === keep.opts[o.key] : c.v === o.default,
      }),
      h('span', {}, c.label, c.note ? h('small', {}, c.note) : null)))),
    o.help ? h('p', { class: 'hint' }, o.help) : null));
  const start = h('button', { class: 'btn primary big' }, tr(game, 'startGame', 'Start game'));
  const form = h('form', {
    class: 'panel setup',
    onsubmit: (e) => {
      e.preventDefault();
      setName(nameIn.value);
      const opts = picks();
      create(game, start, game.prepare ? game.prepare(opts) : opts);
    },
  },
  h('div', { class: 'field' }, h('label', { for: 'setupname' }, tr(game, 'yourName', 'Your name')), nameIn),
  groups,
  start);
  const picks = () => {
    const opts = {};
    for (const o of options) {
      const picked = form.querySelector(`input[name="${o.key}"]:checked`);
      opts[o.key] = picked ? o.choices[Number(picked.value)].v : o.default;
    }
    return opts;
  };
  // Some choices only go with others (`need: { lang: 'ml' }`): grey them out otherwise,
  // and move a pick that no longer fits back to the default.
  const sync = () => {
    const now = picks();
    for (const o of options) {
      const inputs = [...form.querySelectorAll(`input[name="${o.key}"]`)];
      o.choices.forEach((c, i) => {
        const off = !!c.disabled || (c.need ? Object.entries(c.need).some(([k, v]) => now[k] !== v) : false);
        inputs[i].disabled = off;
        inputs[i].closest('.opt-choice').classList.toggle('off', off);
        if (off && inputs[i].checked) {
          const back = o.choices.findIndex((d) => d.v === o.default);
          inputs[back >= 0 ? back : 0].checked = true;
        }
      });
    }
  };
  form.addEventListener('change', sync);
  sync();
  mount(
    h('section', { class: 'room', lang: shownLang(game) },
      h('div', { class: 'room-top' },
        h('a', { class: 'back', href: pageUrl() }, tr(game, 'allGames', '← All games')),
        h('h1', {}, h('span', { class: 'ico', 'aria-hidden': 'true' }, game.icon), ' ', tr(game, 'title', game.name)),
        langSwitch(game, () => setup(game, { name: nameIn.value, opts: picks() }))),
      form,
      h('details', { class: 'rules panel' },
        h('summary', {}, tr(game, 'howToPlay', 'How to play')),
        h('ul', {}, game.rules.map((r) => h('li', {}, r))))),
  );
}

async function create(game, btn, opts = null) {
  btn.disabled = true;
  btn.classList.add('busy');
  const u = user();
  const id = u ? u.uid : newId();
  const seed = Math.floor(Math.random() * 2 ** 31);
  const solo = !!opts && opts.mode === 'solo';
  // A guest's solo game stays in this browser. A signed-in player's goes online, so any device can carry on.
  const local = solo && !u;
  try {
    const target = local ? (await import('./net/local.js')).create() : net;
    for (let i = 0; i < 8; i++) {
      const code = genCode();
      const p0 = { id, name: getName() || 'Player 1', online: true };
      if (u) p0.uid = u.uid;
      const ok = await target.createRoom(code, game.id, { seed, p0 });
      if (ok) {
        if (opts) await target.push(code, { t: 'setup', by: 0, opts });
        if (u) await account.saveRoom(code, { game: game.id, at: Date.now() }).catch((e) => console.warn(e));
        sessionStorage.setItem('kk:id:' + code, id);
        localStorage.setItem('kk:id:' + code, id);
        location.href = pageUrl(code, local);
        return;
      }
    }
    toast('Couldn’t create a room. Please try again.');
  } catch (e) {
    console.error(e);
    toast('Couldn’t reach the game server. Check your connection.');
  }
  btn.disabled = false;
  btn.classList.remove('busy');
}

// ---------- room page ----------
async function openRoom(code) {
  mount(h('p', { class: 'loading' }, `Opening room ${code}…`));
  let room;
  try {
    room = await net.get(code);
  } catch (e) {
    console.error(e);
    return problem('Couldn’t open the room', 'Check your internet connection and try again.');
  }
  const game = room && byId(room.game);
  if (!game) return problem(`Room ${code} wasn’t found`, 'Check the code and try again. Codes have 5 letters and numbers.');
  document.title = `${game.name} · Kalikkalam`;
  if (game.load) {
    try {
      await game.load(roomOpts(game, movesOf(room)));
    } catch (e) {
      console.error(e);
      return problem('Couldn’t load the game', 'Check your internet connection and reload the page.');
    }
  }

  // Who am I in this room?
  const uid = user() ? user().uid : null;
  let id = sessionStorage.getItem('kk:id:' + code);
  let seat = seatOf(room, id);
  if (seat == null && uid) {
    // Signed in: your seat follows you to any device.
    seat = seatOf(room, null, uid);
    if (seat != null) id = room.players['p' + seat].id;
  }
  if (seat == null && (net.mode !== 'local' || soloRoom)) {
    // Re-opened the link after closing the tab: take back your seat if it's empty.
    // A single-player room lives only in this browser, so it's always yours to take back.
    const saved = localStorage.getItem('kk:id:' + code);
    const s = seatOf(room, saved);
    if (s != null && (soloRoom || room.players['p' + s].online !== true)) {
      id = saved;
      seat = s;
    }
  }
  const remember = () => {
    sessionStorage.setItem('kk:id:' + code, id);
    localStorage.setItem('kk:id:' + code, id);
  };
  // A signed-in player's room goes on their "Continue playing" list, and their seat is tied to their account.
  const keepRoom = () => {
    if (!uid || seat == null || soloRoom) return;
    account.saveRoom(code, { game: game.id, at: Date.now() }).catch((e) => console.warn(e));
    const mine = room.players && room.players['p' + seat];
    if (mine && !mine.uid) net.claimSeat(code, 'p' + seat, { id, uid }).catch((e) => console.warn(e));
  };
  if (seat != null) {
    remember();
    net.presence(code, 'p' + seat);
    keepRoom();
  }

  // Celebrations: a gift for a win, a kind word after a loss or a draw, and cheers for good moves.
  // Only for what happens while the page is open, never for games that ended before.
  let seenEnded = null;
  let before = null; // the game as it was at the last update
  let run = 0; // good moves in a row
  function react(v, st, names, solo) {
    if (seenEnded == null) {
      seenEnded = v.ended.length;
      before = v;
      return;
    }
    if (before.round !== v.round) closeFx(); // a new round started
    // Only the player's own moves count. A run ends with a miss, or, in turn-based games, when the
    // other player gets a turn (so pairs, boxes or letters found in one turn make a run).
    if (seat != null && v.applied > before.applied && before.round === v.round) {
      if (v.lastBy === seat) {
        const level = game.cheer && !st.over ? game.cheer(before.st, v.st, seat) : null;
        if (level === 'nice' || level === 'great') {
          run++;
          cheer(els.board, level, run, tr(game, 'fx', null));
        } else if (level === 'miss') run = 0;
      } else if (game.type === 'Turn-based') run = 0;
    }
    if (before.round !== v.round) run = 0;
    if (v.ended.length > seenEnded) {
      seenEnded = v.ended.length;
      if (seat != null) showResult(v.ended[v.ended.length - 1], v, names, solo);
    }
    before = v;
  }
  function showResult(e, v, names, solo) {
    // Words in the language the game is shown in (Guess the Movie can be in Malayalam).
    const again = { onAgain: () => send({ t: 'new' }), againLabel: game.againLabel || 'Play again', words: tr(game, 'fx', null) };
    // A game can word its own ending (Kazhutha: who got away, and who is the Kazhutha).
    const own = game.result ? game.result(e, seat, names, solo) : null;
    if (own) {
      celebrate(own.kind, { ...again, sub: own.sub });
      return;
    }
    if (solo) {
      const sm = e.summary;
      if (sm && sm.max) {
        const sub = tr(game, 'soloPts', (got, max) => `${got} of ${max} points.`, sm.pts[0], sm.max);
        celebrate(sm.pts[0] / sm.max >= 0.6 ? 'win' : 'lose', { ...again, sub });
      } else celebrate('win', again);
      return;
    }
    const opp = names[1 - seat];
    const pts = e.summary && Array.isArray(e.summary.pts) ? e.summary.pts : null;
    const score = pts ? ` ${pts[seat]}–${pts[1 - seat]}` : '';
    if (e.winner == null) {
      celebrate('draw', { ...again, sub: tr(game, 'evenly', (who) => `You and ${who} are evenly matched.`, opp, score) });
    } else if (e.winner === seat) {
      let streak = 0;
      for (let i = v.ended.length - 1; i >= 0 && v.ended[i].winner === seat; i--) streak++;
      celebrate('win', {
        ...again,
        sub: tr(game, 'beat', (who, sc, n) => `You beat ${who}${sc ? `,${sc}` : ''}.${n >= 2 ? ` ${n} wins in a row!` : ''}`, opp, score, streak),
      });
    } else {
      celebrate('lose', { ...again, sub: tr(game, 'wonThis', (who, sc) => `${who} won this one${sc ? `,${sc}` : ''}.`, opp, score) });
    }
  }

  // Finished games go on the signed-in player's dashboard, once each.
  const recKey = 'kk:rec:' + uid;
  const recorded = new Set(uid ? JSON.parse(localStorage.getItem(recKey) || '[]') : []);
  const saveRecorded = () => {
    try {
      localStorage.setItem(recKey, JSON.stringify([...recorded].slice(-3000)));
    } catch {
      // Storage full or off: the dashboard simply gets the same result again next time.
    }
  };
  function recordEnded(v, players, solo) {
    if (!uid || seat == null) return;
    let added = false;
    for (const e of v.ended) {
      const key = `${code}-${e.round}`;
      if (recorded.has(key)) continue;
      recorded.add(key);
      added = true;
      const opp = solo ? null : players['p' + (1 - seat)];
      const entry = {
        game: game.id,
        at: e.at || Date.now(),
        result: solo ? 'solo' : e.winner == null ? 'draw' : e.winner === seat ? 'win' : 'loss',
        opp: opp ? String(opp.name || 'Player').slice(0, 20) : null,
        oppUid: (opp && opp.uid) || null,
      };
      if (e.summary && Array.isArray(e.summary.pts)) {
        entry.mine = e.summary.pts[solo ? 0 : seat] || 0;
        if (!solo) entry.theirs = e.summary.pts[1 - seat] || 0;
        entry.max = e.summary.max || 0;
      }
      // A game can sum up the result in a few words of its own for the dashboard (IPL Auction's league finish).
      const note = e.summary && Array.isArray(e.summary.notes) ? e.summary.notes[solo ? 0 : seat] : null;
      if (typeof note === 'string' && note) entry.note = note.slice(0, 80);
      account.record(key, entry).catch((err) => {
        console.warn('Couldn’t save the result', err);
        recorded.delete(key);
        saveRecorded();
      });
    }
    if (added) saveRecorded();
  }

  const link = pageUrl(code, soloRoom);
  const isSolo = roomOpts(game, movesOf(room)).mode === 'solo';
  const copyLink = () => copyText(link, tr(game, 'linkCopied', 'Link copied. Send it to your friend!'), {
    copyThis: tr(game, 'copyThis', 'Copy this link and send it to your friend:'),
    close: tr(game, 'close', 'Close'),
  });

  let els;
  let current = room;
  let lastKey = null;
  let inviteMode = null;

  // The page around the board. Drawn again when the player switches language.
  function layout() {
    els = {
      invite: h('div', { class: 'invite-slot' }),
      players: h('div', { class: 'players' }),
      status: h('p', { class: 'status', 'aria-live': 'polite' }),
      board: h('div', { class: `board g-${game.id}` }),
      actions: h('div', { class: 'actions' }),
    };
    mount(
      modeBanner(),
      h('section', { class: 'room', lang: shownLang(game) },
        h('div', { class: 'room-top' },
          h('a', { class: 'back', href: pageUrl() }, tr(game, 'allGames', '← All games')),
          h('h1', {}, h('span', { class: 'ico', 'aria-hidden': 'true' }, game.icon), ' ', tr(game, 'title', game.name),
            game.ml && shownLang(game) !== 'ml' ? h('span', { class: 'ml', lang: 'ml' }, game.ml) : null),
          langSwitch(game, () => {
            layout();
            inviteMode = null;
            lastKey = null;
            update(current);
          }),
          isSolo ? null : h('button', { class: 'codepill', title: tr(game, 'copyTitle', 'Copy the invite link'), onclick: copyLink },
            h('small', {}, tr(game, 'room', 'Room')), h('b', {}, code), h('span', { 'aria-hidden': 'true' }, '⧉'))),
        els.invite, els.players, els.status, els.board, els.actions,
        h('details', { class: 'rules panel' },
          h('summary', {}, tr(game, 'howToPlay', 'How to play')),
          h('ul', {}, game.rules.map((r) => h('li', {}, r))))),
    );
  }
  layout();

  const send = (move) => {
    if (seat == null) return;
    net.push(code, { ...move, by: seat }).catch((e) => {
      console.error(e);
      toast(tr(game, 'moveFailed', 'That move didn’t send. Check your connection.'));
    });
  };

  async function join(name) {
    setName(name);
    id = uid || id || newId();
    let ok = false;
    try {
      const me = { id, name: name.trim() || 'Player 2', online: true };
      if (uid) me.uid = uid;
      ok = await net.claimSeat(code, 'p1', me);
    } catch (e) {
      console.error(e);
    }
    if (!ok) {
      toast(tr(game, 'seatTaken', 'Someone else just took the second seat.'));
      return;
    }
    seat = 1;
    remember();
    net.presence(code, 'p1');
    keepRoom();
    lastKey = null;
    update(current);
  }

  function renderInvite(players, names, solo) {
    let mode = 'none';
    if (solo) mode = 'none';
    else if (seat === 0 && !players.p1) mode = 'share';
    else if (seat == null && !players.p1) mode = 'join';
    else if (seat == null) mode = 'watch';
    if (mode === inviteMode) return;
    inviteMode = mode;

    if (mode === 'share') {
      const msg = tr(game, 'inviteMsg', (what) => `Play ${what} with me on Kalikkalam!`, tr(game, 'title', game.name));
      const wa = `https://wa.me/?text=${encodeURIComponent(`${msg} ${link}`)}`;
      els.invite.replaceChildren(h('div', { class: 'panel invite' },
        h('p', { class: 'lead' }, tr(game, 'sendCode', 'Send this code or link to your friend')),
        h('div', { class: 'bigcode', 'aria-label': 'Room code ' + code.split('').join(' ') },
          [...code].map((ch) => h('span', {}, ch))),
        h('div', { class: 'row center' },
          h('button', { class: 'btn primary', onclick: copyLink }, tr(game, 'copyLink', 'Copy link')),
          navigator.share
            ? h('button', {
              class: 'btn',
              onclick: () => navigator.share({ title: 'Kalikkalam', text: msg, url: link }).catch(() => {}),
            }, tr(game, 'share', 'Share…'))
            : null,
          h('a', { class: 'btn', href: wa, target: '_blank', rel: 'noopener' }, 'WhatsApp')),
        h('p', { class: 'hint' }, net.mode === 'local'
          ? 'Test mode: open this link in another tab of this browser to play the other side.'
          : tr(game, 'shareHint', 'They can also type the code on the home page. The game starts as soon as they join.'))));
    } else if (mode === 'join') {
      const nameIn = h('input', { id: 'joinname', maxlength: 20, placeholder: tr(game, 'yourName', 'Your name'), value: getName(), autocomplete: 'nickname' });
      els.invite.replaceChildren(h('form', {
        class: 'panel invite',
        onsubmit: (e) => { e.preventDefault(); join(nameIn.value); },
      },
      h('p', { class: 'lead' }, tr(game, 'invited', (who, what) => [h('b', {}, who), ' invited you to play ', h('b', {}, what), '.'],
        names[0], tr(game, 'title', game.name))),
      h('div', { class: 'row center' }, h('label', { class: 'sr', for: 'joinname' }, tr(game, 'yourName', 'Your name')), nameIn,
        h('button', { class: 'btn primary' }, tr(game, 'joinGame', 'Join game')))));
    } else if (mode === 'watch') {
      els.invite.replaceChildren(h('p', { class: 'panel invite hint' }, tr(game, 'watching', 'This room already has two players. You’re watching.')));
    } else {
      els.invite.replaceChildren();
    }
  }

  let lastRoom = null;
  function update(r) {
    lastRoom = r;
    if (!r) {
      els.status.textContent = tr(game, 'roomGone', 'This room is no longer available.');
      return;
    }
    current = r;
    const players = r.players || {};
    const names = [players.p0?.name || 'Player 1', players.p1?.name || 'Player 2'];
    const v = replay(game, r);
    const solo = v.opts.mode === 'solo';
    const ready = solo ? !!players.p0 : !!(players.p0 && players.p1);
    const st = game.status(v.st);
    const canMove = ready && seat != null && !st.over && st.turn === seat;
    const ctx = {
      seat, names, ready, canMove, send, solo, opts: v.opts,
      round: v.round,
      applied: v.applied,
      now: () => net.now(),
      live: (r.live && r.live['r' + v.round]) || {},
      setLive: (val) => {
        if (seat == null) return;
        net.setLive(code, `r${v.round}/p${seat}`, val).catch(() => {});
      },
    };

    renderInvite(players, names, solo);
    recordEnded(v, players, solo);
    react(v, st, names, solo);

    // Player chips
    const roles = ((game.roles && game.roles(v.st)) || []).map((r) => r && colorWords(r));
    const scores = (game.score && game.score(v.st)) || [];
    const chip = (i) => {
      const pl = players['p' + i];
      const off = net.mode !== 'local' && pl && pl.online === false;
      const turn = ready && !st.over && st.turn === i;
      return h('div', { class: `chip p${i}${turn ? ' turn' : ''}${seat === i ? ' me' : ''}${pl ? '' : ' empty'}${off ? ' off' : ''}` },
        h('div', { class: 'chip-main' },
          h('span', { class: 'disc', 'aria-hidden': 'true' }),
          h('span', { class: 'who' }, pl ? names[i] : tr(game, 'waitingChip', 'Waiting…')),
          seat === i ? h('span', { class: 'tagx' }, tr(game, 'you', 'you')) : null,
          off ? h('span', { class: 'tagx' }, tr(game, 'offline', 'offline')) : null,
          solo ? null : h('span', { class: 'wins', title: tr(game, 'winsTitle', 'Games won in this room') }, '🏆 ', String(v.wins[i]))),
        roles[i] || scores[i] != null
          ? h('div', { class: 'chip-meta' }, roles[i] ? h('span', { class: 'role' }, roles[i]) : null,
            scores[i] != null ? h('span', { class: 'sc' }, scores[i]) : null)
          : null);
    };
    els.players.className = 'players' + (solo ? ' solo' : '');
    if (solo) els.players.replaceChildren(chip(0));
    else els.players.replaceChildren(chip(0), h('span', { class: 'vs' }, 'vs'), chip(1));

    // Status line
    let text;
    const note = game.note ? game.note(v.st, ctx) : null;
    if (!ready) text = seat === 0 ? tr(game, 'waitFriend', 'Waiting for your friend to join…') : tr(game, 'waitSecond', 'Waiting for a second player…');
    else if (st.over && solo) text = game.soloOver ? game.soloOver(v.st) : tr(game, 'wellPlayed', 'Well played!');
    else if (st.over) {
      if (st.winner === 0 || st.winner === 1) text = seat === st.winner ? tr(game, 'youWin', 'You win! 🎉') : tr(game, 'wins', (who) => `${who} wins!`, names[st.winner]);
      else text = tr(game, 'draw', 'It’s a draw!');
      if (game.overNote) text += ' ' + game.overNote(v.st, ctx);
    } else if (note) text = note;
    else if (st.turn == null) text = '';
    else text = st.turn === seat ? tr(game, 'yourTurn', 'Your turn') : tr(game, 'theirTurn', (who) => `${who}’s turn`, names[st.turn]);
    if (ready && !solo && !st.over && seat != null) {
      const opp = players['p' + (1 - seat)];
      if (net.mode !== 'local' && opp && opp.online === false) text += tr(game, 'isOffline', (who) => ` · ${who} is offline`, names[1 - seat]);
    }
    els.status.textContent = text;
    els.status.className = 'status' + (st.over ? ' over' : canMove ? ' mine' : '');

    // Actions
    els.actions.replaceChildren(...[
      st.over && seat != null ? h('button', { class: 'btn primary', onclick: () => send({ t: 'new' }) }, game.againLabel || 'Play again') : null,
      h('span', { class: 'round' }, `${game.roundWord || 'Round'} ${v.round + 1}`,
        v.draws && !solo ? tr(game, 'draws', (n) => ` · ${n} draw${n > 1 ? 's' : ''}`, v.draws) : ''),
    ].filter(Boolean));

    // Board: only redraw when something in the game changed (live games redraw every update).
    const key = JSON.stringify([v.round, v.applied, seat, ready, names, v.opts]);
    if (game.live || key !== lastKey) {
      lastKey = key;
      game.render(els.board, v.st, ctx);
    }
  }

  net.watch(code, update);
  // A new theme renames the players' colours: draw the room again.
  window.addEventListener('kk:theme', () => { if (lastRoom) update(lastRoom); });
}

// ---------- start ----------
const roomCode = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// Without a room: the list of games, or a game's settings screen (?play=movies).
function route() {
  const q = new URLSearchParams(location.search);
  const view = q.get('view');
  const game = byId(q.get('play') || '');
  const env = {
    net, account, mount, setName,
    home: pageUrl(), dashUrl: dashUrl(), loginUrl: loginUrl(),
    roomUrl: (c) => pageUrl(c),
    done: () => { location.href = afterLogin(); },
  };
  if (view === 'login' && account) loginPage(env);
  else if (view === 'me' && account) dashboard(env);
  else if (game && game.options) setup(game);
  else home();
}
accountCorner();
initTheme(account);
if (roomCode) openRoom(roomCode);
else {
  route();
  window.addEventListener('popstate', route);
}
