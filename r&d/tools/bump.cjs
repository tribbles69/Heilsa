#!/usr/bin/env node
/* Bump the version in the three places that must agree, as Ironlog's tool:
     APP_VERSION   js/core.js
     sw.js         const VERSION = 'heilsa-vN'   (N + 1)
     version.json  what the running app fetches to notice a new build
   Usage:  node "r&d/tools/bump.cjs" 0.2.0
           node "r&d/tools/bump.cjs" --cache     the service worker's cache only */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const cacheOnly = process.argv[2] === '--cache', next = process.argv[2];
if (!cacheOnly && !/^\d+\.\d+\.\d+$/.test(next || '')) { console.error('usage: node "r&d/tools/bump.cjs" <x.y.z> | --cache'); process.exit(1); }
const CORE = path.join(ROOT, 'js', 'core.js'), SW = path.join(ROOT, 'sw.js'), VER = path.join(ROOT, 'version.json');
let core = fs.readFileSync(CORE, 'utf8');
const cur = (core.match(/const APP_VERSION = '([^']+)'/) || [])[1];
if (!cur) throw new Error('APP_VERSION not found');
if (cur === next) throw new Error(`js/core.js is already ${next}`);
const want = cacheOnly ? cur : next;
let sw = fs.readFileSync(SW, 'utf8');
const swCur = (sw.match(/const VERSION = 'heilsa-v(\d+)'/) || [])[1];
if (!swCur) throw new Error('sw.js VERSION not found');
const swNext = `heilsa-v${+swCur + 1}`;
if (!cacheOnly) fs.writeFileSync(CORE, core.replace(/const APP_VERSION = '[^']+'/, `const APP_VERSION = '${want}'`));
fs.writeFileSync(SW, sw.replace(/const VERSION = 'heilsa-v\d+'/, `const VERSION = '${swNext}'`));
fs.writeFileSync(VER, JSON.stringify({ version: want, sw: swNext }) + '\n');
const back = { core: (fs.readFileSync(CORE, 'utf8').match(/const APP_VERSION = '([^']+)'/) || [])[1], sw: (fs.readFileSync(SW, 'utf8').match(/const VERSION = '([^']+)'/) || [])[1], json: JSON.parse(fs.readFileSync(VER, 'utf8')) };
if (back.core !== want || back.sw !== swNext || back.json.version !== want || back.json.sw !== swNext) throw new Error('verification failed: ' + JSON.stringify(back));
console.log(cacheOnly ? `cache only: sw heilsa-v${swCur} -> ${swNext}   app stays ${cur}` : `${cur} -> ${next}   sw heilsa-v${swCur} -> ${swNext}   version.json written`);
