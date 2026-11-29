/* Heilsa — the log in and out.

   Out: a backup in the house envelope (Hub STANDARDS.md), and a CSV of every
   reading. Photos and clips never go in either.

   In, one picker for three kinds of file:
   - a Heilsa backup, or Ironlog's "Move to Health" file (Ironlog 000-F2d):
     both are the { app: "heilsa", data } envelope;
   - an Ironlog JSON backup (Settings → Export JSON) or its Drive sync file:
     their calipers, measurements, blood pressure and glucose are taken.
     Check-ins are not: Heilsa reads those from the Hub (health-split-spec §7).
   Everything merges by id; the same id in both, the newer `mt` wins. Nothing on
   the phone is removed by an import. */
import { APP_VERSION, ISO_DAY, esc, today } from './core.js';
import { CAL_METHODS } from './body.js';
import { save } from './db.js';
import { saveBlob } from './kit.js';
import { DEFAULT_STATE, S } from './state.js';

export const STORES = ['weighins', 'calipers', 'measures', 'bp', 'glucose'];
/* [one, many] */
export const STORE_NAMES = { weighins: ['weigh-in', 'weigh-ins'], calipers: ['caliper test', 'caliper tests'], measures: ['measurement day', 'measurement days'],
  bp: ['blood pressure reading', 'blood pressure readings'], glucose: ['glucose reading', 'glucose readings'] };
export const countOf = (n, k) => `${n} ${STORE_NAMES[k][n === 1 ? 0 : 1]}`;

export function backupObject() {
  const data = { settings: { ...S.settings } };
  STORES.forEach(k => { data[k] = S[k]; });
  return { app: 'heilsa', formatVersion: 1, appVersion: APP_VERSION, exportedAt: new Date().toISOString(), data };
}
export function exportBackup() {
  saveBlob(JSON.stringify(backupObject(), null, 2), 'application/json', `heilsa-backup-${today()}.json`);
}
const csvCell = v => v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
export function exportCsv(calc) {
  const rows = [['kind', 'date', 'time', 'kg', 'body_fat_pct', 'method', 'skinfold_sum_mm', 'site', 'cm', 'systolic', 'diastolic', 'pulse', 'glucose_mmol', 'context', 'note']];
  const row = o => rows.push(rows[0].map(k => o[k]));
  S.weighins.forEach(w => row({ kind: 'weight', date: w.date, kg: w.kg }));
  S.calipers.forEach(t => { const r = calc(t); row({ kind: 'body fat', date: t.date, method: t.method, body_fat_pct: r && r.complete ? r.bf.toFixed(1) : '', skinfold_sum_mm: r && r.complete ? r.sum.toFixed(1) : '' }); });
  S.measures.forEach(m => {
    Object.entries(m.cm || {}).forEach(([k, v]) => row({ kind: 'measurement', date: m.date, site: k, cm: v }));
    Object.entries(m.custom || {}).forEach(([k, v]) => row({ kind: 'measurement', date: m.date, site: k, cm: v }));
  });
  S.bp.forEach(r => row({ kind: 'blood pressure', date: r.date, time: r.time, systolic: r.sys, diastolic: r.dia, pulse: r.pulse, note: r.note }));
  S.glucose.forEach(r => row({ kind: 'glucose', date: r.date, time: r.time, glucose_mmol: r.mmol, context: r.ctx, note: r.note }));
  rows.splice(1, rows.length - 1, ...rows.slice(1).sort((a, b) => (a[1] + a[2]) < (b[1] + b[2]) ? -1 : 1));
  saveBlob(rows.map(r => r.map(csvCell).join(',')).join('\n') + '\n', 'text/csv', `heilsa-${today()}.csv`);
}

