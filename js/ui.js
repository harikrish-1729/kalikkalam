// Tiny DOM helpers shared by the app and the games.
const SVG_NS = 'http://www.w3.org/2000/svg';

function build(el, props, children, isSvg) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value' && !isSvg) el.value = v;
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** Create an HTML element: h('button', {class: 'btn', onclick}, 'Label') */
export const h = (tag, props, ...kids) => build(document.createElement(tag), props, kids, false);

/** Create an SVG element. */
export const svg = (tag, props, ...kids) => build(document.createElementNS(SVG_NS, tag), props, kids, true);

export function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = h('div', { id: 'toast', role: 'status' });
    document.body.append(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 2400);
}

/**
 * Copy text, then show `done`. Some browsers (and apps' built-in browsers) refuse the clipboard:
 * then the older copy command is tried, and failing that the text is shown, selected, to copy by hand.
 * words: { copyThis, close } in the page's language.
 */
export async function copyText(text, done, words = {}) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
    return;
  } catch {
    // fall through to the older ways
  }
  const area = h('textarea', { readonly: true, style: 'position:fixed;top:0;left:0;opacity:0;pointer-events:none' });
  area.value = text;
  document.body.append(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  if (ok) {
    toast(done);
    return;
  }
  const field = h('input', { class: 'linkbox-in', readonly: true, value: text, 'aria-label': words.copyThis || 'Copy this link' });
  const box = h('dialog', { class: 'linkbox' },
    h('p', {}, words.copyThis || 'Copy this link:'),
    field,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => box.close() }, words.close || 'Close')));
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
  field.focus();
  field.select();
}
