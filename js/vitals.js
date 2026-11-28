/* Heilsa — blood pressure and glucose bands. Lifted from Ironlog
   (js/health.js, D16, 0.101.0) so a reading is judged the same in both;
   r&d/tools/parity.mjs checks it. Bands are NHS reference figures, shown as
   reference, never as advice. Glucose is always stored in mmol/L; mg/dL is
   display only. No DOM. */
import { S } from './state.js';

export const BP_BANDS = [
  { id: 'veryhigh', label: 'Very high', color: 'var(--red)', test: (s, d) => s >= 180 || d >= 120 },
  { id: 'high', label: 'High', color: 'var(--red)', test: (s, d) => s >= 135 || d >= 85 },
  { id: 'raised', label: 'Raised', color: 'var(--gold)', test: (s, d) => s > 120 || d > 80 },
  { id: 'low', label: 'Low', color: 'var(--blue)', test: (s, d) => s <= 90 || d <= 60 },
  { id: 'ideal', label: 'Ideal', color: 'var(--green)', test: () => true },
];
export function bpBand(s, d) { return BP_BANDS.find(b => b.test(s, d)); }

export const GLU_CTX = [['fasting', 'Fasting / waking'], ['before', 'Before a meal'], ['after', '2 h after a meal'], ['bedtime', 'Bedtime'], ['other', 'Other']];
export const GLU_DEFAULT_TARGETS = { before: [4, 7], after: [5, 9] };   // NHS general targets; a diabetes team may set others
export const MGDL_PER_MMOL = 18.016;
export function gluUnit() { return S.settings.glucoseUnit === 'mgdl' ? 'mgdl' : 'mmol'; }
export function gluShow(mmol) { return gluUnit() === 'mgdl' ? String(Math.round(mmol * MGDL_PER_MMOL)) : (Math.round(mmol * 10) / 10).toFixed(1); }
export function gluLabel() { return gluUnit() === 'mgdl' ? 'mg/dL' : 'mmol/L'; }
export function gluToMmol(v) { return gluUnit() === 'mgdl' ? v / MGDL_PER_MMOL : v; }
export function gluTargets() { const t = S.settings.glucoseTargets || {}; return { before: t.before || GLU_DEFAULT_TARGETS.before, after: t.after || GLU_DEFAULT_TARGETS.after }; }
function gluRange(ctx) { const t = gluTargets(); return ctx === 'after' ? t.after : t.before; }
/* Under 4 mmol/L is always low, whatever the targets say. */
export function gluBand(mmol, ctx) {
  const [lo, hi] = gluRange(ctx);
  if (mmol < 4) return { id: 'low', label: 'Low', color: 'var(--blue)' };
  if (mmol < lo) return { id: 'under', label: 'Below target', color: 'var(--blue)' };
  if (mmol > hi) return { id: 'over', label: 'Above target', color: 'var(--gold)' };
  return { id: 'in', label: 'In target', color: 'var(--green)' };
}
export const gluCtxName = c => (GLU_CTX.find(x => x[0] === c) || [c, c])[1];
export const byWhen = (a, b) => (a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1;
