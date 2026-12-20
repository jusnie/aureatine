import assert from 'node:assert/strict'
import handler from '../api/chat.js'

// Offline contract test for the Google Gemini provider. No real request is made.
function request(method, body, ip = 'test-client') {
  return { method, body, headers: { host: 'example.test', origin: 'https://example.test', 'content-type': 'application/json', 'x-real-ip': ip } }
}
function json(res) {
  return { headers: {}, setHeader(k, v) { this.headers[k] = v }, end(value) { this.payload = JSON.parse(value) } }
}
function sse(res) {
  return {
    headers: {}, chunks: [], destroyed: false, writableEnded: false,
    setHeader(k, v) { this.headers[k] = v }, flushHeaders() {},
    write(chunk) { this.chunks.push(chunk) }, end() { this.writableEnded = true },
    once() {}, removeListener() {}
  }
}
const stream = frames => new ReadableStream({
  start(c) { for (const frame of frames) c.enqueue(new TextEncoder().encode(frame)); c.close() }
})
const candidate = (text, finishReason = null, extra = []) => ({ candidates: [{ content: { parts: [{ text }, ...extra] }, finishReason }] })
const sseFrame = payload => `data: ${JSON.stringify(payload)}\n\n`

const key = process.env.GEMINI_API_KEY
const oldFetch = globalThis.fetch
try {
  delete process.env.GEMINI_API_KEY
  const offline = json()
  await handler(request('GET'), offline)
  assert.equal(offline.payload.available, false)
  assert.equal(offline.payload.provider, 'gemini')
  const unavailable = json()
  await handler(request('POST', {}), unavailable)
  assert.equal(unavailable.statusCode, 503)

  process.env.GEMINI_API_KEY = 'test-only-not-a-real-key'
  const status = json()
  await handler(request('GET'), status)
  assert.equal(status.payload.available, true)

  const valid = { provider: 'gemini', consent: true, adultConfirmed: true, messages: [{ role: 'user', content: 'Where is the gym?' }] }

  const stale = json()
  await handler(request('POST', { ...valid, provider: 'groq' }), stale)
  assert.equal(stale.statusCode, 400)
  assert.match(stale.payload.error, /provider has changed/i)

  const foreign = request('POST', valid)
  foreign.headers.origin = 'https://other.test'
  const blocked = json()
  await handler(foreign, blocked)
  assert.equal(blocked.statusCode, 403)

  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options })
    return { ok: true, json: async () => candidate('Mock reply for interface testing.', 'STOP') }
  }
  const ok = json()
  await handler(request('POST', valid, 'success'), ok)
  assert.equal(ok.payload.reply, 'Mock reply for interface testing.')
  assert.equal(calls[0].options.headers['x-goog-api-key'], 'test-only-not-a-real-key')
  assert.ok(calls[0].url.startsWith('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent'))
  const sent = JSON.parse(calls[0].options.body)
  assert.equal(sent.contents[0].role, 'user')
  assert.ok(sent.systemInstruction.parts[0].text.includes('Aureatine AI'))
  assert.equal(sent.generationConfig.maxOutputTokens, 1200)

  // A model override is forwarded and unsafe ids are refused.
  process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite'
  const override = json()
  await handler(request('POST', valid, 'override'), override)
  assert.ok(calls[1].url.includes('gemini-3.5-flash-lite:generateContent'))
  process.env.GEMINI_MODEL = '../secrets'
  const bad = json()
  await handler(request('POST', valid, 'bad-model'), bad)
  assert.equal(bad.statusCode, 503)
  delete process.env.GEMINI_MODEL

  // Thought summaries must never reach the page.
  globalThis.fetch = async () => ({ ok: true, json: async () => candidate('Public answer.', 'STOP', [{ text: 'hidden reasoning', thought: true }]) })
  const filtered = json()
  await handler(request('POST', valid, 'thoughts'), filtered)
  assert.equal(filtered.payload.reply, 'Public answer.')

  // Assistant turns are sent back as Gemini's `model` role.
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options })
    return { ok: true, json: async () => candidate('Mock reply for interface testing.', 'STOP') }
  }
  const history = { ...valid, messages: [{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Hello' }, { role: 'user', content: 'Where is the gym?' }] }
  await handler(request('POST', history, 'history'), json())
  assert.equal(JSON.parse(calls.at(-1).options.body).contents[1].role, 'model')

  // Streaming: deltas, done marker, and the streamed flag.
  globalThis.fetch = async () => ({ ok: true, body: stream([sseFrame(candidate('Mock ')), sseFrame(candidate('streamed reply.', 'STOP'))]) })
  const streamed = sse()
  await handler(request('POST', { ...valid, stream: true }, 'stream'), streamed)
  const events = streamed.chunks.join('').trim().split('\n\n').map(chunk => JSON.parse(chunk.replace(/^data: /, '')))
  assert.equal(events[0].type, 'start')
  assert.equal(events.filter(e => e.type === 'delta').map(e => e.text).join(''), 'Mock streamed reply.')
  assert.equal(events.at(-1).type, 'done')
  assert.equal(events.at(-1).truncated, false)

  // Safety refusals, truncation and empty answers carry distinct outcomes.
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [] }, finishReason: 'SAFETY' }] }) })
  const refused = json()
  await handler(request('POST', valid, 'refused'), refused)
  assert.equal(refused.statusCode, 422)

  globalThis.fetch = async () => ({ ok: true, body: stream([sseFrame(candidate('Half an', 'MAX_TOKENS'))]) })
  const truncated = sse()
  await handler(request('POST', { ...valid, stream: true }, 'truncated'), truncated)
  const last = JSON.parse(truncated.chunks.join('').trim().split('\n\n').at(-1).replace(/^data: /, ''))
  assert.equal(last.type, 'done')
  assert.equal(last.truncated, true)

  // Thinking budget is opt-in, forwarded, and validated.
  process.env.GEMINI_THINKING_LEVEL = 'low'
  const thought = []
  globalThis.fetch = async (url, options) => { thought.push(JSON.parse(options.body)); return { ok: true, json: async () => candidate('Short.', 'STOP') } }
  await handler(request('POST', valid, 'thinking'), json())
  assert.equal(thought[0].generationConfig.thinkingConfig.thinkingLevel, 'low')
  process.env.GEMINI_THINKING_LEVEL = 'nonsense'
  const badThinking = json()
  await handler(request('POST', valid, 'thinking-bad'), badThinking)
  assert.equal(badThinking.statusCode, 503)
  delete process.env.GEMINI_THINKING_LEVEL

  // Overload on the primary model must fall through to the fallback model.
  const ladder = []
  globalThis.fetch = async url => {
    ladder.push(String(url))
    if (ladder.length === 1) return { ok: false, status: 503, text: async () => JSON.stringify({ error: { status: 'UNAVAILABLE', message: 'high demand' } }) }
    return { ok: true, json: async () => candidate('Fallback answered.', 'STOP') }
  }
  const fell = json()
  await handler(request('POST', valid, 'ladder'), fell)
  assert.equal(fell.statusCode, 200)
  assert.equal(fell.payload.reply, 'Fallback answered.')
  assert.match(ladder[0], /gemini-3\.8-flash:generateContent/)
  assert.match(ladder[1], /gemini-3\.5-flash-lite:generateContent/)

  // A non-overload rejection must not consume the retry.
  const strict = []
  globalThis.fetch = async url => { strict.push(String(url)); return { ok: false, status: 400, text: async () => JSON.stringify({ error: { status: 'INVALID_ARGUMENT', message: 'bad field' } }) } }
  const rejected = json()
  await handler(request('POST', valid, 'no-ladder'), rejected)
  assert.equal(rejected.statusCode, 502)
  assert.equal(strict.length, 1)

  // Provider errors stay sanitized and throttling still holds.
  globalThis.fetch = async () => ({ ok: false, status: 503 })
  const failure = json()
  await handler(request('POST', valid, 'provider-failure'), failure)
  assert.equal(failure.statusCode, 502)
  assert.ok(!JSON.stringify(failure.payload).includes('test-only'))

  globalThis.fetch = async () => ({ ok: true, json: async () => candidate('Fine.', 'STOP') })
  for (let i = 0; i < 6; i++) assert.equal((await handler(request('POST', valid, 'limited'), json()).then(r => r)), undefined)
  const limited = json()
  await handler(request('POST', valid, 'limited'), limited)
  assert.equal(limited.statusCode, 429)

  console.log('PASS: offline, status, stale-provider, origin, mocked Gemini reply, model override, thought filtering, history roles, streaming deltas, refusal, truncation, sanitized errors and throttling. No real Gemini call made.')
} finally {
  globalThis.fetch = oldFetch
  if (key === undefined) delete process.env.GEMINI_API_KEY
  else process.env.GEMINI_API_KEY = key
}
