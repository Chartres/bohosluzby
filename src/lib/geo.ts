import { isNative } from './native'
import { logError, track } from '../analytics'

export type Coords = { lat: number; lng: number }
export type GeoPermission = 'granted' | 'denied' | 'prompt' | 'unknown'
/** Why a read failed — each gets its own user guidance:
 * denied (site permission) · unavailable (OS location services off) ·
 * timeout/deadline (no fix / unanswered prompt) · unsupported (no API). */
export type GeoFailure = 'denied' | 'unavailable' | 'timeout' | 'deadline' | 'unsupported'
export type GeoResult = { coords: Coords | null; error?: GeoFailure }

/** Current permission state WITHOUT prompting — lets the UI say "enable
 * location" instead of waiting on a callback that will never come. */
export async function getPermissionState(): Promise<GeoPermission> {
  if (isNative) {
    try {
      const { Geolocation } = await import('@capacitor/geolocation')
      // coarseLocation: Android 12+ "Approximate" grants COARSE only, and the
      // `location` alias needs FINE too. A low-accuracy fix needs only COARSE;
      // on iOS the two aliases are the same value.
      const { coarseLocation: c } = await Geolocation.checkPermissions()
      return c === 'granted' ? 'granted' : c === 'denied' ? 'denied' : 'prompt'
    } catch {
      return 'unknown'
    }
  }
  try {
    const s = await navigator.permissions.query({ name: 'geolocation' })
    return s.state === 'granted' || s.state === 'denied' ? s.state : 'prompt'
  } catch {
    return 'unknown' // Permissions API unavailable — behave as before
  }
}

/**
 * One geolocation read. Inside the native shell, WKWebView's
 * `navigator.geolocation` is unreliable, so we go through
 * `@capacitor/geolocation` (which prompts via CoreLocation); on the web we use
 * the browser API. A failure carries its reason (and is reported to analytics —
 * "Ask but no prompt" class bugs are invisible without it); the caller picks
 * the matching guidance.
 *
 * Hard deadline around the WHOLE read: the browser API's own `timeout` only
 * starts counting once the permission prompt is answered — a dismissed prompt
 * never calls back at all. `deadlineMs` is caller-tunable: a pending prompt
 * deserves a longer wait than a granted-but-slow fix.
 *
 * The deadline bounds the UI wait, not the read: a fix that lands later (iOS
 * often needs 10–12 s for a coarse fix) is handed to `onLate` instead of being
 * thrown away. `onLate` fires at most once — with the late result, or with a
 * final `deadline` when nothing has answered by `lateWindowMs`.
 */
export async function getCurrentPosition(
  opts: {
    timeout?: number
    maximumAge?: number
    deadlineMs?: number
    lateWindowMs?: number
    onLate?: (r: GeoResult) => void
  } = {},
): Promise<GeoResult> {
  const started = Date.now()
  const reading = read(opts)
  let timedOut = false
  let deadlineTimer!: ReturnType<typeof setTimeout>
  const deadline = new Promise<GeoResult>((resolve) => {
    deadlineTimer = setTimeout(() => {
      timedOut = true
      resolve({ coords: null, error: 'deadline' })
    }, opts.deadlineMs ?? 10_000)
  })
  const result = await Promise.race([deadline, reading])
  clearTimeout(deadlineTimer) // no-op if deadline already fired; avoids dangling timer
  // fire-and-forget telemetry: which failure class do real devices hit?
  const report = (error: GeoFailure) => {
    try {
      logError(`geo_${error}`, { where: 'geolocation', native: isNative })
    } catch {
      /* analytics unavailable — never break the flow */
    }
  }
  // A deadline with a late window open is not a failure yet: every native
  // geo_deadline in Nov 2026 was rescued by the late fix (9 of 9 visitors got
  // their list). It's reported only if the window closes empty (settle below).
  if (result.error && !(timedOut && opts.onLate)) report(result.error)
  if (timedOut && opts.onLate) {
    const onLate = opts.onLate
    let settled = false
    const settle = (r: GeoResult) => {
      if (settled) return
      settled = true
      if (!r.coords) report(r.error ?? 'deadline')
      onLate(r)
    }
    const closeLate = setTimeout(
      () => settle({ coords: null, error: 'deadline' }),
      Math.max(0, (opts.lateWindowMs ?? 60_000) - (Date.now() - started)),
    )
    reading
      .then((late) => {
        if (settled) return
        clearTimeout(closeLate)
        if (late.coords) {
          try {
            track('key_action', { action: 'geo_late', ms: Date.now() - started, native: isNative })
          } catch {
            /* analytics unavailable */
          }
        }
        settle(late)
      })
      .catch(() => settle({ coords: null, error: 'timeout' }))
  }
  return result
}

async function read(
  opts: { timeout?: number; maximumAge?: number } = {},
): Promise<GeoResult> {
  // longer than any UI deadline: a slow fix still has room to land (onLate)
  const { timeout = 25_000, maximumAge = 300_000 } = opts

  if (isNative) {
    try {
      const { Geolocation } = await import('@capacitor/geolocation')
      let perm = await Geolocation.checkPermissions()
      // ask for `location` (the user still picks precise or approximate), accept coarse
      if (perm.coarseLocation !== 'granted') {
        perm = await Geolocation.requestPermissions({ permissions: ['location'] })
      }
      if (perm.coarseLocation !== 'granted') return { coords: null, error: 'denied' }
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: false,
        timeout,
        maximumAge,
      })
      return { coords: { lat: pos.coords.latitude, lng: pos.coords.longitude } }
    } catch (e) {
      // CoreLocation throws "location disabled" when OS services are off
      const msg = String((e as Error)?.message ?? e).toLowerCase()
      return { coords: null, error: msg.includes('disabled') ? 'unavailable' : 'timeout' }
    }
  }

  if (!('geolocation' in navigator) || !navigator.geolocation) {
    return { coords: null, error: 'unsupported' }
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ coords: { lat: pos.coords.latitude, lng: pos.coords.longitude } }),
      (err) =>
        resolve({
          coords: null,
          // 1 PERMISSION_DENIED · 2 POSITION_UNAVAILABLE (OS location off) · 3 TIMEOUT
          error: err?.code === 1 ? 'denied' : err?.code === 2 ? 'unavailable' : 'timeout',
        }),
      { timeout, maximumAge },
    )
  })
}
