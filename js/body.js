/* Heilsa — body maths: bodyweight series, calipers, measurements. Lifted from
   Ironlog (js/training.js and js/health.js, 0.101.0) so the numbers match it
   exactly; r&d/tools/parity.mjs runs Ironlog's own answers through this file.
   Change the maths in both apps or neither. No DOM. */
import { ISO_DAY, daysBetween, ironlogCheckins, mean, today } from './core.js';
import { S } from './state.js';

/* ---------------- bodyweight ---------------- */
/* Every weigh-in Heilsa knows, oldest first: its own and the check-in weights
   Ironlog publishes to the Hub, joined by date. The same date in both: the
   newer `mt` wins (health-split-spec §4) — the same rule as Ironlog's
   bwSeries(), so both apps show the same series. Each is
   { date, kg, mt, from: 'heilsa' | 'ironlog', id? }. */
export function bwAll() {
  const by = new Map();
  (S.weighins || []).forEach(w => {
    if (w && w.kg > 0 && ISO_DAY.test(w.date)) by.set(w.date, { date: w.date, kg: +w.kg, mt: +w.mt || 0, from: 'heilsa', id: w.id });
  });
  ironlogCheckins().forEach(c => {
    if (!(+c.weight > 0)) return;
    const have = by.get(c.date), mt = +c.mt || 0;
    if (!have || mt > have.mt) by.set(c.date, { date: c.date, kg: +c.weight, mt, from: 'ironlog' });
  });
  return [...by.values()].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}
/* Up to today (one dated ahead isn't "latest" yet, as Ironlog B-158), with
   the 7-day rolling mean ending each weigh-in day. */
export function bwSeries() {
  const t = today();
  const pts = bwAll().filter(p => p.date <= t).map(p => ({ date: p.date, v: p.kg, from: p.from }));
  const avg = pts.map(p => {
    const win = pts.filter(q => { const d = daysBetween(q.date, p.date); return d >= 0 && d < 7; });
    return { date: p.date, v: mean(win.map(q => q.v)) };
  });
  return { pts, avg };
}
/* The average on a date: the last point on or before it, within a few days (Ironlog B-092). */
export const AVG_SLACK = 4;
export function avgOn(avg, date) {
  const before = avg.filter(p => p.date <= date);
  const p = before.length ? before[before.length - 1] : null;
  return p && daysBetween(p.date, date) <= AVG_SLACK ? p : null;
}
/* The nearest weigh-in within three days of a date, or null (for lean / fat mass). */
export function weightNear(date) {
  let best = null;
  bwAll().forEach(c => {
    const d = Math.abs(daysBetween(c.date, date));
    if (d <= 3 && (!best || d < best.d)) best = { d, kg: c.kg };
  });
  return best ? best.kg : null;
}

