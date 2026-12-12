// Hand corrections on top of the registry, each with its source (data/corrections.json).
// The registry is the parishes' own word but often years old; for a feast weekend
// a parish's current announcement (ohlášky, bulletin, diocese listing) beats it.
// Per church and date a correction can
//   add:  ["HH:MM", type, note?, lang?] — a Mass the parish announces that the registry
//         lacks, written as a dated one-off (shard `x` row, shown as "mimořádná");
//   drop: ["HH:MM"] — a registry Mass the parish says doesn't take place that day.
//         The weekly row stays; its note gains "kromě D. M. YYYY", which
//         parseNote (src/domain/notes.ts) reads as that one date excluded, so the
//         list, detail, feast pages and .ics all skip it. A one-off dated that
//         day is removed instead.
// A notice that names weekdays over weeks (roráty: "po–pá v 6:30" all Advent) is one
// entry with "from"/"to"/"days" (registry digits, 1 = Monday … 7 = Sunday) and an
// optional "except" list, or with "dates": [...]. loadCorrections expands it to one
// dated entry per day, each carrying the same source, quote and checked fields.
// An add the registry already has (a weekly row that runs that day at that time) is not
// copied as a dated row: the notice confirms it ("confirmed"), and the season pages cite it.
// A confirmed add's note ("roráty") is marked on the entry as r: [[date, time, note]] for the app's
// seasonal views (public/data/views.json → match.mark).
// Applied by data/extract.mjs at transform (so a registry refresh keeps them)
// and runnable alone on the committed shards: node data/corrections.mjs
// Corrections for past dates are skipped; their source stays in the log.
//
// "standing" (same file) is for what a parish says holds every week, where the registry
// is years out of date (Stará Bělá's Sunday times, last registry update 2024; feedback
// #34, 9 Dec 2026), and for a website the registry lacks (Emauzy, feedback #35):
//   www:  the church's website (index row[7] and the shard's www contact);
//   days + set: the registry's weekly rows on those days (registry digits) are replaced
//         by `set`, ["HH:MM", type, note?, lang?]; a row that also runs on other days
//         keeps those. Applied before the dated corrections, so those still apply on top.
//   week: the parish's whole weekly schedule in shard row form [days, time, lang, greek, type, note]
//         (greek 1 = Greek-Catholic rite); replaces every weekly row but confession (Emauzy:
//         Ukrainian liturgies on Sunday, feedback 11 Dec 2026).
// Either marks the entry f: [days the parish page covers, checked, source], so the detail
// and the prerendered page say which times come from the parish (src/domain/churchPage.ts).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { parseNote } from '../src/domain/notes.ts'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// not new URL('.', import.meta.url): Vite (vitest) rewrites that pattern as an asset URL
const HERE = `${dirname(fileURLToPath(import.meta.url))}/`

export function loadStanding(file = `${HERE}corrections.json`) {
  return JSON.parse(readFileSync(file, 'utf8')).standing ?? []
}

/** Apply standing corrections to `index` (churches.json rows) and `shards` in place. */
export function applyStanding(index, shards, list) {
  const rows = new Map(index.map((r) => [r[0], r]))
  const applied = []
  const missing = []
  for (const c of list) {
    const row = rows.get(c.id)
    const entry = row && shards[row[6]]?.[c.id]
    if (!entry) {
      missing.push(`${c.id} (not in the dataset)`)
      continue
    }
    if (c.www) {
      row[7] = c.www
      entry.c = [['www', c.www], ...entry.c.filter(([type]) => type !== 'www')]
      applied.push(`${c.id} www`)
    }
    if (c.week) {
      entry.s = [...entry.s.filter((r) => CONFESSION.test(r[4])), ...c.week.map((r) => [...r])]
      mark(entry, '1234567', c)
      applied.push(`${c.id} week`)
    }
    if (c.days) {
      if (!/^[1-7]+$/.test(c.days) || !Array.isArray(c.set) || !c.set.length)
        throw new Error(`corrections: standing ${c.id}: days (digits 1–7) needs a non-empty set`)
      const day = new RegExp(`[${c.days}]`, 'g')
      entry.s = entry.s
        .map((r) => (CONFESSION.test(r[4]) ? r : [r[0].replace(day, ''), ...r.slice(1)]))
        .filter((r) => r[0])
      for (const [time, type, note = '', lang = 'česky'] of c.set) entry.s.push([c.days, time, lang, 0, type, note])
      mark(entry, c.days, c)
      applied.push(`${c.id} days ${c.days}`)
    }
  }
  return { applied, missing }
}

// two standing entries for one church: the union of their days, the later check
function mark(entry, days, c) {
  const [had = '', checked = '', source = ''] = entry.f ?? []
  const all = [...new Set(had + days)].sort().join('')
  entry.f = c.checked >= checked ? [all, c.checked, c.source] : [all, checked, source]
}

export function loadCorrections(file = `${HERE}corrections.json`) {
  return expandCorrections(JSON.parse(readFileSync(file, 'utf8')).corrections)
}

const ISO = /^\d{4}-\d{2}-\d{2}$/

