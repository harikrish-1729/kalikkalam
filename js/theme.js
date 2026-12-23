// Themes: how the site looks and how it celebrates. Each player picks their own.
// The choice is kept in this browser and, for a signed-in player, in their account,
// so it follows them to any device. index.html applies the saved theme before the page draws.
import { h } from './ui.js';

export const THEMES = [
  { id: 'classic', seats: ['Red', 'Green'], name: 'Classic', gift: '🏆', color: '#1d4529',
    blurb: 'Kasavu cream, banana-leaf green and brass. Gold confetti for a win.' },
  { id: 'modern', seats: ['Rose', 'Blue'], name: 'Modern', gift: '🏅', color: '#ffffff',
    blurb: 'Crisp, bright and clean, with a burst of colourful shapes.',
    fonts: 'family=Plus+Jakarta+Sans:wght@400;600;700;800' },
  { id: 'retro', seats: ['Pink', 'Green'], name: 'Retro', gift: '👾', color: '#000000',
    blurb: 'Neon arcade pixels, 8-bit sounds and “HIGH SCORE!”.',
    fonts: 'family=Press+Start+2P&family=Space+Mono:wght@400;700' },
  { id: 'simple', seats: ['Red', 'Green'], name: 'Simple', gift: '✓', color: '#ffffff',
    blurb: 'Plain and quiet. No fuss, just a tick when you win.' },
  { id: 'jazzy', seats: ['Pink', 'Teal'], name: 'Jazzy', gift: '🥳', color: '#6d28d9',
    blurb: 'Bold colours, bouncy cards, balloons and party poppers.',
    fonts: 'family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;700;800' },
  { id: 'complex', seats: ['Orange', 'Blue'], name: 'Complex', gift: '💠', color: '#04141a',
    blurb: 'A layered control-room look with fireworks and streak counters.',
    fonts: 'family=Orbitron:wght@500;700;800&family=Exo+2:wght@400;600;700' },
  { id: 'beautiful', seats: ['Rose', 'Violet'], name: 'Beautiful', gift: '💐', color: '#fdf2f8',
    blurb: 'Soft pastels, flowers and falling petals.',
    fonts: 'family=Dancing+Script:wght@600;700&family=Quicksand:wght@400;500;600;700' },
  { id: 'elegant', seats: ['Copper', 'Blue'], name: 'Elegant', gift: '🥂', color: '#0a0908',
    blurb: 'Black and gold, fine type and a champagne toast.',
    fonts: 'family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,600&family=Jost:wght@400;500;600' },
];

const THEME_KEY = 'kk:theme';
const SOUND_KEY = 'kk:sound';
const FONTS = 'https://fonts.googleapis.com/css2?';

export const themeOf = (id) => THEMES.find((t) => t.id === id) || THEMES[0];
export const currentTheme = () => themeOf(document.documentElement.dataset.theme).id;
export const soundOn = () => read(SOUND_KEY) === '1';

function read(k) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function write(k, v) {
  try {
    localStorage.setItem(k, v);
  } catch {
    // Storage off or full: the choice lasts until the page is closed.
  }
}

function loadFonts(t) {
  if (!t.fonts || document.getElementById('kk-font-' + t.id)) return;
  document.head.append(h('link', { id: 'kk-font-' + t.id, rel: 'stylesheet', href: `${FONTS}${t.fonts}&display=swap` }));
}

/** Show a theme on this page (without saving it). */
/** Show a theme. A 'kk:theme' event tells the page when it changes (labels that name colours, the dashboard). */
export function applyTheme(id) {
  const t = themeOf(id);
  const was = document.documentElement.dataset.theme;
  document.documentElement.dataset.theme = t.id;
  loadFonts(t);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.color);
  if (was && was !== t.id) window.dispatchEvent(new CustomEvent('kk:theme'));
  return t;
}

let account = null;
const syncToAccount = () => {
  if (account && account.user) account.savePrefs({ theme: currentTheme(), sound: soundOn() }).catch((e) => console.warn(e));
};

/** At start-up: the theme saved in this browser, then the one saved in the player's account. */
export async function initTheme(acct) {
  account = acct;
  applyTheme(read(THEME_KEY) || 'classic');
  if (!acct || !acct.user) return;
  try {
    const p = (await acct.prefs()) || {};
    if (p.theme && themeOf(p.theme).id === p.theme) {
      if (p.theme !== currentTheme()) applyTheme(p.theme);
      write(THEME_KEY, p.theme);
      if (typeof p.sound === 'boolean') write(SOUND_KEY, p.sound ? '1' : '0');
    } else if (read(THEME_KEY) || read(SOUND_KEY)) {
      syncToAccount(); // first time signed in: keep what they picked as a guest
    }
  } catch (e) {
    console.warn('Couldn’t load the saved theme', e);
  }
}

