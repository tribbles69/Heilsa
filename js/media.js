/* Heilsa — progress photos and the daily one-second clip, lifted from Ironlog
   (js/health.js, roadmap 03, progress-clip-spec). Both stay on this phone:
   never in exports, the Hub or Drive. Blobs live in IndexedDB beside the log
   (heilsa.photo.<id>, heilsa.clip.<id>) with an index each. */
import { $, addDaysISO, esc, fmtDate, fmtSec, iso, parseISO, today, uid } from './core.js';
import { idb, save, storeGet } from './db.js';
import { Awake, CLIP, Cue, clipMime, clipRecorder, clipVideoEl, closeAllModals, closeModal, confirmDlg, loadImage, modal,
  render, toast } from './kit.js';
import { S } from './state.js';

/* ---------------- progress photos ---------------- */
const PHOTO_INDEX = 'heilsa.photos';
export const PHOTO_POSES = [['front', 'Front'], ['back', 'Back'], ['left', 'Left side'], ['right', 'Right side']];
const poseName = p => (PHOTO_POSES.find(x => x[0] === p) || [0, p])[1];
const _photoUrls = new Map();
export async function photoIndex() {
  const raw = await storeGet(PHOTO_INDEX);
  try { const a = typeof raw === 'string' ? JSON.parse(raw) : raw; return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
async function photoUrl(id) {
  if (_photoUrls.has(id)) return _photoUrls.get(id);
  let blob = null;
  try { blob = await idb('readonly', st => st.get('heilsa.photo.' + id)); } catch (e) { /* no IDB */ }
  if (!(blob instanceof Blob)) return null;
  const u = URL.createObjectURL(blob);
  _photoUrls.set(id, u);
  return u;
}
async function shrinkPhoto(file) {
  const src = URL.createObjectURL(file);
  try {
    const im = await loadImage(src);
    const k = Math.min(1, 1280 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    return { blob, w: c.width, h: c.height };
  } finally { URL.revokeObjectURL(src); }
}
async function savePhoto(file, pose, date) {
  const { blob, w, h } = await shrinkPhoto(file);
  if (!blob) throw new Error('could not read the image');
  const id = uid();
  await idb('readwrite', st => st.put(blob, 'heilsa.photo.' + id));
  const idx = await photoIndex();
  idx.push({ id, date, pose, w, h });
  await idb('readwrite', st => st.put(JSON.stringify(idx), PHOTO_INDEX));
  return id;
}
async function deletePhoto(id) {
  await idb('readwrite', st => st.delete('heilsa.photo.' + id));
  const idx = (await photoIndex()).filter(p => p.id !== id);
  await idb('readwrite', st => st.put(JSON.stringify(idx), PHOTO_INDEX));
  const u = _photoUrls.get(id); if (u) { URL.revokeObjectURL(u); _photoUrls.delete(id); }
}
export async function paintPhotos(host) {
  if (!host) return;
  const idx = (await photoIndex()).sort((a, b) => a.date < b.date ? 1 : -1);
  if (!document.body.contains(host)) return;
  if (!idx.length) { host.innerHTML = 'No photos yet. Front, back and sides, same light and distance each time, make the comparison honest.'; return; }
  const byDate = {};
  idx.forEach(p => { (byDate[p.date] = byDate[p.date] || []).push(p); });
  host.innerHTML = Object.entries(byDate).slice(0, 12).map(([d, ps]) => `<div style="margin-bottom:8px"><div class="sub">${fmtDate(d)}</div>
    <div class="row wrap" style="gap:6px;margin-top:4px">${ps.map(p => `<button class="phthumb" data-photo="${esc(p.id)}" aria-label="${esc(poseName(p.pose))}, ${fmtDate(d)}"><img alt=""><span>${esc(poseName(p.pose))}</span></button>`).join('')}</div></div>`).join('');
  host.querySelectorAll('[data-photo]').forEach(async b => {
    const u = await photoUrl(b.dataset.photo);
    if (u) b.querySelector('img').src = u;
    b.onclick = () => openPhotoView(idx.find(p => p.id === b.dataset.photo));
  });
}
export function openPhotoAdd(fileInput) {
  let pose = 'front';
  modal({
    title: 'Add a progress photo',
    body: `<div class="field"><label for="phDate">Date</label><input type="date" id="phDate" value="${today()}"></div>
      <div class="seg" id="phPose" style="margin-bottom:10px">${PHOTO_POSES.map(([k, l]) => `<button data-pose="${k}" class="${k === pose ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="sub">Taken or picked from your gallery. Shrunk to 1280 px and kept only on this phone.</div>`,
    foot: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="phPick">Take or choose photo</button>',
    onOpen: bg => {
      bg.querySelectorAll('[data-pose]').forEach(b => b.onclick = () => { pose = b.dataset.pose; bg.querySelectorAll('[data-pose]').forEach(o => o.classList.toggle('on', o === b)); });
      $('#phPick', bg).onclick = () => {
        const date = $('#phDate', bg).value || today();
        fileInput.onchange = async () => {
          const f = fileInput.files[0]; fileInput.value = '';
          if (!f) return;
          try { await savePhoto(f, pose, date); closeAllModals(); render(); toast('Photo saved on this phone', 'green'); }
          catch (e) { toast(`Couldn't save the photo — ${(e && e.message) || 'storage unavailable'}`); }
        };
        fileInput.click();
      };
    },
  });
}
async function openPhotoView(p) {
  if (!p) return;
  const u = await photoUrl(p.id);
  modal({
    title: `${poseName(p.pose)} · ${fmtDate(p.date)}`,
    body: u ? `<img src="${u}" alt="Progress photo" style="display:block;width:100%;border-radius:10px">` : '<div class="empty">This photo is missing from storage.</div>',
    foot: '<button class="btn danger" id="phDel">Delete</button><button class="btn primary" data-close>Close</button>',
    onOpen: bg => {
      $('#phDel', bg).onclick = () => confirmDlg('Delete this photo? It only exists on this phone.', async () => { await deletePhoto(p.id); closeAllModals(); render(); }, 'Delete');
    },
  });
}
export async function openPhotoCompare() {
  const idx = (await photoIndex()).sort((a, b) => a.date < b.date ? -1 : 1);
  if (idx.length < 2) return toast('Add at least two photos to compare');
  let pose = (PHOTO_POSES.find(([k]) => idx.filter(p => p.pose === k).length >= 2) || PHOTO_POSES[0])[0];
  const dates = () => idx.filter(p => p.pose === pose);
  let a = null, b = null;
  const pickDefaults = () => { const ds = dates(); a = ds[0] ? ds[0].id : null; b = ds.length > 1 ? ds[ds.length - 1].id : null; };
  pickDefaults();
  const opts = sel => dates().map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${fmtDate(p.date)}</option>`).join('');
  const draw = () => `<div class="seg" id="pcPose" style="margin-bottom:10px">${PHOTO_POSES.map(([k, l]) => `<button data-pose="${k}" class="${k === pose ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${dates().length < 2 ? '<div class="empty">Fewer than two photos of this pose.</div>' : `<div class="grid2" style="gap:8px">
      <div><select id="pcA" aria-label="Earlier photo">${opts(a)}</select><img id="pcImgA" alt="Earlier photo" style="display:block;width:100%;margin-top:6px;border-radius:8px"></div>
      <div><select id="pcB" aria-label="Later photo">${opts(b)}</select><img id="pcImgB" alt="Later photo" style="display:block;width:100%;margin-top:6px;border-radius:8px"></div></div>`}`;
  modal({
    title: 'Compare photos',
    body: draw(),
    foot: '<button class="btn primary" data-close>Done</button>',
    onOpen: bg => {
      const paint = async () => {
        const ia = $('#pcImgA', bg), ib = $('#pcImgB', bg);
        if (ia && a) ia.src = await photoUrl(a) || '';
        if (ib && b) ib.src = await photoUrl(b) || '';
      };
      const bind = () => {
        bg.querySelectorAll('[data-pose]').forEach(x => x.onclick = () => { pose = x.dataset.pose; pickDefaults(); $('.modal-body', bg).innerHTML = draw(); bind(); });
        const sa = $('#pcA', bg), sb = $('#pcB', bg);
        if (sa) sa.onchange = () => { a = sa.value; paint(); };
        if (sb) sb.onchange = () => { b = sb.value; paint(); };
        paint();
      };
      bind();
    },
  });
}

/* ---------------- bringing photos and clips in ---------------- */
/* Ironlog's Move to Health media file (Ironlog 0.102.0, its r&d/DATA.md):
   { app: "heilsa", kind: "media", photos: [{ id, date, pose, w, h, type, data }],
     clips: [{ id, date, kb, src, type, data }] }, data as base64.
   Nothing on this phone is replaced: a photo whose id is already here is
   skipped, and so is a clip for a day that already has one (one a day). */
const ISO = /^\d{4}-\d\d-\d\d$/;
const okItem = (x, kind) => x && typeof x === 'object' && typeof x.id === 'string' && /^[\w-]{1,64}$/.test(x.id) && ISO.test(x.date)
  && typeof x.data === 'string' && x.data.length > 0 && typeof x.type === 'string' && x.type.startsWith(kind + '/');
export async function mediaPlan(m) {
  const photos = (Array.isArray(m.photos) ? m.photos : []).filter(x => okItem(x, 'image'));
  const clips = (Array.isArray(m.clips) ? m.clips : []).filter(x => okItem(x, 'video'));
  const bad = (Array.isArray(m.photos) ? m.photos.length : 0) + (Array.isArray(m.clips) ? m.clips.length : 0) - photos.length - clips.length;
  const haveP = new Set((await photoIndex()).map(p => p.id)), haveC = new Set((await clipIndex()).map(c => c.date));
  const newP = photos.filter(p => !haveP.has(p.id));
  const seen = new Set(), newC = [];
  [...clips].sort((a, b) => a.date < b.date ? -1 : 1).forEach(c => { if (!haveC.has(c.date) && !seen.has(c.date)) { seen.add(c.date); newC.push(c); } });
  return { photos: newP, clips: newC, already: photos.length - newP.length + clips.length - newC.length, bad };
}
function b64Blob(s, type) {
  const bin = self.atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return new Blob([out], { type });
}
/* Writes each blob, then its index entry, one at a time: a stop part-way
   leaves what was written readable, and running it again only adds the rest. */
export async function importMedia(plan, onItem) {
  const total = plan.photos.length + plan.clips.length;
  let n = 0, photos = 0, clips = 0, failed = 0;
  for (const p of plan.photos) {
    try {
      await idb('readwrite', st => st.put(b64Blob(p.data, p.type), 'heilsa.photo.' + p.id));
      const idx = await photoIndex();
      idx.push({ id: p.id, date: p.date, pose: PHOTO_POSES.some(x => x[0] === p.pose) ? p.pose : 'front', w: +p.w || 0, h: +p.h || 0 });
      await idb('readwrite', st => st.put(JSON.stringify(idx), PHOTO_INDEX));
      photos++;
    } catch (e) { failed++; }
    if (onItem) onItem(++n, total);
  }
  for (const c of plan.clips) {
    try {
      const blob = b64Blob(c.data, c.type);
      await idb('readwrite', st => st.put(blob, 'heilsa.clip.' + c.id));
      const idx = await clipIndex();
      idx.push({ id: c.id, date: c.date, type: c.type, kb: Math.round(blob.size / 1024), src: 'ironlog' });
      await idb('readwrite', st => st.put(JSON.stringify(idx), CLIP.index));
      clips++;
    } catch (e) { failed++; }
    if (onItem) onItem(++n, total);
  }
  return { photos, clips, failed };
}

/* ---------------- the daily clip ---------------- */
export const clipCan = () => !!(clipMime() && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype);
export async function clipIndex() {
  const raw = await storeGet(CLIP.index);
  try { const a = typeof raw === 'string' ? JSON.parse(raw) : raw; return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
async function clipBlob(id) {
  try { const b = await idb('readonly', st => st.get('heilsa.clip.' + id)); return b instanceof Blob ? b : null; } catch (e) { return null; }
}
/* One clip per day: a new one replaces the old. The index first, then the old blob (Ironlog B-159). */
async function saveClip(blob, date, src) {
  const id = uid();
  await idb('readwrite', st => st.put(blob, 'heilsa.clip.' + id));
  const idx = await clipIndex(), old = idx.filter(c => c.date === date);
  const next = idx.filter(c => c.date !== date);
  next.push({ id, date, type: blob.type, kb: Math.round(blob.size / 1024), src });
  await idb('readwrite', st => st.put(JSON.stringify(next), CLIP.index));
  for (const o of old) { try { await idb('readwrite', st => st.delete('heilsa.clip.' + o.id)); } catch (e) { /* stray blob, harmless */ } }
  return id;
}
async function deleteClip(id) {
  await idb('readwrite', st => st.delete('heilsa.clip.' + id));
  const idx = (await clipIndex()).filter(c => c.id !== id);
  await idb('readwrite', st => st.put(JSON.stringify(idx), CLIP.index));
}
function drawCover(x, src, sw, sh) {
  if (!(sw > 0 && sh > 0)) return;
  const k = Math.max(CLIP.w / sw, CLIP.h / sh), dw0 = sw * k, dh0 = sh * k;
  x.drawImage(src, (CLIP.w - dw0) / 2, (CLIP.h - dh0) / 2, dw0, dh0);
}
async function lastClipFrame(beforeDate) {
  const idx = (await clipIndex()).filter(c => !beforeDate || c.date < beforeDate).sort((a, b) => a.date < b.date ? 1 : -1);
  const b = idx[0] && await clipBlob(idx[0].id);
  if (!b) return null;
  const u = URL.createObjectURL(b), v = clipVideoEl(u);
  try {
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; setTimeout(rej, 4000); });
    v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
    await new Promise(res => { v.onseeked = res; setTimeout(res, 1500); });
    const c = document.createElement('canvas'); c.width = CLIP.w; c.height = CLIP.h;
    c.getContext('2d').drawImage(v, 0, 0, CLIP.w, CLIP.h);
    return c.toDataURL('image/jpeg', 0.7);
  } catch (e) { return null; } finally { URL.revokeObjectURL(u); }
}
export async function paintClipStrip(host) {
  if (!host) return;
  if (!clipCan()) { host.innerHTML = 'This browser can\'t record video clips. Chrome on Android can.'; return; }
  const idx = await clipIndex();
  if (!document.body.contains(host)) return;
  const have = new Map(idx.map(c => [c.date, c]));
  const days = [];
  for (let i = 13; i >= 0; i--) days.push(addDaysISO(today(), -i));
  let streak = 0;
  for (let d = have.has(today()) ? today() : addDaysISO(today(), -1); have.has(d); d = addDaysISO(d, -1)) streak++;
  const mb = idx.reduce((a, c) => a + (c.kb || 0), 0) / 1024;
  host.innerHTML = `<div style="margin-bottom:8px">${have.has(today()) ? '<b style="color:var(--green)">✓ Today\'s second is in.</b>' : '<b>Today: not recorded yet.</b>'}
      <span class="sub"> ${idx.length} clip${idx.length === 1 ? '' : 's'}${streak > 1 ? ` · ${streak}-day streak` : ''}${idx.length ? ` · ${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB` : ''}</span></div>
    <div class="clipdays" role="list" aria-label="Last 14 days">${days.map(d => { const c = have.get(d), p = parseISO(d);
      return `<button role="listitem" class="${c ? 'has' : ''} ${d === today() ? 'today' : ''}" ${c ? `data-clip="${esc(c.id)}"` : 'disabled'} aria-label="${fmtDate(d)}: ${c ? 'clip, tap to play' : 'no clip'}">${['S', 'M', 'T', 'W', 'T', 'F', 'S'][p.getDay()]}<br>${p.getDate()}</button>`; }).join('')}</div>`;
  host.querySelectorAll('[data-clip]').forEach(b => b.onclick = () => openClipView(idx.find(c => c.id === b.dataset.clip)));
  const rec = $('#clRec');
  if (rec) rec.textContent = have.has(today()) ? '● Redo today' : '● Record today';
}
async function openClipView(c) {
  if (!c) return;
  const b = await clipBlob(c.id);
  const u = b ? URL.createObjectURL(b) : null;
  modal({
    title: `Clip · ${fmtDate(c.date)}`,
    body: u ? `<div class="clipstage"><video src="${u}" autoplay loop muted playsinline aria-label="One-second clip from ${fmtDate(c.date)}"></video></div>` : '<div class="empty">This clip is missing from storage.</div>',
    foot: '<button class="btn danger" id="clDel">Delete</button><button class="btn primary" data-close>Close</button>',
    onClose: () => { if (u) URL.revokeObjectURL(u); },
    onOpen: bg => {
      $('#clDel', bg).onclick = () => confirmDlg('Delete this clip? It only exists on this phone.', async () => { await deleteClip(c.id); if (u) URL.revokeObjectURL(u); closeAllModals(); render(); }, 'Delete');
    },
  });
}
function clipKeepOrRetake(bg, blob, date, src, retake) {
  const u = URL.createObjectURL(blob);
  $('.clipstage', bg).innerHTML = `<video src="${u}" autoplay loop muted playsinline aria-label="The clip you just made"></video>`;
  $('.modal-foot', bg).innerHTML = '<button class="btn ghost" id="clAgain">Try again</button><button class="btn primary" id="clKeep">Keep it</button>';
  $('#clAgain', bg).onclick = () => { URL.revokeObjectURL(u); retake(); };
  $('#clKeep', bg).onclick = async () => {
    try {
      const had = (await clipIndex()).some(c => c.date === date);
      await saveClip(blob, date, src);
      URL.revokeObjectURL(u); closeAllModals(); render();
      toast(had ? `Clip for ${fmtDate(date)} replaced` : 'Clip saved on this phone', 'green');
    } catch (e) { toast(`Couldn't save the clip — ${(e && e.message) || 'storage unavailable'}`); }
  };
}
export async function openClipRecord(date = today()) {
  if (!clipCan()) return toast('This browser can\'t record clips');
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return toast('No camera access here — use From gallery');
  let facing = S.settings.clipFacing || 'user', ghostOn = S.settings.clipGhost !== false, stream = null, raf = 0, busy = false, gone = false;
  const ghost = await lastClipFrame(date);
  const cv = document.createElement('canvas'); cv.width = CLIP.w; cv.height = CLIP.h;
  const x = cv.getContext('2d');
  const cam = clipVideoEl();
  const stop = () => { cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; Awake.release('clip'); };
  const loop = () => { if (cam.readyState >= 2) drawCover(x, cam, cam.videoWidth, cam.videoHeight); raf = requestAnimationFrame(loop); };
  const open = async bg => {
    if (stream) stream.getTracks().forEach(t => t.stop());
    try {
      const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      if (gone) { got.getTracks().forEach(t => t.stop()); return; }   // closed while the permission prompt was up
      stream = got;
    } catch (e) { if (gone) return; toast('Camera not available — allow it in the browser, or use From gallery'); closeModal(); stop(); return; }
    cam.srcObject = stream; await cam.play().catch(() => {});
    cv.classList.toggle('mirror', facing === 'user');
    const g = $('.ghost', bg); if (g) g.classList.toggle('mirror', facing === 'user');
  };
  modal({
    title: 'Daily clip',
    sticky: true,
    body: `<div class="field"><label for="clDate">Date</label><input type="date" id="clDate" value="${date}" max="${today()}"></div>
      <div class="clipstage" id="clStage">${ghost ? `<img class="ghost" alt="" src="${ghost}" style="display:${ghostOn ? 'block' : 'none'}">` : ''}<div class="count" id="clCount" aria-live="assertive"></div></div>
      <div class="row" style="gap:8px;margin-top:10px;justify-content:center">
        <button class="btn sm ghost" id="clFlip">⟲ Flip camera</button>
        ${ghost ? `<button class="btn sm ghost" id="clGhost" aria-pressed="${ghostOn}">Ghost ${ghostOn ? 'on' : 'off'}</button>` : ''}
      </div>
      <div class="sub" style="margin-top:8px">${ghost ? 'Line yourself up with the ghost of your last clip. ' : ''}Tap Record: 3-2-1, then one second.</div>`,
    foot: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="clGo">● Record</button>',
    onClose: () => { gone = true; stop(); },
    onOpen: bg => {
      $('#clStage', bg).prepend(cv);
      Awake.hold('clip');
      loop();
      open(bg);
      $('#clFlip', bg).onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; S.settings.clipFacing = facing; save(); open(bg); };
      const gb = $('#clGhost', bg);
      if (gb) gb.onclick = () => { ghostOn = !ghostOn; S.settings.clipGhost = ghostOn; save(); $('.ghost', bg).style.display = ghostOn ? 'block' : 'none'; gb.textContent = `Ghost ${ghostOn ? 'on' : 'off'}`; gb.setAttribute('aria-pressed', ghostOn); };
      $('#clGo', bg).onclick = async () => {
        if (busy || !stream) return;
        busy = true;
        const d = $('#clDate', bg).value || today();
        Cue.unlock(); Cue.countIn();
        const ct = $('#clCount', bg), gh = $('.ghost', bg);
        for (const n of ['3', '2', '1']) { ct.textContent = n; await new Promise(r => setTimeout(r, 667)); }
        ct.textContent = '';
        if (gh) gh.style.display = 'none';
        const r = clipRecorder(cv);
        r.start();
        await new Promise(res => setTimeout(res, CLIP.ms));
        const blob = await r.stop();
        Cue.done();
        stop();
        busy = false;
        clipKeepOrRetake(bg, blob, d, 'cam', () => { closeModal(); openClipRecord(d); });
      };
    },
  });
}
export function openClipPick(fileInput) {
  if (!clipCan()) return toast('This browser can\'t make clips');
  fileInput.onchange = () => {
    const f = fileInput.files[0]; fileInput.value = '';
    if (!f) return;
    const u = URL.createObjectURL(f), v = clipVideoEl(u);
    const cv = document.createElement('canvas'); cv.width = CLIP.w; cv.height = CLIP.h;
    const x = cv.getContext('2d');
    const paint = () => { if (v.readyState >= 2) drawCover(x, v, v.videoWidth, v.videoHeight); };
    v.onseeked = paint;
    const d0 = f.lastModified ? iso(new Date(f.lastModified)) : today();
    modal({
      title: 'Clip from gallery',
      body: `<div class="field"><label for="clDate">Date</label><input type="date" id="clDate" value="${d0 > today() ? today() : d0}" max="${today()}"></div>
        <div class="clipstage" id="clStage"></div>
        <div class="field" style="margin-top:10px"><label for="clAt">Start at <span id="clAtV">0.0</span> s</label>
          <input type="range" id="clAt" min="0" max="0" step="0.1" value="0"></div>
        <div class="sub">Pick the second to keep. It's cropped to the same frame as every other clip.</div>`,
      foot: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="clUse">Use this second</button>',
      onClose: () => URL.revokeObjectURL(u),
      onOpen: bg => {
        $('#clStage', bg).appendChild(cv);
        const at = $('#clAt', bg);
        v.onloadedmetadata = () => { at.max = Math.max(0, (v.duration || 1) - 1).toFixed(1); v.currentTime = 0; };
        v.onerror = () => { toast('Couldn\'t read that video'); closeModal(); };
        at.oninput = () => { $('#clAtV', bg).textContent = (+at.value).toFixed(1); v.currentTime = +at.value; };
        $('#clUse', bg).onclick = async () => {
          const btn = $('#clUse', bg); btn.disabled = true; btn.textContent = 'Making it…';
          v.currentTime = +at.value;
          await new Promise(res => { v.onseeked = () => { paint(); res(); }; setTimeout(res, 1500); });
          let raf = 0; const loop = () => { paint(); raf = requestAnimationFrame(loop); };
          const r = clipRecorder(cv);
          loop(); r.start(); await v.play().catch(() => {});
          await new Promise(res => setTimeout(res, CLIP.ms));
          v.pause();
          const blob = await r.stop();
          cancelAnimationFrame(raf);
          clipKeepOrRetake(bg, blob, $('#clDate', bg).value || today(), 'pick', () => { closeModal(); openClipPick(fileInput); });
        };
      },
    });
  };
  fileInput.click();
}
async function clipRun(cv, list, { stamp = true, record = false, onClip, stopped } = {}) {
  const x = cv.getContext('2d'), v = clipVideoEl();
  let cur = null, raf = 0;
  const frame = () => {
    if (v.readyState >= 2) drawCover(x, v, v.videoWidth, v.videoHeight);
    if (stamp && cur) {
      x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, CLIP.h - 44, CLIP.w, 44);
      x.fillStyle = '#fff'; x.font = '600 22px system-ui, sans-serif'; x.textBaseline = 'middle';
      x.fillText(fmtDate(cur.date, { day: 'numeric', month: 'short', year: 'numeric' }), 14, CLIP.h - 22);
    }
    raf = requestAnimationFrame(frame);
  };
  const r = record ? clipRecorder(cv, { bps: 2.5e6 }) : null;
  frame();
  if (r) r.start();
  for (let i = 0; i < list.length; i++) {
    if (stopped && stopped()) break;
    cur = list[i];
    const b = await clipBlob(cur.id);
    if (!b) continue;
    const u = URL.createObjectURL(b);
    v.src = u;
    try { await v.play(); await new Promise(res => { v.onended = res; setTimeout(res, 3000); }); } catch (e) { /* skipped */ }
    URL.revokeObjectURL(u);
    if (onClip) onClip(i + 1, list.length);
  }
  const out = r ? await r.stop() : null;
  cancelAnimationFrame(raf);
  return out;
}
export async function openClipTimelapse() {
  if (!clipCan()) return toast('This browser can\'t play clips back to back');
  const all = (await clipIndex()).sort((a, b) => a.date < b.date ? -1 : 1);
  if (all.length < 2) return toast(all.length ? 'Record a second clip first — a timelapse needs two' : 'No clips yet — record today\'s first');
  let range = 'all', stamp = true, running = false, stopFlag = false;
  const ranges = [['all', 'All'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['year', 'This year']];
  const pick = () => range === 'all' ? all : range === 'year' ? all.filter(c => c.date.slice(0, 4) === today().slice(0, 4))
    : all.filter(c => c.date >= addDaysISO(today(), -(+range - 1)));
  const cv = document.createElement('canvas'); cv.width = CLIP.w; cv.height = CLIP.h;
  const ext = (clipMime() || '').includes('mp4') ? 'mp4' : 'webm';
  modal({
    title: 'Timelapse',
    sticky: true,
    body: `<div class="seg" id="tlRange" style="margin-bottom:10px;flex-wrap:wrap">${ranges.map(([k, l]) => `<button data-r="${k}" class="${k === range ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="clipstage" id="tlStage"></div>
      <div class="row between" style="margin-top:8px;align-items:center">
        <span class="sub" id="tlInfo"></span>
        <label class="sub row" style="gap:6px;align-items:center"><input type="checkbox" id="tlStamp" checked style="width:auto"> Date on it</label>
      </div>
      <div class="bar" style="margin-top:6px"><i id="tlBar" style="width:0%"></i></div>
      <div class="sub" id="tlOut" style="margin-top:8px">Saving makes a video file as it plays — about a second per clip. Keep the screen on and Heilsa open while it does.</div>`,
    foot: '<button class="btn ghost" id="tlClose">Close</button><button class="btn" id="tlPlay">▶ Play</button><button class="btn primary" id="tlSave">Save video</button>',
    onOpen: bg => {
      $('#tlStage', bg).appendChild(cv);
      const info = () => { const n = pick().length; $('#tlInfo', bg).textContent = `${n} clip${n === 1 ? '' : 's'} · ${fmtSec(n * CLIP.ms / 1000)}`; };
      info();
      clipBlob(all[all.length - 1].id).then(b => { if (!b || running) return; const u = URL.createObjectURL(b), v = clipVideoEl(u); v.onloadeddata = () => { cv.getContext('2d').drawImage(v, 0, 0, CLIP.w, CLIP.h); URL.revokeObjectURL(u); }; });
      bg.querySelectorAll('#tlRange button').forEach(b => b.onclick = () => {
        if (running) return;
        range = b.dataset.r; bg.querySelectorAll('#tlRange button').forEach(y => y.classList.toggle('on', y === b)); info();
      });
      $('#tlStamp', bg).onchange = e => { stamp = e.target.checked; };
      const btns = on => ['#tlPlay', '#tlSave'].forEach(s => { $(s, bg).disabled = on; });
      const run = async record => {
        const list = pick();
        if (list.length < 1) return toast('No clips in that range');
        running = true; stopFlag = false; btns(true); Awake.hold('clip');
        $('#tlClose', bg).textContent = 'Stop';
        const bar = $('#tlBar', bg);
        try {
          const out = await clipRun(cv, list, { stamp, record, stopped: () => stopFlag || !document.body.contains(bg),
            onClip: (i, n) => { bar.style.width = `${(i / n * 100).toFixed(1)}%`; } });
          if (out && !stopFlag) {
            const u = URL.createObjectURL(out), name = `heilsa-clips-${list[0].date}-to-${list[list.length - 1].date}.${ext}`;
            const file = new File([out], name, { type: out.type });
            const canShare = navigator.canShare && navigator.canShare({ files: [file] });
            $('#tlOut', bg).innerHTML = `<b>Ready</b> · ${(out.size / 1048576).toFixed(1)} MB
              <div class="row" style="gap:8px;margin-top:6px">${canShare ? '<button class="btn sm primary grow" id="tlShare">↗ Share</button>' : ''}
              <a class="btn sm grow" id="tlDl" href="${u}" download="${esc(name)}">⤓ Save to phone</a></div>`;
            const sh = $('#tlShare', bg);
            if (sh) sh.onclick = () => navigator.share({ files: [file], title: 'Heilsa timelapse' }).catch(() => {});
          }
        } finally {
          running = false; btns(false); Awake.release('clip');
          const c = $('#tlClose', bg); if (c) c.textContent = 'Close';
        }
      };
      $('#tlPlay', bg).onclick = () => run(false);
      $('#tlSave', bg).onclick = () => run(true);
      $('#tlClose', bg).onclick = () => { if (running) { stopFlag = true; return; } closeModal(); };
    },
  });
}
