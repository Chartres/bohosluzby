// Persona journey: Marie is in an unfamiliar part of Prague on a Friday
// afternoon and wants the nearest mass she can still make. One primary
// journey, all its states (Standard: persona-journey test per journey).
import { vi } from 'vitest'
// Force supabase null so a local .env.local can't make witness aggregates hit the
// live DB (CI has no env). The app + witness store fall back to localStorage.
vi.mock('./lib/supabase', () => ({ supabase: null }))
import { clearAggregateCache } from './lib/feedbackStore'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App, { geoFailKey } from './App'
import type { IndexRow } from './domain/data'
import VIEWS from '../public/data/views.json'

// Friday 3 Jul 2026 17:00 Prague. Vitest fake timers pin "now".
const NOW = new Date('2026-07-03T15:00:00Z')

// Time assertions scope to the service list — the "kolem" select's 48 options
// put every "HH:MM" string into the DOM.
const seznam = () => within(screen.getByTestId('seznam'))

// Assert query params individually — the URL also carries ?zobrazeni=seznam now
// that the map is the landing view, so exact-string matches on ?den/?cas are brittle.
const qp = (key: string) => new URLSearchParams(window.location.search).get(key)

const INDEX: IndexRow[] = [
  ['1', 'kostel Nejsvětějšího Salvátora', 'Praha 1', 50.086, 14.417, 1, '50-14', 'https://www.farnostsalvator.cz'],
  ['2', 'kostel sv. Havla', 'Praha 1', 50.0855, 14.4229, 0, '50-14'],
  ['3', 'kostel sv. Tomáše', 'Brno', 49.1986, 16.6072, 0, '49-16', 'https://www.opatbrno.cz'],
  ['7', 'kaple sv. Anny', 'Praha 1', 50.088, 14.42, 0, '50-14'],
]
const SHARD_50_14 = {
  '1': {
    u: '2026-06-01',
    p: 'Akademická farnost Praha',
    pa: 'Křižovnické nám. 4, Praha 1',
    c: [
      ['www', 'https://www.farnostsalvator.cz'],
      ['phone', '222 221 339'],
    ],
    s: [
      ['5', '18:00', 'česky', 0, 'mše sv.', ''],
      ['7', '14:00', 'česky', 0, '', ''], // registry rows often omit the type
      ['7', '20:00', 'česky', 0, 'mše sv.', 'studentská'],
    ],
    x: [
      ['2026-07-05', '15:00', 'česky', 0, 'pobožnost', 'první neděle'],
      ['2026-01-06', '18:00', 'česky', 0, 'mše sv.', 'Tři králové'], // past → hidden
    ],
  },
  '2': {
    u: '2016-09-06', // decade-stale — drives the verify-before-you-go warnings
    p: '',
    pa: '',
    c: [],
    s: [
      ['5', '19:00', 'česky', 0, 'růženec', ''],
      ['2', '06:30', 'česky', 0, 'rorátní mše sv.', 'v adventu'], // roráty (the Advent pill)
      ['5', '19:30', 'Latine', 0, 'mše sv.', 'tridentská, kromě 24. 7. 2026'], // a dated exclusion (data/corrections.mjs)
      // the registry lists the same Sunday slot twice (real pattern: seasonal variants)
      ['7', '10:00', 'česky', 0, 'mše sv.', ''],
      ['7', '10:00', 'česky', 0, 'mše sv.', 'varianta'],
    ],
  },
  '7': {
    u: '2026-06-01',
    p: '',
    pa: '',
    c: [],
    s: [
      ['5', '20:00', 'česky', 0, 'mše sv.', 'kromě července a srpna'], // provably not in July
      ['5', '21:00', 'česky', 0, 'mše sv.', 'nepravidelně, dle ohlášení'], // unverifiable → loud note
    ],
    r: [['2026-12-04', '20:00', 'roráty']], // a parish notice calls this Friday Mass roráty
  },
}
const SHARD_49_16 = {
  // decade-stale + a known parish web — drives the stale-warning parish link test
  '3': { u: '2016-01-01', p: '', pa: '', c: [], s: [['7', '09:00', 'česky', 0, 'mše sv.', '']] },
}

function stubFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: RequestInfo | URL) => {
      const path = String(url)
      const body = path.endsWith('/data/churches.json')
        ? INDEX
        : path.endsWith('/data/version.json')
          ? { generated: '2026-07-03', churches: INDEX.length }
          : path.endsWith('/data/services/50-14.json')
            ? SHARD_50_14
            : path.endsWith('/data/services/49-16.json')
              ? SHARD_49_16
              : path.endsWith('/data/views.json')
                ? VIEWS // the real seasonal-pill data
                : null
      if (!body) return new Response('not found', { status: 404 })
      return new Response(JSON.stringify(body), { status: 200 })
    }),
  )
}

function stubGeolocation(impl: 'granted' | 'denied') {
  const getCurrentPosition = vi.fn(
    (
      ok: (pos: { coords: { latitude: number; longitude: number } }) => void,
      err: (e: unknown) => void,
    ) => {
      if (impl === 'granted') ok({ coords: { latitude: 50.0875, longitude: 14.4213 } })
      else err({ code: 1 })
    },
  )
  Object.defineProperty(navigator, 'geolocation', {
    value: { getCurrentPosition },
    configurable: true,
  })
}

/** Ordo controls live behind the pill row — open the sheet before touching them. */
const openControls = () => fireEvent.click(screen.getByRole('button', { name: /^den:/ }))

beforeEach(() => {
  localStorage.clear() // last-known-origin seeding must not leak across tests
  localStorage.setItem('bohosluzby:introSeen', '1') // these journeys are returning users, not first-run
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true })
  stubFetch()
  // The map is now the default landing view; these journeys exercise the seznam,
  // so start there explicitly. (The map-default is covered by its own tests below.)
  window.history.replaceState(null, '', '/?zobrazeni=seznam')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true }) // reset offline overrides
  clearAggregateCache() // prevent loadedIds leaking across tests
})

