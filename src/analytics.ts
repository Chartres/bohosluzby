import { supabase } from './lib/supabase'
import { isLikelyBot } from './lib/telemetry'
import { createFlywheelClient, type SupabaseLike } from './platform/flywheel-client'

/**
 * Usage tracking via the Flywheel Common Platform client (shared across all
 * flywheel apps). First-party, cookieless, fire-and-forget; no-ops when
 * Supabase isn't configured (local/tests) — and for crawlers and automation,
 * which execute JS and would otherwise count as visitors. isLikelyBot covers
 * the client's isAutomatedBrowser list and more, but keeps CUBOT phones.
 */
const fw = createFlywheelClient({
  app: 'bohosluzby',
  supabase: supabase as unknown as SupabaseLike | null,
  isAutomated: () => typeof navigator !== 'undefined' && isLikelyBot(navigator),
})

export const track = fw.track
/** Aha moment: opening a church detail from the hero list — "found a service". */
export const conversion = fw.conversion
export const feedback = fw.feedback
export const logError = fw.logError

/** The reader's own cancel (closing a share sheet, an aborted request): not a
 * fault, so never an `error` event. "Share canceled" from the calendar share
 * sheet was counting toward the error rate (telemetry, 2026-12-06). */
export function isUserCancel(err: unknown): boolean {
  if (!err) return false
  const e = err as { name?: unknown; message?: unknown }
  if (e.name === 'AbortError') return true
  const msg = typeof err === 'string' ? err : typeof e.message === 'string' ? e.message : ''
  return /\b(cancel(l)?ed|aborted)\b/i.test(msg)
}
