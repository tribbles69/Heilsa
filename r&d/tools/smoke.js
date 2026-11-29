/* Runtime smoke test, run in the page (served by serve.mjs, which allows eval locally):
     fetch('r&d/tools/smoke.js').then(r => r.text()).then(t => (0, eval)(t)).then(() => smoke())
   It replaces the log on this browser with made-up data (keeping a copy, put
   back at the end), opens every screen and sheet, runs an Ironlog import and
   the Hub payload, and reports anything that throws or draws empty.
   Returns { pass, fail, results }. Made-up data only: nothing personal. */
window.smoke = async function smoke() {
  const st = await import('/js/state.js'), core = await import('/js/core.js'), kit = await import('/js/kit.js');
  const ui = await import('/js/ui.js'), io = await import('/js/io.js'), hub = await import('/js/hub.js'), body = await import('/js/body.js');
  const results = [];
  const t = async (name, fn) => {
    try { const r = await fn(); results.push({ name, ok: r !== false, note: typeof r === 'string' ? r : '' }); }
    catch (e) { results.push({ name, ok: false, note: String(e && e.stack || e).slice(0, 300) }); }
  };
  const errs = [];
  const onErr = e => errs.push(String(e.message || e.reason || e));
  window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onErr);
  const keep = { S: structuredClone(st.S), hub: core.hubCacheNow() };
  const d = n => core.addDaysISO(core.today(), n);
  st.setState({ ...structuredClone(st.DEFAULT_STATE), settings: { ...structuredClone(st.DEFAULT_STATE.settings), welcomed: true, sex: 'male', dob: '1990-05-05' },
    weighins: [0, -2, -5, -9, -20, -32].map((n, i) => ({ id: 'w' + i, date: d(n), kg: 80 + i * 0.4, mt: 1000 + i })),
    calipers: [{ id: 'c1', date: d(-1), method: 'jp3', sex: 'male', age: 36, mm: { chest: [10, 11], abdomen: [20], thigh: [14] }, mt: 5 },
      { id: 'c2', date: d(-30), method: 'jp3', sex: 'male', age: 36, mm: { chest: [12], abdomen: [22], thigh: [15] }, mt: 4 }],
    measures: [{ id: 'm1', date: d(-1), cm: { waist: 84, arm_l: 36, arm_r: 36.5 }, custom: { shoulders: 120 }, mt: 6 }, { id: 'm2', date: d(-20), cm: { waist: 85 }, custom: {}, mt: 3 }],
    bp: [{ id: 'b1', date: d(0), time: '08:00', sys: 128, dia: 82, pulse: 60, note: 'made up', mt: 7 }, { id: 'b2', date: d(-1), time: '08:00', sys: 118, dia: 76, mt: 7 }],
    glucose: [{ id: 'g1', date: d(0), time: '07:30', mmol: 5.2, ctx: 'fasting', mt: 8 }, { id: 'g2', date: d(-1), time: '13:00', mmol: 8.4, ctx: 'after', mt: 8 }] });
  /* Ironlog's check-ins as the Hub would hand them over: one day clashes with a Heilsa weigh-in */
  core.setHubCache({ readAt: Date.now(), apps: { ironlog: { exportedAt: 'x', shared: { checkins: [
    { date: d(-2), weight: 79.1, mt: 9e12, sleepH: 7, energy: 4 }, { date: d(-3), weight: 79.5, mt: 1 }, { date: d(-5), weight: 99, mt: 1 }] } } } });

  await t('bwAll joins Ironlog check-ins, newer mt wins', () => {
    const all = body.bwAll(), by = Object.fromEntries(all.map(x => [x.date, x]));
    return by[d(-2)].from === 'ironlog' && by[d(-2)].kg === 79.1 && by[d(-3)].from === 'ironlog' && by[d(-5)].from === 'heilsa' ? true : JSON.stringify(all);
  });
  for (const p of ['home', 'weight', 'body', 'photos', 'vitals']) {
    await t(`page ${p}`, async () => { kit.go(p); await new Promise(r => setTimeout(r, 120)); const v = document.querySelector('#view'); return v.textContent.trim().length > 40 || 'empty'; });
  }
  await t('home shows Ironlog check-ins', () => { kit.go('home'); return /Check-ins from Ironlog/.test(document.body.textContent) && /sleep 7 h/.test(document.body.textContent) || 'missing'; });
  const sheet = async (name, page, sel) => t(`sheet ${name}`, async () => {
    kit.closeAllModals(); kit.go(page); await new Promise(r => setTimeout(r, 60));
    const b = document.querySelector(sel); if (!b) return `no ${sel}`;
    b.click(); await new Promise(r => setTimeout(r, 80));
    const ok = kit.modalStack.length > 0 && kit.modalStack[kit.modalStack.length - 1].textContent.trim().length > 20;
    kit.closeAllModals(); return ok || 'no sheet';
  });
  await sheet('log weight', 'weight', '#wAdd');
  await sheet('edit weigh-in', 'weight', '[data-w]');
  await sheet('new caliper test', 'body', '#bdCal');
  await sheet('edit caliper test', 'body', '[data-cal-edit]');
  await sheet('measurements', 'body', '#bdMeas');
  await sheet('edit measurements', 'body', '[data-meas-edit]');
  await sheet('photo add', 'photos', '#bdPhoto');
  await sheet('BP reading', 'vitals', '#bpAdd');
  await sheet('edit BP', 'vitals', '[data-bp]');
  await sheet('glucose reading', 'vitals', '#gluAdd');
  await sheet('edit glucose', 'vitals', '[data-glu]');
  await sheet('glucose targets', 'vitals', '#gluTargets');
  await sheet('settings', 'home', '#settingsBtn');
  await t('save a weigh-in through the sheet', async () => {
    kit.closeAllModals(); kit.go('weight'); document.querySelector('#wAdd').click();
    const bg = kit.modalStack[0]; bg.querySelector('#wD').value = d(-40); bg.querySelector('#wKg').value = '81.3'; bg.querySelector('#wSave').click();
    return st.S.weighins.some(w => w.date === d(-40) && w.kg === 81.3) || 'not saved';
  });
  await t('save a caliper test through the sheet', async () => {
    kit.closeAllModals(); kit.go('body'); document.querySelector('#bdCal').click();
    const bg = kit.modalStack[0];
    bg.querySelectorAll('[data-cl][data-i="0"]').forEach((i, n) => { i.value = String(10 + n); i.dispatchEvent(new Event('input')); });
    bg.querySelector('#clSave').click();
    return st.S.calipers.length === 3 || `${st.S.calipers.length} tests`;
  });
  await t('Ironlog export import: body data in, check-ins left', async () => {
    const before = { c: st.S.calipers.length, b: st.S.bp.length, w: st.S.weighins.length };
    const ironlog = { settings: { units: 'kg', glucoseUnit: 'mmol' }, workouts: [], checkins: [{ date: d(-1), weight: 80 }],
      calipers: [{ id: 'ic1', date: d(-60), method: 'jp7', sex: 'male', age: 35, mm: { chest: [9], midaxillary: [10], triceps: [8], subscapular: [12], abdomen: [18], suprailiac: [11], thigh: [12] }, mt: 2 }, { id: 'c1', date: d(-1), method: 'jp3', mm: {}, mt: 1 }],
      measures: [{ id: 'im1', date: d(-60), cm: { waist: 88 }, custom: {}, mt: 2 }], bp: [{ id: 'ib1', date: d(-60), sys: 130, dia: 85, mt: 2 }, { id: 'bad', date: 'x', sys: 1 }],
      glucose: [{ id: 'ig1', date: d(-60), mmol: 5.5, ctx: 'before', mt: 2 }] };
    const r = io.readImport(JSON.stringify(ironlog));
    if (r.error) return r.error;
    const html = io.importSummaryHtml(r);
    io.applyImport(r);
    const ok = st.S.calipers.length === before.c + 1 && st.S.bp.length === before.b + 1 && st.S.weighins.length === before.w && r.checkins === 1 && r.skipped === 1 && /check-ins stay in Ironlog/.test(html);
    const again = io.applyImport(io.readImport(JSON.stringify(ironlog)));
    return ok && Object.values(again).every(n => n === 0) ? true : JSON.stringify({ c: st.S.calipers.length, b: st.S.bp.length, w: st.S.weighins.length, r: { skipped: r.skipped, checkins: r.checkins }, again });
  });
  await t('Heilsa backup round trip', () => {
    const b = io.backupObject(), r = io.readImport(JSON.stringify(b));
    return !r.error && r.kind === 'heilsa' && r.recs.bp.length === st.S.bp.length && r.recs.weighins.length === st.S.weighins.length || JSON.stringify(r).slice(0, 200);
  });
  await t('rejects files that are not ours', () => !!io.readImport('{"hello":1}').error && !!io.readImport('nope').error);
  await t('Hub payload: defaults leave BP and glucose out, never notes', () => {
    const p = hub.hubPayload(0), s = p.shared;
    return p.app === 'heilsa' && s.bodyweight.length === st.S.weighins.length && s.bodyfat.length >= 2 && s.measurements.length >= 2 && !('bp' in s) && !('glucose' in s)
      && !JSON.stringify(p).includes('made up') && s.bodyweight.every(x => x.mt && x.kg) || JSON.stringify(Object.keys(s));
  });
  await t('Hub payload: sensitive toggles on', () => {
    st.S.settings.hubShare = { ...st.S.settings.hubShare, bp: true, glucose: true, bodyweight: false };
    const s = hub.hubPayload(0).shared;
    st.S.settings.hubShare = structuredClone(st.DEFAULT_STATE.settings.hubShare);
    return Array.isArray(s.bp) && Array.isArray(s.glucose) && !('bodyweight' in s) && !JSON.stringify(s).includes('made up') || JSON.stringify(Object.keys(s));
  });
  await t('import summary says 1 caliper test, not tests (H-001)', () => {
    const r = io.readImport(JSON.stringify({ workouts: [], calipers: [{ id: 'one', date: d(-70), method: 'jp3', sex: 'male', age: 30, mm: { chest: [9], abdomen: [15], thigh: [12] } }] }));
    const s = io.importSummaryHtml(r).replace(/<[^>]+>/g, ' ');
    return /1 caliper test\b(?!s)/.test(s) || s.slice(0, 120);
  });
  /* Ironlog's Move to Health media file: one made-up 1×1 photo and one fake clip */
  const media = await import('/js/media.js'), db = await import('/js/db.js');
  const keepIdx = { p: await db.storeGet('heilsa.photos'), c: await db.storeGet('heilsa.clips') };
  const png1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const mfile = { app: 'heilsa', kind: 'media', formatVersion: 1, from: 'ironlog', photos: [{ id: 'smk1', date: d(-3), pose: 'side?', w: 1, h: 1, type: 'image/png', data: png1 }, { id: 'bad one', date: 'x', type: 'image/png', data: png1 }],
    clips: [{ id: 'smkc', date: d(-3), kb: 1, src: 'cam', type: 'video/webm', data: 'GkXfow==' }, { id: 'smkd', date: d(-3), kb: 1, src: 'cam', type: 'video/webm', data: 'GkXfow==' }] };
  await t('media file: read, stored, not doubled', async () => {
    const r = io.readImport(JSON.stringify(mfile));
    if (r.kind !== 'media') return 'not read as media';
    const plan = await media.mediaPlan(r.media);
    if (plan.photos.length !== 1 || plan.clips.length !== 1 || plan.bad !== 1) return JSON.stringify([plan.photos.length, plan.clips.length, plan.already, plan.bad]);
    const res = await media.importMedia(plan);
    const p = (await media.photoIndex()).find(x => x.id === 'smk1'), blob = await db.idb('readonly', s => s.get('heilsa.photo.smk1'));
    const again = await media.mediaPlan(r.media);
    return res.photos === 1 && res.clips === 1 && p && p.pose === 'front' && blob instanceof Blob && blob.size === 70 && !again.photos.length && !again.clips.length
      || JSON.stringify({ res, p, size: blob && blob.size, again: [again.photos.length, again.clips.length] });
  });
  await t('media file opens its sheet', async () => {
    const f = document.querySelector('#importFile');
    Object.defineProperty(f, 'files', { configurable: true, value: [new File([JSON.stringify({ ...mfile, photos: [], clips: [] })], 'm.json')] });
    f.click = () => {};
    ui.openBringIn(); await f.onchange(); await new Promise(r => setTimeout(r, 100));
    const ok = /Bring in photos and clips/.test((kit.modalStack[kit.modalStack.length - 1] || {}).textContent || '');
    delete f.files; delete f.click; kit.closeAllModals();
    return ok || 'no sheet';
  });
  for (const id of ['smk1']) await db.idb('readwrite', s => s.delete('heilsa.photo.' + id));
  await db.idb('readwrite', s => s.delete('heilsa.clip.smkc'));
  for (const [k, v] of [['heilsa.photos', keepIdx.p], ['heilsa.clips', keepIdx.c]]) { if (v == null) await db.idb('readwrite', s => s.delete(k)); else await db.idb('readwrite', s => s.put(v, k)); }
  kit.closeAllModals();
  window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onErr);
  if (errs.length) results.push({ name: 'no uncaught errors', ok: false, note: errs.slice(0, 5).join(' | ') });
  st.setState(keep.S); core.setHubCache(keep.hub); kit.go('home');
  const fail = results.filter(r => !r.ok).length;
  return { pass: results.length - fail, fail, results };
};
