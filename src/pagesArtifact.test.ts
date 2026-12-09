import { expect, it } from 'vitest'
import txt from '../public/.well-known/security.txt?raw'

// /.well-known/security.txt was 404 live once (8 Dec 2026: the GitHub Pages artifact dropped
// dot-directories). Cloudflare Pages uploads dist/ with them; the file has to be in public/.
it('ships public/.well-known/security.txt with a contact', () => {
  expect(txt).toMatch(/^Contact: /m)
})
