// The native apps (capacitor://localhost, https://localhost) and embed.js on parish sites read
// /data/*.json and /embed/*.json cross-origin. GitHub Pages allowed that by default; on
// Cloudflare Pages only public/_headers does.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('public/_headers allows any origin on every path', () => {
  const rules = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8')
    .split('\n').filter((l) => l.trim() && !l.startsWith('#'))
  const i = rules.indexOf('/*')
  assert.ok(i >= 0, 'a /* rule')
  assert.match(rules[i + 1] ?? '', /^\s+Access-Control-Allow-Origin: \*$/)
})
