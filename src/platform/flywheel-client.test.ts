import { afterEach, describe, expect, it, beforeEach, vi } from 'vitest'
import {
  buildEventRow,
  createFlywheelClient,
  isAutomatedBrowser,
  isPreviewHost,
  referrerHost,
  resolveIds,
  TAXONOMY,
  type SupabaseLike,
} from './flywheel-client'

// in-memory Storage stub
function memStorage(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() {
      return m.size
    },
  } as Storage
}

// records every insert so we can assert payloads
function fakeSupabase() {
  const inserts: Array<{ table: string; row: Record<string, unknown> }> = []
  const sb: SupabaseLike = {
    from: (table) => ({
      insert: (row) => {
        inserts.push({ table, row: row as Record<string, unknown> })
        return Promise.resolve({})
      },
    }),
  }
  return { sb, inserts }
}

const NOW = '2026-06-16T00:00:00.000Z'

describe('resolveIds', () => {
  it('generates and persists a stable visitor id', () => {
    const s = memStorage()
    const a = resolveIds(s)
    const b = resolveIds(s)
    expect(a.visitor_id).toBe(b.visitor_id)
    expect(a.visitor_id).toMatch(/[0-9a-f-]{36}/)
  })
})

// iOS 15.0–15.3 and plain-http pages have crypto.getRandomValues but no crypto.randomUUID.
describe('resolveIds without crypto.randomUUID', () => {
  const real = crypto.randomUUID
  afterEach(() => {
    Object.defineProperty(crypto, 'randomUUID', { value: real, configurable: true, writable: true })
  })
  it('still makes a v4-shaped id per visitor', () => {
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true, writable: true })
    const a = resolveIds(memStorage()).visitor_id
    const b = resolveIds(memStorage()).visitor_id
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(a).not.toBe(b)
  })
})

// Blocked site data (private mode, a strict browser setting): reading window.localStorage or
// sessionStorage throws a SecurityError. The client must not throw, and must not fold every such
// visitor into one 'anon' id: it keeps a random id in memory for the page's lifetime.
describe('resolveIds with blocked storage', () => {
  const blocked = () => {
    throw new DOMException('The operation is insecure.', 'SecurityError')
  }
  // Put back what the environment had (jsdom's storage, or nothing under node), so later tests
  // in a product whose vitest default is jsdom still find localStorage.
  const g = globalThis as Record<string, unknown>
  const saved = (['localStorage', 'sessionStorage'] as const).map((k) => [k, Object.getOwnPropertyDescriptor(g, k)] as const)
  afterEach(() => {
    for (const [k, d] of saved) {
      if (d) Object.defineProperty(g, k, d)
      else delete g[k]
    }
  })

  it('reading the storage globals throws: ids still resolve, stable within the page, never "anon"', () => {
    Object.defineProperty(globalThis, 'localStorage', { get: blocked, configurable: true })
    Object.defineProperty(globalThis, 'sessionStorage', { get: blocked, configurable: true })
    const a = resolveIds()
    const b = resolveIds()
    expect(a.visitor_id).toMatch(/[0-9a-f-]{36}/)
    expect(a.session_id).toMatch(/[0-9a-f-]{36}/)
    expect(b).toEqual(a)
  })

  it('a storage whose getItem/setItem throw: an in-memory id, not "anon"', () => {
    const throwing = { getItem: blocked, setItem: blocked } as unknown as Storage
    const { visitor_id } = resolveIds(throwing)
    expect(visitor_id).not.toBe('anon')
    expect(visitor_id).toMatch(/[0-9a-f-]{36}/)
  })

  it('the client tracks with blocked storage instead of throwing', () => {
    Object.defineProperty(globalThis, 'localStorage', { get: blocked, configurable: true })
    Object.defineProperty(globalThis, 'sessionStorage', { get: blocked, configurable: true })
    const rows: Record<string, unknown>[] = []
    const sb = { from: () => ({ insert: (r: Record<string, unknown>) => (rows.push(r), Promise.resolve({ error: null })) }) } as unknown as SupabaseLike
    const c = createFlywheelClient({ app: 'zk', supabase: sb, isAutomated: () => false })
    expect(() => c.track('page_view', {})).not.toThrow()
  })
})

