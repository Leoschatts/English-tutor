
/* ---------- utils ---------- */
const DAY = 864e5;
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const words = t => (String(t).trim().match(/\S+/g) || []).length;
const fmtDay = d => d.toLocaleDateString('sv-SE');
const today = () => fmtDay(new Date());
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return fmtDay(d); };
const dayIndex = () => Math.floor(new Date(today() + 'T00:00:00').getTime() / DAY);
const clone = o => JSON.parse(JSON.stringify(o));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cap = async n => { try { return (await window.claude?.use?.(n)) || null; } catch { return null; } };

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v; // trusted constants only (icons)
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
  return el;
}
// Signal E: the spine is the baseline, the three arms are amplitudes.
function logo(size, cls) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 48 48'); s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('class', 'logo' + (cls ? ' ' + cls : '')); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'English Sessions');
  s.innerHTML = '<rect x="9" y="9" width="3.6" height="30" rx="1.8"/><rect class="arm" x="9" y="9" width="30" height="5.4" rx="2.7"/><rect class="arm a2" x="9" y="21.3" width="19" height="5.4" rx="2.7"/><rect class="arm a3" x="9" y="33.6" width="25" height="5.4" rx="2.7"/>';
  return s;
}
const P = {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  send: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  speaker: '<path d="M6 10v4"/><path d="M10 7v10"/><path d="M14 9v6"/><path d="M18 11v2"/>',
  home: '<path d="M6 12h2M10 8v8M14 5v14M18 10v4"/>',
  clock: '<path d="M5 19v-6M10 19V8M15 19v-8M20 19V5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
};
const ico = (n, c) => h('span', { class: 'ico ' + (c || ''), html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>` });

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200);
}
// second step for destructive actions: the button only works after the word is typed
function confirmTyped(title, text, word, okLabel, onOk) {
  const o = $('#overlay');
  const close = () => { o.hidden = true; o.replaceChildren(); };
  const ok = h('button', { class: 'btn danger', disabled: '', onclick: () => { if (inp.value.trim().toUpperCase() !== word) return; close(); onOk(); } }, okLabel);
  const inp = h('input', { class: 'in', placeholder: 'Type ' + word, autocomplete: 'off', autocapitalize: 'characters', style: 'margin-top:12px;width:100%',
    oninput: () => { ok.disabled = inp.value.trim().toUpperCase() !== word; } });
  o.replaceChildren(h('div', { class: 'dlg', role: 'dialog' },
    h('h3', null, title), h('div', { class: 'muted' }, text), inp,
    h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: close }, 'Cancel'), ok)));
  o.hidden = false;
}

function dialog(title, text, okLabel, onOk, danger, cancelLabel, onCancel) {
  const o = $('#overlay');
  const close = () => { o.hidden = true; o.replaceChildren(); };
  o.replaceChildren(h('div', { class: 'dlg', role: 'dialog' },
    h('h3', null, title), h('div', { class: 'muted' }, text),
    h('div', { class: 'acts' },
      h('button', { class: 'btn', onclick: () => { close(); if (onCancel) onCancel(); } }, cancelLabel || 'Cancel'),
      h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => { close(); onOk(); } }, okLabel))));
  o.hidden = false;
}