/* ---- reading a file ---- */
const num = v => v != null && v !== '' && Number.isFinite(+v);
const VALID = {
  weighins: x => ISO_DAY.test(x.date) && +x.kg > 0 && +x.kg < 700,
  calipers: x => ISO_DAY.test(x.date) && !!CAL_METHODS[x.method] && x.mm && typeof x.mm === 'object',
  measures: x => ISO_DAY.test(x.date) && ((x.cm && typeof x.cm === 'object') || (x.custom && typeof x.custom === 'object')),
  bp: x => ISO_DAY.test(x.date) && num(x.sys) && num(x.dia),
  glucose: x => ISO_DAY.test(x.date) && num(x.mmol) && +x.mmol > 0,
};
/* What the file holds, in Heilsa's shape, or an error. */
export function readImport(text) {
  let j;
  try { j = JSON.parse(text); } catch (e) { return { error: 'That file isn\'t JSON — pick a Heilsa backup or an Ironlog JSON export.' }; }
  if (!j || typeof j !== 'object') return { error: 'That file is empty.' };
  /* Ironlog's photos and clips file (Move to Health, Ironlog 0.102.0): media.js stores it */
  if (j.app === 'heilsa' && j.kind === 'media') return { kind: 'media', media: j };
  let kind, src, settings = {};
  if (j.app === 'heilsa' && j.data && typeof j.data === 'object') {
    kind = j.source === 'ironlog' || j.from === 'ironlog' ? 'ironlog-move' : 'heilsa';
    src = j.data; settings = j.data.settings || {};
  } else if (j.format === 'ironlog-sync' && j.data && typeof j.data === 'object') {
    kind = 'ironlog'; src = j.data; settings = j.data.settings || {};
  } else if (Array.isArray(j.workouts) || Array.isArray(j.checkins)) {
    kind = 'ironlog'; src = j; settings = j.settings || {};
  } else return { error: 'That isn\'t a Heilsa backup or an Ironlog export.' };
  const recs = {};
  STORES.forEach(k => {
    if (kind === 'ironlog' && k === 'weighins') { recs[k] = []; return; }   // check-ins come through the Hub
    recs[k] = (Array.isArray(src[k]) ? src[k] : []).filter(x => x && typeof x === 'object' && VALID[k](x));
  });
  /* an old record with no id gets one from its contents, so a second import doesn't double it */
  STORES.forEach(k => recs[k].forEach(x => { if (!x.id) x.id = `${k}-${x.date}-${x.time || ''}-${x.method || ''}`; }));
  const skipped = STORES.reduce((n, k) => n + ((Array.isArray(src[k]) ? src[k].length : 0) - recs[k].length), 0) - (kind === 'ironlog' && Array.isArray(src.weighins) ? src.weighins.length : 0);
  const keep = ['units', 'sex', 'dob', 'glucoseUnit', 'glucoseTargets'].reduce((o, k) => (settings[k] != null && settings[k] !== '' ? { ...o, [k]: settings[k] } : o), {});
  return { kind, recs, settings: keep, skipped: Math.max(0, skipped), checkins: kind === 'ironlog' && Array.isArray(src.checkins) ? src.checkins.length : 0 };
}
/* How many of each would be new or newer here. */
export function importPlan(r) {
  const out = {};
  STORES.forEach(k => {
    const have = new Map((S[k] || []).map(x => [x.id, x]));
    out[k] = r.recs[k].filter(x => { const h = have.get(x.id); return !h || (+x.mt || 0) > (+h.mt || 0); }).length;
  });
  return out;
}
export function applyImport(r) {
  const plan = importPlan(r);
  STORES.forEach(k => {
    const by = new Map((S[k] || []).map(x => [x.id, x]));
    r.recs[k].forEach(x => { const h = by.get(x.id); if (!h || (+x.mt || 0) > (+h.mt || 0)) by.set(x.id, structuredClone(x)); });
    S[k] = [...by.values()];
  });
  /* settings only fill gaps: what Heilsa already has set stays */
  const d = DEFAULT_STATE.settings;
  Object.entries(r.settings).forEach(([k, v]) => { if (S.settings[k] == null || S.settings[k] === '' || JSON.stringify(S.settings[k]) === JSON.stringify(d[k])) S.settings[k] = v; });
  S.imports = [...(S.imports || []), { at: Date.now(), from: r.kind, counts: plan }];
  S.settings.welcomed = true;
  save();
  return plan;
}
export function importSummaryHtml(r) {
  const plan = importPlan(r), lines = STORES.filter(k => r.recs[k].length).map(k => `<li>${esc(countOf(r.recs[k].length, k))}${plan[k] < r.recs[k].length ? ` (${plan[k]} new or newer)` : ''}</li>`);
  const from = r.kind === 'heilsa' ? 'a Heilsa backup' : 'Ironlog';
  return `<p style="margin:0 0 8px">From ${from}:</p>${lines.length ? `<ul style="margin:0 0 8px;padding-left:20px">${lines.join('')}</ul>` : '<p class="sub">Nothing Heilsa keeps is in this file.</p>'}
    ${r.checkins ? `<p class="sub" style="margin:0 0 6px">Its ${r.checkins} check-ins stay in Ironlog: Heilsa shows them from the Hub once both apps are connected to Google Drive.</p>` : ''}
    ${r.skipped ? `<p class="sub" style="margin:0 0 6px">${r.skipped} record${r.skipped === 1 ? '' : 's'} couldn't be read and will be left out.</p>` : ''}
    <p class="sub" style="margin:0">Nothing on this phone is removed. Photos and clips aren't in this file: Ironlog's Move to Health saves them as a second file, which you bring in the same way.</p>`;
}