describe('buildEventRow', () => {
  it('assembles the canonical row shape', () => {
    const row = buildEventRow('zk', 'page_view', { p: 1 }, { visitor_id: 'v', session_id: 's' }, null, NOW)
    expect(row).toEqual({
      app: 'zk',
      event: 'page_view',
      props: { p: 1 },
      visitor_id: 'v',
      session_id: 's',
      flywheel_uid: null,
      created_at: NOW,
    })
  })
})

describe('createFlywheelClient', () => {
  let storage: Storage
  beforeEach(() => {
    storage = memStorage()
  })

  it('no-ops without a supabase client (never throws)', () => {
    const c = createFlywheelClient({ app: 'zk', supabase: null, storage, now: () => NOW })
    expect(() => c.track('page_view')).not.toThrow()
    expect(() => c.conversion()).not.toThrow()
  })

  it('tracks events with app + ids to the events table', () => {
    const { sb, inserts } = fakeSupabase()
    const c = createFlywheelClient({ app: 'zk', supabase: sb, storage, now: () => NOW })
    c.track('page_view', { path: '/' })
    expect(inserts).toHaveLength(1)
    expect(inserts[0].table).toBe('events')
    expect(inserts[0].row).toMatchObject({ app: 'zk', event: 'page_view', props: { path: '/' } })
  })

  // 2026-09-26 (spotify-pareto): our own CI, audits and Playwright checks were counted as visitors.
  it('does not record anything from an automated browser (navigator.webdriver)', () => {
    const { sb, inserts } = fakeSupabase()
    const c = createFlywheelClient({ app: 'zk', supabase: sb, storage, now: () => NOW, isAutomated: () => true })
    c.track('page_view')
    c.conversion()
    c.feedback({ sean_ellis: 'very' })
    expect(inserts).toHaveLength(0)
  })

  // 2026-12-09: every PR gets a preview URL (FLYWHEEL-STANDARD §2). Opening one must not count as a
  // visit in prod. Cloudflare Pages previews are <hash-or-branch>.<project>.pages.dev; the project's
  // own <project>.pages.dev and custom domains are production.
  it('isPreviewHost: a Cloudflare Pages preview subdomain is a preview; production hosts are not', () => {
    expect(isPreviewHost('3f2a9c1e.metro-3q1.pages.dev')).toBe(true)
    expect(isPreviewHost('bohosluzby-pr12.previews.pages.dev')).toBe(true)
    expect(isPreviewHost('metro-3q1.pages.dev')).toBe(false)
    expect(isPreviewHost('metro.dravec.org')).toBe(false)
    expect(isPreviewHost('a.b.dravec.org')).toBe(false)
    expect(isPreviewHost('')).toBe(false)
  })

  it('records nothing on a preview host by default', () => {
    vi.stubGlobal('location', { hostname: '3f2a9c1e.metro-3q1.pages.dev' })
    try {
      const { sb, inserts } = fakeSupabase()
      const c = createFlywheelClient({ app: 'zk', supabase: sb, storage, now: () => NOW })
      c.track('page_view')
      expect(inserts).toHaveLength(0)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  // 2026-10-27 (autoskola): 114 one-shot "visitors" in two hours on 4 Oct — a JS-running crawler or
  // headless run, which does not set navigator.webdriver.
  it('isAutomatedBrowser: webdriver, headless and crawler user agents; a normal phone is a person', () => {
    expect(isAutomatedBrowser({ webdriver: true, userAgent: 'Mozilla/5.0' })).toBe(true)
    expect(isAutomatedBrowser({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/131.0 Safari/537.36' })).toBe(true)
    expect(isAutomatedBrowser({ userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' })).toBe(true)
    expect(isAutomatedBrowser({ userAgent: 'Mozilla/5.0 (Linux; Android 10) Chrome-Lighthouse' })).toBe(true)
    expect(isAutomatedBrowser({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Safari/604.1' })).toBe(false)
    // 'CUBOT' (a phone brand) ends in "bot": a real phone, not a crawler
    expect(
      isAutomatedBrowser({
        userAgent: 'Mozilla/5.0 (Linux; Android 11; CUBOT KINGKONG 5 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
      }),
    ).toBe(false)
    expect(isAutomatedBrowser(undefined)).toBe(false)
  })

  it('conversion() fires the canonical "conversion" event (declarative KPI template)', () => {
    const { sb, inserts } = fakeSupabase()
    const c = createFlywheelClient({ app: 'zk', supabase: sb, storage, now: () => NOW })
    c.conversion({ plan: 'pro' })
    expect(inserts[0].row).toMatchObject({ event: 'conversion', props: { plan: 'pro' } })
    expect(TAXONOMY).toContain('conversion')
  })

  it('identify() ties later events to a flywheel_uid; signOut clears it', async () => {
    const { sb, inserts } = fakeSupabase()
    const c = createFlywheelClient({ app: 'zk', supabase: { ...sb, auth: { signOut: async () => ({}) } as never }, storage, now: () => NOW })
    c.track('page_view')
    c.identify('user-123')
    c.track('key_action')
    await c.signOut()
    c.track('page_view')
    expect(inserts.map((i) => i.row.flywheel_uid)).toEqual([null, 'user-123', null])
  })

  it('feedback() writes a feedback row and a feedback_given event', () => {
    const { sb, inserts } = fakeSupabase()
    const c = createFlywheelClient({ app: 'zk', supabase: sb, storage, now: () => NOW })
    c.feedback({ sean_ellis: 'very', text: 'love it' })
    expect(inserts[0].table).toBe('feedback')
    expect(inserts[0].row).toMatchObject({ app: 'zk', sean_ellis: 'very', text: 'love it' })
    expect(inserts[1].row).toMatchObject({ event: 'feedback_given' })
  })

  it('logError() records an error event with a truncated message', () => {
    const { sb, inserts } = fakeSupabase()
    const c = createFlywheelClient({ app: 'zk', supabase: sb, storage, now: () => NOW })
    c.logError(new Error('boom'), { where: 'save' })
    expect(inserts[0].row).toMatchObject({ event: 'error', props: { message: 'boom', where: 'save' } })
  })

  it('routes magic-link sign-in through supabase OTP', async () => {
    const calls: string[] = []
    const sb = {
      from: () => ({ insert: () => Promise.resolve({}) }),
      auth: {
        signInWithOtp: async () => void calls.push('otp'),
        signInWithOAuth: async () => void calls.push('oauth'),
        signOut: async () => ({}),
      },
    } as unknown as SupabaseLike
    const c = createFlywheelClient({ app: 'zk', supabase: sb, storage, now: () => NOW })
    await c.signInWithEmail('a@b.com')
    await c.signInWithGoogle()
    expect(calls).toEqual(['otp', 'oauth'])
  })
})

describe('referrerHost / page_view ref', () => {
  it('keeps only the host, never path or query', () => {
    expect(referrerHost('https://www.google.com/search?q=secret', 'a.dravec.org')).toBe('www.google.com')
    expect(referrerHost('https://t.co/abc#x', 'a.dravec.org')).toBe('t.co')
  })
  it('is empty for none, garbage and internal navigation', () => {
    expect(referrerHost('', 'a.dravec.org')).toBe('')
    expect(referrerHost('not a url', 'a.dravec.org')).toBe('')
    expect(referrerHost('https://a.dravec.org/x', 'a.dravec.org')).toBe('')
  })
  it('page_view gets ref automatically; other events and an explicit ref are untouched', () => {
    const { sb, inserts } = fakeSupabase()
    const c = createFlywheelClient({ app: 'zk', supabase: sb, storage: memStorage(), now: () => '2026-12-06T00:00:00Z' })
    c.track('page_view', { path: '/' })
    c.track('key_action', { a: 1 })
    c.track('page_view', { ref: 'x.com' })
    expect(inserts[0].row.props).toEqual({ path: '/', ref: '' })
    expect(inserts[1].row.props).toEqual({ a: 1 })
    expect(inserts[2].row.props).toEqual({ ref: 'x.com' })
  })
})

// Intercept contract (docs/standards/signals-contract.md, "Intercept"): one fixed-choice question
// after the core task. Off unless the product configures it; at most once per device per
// `everyDays`; the answer is a feedback_given event on the existing events path, carrying only the
// question id and the chosen option id (no free text, nothing personal).
describe('intercept contract', () => {
  const Q = { id: 'almost_stopped', options: ['nothing', 'too_slow', 'confusing'] }
  const DAY = 864e5
  let storage: Storage
  beforeEach(() => {
    storage = memStorage()
  })
  const client = (over: Partial<Parameters<typeof createFlywheelClient>[0]> = {}, at = Date.parse(NOW)) => {
    const { sb, inserts } = fakeSupabase()
    const c = createFlywheelClient({ app: 'zk', supabase: sb, storage, now: () => new Date(at).toISOString(), isAutomated: () => false, intercept: Q, ...over })
    return { c, inserts }
  }

  it('is off by default: no config, no question, nothing stored or sent', () => {
    const { c, inserts } = client({ intercept: undefined })
    expect(c.intercept.ask()).toBe(false)
    c.intercept.answer('nothing')
    expect(inserts).toEqual([])
    expect(storage.length).toBe(0)
  })

  it('sends the answer as feedback_given with only the question id and the option id', () => {
    const { c, inserts } = client()
    expect(c.intercept.ask()).toBe(true)
    c.intercept.answer('confusing')
    expect(inserts).toHaveLength(1)
    expect(inserts[0].table).toBe('events')
    expect(TAXONOMY).toContain(inserts[0].row.event)
    expect(inserts[0].row.event).toBe('feedback_given')
    expect(inserts[0].row.props).toEqual({ intercept: 'almost_stopped', answer: 'confusing' })
  })

  it('drops an answer that is not one of the fixed options (no free text reaches the table)', () => {
    const { c, inserts } = client()
    c.intercept.ask()
    c.intercept.answer('my email is a@b.cz')
    c.intercept.answer('')
    expect(inserts).toEqual([])
  })

  it('answers once per question: a second answer in the same page is dropped', () => {
    const { c, inserts } = client()
    c.intercept.ask()
    c.intercept.answer('nothing')
    c.intercept.answer('too_slow')
    expect(inserts).toHaveLength(1)
  })

  it('an answer without a shown question is dropped', () => {
    const { c, inserts } = client()
    c.intercept.answer('nothing')
    expect(inserts).toEqual([])
  })

  it('asks a device at most once per everyDays (default 30), and gives the same answer within a page', () => {
    const t0 = Date.parse(NOW)
    const first = client({}, t0).c
    expect(first.intercept.ask()).toBe(true)
    expect(first.intercept.ask()).toBe(true) // same page (React StrictMode calls twice)
    expect(client({}, t0 + 29 * DAY).c.intercept.ask()).toBe(false)
    expect(client({}, t0 + 31 * DAY).c.intercept.ask()).toBe(true)
    expect(client({ intercept: { ...Q, everyDays: 90 } }, t0 + 60 * DAY).c.intercept.ask()).toBe(false)
  })

  it('stays quiet where it cannot cap or send: blocked storage, automated browser, no supabase', () => {
    const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } } as unknown as Storage
    expect(client({ storage: blocked }).c.intercept.ask()).toBe(false)
    expect(client({ isAutomated: () => true }).c.intercept.ask()).toBe(false)
    expect(client({ supabase: null }).c.intercept.ask()).toBe(false)
  })

  it('a question or option id that could carry text turns the intercept off', () => {
    expect(client({ intercept: { id: 'What almost stopped you?', options: ['a'] } }).c.intercept.ask()).toBe(false)
    expect(client({ intercept: { id: 'q', options: ['ok', 'Jana Nováková'] } }).c.intercept.ask()).toBe(false)
    expect(client({ intercept: { id: 'q', options: [] } }).c.intercept.ask()).toBe(false)
  })
})

// Local to bohosluzby (iOS 15.0–15.3 has no crypto.randomUUID): kept on adoption until the hub's client test covers it.
describe('resolveIds — randomUUID fallback', () => {
  it('returns UUID-shaped strings when crypto.randomUUID is unavailable', () => {
    // Simulate iOS 15.0–15.3 where crypto.randomUUID is absent
    const original = crypto.randomUUID
    // @ts-expect-error intentional deletion for test
    delete crypto.randomUUID
    try {
      // Use fresh in-memory storage so readId always generates a new UUID
      const store = new Map<string, string>()
      const mockStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, v) },
        removeItem: (k: string) => { store.delete(k) },
        clear: () => { store.clear() },
        key: (_i: number) => null,
        get length() { return store.size },
      } as Storage
      const { visitor_id, session_id } = resolveIds(mockStorage)
      const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      expect(visitor_id).toMatch(uuidRe)
      expect(session_id).toMatch(uuidRe)
    } finally {
      crypto.randomUUID = original
    }
  })
})
