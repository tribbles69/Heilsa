/* Heilsa — storage. The log is one JSON value in IndexedDB (key heilsa.v1),
   photos and clips are blobs beside it. localStorage is the fallback when
   IndexedDB is down, as in Ironlog. Nothing here leaves the phone; the Hub
   (hub.js) publishes only the subset Settings allows. */
import { DEFAULT_STATE, S, setState } from './state.js';
import { toast } from './kit.js';

export const KEY = 'heilsa.v1';
const DB_NAME = 'heilsa', DB_STORE = 'kv';
let dbPromise = null;
function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((res, rej) => {
    if (!self.indexedDB) return rej(new Error('no indexedDB'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(DB_STORE)) req.result.createObjectStore(DB_STORE); };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
    req.onblocked = () => rej(new Error('blocked'));
  });
  dbPromise.catch(() => { dbPromise = null; });   // a failed open is tried again next time
  return dbPromise;
}
export function idb(mode, fn) {
  return openDB().then(db => new Promise((res, rej) => {
    const tx = db.transaction(DB_STORE, mode);
    const r = fn(tx.objectStore(DB_STORE));
    if (mode === 'readwrite') tx.oncomplete = () => res(r.result);   // a write counts once it commits
    else r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    tx.onabort = () => rej(tx.error || new Error('aborted'));
  }));
}
/* A localStorage copy is written only when IndexedDB failed, and is newer than it. */
const fallbackMark = k => `${k}.fallback`;
export async function storeGet(k, strict) {
  try { if (localStorage.getItem(fallbackMark(k))) { const ls = localStorage.getItem(k); if (ls != null) return ls; } } catch (e) { /* blocked */ }
  let failed = null;
  try { const v = await idb('readonly', st => st.get(k)); if (v != null) return v; } catch (e) { failed = e; }
  let ls = null;
  try { ls = localStorage.getItem(k); } catch (e) { /* blocked */ }
  if (strict && ls == null && failed && self.indexedDB) throw new Error(`This phone's storage didn't answer (${failed.message || failed.name || 'read failed'})`);
  return ls;
}
let warned = false;
export async function storePut(k, v) {
  let ok = false;
  try {
    await idb('readwrite', st => st.put(v, k)); ok = true;
    try { if (localStorage.getItem(fallbackMark(k))) { localStorage.removeItem(k); localStorage.removeItem(fallbackMark(k)); } } catch (e) { /* blocked */ }
  } catch (e) {
    try { localStorage.setItem(k, v); localStorage.setItem(fallbackMark(k), String(Date.now())); ok = true; } catch (e2) { ok = false; }
  }
  if (ok) warned = false;
  else if (!warned) { warned = true; toast('⚠ Storage is not responding — export a backup from Settings.'); }
  return ok;
}

/* The stored log, its missing pieces filled from the defaults. Arrays that
   aren't arrays are emptied rather than trusted. */
export function normalise(src) {
  const st = structuredClone(DEFAULT_STATE);
  if (!src || typeof src !== 'object') return st;
  st.settings = Object.assign(st.settings, src.settings && typeof src.settings === 'object' ? src.settings : {});
  st.settings.hubShare = Object.assign(structuredClone(DEFAULT_STATE.settings.hubShare), st.settings.hubShare || {});
  for (const k of ['weighins', 'calipers', 'measures', 'bp', 'glucose', 'imports']) st[k] = Array.isArray(src[k]) ? src[k].filter(x => x && typeof x === 'object') : [];
  return st;
}
export async function load() {
  const raw = await storeGet(KEY, true);
  let v = null;
  try { v = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { v = null; }
  setState(normalise(v));
}
let timer = null;
export function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 250);
}
export function flush() {
  clearTimeout(timer);
  askPersist();
  return storePut(KEY, JSON.stringify(S));
}
/* Ask the browser not to evict Heilsa's storage when space runs low. */
let asked = false;
function askPersist() {
  if (asked || !(navigator.storage && navigator.storage.persist)) return;
  asked = true;
  navigator.storage.persist().catch(() => {});
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { flush(); });
