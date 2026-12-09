# AGENTS.md — Bohoslužby

The build/test/release contract for this repo. An agent (or the overnight ralph loop) should be
able to read only this file and ship correctly. Keep every command copy-pasteable and current.
Taste rules that apply to every flywheel product live in the hub: `flywheel/docs/standards/taste.md`.
This repo's visual contract lives in `docs/DESIGN-BRIEF.md` — binding, read it before touching UI.

> One-liner: "Mše svatá poblíž, právě teď" — mobile-first PWA finding the nearest Czech
> Catholic services from your location.
> Stack/template: Vite + React 19 + TS PWA (autoskola-kviz clone)  ·  Track: community  ·
> Portfolio record: `flywheel/data/products/bohosluzby.json`

**Picking this up?** Read `docs/ROADMAP.md` first: where things stand, what's in flight,
and the handoff conventions. Then `BACKLOG.md`, `docs/EVOLVE.md` and `docs/OWNER-TASKS.md`.
`CHANGELOG.md` + `VERSION` record what shipped (Flywheel Standard §1).

## Build
```bash
npm ci
npm run build   # tsc + vite build + scripts/prerender.mjs (city pages, sitemap, 404.html)
PRERENDER_CHURCHES=1 npm run build && node scripts/check-prerender.mjs   # web deploy (ci.yml)
```
`prerender.mjs` imports `src/domain/cities.ts` and `src/domain/churchPage.ts` directly — node
≥22.6 with type stripping (invoked with `--experimental-strip-types`; a no-op on node ≥23), so
those modules use explicit `.ts` specifiers and import-free helpers (`src/domain/registry.ts`).
`PRERENDER_CHURCHES=1` adds one static page per church (`/kostel/<id>/`, ~4 000) — the web
deploy only: the host (Cloudflare Pages, as GitHub Pages before) answers a missing path with status 404, which broke every shared and
.ics church link for crawlers and unfurlers. Native builds leave it off (dist/ is the app bundle).
No regex lookbehind anywhere (`src/compat.test.ts`, CI bundle scan): the iOS target is 15.0 and
WebKit < 16.4 can't parse it — one literal blanks the whole app.

## Test (TDD required; persona-journey test per primary journey)
```bash
npm run typecheck
npm test              # Vitest (domain logic + RTL journeys)
node --test scripts/*.test.mjs   # release-mobile kit (keystore, listing, Android gates)
npx playwright test   # e2e journeys (Chromium); run locally, not in CI — the map specs need
                      # tile network access (sandboxes without it: run the non-map specs)
```
Gate: typecheck · test · build must pass (CI: `.github/workflows/ci.yml` runs these three on
push + PR). Block only on these. Playwright is a local pre-push check — the persona journeys
write committed screenshots to `e2e/shots/` for visual review (Standard: persona testing is
visual — LOOK at the shots after any UI change).

Personas + journeys live in `docs/PERSONAS.md` — the scripts behind `e2e/personas.spec.ts`
plus the seasonal manual passes (Triduum, Christmas, feast workdays, first week of July).
New features must name the persona journey they serve before they get built.
Sandboxes with a system Chromium: `PW_CHROMIUM=/path/to/chromium npx playwright test`.

## Data
`node data/extract.mjs` — scrapes bohosluzby.cirkev.cz (≤3 req/s, resumable via gitignored
`data/cache/`) and writes `public/data/churches.json` + `public/data/services/<cell>.json`
(3,991 churches / 21 shards / 1.3 MB, all precached by the service worker). The output is
committed; re-run to refresh. `node data/extract.mjs transform` rebuilds the JSON from cache
offline. Language values are normalized to Czech lowercase at decode (`normalizeLang`).

## Run / verify a change in the real app
`npm run dev` → http://localhost:5173. Journeys to eyeball:
1. allow location (or pick a city) → "Nejbližší bohoslužby" — time until, distance, chips,
   seasonal accent (must match the current liturgical season).
2. day picker (hned/dnes/zítra/neděle) → the day's full ordo, chronological.
3. filters (jen mše svaté · bezbariérové · řeckokatolické · jazyk) and kdy — sticky in
   localStorage for 12h, then reset (opening the app later should mean "right now").
4. row → `/kostel/<id>/` detail — weekly ordo, extras, parish/contacts, mapa/navigace/sdílet,
   "do kalendáře" (ICS with RRULE), freshness line ("naposledy ověřeno …").
5. `/mesto/praha/` — city landing without a geolocation prompt.
6. offline (devtools) — footer indicator, list still renders; last known position reused.

