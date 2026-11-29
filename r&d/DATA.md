# Heilsa data shared with other apps

Heilsa's own log lives on the phone (`js/state.js` documents it). This file
documents only what Heilsa **publishes** to the Hub and what it **reads**, as
the Hub `STANDARDS.md` asks. Format: `tribbles69/Hub` → `hub-format.md`.

## Hub

Since 0.1.0. Code: `js/hub.js`.

- **Where:** `Hub/heilsa.json` in the user's Google Drive (top-level folder
  `Hub`, found or created). Written on Settings → Sync now and a few seconds
  after any change while signed in. Only Heilsa writes it.
- **Envelope:** `{ app: "heilsa", formatVersion: 1, appVersion, exportedAt, shared }`.
- A block is left out of `shared` entirely when its toggle is off. Lists are
  oldest first. Every item has `date` (ISO) and `mt` (ms, last saved; an old
  record with no save time gets its day's local midnight). Deleted items drop
  out (no tombstones). Notes, photos and clips are never published.

| Block | Toggle (default) | Items |
|---|---|---|
| `bodyweight` | Weigh-ins (**on**) | `{ date, kg, mt }` — Heilsa's own weigh-ins only, never Ironlog's check-ins back again. One a day |
| `bodyfat` | Body fat (**on**) | `{ date, pct, method: 'jp3'|'jp7'|'dw4', sumMm, mt }` — complete caliper tests; `pct` to 2 dp, `sumMm` to 1 dp |
| `measurements` | Measurements (**on**) | `{ date, cm: { site: cm }, custom: { name: cm }, mt }` — sites: `neck chest waist hips`, `arm forearm thigh calf` with `_l` / `_r` |
| `bp` | Blood pressure (**off**, sensitive) | `{ date, time, sys, dia, pulse?, arm?, mt }` — mmHg |
| `glucose` | Blood glucose (**off**, sensitive) | `{ date, time, mmol, ctx, mt }` — mmol/L; `ctx` is `fasting before after bedtime other` |

### What Heilsa reads

| From | Block | Used for |
|---|---|---|
| `ironlog.json` | `checkins` (`date`, `mt`, `weight`?, `sleepH`?, `sleepQ`?, `energy`?, `soreness`?, `stress`?) | Weights join Heilsa's weigh-ins by date, the newer `mt` winning (Weight, the 7-day average, lean / fat mass). The rest is shown on Home as Ironlog's check-ins |

The last read is cached in `localStorage` as `heilsa.hub.cache.v1` (works
offline; Home and Settings say "as of"). Disconnect or Erase forgets it.
Unknown keys are ignored; a file whose `app` doesn't match its name, or with
no `shared` object, is skipped.

## Import

Settings → Bring in from Ironlog reads, and merges by id (the newer `mt` wins,
nothing is removed):
- a Heilsa backup: `{ app: "heilsa", formatVersion, data: { settings, weighins, calipers, measures, bp, glucose } }`;
- Ironlog's Move to Health file (Ironlog 000-F2d), the same envelope;
- an Ironlog JSON export or Drive sync file: its `calipers`, `measures`, `bp`
  and `glucose`, plus units, sex, date of birth and glucose settings where
  Heilsa has none. Check-ins are not taken: they come through the Hub.
- since 0.2.0, Ironlog's photos and clips file (Move to Health, Ironlog
  0.102.0; its format is in Ironlog's `r&d/DATA.md`):
  `{ app: "heilsa", kind: "media", photos: [{ id, date, pose, w, h, type, data }], clips: [{ id, date, kb, src, type, data }] }`,
  `data` as base64. Photos go in as `heilsa.photo.<id>`, clips as
  `heilsa.clip.<id>` (`src: "ironlog"`), each with its index entry. A photo
  whose id is already here is skipped, and so is a clip for a day that already
  has one. An item without an id, an ISO date, an image/ or video/ type and
  data is left out. Each item is written as it goes, so a stop part-way keeps
  what was written and a second run adds only the rest.
