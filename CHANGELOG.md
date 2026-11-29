# Heilsa changelog

What changed in each version, newest first, in plain English. The version is
the one shown in Settings.

**How to keep this up to date:** every version bump adds an entry at the top —
version, date, and a few bullets on what a user would notice (new, changed,
fixed). Technical detail belongs in the commit message, not here.

---

## 0.2.0 — 29 Nov 2026
- **New:** you can now bring in your progress photos and daily clips from Ironlog. In Ironlog (0.102.0 or later), go to Settings → Data → Move to Health and save the photos and clips file. Then in Heilsa, open Settings and choose Bring in from Ironlog, and pick that file. Nothing already on this phone is replaced. Running it twice doesn't double anything.
- **Fixed:** the import summary says "1 caliper test" rather than "1 caliper tests".
- **Changed:** the welcome sheet points to Ironlog's Move to Health.

## 0.1.0 — 28 Nov 2026
- **New:** Heilsa, a body and health log that works next to Ironlog. Health tracking is moving here from Ironlog's Health tab.
- **Weight:** log weigh-ins and see a 7-day average and 30-day change. Ironlog's check-in weights appear here too, once both apps are connected to Google Drive.
- **Body:** caliper body fat (Jackson–Pollock 3 and 7-site, Durnin–Womersley 4-site) and tape measurements, with the same sums and results as Ironlog.
- **Photos:** progress photos with side-by-side compare, and the one-second daily clip with a timelapse. Both stay on your phone.
- **Vitals:** blood pressure and blood glucose with NHS reference bands and your own glucose targets.
- **Bring in from Ironlog:** pick an Ironlog JSON export and its calipers, measurements, blood pressure and glucose come across. Nothing is removed from either app.
- **Hub sharing:** connect your own Google Drive and Heilsa shares your weigh-ins, body fat and measurements with Ironlog through a `Hub` folder. Blood pressure and glucose are shared only if you switch them on. Ironlog's check-ins show on Home.
- Backups as a file (Settings → Export backup) and a CSV of every reading.
