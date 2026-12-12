// Static content for a prerendered /kostel/<id>/ page (scripts/prerender.mjs,
// web deploy only — PRERENDER_CHURCHES=1). What crawlers, link unfurlers and AI
// agents read; the app boots on top and replaces it. States only what the
// registry says: the weekly ordo, upcoming one-offs, confession windows, the
// source and its date — and the stale warning the app shows.
// Node imports this via type stripping: explicit .ts specifiers, types only
// from elsewhere.
import { churchFeastSection, feastEvents } from './feast.ts'
import { patronDateLabel, patronOfChurch } from './patron.ts'
import { isConfession, isStale, normalizeLang } from './registry.ts'
import { churchUrl, SITE_ORIGIN } from './site.ts'

type Row = [days: string, time: string, lang: string, greek: 0 | 1, type: string, note: string]

/** services/<cell>.json value (compact keys, data/extract.mjs). */
export interface RawEntry {
  u: string
  p: string
  pa: string
  c: [string, string][]
  s: Row[]
  x?: Row[]
  /** Roráty a parish notice confirms on a weekly row: [date, time, note] (data/corrections.mjs). */
  r?: [string, string, string][]
  /** Weekly times a parish's own page gave (data/corrections.json standing): [days it covers, checked, source]. */
  f?: [days: string, checked: string, source: string]
}

export interface PageChurch {
  id: string
  name: string
  city: string
  lat: number
  lng: number
  www?: string
}

export interface ChurchPage {
  url: string
  /** Plain text — escaped where it's written into the template. */
  title: string
  description: string
  /** Safe HTML for the #root seo block. */
  body: string
  /** JSON for a <script type="application/ld+json">, safe to inline. */
  jsonLd: string
}

// Liturgical week: Sunday first, like a printed ordo (and ChurchDetail).
const DAY_ORDER = ['7', '1', '2', '3', '4', '5', '6']
const DAY_NAME: Record<string, string> = {
  '1': 'pondělí',
  '2': 'úterý',
  '3': 'středa',
  '4': 'čtvrtek',
  '5': 'pátek',
  '6': 'sobota',
  '7': 'neděle',
}
const EXTRAS_MAX = 10

const DAY_ACC: Record<string, [cs: string, en: string]> = {
  '1': ['pondělí', 'Monday'], '2': ['úterý', 'Tuesday'], '3': ['středu', 'Wednesday'], '4': ['čtvrtek', 'Thursday'],
  '5': ['pátek', 'Friday'], '6': ['sobotu', 'Saturday'], '7': ['neděli', 'Sunday'],
}

/** "Nedělní časy podle stránek farnosti, ověřeno 11. 12. 2026" for an entry whose weekly
 * times a parish's own page corrected (entry.f); `whole` when it covers every day, so
 * the registry is no longer the source (nor its date a stale warning). */