describe('Marie finds the nearest mass', () => {
  it('shows a loading state first, with a manual escape hatch', async () => {
    // a geolocation that never answers (permission limbo) — the hatch must not wait for it
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: vi.fn() },
      configurable: true,
    })
    render(<App />)
    expect(screen.getByRole('status')).toHaveTextContent('Hledám bohoslužby poblíž…')
    // the manual path is offered during the wait, not only after a timeout
    fireEvent.click(screen.getByRole('button', { name: 'vybrat obec ručně' }))
    expect(await screen.findByText('Bez přístupu k poloze')).toBeInTheDocument()
  })

  it('blocked permission: goes straight to the picker instead of waiting', async () => {
    // Permissions API answers "denied" → the geolocation callback is never awaited
    Object.defineProperty(navigator, 'permissions', {
      value: { query: vi.fn(async () => ({ state: 'denied' })) },
      configurable: true,
    })
    const getCurrentPosition = vi.fn() // would hang — must never be called
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
    })
    render(<App />)
    expect(await screen.findByText('Bez přístupu k poloze')).toBeInTheDocument()
    expect(getCurrentPosition).not.toHaveBeenCalled()
    Object.defineProperty(navigator, 'permissions', { value: undefined, configurable: true })
  })

  // iOS answers a coarse fix in ~10–12 s; the 10 s UI deadline used to throw
  // that fix away (12 of 14 native visitors logged geo_deadline, docs/EVOLVE.md).
  const slowFix = (ms: number) =>
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: vi.fn((ok: (p: { coords: { latitude: number; longitude: number } }) => void) => {
          setTimeout(() => ok({ coords: { latitude: 50.0875, longitude: 14.4213 } }), ms)
        }),
      },
      configurable: true,
    })

  it('slow fix: the list appears when the position lands after the deadline', async () => {
    slowFix(12_000)
    render(<App />)
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(await screen.findByText('Bez přístupu k poloze')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(2_000))
    expect(await screen.findByText(/Salvátora/)).toBeInTheDocument()
    expect(screen.queryByText('Bez přístupu k poloze')).toBeNull()
  })

  it('a late fix never overrides a city picked in the meantime', async () => {
    slowFix(12_000)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    await screen.findByText('Bez přístupu k poloze')
    await user.type(screen.getByLabelText('Kostel nebo obec'), 'brno')
    await user.click(await screen.findByRole('option', { name: /^Brno/ }))
    expect(await screen.findByText(/sv\. Tomáše/)).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(5_000)) // the Prague fix lands now
    expect(screen.getByText(/sv\. Tomáše/)).toBeInTheDocument()
    expect(screen.queryByText(/Salvátora/)).toBeNull()
    expect(window.location.pathname).toBe('/mesto/brno/')
  })

  it('without permission: the big cities are one tap away (no typing)', async () => {
    stubGeolocation('denied')
    render(<App />)
    const chips = await screen.findByRole('group', { name: 'Častá města' })
    fireEvent.click(within(chips).getByRole('button', { name: 'Praha' }))
    expect(await screen.findByText(/Salvátora/)).toBeInTheDocument()
    expect(window.location.pathname).toBe('/mesto/praha/')
  })

  // Walk 2026-12-06 (P1, n=4): the web denied screen led with lock-icon settings
  // steps and put the town search under them. Search first; the steps follow.
  it('without permission on the web: the town search comes before the browser-settings steps', async () => {
    stubGeolocation('denied')
    render(<App />)
    const chips = await screen.findByRole('group', { name: 'Častá města' })
    const steps = screen.getByText(/ikonu zámku/)
    expect(chips.compareDocumentPosition(steps) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const search = screen.getByRole('combobox')
    expect(search.compareDocumentPosition(steps) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('Moje kostely: starred churches show their next service above the list, wherever they are', async () => {
    localStorage.setItem('bohosluzby:favorites', JSON.stringify(['3'])) // Brno, 180 km away
    stubGeolocation('granted') // Prague
    render(<App />)
    const mine = await screen.findByRole('region', { name: 'Moje kostely' })
    expect(await within(mine).findByText('kostel sv. Tomáše')).toBeInTheDocument()
    expect(within(mine).getByText('09:00')).toBeInTheDocument()
    expect(within(mine).getByText(/neděle/)).toBeInTheDocument()
    // the nearby list is unchanged underneath
    expect(seznam().getByText(/Salvátora/)).toBeInTheDocument()
  })

  it('Moje kostely: swipe a saved church left to reveal Odebrat; only the tap removes it', async () => {
    localStorage.setItem('bohosluzby:favorites', JSON.stringify(['3']))
    stubGeolocation('granted')
    render(<App />)
    const mine = await screen.findByRole('region', { name: 'Moje kostely' })
    const row = (await within(mine).findByText('kostel sv. Tomáše')).closest('[data-swipe]') as HTMLElement
    expect(row.style.transform).toBe('translateX(0px)')
    // swipe left (Outlook/Mail style): the row slides and reveals the action…
    fireEvent.touchStart(row, { touches: [{ clientX: 300, clientY: 100 }] })
    fireEvent.touchMove(row, { touches: [{ clientX: 180, clientY: 104 }] })
    fireEvent.touchEnd(row, { changedTouches: [{ clientX: 180, clientY: 104 }] })
    expect(row.style.transform).toBe('translateX(-96px)')
    // …but nothing is removed until the action is tapped
    expect(JSON.parse(localStorage.getItem('bohosluzby:favorites') ?? '[]')).toEqual(['3'])
    fireEvent.click(within(mine).getByRole('button', { name: 'Odebrat z Mých kostelů: kostel sv. Tomáše' }))
    expect(screen.queryByRole('region', { name: 'Moje kostely' })).toBeNull()
    expect(JSON.parse(localStorage.getItem('bohosluzby:favorites') ?? '[]')).toEqual([])
  })

  it('no stars, no section', async () => {
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    expect(screen.queryByRole('region', { name: 'Moje kostely' })).toBeNull()
  })

  it('the eve of a solemnity: one quiet line that opens tomorrow', async () => {
    vi.setSystemTime(new Date('2026-12-07T15:00:00Z')) // Mon; 8 Dec is a Tuesday
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    expect(screen.getByText(/Zítra je slavnost Neposkvrněného početí Panny Marie/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'bohoslužby na zítra' }))
    expect(qp('den')).not.toBeNull()
  })

  it('the week before 1 Nov: a "1.–2. 11." pill lists both days, headed by their feasts', async () => {
    vi.setSystemTime(new Date('2026-10-29T10:00:00Z')) // Thu
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)
    const pill = screen.getByRole('button', { name: 'Všech svatých a Vzpomínka na všechny věrné zemřelé', pressed: false })
    expect(pill).toHaveTextContent('1.–2. 11.')
    await user.click(pill)
    expect(qp('den')).toBe('svatky')
    expect(await screen.findByRole('heading', { name: /neděle 1\. 11\. · Slavnost Všech svatých/i })).toBeInTheDocument()
    // a second tap returns to "hned"
    await user.click(screen.getAllByRole('button', { name: 'Všech svatých a Vzpomínka na všechny věrné zemřelé', pressed: true })[0])
    expect(qp('den')).toBeNull()
  })

  // Pavol, 22 Nov 2026: option B — a "roráty" pill in the day row, like the Dušičky one;
  // since 23 Nov the pill is data (public/data/views.json), so this runs on the real entry
  it('in Advent a "roráty" pill lists the coming roráty, notice-confirmed ones too', async () => {
    vi.setSystemTime(new Date('2026-12-01T05:00:00Z')) // Tue 6:00 Prague
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)
    const pill = screen.getByRole('button', { name: 'Roráty v příštích sedmi dnech', pressed: false })
    expect(pill).toHaveTextContent('roráty')
    await user.click(pill)
    expect(qp('den')).toBe('roraty')
    expect(await screen.findByText(/sv\. Havla/)).toBeInTheDocument() // registry: út 6:30 rorátní, v adventu
    expect(screen.getByText(/sv\. Anny/)).toBeInTheDocument() // pá 4. 12. 20:00, confirmed by a notice
    expect(screen.queryByText(/Salvátora/)).toBeNull() // ordinary Masses drop out
    await user.click(screen.getByRole('button', { name: 'Roráty v příštích sedmi dnech', pressed: true }))
    expect(qp('den')).toBeNull()
  })

  // Pavol, 4 Dec 2026: "add roráty to the map" — the pill stays in the row in map view
  it('the roráty pill is in the row in map view too, and turns on there', async () => {
    vi.setSystemTime(new Date('2026-12-01T05:00:00Z'))
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)
    await user.click(screen.getByRole('button', { name: 'mapa' }))
    const pill = await screen.findByRole('button', { name: 'Roráty v příštích sedmi dnech', pressed: false })
    await user.click(pill)
    expect(qp('den')).toBe('roraty')
    expect(screen.getByRole('button', { name: 'Roráty v příštích sedmi dnech', pressed: true })).toBeInTheDocument()
  })

  it('before Advent there is no roráty pill', async () => {
    vi.setSystemTime(new Date('2026-11-20T10:00:00Z'))
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    expect(screen.queryByRole('button', { name: 'Roráty v příštích sedmi dnech' })).toBeNull()
  })

  it('outside that week there is no feast pill', async () => {
    vi.setSystemTime(new Date('2026-10-20T10:00:00Z'))
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    expect(screen.queryByRole('button', { name: 'Všech svatých a Vzpomínka na všechny věrné zemřelé' })).toBeNull()
  })

  it('footer shows how fresh the registry data is', async () => {
    stubGeolocation('granted')
    render(<App />)
    expect(await screen.findByText(/aktuální k 3\. 7\. 2026/)).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toHaveTextContent('liturgické mezidobí · Data: rejstřík bohosluzby.cirkev.cz')
  })

  it('footer links the privacy policy (Google Play wants it reachable inside the app)', async () => {
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/aktuální k 3\. 7\. 2026/)
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Soukromí' })).toHaveAttribute('href', 'https://bohosluzby.dravec.org/privacy/')
  })

  it('landing view: the map is the default when online (times ON the map, no tap)', async () => {
    stubGeolocation('granted')
    window.history.replaceState(null, '', '/') // no ?zobrazeni → the default decides
    render(<App />)
    // the toggle reflects the active view; map is pressed, and the seznam list
    // is not rendered (assert the toggle, not leaflet internals)
    const mapa = await screen.findByRole('button', { name: 'mapa' })
    expect(mapa).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByTestId('seznam')).not.toBeInTheDocument()
  })

  it('seznam · mapa sits in a bottom bar that owns the safe area, below the map (home-indicator swipe never pans it)', async () => {
    stubGeolocation('granted')
    window.history.replaceState(null, '', '/')
    render(<App />)
    await screen.findByRole('button', { name: 'mapa' })
    const bar = screen.getByTestId('view-bar')
    expect(bar.className).toMatch(/pb-\[env\(safe-area-inset-bottom\)\]/)
    expect(bar).toContainElement(screen.getByRole('button', { name: 'mapa' }))
    expect(screen.getByTestId('map-column')).not.toContainElement(bar)
    // the column's last child: nothing below it in map mode
    expect(bar.nextElementSibling).toBeNull()
  })

  it('the intro guide is re-openable from the masthead in the default map view', async () => {
    // regression: the footer "nápověda" link is hidden in map mode (the default),
    // so a returning user had no way back into the guide. The masthead help
    // control must reach it regardless of view.
    stubGeolocation('granted')
    window.history.replaceState(null, '', '/') // map default
    render(<App />)
    const mapa = await screen.findByRole('button', { name: 'mapa' })
    expect(mapa).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // the footer (with its own help link) is not rendered in map mode…
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument()
    // …but the masthead help control is, and it opens the guide
    fireEvent.click(screen.getByRole('button', { name: 'nápověda' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('landing view: falls back to the seznam when offline (the map needs a connection)', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    stubGeolocation('granted')
    window.history.replaceState(null, '', '/') // no ?zobrazeni → offline default = seznam
    render(<App />)
    expect(await screen.findByTestId('seznam')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'seznam' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('with location: lists nearby services soonest-first with time-until and distance', async () => {
    stubGeolocation('granted')
    render(<App />)
    expect(await screen.findByText('kostel Nejsvětějšího Salvátora')).toBeInTheDocument()

    // 18:00 mass (in 1 h) ranks above the 19:30 Latin mass
    const names = screen.getAllByText(/kostel/).map((el) => el.textContent)
    expect(names[0]).toContain('Salvátora')
    // fake clock ticks with real time → "za 1 h" can slip to "za 59 min" on slow CI
    expect(screen.getByText(/^za (1 h|59 min)$/)).toBeInTheDocument()
    expect(screen.getAllByText(/dnes/).length).toBeGreaterThan(0)
    // language chip only for the non-Czech service, normalized to Czech lowercase
    openControls()
    expect(seznam().getByText('latinsky')).toBeInTheDocument()
    expect(screen.queryByText('Latine')).not.toBeInTheDocument()
    // a dated exclusion is noise on a day the Mass does take place: the row keeps
    // the rest of its note ("tridentská"), the weekly ordo keeps the whole note
    expect(seznam().getByText(/tridentská/)).toBeInTheDocument()
    expect(seznam().queryByText(/kromě 24\. 7\. 2026/)).not.toBeInTheDocument()
    // barrier-free icon from the index (aria-labelled, inline — row height unchanged)
    expect(screen.getAllByRole('img', { name: 'bezbariérový přístup' }).length).toBeGreaterThan(0)
    // Brno (>30 km) is not in the list
    expect(screen.queryByText(/sv\. Tomáše/)).not.toBeInTheDocument()

    // verify-without-detail: every row gets a trasa button (nav chooser),
    // parish web when known — prominent CTAs under the countdown
    const trasy = screen.getAllByRole('button', { name: /^trasa:/ })
    expect(trasy.length).toBeGreaterThan(1)
    expect(screen.getByRole('link', { name: /^web:/ })).toHaveAttribute(
      'href',
      'https://www.farnostsalvator.cz',
    )
    // tapping trasa opens the chooser with all three navigation apps
    const user2 = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await user2.click(trasy[0])
    expect(screen.getByRole('link', { name: 'Apple Maps' })).toHaveAttribute(
      'href',
      expect.stringContaining('maps.apple.com'),
    )
    expect(screen.getByRole('link', { name: 'Google Maps' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Mapy.cz' })).toHaveAttribute(
      'href',
      expect.stringContaining('mapy.cz'),
    )
    await user2.click(screen.getByRole('button', { name: 'zavřít' }))
  })

  it('without permission: explains and offers the unified search fallback', async () => {
    stubGeolocation('denied')
    render(<App />)
    expect(await screen.findByText('Bez přístupu k poloze')).toBeInTheDocument()

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    // diacritics-insensitive: "brno" (lowercase, no diacritics) finds Brno
    await user.type(screen.getByLabelText('Kostel nebo obec'), 'brno')
    await user.click(await screen.findByRole('option', { name: /^Brno/ }))

    expect(await screen.findByText(/sv\. Tomáše/)).toBeInTheDocument()
    // the list header names the chosen city
    expect(screen.getByRole('button', { name: 'změnit' })).toBeInTheDocument()
  })

  it('"moje poloha": after a city pick, clears the override and returns to geolocation', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)

    await user.click(screen.getByRole('button', { name: 'změnit' }))
    await user.type(screen.getByLabelText('Kostel nebo obec'), 'brno')
    await user.click(await screen.findByRole('option', { name: /^Brno/ }))
    expect(await screen.findByText(/sv\. Tomáše/)).toBeInTheDocument()
    // the pick is saved as the last-position override…
    expect(JSON.parse(localStorage.getItem('bohosluzby:lastOrigin')!)).toMatchObject({
      label: 'Brno',
    })

    // …and "moje poloha" is the way back: re-runs geolocation, drops the override
    expect(window.location.pathname).toBe('/mesto/brno/') // the pick was history-pushed
    await user.click(screen.getByRole('button', { name: 'moje poloha' }))
    expect(window.location.pathname).toBe('/') // "/" = my location
    expect(await screen.findByText(/Salvátora/)).toBeInTheDocument()
    expect(screen.getByText(/podle vaší polohy/)).toBeInTheDocument()
    // with a live geolocation origin the affordance is gone
    expect(screen.queryByRole('button', { name: 'moje poloha' })).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('bohosluzby:lastOrigin')!).label).toBeUndefined()
  })

  it('URL routing: ?den=nedele bookmark restores the Sunday ordo; day picks write the URL', async () => {
    stubGeolocation('granted')
    window.history.pushState(null, '', '/?zobrazeni=seznam&den=nedele')
    render(<App />)
    // NOW is Friday 3 Jul → "neděle" is Sunday 5 Jul, restored from the URL
    expect(await screen.findByText('neděle 5. 7.')).toBeInTheDocument()
    openControls()
    expect(screen.getByRole('button', { name: /^neděle/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText(/^za \d/)).not.toBeInTheDocument() // planning view, no countdowns

    // switching the day rewrites the query param (replace — no history spam).
    // Assert the den param specifically (the URL also carries ?zobrazeni=seznam).
    const den = () => new URLSearchParams(window.location.search).get('den')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await user.click(screen.getByRole('button', { name: 'zítra' }))
    expect(den()).toBe('zitra')
    await user.click(screen.getByRole('button', { name: 'hned' }))
    expect(den()).toBeNull() // "hned" clears the day param
    expect(await screen.findByText(/^za (1 h|59 min)$/)).toBeInTheDocument()
  })

  it('URL routing: opening a detail keeps ?den, zpět restores the day view', async () => {
    stubGeolocation('granted')
    window.history.pushState(null, '', '/?zobrazeni=seznam&den=nedele')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText('neděle 5. 7.')

    await user.click(screen.getAllByText('kostel Nejsvětějšího Salvátora')[0]) // two Sunday masses
    expect(window.location.pathname).toBe('/kostel/1/')
    expect(new URLSearchParams(window.location.search).get('den')).toBe('nedele') // ?den survives the nav
    await user.click(await screen.findByRole('button', { name: '‹ zpět na seznam' }))
    expect(window.location.pathname).toBe('/')
    expect(new URLSearchParams(window.location.search).get('den')).toBe('nedele')
    expect(await screen.findByText('neděle 5. 7.')).toBeInTheDocument()
  })

  it('unified search: finds a specific church by name and opens its detail (keyboard)', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)

    // "změnit" opens the search without destroying the origin
    await user.click(screen.getByRole('button', { name: 'změnit' }))
    const input = screen.getByLabelText('Kostel nebo obec')
    await user.type(input, 'havla') // diacritics-insensitive church-name match
    expect(await screen.findByRole('option', { name: /sv\. Havla/ })).toBeInTheDocument()
    await user.keyboard('{Enter}') // top result via keyboard
    expect(window.location.pathname).toBe('/kostel/2/')
    expect(await screen.findByRole('heading', { name: 'kostel sv. Havla' })).toBeInTheDocument()
  })

  it('search panel: zpět (and Escape) return to the list with the origin intact', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)

    await user.click(screen.getByRole('button', { name: 'změnit' }))
    expect(screen.queryByText(/Salvátora/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '‹ zpět na seznam' }))
    // the list is back instantly — no new geolocation prompt, same origin
    expect(await screen.findByText(/Salvátora/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'změnit' }))
    await user.keyboard('{Escape}')
    expect(await screen.findByText(/Salvátora/)).toBeInTheDocument()
  })

  it('opens a church detail: full weekly ordo, extras, parish, freshness', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)

    await user.click(await screen.findByText('kostel Nejsvětějšího Salvátora'))
    expect(window.location.pathname).toBe('/kostel/1/')

    // weekly schedule grouped by day, Sunday first (printed-ordo order)
    const ordo = await screen.findByLabelText('Pořad bohoslužeb')
    expect(ordo).toHaveTextContent('neděle')
    expect(ordo).toHaveTextContent('pátek')
    const dayHeads = within(ordo).getAllByRole('heading', { level: 4 })
    expect(dayHeads.map((h) => h.textContent)).toEqual(['neděle', 'pátek'])
    // Sunday's two masses sorted by time
    expect(ordo).toHaveTextContent(/14:00.*20:00/s)
    expect(within(ordo).getByText(/studentská/)).toBeInTheDocument()

    // one-off services in their own rubric section; past one-offs hidden
    const extra = screen.getByLabelText('Mimořádné bohoslužby')
    expect(extra).toHaveTextContent('5. 7. 2026')
    expect(extra).toHaveTextContent('pobožnost')
    expect(extra).not.toHaveTextContent('Tři králové')

    // parish + contacts
    const parish = screen.getByLabelText('Farnost')
    expect(parish).toHaveTextContent('Akademická farnost Praha')
    expect(parish).toHaveTextContent('Křižovnické nám. 4, Praha 1')
    expect(within(parish).getByRole('link', { name: 'farnostsalvator.cz' })).toHaveAttribute(
      'href',
      'https://www.farnostsalvator.cz?utm_source=bohosluzby.dravec.org&utm_medium=referral&utm_campaign=detail',
    )
    expect(within(parish).getByRole('link', { name: '222 221 339' })).toHaveAttribute(
      'href',
      'tel:+420222221339',
    )

    // one way to the map: trasa (its sheet lists the map apps) — no separate "mapa"
    expect(screen.queryByRole('link', { name: 'mapa' })).toBeNull()
    expect(screen.getByRole('button', { name: 'trasa' })).toBeInTheDocument()
    // data freshness (honest about staleness)
    expect(screen.getByText(/naposledy ověřeno 1\. 6\. 2026/)).toBeInTheDocument()

    // "trasa" opens the nav-app chooser (geo: was Android-only and dead on iOS)
    await user.click(screen.getByRole('button', { name: 'trasa' }))
    expect(screen.getByRole('link', { name: 'Apple Maps' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'zavřít' }))

    // back returns to the list
    await user.click(screen.getByRole('button', { name: '‹ zpět na seznam' }))
    expect(await screen.findByText('kostel sv. Havla')).toBeInTheDocument()
  })

  it('renders a church detail from a direct URL (share link)', async () => {
    stubGeolocation('denied')
    window.history.pushState(null, '', '/kostel/2/')
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'kostel sv. Havla' })).toBeInTheDocument()
    expect(await screen.findByText('19:30')).toBeInTheDocument()
    expect(screen.getByText('latinsky')).toBeInTheDocument()
    // 2016 entry → loud verify-before-you-go warning ABOVE the schedule, not
    // just the footnote (a real user walked to a mass that wasn't held)
    expect(
      screen.getByText(/Rozpis byl naposledy ověřen 6\. 9\. 2016 — před cestou/),
    ).toBeInTheDocument()
  })

  // Telemetry 2026-12-06: 5 of 11 real geo_denied visitors had just opened a shared
  // church link. A church page needs no location — ask only once they go to the list.
  it('a church link opened cold asks for no location until the reader goes to the list', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    window.history.pushState(null, '', '/kostel/2/')
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'kostel sv. Havla' })).toBeInTheDocument()
    expect(navigator.geolocation.getCurrentPosition).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '‹ zpět na seznam' }))
    await waitFor(() => expect(navigator.geolocation.getCurrentPosition).toHaveBeenCalledTimes(1))
  })

  it('parish web is a prominent affordance near the top of the detail', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await user.click(await screen.findByText('kostel Nejsvětějšího Salvátora'))
    // church 1 is fresh (no stale note) → exactly one clear "Web farnosti →" link
    const web = screen.getByRole('link', { name: 'Web farnosti' })
    // detail parish-web links carry our referral UTM (list rows deliberately do not)
    expect(web).toHaveAttribute(
      'href',
      'https://www.farnostsalvator.cz?utm_source=bohosluzby.dravec.org&utm_medium=referral&utm_campaign=detail',
    )
    expect(web).toHaveAttribute('target', '_blank')
  })

  it('stale warning links the parish website when known', async () => {
    stubGeolocation('denied')
    window.history.pushState(null, '', '/kostel/3/')
    render(<App />)
    // Brno church 3 is decade-stale AND has a known web → the verify-before-you-go
    // warning carries a parish-web link right in the sentence
    const warn = await screen.findByText(/Rozpis byl naposledy ověřen 1\. 1\. 2016 — před cestou/)
    const link = within(warn).getByRole('link', { name: /Web farnosti/ })
    expect(link).toHaveAttribute(
      'href',
      'https://www.opatbrno.cz?utm_source=bohosluzby.dravec.org&utm_medium=referral&utm_campaign=detail',
    )
  })

  it('edge swipe from the left goes back; a mid-screen drag does not', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await user.click(await screen.findByText('kostel Nejsvětějšího Salvátora'))
    const article = await screen.findByRole('article')

    // a drag NOT anchored at the left edge is ignored (normal content pan)
    fireEvent.touchStart(article, { touches: [{ clientX: 200, clientY: 120 }] })
    fireEvent.touchMove(article, { touches: [{ clientX: 300, clientY: 122 }] })
    fireEvent.touchEnd(article)
    expect(window.location.pathname).toBe('/kostel/1/')

    // an edge-anchored, horizontal-dominant rightward drag navigates back
    fireEvent.touchStart(article, { touches: [{ clientX: 10, clientY: 120 }] })
    fireEvent.touchMove(article, { touches: [{ clientX: 90, clientY: 128 }] })
    fireEvent.touchEnd(article)
    expect(await screen.findByText('kostel sv. Havla')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
  })

  it('list rows carry a quiet witness mark only where testimony is corroborated', async () => {
    // Three distinct devices are required to reach CORROBORATION_MIN=3.
    localStorage.setItem(
      'bohosluzby:massFeedback',
      JSON.stringify([
        { churchId: '1', massKey: 'm1', deviceId: 'd1', chips: ['krasny_zpev'] },
        { churchId: '1', massKey: 'm1', deviceId: 'd2', chips: ['krasny_zpev'] },
        { churchId: '1', massKey: 'm1', deviceId: 'd3', chips: ['krasny_zpev'] },
      ]),
    )
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText('kostel Nejsvětějšího Salvátora')
    // the mark lands once the aggregates fold in from the localStorage mirror
    await seznam().findByRole('img', { name: 'svědectví poutníků' })
    const salvator = seznam().getAllByText('kostel Nejsvětějšího Salvátora')[0].closest('li')!
    expect(within(salvator).getByRole('img', { name: 'svědectví poutníků' })).toBeInTheDocument()
    const havla = seznam().getByText('kostel sv. Havla').closest('li')!
    expect(within(havla).queryByRole('img', { name: 'svědectví poutníků' })).not.toBeInTheDocument()
  })

  it('season advisory banner shows over the list (NOW is July → summer)', async () => {
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    // one actionable banner replaced the per-row "ověřeno <year>" markers
    expect(
      screen.getByText(/O letních prázdninách se časy bohoslužeb často mění/),
    ).toBeInTheDocument()
    expect(screen.queryByText(/ověřeno 2016/)).not.toBeInTheDocument()
  })

  it('unknown church id explains itself', async () => {
    stubGeolocation('denied')
    window.history.pushState(null, '', '/kostel/nope/')
    render(<App />)
    expect(await screen.findByText('Kostel nenalezen')).toBeInTheDocument()
  })

  it('detail: "do kalendáře" downloads a weekly VEVENT; "sdílet" copies the link', async () => {
    stubGeolocation('denied')
    window.history.pushState(null, '', '/kostel/1/')
    // jsdom ships a real navigator.clipboard; spy on it rather than replace it
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:ics')
    const revokeObjectURL = vi.fn()
    Object.assign(URL, { createObjectURL, revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(<App />)
      // M1: tap the first service row, its verbs unfold under it
      const schedule = await screen.findByRole('region', { name: 'Pořad bohoslužeb' })
      await user.click(within(schedule).getAllByRole('button', { expanded: false })[0])
      await user.click(within(schedule).getByRole('button', { name: 'do kalendáře' }))
      expect(click).toHaveBeenCalled()
      const blob = createObjectURL.mock.calls[0]![0]
      const ics = await blob.text()
      expect(ics).toContain('RRULE:FREQ=WEEKLY')
      expect(ics).toContain('DTSTART;TZID=Europe/Prague:')

      await user.click(screen.getByRole('button', { name: 'sdílet' }))
      expect(writeText).toHaveBeenCalledWith('https://bohosluzby.dravec.org/kostel/1/') // public URL, never the app origin
      expect(await screen.findByText('odkaz zkopírován ✓')).toBeInTheDocument()
    } finally {
      click.mockRestore()
      writeText.mockRestore()
    }
  })

  it('"✕" clears filters, kdy and day in one tap', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)
    // no reset pill on a clean page
    expect(screen.queryByRole('button', { name: 'zrušit vše' })).not.toBeInTheDocument()

    openControls()
    await user.click(screen.getByRole('button', { name: 'jen mše svaté' }))
    await user.click(screen.getByRole('button', { name: 'zítra' }))
    expect(screen.getByRole('button', { name: /^den: zítra/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'zrušit vše' }))
    expect(screen.getByRole('button', { name: /^den: hned/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'co: filtry' })).toBeInTheDocument()
    expect(window.location.search).not.toContain('den=')
  })

  it('hned: a church shows its Mass, not its earlier rosary; "jen mše svaté" keeps that row', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    // Havel today: 19:00 rosary, 19:30 Mass — the row is the Mass
    expect(await screen.findByText(/sv\. Havla/)).toBeInTheDocument()
    expect(seznam().getByText('19:30')).toBeInTheDocument()
    expect(screen.queryByText(/růženec/)).not.toBeInTheDocument()

    openControls()
    await user.click(screen.getByRole('button', { name: 'jen mše svaté' }))
    expect(seznam().getByText('19:30')).toBeInTheDocument()
    expect(screen.getByText(/sv\. Havla/)).toBeInTheDocument()
  })

  it('filters: language + barrier-free narrow the list; persisted in localStorage', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { unmount } = render(<App />)
    await screen.findByText(/Salvátora/)

    openControls()
    await user.selectOptions(screen.getByLabelText('Jazyk bohoslužby'), 'latinsky')
    expect(screen.queryByText(/Salvátora/)).not.toBeInTheDocument()
    expect(screen.getByText(/sv\. Havla/)).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Jazyk bohoslužby'), '')
    await user.click(screen.getByRole('button', { name: 'bezbariérové' }))
    expect(screen.getByText(/Salvátora/)).toBeInTheDocument()
    expect(screen.queryByText(/sv\. Havla/)).not.toBeInTheDocument()

    // persisted: a fresh mount starts with the same filter
    expect(JSON.parse(localStorage.getItem('bohosluzby:filters')!)).toMatchObject({
      value: { barrierFree: true },
    })
    unmount()
    render(<App />)
    await screen.findByText(/Salvátora/)
    expect(screen.queryByText(/sv\. Havla/)).not.toBeInTheDocument()
  })

  it('filters: a sticky value older than 12h is treated as absent', async () => {
    localStorage.setItem(
      'bohosluzby:filters',
      JSON.stringify({ savedAt: NOW.getTime() - 12 * 60 * 60 * 1000 - 1, value: { barrierFree: true } }),
    )
    stubGeolocation('granted')
    render(<App />)
    // stale filter ignored → both churches show, not just the barrier-free one
    expect(await screen.findByText(/Salvátora/)).toBeInTheDocument()
    expect(screen.getByText(/sv\. Havla/)).toBeInTheDocument()
  })

  it('filters: an over-narrow filter explains itself and offers a reset', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)

    openControls()
    await user.click(screen.getByRole('button', { name: 'řeckokatolické' })) // none nearby
    expect(screen.getByText(/neodpovídá žádná bohoslužba/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Zrušit filtry' }))
    expect(await screen.findByText(/Salvátora/)).toBeInTheDocument()
  })

  it('kdy filter: bands write ?cas=, fall back to the next matching service, compose with ?den', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)

    // večer: Salvátor's 18:00 stays
    openControls()
    await user.click(screen.getByRole('button', { name: 'večer' }))
    expect(qp('cas')).toBe('vecer')
    expect(seznam().getByText('18:00')).toBeInTheDocument()

    // dopoledne is over on a Friday 17:00: the chip is muted and picking it
    // jumps honestly to zítra (URL + day chip follow) — never a lying "hned"
    const dopoledne = screen.getByRole('button', { name: 'dopoledne' })
    expect(dopoledne).toHaveClass('opacity-40')
    expect(dopoledne).toHaveAttribute('title', 'dnes už proběhlo — přepne na zítra')
    await user.click(dopoledne)
    expect(qp('cas')).toBe('dopoledne')
    expect(qp('den')).toBe('zitra')
    expect(screen.getByRole('button', { name: 'zítra' })).toHaveAttribute('aria-pressed', 'true')
    // Saturday has no 10–13 service nearby → an honest, explained empty state
    expect(screen.getByText(/neodpovídá žádná bohoslužba/)).toBeInTheDocument()

    // sticky like the other filters
    expect(JSON.parse(localStorage.getItem('bohosluzby:cas')!)).toMatchObject({ value: 'dopoledne' })

    // composes with the day: v neděli kolem 9:00 → only Havel's 10:00 (±90 min)
    await user.click(screen.getByRole('button', { name: /^neděle/ }))
    fireEvent.change(screen.getByLabelText('Kolem času'), { target: { value: '09:00' } })
    expect(qp('cas')).toBe('09:00')
    expect(qp('den')).toBe('nedele')
    expect(seznam().getAllByText('10:00').length).toBeGreaterThan(0)
    expect(seznam().queryByText('14:00')).not.toBeInTheDocument() // Salvátor Sunday, outside ±90

    // toggle off clears the param and the sticky value
    await user.click(screen.getByRole('button', { name: 'hned' }))
    fireEvent.change(screen.getByLabelText('Kolem času'), { target: { value: '' } })
    expect(qp('cas')).toBeNull()
    expect(qp('den')).toBeNull()
    expect(localStorage.getItem('bohosluzby:cas')).toBeNull()
  })

  it('kdy filter: a sticky cas older than 12h is not re-applied on a fresh visit', async () => {
    localStorage.setItem(
      'bohosluzby:cas',
      JSON.stringify({ savedAt: NOW.getTime() - 12 * 60 * 60 * 1000 - 1, value: 'vecer' }),
    )
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    // stale "večer" not re-applied → no ?cas= param, "hned" stays the active chip
    expect(qp('cas')).toBeNull()
    openControls()
    expect(screen.getByRole('button', { name: 'hned' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('day picker: "neděle" shows the full Sunday ordo without countdowns', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)

    // now = Friday → the picker offers hned · dnes · zítra · neděle · po …
    openControls()
    await user.click(screen.getByRole('button', { name: /^neděle/ }))

    // Salvátor's two Sunday masses, chronological, grouped under one day rubric
    expect(screen.getByText('neděle 5. 7.')).toBeInTheDocument()
    expect(seznam().getByText('14:00')).toBeInTheDocument()
    expect(seznam().getByText('20:00')).toBeInTheDocument()
    // the Sunday one-off pobožnost appears in its day
    expect(screen.getByText(/pobožnost/)).toBeInTheDocument()
    // Friday's services are not in the Sunday ordo
    expect(screen.queryByText(/růženec/)).not.toBeInTheDocument()
    // planning view: no "za X min" countdowns
    expect(screen.queryByText(/^za \d/)).not.toBeInTheDocument()

    // back to "hned" — the soonest-now ranking returns
    await user.click(screen.getByRole('button', { name: 'hned' }))
    expect(await screen.findByText(/^za (1 h|59 min)$/)).toBeInTheDocument()
  })

  it('rows with an empty service type render no dangling separator', async () => {
    // registry rows often omit the type — "Olomouc · 200 m · " looked broken
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)
    openControls()
    await user.click(screen.getByRole('button', { name: /^neděle/ })) // 14:00 has no type
    expect(seznam().getByText('14:00')).toBeInTheDocument()
    const metas = document.querySelectorAll('ol .group p.text-sm')
    expect(metas.length).toBeGreaterThan(0)
    for (const m of metas) expect(m.textContent).not.toMatch(/·\s*$/)
  })

  it('a row note stays on the meta line: no paragraph inside a paragraph (the browser splits it onto new lines)', async () => {
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    const note = screen.getByText(/nepravidelně, dle ohlášení/)
    expect(note.tagName).toBe('SPAN')
    expect(note.closest('p')?.textContent).toMatch(/·\s*nepravidelně, dle ohlášení/)
    expect(document.querySelector('ol .group p p')).toBeNull()
  })

  it('row verbs are quiet icons with full names: no boxed labels squeezing the church name (Pavol, 23 Nov 2026)', async () => {
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    const route = seznam().getAllByRole('button', { name: /^trasa: / })[0]
    expect(route.textContent?.trim()).toBe('')
    expect(route.className).toMatch(/\bh-11\b/)
    expect(route.className).toMatch(/\bw-11\b/)
    const web = seznam().getAllByRole('link', { name: /^web: / })[0]
    expect(web.textContent?.trim()).toBe('')
    expect(seznam().queryByText(/^trasa$/i)).toBeNull()
  })

  it("signature (Pavol, 24 Nov 2026): the masthead carries the arch mark and the day's stained glass, no ribbon", async () => {
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    const header = document.querySelector('header')!
    // 3 Jul 2026: ordinary time, green glass; the day's date seeds the window
    const glass = header.querySelector('[data-glass]')!
    expect(glass.getAttribute('data-glass')).toBe('green')
    expect(glass.getAttribute('data-seed')).toBe('20260703')
    expect(glass).toHaveAttribute('aria-hidden', 'true')
    expect(header.className).not.toMatch(/border-b-2/)
    // the logo (the app icon's arch) stands before the wordmark, decorative for screen readers
    const mark = header.querySelector('h1 [data-mark]')!
    expect(mark).toHaveAttribute('aria-hidden', 'true')
    expect(header.querySelector('h1')!.textContent).toBe('Kam na mši')
    // "a bookmark coming out of the stained glass doesn't make sense" (24 Nov): no ribbon
    expect(document.querySelector('[data-ribbon]')).toBeNull()
  })

  it('feasts: Sunday 5 Jul (Cyril a Metoděj) is highlighted in the picker and named in the header', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)

    // picker chip carries the feast (tooltip + accessible name + gold tint)
    openControls()
    const sunday = screen.getByRole('button', { name: /neděle — sv\. Cyrila a Metoděje/ })
    expect(sunday).toHaveAttribute('title', 'sv. Cyrila a Metoděje')
    expect(sunday.style.color).toBe('var(--color-season-gold)')

    // no feast line while an ordinary day is selected (today is 3 Jul)
    expect(screen.queryByText('sv. Cyrila a Metoděje')).not.toBeInTheDocument()
    await user.click(sunday)
    expect(screen.getByText('sv. Cyrila a Metoděje')).toBeInTheDocument()
  })

  it('notes: July exceptions exclude the service; unverifiable notes stay and print loud', async () => {
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)

    // kaple sv. Anny: 20:00 "kromě července a srpna" must NOT appear on 3 July…
    expect(seznam().queryByText('20:00')).not.toBeInTheDocument()
    // …its 21:00 with an unparseable conditional note appears, note set as warning rubric
    expect(seznam().getByText('21:00')).toBeInTheDocument()
    const note = screen.getByText(/nepravidelně, dle ohlášení/)
    expect(note).toHaveClass('text-rubric')
    // parsed/descriptive notes stay quiet (Salvátor's Sunday studentská in the ordo)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    openControls()
    await user.click(screen.getByRole('button', { name: /^neděle/ }))
    expect(screen.getByText(/studentská/)).not.toHaveClass('text-rubric')
  })

  it('tapping a list row opens the church with that day’s services under the title, the tapped one bold', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    const name = await screen.findByText(/Salvátora/)
    const row = name.closest('li')!
    const time = within(row).getAllByText(/^\d{2}:\d{2}$/)[0].textContent!
    await user.click(name)
    const line = await screen.findByTestId('day-line')
    const bold = line.querySelector('.font-semibold')
    expect(bold?.textContent).toContain(time)
  })

  it('detail: a provably-paused service row is muted with "nyní se nekoná"', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)

    await user.click(screen.getByText(/kaple sv\. Anny/))
    // Friday 20:00 "kromě července a srpna" on 3 July: every occurrence in the
    // next five weeks is excluded → the row is visibly paused, reason attached
    const paused = screen.getByText('20:00').closest('div[data-paused]')
    expect(paused).not.toBeNull()
    // clearly skippable (Pavol 2026-10-16): faded hard, time struck through
    expect(paused).toHaveClass('opacity-45')
    expect(screen.getByText('20:00')).toHaveClass('line-through')
    expect(screen.getByText(/nyní se nekoná/)).toBeInTheDocument()
    // the unverifiable "dle ohlášení" row prints loud but is NOT muted
    expect(screen.getByText('21:00').closest('div[data-paused]')).toBeNull()
  })

  it('day picker: switching to a day ordo and back to "hned" leaves no phantom rows', async () => {
    // The ordo can contain two rows with the same (church, start) — sv. Havla's
    // duplicated Sunday 10:00. With non-unique React keys the next render left
    // stale rows from the previous view in the list (past masses on "hned").
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)

    openControls()
    await user.click(screen.getByRole('button', { name: /^neděle/ }))
    expect(seznam().getAllByText('10:00')).toHaveLength(2) // both Sunday variants listed

    await user.click(screen.getByRole('button', { name: 'hned' }))
    // "hned" on Friday 17:00: Havel's best is today 19:00 — no Sunday 10:00 row may survive
    expect(seznam().queryByText('10:00')).not.toBeInTheDocument()
    // and the soonest-now list is intact (one row per church, countdown present)
    expect(screen.getByText(/^za (1 h|59 min)$/)).toBeInTheDocument()
  })

  it('falls back to the last known position when geolocation fails', async () => {
    stubGeolocation('denied')
    localStorage.setItem('bohosluzby:lastOrigin', JSON.stringify({ lat: 50.0875, lng: 14.4213 }))
    render(<App />)
    expect(await screen.findByText('kostel Nejsvětějšího Salvátora')).toBeInTheDocument()
    expect(screen.getByText(/poslední známá poloha/)).toBeInTheDocument()
    expect(screen.queryByText('Bez přístupu k poloze')).not.toBeInTheDocument()
  })

  it('remembers a granted position for the next visit', async () => {
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText('kostel Nejsvětějšího Salvátora')
    expect(JSON.parse(localStorage.getItem('bohosluzby:lastOrigin')!)).toMatchObject({
      lat: 50.0875,
      lng: 14.4213,
    })
  })

  it('shows a quiet offline indicator in the footer', async () => {
    stubGeolocation('granted')
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    render(<App />)
    expect(await screen.findByText('offline — zobrazuji uložená data')).toBeInTheDocument()
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
  })

  it('city landing (/mesto/praha/): list from the city centroid, no geolocation prompt', async () => {
    const getCurrentPosition = vi.fn()
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
    })
    window.history.pushState(null, '', '/mesto/praha/?zobrazeni=seznam')
    render(<App />)
    expect(await screen.findByText('kostel Nejsvětějšího Salvátora')).toBeInTheDocument()
    // list header names the city
    expect(screen.getByRole('button', { name: 'změnit' }).parentElement).toHaveTextContent(/^Praha ·/)
    expect(getCurrentPosition).not.toHaveBeenCalled()
    expect(document.title).toContain('Kam na mši')
    expect(document.title).toContain('Praha')
  })

  it('empty area: reports no services within 30 km and keeps the picker', async () => {
    stubGeolocation('granted')
    // middle of nowhere (Šumava)
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: (ok: (p: { coords: { latitude: number; longitude: number } }) => void) =>
          ok({ coords: { latitude: 48.8, longitude: 13.5 } }),
      },
      configurable: true,
    })
    render(<App />)
    expect(await screen.findByText('V okolí nic nenacházím')).toBeInTheDocument()
    expect(screen.getByLabelText('Kostel nebo obec')).toBeInTheDocument()
  })
})

