import { expect, it } from 'vitest'
import ci from '../.github/workflows/ci.yml?raw'

// upload-pages-artifact v4+ drops dot-directories unless told otherwise; without the flag
// /.well-known/security.txt is 404 on the live site (found by the 8 Dec 2026 persona walk).
// This repo ships public/.well-known/security.txt, so the flag is required.
it('the Pages artifact keeps public/.well-known', () => {
  const step = ci.split('upload-pages-artifact')[1] ?? ''
  expect(step.split(/\n\s*- /)[0]).toMatch(/include-hidden-files:\s*true/)
})
