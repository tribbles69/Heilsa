/* Heilsa — Google sign-in and Drive calls, as Ironlog's (js/database.js).
   drive.file scope only: Heilsa sees only files made by apps in the same
   Google Cloud project, which is how it sees the Hub (hub-format.md). The
   token is kept in memory only; Google's sign-in script loads on first use. */
import { uid } from './core.js';

/* The Hub's shared Cloud project (Ironlog's client): every Hub app must use it,
   or it can't see the others' files. This copy's web address has to be on the
   client's authorised JavaScript origins. Settings → Advanced can override. */
export const GOOGLE_CLIENT_ID = '321532083266-jg1rrna34dq5mcsd28h7g346u7sndl59.apps.googleusercontent.com';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export function driveMeta() { try { return JSON.parse(localStorage.getItem('heilsa.drive') || '{}') || {}; } catch (e) { return {}; } }
export function setDriveMeta(m) { try { localStorage.setItem('heilsa.drive', JSON.stringify(m)); } catch (e) { /* storage blocked */ } }
export function driveClientId() { return driveMeta().clientId || GOOGLE_CLIENT_ID; }

function loadGis() {
  return new Promise((res, rej) => {
    if (window.google && window.google.accounts && window.google.accounts.oauth2) return res();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => res(); s.onerror = () => rej(new Error('Couldn\'t reach Google — are you online?'));
    document.head.appendChild(s);
  });
}
let tok = null;   // { token, exp } — memory only
export function driveTokenValid() { return !!(tok && tok.exp > Date.now() + 60e3); }
export async function driveToken(interactive) {
  if (driveTokenValid()) return tok.token;
  if (!interactive) return null;
  const cid = driveClientId();
  if (!cid) throw new Error('Google Drive isn\'t set up for this copy of Heilsa');
  await loadGis();
  return new Promise((res, rej) => {
    const tc = window.google.accounts.oauth2.initTokenClient({
      client_id: cid, scope: DRIVE_SCOPE,
      callback: r => {
        if (r.error) return rej(new Error(r.error_description || r.error));
        if (!window.google.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)) return rej(new Error('Drive access wasn\'t allowed'));
        tok = { token: r.access_token, exp: Date.now() + (+r.expires_in || 3600) * 1000 };
        res(tok.token);
      },
      error_callback: e => rej(new Error(e && e.type === 'popup_closed' ? 'Sign-in was closed' : 'Sign-in didn\'t finish')),
    });
    tc.requestAccessToken({ prompt: driveMeta().connected ? '' : 'consent' });
  });
}
export async function gdrive(token, url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { Authorization: `Bearer ${token}`, ...(opt.headers || {}) } });
  if (r.status === 401) { tok = null; throw new Error('Google sign-in expired — tap Sync again'); }
  if (!r.ok && r.status !== 404) throw new Error(`Google Drive said ${r.status}`);
  return r;
}
/* Create or update a JSON file inside a folder. */
export async function driveWriteIn(token, folder, id, name, text) {
  if (id) {
    const r = await gdrive(token, `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`,
      { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: text });
    if (r.status !== 404) return id;
  }
  const b = 'heilsa' + uid();
  const form = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, mimeType: 'application/json', parents: [folder] })}\r\n`
    + `--${b}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${b}--`;
  const r = await gdrive(token, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
    { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body: form });
  return (await r.json()).id;
}
export function driveDisconnect() {
  try { if (tok && window.google && window.google.accounts) window.google.accounts.oauth2.revoke(tok.token, () => {}); } catch (e) { /* offline */ }
  tok = null;
  const m = driveMeta();
  setDriveMeta(m.clientId ? { clientId: m.clientId } : {});
}
