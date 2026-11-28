#!/usr/bin/env node
/* Before every commit, as Ironlog's check-version.cjs:
   - version.json, APP_VERSION (js/core.js), sw.js and CHANGELOG.md's top entry agree
   - every file the app loads is precached in sw.js, and every precached file exists
   - every js/*.js parses, has its modulepreload, and every import names a real export
   - no inline script or on*="" handler the CSP would block
   - the maths still matches Ironlog (r&d/tools/parity.mjs)
   Usage: node "r&d/tools/check.cjs" */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..', '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const bad = [];
const vj = JSON.parse(rd('version.json'));
const app = (rd('js/core.js').match(/const APP_VERSION = '([^']+)'/) || [])[1];
const sw = (rd('sw.js').match(/const VERSION = '([^']+)'/) || [])[1];
const log = (rd('CHANGELOG.md').match(/^## (\d+\.\d+\.\d+)/m) || [])[1];
if (app !== vj.version) bad.push(`js/core.js APP_VERSION ${app} ≠ version.json ${vj.version}`);
if (sw !== vj.sw) bad.push(`sw.js VERSION ${sw} ≠ version.json sw ${vj.sw}`);
if (log !== vj.version) bad.push(`CHANGELOG.md top entry ${log} ≠ version.json ${vj.version}`);

const assets = new Set([...rd('sw.js').match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'\.\/([^']*)'/g)].map(m => m[1]));
for (const a of assets) if (a && !fs.existsSync(path.join(root, a))) bad.push(`sw.js precaches ${a}, which does not exist`);
const mods = fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).sort().map(f => 'js/' + f);
const html = rd('index.html');
const loaded = new Set(mods);
for (const m of html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"#?:]+\.(?:js|css|json|png|webmanifest))"/g)) loaded.add(m[1]);
for (const f of loaded) if (!assets.has(f)) bad.push(`${f} is loaded by the app but not precached in sw.js`);
const hinted = new Set([...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(m => m[1]));
for (const f of mods) if (!hinted.has(f)) bad.push(`${f} has no <link rel="modulepreload"> in index.html`);
for (const f of hinted) if (!mods.includes(f)) bad.push(`index.html preloads ${f}, which is not a module`);
const exportsOf = {};
for (const f of mods) {
  const t = rd(f), ex = exportsOf[f] = new Set();
  for (const m of t.matchAll(/^export\s+(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/gm)) ex.add(m[1]);
  for (const m of t.matchAll(/^export\s+(?:const|let|var)\s+([^\n]*)/gm)) {
    let d = 0, cur = ''; const parts = [];
    for (const ch of m[1]) { if ('([{'.includes(ch)) d++; else if (')]}'.includes(ch)) d--; if (ch === ',' && d === 0) { parts.push(cur); cur = ''; continue; } cur += ch; }
    parts.push(cur);
    for (const p of parts) { const lhs = p.split('=')[0].trim(); if (/^[A-Za-z_$][\w$]*$/.test(lhs)) ex.add(lhs); }
  }
}
for (const f of mods) {
  const t = rd(f);
  for (const m of t.matchAll(/^import\s*(?:\{([^}]*)\}|\*\s+as\s+[\w$]+|[\w$]+)\s*from\s*'([^']+)'/gm)) {
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(f), m[2]));
    if (!fs.existsSync(path.join(root, target))) { bad.push(`${f} imports ${m[2]}, which does not exist`); continue; }
    const ex = exportsOf[target];
    if (m[1] && ex) for (const n of m[1].split(',').map(s => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)) if (!ex.has(n)) bad.push(`${f} imports ${n} from ${m[2]}, which does not export it`);
  }
  try { cp.execFileSync(process.execPath, ['--check', path.join(root, f)], { stdio: 'pipe' }); }
  catch (e) { bad.push(`${f} does not parse:\n    ${String(e.stderr).split('\n').slice(0, 5).join('\n    ')}`); }
}
const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1];
if (!csp) bad.push('index.html: no Content-Security-Policy meta');
else for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  const h = 'sha256-' + require('crypto').createHash('sha256').update(m[1]).digest('base64');
  if (!csp.includes(`'${h}'`)) bad.push(`index.html: inline script — put '${h}' in the CSP script-src`);
}
if (/\son[a-z]+="/.test(html) || mods.some(f => /\son[a-z]+="/.test(rd(f)))) bad.push('inline on*="" handler found — the CSP blocks those');
try { cp.execFileSync(process.execPath, [path.join(__dirname, 'parity.mjs')], { stdio: 'pipe' }); }
catch (e) { bad.push(String(e.stderr || e.stdout).trim()); }
if (bad.length) { console.error('Mismatch:\n  ' + bad.join('\n  ')); process.exit(1); }
console.log(`Versions agree: ${vj.version} / ${vj.sw}; ${mods.length} modules parse, their imports resolve, ${loaded.size} loaded files are precached; maths matches Ironlog`);
