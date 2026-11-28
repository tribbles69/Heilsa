/* Heilsa — the log itself. S is the whole state; it lives here, below
   everything else, so the helpers can read it without importing storage.
   db.js loads and saves it; setState is the one way to replace it. */

export const DEFAULT_STATE = {
  settings: {
    units: 'kg',            // kg | lb (lengths follow: cm | in)
    sex: '',                // '' | male | female — the caliper equations' default
    dob: '',                // YYYY-MM-DD — the caliper equations' default age
    glucoseUnit: 'mmol',    // mmol | mgdl — display only; always stored in mmol/L
    glucoseTargets: null,   // { before: [lo, hi], after: [lo, hi] } in mmol/L; null = NHS defaults
    clipFacing: 'user',     // daily clip camera
    clipGhost: true,        // ghost of the last clip while lining up
    sound: true, vibrate: true,
    // Settings → Hub sharing: what goes in Hub/heilsa.json for the other apps.
    // Bodyweight, body fat and measurements are shared unless switched off;
    // blood pressure and glucose only when switched on (hub-format: sensitive).
    hubShare: { bodyweight: true, bodyfat: true, measurements: true, bp: false, glucose: false },
    welcomed: false,
  },
  weighins: [],   // { id, date, kg, mt } — Heilsa's own weigh-ins, one per day
  calipers: [],   // { id, date, method: 'jp3'|'jp7'|'dw4', sex, age, mm: { site: [readings] }, mt } — results worked out when shown
  measures: [],   // { id, date, cm: { site: cm }, custom: { name: cm }, mt }
  bp: [],         // { id, date, time, sys, dia, pulse?, arm?, note?, mt } — mmHg
  glucose: [],    // { id, date, time, mmol, ctx, note?, mt } — always mmol/L
  imports: [],    // { at, from, counts } — what Bring in from Ironlog added, for the record
};

export let S = structuredClone(DEFAULT_STATE);
export function setState(v) { return S = v; }
