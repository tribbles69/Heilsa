/* Heilsa — the UI kit: toast, modal sheets, confirm, line charts, the
   accessibility pass, sound and wake lock, clip recording, the router.
   Lifted from Ironlog's js/kit.js and js/core.js so the apps look and behave
   alike; trimmed to what Heilsa uses. */
import { $, esc, nice, parseISO } from './core.js';
import { S } from './state.js';

/* Tapping a number box selects what's in it, so typing replaces it. */
export function selectOnFocus(inp) {
  inp.onfocus = () => setTimeout(() => { try { inp.select(); } catch (e) { /* not selectable */ } }, 0);
}

/* ---------------- accessibility ---------------- */
let _lblSeq = 0;
export function a11yPass(root) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll('.field').forEach(f => {
    const lab = f.querySelector(':scope > label');
    const ctl = f.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea');
    if (!lab || !ctl || lab.contains(ctl) || ctl.hasAttribute('aria-label') || ctl.hasAttribute('aria-labelledby')) return;
    if (ctl.id && lab.htmlFor === ctl.id) return;
    if (!lab.id) lab.id = 'lb' + (++_lblSeq);
    ctl.setAttribute('aria-labelledby', lab.id);
  });
  root.querySelectorAll('.seg').forEach(s => s.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.classList.contains('on') ? 'true' : 'false')));
}
if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
  new MutationObserver(ms => {
    const roots = new Set(ms.map(m => m.target.closest ? (m.target.closest('.modal') || m.target.closest('#view')) : null).filter(Boolean));
    roots.forEach(a11yPass);
  }).observe(document.body, { childList: true, subtree: true });
}

export function toast(msg, cls = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + cls;
  el.textContent = msg;
  $('#toastRoot').appendChild(el);
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320); }, 2400);
}

/* ---------------- modal sheets ---------------- */
export let modalStack = [];
let modalSeq = 0;
export function modal({ title, body, foot, onOpen, sticky, onClose }) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  const hid = 'mh' + (++modalSeq);
  bg.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="${hid}">
      <div class="modal-head"><h2 id="${hid}" tabindex="-1">${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">✕</button></div>
      <div class="modal-body" tabindex="0">${body}</div>
      ${foot ? `<div class="modal-foot">${foot}</div>` : ''}
    </div>`;
  bg._ret = document.activeElement;
  /* sticky: a stray tap on the backdrop must not end a recording */
  bg.addEventListener('click', e => {
    if ((e.target === bg && !sticky) || e.target.hasAttribute('data-close')) dismissModal();
  });
  bg._onClose = onClose;
  $('#modalRoot').appendChild(bg);
  modalStack.push(bg);
  if (onOpen) onOpen(bg);
  a11yPass(bg);
  if (!bg.contains(document.activeElement)) { try { $('h2', bg).focus({ preventScroll: true }); } catch (e) { /* old browser */ } }
  return bg;
}
export function closeModal() {
  const m = modalStack.pop();
  if (!m) return;
  m.remove();
  const r = m._ret;
  if (r && document.body.contains(r) && typeof r.focus === 'function') { try { r.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
}
function runOnClose(m) {
  const f = m && m._onClose;
  if (!f) return;
  m._onClose = null;
  try { f(); } catch (e) { console.error(e); }
}
/* Dismissed rather than answered (✕, backdrop, Escape): onClose runs once. */
export function dismissModal() {
  const m = modalStack[modalStack.length - 1];
  if (!m) return;
  closeModal();
  runOnClose(m);
}
export function closeAllModals() {
  const all = modalStack.slice().reverse();
  all.forEach(m => m.remove());
  modalStack = [];
  all.forEach(runOnClose);
}
if (typeof document !== 'undefined') document.addEventListener('keydown', e => { if (e.key === 'Escape' && modalStack.length) dismissModal(); });
export function confirmDlg(msg, onYes, yesLabel = 'Delete') {
  modal({
    title: 'Are you sure?',
    body: `<p style="margin:0;color:var(--dim)">${esc(msg)}</p>`,
    foot: `<button class="btn ghost" data-close>Cancel</button><button class="btn danger" id="cfmYes">${esc(yesLabel)}</button>`,
    onOpen: bg => { $('#cfmYes', bg).onclick = () => { closeModal(); onYes(); }; },
  });
}

/* ---------------- charts (as Ironlog) ---------------- */
export const SERIES_COLORS = ['var(--accent)', 'var(--blue)', 'var(--green)', 'var(--purple)', 'var(--gold)'];
export function chartMulti(series, { h = 170, fmt = v => nice(v), refs = [] } = {}) {
  const live = series.filter(s => s.points.length);
  if (!live.length) return '<div class="empty">No data yet</div>';
  const dates = [...new Set(live.flatMap(s => s.points.map(p => p.date)))].sort();
  const vals = [...live.flatMap(s => s.points.map(p => p.v)), ...refs.map(r => r.v)];
  let min = Math.min(...vals), max = Math.max(...vals);
  if (min === max) { min = min * 0.95 || 0; max = max * 1.05 || 1; }
  const span = max - min || 1;
  min -= span * 0.08; max += span * 0.08;
  const W = 320, H = h, padL = 34, padR = 8, padT = 12, padB = 20;
  const x = d => padL + (dates.length === 1 ? (W - padL - padR) / 2 : dates.indexOf(d) * (W - padL - padR) / (dates.length - 1));
  const y = v => padT + (1 - (v - min) / (max - min)) * (H - padT - padB);
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const v = min + (max - min) * (i / 4), yy = y(v);
    grid += `<line class="grid" x1="${padL}" x2="${W - padR}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" opacity=".5"/>
             <text class="axis" x="${padL - 5}" y="${(yy + 3).toFixed(1)}" text-anchor="end">${fmt(v)}</text>`;
  }
  const refLines = refs.map(r => {
    const yy = y(r.v).toFixed(1);
    return `<line x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}" style="stroke:${r.color};stroke-width:1.2;stroke-dasharray:3 3;opacity:.75"/>` +
      (r.label ? `<text class="axis" x="${W - padR}" y="${(+yy - 3).toFixed(1)}" text-anchor="end" style="fill:${r.color}">${esc(r.label)}</text>` : '');
  }).join('');
  const lines = live.map((s, si) => {
    const c = s.color || SERIES_COLORS[si % SERIES_COLORS.length];
    const pts = s.points.map(p => [x(p.date), y(p.v)]);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    return `<path class="ln" d="${d}" style="stroke:${c}" fill="none"/>` +
      pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6" fill="${c}"/>`).join('');
  }).join('');
  const labIdx = dates.length <= 2 ? dates.map((_, i) => i) : [0, Math.floor((dates.length - 1) / 2), dates.length - 1];
  const xlabs = labIdx.map(i => {
    const anchor = i === 0 ? 'start' : i === dates.length - 1 ? 'end' : 'middle';
    return `<text class="axis" x="${x(dates[i]).toFixed(1)}" y="${H - 5}" text-anchor="${anchor}">${parseISO(dates[i]).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</text>`;
  }).join('');
  const legend = live.length > 1 ? `<div class="legend">${live.map((s, si) =>
    `<span><i style="background:${s.color || SERIES_COLORS[si % SERIES_COLORS.length]}"></i>${esc(s.label)}</span>`).join('')}</div>` : '';
  return `<div class="chartbox"><svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px">
    ${grid}${refLines}${lines}${xlabs}</svg>${legend}</div>`;
}
export function chart(data, { color = 'var(--accent)', h = 150, fmt = v => nice(v) } = {}) {
  return chartMulti([{ label: '', color, points: data }], { h, fmt });
}

