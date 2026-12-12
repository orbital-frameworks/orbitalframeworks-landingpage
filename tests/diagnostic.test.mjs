import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getDiagnostic, questions } from '../src/diagnosticData.ts'
import { onRequest as intake } from '../functions/api/lead-intake.js'

test('diagnostic rejects incomplete and invalid choices and uses all five answers', () => {
  assert.equal(getDiagnostic([0, 0]), null)
  assert.equal(getDiagnostic([0, 0, 0, 0, 99]), null)
  const low = getDiagnostic([0, 0, 0, 0, 0])
  const high = getDiagnostic([1, 3, 3, 3, 3])
  assert.notEqual(low.direction, high.direction)
  assert.notEqual(low.action, high.action)
  assert.notEqual(low.priority, high.priority)
  assert.notEqual(low.next, high.next)
  for (const q of questions) assert.ok(high.summary.includes(q.label))
  assert.ok(high.summary.length < 900)
})

test('diagnostic page is prerendered with canonical and questions', () => {
  const html = readFileSync('dist/diagnostico/index.html', 'utf8')
  assert.match(html, /canonical" href="https:\/\/orbitalframeworks.dev\/diagnostico\//)
  assert.match(html, /Qué proceso conviene mejorar primero/)
  for (const q of questions) assert.ok(html.includes(q.label))
})

test('diagnostic intake does not confirm a lead when its Telegram relay is absent or rejects it', async () => {
  const originalFetch = globalThis.fetch
  const context = env => ({ request: new Request('https://orbitalframeworks.dev/api/lead-intake', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.10' }, body: JSON.stringify({ contact: 'qa@example.test', lane: 'b2b_ops', message: getDiagnostic([1, 3, 2, 1, 2]).summary, source_page: '/diagnostico/' }) }), env })
  try {
    assert.equal((await intake(context({}))).status, 503)
    const env = { TELEGRAM_RELAY_URL: 'https://relay.example.test/telegram' }
    globalThis.fetch = async () => new Response(null, { status: 500 })
    assert.equal((await intake(context(env))).status, 503)
    let received
    globalThis.fetch = async (_url, options) => { received = JSON.parse(options.body); return new Response(null, { status: 200 }) }
    const accepted = await intake(context(env))
    assert.equal(accepted.status, 200)
    assert.equal((await accepted.json()).ok, true)
    assert.match(received.text, /Microdiagnóstico operativo/)
    assert.match(received.text, /\/diagnostico\//)
  } finally {
    globalThis.fetch = originalFetch
  }
})
