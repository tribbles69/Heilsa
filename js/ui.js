/* Heilsa — the screens: Home, Weight, Body (body fat and measurements),
   Photos (photos and the daily clip), Vitals (blood pressure and glucose),
   Settings and the welcome sheet. The cards and forms are Ironlog's Health
   tab (js/health.js, 0.101.0), so the two read alike while both exist. */
import { $, APP_VERSION, U, addDaysISO, ageFrom, daysBetween, dlen, dw, esc, fmtDate, hubAppName, hubCacheNow, ironlogCheckins,
  lenU, nice, nowHM, relDay, toCm, toKg, today, uid, wt } from './core.js';
import { CAL_METHODS, CAL_SITES, MEAS_SITES, avgOn, bwAll, bwSeries, caliperCalc, caliperTests, measKeys, measLabel,
  measSeries } from './body.js';
import { KEY, flush, idb, save } from './db.js';
import { GOOGLE_CLIENT_ID, driveClientId, driveDisconnect, driveMeta, driveToken, driveTokenValid, setDriveMeta } from './drive.js';
import { HUB_FILE, HUB_FOLDER, HUB_ITEMS, hubForget, hubMeta, hubShareOpts, hubSync } from './hub.js';
import { applyImport, exportBackup, exportCsv, importSummaryHtml, readImport } from './io.js';
import { Awake, a11yPass, chart, chartMulti, closeAllModals, closeModal, confirmDlg, go, modal, page, render, selectOnFocus, shell,
  toast } from './kit.js';
import { importMedia, mediaPlan, openClipPick, openClipRecord, openClipTimelapse, openPhotoAdd, openPhotoCompare,
  paintClipStrip, paintPhotos } from './media.js';
import { DEFAULT_STATE, S, setState } from './state.js';
import { GLU_CTX, GLU_DEFAULT_TARGETS, MGDL_PER_MMOL, bpBand, byWhen, gluBand, gluCtxName, gluLabel, gluShow, gluTargets,
  gluToMmol, gluUnit } from './vitals.js';

const notAhead = d => (d && d > today() ? today() : d);   // date boxes' max is only advisory
const bandChip = b => `<span class="chip" style="border-color:${b.color};color:${b.color}">${esc(b.label)}</span>`;
const signed = (v, dp = 1) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(dp);
const sg = (v, unit) => v == null ? '' : `${v > 0 ? '▲' : v < 0 ? '▼' : '±'} ${nice(Math.abs(v))}${unit}`;

/* A change worth publishing: save, and if Drive is signed in this session,
   update Hub/heilsa.json a few seconds later. */
let hubTimer = null;
export function commit() {
  save();
  clearTimeout(hubTimer);
  if (!driveMeta().connected || !driveTokenValid()) return;
  hubTimer = setTimeout(() => driveToken(false).then(t => hubSync(t)).then(() => render()).catch(() => {}), 3000);
}

