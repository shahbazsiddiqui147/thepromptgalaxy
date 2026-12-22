import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildOpenApi } from '@/lib/api/v1/openapi'
import { breakingChanges } from './compat'

const snapshot = JSON.parse(readFileSync(new URL('../../src/lib/api/v1/openapi.snapshot.json', import.meta.url), 'utf8'))
const current = JSON.parse(JSON.stringify(buildOpenApi()))

test('v1 has no breaking change', () => {
  assert.deepEqual(breakingChanges(snapshot, current), [], 'Breaking change to /api/v1. Put it in v2 instead.')
})

test('the committed snapshot is up to date', () => {
  assert.deepEqual(current, snapshot, 'Additive change: run `pnpm api:snapshot` and commit the result.')
})

test('the checker catches removals, retypes and new enum values', () => {
  const before = { a: { type: 'string' }, required: ['a'], rating: { enum: ['x'] } }
  assert.equal(breakingChanges(before, { a: { type: 'number' }, required: ['a'], rating: { enum: ['x'] } }).length, 1)
  assert.equal(breakingChanges(before, { required: [], rating: { enum: ['x', 'y'] } }).length, 3)
  assert.deepEqual(breakingChanges(before, { ...before, b: { type: 'string' } }), [])
})
