import test from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.js'

// Routes that reject bad input never reach the database or the model, so fakes are enough.
const app = createApp({ db: { query: async () => [[]] }, mongo: {}, index: { size: 0 }, tools: {}, chat: async () => ({}), entities: async () => ({}), webDir: '.' })
const server = app.listen(0)
const base = `http://127.0.0.1:${server.address().port}`
test.after(() => server.close())

test('chat rejects short, long and malformed bodies', async () => {
  for (const body of [{ question: 'hi' }, { question: 'x'.repeat(401) }, { question: 'ok question', sessionId: 'not-a-uuid' }, {}]) {
    const r = await fetch(base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    assert.equal(r.status, 400, JSON.stringify(body).slice(0, 40))
  }
})

test('medicines need a valid session header', async () => {
  assert.equal((await fetch(base + '/api/medicines')).status, 400)
  assert.equal((await fetch(base + '/api/medicines', { headers: { 'x-session-id': '3f2c8c3e-8f0e-4d0e-9d3a-1b2c3d4e5f60' } })).status, 404)
})

test('check validates its query and unknown api paths 404 as JSON', async () => {
  assert.equal((await fetch(base + '/api/check?drug=a')).status, 400)
  const r = await fetch(base + '/api/nope')
  assert.equal(r.status, 404); assert.deepEqual(await r.json(), { error: 'Not found' })
})

test('security headers are set and the framework is not advertised', async () => {
  const r = await fetch(base + '/api/nope')
  assert.ok(r.headers.get('content-security-policy')); assert.equal(r.headers.get('x-powered-by'), null)
})
