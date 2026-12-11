// Data sync from bohosluzby.cirkev.cz (the official Czech Catholic service registry).
// Node stdlib only. Three phases, all resumable via data/cache/ (gitignored):
//
//   1. discover — POST apiWeb/allData (institutionTypes[]=1, zoom=15) over a lat/lng
//      grid covering CZ. zoom>=15 returns individual churches (real coordinates)
//      within a fixed ~10 km radius of the given center; the grid steps ~8 km so
//      circles overlap. Dedupe by id.
//   2. details — GET apiWeb/detail?id=<id> per church. This endpoint carries
//      everything we publish: institution (name, city, lat/lng, barrier_free,
//      updated_at), regular[] + extra[] services, parish name/address, contacts.
//      ponytail: apiWeb/detailById proved a superset-free duplicate of detail
//      (same institution fields + a rendered html blob), so it is not fetched —
//      halves the request count.
//   3. transform — cache → public/data/churches.json (compact index) +
//      public/data/services/<cell>.json shards (1°x1° grid cells, key "49-14").
//
// Usage:
//   node data/extract.mjs              # all three phases (resumes where it left off)
//   node data/extract.mjs transform    # rebuild JSON from cache only (offline)
//
// Politeness: <=3 req/s, retry with backoff, honest User-Agent.

import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync, rmSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyCorrections, applyStanding, loadCorrections, loadStanding } from './corrections.mjs'

// not new URL('..', import.meta.url): Vite (vitest) rewrites that pattern as an asset URL
const root = `${dirname(dirname(fileURLToPath(import.meta.url)))}/`
const CACHE = `${root}data/cache`
const OUT = `${root}public/data`
const BASE = 'https://bohosluzby.cirkev.cz/index.php/apiWeb/'
const UA = 'bohosluzby.dravec.org data sync (pavol+claude@dravecky.sk)'

// CZ bounding box; ~8 km grid step against the ~10 km response radius.
const LAT_MIN = 48.5, LAT_MAX = 51.1, LAT_STEP = 0.072 // ~8.0 km
const LNG_MIN = 12.0, LNG_MAX = 18.9, LNG_STEP = 0.111 // ~8.0 km at 50°N

// --- rate limit + retry -----------------------------------------------------
let lastRequest = 0
const MIN_GAP_MS = 350 // <3 req/s
let gate = Promise.resolve()
/** Serialized launch gate: at most one request *start* per MIN_GAP_MS, even with concurrent workers. */
function throttle() {
  const p = gate.then(async () => {
    const wait = lastRequest + MIN_GAP_MS - Date.now()
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    lastRequest = Date.now()
  })
  gate = p.catch(() => {})
  return p
}

async function fetchPolite(url, options = {}) {
  for (let attempt = 0; attempt < 5; attempt++) {
    await throttle()
    try {
      const res = await fetch(url, {
        ...options,
        headers: { 'User-Agent': UA, ...(options.headers ?? {}) },
        signal: AbortSignal.timeout(30_000),
      })
      if (res.ok) return await res.text()
      const status = res.status
      if (status >= 400 && status < 500) throw Object.assign(new Error(`HTTP ${status} (permanent) for ${url}`), { status })
      throw Object.assign(new Error(`HTTP ${status}`), { status })
    } catch (err) {
      if (String(err).includes('permanent') || attempt === 4) throw err
      const backoff = 1000 * 2 ** attempt
      process.stderr.write(`  retry ${attempt + 1} in ${backoff}ms: ${err}\n`)
      await new Promise((r) => setTimeout(r, backoff))
    }
  }
}

// --- phase 1: discover church ids over the grid ------------------------------
async function discover() {
  const points = []
  for (let lat = LAT_MIN; lat <= LAT_MAX + 1e-9; lat += LAT_STEP)
    for (let lng = LNG_MIN; lng <= LNG_MAX + 1e-9; lng += LNG_STEP)
      points.push([+lat.toFixed(4), +lng.toFixed(4)])
  let done = 0
  for (const [lat, lng] of points) {
    const file = `${CACHE}/grid/${lat}_${lng}.json`
    done++
    if (existsSync(file)) continue
    const body = new URLSearchParams({ 'institutionTypes[]': '1', latitude: String(lat), longitude: String(lng), zoom: '15' })
    const text = await fetchPolite(`${BASE}allData`, { method: 'POST', body })
    JSON.parse(text) // validate before caching
    writeFileSync(file, text)
    if (done % 50 === 0) process.stderr.write(`  grid ${done}/${points.length}\n`)
  }
  process.stderr.write(`discover: ${points.length} grid points cached\n`)
}

function collectIds() {
  const ids = new Set()
  for (const f of readdirSync(`${CACHE}/grid`)) {
    const j = JSON.parse(readFileSync(`${CACHE}/grid/${f}`, 'utf8'))
    for (const key of Object.keys(j)) {
      if (!Array.isArray(j[key])) continue
      for (const item of j[key]) if (item.id) ids.add(String(item.id))
    }
  }
  return [...ids].sort((a, b) => Number(a) - Number(b))
}

