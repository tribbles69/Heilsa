# Heilsa — notes for agents

Heilsa is the body and health log that takes over Ironlog's Health tab
(Ironlog roadmap **000-F2**). It is a PWA like Ironlog: native ES modules,
no build step, local-first, the user's own Google Drive for sharing.

**This repo is public. The roadmap, specs and notes live in the private repo
`tribbles69/Workshop`**: the agreed spec is `ironlog/specs/health-split-spec.md`
(F2c is this app's 0.1.0) and Heilsa's own list is `heilsa/ROADMAP.md`. Clone
Workshop, Ironlog and the Hub repo (`tribbles69/Hub`) beside this one. Nothing
personal goes in this repo: no real readings, names or photos, in code, tests
or fixtures.

**The Hub:** apps share through a `Hub` folder in the user's Drive, one file
per app. Format: `tribbles69/Hub` → `hub-format.md` (it wins on the format).
What Heilsa publishes and reads: `r&d/DATA.md`. Change one, change the other,
and add a row to `hub-format.md`'s table when a block starts or stops.

**Standing rules** (as Ironlog, Hub `STANDARDS.md`):
- Local-first. No Heilsa server, ever. Photos and clips never leave the phone.
- kg and cm stored; lb and inches are display only. Glucose stored in mmol/L.
- Sensitive items (BP, glucose, anything new like it) are never published to
  the Hub unless their toggle is on. Notes are never published.
- Bands are NHS reference figures, shown as reference, never advice.
- **The maths matches Ironlog exactly** while both apps exist: `js/body.js`
  and `js/vitals.js` are lifted from Ironlog, and `r&d/tools/parity.mjs`
  checks them against Ironlog's own answers (`r&d/tools/fixtures/`).
- One feature per version. Every version: `node "r&d/tools/bump.cjs" X.Y.Z`
  (core.js, sw.js, version.json), an entry at the top of `CHANGELOG.md`
  (plain English, what a user notices), then before committing:
  `node "r&d/tools/check.cjs"` (versions, precache, imports, CSP, parity) and
  `node "r&d/tools/lint-scope.js"` (undeclared names).
- Serve to run: `node "r&d/tools/serve.mjs"` → http://localhost:5179.
- British English, ISO dates stored, shown as `Mon 12 Oct`.

**Layout:** the repo root is the app (only what gets deployed); tools and
their data under `r&d/`. Quote the folder in the shell: `"r&d"`.

| File | What is in it |
|---|---|
| `js/main.js` | boot, the storage rescue, service-worker updates. The entry point |
| `js/state.js` | `S`, the whole log, and `DEFAULT_STATE`. Imports nothing |
| `js/core.js` | dates, units, `esc`, `APP_VERSION`, the Hub cache and `ironlogCheckins()`. No DOM at load |
| `js/body.js` | bodyweight series (own weigh-ins ∪ Ironlog check-ins), calipers, measurements. No DOM |
| `js/vitals.js` | BP bands, glucose bands, units and targets. No DOM |
| `js/kit.js` | toast, modal, confirm, charts, a11y pass, sound, wake lock, clip recorder, router |
| `js/db.js` | IndexedDB / localStorage, `load`, `save`, `flush` |
| `js/drive.js` | Google sign-in (drive.file) and the Drive calls |
| `js/hub.js` | the Hub: find or create `Hub`, write `heilsa.json`, read the others |
| `js/io.js` | backup and CSV export; import of Heilsa backups and Ironlog exports |
| `js/media.js` | progress photos and the daily clip (this phone only) |
| `js/ui.js` | the screens: Home, Weight, Body, Photos, Vitals, Settings, welcome |
| `css/app.css` | Ironlog's stylesheet, copied; `css/heilsa.css` is Heilsa's changes |

A new module goes in `sw.js` `ASSETS` and in `index.html`'s modulepreload
list; `check.cjs` fails if not. The Google client ID is Ironlog's (one Cloud
project for every Hub app); the deployed address must be on its authorised
JavaScript origins.