/* ---------------- sound and wake lock (as Ironlog) ---------------- */
export const Cue = {
  ctx: null,
  unlock() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx || this.ctx.state === 'closed') this.ctx = new AC();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    } catch (e) { return null; }
  },
  beep(freq = 800, ms = 120, at = 0) {
    if (S.settings.sound === false) return;
    const c = this.ctx;
    if (!c || c.state === 'closed') return;
    try {
      const t = c.currentTime + 0.03 + at, len = Math.max(60, ms) / 1000;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.4, t + 0.012);
      g.gain.setValueAtTime(0.4, t + len - 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + len + 0.02);
    } catch (e) { /* a missed beep is not worth a crash */ }
  },
  buzz(p) { if (S.settings.vibrate === false || !navigator.vibrate) return; try { navigator.vibrate(p); } catch (e) { /* unsupported */ } },
  countIn() { this.beep(800, 120, 0); this.beep(800, 120, 1); this.beep(1200, 450, 2); this.buzz(60); setTimeout(() => this.buzz(60), 1000); setTimeout(() => this.buzz(250), 2000); },
  done() { this.beep(1200, 650); this.buzz([220, 120, 220]); },
};
export const Awake = {
  who: new Set(), lock: null, pending: false,
  hold(name) { this.who.add(name); this._take(); },
  release(name) {
    this.who.delete(name);
    if (!this.who.size && this.lock) { const l = this.lock; this.lock = null; l.release().catch(() => {}); }
  },
  async _take() {
    if (this.lock || this.pending || !this.who.size) return;
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    this.pending = true;
    try {
      const l = await navigator.wakeLock.request('screen');
      if (!this.who.size) l.release().catch(() => {});
      else { this.lock = l; l.addEventListener('release', () => { if (this.lock === l) this.lock = null; }); }
    } catch (e) { /* refused */ }
    this.pending = false;
  },
};
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Awake._take(); });

/* ---------------- daily clip recording (as Ironlog, roadmap 03) ---------------- */
export const CLIP = { w: 480, h: 640, fps: 30, bps: 1.5e6, ms: 1000, index: 'heilsa.clips' };
export function clipMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  return ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    .find(t => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) || null;
}
export function clipRecorder(canvas, opts = {}) {
  const mime = clipMime();
  const rec = new MediaRecorder(canvas.captureStream(CLIP.fps), { mimeType: mime, videoBitsPerSecond: opts.bps || CLIP.bps });
  const chunks = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const done = new Promise(res => { rec.onstop = () => res(new Blob(chunks, { type: mime.split(';')[0] })); });
  return { start: () => rec.start(), stop: () => { if (rec.state !== 'inactive') rec.stop(); return done; } };
}
export function clipVideoEl(src) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto';
  if (src) v.src = src;
  return v;
}
export function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('could not read the image')); im.src = src; });
}

/* ---------------- files ---------------- */
export function saveBlob(text, type, name) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------------- router ---------------- */
/* render() reaches ui.js through `shell`, so a screen can redraw without importing the shell. */
export const shell = { render() {} };
export function render() { shell.render(); }
export let page = 'home';
export function go(p) { page = p; render(); window.scrollTo(0, 0); }
