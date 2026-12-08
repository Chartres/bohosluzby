import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// upload-pages-artifact v4+ drops dot-directories unless told otherwise; without the flag
// /.well-known/security.txt is 404 on the live site (found by the 8 Dec 2026 persona walk).
it('the Pages artifact keeps public/.well-known', () => {
  if (!existsSync('public/.well-known')) return
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8')
  const step = ci.split('upload-pages-artifact')[1] ?? ''
  expect(step.split(/\n\s*- /)[0]).toMatch(/include-hidden-files:\s*true/)
})
