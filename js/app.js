import { GAMES, byId } from './games/index.js';
import { getNet } from './net/index.js';
import { rngFor } from './rng.js';
import { h, toast } from './ui.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const forceLocal = params.get('local') === '1';
// Single-player rooms live only in this browser, so they never need the internet.
const soloRoom = params.get('solo') === '1';
const mount = (...nodes) => app.replaceChildren(...nodes.filter(Boolean));

let net;
try {
  net = await getNet(forceLocal || soloRoom);
} catch (e) {
  console.error(e);
  mount(h('div', { class: 'panel problem' },
    h('h2', {}, 'Couldn’t reach the game server'),
    h('p', {}, 'Check your internet connection and reload the page.')));
  throw e;
}

// ---------- small helpers ----------
const NAME_KEY = 'kk:name';
// The name is kept per tab (so two test tabs can have different names) and remembered for next time.
const getName = () => (sessionStorage.getItem(NAME_KEY) || localStorage.getItem(NAME_KEY) || '').trim();
const setName = (n) => {
  const v = String(n).trim().slice(0, 20);
  sessionStorage.setItem(NAME_KEY, v);
  localStorage.setItem(NAME_KEY, v);
};
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0, 1
const genCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

function pageUrl(code, solo = false, play = null) {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  if (code) u.searchParams.set('room', code);
  if (play) u.searchParams.set('play', play);
  if (solo) u.searchParams.set('solo', '1');
  if (forceLocal) u.searchParams.set('local', '1');
  return u.toString();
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

const movesOf = (room) => {
  const all = (room && room.moves) || {};
  return Object.keys(all).sort().map((k) => all[k]);
};

/** A game's settings: its defaults, overridden by the room's first "setup" move. */
function roomOpts(game, moves) {
  const opts = {};
  for (const o of game.options || []) opts[o.key] = o.default;
  const setup = moves.find((m) => m && m.t === 'setup' && m.by === 0);
  return { ...opts, ...((setup && setup.opts) || {}) };
}

function seatOf(room, id) {
  if (!id || !room || !room.players) return null;
  if (room.players.p0 && room.players.p0.id === id) return 0;
  if (room.players.p1 && room.players.p1.id === id) return 1;
  return null;
}

function modeBanner() {
  if (net.mode !== 'local' || soloRoom) return null;
  return h('div', { class: 'banner' },
    h('b', {}, 'Test mode. '),
    'Online play isn’t switched on yet, so rooms only work inside this browser. Open a room link in a second tab to play both sides. ',
    'To play with friends over the internet, add your Firebase settings (see README.md).');
}

function problem(title, text) {
  document.title = 'Kalikkalam';
  mount(h('div', { class: 'panel problem' },
    h('h2', {}, title),
    h('p', {}, text),
    h('a', { class: 'btn primary', href: pageUrl() }, 'Back to all games')));
}

/**
 * Rebuild the game from the room's move list. Both players run the same
 * moves through the same rules, so they always see the same board.
 */
function replay(game, room) {
  const moves = movesOf(room);
  const opts = roomOpts(game, moves);
  let round = 0;
  let applied = 0;
  let draws = 0;
  const wins = [0, 0];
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
      next = game.apply(structuredClone(st), m, m.by);
    } catch (e) {
      console.warn('Ignoring a move that could not be applied', m, e);
    }
    if (!next) continue;
    st = next;
    applied++;
    const s = game.status(st);
    if (s.over) {
      if (s.winner === 0 || s.winner === 1) wins[s.winner]++;
      else draws++;
    }
  }
  return { st, round, applied, wins, draws, opts };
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

  mount(
    modeBanner(),
    h('section', { class: 'hero' },
      h('h1', {}, 'Play together, ', h('em', {}, 'anywhere')),
      h('p', {}, 'Pick a game and send the room code to a friend. You each play on your own phone or computer.')),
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
  const id = newId();
  const seed = Math.floor(Math.random() * 2 ** 31);
  const solo = !!opts && opts.mode === 'solo';
  try {
    const target = solo ? (await import('./net/local.js')).create() : net;
    for (let i = 0; i < 8; i++) {
      const code = genCode();
      const ok = await target.createRoom(code, game.id, { seed, p0: { id, name: getName() || 'Player 1', online: true } });
      if (ok) {
        if (opts) await target.push(code, { t: 'setup', by: 0, opts });
        sessionStorage.setItem('kk:id:' + code, id);
        localStorage.setItem('kk:id:' + code, id);
        location.href = pageUrl(code, solo);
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
  let id = sessionStorage.getItem('kk:id:' + code);
  let seat = seatOf(room, id);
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
  if (seat != null) {
    remember();
    net.presence(code, 'p' + seat);
  }

  const link = pageUrl(code, soloRoom);
  const isSolo = roomOpts(game, movesOf(room)).mode === 'solo';
  const copyLink = () => {
    if (!navigator.clipboard) return window.prompt('Copy this link:', link);
    navigator.clipboard.writeText(link).then(
      () => toast(tr(game, 'linkCopied', 'Link copied. Send it to your friend!')),
      () => window.prompt('Copy this link:', link),
    );
  };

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
            game.ml ? h('span', { class: 'ml', lang: 'ml' }, game.ml) : null),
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
    id = id || newId();
    let ok = false;
    try {
      ok = await net.claimSeat(code, 'p1', { id, name: name.trim() || 'Player 2', online: true });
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

  function update(r) {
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

    // Player chips
    const roles = (game.roles && game.roles(v.st)) || [];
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
    else text = st.turn === seat ? 'Your turn' : `${names[st.turn]}’s turn`;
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
}

// ---------- start ----------
const roomCode = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// Without a room: the list of games, or a game's settings screen (?play=movies).
function route() {
  const game = byId(new URLSearchParams(location.search).get('play') || '');
  if (game && game.options) setup(game);
  else home();
}
if (roomCode) openRoom(roomCode);
else {
  route();
  window.addEventListener('popstate', route);
}
