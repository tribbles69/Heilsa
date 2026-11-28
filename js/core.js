/* Heilsa — helpers everything uses: dates, units, formatting, and the Hub
   cache. No DOM at load, so the maths modules can be imported by node for
   the parity check (r&d/tools/parity.mjs). */
import { S } from './state.js';

export const APP_VERSION = '0.1.0';

/* ---------------- utils ---------------- */
export const $ = (s, r = document) => r.querySelector(s);
export const uid = () => Math.random().toString(36).slice(2, 10);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
export const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

/* ---------------- dates (local, ISO) ---------------- */
export function iso(d = new Date()) {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
export function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function today() { return iso(); }
export function daysBetween(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000); }
export function addDaysISO(s, n) { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); }
export const ISO_DAY = /^\d{4}-\d\d-\d\d$/;
export function fmtDate(s, opt) {
  return parseISO(s).toLocaleDateString('en-GB', opt || { weekday: 'short', day: 'numeric', month: 'short' });
}
export function relDay(s) {
  const d = daysBetween(today(), s);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  if (d < 0) return `${-d}d ago`;
  return `in ${d}d`;
}
export function ageFrom(dob) {
  if (!dob) return null;
  const d = parseISO(dob);
  if (!d || isNaN(d)) return null;
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) a--;
  return a >= 0 && a < 120 ? a : null;
}
export const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export function fmtSec(s) { s = Math.round(s); return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`; }

/* ---------------- units (as Ironlog) ---------------- */
export const LB_PER_KG = 2.2046226218;
export const U = () => S.settings.units === 'lb' ? 'lb' : 'kg';
export const toKg = v => U() === 'kg' ? +v : +v / LB_PER_KG;
export const fromKg = v => U() === 'kg' ? +v : +v * LB_PER_KG;
export function nice(n) { return (Math.round(n * 10) / 10).toString(); }
export function dw(kg, dec = 1) {
  if (kg == null || isNaN(kg)) return 0;
  const v = fromKg(kg);
  return +(Math.round(v * 10 ** dec) / 10 ** dec);
}
export function wt(kg, dec = 1) { return `${nice(dw(kg, dec))}${U()}`; }
export const lenU = () => U() === 'lb' ? 'in' : 'cm';
export const dlen = cm => U() === 'lb' ? cm / 2.54 : cm;
export const toCm = v => U() === 'lb' ? v * 2.54 : v;

/* ---------------- the Hub cache ---------------- */
/* What the other apps last published in the Drive Hub, as hub.js read it:
   { readAt, apps: { ironlog: { exportedAt, appVersion, formatVersion, shared } } }.
   Kept here so the body maths can read Ironlog's check-in weights. */
export const HUB_CACHE_KEY = 'heilsa.hub.cache.v1';
let hubCache;   // undefined = not loaded yet
export function setHubCache(v) { return hubCache = v; }
export function hubCacheNow() {
  if (hubCache === undefined) {
    try { hubCache = typeof localStorage === 'undefined' ? null : JSON.parse(localStorage.getItem(HUB_CACHE_KEY) || 'null'); } catch (e) { hubCache = null; }
  }
  return hubCache && typeof hubCache === 'object' && hubCache.apps && typeof hubCache.apps === 'object' ? hubCache : null;
}
export function hubShared(app) {
  const c = hubCacheNow(), a = c && c.apps[app];
  return a && a.shared && typeof a.shared === 'object' ? a.shared : null;
}
export const HUB_APP_NAMES = { ironlog: 'Ironlog', heilsa: 'Heilsa' };
export const hubAppName = app => HUB_APP_NAMES[app] || app;
/* Ironlog's check-ins as published (hub-format: date, mt, weight?, readiness?). */
export function ironlogCheckins() {
  const sh = hubShared('ironlog');
  return (sh && Array.isArray(sh.checkins) ? sh.checkins : []).filter(c => c && ISO_DAY.test(c.date));
}
