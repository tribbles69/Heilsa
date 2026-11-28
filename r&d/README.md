# r&d — tools and their data

Nothing here is loaded by Heilsa at runtime. The app is the repo root. The
roadmap and specs are in the private `tribbles69/Workshop` repo (`heilsa/`,
and `ironlog/specs/health-split-spec.md`).

| Command (from the repo root) | Does |
|---|---|
| `node "r&d/tools/serve.mjs"` | Local server on http://localhost:5179 |
| `node "r&d/tools/bump.cjs" 0.2.0` | Bumps `APP_VERSION` (js/core.js), `sw.js` and `version.json` together |
| `node "r&d/tools/check.cjs"` | Versions and changelog agree, every module parses and is precached, imports resolve, CSP, and the parity check |
| `node "r&d/tools/lint-scope.js"` | Undeclared identifiers, each module on its own (copied from Ironlog) |
| `node "r&d/tools/parity.mjs"` | Heilsa's caliper, BP and glucose maths against Ironlog's own answers (`tools/fixtures/parity-ironlog.json`) |
| `node "r&d/tools/make-icons.cjs"` | Redraws the three app icons |
| `smoke.js` in the page | `fetch('r&d/tools/smoke.js').then(r => r.text()).then(t => (0, eval)(t)).then(() => smoke())` — opens every screen and sheet with made-up data and reports what throws |

`DATA.md` documents what Heilsa publishes to the Hub.
