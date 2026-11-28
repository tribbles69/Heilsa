/* Heilsa — the Hub: where Heilsa and its sister apps (Ironlog first) share
   data, in the user's own Google Drive. A top-level folder `Hub`, one file per
   app: Heilsa writes only `Hub/heilsa.json` and only reads the others. Format:
   tribbles69/Hub hub-format.md; what Heilsa publishes: r&d/DATA.md → Hub.
   Built the same way as Ironlog's js/hub.js. With no Hub, no file or no
   sign-in, Heilsa works alone: it just has no Ironlog check-ins to show. */
import { APP_VERSION, HUB_CACHE_KEY, ISO_DAY, hubCacheNow, parseISO, setHubCache } from './core.js';
import { caliperTests } from './body.js';
import { driveWriteIn, gdrive } from './drive.js';
import { S } from './state.js';

export const HUB_FOLDER = 'Hub', HUB_APP = 'heilsa', HUB_FILE = 'heilsa.json', HUB_FORMAT_V = 1;
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const API = 'https://www.googleapis.com/drive/v3/files';

/* Settings → Hub sharing. Bodyweight, body fat and measurements are on unless
   switched off; blood pressure and glucose are off unless switched on. */
export const HUB_ITEMS = [
  ['bodyweight', 'Weigh-ins', false],
  ['bodyfat', 'Body fat (caliper results)', false],
  ['measurements', 'Measurements', false],
  ['bp', 'Blood pressure', true],
  ['glucose', 'Blood glucose', true],
];
export function hubShareOpts() {
  const h = (S.settings && S.settings.hubShare) || {};
  return Object.fromEntries(HUB_ITEMS.map(([k, , sensitive]) => [k, sensitive ? h[k] === true : h[k] !== false]));
}

const stamp = x => +x.mt || parseISO(x.date).getTime();   // an old record with no save time: its day
const ok = x => x && ISO_DAY.test(x.date);
const byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
/* What goes in Hub/heilsa.json: the backup envelope plus `shared`. Notes and
   photos never go. Heilsa publishes only its own weigh-ins, never Ironlog's
   back again. */
export function hubPayload(now = Date.now()) {
  const o = hubShareOpts(), shared = {};
  if (o.bodyweight) shared.bodyweight = (S.weighins || []).filter(w => ok(w) && w.kg > 0)
    .map(w => ({ date: w.date, kg: +w.kg, mt: stamp(w) })).sort(byDate);
  if (o.bodyfat) shared.bodyfat = caliperTests().filter(x => ok(x.t))
    .map(({ t, r }) => ({ date: t.date, pct: Math.round(r.bf * 100) / 100, method: t.method, sumMm: Math.round(r.sum * 10) / 10, mt: stamp(t) })).sort(byDate);
  if (o.measurements) shared.measurements = (S.measures || []).filter(ok)
    .map(m => ({ date: m.date, cm: { ...(m.cm || {}) }, custom: { ...(m.custom || {}) }, mt: stamp(m) })).sort(byDate);
  if (o.bp) shared.bp = (S.bp || []).filter(r => ok(r) && r.sys > 0 && r.dia > 0)
    .map(r => ({ date: r.date, time: r.time || '', sys: r.sys, dia: r.dia, ...(r.pulse ? { pulse: r.pulse } : {}), ...(r.arm ? { arm: r.arm } : {}), mt: stamp(r) })).sort(byDate);
  if (o.glucose) shared.glucose = (S.glucose || []).filter(r => ok(r) && r.mmol > 0)
    .map(r => ({ date: r.date, time: r.time || '', mmol: r.mmol, ctx: r.ctx, mt: stamp(r) })).sort(byDate);
  return { app: HUB_APP, formatVersion: HUB_FORMAT_V, appVersion: APP_VERSION, exportedAt: new Date(now).toISOString(), shared };
}

/* ---- Drive: the folder and its files ---- */
const q = s => encodeURIComponent(s);
async function hubFolders(token) {
  const r = await gdrive(token, `${API}?q=${q(`name='${HUB_FOLDER}' and mimeType='${FOLDER_MIME}' and 'root' in parents and trashed=false`)}&spaces=drive&orderBy=createdTime&fields=files(id,createdTime)`);
  return ((await r.json()).files || []).map(f => f.id);
}
async function hubMakeFolder(token) {
  const r = await gdrive(token, `${API}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: HUB_FOLDER, mimeType: FOLDER_MIME, parents: ['root'] }) });
  return (await r.json()).id;
}
async function hubList(token, folder) {
  const r = await gdrive(token, `${API}?q=${q(`'${folder}' in parents and trashed=false`)}&spaces=drive&fields=files(id,name,modifiedTime)&pageSize=100`);
  return ((await r.json()).files || []).filter(f => /\.json$/i.test(f.name));
}
async function hubRead(token, id) {
  const r = await gdrive(token, `${API}/${id}?alt=media`);
  if (r.status === 404) return null;
  try { return await r.json(); } catch (e) { return null; }
}
export function hubFileOk(j, app) {
  return !!(j && typeof j === 'object' && j.app === app && j.shared && typeof j.shared === 'object' && !Array.isArray(j.shared));
}

/* One Hub round: find the folder (or make it), write heilsa.json, read the
   others into the cache. Two folders made at the same moment: write to the
   oldest, read from all. */
let busy = false;
export async function hubSync(token) {
  if (!token || busy) return null;
  busy = true;
  try {
    let folders = await hubFolders(token);
    if (!folders.length) folders = [await hubMakeFolder(token)];
    const lists = await Promise.all(folders.map(f => hubList(token, f)));
    const home = folders[0], mine = lists[0].find(f => f.name === HUB_FILE);
    const now = Date.now(), body = hubPayload(now);
    const fileId = await driveWriteIn(token, home, mine ? mine.id : null, HUB_FILE, JSON.stringify(body));
    setHubMeta({ ...hubMeta(), folderId: home, fileId, writtenAt: now, error: null });
    const old = hubCacheNow(), apps = {};
    for (const f of lists.flat()) {
      const app = f.name.replace(/\.json$/i, '').toLowerCase();
      if (app === HUB_APP || !/^[a-z0-9-]+$/.test(app)) continue;
      let j = null;
      try { j = await hubRead(token, f.id); } catch (e) { j = null; }
      if (!hubFileOk(j, app)) { if (!apps[app] && old && old.apps[app]) apps[app] = old.apps[app]; continue; }
      const entry = { exportedAt: String(j.exportedAt || ''), appVersion: String(j.appVersion || ''), formatVersion: +j.formatVersion || 1, shared: j.shared };
      if (!apps[app] || entry.exportedAt > apps[app].exportedAt) apps[app] = entry;
    }
    const cache = { readAt: now, apps };
    setHubCache(cache);
    try { localStorage.setItem(HUB_CACHE_KEY, JSON.stringify(cache)); } catch (e) { /* this session still has it */ }
    return { apps: Object.keys(apps) };
  } catch (e) {
    setHubMeta({ ...hubMeta(), error: e.message || 'Hub sync failed', errorAt: Date.now() });
    throw e;
  } finally { busy = false; }
}
export function hubMeta() { try { return JSON.parse(localStorage.getItem('heilsa.hub') || '{}') || {}; } catch (e) { return {}; } }
export function setHubMeta(m) { try { localStorage.setItem('heilsa.hub', JSON.stringify(m)); } catch (e) { /* storage blocked */ } }
export function hubForget() {
  setHubCache(null);
  try { localStorage.removeItem(HUB_CACHE_KEY); localStorage.removeItem('heilsa.hub'); } catch (e) { /* storage blocked */ }
}