/* ============================================================ HOME */
function hubLine() {
  const hc = hubCacheNow(), m = driveMeta();
  if (!m.connected) return '<div class="sub">Not connected to Google Drive, so nothing is shared with Ironlog. Settings → Google Drive.</div>';
  return `<div class="sub">${hc && hc.readAt ? `Hub as of ${esc(relDay(new Date(hc.readAt).toISOString().slice(0, 10)).toLowerCase())}${Object.keys(hc.apps).length ? ` · reading ${Object.keys(hc.apps).map(a => esc(hubAppName(a))).join(', ')}` : ' · no other apps there yet'}.` : 'Hub not read yet — tap Sync in Settings.'}</div>`;
}
function viewHome() {
  const { avg } = bwSeries(), a = avg[avg.length - 1];
  const a7 = a ? avgOn(avg, addDaysISO(a.date, -7)) : null;
  const bw = a ? { v: wt(a.v), d: a7 && a7.date !== a.date ? `${sg(dw(a.v - a7.v), U())} / 7 d` : '7-day avg' } : null;
  const tests = caliperTests(), t0 = tests[0], t1 = t0 && tests.slice(1).find(x => x.t.method === t0.t.method);
  const bf = t0 ? { v: `${t0.r.bf.toFixed(1)}%`, d: `${Math.round(t0.r.sum)} mm${t1 ? ` · ${sg(+(t0.r.bf - t1.r.bf).toFixed(1), '%')}` : ''}` } : null;
  const ser = measSeries();
  const site = ser.waist ? 'waist' : Object.keys(ser).sort((x, y) => ser[x].slice(-1)[0].date < ser[y].slice(-1)[0].date ? 1 : -1)[0];
  const ms = site ? ser[site] : null, m0 = ms && ms[ms.length - 1], m1 = ms && ms[ms.length - 2];
  const meas = m0 ? { k: measLabel(site), v: `${nice(dlen(m0.v))}${lenU()}`, d: m1 ? sg(+dlen(m0.v - m1.v).toFixed(1), lenU()) : esc(relDay(m0.date)) } : null;
  const bps = [...S.bp].sort(byWhen), bpl = bps.filter(r => r.date <= today()).pop();
  const bp = bpl ? { v: `${bpl.sys}/${bpl.dia}`, d: `${esc(bpBand(bpl.sys, bpl.dia).label)} · ${esc(relDay(bpl.date))}` } : null;
  const gls = [...S.glucose].sort(byWhen), gl = gls.filter(r => r.date <= today()).pop();
  const glu = gl ? { v: `${gluShow(gl.mmol)}`, d: `${esc(gluBand(gl.mmol, gl.ctx).label)} · ${esc(relDay(gl.date))}` } : null;
  const tile = (pg, k, x, empty) => `<button class="stat" data-go="${pg}" aria-label="${esc(k)}: ${x ? esc(x.v) : esc(empty)} — open" style="text-align:left;cursor:pointer;font:inherit;color:inherit">
    <div class="k">${esc(k)}</div><div class="v" style="font-size:18px">${x ? x.v : '—'}</div><div class="d">${x ? x.d : esc(empty)}</div></button>`;
  const cis = ironlogCheckins().filter(c => c.date <= today() && daysBetween(c.date, today()) <= 13).sort((x, y) => x.date < y.date ? 1 : -1);
  const ciBits = c => [c.weight > 0 ? wt(c.weight) : '', c.sleepH > 0 ? `sleep ${nice(c.sleepH)} h` : '', c.energy ? `energy ${c.energy}/5` : '',
    c.soreness ? `soreness ${c.soreness}/5` : '', c.stress ? `stress ${c.stress}/5` : ''].filter(Boolean).join(' · ');
  return `<h1>Heilsa</h1>
  <div class="sub" style="margin-bottom:14px">Bodyweight, body fat, measurements, photos and vitals — kept on this phone.</div>
  <div class="stats grid3" style="margin-bottom:8px">
    ${tile('weight', 'Bodyweight', bw, 'No weigh-ins')}
    ${tile('body', 'Body fat', bf, 'No tests')}
    ${tile('body', meas ? meas.k : 'Waist', meas, 'No measurements')}
  </div>
  <div class="stats grid2" style="margin-bottom:13px">
    ${tile('vitals', 'Blood pressure', bp, 'No readings')}
    ${tile('vitals', `Glucose · ${gluLabel()}`, glu, 'No readings')}
  </div>
  <div class="card" style="margin-bottom:13px">
    <div class="eyebrow" style="margin-bottom:8px">Check-ins from Ironlog</div>
    ${cis.length ? cis.slice(0, 7).map(c => `<div class="exline"><span class="dimmer">${fmtDate(c.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span><span class="mono">${esc(ciBits(c)) || '—'}</span></div>`).join('')
      : '<div class="sub">None to show. Ironlog shares its check-ins through the Hub: connect both apps to Google Drive and sync each once. Sleep, energy, soreness and stress appear only if Ironlog\'s Hub sharing has them switched on.</div>'}
    <div style="margin-top:8px">${hubLine()}</div>
  </div>`;
}

/* ============================================================ WEIGHT */
function viewWeight() {
  const { pts, avg } = bwSeries();
  const last = pts[pts.length - 1], lastAvg = avg[avg.length - 1];
  const chg = days => { if (!lastAvg) return null; const then = avgOn(avg, addDaysISO(lastAvg.date, -days)); return then && then.date !== lastAvg.date ? lastAvg.v - then.v : null; };
  const c7 = chg(7), c30 = chg(30);
  const all = bwAll().reverse();
  return `<h1>Weight</h1>
  <div class="card" style="margin-bottom:13px">
    <div class="row between" style="margin-bottom:8px"><div class="eyebrow">Bodyweight</div><button class="btn xs" id="wAdd">+ Log weight</button></div>
    ${pts.length ? `<div class="stats grid3" style="margin-bottom:8px">
        <div class="stat"><div class="k">Latest</div><div class="v">${wt(last.v)}</div><div class="d">${esc(relDay(last.date))}</div></div>
        <div class="stat"><div class="k">7-day avg</div><div class="v">${wt(lastAvg.v)}</div><div class="d">${c7 != null ? `${signed(dw(c7))} ${U()} / 7 d` : '—'}</div></div>
        <div class="stat"><div class="k">30 days</div><div class="v" style="font-size:17px">${c30 != null ? `${signed(dw(c30))} ${U()}` : '—'}</div><div class="d">change in avg</div></div>
      </div>
      ${chartMulti([{ label: 'Weigh-ins', color: 'var(--dim2)', points: pts.map(p => ({ date: p.date, v: dw(p.v) })) },
        { label: '7-day average', color: 'var(--accent)', points: avg.map(p => ({ date: p.date, v: dw(p.v) })) }], { fmt: v => nice(v) })}`
      : '<div class="sub">No weigh-ins yet. Log one here; Ironlog\'s check-in weights join them once both apps share through the Hub.</div>'}
  </div>
  ${all.length ? `<div class="card" style="margin-bottom:13px"><div class="eyebrow" style="margin-bottom:6px">Weigh-ins</div>
    ${all.slice(0, 30).map(x => x.from === 'heilsa'
      ? `<button class="exline" data-w="${esc(x.id)}" style="width:100%;background:none;border:0;color:inherit;text-align:left"><span class="dimmer">${fmtDate(x.date)}</span><span class="mono">${wt(x.kg)}</span></button>`
      : `<div class="exline"><span class="dimmer">${fmtDate(x.date)}</span><span class="mono">${wt(x.kg)} <span class="chip">${esc(hubAppName(x.from))}</span></span></div>`).join('')}
    <div class="sub" style="margin-top:6px">Weights marked Ironlog are its check-ins, read from the Hub; change them in Ironlog. On a day with both, the one saved later counts.</div></div>` : ''}`;
}
function openWeight(id) {
  const old = id ? S.weighins.find(x => x.id === id) : null;
  const w0 = old ? { ...old } : { id: uid(), date: today() };
  modal({
    title: old ? 'Weigh-in' : 'Log weight',
    body: `<div class="grid2">
      <div class="field"><label for="wD">Date</label><input type="date" id="wD" value="${esc(w0.date)}" max="${today()}"></div>
      <div class="field"><label for="wKg">Weight (${U()})</label><input type="number" step="0.1" inputmode="decimal" id="wKg" value="${w0.kg ? dw(w0.kg) : ''}"></div></div>
      <div class="sub">One weigh-in a day: a second one for the same day replaces it.</div>`,
    foot: `${old ? '<button class="btn danger" id="wDel">Delete</button>' : ''}<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="wSave">Save</button>`,
    onOpen: bg => {
      bg.querySelectorAll('input').forEach(selectOnFocus);
      const box = $('#wKg', bg);
      const del = $('#wDel', bg);
      if (del) del.onclick = () => confirmDlg('Delete this weigh-in?', () => { S.weighins = S.weighins.filter(x => x.id !== w0.id); commit(); closeAllModals(); render(); });
      $('#wSave', bg).onclick = () => {
        const v = parseFloat(box.value);
        /* a box left as drawn keeps its stored kg (Ironlog B-176) */
        const kg = old && box.value === box.defaultValue ? old.kg : Number.isFinite(v) ? Math.round(toKg(v) * 100) / 100 : 0;
        if (!(kg >= 20 && kg <= 400)) return toast(`Enter a weight in ${U()}`);
        const date = notAhead($('#wD', bg).value) || today();
        S.weighins = S.weighins.filter(x => x.id !== w0.id && x.date !== date);
        S.weighins.push({ id: w0.id, date, kg, mt: Date.now() });
        commit(); closeModal(); render(); toast(`${wt(kg)} saved`, 'green');
      };
    },
  });
}

/* ============================================================ BODY */
let bodyMeasSite = 'waist';
function viewBody() {
  const tests = caliperTests(), lastT = tests[0], method = lastT ? lastT.t.method : null;
  const same = tests.filter(x => x.t.method === method).reverse();
  const bfCard = `<div class="card" id="hlBf" style="margin-bottom:13px">
    <div class="row between" style="margin-bottom:8px"><div class="eyebrow">Body fat · calipers</div><button class="btn xs" id="bdCal">+ New test</button></div>
    ${lastT ? `<div class="stats grid3" style="margin-bottom:8px">
        <div class="stat"><div class="k">Body fat</div><div class="v">${lastT.r.bf.toFixed(1)}<small>%</small></div><div class="d">${esc(CAL_METHODS[method].short)} · ${esc(relDay(lastT.t.date))}</div></div>
        <div class="stat"><div class="k">Skinfolds</div><div class="v">${Math.round(lastT.r.sum)}<small>mm</small></div><div class="d">sum of ${lastT.r.sites.length}</div></div>
        <div class="stat"><div class="k">Lean / fat</div><div class="v" style="font-size:16px">${lastT.r.leanKg ? `${nice(dw(lastT.r.leanKg))} / ${nice(dw(lastT.r.fatKg))}` : '—'}</div><div class="d">${lastT.r.leanKg ? U() : 'no weigh-in within 3 days'}</div></div>
      </div>
      ${lastT.r.odd ? '<div class="sub" style="color:var(--gold);margin-bottom:6px">That result is outside 3–50% — check the readings.</div>' : ''}
      ${lastT.r.past ? '<div class="sub" style="color:var(--gold);margin-bottom:6px">Skinfolds this large are past what this equation was built on. The figure is its ceiling; the real one is higher. Durnin–Womersley copes better.</div>' : ''}
      ${same.length > 1 ? `<div class="grid2" style="gap:8px">
        <div><div class="sub">Body fat %</div>${chart(same.map(x => ({ date: x.t.date, v: x.r.bf })), { h: 110, fmt: v => v.toFixed(1) })}</div>
        <div><div class="sub">Skinfold sum (mm)</div>${chart(same.map(x => ({ date: x.t.date, v: x.r.sum })), { h: 110, color: 'var(--blue)', fmt: v => Math.round(v) })}</div>
      </div>` : ''}
      <div class="sub" style="margin:8px 0 4px">The skinfold sum is the raw measurement — the % comes from a population equation that may not fit you. Watch both.</div>
      ${tests.slice(0, 8).map(x => `<button class="exline wide" data-cal-edit="${esc(x.t.id)}" style="width:100%;background:none;border:0;color:inherit;text-align:left">
        <span class="dimmer">${fmtDate(x.t.date)}</span><span class="mono">${x.r.bf.toFixed(1)}% · ${Math.round(x.r.sum)} mm · ${esc(CAL_METHODS[x.t.method].short)}</span></button>`).join('')}`
      : '<div class="sub">No caliper tests yet. Jackson–Pollock 3 or 7-site, or Durnin–Womersley 4-site; up to three readings a site, averaged.</div>'}
  </div>`;
  const ser = measSeries();
  const keys = [...measKeys().filter(k => ser[k]), ...Object.keys(ser).filter(k => k.startsWith('x:'))];
  const baseOf = k => k.replace(/_[lr]$/, '');
  const siteOpts = [...new Set(keys.map(baseOf))];
  if (!siteOpts.includes(bodyMeasSite) && siteOpts.length) bodyMeasSite = siteOpts[0];
  const plotKeys = keys.filter(k => baseOf(k) === bodyMeasSite);
  const L = v => nice(dlen(v));
  const measCard = `<div class="card" id="hlMeas" style="margin-bottom:13px">
    <div class="row between" style="margin-bottom:8px"><div class="eyebrow">Measurements · ${lenU()}</div><button class="btn xs" id="bdMeas">+ Add</button></div>
    ${keys.length ? `<table class="vartable"><thead><tr><th style="text-align:left">Site</th><th class="r">Latest</th><th class="r">Last change</th><th class="r">Since first</th></tr></thead><tbody>
      ${keys.map(k => { const s = ser[k], a = s[s.length - 1], p = s[s.length - 2], f = s[0];
        return `<tr><td>${esc(measLabel(k))}</td><td class="r mono">${L(a.v)}</td><td class="r mono dimmer">${p ? signed(dlen(a.v - p.v)) : '—'}</td><td class="r mono dimmer">${s.length > 1 ? signed(dlen(a.v - f.v)) : '—'}</td></tr>`; }).join('')}
      </tbody></table>
      <div class="row" style="gap:8px;margin:10px 0 4px;align-items:center"><label class="sub" for="bdSite">Chart</label>
        <select id="bdSite" style="flex:1">${siteOpts.map(k => `<option value="${esc(k)}" ${k === bodyMeasSite ? 'selected' : ''}>${esc(measLabel(k).replace(' (L)', ''))}</option>`).join('')}</select></div>
      ${chartMulti(plotKeys.map(k => ({ label: measLabel(k), points: ser[k].map(p => ({ date: p.date, v: dlen(p.v) })) })), { h: 130 })}
      <div class="sub" style="margin-top:6px">${[...S.measures].sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 6).map(m => `<button class="btn xs ghost" data-meas-edit="${esc(m.id)}" style="margin:2px">${fmtDate(m.date, { day: 'numeric', month: 'short' })}</button>`).join('')}</div>`
      : '<div class="sub">No measurements yet. Any subset each time — waist alone is fine.</div>'}
  </div>`;
  return `<h1>Body</h1>${bfCard}${measCard}`;
}
function openCaliper(id) {
  const old = id ? S.calipers.find(x => x.id === id) : null;
  const age0 = ageFrom(S.settings.dob);
  const t0 = old ? structuredClone(old) : { id: uid(), date: today(), method: (S.calipers.slice(-1)[0] || {}).method || 'jp3', sex: S.settings.sex === 'female' ? 'female' : 'male', age: age0 || null, mm: {} };
  const draw = () => {
    const M = CAL_METHODS[t0.method], sites = M.sites(t0.sex);
    return `<div class="grid2">
        <div class="field"><label for="clDate">Date</label><input type="date" id="clDate" value="${t0.date}"></div>
        <div class="field"><label for="clMethod">Method</label><select id="clMethod">${Object.entries(CAL_METHODS).map(([k, m]) => `<option value="${k}" ${k === t0.method ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></div>
      </div>
      <div class="grid2">
        <div class="field"><label for="clSex">Equation for</label><select id="clSex"><option value="male" ${t0.sex !== 'female' ? 'selected' : ''}>Male</option><option value="female" ${t0.sex === 'female' ? 'selected' : ''}>Female</option></select></div>
        <div class="field"><label for="clAge">Age</label><input type="number" inputmode="numeric" id="clAge" value="${t0.age || ''}" placeholder="years"></div>
      </div>
      <div class="sub" style="margin:2px 0 8px">Right side of the body, standing relaxed. Pinch, place the caliper 1 cm from your fingers, read after about 2 s. Up to three readings a site — they're averaged.</div>
      ${sites.map(s => { const r = (t0.mm[s] || []); return `<div class="field" style="margin-bottom:8px"><label>${esc(CAL_SITES[s][0])} <span class="dimmer" style="font-weight:400">mm</span></label>
        <div class="sub" style="margin:-2px 0 4px;font-size:12px">${esc(CAL_SITES[s][1])}</div>
        <div class="row" style="gap:6px">${[0, 1, 2].map(i => `<input type="number" step="0.5" inputmode="decimal" data-cl="${s}" data-i="${i}" value="${r[i] || ''}" placeholder="${i ? 'optional' : 'mm'}" aria-label="${esc(CAL_SITES[s][0])} reading ${i + 1}" style="min-width:0">`).join('')}</div></div>`; }).join('')}
      <div id="clOut" class="card tight" style="margin-top:6px"></div>`;
  };
  modal({
    title: old ? 'Caliper test' : 'New caliper test',
    body: draw(),
    foot: `${old ? '<button class="btn danger" id="clDel">Delete</button>' : ''}<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="clSave">Save</button>`,
    onOpen: bg => {
      const read = () => {
        t0.date = $('#clDate', bg).value || t0.date;
        t0.method = $('#clMethod', bg).value; t0.sex = $('#clSex', bg).value;
        t0.age = +$('#clAge', bg).value || null;
        const mm = {};
        bg.querySelectorAll('[data-cl]').forEach(inp => { const val = +inp.value; if (!(val > 0)) return; (mm[inp.dataset.cl] = mm[inp.dataset.cl] || []).push(val); });
        t0.mm = mm;
      };
      const out = () => {
        const r = caliperCalc(t0), o = $('#clOut', bg);
        if (!o) return;
        o.innerHTML = !(t0.age > 0) ? '<span class="sub">Enter your age to see the result.</span>'
          : !r || !r.complete ? '<span class="sub">Fill every site to see the result.</span>'
          : `<b>${r.bf.toFixed(1)}%</b> body fat · <span class="mono">${Math.round(r.sum * 10) / 10} mm</span> sum · density ${r.bd.toFixed(4)}
            ${r.leanKg ? `<div class="sub">Lean ${wt(r.leanKg)} · fat ${wt(r.fatKg)} (at ${wt(r.wKg)})</div>` : '<div class="sub">No weigh-in within 3 days — lean and fat mass need one.</div>'}
            ${r.odd ? '<div class="sub" style="color:var(--gold)">Outside 3–50% — check the readings.</div>' : ''}
            ${r.past ? '<div class="sub" style="color:var(--gold)">Skinfolds this large are past what this equation was built on. The figure is its ceiling; the real one is higher. Durnin–Womersley copes better.</div>' : ''}
            ${r.young ? '<div class="sub" style="color:var(--gold)">Durnin–Womersley is for 17 and over — using the 17–19 band.</div>' : ''}`;
      };
      const bind = () => {
        bg.querySelectorAll('input, select').forEach(el => { el.oninput = () => { read(); out(); }; });
        ['#clMethod', '#clSex'].forEach(sel => { $(sel, bg).onchange = () => { read(); $('.modal-body', bg).innerHTML = draw(); bind(); out(); }; });
      };
      bind(); out();
      const del = $('#clDel', bg);
      if (del) del.onclick = () => confirmDlg('Delete this caliper test?', () => { S.calipers = S.calipers.filter(x => x.id !== t0.id); commit(); closeAllModals(); render(); }, 'Delete');
      $('#clSave', bg).onclick = () => {
        read();
        if (!(t0.age > 0)) return toast('Enter an age — the equations need it');
        const bad = Object.values(t0.mm).flat().find(x => x < 2 || x > 80);
        if (bad) return toast(`${bad} mm is outside 2–80 — check that reading`);
        const r = caliperCalc(t0);
        if (!r || !r.complete) return toast('Fill in every site for this method');
        t0.mt = Date.now();
        S.calipers = S.calipers.filter(x => x.id !== t0.id); S.calipers.push(t0);
        commit(); closeModal(); render(); toast(`${r.bf.toFixed(1)}% body fat saved`, 'green');
      };
    },
  });
}
function openMeasure(id) {
  const old = id ? S.measures.find(x => x.id === id) : null;
  const m0 = old ? structuredClone(old) : { id: uid(), date: today(), cm: {}, custom: {} };
  const prevCustom = [...new Set(S.measures.flatMap(m => Object.keys(m.custom || {})))];
  const customs = [...new Set([...prevCustom, ...Object.keys(m0.custom || {})])];
  const inp = (key, label, val) => `<div class="field" style="margin:0"><label for="ms_${esc(key)}">${esc(label)}</label>
    <input type="number" step="0.1" inputmode="decimal" id="ms_${esc(key)}" data-ms="${esc(key)}" value="${val ? nice(dlen(val)) : ''}" placeholder="${lenU()}"></div>`;
  modal({
    title: old ? 'Measurements' : 'Add measurements',
    body: `<div class="field"><label for="msDate">Date</label><input type="date" id="msDate" value="${m0.date}"></div>
      <div class="sub" style="margin-bottom:8px">In ${lenU()}. Fill any you took; leave the rest blank. Relaxed, tape snug not tight, same time of day each time.</div>
      ${MEAS_SITES.map(([k, lab, lr]) => lr
        ? `<div class="grid2" style="gap:8px;margin-bottom:8px">${inp(k + '_l', lab + ' — left', m0.cm[k + '_l'])}${inp(k + '_r', lab + ' — right', m0.cm[k + '_r'])}</div>`
        : `<div style="margin-bottom:8px">${inp(k, lab, m0.cm[k])}</div>`).join('')}
      <div class="eyebrow" style="margin:10px 0 6px">Your own sites</div>
      <div id="msCustom">${customs.map(n => `<div style="margin-bottom:8px">${inp('x:' + n, n, (m0.custom || {})[n])}</div>`).join('')}</div>
      <div class="row" style="gap:8px"><input id="msNew" class="grow" placeholder="New site, e.g. shoulders" maxlength="24" aria-label="New site name"><button class="btn sm" id="msAdd">Add</button></div>`,
    foot: `${old ? '<button class="btn danger" id="msDel">Delete</button>' : ''}<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="msSave">Save</button>`,
    onOpen: bg => {
      $('#msAdd', bg).onclick = () => {
        const n = $('#msNew', bg).value.trim();
        if (!n) return;
        if ([...bg.querySelectorAll('[data-ms]')].some(el => el.dataset.ms === 'x:' + n)) return toast('Already there');
        const d = document.createElement('div'); d.style.marginBottom = '8px'; d.innerHTML = inp('x:' + n, n, null);
        $('#msCustom', bg).appendChild(d); $('#msNew', bg).value = '';
        d.querySelector('input').focus();
      };
      const del = $('#msDel', bg);
      if (del) del.onclick = () => confirmDlg('Delete these measurements?', () => { S.measures = S.measures.filter(x => x.id !== m0.id); commit(); closeAllModals(); render(); }, 'Delete');
      $('#msSave', bg).onclick = () => {
        const cm = {}, custom = {};
        bg.querySelectorAll('[data-ms]').forEach(el => {
          const v = +el.value; if (!(v > 0)) return;
          const k = el.dataset.ms, was = k.startsWith('x:') ? (m0.custom || {})[k.slice(2)] : (m0.cm || {})[k];
          const c = el.value === el.defaultValue && was > 0 ? was : Math.round(toCm(v) * 10) / 10;   // an untouched box keeps what was stored (Ironlog B-123)
          if (k.startsWith('x:')) custom[k.slice(2)] = c; else cm[k] = c;
        });
        if (!Object.keys(cm).length && !Object.keys(custom).length) return toast('Enter at least one measurement');
        const rec = { id: m0.id, date: $('#msDate', bg).value || m0.date, cm, custom, mt: Date.now() };
        S.measures = S.measures.filter(x => x.id !== rec.id); S.measures.push(rec);
        commit(); closeModal(); render(); toast('Measurements saved', 'green');
      };
    },
  });
}

/* ============================================================ PHOTOS */
function viewPhotos() {
  return `<h1>Photos</h1>
  <div class="card" id="hlPhoto" style="margin-bottom:13px">
    <div class="row between" style="margin-bottom:8px"><div class="eyebrow">Progress photos</div>
      <span class="row" style="gap:6px"><button class="btn xs ghost" id="bdCompare">Compare</button><button class="btn xs" id="bdPhoto">+ Add</button></span></div>
    <div id="bdPhotos" class="sub">Loading…</div>
    <div class="sub" style="margin-top:8px">Photos stay on this phone — never in backups, the Hub or Drive.</div>
    <input type="file" id="bdPhotoFile" accept="image/*" style="display:none" aria-hidden="true">
  </div>
  <div class="card" id="hlClip" style="margin-bottom:13px">
    <div class="row between" style="margin-bottom:8px"><div class="eyebrow">Daily clip · one second a day</div>
      <button class="btn xs ghost" id="clTl">▶ Timelapse</button></div>
    <div id="clStrip" class="sub">Loading…</div>
    <div class="row" style="gap:8px;margin-top:10px">
      <button class="btn sm primary grow" id="clRec">● Record today</button>
      <button class="btn sm grow" id="clPick">From gallery</button>
    </div>
    <div class="sub" style="margin-top:8px">Same spot, same light, same pose — the camera shows a ghost of your last clip to line up with. Clips stay on this phone — never in backups or Drive.</div>
    <input type="file" id="clFile" accept="video/*" style="display:none" aria-hidden="true">
  </div>`;
}

/* ============================================================ VITALS */
function bpCard() {
  const rs = [...S.bp].sort(byWhen), last = rs.filter(r => r.date <= today()).pop() || rs[rs.length - 1];
  const wk = rs.filter(r => daysBetween(r.date, today()) <= 6 && daysBetween(r.date, today()) >= 0);
  const avg = k => Math.round(wk.reduce((a, r) => a + r[k], 0) / wk.length);
  const days = [...new Set(rs.map(r => r.date))];
  const dayMean = (d, k) => { const x = rs.filter(r => r.date === d); return x.reduce((a, r) => a + r[k], 0) / x.length; };
  return `<div class="card" id="hlBp" style="margin-bottom:13px">
    <div class="row between" style="margin-bottom:8px"><div class="eyebrow">Blood pressure</div><button class="btn xs" id="bpAdd">+ Reading</button></div>
    ${last ? `<div class="stats grid2" style="margin-bottom:8px">
        <div class="stat"><div class="k">Latest</div><div class="v">${last.sys}/${last.dia}</div><div class="d">${bandChip(bpBand(last.sys, last.dia))} ${esc(relDay(last.date))}${last.time ? ' ' + esc(last.time) : ''}</div></div>
        <div class="stat"><div class="k">7-day average</div><div class="v">${wk.length ? `${avg('sys')}/${avg('dia')}` : '—'}</div><div class="d">${wk.length ? `${bandChip(bpBand(avg('sys'), avg('dia')))} ${wk.length} reading${wk.length === 1 ? '' : 's'}` : 'none this week'}</div></div>
      </div>
      ${bpBand(last.sys, last.dia).id === 'veryhigh' ? '<div class="sub" style="color:var(--red);margin-bottom:6px">A reading this high: if you also feel unwell — chest pain, breathlessness, a bad headache, blurred vision — get urgent medical help (NHS 111, or 999 in an emergency). If you feel fine, rest 5 minutes and measure again.</div>' : ''}
      ${days.length > 1 ? chartMulti([{ label: 'Systolic', color: 'var(--accent)', points: days.map(d => ({ date: d, v: dayMean(d, 'sys') })) },
        { label: 'Diastolic', color: 'var(--blue)', points: days.map(d => ({ date: d, v: dayMean(d, 'dia') })) }], { h: 130, fmt: v => Math.round(v),
          refs: [{ v: 120, color: 'var(--accent)', label: '120' }, { v: 80, color: 'var(--blue)', label: '80' }] })
        + '<div class="sub" style="margin-top:2px">Dotted lines: top of the ideal range (120 systolic, 80 diastolic). Below its line is in range.</div>' : ''}
      ${rs.slice(-8).reverse().map(r => `<button class="exline" data-bp="${esc(r.id)}" style="width:100%;background:none;border:0;color:inherit;text-align:left">
        <span class="dimmer">${fmtDate(r.date, { day: 'numeric', month: 'short' })}${r.time ? ' ' + esc(r.time) : ''}</span>
        <span class="mono">${r.sys}/${r.dia}${r.pulse ? ` · ${r.pulse} bpm` : ''} ${bandChip(bpBand(r.sys, r.dia))}</span></button>`).join('')}`
      : '<div class="sub">No readings yet. Sit for 5 minutes first, arm supported at heart height; two readings a minute apart is better than one.</div>'}
    <div class="sub" style="margin-top:8px">NHS bands for home readings: low 90/60 or under, ideal up to 120/80, raised above that, high from 135/85. Reference, not a diagnosis.</div>
  </div>`;
}
function gluCard() {
  const rs = [...S.glucose].sort(byWhen), last = rs.filter(r => r.date <= today()).pop() || rs[rs.length - 1];
  const f14 = rs.filter(r => daysBetween(r.date, today()) <= 13 && daysBetween(r.date, today()) >= 0);
  const inT = f14.filter(r => gluBand(r.mmol, r.ctx).id === 'in').length, lows = f14.filter(r => r.mmol < 4).length;
  const t = gluTargets();
  const series = (name, ctxs, color) => {
    const x = rs.filter(r => ctxs.includes(r.ctx)), ds = [...new Set(x.map(r => r.date))];
    return { label: name, color, points: ds.map(d => { const y = x.filter(r => r.date === d); return { date: d, v: +gluShow(y.reduce((a, r) => a + r.mmol, 0) / y.length) }; }) };
  };
  return `<div class="card" id="hlGlu" style="margin-bottom:13px">
    <div class="row between" style="margin-bottom:8px"><div class="eyebrow">Blood glucose · ${gluLabel()}</div>
      <span class="row" style="gap:6px"><button class="btn xs ghost" id="gluTargets">Targets</button><button class="btn xs" id="gluAdd">+ Reading</button></span></div>
    ${last ? `<div class="stats grid2" style="margin-bottom:8px">
        <div class="stat"><div class="k">Latest</div><div class="v">${gluShow(last.mmol)}<small>${gluLabel()}</small></div><div class="d">${bandChip(gluBand(last.mmol, last.ctx))} ${esc(gluCtxName(last.ctx).toLowerCase())}</div></div>
        <div class="stat"><div class="k">In target · 14 days</div><div class="v">${f14.length ? Math.round(inT / f14.length * 100) + '<small>%</small>' : '—'}</div><div class="d">${f14.length} reading${f14.length === 1 ? '' : 's'}${lows ? ` · <b style="color:var(--blue)">${lows} low</b>` : ''}</div></div>
      </div>
      ${rs.length > 1 ? chartMulti([series('Before meals', ['fasting', 'before', 'bedtime', 'other'], 'var(--accent)'), series('After meals', ['after'], 'var(--purple)')], { h: 130, fmt: v => gluUnit() === 'mgdl' ? Math.round(v) : v.toFixed(1) }) : ''}
      ${rs.slice(-8).reverse().map(r => `<button class="exline" data-glu="${esc(r.id)}" style="width:100%;background:none;border:0;color:inherit;text-align:left">
        <span class="dimmer">${fmtDate(r.date, { day: 'numeric', month: 'short' })}${r.time ? ' ' + esc(r.time) : ''} · ${esc(gluCtxName(r.ctx).toLowerCase())}</span>
        <span class="mono">${gluShow(r.mmol)} ${bandChip(gluBand(r.mmol, r.ctx))}</span></button>`).join('')}`
      : '<div class="sub">No readings yet. Add a reading with its context — before or after a meal — so it\'s judged against the right target.</div>'}
    <div class="sub" style="margin-top:8px">Your targets: ${gluShow(t.before[0])}–${gluShow(t.before[1])} before meals, ${gluShow(t.after[0])}–${gluShow(t.after[1])} two hours after. Under ${gluShow(4)} is always shown as low. The defaults are NHS general targets — your diabetes team's targets come first; set them under Targets. Reference, not advice.</div>
  </div>`;
}
function viewVitals() { return `<h1>Vitals</h1>${bpCard()}${gluCard()}`; }
function openBp(id) {
  const old = id ? S.bp.find(x => x.id === id) : null;
  const r = old ? { ...old } : { id: uid(), date: today(), time: nowHM() };
  modal({
    title: old ? 'Blood pressure reading' : 'New blood pressure reading',
    body: `<div class="grid2">
        <div class="field"><label for="bpD">Date</label><input type="date" id="bpD" value="${esc(r.date)}" max="${today()}"></div>
        <div class="field"><label for="bpT">Time</label><input type="time" id="bpT" value="${esc(r.time || '')}"></div>
        <div class="field"><label for="bpS">Systolic (top)</label><input type="number" inputmode="numeric" id="bpS" value="${r.sys || ''}" placeholder="e.g. 122"></div>
        <div class="field"><label for="bpDi">Diastolic (bottom)</label><input type="number" inputmode="numeric" id="bpDi" value="${r.dia || ''}" placeholder="e.g. 78"></div>
        <div class="field"><label for="bpP">Pulse — optional</label><input type="number" inputmode="numeric" id="bpP" value="${r.pulse || ''}"></div>
        <div class="field"><label for="bpA">Arm — optional</label><select id="bpA"><option value="">—</option><option value="L" ${r.arm === 'L' ? 'selected' : ''}>Left</option><option value="R" ${r.arm === 'R' ? 'selected' : ''}>Right</option></select></div>
      </div>
      <div class="field"><label for="bpN">Note — optional</label><input id="bpN" value="${esc(r.note || '')}" maxlength="80" placeholder="e.g. after training, missed tablet"></div>`,
    foot: `${old ? '<button class="btn danger" id="bpDel">Delete</button>' : ''}<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="bpSave">Save</button>`,
    onOpen: bg => {
      bg.querySelectorAll('input').forEach(selectOnFocus);
      const del = $('#bpDel', bg);
      if (del) del.onclick = () => confirmDlg('Delete this reading?', () => { S.bp = S.bp.filter(x => x.id !== r.id); commit(); closeAllModals(); render(); });
      $('#bpSave', bg).onclick = () => {
        const n = s => { const v = parseInt($(s, bg).value, 10); return Number.isFinite(v) ? v : null; };
        const sys = n('#bpS'), dia = n('#bpDi'), pulse = n('#bpP');
        if (!(sys >= 50 && sys <= 300 && dia >= 30 && dia <= 200 && sys > dia)) return toast('Check the numbers — the top one is higher, e.g. 122 / 78');
        Object.assign(r, { date: notAhead($('#bpD', bg).value) || today(), time: $('#bpT', bg).value || '', sys, dia, mt: Date.now() });
        if (pulse > 0) r.pulse = pulse; else delete r.pulse;
        const arm = $('#bpA', bg).value; if (arm) r.arm = arm; else delete r.arm;
        const note = $('#bpN', bg).value.trim(); if (note) r.note = note; else delete r.note;
        S.bp = S.bp.filter(x => x.id !== r.id); S.bp.push(r);
        commit(); closeModal(); render();
        const b = bpBand(sys, dia);
        toast(`${sys}/${dia} · ${b.label}`, b.id === 'ideal' ? 'green' : '');
      };
    },
  });
}
function openGlucose(id) {
  const old = id ? S.glucose.find(x => x.id === id) : null;
  const r = old ? { ...old } : { id: uid(), date: today(), time: nowHM(), ctx: 'before' };
  let ctx = r.ctx || 'before';
  modal({
    title: old ? 'Glucose reading' : 'New glucose reading',
    body: `<div class="grid2">
        <div class="field"><label for="glD">Date</label><input type="date" id="glD" value="${esc(r.date)}" max="${today()}"></div>
        <div class="field"><label for="glT">Time</label><input type="time" id="glT" value="${esc(r.time || '')}"></div>
      </div>
      <div class="field"><label for="glV">Reading (${gluLabel()})</label><input type="number" inputmode="decimal" step="${gluUnit() === 'mgdl' ? 1 : 0.1}" id="glV" value="${r.mmol ? gluShow(r.mmol) : ''}"></div>
      <div class="field"><label>When</label><div class="seg wrap" id="glCtx">${GLU_CTX.map(([k, l]) => `<button data-v="${k}" class="${ctx === k ? 'on' : ''}">${esc(l)}</button>`).join('')}</div></div>
      <div class="field"><label for="glN">Note — optional</label><input id="glN" value="${esc(r.note || '')}" maxlength="80" placeholder="e.g. after training, corrected"></div>`,
    foot: `${old ? '<button class="btn danger" id="glDel">Delete</button>' : ''}<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="glSave">Save</button>`,
    onOpen: bg => {
      bg.querySelectorAll('input').forEach(selectOnFocus);
      bg.querySelectorAll('#glCtx button').forEach(b => b.onclick = () => { ctx = b.dataset.v; bg.querySelectorAll('#glCtx button').forEach(x => x.classList.toggle('on', x === b)); a11yPass(bg); });
      const del = $('#glDel', bg);
      if (del) del.onclick = () => confirmDlg('Delete this reading?', () => { S.glucose = S.glucose.filter(x => x.id !== r.id); commit(); closeAllModals(); render(); });
      $('#glSave', bg).onclick = () => {
        const v = parseFloat($('#glV', bg).value), mmol = Number.isFinite(v) ? gluToMmol(v) : null;
        if (!(mmol >= 0.5 && mmol <= 40)) return toast(`Enter a reading in ${gluLabel()}`);
        Object.assign(r, { date: notAhead($('#glD', bg).value) || today(), time: $('#glT', bg).value || '', mmol: Math.round(mmol * 100) / 100, ctx, mt: Date.now() });
        const note = $('#glN', bg).value.trim(); if (note) r.note = note; else delete r.note;
        S.glucose = S.glucose.filter(x => x.id !== r.id); S.glucose.push(r);
        commit(); closeModal(); render();
        const b = gluBand(r.mmol, ctx);
        toast(`${gluShow(r.mmol)} ${gluLabel()} · ${b.label}`, b.id === 'in' ? 'green' : '');
      };
    },
  });
}
function openGluTargets() {
  const t = gluTargets();
  let unit = gluUnit();
  const show = mm => unit === 'mgdl' ? Math.round(mm * MGDL_PER_MMOL) : (Math.round(mm * 10) / 10);
  const body = () => `<div class="field"><label>Units</label><div class="seg" id="gtU">
        <button data-v="mmol" class="${unit === 'mmol' ? 'on' : ''}">mmol/L</button><button data-v="mgdl" class="${unit === 'mgdl' ? 'on' : ''}">mg/dL</button></div></div>
      <div class="grid2">
        <div class="field"><label for="gtB0">Before meals — from</label><input type="number" inputmode="decimal" id="gtB0" value="${show(t.before[0])}"></div>
        <div class="field"><label for="gtB1">to</label><input type="number" inputmode="decimal" id="gtB1" value="${show(t.before[1])}"></div>
        <div class="field"><label for="gtA0">2 h after meals — from</label><input type="number" inputmode="decimal" id="gtA0" value="${show(t.after[0])}"></div>
        <div class="field"><label for="gtA1">to</label><input type="number" inputmode="decimal" id="gtA1" value="${show(t.after[1])}"></div>
      </div>
      <div class="sub">Fasting, bedtime and other readings use the before-meals target. Defaults are NHS general targets (4–7 before meals, 5–9 after); targets vary, so use the ones your diabetes team gave you. Under 4 mmol/L is always shown as low.</div>
      <button class="btn xs ghost" id="gtReset" style="margin-top:8px">Back to the NHS defaults</button>`;
  modal({
    title: 'Glucose targets',
    body: body(),
    foot: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="gtSave">Save</button>',
    onOpen: bg => {
      const read = () => { const g = s => { const v = parseFloat($(s, bg).value); return Number.isFinite(v) ? (unit === 'mgdl' ? v / MGDL_PER_MMOL : v) : null; };
        return { before: [g('#gtB0'), g('#gtB1')], after: [g('#gtA0'), g('#gtA1')] }; };
      const bind = () => {
        bg.querySelectorAll('#gtU button').forEach(b => b.onclick = () => { const cur = read(); if (cur.before.every(x => x > 0) && cur.after.every(x => x > 0)) Object.assign(t, cur); unit = b.dataset.v; $('.modal-body', bg).innerHTML = body(); bind(); });
        $('#gtReset', bg).onclick = () => { t.before = GLU_DEFAULT_TARGETS.before; t.after = GLU_DEFAULT_TARGETS.after; $('.modal-body', bg).innerHTML = body(); bind(); };
        bg.querySelectorAll('input').forEach(selectOnFocus);
      };
      bind();
      $('#gtSave', bg).onclick = () => {
        const n = read(), ok = p => p[0] > 0 && p[1] > p[0] && p[1] < 40;
        if (!ok(n.before) || !ok(n.after)) return toast('Each target needs a low below its high');
        const r2 = p => p.map(x => Math.round(x * 100) / 100);
        S.settings.glucoseUnit = unit;
        S.settings.glucoseTargets = { before: r2(n.before), after: r2(n.after) };
        save(); closeModal(); render(); toast('Targets saved', 'green');
      };
    },
  });
}

/* ============================================================ IMPORT */
export function openBringIn() {
  const file = $('#importFile');
  file.onchange = async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    const r = readImport(await f.text());
    if (r.error) return toast(r.error);
    if (r.kind === 'media') return openMediaIn(r.media);
    modal({
      title: r.kind === 'heilsa' ? 'Restore from a backup' : 'Bring in from Ironlog',
      body: importSummaryHtml(r),
      foot: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="imGo">Bring it in</button>',
      onOpen: bg => {
        $('#imGo', bg).onclick = () => {
          const plan = applyImport(r), n = Object.values(plan).reduce((a, b) => a + b, 0);
          commit(); closeAllModals(); render();
          toast(n ? `${n} record${n === 1 ? '' : 's'} brought in` : 'Nothing new — it was all here already', 'green');
        };
      },
    });
  };
  file.click();
}
/* Ironlog's photos and clips file (Move to Health, Ironlog 0.102.0). */
async function openMediaIn(m) {
  const plan = await mediaPlan(m);
  const n = plan.photos.length + plan.clips.length;
  const pl = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  modal({
    title: 'Bring in photos and clips',
    body: `<p style="margin:0 0 8px">From Ironlog: ${n ? `${pl(plan.photos.length, 'photo')} and ${pl(plan.clips.length, 'clip')} to bring in.` : 'nothing new — they are all here already.'}</p>
      ${plan.already ? `<p class="sub" style="margin:0 0 6px">${pl(plan.already, 'item')} already here (a photo with the same id, or a clip for a day that has one) will be left as they are.</p>` : ''}
      ${plan.bad ? `<p class="sub" style="margin:0 0 6px">${pl(plan.bad, 'item')} couldn't be read and will be left out.</p>` : ''}
      <p class="sub" style="margin:0">They stay on this phone, as always. Once they're in, you can delete the file.</p>
      <div class="bar" style="margin-top:10px"><i id="miBar" style="width:0%"></i></div><div class="sub" id="miOut" style="margin-top:6px"></div>`,
    foot: `<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="miGo" ${n ? '' : 'disabled'}>Bring them in</button>`,
    sticky: true,
    onOpen: bg => {
      $('#miGo', bg).onclick = async () => {
        $('#miGo', bg).disabled = true;
        Awake.hold('media');
        try {
          const r = await importMedia(plan, (i, t) => { $('#miBar', bg).style.width = `${(i / t * 100).toFixed(1)}%`; $('#miOut', bg).textContent = `${i} of ${t}…`; });
          S.imports = [...(S.imports || []), { at: Date.now(), from: 'ironlog-media', counts: { photos: r.photos, clips: r.clips } }];
          save(); closeAllModals(); go('photos');
          toast(`${pl(r.photos, 'photo')} and ${pl(r.clips, 'clip')} brought in${r.failed ? ` · ${r.failed} couldn't be saved` : ''}`, r.failed ? '' : 'green');
        } finally { Awake.release('media'); }
      };
    },
  });
}
function openWelcome() {
  modal({
    title: 'Welcome to Heilsa',
    body: `<p style="margin:0 0 10px">Your bodyweight, body fat, measurements, progress photos, blood pressure and glucose, kept on this phone.</p>
      <p class="sub" style="margin:0 0 10px">Coming from Ironlog? In Ironlog, Settings → Data → Move to Health saves your body data (and, if you like, your photos and clips) as files; pick them here. An Ironlog JSON export works too. Your check-ins stay in Ironlog; Heilsa shows them once both apps are connected to Google Drive.</p>
      <p class="sub" style="margin:0">Nothing is sent anywhere unless you connect your own Google Drive in Settings.</p>`,
    foot: '<button class="btn ghost" id="wcFresh">Start fresh</button><button class="btn primary" id="wcIn">Bring in from Ironlog</button>',
    onOpen: bg => {
      $('#wcFresh', bg).onclick = () => { S.settings.welcomed = true; save(); closeModal(); };
      $('#wcIn', bg).onclick = () => { S.settings.welcomed = true; save(); closeModal(); openBringIn(); };
    },
  });
}

/* ============================================================ SETTINGS */
function relTime(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : relDay(new Date(ms).toISOString().slice(0, 10)).toLowerCase();
}
function driveBlock() {
  const m = driveMeta(), hm = hubMeta(), hc = hubCacheNow(), o = hubShareOpts();
  return `<div id="stDrive">
    ${m.connected ? `<div class="sub" style="margin-bottom:8px">✓ Connected.${hm.writtenAt ? ` Last synced ${relTime(hm.writtenAt)}.` : ''}${hc && Object.keys(hc.apps).length ? ` Reading ${Object.keys(hc.apps).map(a => esc(hubAppName(a))).join(', ')}.` : ''}${hm.error ? ` <span style="color:var(--red)">Last try: ${esc(hm.error)}.</span>` : ''}</div>
      <div class="row" style="gap:8px;margin-bottom:8px"><button class="btn sm primary grow" id="stSync">Sync now</button><button class="btn sm ghost" id="stOff">Disconnect</button></div>`
      : `<div class="sub" style="margin-bottom:8px">Connect your own Google Drive to share with Ironlog through the Hub. Heilsa can only see files its sister apps made there — nothing else in your Drive — and nothing goes to any Heilsa server.</div>
      <button class="btn sm primary wide" id="stSync" style="margin-bottom:8px">Connect Google Drive</button>`}
    <div class="eyebrow" style="margin:10px 0 6px">Hub sharing</div>
    <div class="sub" style="margin-bottom:8px">Heilsa writes <b>${esc(HUB_FOLDER)}/${esc(HUB_FILE)}</b> in your Drive with what you switch on here, for your other apps to read (Ironlog uses your weigh-ins and body fat). Notes, photos and clips are never shared.</div>
    ${HUB_ITEMS.map(([k, label, sensitive]) => `<label class="row" style="gap:8px;align-items:center;margin-bottom:6px"><input type="checkbox" data-share="${k}" ${o[k] ? 'checked' : ''} style="width:auto">
      <span class="sub">${esc(label)}${sensitive ? ' <span style="opacity:.8">— off unless you switch it on</span>' : ''}</span></label>`).join('')}
    <details style="margin:6px 0"><summary class="sub">Advanced: Google client ID</summary>
      <input id="stClientId" aria-label="Google client ID" value="${esc(m.clientId || '')}" placeholder="${esc(GOOGLE_CLIENT_ID)}" autocomplete="off" spellcheck="false" style="margin-top:6px">
      <div class="sub" style="margin-top:4px">Every Hub app must use the same Google Cloud project, or they can't see each other's files.</div></details>
  </div>`;
}
function wireDrive(bg) {
  const el = $('#stDrive', bg);
  if (!el) return;
  el.outerHTML = driveBlock();
  const sync = $('#stSync', bg), off = $('#stOff', bg), cid = $('#stClientId', bg);
  if (cid) cid.onchange = () => { const v = cid.value.trim(), m = driveMeta(); if (v) m.clientId = v; else delete m.clientId; setDriveMeta(m); wireDrive(bg); };
  if (off) off.onclick = () => confirmDlg('Disconnect Google Drive? heilsa.json stays in your Drive; this phone stops updating it and forgets what it read from the Hub.',
    () => { driveDisconnect(); hubForget(); wireDrive(bg); render(); toast('Disconnected'); }, 'Disconnect');
  if (sync) sync.onclick = async () => {
    sync.disabled = true; sync.textContent = 'Syncing…';
    try {
      const t = await driveToken(true);
      setDriveMeta({ ...driveMeta(), connected: true });
      const r = await hubSync(t);
      toast(r && r.apps.length ? `Synced · read ${r.apps.map(hubAppName).join(', ')}` : 'Synced', 'green');
      render();
    } catch (e) { toast(e.message || 'Sync failed'); }
    wireDrive(bg);
  };
  bg.querySelectorAll('[data-share]').forEach(cb => cb.onchange = () => {
    S.settings.hubShare = { ...hubShareOpts(), [cb.dataset.share]: cb.checked };
    commit();
  });
}
function openSettings() {
  const st = S.settings;
  modal({
    title: 'Settings',
    body: `<div class="eyebrow" style="margin-bottom:8px">You</div>
      <div class="grid2">
        <div class="field"><label for="stUnits">Units</label><select id="stUnits"><option value="kg" ${U() === 'kg' ? 'selected' : ''}>kg, cm</option><option value="lb" ${U() === 'lb' ? 'selected' : ''}>lb, in</option></select></div>
        <div class="field"><label for="stSex">Caliper equations for</label><select id="stSex"><option value="">—</option><option value="male" ${st.sex === 'male' ? 'selected' : ''}>Male</option><option value="female" ${st.sex === 'female' ? 'selected' : ''}>Female</option></select></div>
      </div>
      <div class="field"><label for="stDob">Date of birth — for the caliper equations' age</label><input type="date" id="stDob" value="${esc(st.dob || '')}" max="${today()}"></div>
      <div class="hr"></div>
      <div class="eyebrow" style="margin-bottom:8px">Google Drive</div>
      ${driveBlock()}
      <div class="hr"></div>
      <div class="eyebrow" style="margin-bottom:8px">Data</div>
      <div class="sub" style="margin-bottom:8px">${S.weighins.length} weigh-ins · ${S.calipers.length} caliper tests · ${S.measures.length} measurement days · ${S.bp.length} BP · ${S.glucose.length} glucose. Your log lives only on this phone — export a backup now and then.</div>
      <div class="row" style="gap:8px"><button class="btn sm grow" id="stExport">Export backup</button><button class="btn sm grow" id="stCsv">Export CSV</button></div>
      <button class="btn sm wide" id="stImport" style="margin-top:9px">Bring in from Ironlog, or restore a backup</button>
      <button class="btn sm danger wide" id="stWipe" style="margin-top:9px">Erase everything on this phone</button>
      <div class="sub" style="margin-top:12px">Heilsa ${APP_VERSION} · <a href="CHANGELOG.md" target="_blank" rel="noopener">What's new</a>. General health information, not medical advice.</div>`,
    foot: '<button class="btn primary" data-close>Done</button>',
    onClose: () => render(),
    onOpen: bg => {
      $('#stUnits', bg).onchange = e => { S.settings.units = e.target.value; save(); };
      $('#stSex', bg).onchange = e => { S.settings.sex = e.target.value; save(); };
      $('#stDob', bg).onchange = e => { S.settings.dob = e.target.value; save(); };
      $('#stExport', bg).onclick = () => { exportBackup(); toast('Backup saved', 'green'); };
      $('#stCsv', bg).onclick = () => exportCsv(caliperCalc);
      $('#stImport', bg).onclick = () => openBringIn();
      $('#stWipe', bg).onclick = () => confirmDlg('Erase every weigh-in, test, measurement, reading, photo and clip on this phone? This cannot be undone — export a backup first if you might want it.', async () => {
        try { await idb('readwrite', s => s.clear()); } catch (e) { /* storage down */ }
        try { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '.fallback'); } catch (e) { /* blocked */ }
        driveDisconnect(); hubForget();
        setState(structuredClone(DEFAULT_STATE)); await flush();
        closeAllModals(); go('home'); toast('Erased');
      }, 'Erase everything');
      wireDrive(bg);
    },
  });
}

