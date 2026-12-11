// A registry field can list several sites ("http://dead.cz, https://live.cz"). The extract keeps
// them all as shard contacts; when the first is dead, the next live one becomes the church's link
// instead of the church losing its website (26 churches, Dec 2026).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dropDead } from './linkcheck-www.mjs'

test('a dead first URL gives way to the next live one from the shard contacts', () => {
  // churches.json rows: [id, name, city, lat, lng, barrierFree, cell, www]
  const churches = [
    ['1', 'a', 'x', 0, 0, 0, 'c', 'http://dead.cz'],
    ['2', 'b', 'x', 0, 0, 0, 'c', 'http://dead.cz'],
    ['3', 'c', 'x', 0, 0, 0, 'c', 'http://ok.cz'],
  ]
  const shards = new Map([['c.json', {
    1: { c: [['www', 'http://dead.cz'], ['www', 'https://live.cz'], ['email', 'f@f.cz']] },
    2: { c: [['www', 'http://dead.cz']] },
    3: { c: [['www', 'http://ok.cz']] },
  }]])
  const { indexChanged, shardChanged } = dropDead(churches, shards, new Set(['http://dead.cz']))
  assert.deepEqual(churches.map((r) => r[7]), ['https://live.cz', '', 'http://ok.cz'])
  assert.deepEqual(shards.get('c.json')[1].c, [['www', 'https://live.cz'], ['email', 'f@f.cz']])
  assert.equal(indexChanged, 2)
  assert.equal(shardChanged, 2)
})
