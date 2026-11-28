// Parity check: Heilsa's body and vitals maths against Ironlog's own answers.
//   node "r&d/tools/parity.mjs"
// The spec (Workshop ironlog/specs/health-split-spec.md §8) asks that the
// numbers match Ironlog exactly. fixtures/parity-ironlog.json holds what
// Ironlog's caliperCalc, bpBand and gluBand returned (0.101.0, run in its page)
// for the inputs built below — the same generator, so only outputs are stored.
// If Ironlog's maths ever changes on purpose, regenerate the fixture there.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'r&d/tools/fixtures/parity-ironlog.json'), 'utf8'));

/* The app's modules are browser ES modules in a folder with no package.json;
   copy them where node reads .js as ES modules. */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'heilsa-parity-'));
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
for (const f of ['state.js', 'core.js', 'body.js', 'vitals.js']) fs.copyFileSync(path.join(ROOT, 'js', f), path.join(tmp, f));
const imp = f => import(pathToFileURL(path.join(tmp, f)).href);
const { S } = await imp('state.js');
const body = await imp('body.js'), vit = await imp('vitals.js');

const bad = [];
/* calipers: one weigh-in on 20 Nov, so tests dated 21 Nov get lean / fat mass */
S.weighins = [{ id: 'w', date: '2026-11-20', kg: 85, mt: 1 }];
const sites = { jp3: { male: ['chest', 'abdomen', 'thigh'], female: ['triceps', 'suprailiac', 'thigh'] }, jp7: ['chest', 'midaxillary', 'triceps', 'subscapular', 'abdomen', 'suprailiac', 'thigh'], dw4: ['biceps', 'triceps', 'subscapular', 'suprailiac'] };
const sets = [[8, 9], [12], [20, 21, 22], [35], [60, 70], [5.5]];
const cases = [];
let n = 0;
for (const method of ['jp3', 'jp7', 'dw4']) for (const sex of ['male', 'female']) for (const age of [16, 22, 35, 47, 63]) for (let k = 0; k < 3; k++) {
  const ss = Array.isArray(sites[method]) ? sites[method] : sites[method][sex];
  const mm = {}; ss.forEach((s, i) => { mm[s] = sets[(i + k + n) % sets.length].map(x => x * (k === 2 ? 3.2 : 1)); });
  n++;
  cases.push({ id: 'c' + n, date: n % 2 ? '2026-11-21' : '2026-10-01', method, sex, age, mm });
}
cases.push({ id: 'inc', date: '2026-11-21', method: 'jp3', sex: 'male', age: 30, mm: { chest: [10] } });
if (cases.length !== FIX.cal.length) bad.push(`caliper cases ${cases.length} ≠ fixture ${FIX.cal.length}`);
const r9 = x => x == null ? null : +x.toFixed(9);
cases.forEach((t, i) => {
  const o = body.caliperCalc(t), want = FIX.cal[i];
  const got = o && o.complete ? [r9(o.bf), r9(o.sum), r9(o.bd), +o.past, +o.odd, +o.young, o.wKg] : 0;
  if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`caliper ${t.method} ${t.sex} ${t.age} #${i}: Heilsa ${JSON.stringify(got)} ≠ Ironlog ${JSON.stringify(want)}`);
});
/* blood pressure */
let bp = '';
for (const s of [85, 90, 100, 115, 120, 121, 130, 134, 135, 150, 179, 180, 200]) for (const d of [55, 60, 61, 75, 80, 81, 84, 85, 100, 119, 120]) bp += vit.bpBand(s, d).id[0];
if (bp !== FIX.bp) bad.push(`BP bands differ:\n    Heilsa  ${bp}\n    Ironlog ${FIX.bp}`);
/* glucose, NHS defaults then a set of custom targets */
let glu = '';
for (const tg of [null, { before: [4.5, 6.5], after: [5, 8] }]) {
  S.settings.glucoseTargets = tg;
  for (const v of [2.5, 3.9, 4, 4.4, 4.5, 5, 6.5, 6.6, 7, 7.1, 8, 8.1, 9, 9.1, 15]) for (const c of ['fasting', 'before', 'after', 'bedtime', 'other']) glu += vit.gluBand(v, c).id[0];
}
if (glu !== FIX.glu) bad.push(`glucose bands differ:\n    Heilsa  ${glu}\n    Ironlog ${FIX.glu}`);

fs.rmSync(tmp, { recursive: true, force: true });
if (bad.length) { console.error(`Parity with ${FIX.from} FAILED:\n  ` + bad.slice(0, 20).join('\n  ')); process.exit(1); }
console.log(`Parity with ${FIX.from}: ${cases.length} caliper tests, ${bp.length} BP and ${glu.length} glucose readings match`);
