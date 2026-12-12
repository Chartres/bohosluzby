// Dataset types + decoding of the compact JSON written by data/extract.mjs.

import { isConfession, normalizeLang } from './registry'
import type { RawEntry } from './churchPage'

export interface Church {
  id: string
  name: string
  city: string
  lat: number
  lng: number
  barrierFree: boolean
  /** 1°×1° grid cell = services shard name, e.g. "50-14". */
  cell: string
  /** Parish/church website (institution.www), when the registry has one. */
  www?: string
}

/** churches.json row: [id, name, city, lat, lng, barrierFree, cell, www] */
export type IndexRow = [string, string, string, number, number, 0 | 1, string, string?]

export interface Service {
  days: string // ISO weekday digits, 1=Mon…7=Sun
  time: string // "HH:MM" Prague wall clock
  lang: string // normalized Czech lowercase: "česky", "latinsky", "polsky"…
  greek: boolean // Greek-Catholic (byzantine) rite
  type: string // "mše sv.", "nešpory"…
  note: string
}

export interface ExtraService extends Omit<Service, 'days'> {
  date: string // "YYYY-MM-DD" one-off
}

export interface ChurchServices {
  updated: string // source "aktualizace" date
  parish: string
  parishAddress: string
  contacts: [type: string, value: string][]
  regular: Service[]
  extra: ExtraService[]
  /** Confession ("svátost smíření") rows, split out of `regular`: their TIME is a
   * window range ("08:30 - 11:30"), not a Mass start, so they must stay out of
   * every Mass path (schedule, ranking, countdowns). Rendered as their own
   * auxiliary section on the detail page. */
  confession: Service[]
  /** A note a parish notice gives a weekly Mass on one date (data/corrections.mjs `r`), e.g. roráty. */
  marks?: { date: string; time: string; note: string }[]
  /** Weekly times a parish's own page gave: [days it covers, checked, source] (data/corrections.mjs `f`). */
  parishTimes?: [days: string, checked: string, source: string]
}


export const decodeIndex = (rows: IndexRow[]): Church[] =>
  rows.map(([id, name, city, lat, lng, bf, cell, www]) => ({
    id,
    name,
    city,
    lat,
    lng,
    barrierFree: bf === 1,
    cell,
    www: www || undefined,
  }))

export function decodeShard(shard: Record<string, RawEntry>): Map<string, ChurchServices> {
  const out = new Map<string, ChurchServices>()
  for (const [id, e] of Object.entries(shard)) {
    const rows = e.s.map(([days, time, lang, greek, type, note]) => ({
      days,
      time,
      lang: normalizeLang(lang),
      greek: greek === 1,
      type,
      note,
    }))
    out.set(id, {
      updated: e.u,
      parish: e.p,
      parishAddress: e.pa,
      contacts: e.c,
      // Confession rows never enter `regular`, so ranking, the detail schedule,
      // and the countdowns that read `regular` all exclude them for free.
      regular: rows.filter((s) => !isConfession(s.type)),
      confession: rows.filter((s) => isConfession(s.type)),
      extra: (e.x ?? [])
        .filter(([, , , , type]) => !isConfession(type))
        .map(([date, time, lang, greek, type, note]) => ({
          date,
          time,
          lang: normalizeLang(lang),
          greek: greek === 1,
          type,
          note,
        })),
      ...(e.r?.length ? { marks: e.r.map(([date, time, note]) => ({ date, time, note })) } : {}),
      ...(e.f ? { parishTimes: e.f } : {}),
    })
  }
  return out
}
