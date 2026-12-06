// Telemetry 2026-12-06: "Share canceled" (the reader closing the share sheet when
// adding a mass to the calendar) was logged as an error. A user's own cancel is
// not a fault and must not count toward the error rate.
import { describe, expect, it } from 'vitest'
import { isUserCancel } from './analytics'

describe('isUserCancel', () => {
  it('recognises share-sheet and abort cancels', () => {
    expect(isUserCancel(new Error('Share canceled'))).toBe(true)
    expect(isUserCancel(Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' }))).toBe(true)
    expect(isUserCancel({ message: 'User cancelled' })).toBe(true)
    expect(isUserCancel('Share canceled')).toBe(true)
  })
  it('leaves real failures alone', () => {
    expect(isUserCancel(new Error('Failed to fetch'))).toBe(false)
    expect(isUserCancel(new TypeError('x is undefined'))).toBe(false)
    expect(isUserCancel(undefined)).toBe(false)
  })
})