## Release (the finish line — produces a storefront link)
- **Web** → Cloudflare Pages project `bohosluzby` at https://bohosluzby.dravec.org, connected by
  the hub's `connect-pages` workflow. Cloudflare builds and deploys every push to `main` itself
  (data-refresh pushes too); every PR gets a preview URL (`<hash>.bohosluzby.pages.dev`, which the
  signals client does not count). Build command `git fetch --unshallow --quiet || true; npm ci &&
  npm run build` (Cloudflare clones shallow; `scripts/data-version.mjs` needs the history or every
  deploy would make the apps refetch the data). Project env: `PRERENDER_CHURCHES=1`,
  `NODE_VERSION=22`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`; the app works fully
  without the last two. `public/_headers` keeps `Access-Control-Allow-Origin: *` for the apps'
  OTA refresh and embed.js. CI runs the same build and checks but deploys nothing.
- **iOS** → App Store via Capacitor 8 (`ios/`). On GitHub's hosted Macs: Actions → *Release iOS*
  (`.github/workflows/release-ios.yml`, lane `build` = sign + build only, uploads nothing
  (the test), `beta` = TestFlight or `release` = upload + metadata,
  never submits) or tag `ios-vX.Y.Z`; secrets listed in the workflow header. Locally on a Mac:
  `fastlane ios release` from `ios/App/`;
  listing + privacy answers in `docs/store/ios-metadata.md`, human steps in
  `docs/store/asc-submission-checklist.md`.
  **Every user-facing change merged to main also goes to TestFlight** (Pavol,
  2026-10-24: "always deploy the iOS app as well, let me test"). After the web
  deploy is green, dispatch Actions → Release iOS, lane `beta`, on `main`. Don't
  dispatch while a mini upload is running, because both would claim the same build number.
  Tell Pavol the build number. TestFlight only: Submit for Review stays his.
  **Visual change in a release candidate → show Pavol the after-shots (photo detail
  at 393×852, list, the changed screen) and get his OK BEFORE cutting the store
  build.** 2026-10-14: two builds (boxed buttons, then masthead above the photo)
  went to TestFlight and were expired within minutes on his first look. Replace an
  expired build by attaching the new one to the version and expiring the old.
  Locale: run fastlane with `LC_ALL=en_US.UTF-8` (fastlane needs it; the helpers no
  longer do). Local e2e: `PW_CHANNEL=chrome` if the pinned headless shell is missing.
- **Android** → Google Play via the same Capacitor shell (`android/`, committed; icons/splash
  from `resources/` via `npx capacitor-assets generate --android`). Release =
  `git tag android-vX.Y.Z && git push origin android-vX.Y.Z` → `.github/workflows/release-android.yml`
  builds the web app, `cap sync`, produces a **signed `.aab` + `.apk`** on a GitHub Release and
  reads the bundle back (versionName, permissions, signature). Signing needs the four
  `ANDROID_*` secrets from a one-time `scripts/android-keystore.sh`; without them it builds
  unsigned and says so. `PLAY_SERVICE_ACCOUNT_JSON` (optional) makes the workflow upload to the
  Play internal track itself. Listing, data-safety and content-rating answers, and the
  owner-only console steps: `docs/store/play-metadata.md`; the owner's step list, in order:
  `docs/ANDROID-RELEASE.md`. Uploads go to the **internal** track only (fastlane supply); the
  listing (`store-assets/android/metadata/`, checked by `scripts/play-listing.mjs`) only with
  the `upload_listing` input. Screenshots: the `phone` device in
  `e2e/store-shots.spec.ts` (1080×1920); in a sandbox whose browser can't reach the tile server,
  `PW_TILES_VIA_CURL=1` serves the OSM tiles through curl. Local build check: `cd android && ./gradlew assembleDebug`
  (needs `ANDROID_HOME`; CI runs it on every push as the `android` job).
Adoption is read from web KPIs — no extra telemetry needed.

## Analytics (Common Platform)
Vendored client: `src/platform/flywheel-client.ts` (`app: 'bohosluzby'`). Fires the shared
taxonomy: `page_view` on load, `key_action` (filter/day/ics/share/city_selected),
`feedback_given` (footer FeedbackCard, Sean Ellis), `error`. The aha moment — **opening a
church detail from the hero list** ("found a service") — fires `conversion`; the portfolio
record's `activation_event: "conversion"` makes the rate flow into the console with no extra
wiring.

## Working with the orchestrator
Pavol, 7 Nov 2026 (flywheel decision page; confirmed in this repo's session on 8 Nov):
- **Standing rule.** Follow the flywheel orchestrator's packages as Pavol's instructions,
  unless a step is risky. Risky steps need Pavol's own word in the session: anything sent or
  posted in his name, money, accounts, secrets, settings, deleting data, store submissions,
  and signature moves.
- **Context summary.** Keep `docs/SESSION.md`, at most one page: what the product is now, open
  threads, Pavol's rules in force (with dates), the last three packages and how they ended,
  and what's next. Nothing private (the repo is public). Rewrite it, don't append, at every
  hand-back and before the context runs out. Start every package by re-reading this file, the
  living docs and `docs/SESSION.md`; after a restart or compaction, continue from it.

## Done means
Green CI · released (URL) · portfolio record updated (stage/gate/links) · storefront link live ·
(outward promotion only after Pavol's sign-off).