// --- phase 2: per-church detail ----------------------------------------------
// A few concurrent workers hide server latency; the global MIN_GAP_MS between
// request *starts* (in fetchPolite) still caps the launch rate at <3 req/s.
//
// Only a church that is really gone (404/410) or whose body isn't JSON is
// skipped. Anything else — 5xx/timeouts after fetchPolite's retries, a 429/403
// from a rate limiter or WAF — aborts the crawl so the committed data stays: a
// skipped id drops out of churches.json, and the 90% sanity gate downstream
// would wave ~400 missing churches through. Too many skips abort too.
export async function details(ids, { fetchText = fetchPolite, dir = `${CACHE}/detail` } = {}) {
  const queue = ids.filter((id) => !existsSync(`${dir}/${id}.json`))
  const skipped = []
  let done = 0
  const worker = async () => {
    for (;;) {
      const id = queue.shift()
      if (id === undefined) return
      let text
      try {
        text = await fetchText(`${BASE}detail?id=${id}`)
        JSON.parse(text)
      } catch (err) {
        if (err.status !== 404 && err.status !== 410 && !(err instanceof SyntaxError)) {
          queue.length = 0 // stop the other workers; what's cached so far resumes next run
          throw err
        }
        skipped.push(id)
        process.stderr.write(`  detail ${id} skipped: ${err.message}\n`)
        continue
      }
      writeFileSync(`${dir}/${id}.json`, text)
      if (++done % 200 === 0) process.stderr.write(`  detail ${done}/${queue.length + done}\n`)
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  const cap = Math.max(20, Math.ceil(ids.length * 0.01))
  process.stderr.write(`details: ${ids.length - skipped.length} cached, ${skipped.length} skipped (404/410/not JSON)\n`)
  if (skipped.length > cap)
    throw new Error(`details: ${skipped.length} churches skipped (cap ${cap}) — refusing to publish: ${skipped.slice(0, 20).join(', ')}`)
  return skipped
}

// --- phase 3: transform -------------------------------------------------------
// Index row (churches.json): [id, name, city, lat, lng, barrierFree, cell, www]
// Shard (services/<cell>.json): { [id]: { u, p, pa, c: [[type,value]...],
//   s: [[days, "HH:MM", lang, greek, type, note]...],
//   x: [["YYYY-MM-DD", "HH:MM", lang, greek, type, note]...] } }
// Compact keys keep the committed dataset small (<30MB budget).
const cellOf = (lat, lng) => `${Math.floor(lat)}-${Math.floor(lng)}`

// The parish www lives on institution.www (6 564 of 8 099 details); the
// contacts[] endpoint field carries it for only 15. Repair the registry's
// typo'd protocols ("http:\\www…", "http:/www…"), split a field that lists
// several ("http://a, http://b") and drop anything that still isn't an
// absolute http(s) URL. The first is the church's link; every one goes to the
// shard contacts, so when scripts/linkcheck-www.mjs drops a dead first URL the
// next live one takes its place (26 churches had lost a live link that way, Dec 2026).
export function normUrls(raw) {
  return (raw ?? '')
    .trim()
    .split(/[,;\s]+/)
    .map((u) => u.replace(/^(https?):[\\/]+/i, '$1://'))
    .filter((u) => /^https?:\/\//i.test(u))
}
const normUrl = (raw) => normUrls(raw)[0] ?? ''

function svcRow(r) {
  return [
    r.periodic_days ?? '',
    r.cas ?? '',
    r.chsl_name ?? '',
    r.greek === '1' ? 1 : 0,
    r.chst_name ?? '',
    r.note ?? '',
  ]
}

/** Delete <dir>/<cell>.json for cells not in `cells`: a vanished cell's old
 * shard would otherwise stay committed, precached and bundled. */
export function pruneShards(dir, cells) {
  for (const f of readdirSync(dir)) if (f.endsWith('.json') && !cells.has(f.slice(0, -5))) rmSync(`${dir}/${f}`)
}

function transform() {
  // coordinates come from the grid responses (zoom 15 → real lat/lng per church)
  const coords = new Map()
  for (const f of readdirSync(`${CACHE}/grid`)) {
    const j = JSON.parse(readFileSync(`${CACHE}/grid/${f}`, 'utf8'))
    for (const key of Object.keys(j)) {
      if (!Array.isArray(j[key])) continue
      for (const it of j[key]) {
        const lat = parseFloat(it.latitude), lng = parseFloat(it.longitude)
        if (it.id && lat && lng) coords.set(String(it.id), [lat, lng])
      }
    }
  }

  const index = []
  const shards = {}
  let withServices = 0
  let serviceCount = 0
  for (const f of readdirSync(`${CACHE}/detail`)) {
    const d = JSON.parse(readFileSync(`${CACHE}/detail/${f}`, 'utf8'))
    const id = String(d.id)
    const inst = d.institution ?? {}
    const fromGrid = coords.get(id)
    const lat = +(fromGrid?.[0] ?? parseFloat(inst.latitude) ?? 0).toFixed(5)
    const lng = +(fromGrid?.[1] ?? parseFloat(inst.longitude) ?? 0).toFixed(5)
    if (!lat || !lng) continue // unplaceable → useless for "near me"
    // only rows an occurrence can be computed from ("right now" is the product);
    // day-less/time-less entries ("viz web farnosti") are dropped
    const timeOk = (r) => /^\d{1,2}:\d{2}/.test(r.cas ?? '')
    const regular = (d.regular ?? []).filter((r) => timeOk(r) && /^[1-7]+$/.test(r.periodic_days ?? ''))
    const extra = (d.extra ?? []).filter((r) => timeOk(r) && /^\d{4}-\d{2}-\d{2}/.test(r.datum ?? ''))
    if (regular.length + extra.length === 0) continue // no services → not shown
    withServices++
    serviceCount += regular.length + extra.length
    const name = inst.institution_name ?? inst.name ?? ''
    const city = inst.city ?? ''
    const cell = cellOf(lat, lng)
    const wwws = normUrls(inst.www)
    const www = wwws[0] || normUrl((d.contacts ?? []).find((c) => c.type === 'www')?.contact)
    index.push([id, name, city, lat, lng, inst.barrier_free === '1' ? 1 : 0, cell, www])
    const entry = {
      u: (inst.updated_at ?? '').slice(0, 10), // source "aktualizace" date
      p: inst.institution_parish_name ?? '',
      pa: inst.institution_parish_address ?? '',
      // parish-level contacts only; named persons are deliberately not published
      // normUrl fixes typo'd schemes (http:\\, http:/) for www contacts.
      c: (d.contacts ?? []).filter((c) => c.type && c.contact).map((c) =>
        [c.type, c.type === 'www' ? (normUrl(c.contact) || c.contact) : c.contact]),
      s: regular.map(svcRow),
    }
    // the detail page's Farnost section reads the shard contacts — surface the
    // institution www there too when contacts[] doesn't carry it
    if (www && !entry.c.some(([type]) => type === 'www')) entry.c.unshift(...wwws.map((u) => ['www', u]))
    if (extra.length) entry.x = extra.map((r) => [r.datum.slice(0, 10), ...svcRow(r).slice(1)])
    ;(shards[cell] ??= {})[id] = entry
  }

  // sourced hand corrections (data/corrections.json) — survive every refresh
  const standing = applyStanding(index, shards, loadStanding())
  if (standing.missing.length) process.stderr.write(`corrections: standing not applied: ${standing.missing.join('; ')}\n`)
  const fixes = applyCorrections(shards, loadCorrections())
  if (fixes.missing.length) process.stderr.write(`corrections: not applied: ${fixes.missing.join('; ')}\n`)
  process.stderr.write(`corrections: ${fixes.applied.length} change(s)\n`)

  index.sort((a, b) => Number(a[0]) - Number(b[0]))
  writeFileSync(`${OUT}/churches.json`, JSON.stringify(index))
  // version manifest — the app checks this to decide whether to pull a refresh,
  // and shows `generated` as the "aktuální k …" date; `timestamp` lets a same-day
  // re-publish still reach the native cache. (src/lib/dataStore.ts)
  const now = new Date().toISOString()
  writeFileSync(
    `${OUT}/version.json`,
    JSON.stringify({ generated: now.slice(0, 10), timestamp: now, churches: index.length }),
  )
  pruneShards(`${OUT}/services`, new Set(Object.keys(shards)))
  let total = statSync(`${OUT}/churches.json`).size
  for (const [cell, data] of Object.entries(shards)) {
    const p = `${OUT}/services/${cell}.json`
    writeFileSync(p, JSON.stringify(data))
    total += statSync(p).size
  }
  console.log(
    `transform: ${index.length} churches with services (${withServices} of ${readdirSync(`${CACHE}/detail`).length} fetched), ` +
      `${serviceCount} services, ${Object.keys(shards).length} shards, ${(total / 1024 / 1024).toFixed(1)} MB total`,
  )
}

// --- main ----------------------------------------------------------------------
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(`${CACHE}/grid`, { recursive: true })
  mkdirSync(`${CACHE}/detail`, { recursive: true })
  mkdirSync(`${OUT}/services`, { recursive: true })
  const mode = process.argv[2] ?? 'all'
  if (mode === 'all') {
    await discover()
    const ids = collectIds()
    process.stderr.write(`discovered ${ids.length} unique church ids\n`)
    await details(ids)
    transform()
  } else if (mode === 'transform') {
    transform()
  } else {
    console.error('usage: node data/extract.mjs [transform]')
    process.exit(1)
  }
}