export function parishTimes(f: RawEntry['f'], lang: 'cs' | 'en' = 'cs'): { text: string; whole: boolean } | null {
  if (!f) return null
  const [days, checked] = f
  const whole = days.length === 7
  const i = lang === 'cs' ? 0 : 1
  const names = [...days].map((d) => DAY_ACC[d][i])
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} ${lang === 'cs' ? 'a' : 'and'} ${names[names.length - 1]}` : names[0]
  const lead = whole
    ? (lang === 'cs' ? 'Časy' : 'Times')
    : days === '7'
      ? (lang === 'cs' ? 'Nedělní časy' : 'Sunday times')
      : (lang === 'cs' ? `Časy na ${list}` : `Times for ${list}`)
  const text = lang === 'cs'
    ? `${lead} podle stránek farnosti, ověřeno ${dateCz(checked)}`
    : `${lead} from the parish website, checked ${dateCz(checked)}`
  return { text, whole }
}

const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

/** "2026-06-01" → "1. 6. 2026" */
function dateCz(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : ''
}

function rowText(time: string, lang: string, greek: 0 | 1, type: string, note: string): string {
  const l = normalizeLang(lang)
  return (
    `${time} ${type.trim() || 'bohoslužba'}` +
    (l !== 'česky' ? ` (${l})` : '') +
    (greek === 1 ? ' (řeckokatolický ritus)' : '') +
    (note.trim() ? ` — ${note.trim()}` : '')
  )
}

function byDay(rows: Row[], text: (r: Row) => string): string {
  return DAY_ORDER.map((day) => {
    const toMin = (t: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t); return m ? +m[1] * 60 + +m[2] : 0 }
    const items = rows.filter((r) => r[0].includes(day)).sort((a, b) => toMin(a[1]) - toMin(b[1]))
    if (items.length === 0) return ''
    return `<h3>${DAY_NAME[day]}</h3>\n<ul>${items.map((r) => `<li>${esc(text(r))}</li>`).join('')}</ul>`
  }).join('\n')
}

export function churchPage(input: {
  church: PageChurch
  entry: RawEntry | undefined
  /** Build date, "YYYY-MM-DD" (Prague) — one-offs before it are dropped. */
  today: string
  /** The prerendered city page this church belongs to, when there is one. */
  city?: { slug: string; name: string }
}): ChurchPage {
  const { church, entry, today, city } = input
  const url = churchUrl(church.id)
  const regular = (entry?.s ?? []).filter((r) => !isConfession(r[4]))
  const confession = (entry?.s ?? []).filter((r) => isConfession(r[4]))
  const extras = (entry?.x ?? [])
    .filter((r) => r[0] >= today && !isConfession(r[4]))
    .sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]))
    .slice(0, EXTRAS_MAX)
  const updated = dateCz(entry?.u ?? '')
  const parish = parishTimes(entry?.f)

  const placeInName = church.name.toLowerCase().includes(church.city.toLowerCase())
  const title = `${church.name}${placeInName || !church.city ? '' : ` (${church.city})`} — pořad bohoslužeb | Kam na mši`

  const sunday = [...new Set(regular.filter((r) => r[0].includes('7')).map((r) => r[1]))].sort()
  const head =
    `${church.name}${church.city && !placeInName ? `, ${church.city}` : ''}: pořad bohoslužeb` +
    (sunday.length ? ` — neděle ${sunday.join(', ')}` : '')
  const registry = `${updated ? `, aktualizace ${updated}` : ''}.`
  const full = parish?.whole
    ? `${head}. ${parish.text}.`
    : `${head}. ${parish ? `${parish.text}; ostatní z rejstříku ČBK` : 'Z rejstříku ČBK'}${registry}`
  // a long name: drop the registry clause before cutting the parish's date in half
  const description = (full.length > 200 && parish ? `${head}. ${parish.text}.` : full).slice(0, 200)

  const where = [church.city, entry?.p, entry?.pa].filter((s): s is string => Boolean(s?.trim()))
  const parts: string[] = [`<h1>${esc(church.name)}</h1>`]
  if (where.length) parts.push(`<p>${where.map(esc).join(' · ')}</p>`)
  const patron = patronOfChurch(church)
  if (patron) parts.push(`<p>Titulární svátek (pouť): ${esc(patron.title)}, ${esc(patronDateLabel(patron, today))}.</p>`)
  if (regular.length) {
    parts.push('<h2>Pořad bohoslužeb</h2>', byDay(regular, (r) => rowText(r[1], r[2], r[3], r[4], r[5])))
  }
  if (extras.length) {
    parts.push(
      '<h2>Mimořádné bohoslužby</h2>',
      `<ul>${extras.map((r) => `<li>${esc(`${dateCz(r[0])} ${rowText(r[1], r[2], r[3], r[4], r[5])}`)}</li>`).join('')}</ul>`,
    )
  }
  const feast = churchFeastSection(entry, today)
  if (feast) parts.push(feast)
  if (confession.length) {
    parts.push('<h2>Svátost smíření</h2>', byDay(confession, (r) => r[1] + (r[5].trim() ? ` — ${r[5].trim()}` : '')))
  }
  if (entry && !parish?.whole && isStale(entry.u, new Date(`${today}T12:00:00Z`))) {
    parts.push(`<p><strong>Rozpis byl naposledy ověřen ${esc(updated)} — před cestou si ho ověřte u farnosti.</strong></p>`)
  }
  parts.push(
    (parish?.whole
      ? `<p>${esc(parish.text)}.`
      : `<p>${parish ? `${esc(parish.text)}; ostatní údaje` : 'Údaje'} z rejstříku bohosluzby.cirkev.cz${updated ? `, aktualizace ${esc(updated)}` : ''}.`) +
      (church.www ? ` <a href="${esc(church.www)}">Web farnosti</a>.` : '') +
      '</p>',
    `<p>${city ? `<a href="${SITE_ORIGIN}/mesto/${esc(city.slug)}/">Bohoslužby ${esc(city.name)}</a> · ` : ''}` +
      `<a href="${SITE_ORIGIN}/">Bohoslužby podle vaší polohy</a></p>`,
  )
  const body = `
      <div class="mx-auto w-full max-w-2xl px-5 py-8">
        ${parts.join('\n        ')}
      </div>
`

  const events = feastEvents(entry, today, { name: church.name, url })
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Church',
    name: church.name,
    url: church.www || url,
    mainEntityOfPage: url,
    address: { '@type': 'PostalAddress', addressLocality: church.city, addressCountry: 'CZ' },
    geo: { '@type': 'GeoCoordinates', latitude: church.lat, longitude: church.lng },
    ...(events.length ? { event: events } : {}),
  }).replaceAll('<', '\\u003c') // never let registry text close the <script>

  return { url, title, description, body, jsonLd }
}

/** schema.org ItemList for a /mesto/<slug>/ page: its churches, each pointing
 * at its own page (which carries the Church JSON-LD). Safe to inline. */
export function cityItemList(city: { name: string; slug: string; churches: { id: string; name: string }[] }): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `Kostely a bohoslužby — ${city.name}`,
    url: `${SITE_ORIGIN}/mesto/${city.slug}/`,
    numberOfItems: city.churches.length,
    itemListElement: city.churches.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: churchUrl(c.id),
      name: c.name,
    })),
  }).replaceAll('<', '\\u003c')
}