describe('sweep regressions (consolidated 2026-10-17)', () => {
  it('a malformed /kostel/ escape explains itself instead of a white screen', async () => {
    stubGeolocation('denied')
    window.history.pushState(null, '', '/kostel/%E0%A4%A/')
    render(<App />)
    expect(await screen.findByText('Kostel nenalezen')).toBeInTheDocument()
  })

  it('a failed service shard says the list may be incomplete', async () => {
    stubGeolocation('granted')
    const ok = globalThis.fetch
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) =>
        String(url).endsWith('/data/services/50-14.json') ? new Response('', { status: 503 }) : ok(url),
      ),
    )
    render(<App />)
    expect(await screen.findByText('Část dat se nepodařilo načíst — seznam nemusí být úplný.')).toBeInTheDocument()
  })

  it('Moje kostely: a starred church whose shard failed says so, not a bare "—" (sweep F10)', async () => {
    localStorage.setItem('bohosluzby:favorites', JSON.stringify(['3'])) // Brno, shard 49-16
    stubGeolocation('granted')
    const ok = globalThis.fetch
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) =>
        String(url).endsWith('/data/services/49-16.json') ? new Response('', { status: 503 }) : ok(url),
      ),
    )
    render(<App />)
    const mine = await screen.findByRole('region', { name: 'Moje kostely' })
    expect(await within(mine).findByText('Část dat se nepodařilo načíst — seznam nemusí být úplný.')).toBeInTheDocument()
  })

  it('an empty area on an ordo day shows one empty state, not two', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: (ok: (p: { coords: { latitude: number; longitude: number } }) => void) =>
          ok({ coords: { latitude: 48.8, longitude: 13.5 } }), // Šumava
      },
      configurable: true,
    })
    window.history.replaceState(null, '', '/?zobrazeni=seznam&den=nedele')
    render(<App />)
    await screen.findByText('V tento den není v okolí žádná bohoslužba.')
    expect(screen.queryByText('V okolí nic nenacházím')).toBeNull()
  })

  it('back from a church opened in a city list returns to that city', async () => {
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: vi.fn() }, configurable: true })
    window.history.pushState(null, '', '/mesto/praha/?zobrazeni=seznam')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await user.click(await screen.findByText('kostel Nejsvětějšího Salvátora'))
    expect(window.location.pathname).toBe('/kostel/1/')
    await user.click(await screen.findByRole('button', { name: '‹ zpět na seznam' }))
    await vi.waitFor(() => expect(window.location.pathname).toBe('/mesto/praha/'))
    expect(await screen.findByText('kostel Nejsvětějšího Salvátora')).toBeInTheDocument()
  })

  it('back from a cold-opened share link goes home, not out of the app', async () => {
    stubGeolocation('granted')
    window.history.replaceState(null, '', '/kostel/2/')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await user.click(await screen.findByRole('button', { name: '‹ zpět na seznam' }))
    expect(window.location.pathname).toBe('/')
  })

  it('a fix that lands in time never overrides a city picked while waiting', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: vi.fn((ok: (p: { coords: { latitude: number; longitude: number } }) => void) => {
          setTimeout(() => ok({ coords: { latitude: 50.0875, longitude: 14.4213 } }), 8_000) // inside the 10 s deadline
        }),
      },
      configurable: true,
    })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'vybrat obec ručně' }))
    await user.type(await screen.findByLabelText('Kostel nebo obec'), 'brno')
    await user.click(await screen.findByRole('option', { name: /^Brno/ }))
    expect(await screen.findByText(/sv\. Tomáše/)).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(8_000)) // the Prague fix lands now
    expect(screen.getByText(/sv\. Tomáše/)).toBeInTheDocument()
    expect(screen.queryByText(/Salvátora/)).toBeNull()
  })

  it('returning to the app refreshes at once: a Mass that started meanwhile is gone', async () => {
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    expect(seznam().getByText('18:00')).toBeInTheDocument() // Friday 17:00
    vi.setSystemTime(new Date('2026-07-03T16:05:00Z')) // 18:05 Prague, no interval tick yet
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await vi.waitFor(() => expect(seznam().queryByText('18:00')).toBeNull())
  })

  const background = (when: Date) => {
    vi.setSystemTime(when)
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }
  const resume = (when: Date) => {
    vi.setSystemTime(when)
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }

  // a resume re-locates only under an already-granted permission (sweep G3)
  const permission = (state: string) =>
    Object.defineProperty(navigator, 'permissions', {
      value: { query: vi.fn(async () => ({ state })) },
      configurable: true,
    })
  afterEach(() => Object.defineProperty(navigator, 'permissions', { value: undefined, configurable: true }))

  it('resumed hours later without a granted permission: no prompt, the list stays (sweep G3)', async () => {
    stubGeolocation('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    background(new Date('2026-07-03T15:05:00Z'))
    permission('prompt') // iOS "Allow Once" reads as prompt after background
    const getCurrentPosition = vi.fn()
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true })
    resume(new Date('2026-07-03T18:00:00Z'))
    await act(() => vi.advanceTimersByTimeAsync(1_000))
    expect(getCurrentPosition).not.toHaveBeenCalled()
    expect(screen.getByText(/Salvátora/)).toBeInTheDocument()
  })

  it('resumed hours later in another town: lists from the new position (sweep F3)', async () => {
    stubGeolocation('granted')
    permission('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    background(new Date('2026-07-03T15:05:00Z'))
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: (ok: (p: { coords: { latitude: number; longitude: number } }) => void) =>
          ok({ coords: { latitude: 49.1986, longitude: 16.6072 } }), // Brno
      },
      configurable: true,
    })
    resume(new Date('2026-07-03T18:00:00Z'))
    expect(await screen.findByText(/sv\. Tomáše/)).toBeInTheDocument()
    expect(screen.queryByText(/Salvátora/)).toBeNull()
  })

  it('resumed in another town with a slow fix: the late fix still moves the list (sweep G1)', async () => {
    stubGeolocation('granted')
    permission('granted')
    render(<App />)
    await screen.findByText(/Salvátora/)
    background(new Date('2026-07-03T15:05:00Z'))
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: (ok: (p: { coords: { latitude: number; longitude: number } }) => void) =>
          setTimeout(() => ok({ coords: { latitude: 49.1986, longitude: 16.6072 } }), 12_000), // past the 10 s deadline
      },
      configurable: true,
    })
    resume(new Date('2026-07-03T18:00:00Z'))
    await act(() => vi.advanceTimersByTimeAsync(12_000))
    expect(await screen.findByText(/sv\. Tomáše/)).toBeInTheDocument()
    expect(screen.queryByText(/Salvátora/)).toBeNull()
  })

  it('resumed next morning: last night\'s večer and filters are gone (sweep F4)', async () => {
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)
    openControls()
    await user.click(screen.getByRole('button', { name: 'bezbariérové' }))
    await user.click(screen.getByRole('button', { name: 'večer' }))
    expect(qp('cas')).toBe('vecer')
    background(new Date('2026-07-03T19:00:00Z')) // 21:00 Prague
    resume(new Date('2026-07-04T06:00:00Z')) // 08:00 Prague, next day
    await vi.waitFor(() => expect(qp('cas')).toBeNull())
    expect(await screen.findByText(/sv\. Havla/)).toBeInTheDocument() // barrier-free filter expired
  })

  it('filters saved at 22:00 are gone at 07:00 next day even though <12 h elapsed (M1 sameDay)', async () => {
    // saved at 22:00 Prague (2026-07-03T20:00:00Z), resumed at 07:00 Prague
    // (2026-07-04T05:00:00Z) — only 9 h elapsed but it's a different calendar day
    vi.setSystemTime(new Date('2026-07-03T20:00:00Z')) // 22:00 Prague
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)
    openControls()
    await user.click(screen.getByRole('button', { name: 'bezbariérové' }))
    background(new Date('2026-07-03T20:01:00Z'))
    resume(new Date('2026-07-04T05:00:00Z')) // 07:00 Prague, next day, only 9 h later
    await vi.waitFor(() => expect(screen.queryByText(/bezbariérové/)).not.toHaveAttribute('aria-pressed', 'true'))
    expect(await screen.findByText(/sv\. Havla/)).toBeInTheDocument() // barrier-free filter expired
  })

  it('resumed the same evening: a kdy saved >12 h ago drops with the filters (sweep G4)', async () => {
    vi.setSystemTime(new Date('2026-07-03T09:00:00Z')) // 11:00 Prague
    stubGeolocation('granted')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<App />)
    await screen.findByText(/Salvátora/)
    openControls()
    await user.click(screen.getByRole('button', { name: 'večer' }))
    expect(qp('cas')).toBe('vecer')
    background(new Date('2026-07-03T11:00:00Z')) // 13:00 Prague
    resume(new Date('2026-07-03T21:30:00Z')) // 23:30 Prague — 10.5 h away, same day, kdy 12.5 h old
    await vi.waitFor(() => expect(qp('cas')).toBeNull())
  })

  it('a short app switch keeps a kdy that came from a shared link (sweep G4)', async () => {
    stubGeolocation('granted')
    window.history.replaceState(null, '', '/?zobrazeni=seznam&cas=vecer')
    render(<App />)
    await screen.findByText(/Salvátora/)
    background(new Date('2026-07-03T15:05:00Z'))
    resume(new Date('2026-07-03T15:10:00Z'))
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(qp('cas')).toBe('vecer')
  })

  it('a shared-link kdy survives a short switch even with a stale stored kdy (sweep H1)', async () => {
    const stale = Date.parse('2026-07-02T08:00:00Z') // yesterday, >12 h ago
    localStorage.setItem('bohosluzby:cas', JSON.stringify({ savedAt: stale, value: 'rano' }))
    stubGeolocation('granted')
    window.history.replaceState(null, '', '/?zobrazeni=seznam&cas=vecer')
    render(<App />)
    await screen.findByText(/Salvátora/)
    background(new Date('2026-07-03T15:05:00Z'))
    resume(new Date('2026-07-03T15:05:02Z'))
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(qp('cas')).toBe('vecer')
  })

  it('?den=nedele keeps meaning Sunday after the clock crosses midnight', async () => {
    vi.setSystemTime(new Date('2026-07-04T21:58:00Z')) // Saturday 23:58 Prague
    stubGeolocation('granted')
    window.history.replaceState(null, '', '/?zobrazeni=seznam&den=nedele')
    render(<App />)
    await vi.waitFor(() => expect(seznam().getByText('14:00')).toBeInTheDocument()) // Sunday's ordo, "zítra"
    await act(() => vi.advanceTimersByTimeAsync(3 * 60_000)) // 00:01 — Sunday is now "dnes"
    expect(seznam().getByText('14:00')).toBeInTheDocument() // still Sunday, not Monday's empty ordo
    expect(screen.queryByText('V tento den není v okolí žádná bohoslužba.')).toBeNull()
  })
})

describe('geoFailKey', () => {
  // The native shell has no address bar, no lock icon and no browser dialog —
  // the web guidance was wrong advice there.
  it('native shell: phone wording, never browser advice', () => {
    expect(geoFailKey('deadline', true, true)).toBe('geo_fail_native_slow')
    expect(geoFailKey('deadline', true, false)).toBe('geo_fail_native_none')
    expect(geoFailKey('timeout', true, false)).toBe('geo_fail_native_none')
    expect(geoFailKey('denied', true, false)).toBe('geo_fail_native_denied')
    expect(geoFailKey('unavailable', true, false)).toBe('geo_fail_unavailable')
  })
  it('web: unchanged guidance', () => {
    expect(geoFailKey('deadline', false, true)).toBe('geo_fail_deadline')
    expect(geoFailKey('denied', false, false)).toBe('geo_fail_denied')
    expect(geoFailKey('unavailable', false, false)).toBe('geo_fail_unavailable')
  })
})
