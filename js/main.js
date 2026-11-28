/* Heilsa — boot and the service worker. The entry point. */
import { $, esc } from './core.js';
import { flush, load } from './db.js';
import { modalStack, toast } from './kit.js';
import { startUi } from './ui.js';

async function boot() {
  try {
    await load();
  } catch (e) {
    /* Storage didn't answer: don't open an empty log that the next save
       would write over the real one. Say so and offer a reload. */
    $('#view').innerHTML = `<div class="card" id="bootRescue" style="margin-top:20px"><h2 style="margin-top:0">Heilsa couldn't read this phone's storage</h2>
      <p class="sub">${esc(e.message || e)}. Your data is probably still there — close Heilsa fully and open it again. If this keeps happening, restart the phone.</p>
      <button class="btn primary" id="bootReload">Try again</button></div>`;
    $('#bootReload').onclick = () => location.reload();
    return;
  }
  startUi();
}
boot();

/* A new version: applied when nothing is open, as in Ironlog. */
if ('serviceWorker' in navigator) {
  let reloading = false, asked = false;
  const hadController = !!navigator.serviceWorker.controller;
  const busy = () => modalStack.length > 0 || !!document.getElementById('bootRescue');
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || (!hadController && !asked)) return;
    reloading = true;
    const restart = () => Promise.resolve().then(flush).catch(() => {}).then(() => location.reload());
    if (!busy()) return restart();
    const wait = setInterval(() => { if (!busy()) { clearInterval(wait); restart(); } }, 1000);
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.addEventListener('updatefound', () => {
        const sw = reg.installing;
        if (!sw) return;
        sw.addEventListener('statechange', () => {
          if (sw.state !== 'installed' || !navigator.serviceWorker.controller) return;
          if (busy()) { toast('Update downloaded — it will apply next time you open Heilsa'); return; }
          toast('Update ready — restarting', 'green');
          setTimeout(() => {
            if (!busy() && reg.waiting) { asked = true; reg.waiting.postMessage({ type: 'SKIP_WAITING' }); }
            else if (reg.waiting) toast('Update downloaded — it will apply next time you open Heilsa');
          }, 1400);
        });
      });
      setInterval(() => reg.update(), 60 * 60 * 1000);
    }).catch(() => {});
  });
}
