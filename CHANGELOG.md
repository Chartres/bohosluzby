# Changelog — Kam na mši

The web app deploys continuously from `main` (bohosluzby.dravec.org). Store versions
(iOS, Android) are cut from it; `VERSION` holds the current store version. Newest first.
Format: what a user notices first, then what an agent needs to know.

## Unreleased (web: live · iOS/Android: next store build)
- **Emauzy lists the Ukrainian Greek-Catholic liturgies:** Sunday 7:45 and 11:00 in the abbey
  church, and sv. Kosma a Damián shows Sunday 9:00 (not 8:00 and 12:00 from 2019), Thursday
  17:00 and Friday 18:00, all from opatstvi-emauzy.cz/bohosluzby/. New standing `week` field:
  the parish's whole weekly schedule in shard row form, rite and language included.
- **A corrected church says where its times come from:** "Nedělní časy podle stránek farnosti,
  ověřeno 11. 12. 2026; ostatní z rejstříku ČBK, …" on the detail and the prerendered page.
  Standing corrections mark the shard entry `f: [days, checked, source]`; when they cover the
  whole week the registry date is dropped and is no stale warning.
- **The feedback card says what happens:** "Opravu rozpisu ověříme na stránkách farnosti a
  zapracujeme do aplikace." It used to promise forwarding to the parish and the registry,
  which nothing did.
- **Stará Bělá, Krmelín and Proskovice (Ostrava) show this year's Sunday times:** 7:30 and
  9:00, 8:45, 10:00, from the parish's own weekly notices (the registry's were from 2024).
  Feedback #34. New `standing` list in `data/corrections.json`: a regular weekly schedule or a
  website from the parish's own page, applied before the dated corrections and kept across
  refreshes.
- **Emauzy has a website link** (opatstvi-emauzy.cz/bohosluzby/, also on sv. Kosma a Damián).
  Feedback #35. When the registry lists several sites for a church, the next live one now
  replaces a dead first one (`normUrls` + `linkcheck-www.mjs` `dropDead`); 26 churches had
  lost a live link that way.
- **Registry refresh works again:** the 3 Nov and 4 Dec runs died on the test that checked
  corrections dated before the run, which the transform skips on purpose. The test now checks
  what was due when the data was built.
- **Feedback sent from a church page names the church:** `[footer kostel:<id>] …`.
- **On a phone, picking a day, time, distance or language closes the filter sheet** and the
  list shows the result at once. The on/off filters (jen mše, bezbariérové, řeckokatolické)
  still combine and close with hotovo. (Pavol, 2026-12-08)
- **Search by word starts:** "c b" finds České Budějovice, "u n l" Ústí nad Labem, "sv jak"
  the sv. Jakub churches. Each typed word starts the next word of the name, with diacritics
  and dots ignored. (Pavol, 2026-12-07)
- **A shared church link no longer asks for your location.** The prompt waits until you
  go to the list. 5 of 11 real `geo_denied` visitors (28 days to 6 Dec) had just opened a
  church link.
- **Error telemetry tells faults from outcomes:** cancelling the calendar share sheet is no
  longer an `error`. `geo_deadline` is logged only when no late fix ever arrives; all 9
  native visitors who hit it in the last 28 days got their list.
- **Seasonal pills are data** (Pavol 2026-11-23, 1.6): `public/data/views.json` holds each pill in the
  day row (label, when it shows, which days, what it keeps); `src/domain/views.ts` reads it. The first
  entry is **roráty** (Pavol 2026-11-22, option B): the next 7 days' roráty, parish notices included.
  A Christmas or Easter pill is a data edit, no release. The file rides the over-the-air data.