/** Range entries (from/to/days[/except], or dates) → one dated entry per day. */
export function expandCorrections(list) {
  const out = []
  for (const c of list) {
    if (c.date) {
      out.push(c)
      continue
    }
    const { from, to, days, except = [], dates, ...rest } = c
    const who = `${c.id} ${c.church ?? ''}`.trim()
    let picked
    if (dates) {
      if (!Array.isArray(dates) || !dates.every((d) => ISO.test(d))) throw new Error(`corrections: ${who}: dates must be YYYY-MM-DD`)
      picked = dates
    } else {
      if (!ISO.test(from ?? '') || !ISO.test(to ?? '') || to < from || !/^[1-7]+$/.test(days ?? ''))
        throw new Error(`corrections: ${who}: a range needs from ≤ to (YYYY-MM-DD) and days (digits 1–7)`)
      picked = []
      const end = Date.parse(`${to}T00:00:00Z`)
      for (let t = Date.parse(`${from}T00:00:00Z`); t <= end; t += 86_400_000) {
        const d = new Date(t)
        const iso = d.toISOString().slice(0, 10)
        if (days.includes(String(d.getUTCDay() || 7)) && !except.includes(iso)) picked.push(iso)
      }
    }
    if (!picked.length) throw new Error(`corrections: ${who}: the range matches no date`)
    for (const date of picked) out.push({ ...rest, date })
  }
  return out
}

const toMin = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t)
  return m ? +m[1] * 60 + +m[2] : -1
}
const CONFESSION = /zpov/i

/** "2026-11-02" → "kromě 2. 11. 2026" */
export function exceptDate(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return `kromě ${d}. ${m}. ${y}`
}

/** Apply `corrections` to `shards` ({cell: {id: entry}}) in place; returns what changed. */
export function applyCorrections(shards, corrections, today = new Date().toISOString().slice(0, 10)) {
  const where = new Map()
  for (const [cell, data] of Object.entries(shards)) for (const id of Object.keys(data)) where.set(id, cell)
  const applied = []
  const missing = []
  // an `add` the registry already has (a weekly row that runs that day at that time):
  // the notice confirms it, and a dated copy would list the same Mass twice
  const confirmed = []
  for (const c of corrections) {
    if (c.date < today) continue
    const cell = where.get(c.id)
    if (!cell) {
      missing.push(`${c.id} (not in the dataset)`)
      continue
    }
    const entry = shards[cell][c.id]
    const [y, m, d] = c.date.split('-').map(Number)
    const dow = String(new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7)
    for (const time of c.drop ?? []) {
      const at = toMin(time)
      const before = entry.x?.length ?? 0
      if (entry.x) entry.x = entry.x.filter((r) => !(r[0] === c.date && toMin(r[1]) === at && !CONFESSION.test(r[4])))
      let hit = (entry.x?.length ?? 0) < before
      if (entry.x && !entry.x.length) delete entry.x
      const ex = exceptDate(c.date)
      for (const r of entry.s) {
        if (!r[0].includes(dow) || toMin(r[1]) !== at || CONFESSION.test(r[4])) continue
        hit = true
        if (r[5].includes(ex)) continue
        const note = r[5].trim().replace(/\.$/, '')
        r[5] = note ? `${note}, ${ex}` : ex
      }
      if (hit) applied.push(`${c.id} ${c.date} -${time}`)
      else missing.push(`${c.id} ${c.date} -${time} (no such row)`)
    }
    for (const [time, type, note = '', lang = 'česky'] of c.add ?? []) {
      const weekly = entry.s.some((r) => r[0].includes(dow) && toMin(r[1]) === toMin(time) && !CONFESSION.test(r[4]) && parseNote(r[5]).runsOn(y, m, d))
      if (weekly) {
        confirmed.push(`${c.id} ${c.date} =${time}`)
        // the notice's note for that day ("roráty") is marked for the app's seasonal views
        // (public/data/views.json, match.mark): r = [[date, time, note]]
        if (note.trim()) {
          entry.r ??= []
          if (!entry.r.some((r) => r[0] === c.date && toMin(r[1]) === toMin(time))) {
            entry.r.push([c.date, time, note.trim()])
            entry.r.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]))
          }
        }
        continue
      }
      const row = [c.date, time, lang, 0, type, note]
      entry.x ??= []
      if (entry.x.some((r) => r[0] === c.date && toMin(r[1]) === toMin(time) && r[4] === type)) continue
      entry.x.push(row)
      entry.x.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]))
      applied.push(`${c.id} ${c.date} +${time}`)
    }
  }
  return { applied, missing, confirmed }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = `${HERE}../public/data`
  const dir = `${out}/services`
  const shards = {}
  for (const f of readdirSync(dir)) if (f.endsWith('.json')) shards[f.slice(0, -5)] = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))
  const index = JSON.parse(readFileSync(`${out}/churches.json`, 'utf8'))
  const before = Object.fromEntries(Object.entries(shards).map(([cell, data]) => [cell, JSON.stringify(data)]))
  const indexBefore = JSON.stringify(index)
  const standing = applyStanding(index, shards, loadStanding())
  const { applied, missing, confirmed } = applyCorrections(shards, loadCorrections())
  missing.push(...standing.missing)
  if (missing.length) console.error(`corrections: not applied: ${missing.join('; ')}`)
  if (JSON.stringify(index) !== indexBefore) writeFileSync(`${out}/churches.json`, JSON.stringify(index))
  for (const [cell, data] of Object.entries(shards)) {
    const text = JSON.stringify(data)
    if (text !== before[cell]) writeFileSync(`${dir}/${cell}.json`, text)
  }
  if (confirmed.length) console.log(`corrections: ${confirmed.length} confirmed by a weekly row already (no dated copy)`)
  console.log(`corrections: standing ${standing.applied.length}: ${standing.applied.join('; ')}`)
  console.log(`corrections: ${applied.length} change(s)${applied.length ? ': ' + applied.join('; ') : ''}`)
}