/* ============================================================ SHELL */
const VIEWS = { home: viewHome, weight: viewWeight, body: viewBody, photos: viewPhotos, vitals: viewVitals };
function wire(v) {
  const on = (sel, fn) => { const el = $(sel, v); if (el) el.onclick = fn; };
  v.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  on('#wAdd', () => openWeight());
  v.querySelectorAll('[data-w]').forEach(b => b.onclick = () => openWeight(b.dataset.w));
  on('#bdCal', () => openCaliper());
  on('#bdMeas', () => openMeasure());
  v.querySelectorAll('[data-cal-edit]').forEach(b => b.onclick = () => openCaliper(b.dataset.calEdit));
  v.querySelectorAll('[data-meas-edit]').forEach(b => b.onclick = () => openMeasure(b.dataset.measEdit));
  const site = $('#bdSite', v); if (site) site.onchange = () => { bodyMeasSite = site.value; render(); };
  on('#bdPhoto', () => openPhotoAdd($('#bdPhotoFile', v)));
  on('#bdCompare', () => openPhotoCompare());
  paintPhotos($('#bdPhotos', v));
  on('#clRec', () => openClipRecord());
  on('#clPick', () => openClipPick($('#clFile', v)));
  on('#clTl', () => openClipTimelapse());
  paintClipStrip($('#clStrip', v));
  on('#bpAdd', () => openBp());
  on('#gluAdd', () => openGlucose());
  on('#gluTargets', openGluTargets);
  v.querySelectorAll('[data-bp]').forEach(b => b.onclick = () => openBp(b.dataset.bp));
  v.querySelectorAll('[data-glu]').forEach(b => b.onclick = () => openGlucose(b.dataset.glu));
}
export function renderPage() {
  const p = VIEWS[page] ? page : 'home';
  const v = $('#view');
  v.innerHTML = VIEWS[p]();
  wire(v);
  a11yPass(v);
  document.querySelectorAll('#nav button[data-page]').forEach(b => {
    const cur = b.dataset.page === p;
    b.classList.toggle('active', cur);
    if (cur) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}
export function startUi() {
  shell.render = renderPage;
  document.querySelectorAll('#nav button[data-page]').forEach(b => b.onclick = () => go(b.dataset.page));
  $('#settingsBtn').onclick = openSettings;
  renderPage();
  const empty = !S.weighins.length && !S.calipers.length && !S.measures.length && !S.bp.length && !S.glucose.length;
  if (!S.settings.welcomed && empty) openWelcome();
}