- **Data reaches the apps again** (2026-11-23): the build stamps `version.json`'s timestamp with the
  last data commit, so corrections and photos reach the native apps without a registry refresh
  (they hadn't since 29 Oct).
- **Roráty pass** (22–28 Nov): parish notices with a source per row (`data/corrections.json`, range
  records); a notice that confirms a registry Mass adds no duplicate, and marks it (`r`) for the views.
- **Christmas and roráty pages** (Pavol 2026-11-12, option A): `/vanoce/<town>/` (24–26 Dec,
  půlnoční first) and `/advent/<town>/` (roráty) for all 181 towns with 3+ churches, plus hubs.
  A town or church with nothing published says "rozpis zatím farnost nezveřejnila" with the
  register date and where to check; no time is ever guessed. Each page is dated and sourced,
  carries a schema.org Event per service date, and has a Markdown twin (`index.md`) with more
  detail per row for assistants, linked from the page, the sitemap and `llms.txt`. On 12 Nov
  the register gives roráty in 3 towns (16 churches) and nothing dated for Christmas yet; the
  passes fill them (docs/SEASON-PAGES.md). Code: `src/domain/season.ts` (from draft #94),
  checks in `scripts/check-prerender.mjs`, journey P7 in `e2e/seo.spec.ts`.
- **Freshness ledger** (/cerstvost/, web only; Pavol 12 Nov, option C): a static page, rebuilt
  on every deploy, with what the app knows that the register doesn't say. Per diocese: entries
  the app flags as stale (the same 18-month rule as "ověřte si u farnosti"), the age spread
  of "naposledy změněno" as a bar, the median age; the sourced corrections from
  `data/corrections.json` with date, change, source host and check date; Sunday figures
  (regular Sunday Masses, share of churches with a Sunday Mass from 17:00 and a Saturday Mass
  from 16:00). Markdown twin at /cerstvost/index.md (`rel="alternate"`), Dataset JSON-LD, in
  the sitemap, linked from the home page's static block. No bulk download (deferred by Pavol).
  Pure core `src/domain/ledger.ts` (tested); `scripts/check-prerender.mjs` reads it back.
- **What's new sheet** (flywheel `docs/standards/whats-new.md`): a returning reader sees a
  short sheet once per version, with two items and a CSS animation each
  (`public/whats-new/1.5.0/`). Release text lives in `whats-new.json` / `whats-new.en.json`;
  bump `version` in both and rewrite the items with the next user-facing release.
  `returning` = `bohosluzby:introSeen`; never in a frame or over `?intro=1`.
- **Privacy link in the footer** ("Soukromí" / "Privacy" → /privacy/): Google Play wants the
  policy reachable inside the app. The policy now names the iOS and Android apps and lists
  the anonymous in-app events (including a town picked by hand, never coordinates).
- **Android release path** (4 Nov, `docs/ANDROID-RELEASE.md`): the Release Android workflow
  uploads the signed AAB to the Play internal track with fastlane supply (draft fallback
  while the app is unpublished), pushes the listing from `store-assets/android/metadata/`
  on demand, and checks 16 KB alignment; `scripts/play-listing.mjs` keeps the listing in
  Play's limits in `npm test`; `scripts/android-keystore.sh` sets the secrets without
  printing any value and takes `--play-json` for the service-account key.
- **Map groups show a time, not just a count** (Pavol 2026-11-01: "I search for 16h masses,
  and those multi church numbers look the same whether there is or is not a mass satisfying
  my filters"). A group of nearby churches is the time chip of its best church (today
  before another day, a Mass before other services, nearest to "kolem", else earliest),
  drawn as a stack with a round badge counting churches; the "⁺N" superscript stays "more
  Masses in this church". Gold / grey / faded dot as the legend says, gold drawn on top.
  From zoom 15 only near-overlaps stack; at zoom 18 a group lists its churches. The
  legend's "jiný den · skrýt" hides the grey chips and the faded dots (sticky 12 h, "zrušit
  vše" resets; only on hned). The popover names today's services the choice leaves out
  ("Dnes ještě: 21:00 (mimo zvolený čas)", only on hned). Logic: `src/domain/mapGroup.ts`.
- **Dušičky second data pass** (1 Nov, #79–#81, data only): 37 sourced corrections for 2 Nov
  in `data/corrections.json` (now 106), each with source URL, date and verbatim quote;
  per-church results in `docs/review/2026-11-01-dusicky-check.json`.
- **Title feast from the parish where the name is ambiguous** (Pavol 2026-10-30): plain
  "sv. Jakuba", two-title churches and Navštívení P. M. stay silent unless the parish's own
  website or bulletin names the feast. 32 of 150 such churches are now confirmed, each with
  its source URL and a verbatim quote in `data/patron-sources.json`. `patronOfChurch` in
  `src/domain/patron.ts` adds them to the church page and the detail; the other 118 still
  show nothing.
- **/dusicky/ hub: map, towns by diocese, Najdi obec** (Pavol 2026-10-30: "Add a map to this
  page? List of towns in alphabetical order is strange ux."). A map of Czechia with a dot
  per town page, each a link; drawn at build time as inline SVG from the town centroids and
  the Natural Earth border (`data/geo/cz-border.json`), no tiles, no third-party script.
  Below it the towns are grouped by the eight dioceses (read from the registry id prefix,
  `src/domain/diocese.ts`), a "Najdi obec" field filters as you type (diacritics ignored, the
  map dims the rest), and "Podle mé polohy" sorts by distance after a tap; the position
  stays in the page. Without JavaScript the grouped list stands alone. Web only (static page).
- **The time is the mass** (Pavol 2026-10-29, M1 + M3): tap a time — in the list, the church
  ordo, the 1.–2. 11. block — and its verbs unfold under the row: připomenout · do kalendáře
  · pozvat, small line icon + word; tap again, they fold away (a faded ▾ marks it). The
  church page's header carries the same line for the mass you came from the list for (or
  the next one). trasa/web stay with the church; "navigace" is now "trasa", as in the list.
- **připomenout on the web**: a one-off calendar event for the next occurrence, with an
  alert 30 min before (`buildICS(…, { once, alarmMin })`); the app keeps its notification.
- **Photo hero in the season's colour** (B2): greyscale photo with the liturgical colour
  multiplied over it, so white type always reads. A photo that fails to load falls back to
  the plain paper header.
- **Photo credit, one line** (A1): author · licence · Wikimedia Commons. 14 photos had only
  the author's free-text note as "credit" and no name (13 by Aktron, 1 by Miha Peče) —
  fixed in photos.json and in the matcher (`artistName`).
- **1 and 2 November in the app** (D-b, D2), the week before through 2 Nov: a "1.–2. 11."
  pill first in the filter row (season colour; also in the day sheet) lists both days in
  one ordo under "NEDĚLE 1. 11. · SLAVNOST VŠECH SVATÝCH" / "PONDĚLÍ 2. 11. · VZPOMÍNKA NA
  VŠECHNY VĚRNÉ ZEMŘELÉ" (`?den=svatky`; the map shows the first of the two); and a block on
  each church detail with that church's services on both days. `src/domain/feastWeek.ts`.
- **Dušičky 2026 data check**: 395 churches in the 30 largest towns (Praha, Brno, Ostrava,
  Plzeň, Olomouc in full) checked against the parishes' own 2026 announcements — 121
  confirmed, 65 wrong, 209 unverifiable (`docs/review/2026-10-29-dusicky-check.json`).
  64 fixed through `data/corrections.json`: every change has its source URL and quote;
  missing Masses are added as dated one-offs, cancelled ones get "kromě D. M. YYYY" on the
  weekly row. `data/corrections.mjs` applies them (extract.mjs re-applies at every refresh);
  `data/corrections.test.mjs` fails if one doesn't land in the committed shards.
- notes: a full-date exclusion ("kromě 2. 11. 2026") excludes that one day, even when the
  rest of the note is unreadable.
- Native analytics guard: `scripts/check-analytics.mjs` now also runs on the native bundles —
  `android/app/src/main/assets/public` after `cap sync` in release-android.yml, and
  `ios/App/App/public` in the Fastfile's `sync_web` (CI and local), plus an early secrets
  check in release-ios.yml. A store build without the Supabase config fails instead of
  shipping an app that sends no events.
- **pozvat** on every service row (`docs/SIGNATURE.md` mechanic C): opens your messenger with
  "Půjdeš se mnou na mši svatou? V neděli 1. 11. v 9:00, kostel … (město)." and the church
  link (`utm_source=pozvani`). The date is the next one the service really runs (its note
  respected). Fires `key_action: invite`.
- **Titulární svátek (pouť)** on the church detail and the static church page (mechanic B):
  the church's title read from its name, with its day. Only titles with one unambiguous
  date; "sv. Jakuba" alone or a bare "Panny Marie" get nothing.
- `docs/SIGNATURE.md` (lineage: Schematismus, Ordo, rubrics, CIC 1218, growth by attraction)
  and `docs/research/competition-2026-10.md`.
- **Všech svatých a Dušičky pages**: `/dusicky/` (dates, the indulgence for the dead, how
  exact the times are) and `/dusicky/<city>/` for the 30 city pages — every service the
  registry gives for 1 and 2 November, by time, church linked, one-offs and old entries
  marked. Static HTML, no app on top (the app has no such route); the service worker lets
  them through. Each `/kostel/<id>/` page lists the two days in the month before and
  carries them as schema.org `Event`s. Sitemap `lastmod` for church pages is now the
  registry's own date (build date only while the feast section is on the page).
  `scripts/check-prerender.mjs` reads the new pages back. IndexNow key file added.
- **seznam · mapa moved to a bottom bar**, in thumb reach, in both views. It fills the old
  blank strip under the map and owns the bottom safe area. (Pavol 1A, 2026-10-25)
- **"7:30⁺²" on map chips**: the number of further services that day that the same filters
  let through. (Pavol 2A, 2026-10-25)
- **Photos nightly**: `refresh-photos.yml` matches one grid cell per night, so the whole
  country is covered in about 3 weeks.
- **Church photos for the Brno area**: photos for 218 more churches (grid cell 49-16, 38%
  of it), 341 in total. Central Brno has 12 of 22. The matcher now rejects photos with
  the right patron but the wrong subject (a view *from* the tower, the rectory) and
  anything that isn't a jpg. `--recheck` re-applies the rules offline and `--ids` re-matches
  single churches. The other cells (Olomouc/Ostrava, Bohemia) aren't matched yet.
- **Fixed: monthly services shown every week.** A bare "1. neděle", "2. a 4. sobota" or
  "první pátek" (without "v měsíci") wasn't parsed, so a first-Sunday chapel showed as
  "dnes" on every Sunday. 8 services affected. (Pavol, 2026-10-25)
- **Fixed: filtered-out groups "disappear" on zoom.** With a filter on, a group of churches
  with no match drew as a grey count circle and then split into tiny dots. It now draws as
  the same faded dot from the start.
- **iOS: swipe back from a church page**: the native edge swipe with the slide animation
  (`allowsBackForwardNavigationGestures`, `MainViewController` in `AppDelegate.swift`).
- **Map popover shows the church's whole day**: one row per service (time, type, language
  if not Czech), with the shown one bold. Services excluded by your filters stay listed,
  faded. More than four rows ends in "+N další ›". (friends' feedback, 2026-10-21)
- **Back from a church lands where you left the map**, with its popover open again. A new
  location (GPS fix, another city) still recentres. `src/lib/mapMemory.ts`, in memory
  only. (friends' feedback, 2026-10-21)
- **Fixed: the iOS home-indicator swipe panned the map.** In map mode the map now stops at
  the bottom safe area, so the app-switch gesture starts on paper.
- **Moje kostely**: ☆ on a church saves it on the device. Starred churches show their next
  mass above the nearby list, at any distance. No notifications. (#37)
- **No location needed**: the six towns with the most churches are one tap away. (#37)
- **Holy days, quietly**: one line on the eve or the day of a weekday solemnity, with
  tomorrow's masses one tap away. (#37)
- **Fixed: blank app on iOS 15–16.3.** A regex lookbehind made the bundle unparseable on
  WebKit < 16.4 (the deployment target is 15.0). Guarded by `src/compat.test.ts` and a CI
  bundle scan. (#36)
- **Fixed: shared links.** Native Share sent `capacitor://localhost/…`; shares and `.ics`
  now use the public URL. (#36)
- **Fixed: slow GPS.** A fix arriving after the 10 s deadline is no longer thrown away.
  Native failures get phone wording instead of browser advice. (#36)
- **Fixed: Advent/Lent notes.** "pouze/jen v adventu", "během adventu", "v době adventní"
  and their Lent forms were not parsed, so Advent-only masses showed every week. (#39)
- **Web: 4,000 church pages** (`/kostel/<id>/`, previously HTTP 404 to crawlers), with
  Church JSON-LD and in the sitemap; **parish embed** (`embed.js`, `docs/EMBED.md`). (#36, #39)
- Telemetry: bots excluded; page_view carries route, referrer host, utm, language and
  platform; `list_ready` and `geo_late` events. No new identifiers. (#36, #37)
- Ops:
  - CI gives each ref its own concurrency lane, so a PR can no longer cancel a deploy.
  - Play phone screenshots added.
  - iOS releases can run on GitHub's hosted Macs (`release-ios.yml`).
  (#38, #40)

## 1.2 — 2026-08-23 (iOS)
- Name "Kam na mši". Church photos (Wikimedia Commons), confession times at selected
  Prague churches, a smoother map, and a church detail with a large photo hero. Intro
  guide. Witness chips built but gated off.

## 1.1 — 2026-08-08 (iOS)
- Map chips no longer drift or flash on pan. Dead parish links are dropped from the data.
  The map leads the store listing. The feedback copy says corrections reach the registry.

## 1.0 — 2026-07-27 (iOS, READY_FOR_SALE) · web soft-launch 2026-07-03
- Nearest masses by location; city pages; day and time filters; language, rite and
  barrier-free filters; church detail with the weekly schedule; .ics export; reminders;
  offline data with monthly over-the-air refresh; English UI; stale-schedule warnings.
  Retro: `docs/RETRO-v1.0.md`.