/* ---------------- calipers (verbatim from Ironlog) ---------------- */
export const CAL_SITES = {
  chest: ['Chest', 'Diagonal fold halfway between the front of the armpit and the nipple (a third of the way for women)'],
  abdomen: ['Abdomen', 'Vertical fold 2 cm to the right of the navel'],
  thigh: ['Thigh', 'Vertical fold on the front of the thigh, midway between the hip crease and the top of the kneecap'],
  triceps: ['Triceps', 'Vertical fold on the back of the upper arm, midway between shoulder and elbow'],
  suprailiac: ['Suprailiac', 'Diagonal fold just above the front of the hip bone'],
  midaxillary: ['Midaxillary', 'Vertical fold on the side of the chest, level with the bottom of the breastbone'],
  subscapular: ['Subscapular', 'Diagonal fold just below the lower tip of the shoulder blade'],
  biceps: ['Biceps', 'Vertical fold on the front of the upper arm, midway between shoulder and elbow'],
};
export const CAL_METHODS = {
  jp3: { name: 'Jackson–Pollock 3-site', short: 'JP3',
    sites: sex => sex === 'female' ? ['triceps', 'suprailiac', 'thigh'] : ['chest', 'abdomen', 'thigh'],
    bd: (s, age, sex) => sex === 'female'
      ? 1.0994921 - 0.0009929 * s + 0.0000023 * s * s - 0.0001392 * age
      : 1.10938 - 0.0008267 * s + 0.0000016 * s * s - 0.0002574 * age,
    peak: sex => sex === 'female' ? 0.0009929 / (2 * 0.0000023) : 0.0008267 / (2 * 0.0000016) },   // 216 / 258 mm
  jp7: { name: 'Jackson–Pollock 7-site', short: 'JP7',
    sites: () => ['chest', 'midaxillary', 'triceps', 'subscapular', 'abdomen', 'suprailiac', 'thigh'],
    bd: (s, age, sex) => sex === 'female'
      ? 1.097 - 0.00046971 * s + 0.00000056 * s * s - 0.00012828 * age
      : 1.112 - 0.00043499 * s + 0.00000055 * s * s - 0.00028826 * age,
    peak: sex => sex === 'female' ? 0.00046971 / (2 * 0.00000056) : 0.00043499 / (2 * 0.00000055) },   // 419 / 395 mm
  dw4: { name: 'Durnin–Womersley 4-site', short: 'DW4',
    sites: () => ['biceps', 'triceps', 'subscapular', 'suprailiac'],
    bd: (s, age, sex) => {
      const bands = DW_BANDS[sex === 'female' ? 'female' : 'male'];
      const b = bands.filter(x => age >= x[0]).pop() || bands[0];
      return b[1] - b[2] * Math.log10(s);
    } },
};
/* Durnin & Womersley (1974), [c, m] by age band. */
export const DW_BANDS = {
  male: [[17, 1.1620, 0.0630], [20, 1.1631, 0.0632], [30, 1.1422, 0.0544], [40, 1.1620, 0.0700], [50, 1.1715, 0.0779]],
  female: [[17, 1.1549, 0.0678], [20, 1.1599, 0.0717], [30, 1.1423, 0.0632], [40, 1.1333, 0.0612], [50, 1.1339, 0.0645]],
};
export const siri = bd => 495 / bd - 450;
export function caliperCalc(t) {
  const M = CAL_METHODS[t.method];
  if (!M) return null;
  const sites = M.sites(t.sex);
  const means = sites.map(s => { const r = ((t.mm || {})[s] || []).filter(x => x > 0); return r.length ? mean(r) : null; });
  if (means.some(x => x == null)) return { sites, means, complete: false };
  const sum = means.reduce((a, b) => a + b, 0);
  /* The Jackson–Pollock curves are quadratics that turn over: past `peak` a
     bigger skinfold sum gave a LOWER body fat (Ironlog B-052). Hold the sum
     at the turning point, so the figure is the equation's ceiling, and say so. */
  const peak = M.peak ? M.peak(t.sex) : Infinity, past = sum > peak;
  const bd = M.bd(Math.min(sum, peak), t.age || 0, t.sex);
  const bf = siri(bd);
  const w = weightNear(t.date);
  return { sites, means, complete: true, sum, bd, bf, past, odd: !(bf >= 3 && bf <= 50), young: t.method === 'dw4' && t.age < 17,
    wKg: w, fatKg: w ? w * bf / 100 : null, leanKg: w ? w * (1 - bf / 100) : null };
}
/* Complete tests, newest first, with their results. */
export function caliperTests() {
  return [...(S.calipers || [])].sort((a, b) => a.date < b.date ? 1 : -1)
    .map(t => ({ t, r: caliperCalc(t) })).filter(x => x.r && x.r.complete);
}

/* ---------------- measurements ---------------- */
export const MEAS_SITES = [['neck', 'Neck'], ['chest', 'Chest'], ['waist', 'Waist'], ['hips', 'Hips'],
  ['arm', 'Upper arm', true], ['forearm', 'Forearm', true], ['thigh', 'Thigh', true], ['calf', 'Calf', true]];
export const measKeys = () => MEAS_SITES.flatMap(([k, , lr]) => lr ? [k + '_l', k + '_r'] : [k]);
export function measLabel(k) {
  if (k.startsWith('x:')) return k.slice(2);
  const [base, side] = k.split('_'), s = MEAS_SITES.find(x => x[0] === base);
  return (s ? s[1] : base) + (side ? (side === 'l' ? ' (L)' : ' (R)') : '');
}
/* Every site's series: standard keys, then custom ones as "x:name". */
export function measSeries() {
  const out = {};
  [...(S.measures || [])].sort((a, b) => a.date < b.date ? -1 : 1).forEach(m => {
    Object.entries(m.cm || {}).forEach(([k, v]) => { if (v > 0) (out[k] = out[k] || []).push({ date: m.date, v, id: m.id }); });
    Object.entries(m.custom || {}).forEach(([k, v]) => { if (v > 0) (out['x:' + k] = out['x:' + k] || []).push({ date: m.date, v, id: m.id }); });
  });
  return out;
}