export function chooseTheme(id) {
  applyTheme(id);
  write(THEME_KEY, themeOf(id).id);
  syncToAccount();
}

export function setSound(on) {
  write(SOUND_KEY, on ? '1' : '0');
  syncToAccount();
}

/** The palette button in the header. */
export function themeButton() {
  return h('button', { type: 'button', class: 'themebtn', title: 'Choose a theme', 'aria-label': 'Choose a theme', onclick: () => openThemePicker() },
    h('span', { 'aria-hidden': 'true' }, '🎨'), h('span', { class: 'themebtn-t' }, 'Theme'));
}

// Only the letters each preview card shows, from every theme's font: a few kilobytes.
let previewFontsLoaded = false;
function loadPreviewFonts() {
  if (previewFontsLoaded) return;
  previewFontsLoaded = true;
  const families = THEMES.filter((t) => t.fonts).map((t) => t.fonts).join('&');
  const text = [...new Set(`Kalikkalam Play ${THEMES.map((t) => t.name + t.blurb).join('')}`)].join('');
  document.head.append(h('link', { rel: 'stylesheet', href: `${FONTS}${families}&text=${encodeURIComponent(text)}&display=swap` }));
}

/** The theme chooser: a card for every theme, drawn in that theme, plus the sound switch. */
export function openThemePicker() {
  document.querySelector('dialog.tp')?.close();
  loadPreviewFonts();
  const dlg = h('dialog', { class: 'tp', 'aria-labelledby': 'tp-h' });
  const cards = THEMES.map((t) => h('button', {
    type: 'button', class: 'tp-card', 'data-theme': t.id, 'aria-pressed': String(t.id === currentTheme()),
    onclick: () => {
      chooseTheme(t.id);
      for (const c of dlg.querySelectorAll('.tp-card')) c.setAttribute('aria-pressed', String(c.dataset.theme === t.id));
    },
  },
  // The sample title is only a preview of the font: screen readers hear the theme's name and description.
  h('span', { class: 'tp-top', 'aria-hidden': 'true' }, h('span', { class: 'tp-brand' }, 'Kalikkalam'), h('span', { class: 'tp-gift' }, t.gift)),
  h('span', { class: 'tp-body' },
    h('span', { class: 'tp-name' }, t.name),
    h('span', { class: 'tp-blurb' }, t.blurb),
    h('span', { class: 'tp-row', 'aria-hidden': 'true' },
      h('span', { class: 'tp-disc p0' }), h('span', { class: 'tp-disc p1' }), h('span', { class: 'tp-btn' }, 'Play'))),
  h('span', { class: 'tp-check', 'aria-hidden': 'true' }, '✓')));
  const sound = h('input', { type: 'checkbox', checked: soundOn(), onchange: (e) => setSound(e.target.checked) });
  const signedIn = account && account.user;
  dlg.append(
    h('div', { class: 'tp-head' },
      h('h2', { id: 'tp-h' }, 'Choose a theme'),
      h('button', { type: 'button', class: 'tp-x', 'aria-label': 'Close', onclick: () => dlg.close() }, '✕')),
    h('p', { class: 'tp-hint' }, 'Each theme has its own colours, fonts, win gift and cheers. ',
      signedIn ? 'Your choice is saved in your account, so it follows you to any device.' : 'Your choice is saved on this device.'),
    h('div', { class: 'tp-grid' }, cards),
    h('div', { class: 'tp-foot' },
      h('label', { class: 'tp-switch' }, sound, h('span', {}, 'Sound effects')),
      h('button', {
        type: 'button', class: 'btn',
        onclick: async () => {
          dlg.close();
          const { celebrate } = await import('./celebrate.js');
          celebrate('win', { sub: `This is a win in the ${themeOf(currentTheme()).name} theme.`, preview: true });
        },
      }, 'Preview a win'),
      h('button', { type: 'button', class: 'btn primary', onclick: () => dlg.close() }, 'Done')));
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg);
  dlg.showModal();
}

/** Game text names the players' colours ("Red coins"); in other themes the colours differ. */
export function colorWords(text) {
  const [a, b] = themeOf(currentTheme()).seats;
  return String(text).replace(/\bRed\b/g, a).replace(/\bGreen\b/g, b);
}

// The saved theme's fonts start loading as soon as the page does.
applyTheme(read(THEME_KEY) || 'classic');
