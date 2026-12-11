import test from 'node:test'
import assert from 'node:assert/strict'
import { runAgent, bestSentences } from '../src/agent.js'
import { citationsOk, citedRefs, isEmergency } from '../src/guard.js'
import { VectorIndex } from '../src/vectors.js'

const call = (name, args, id = 'c1') => ({ role: 'assistant', content: null, tool_calls: [{ id, function: { name, arguments: JSON.stringify(args) } }] })
const say = content => ({ role: 'assistant', content })

// A fake model that returns scripted messages in order, and records what it was sent.
function script(...msgs) {
  const sent = []
  const chat = async messages => { sent.push(messages.length); return msgs.shift() ?? say('(script ended)') }
  return { chat, sent }
}
// A fake toolbox that "retrieves" one passage.
const tools = {
  definitions: [],
  async run(name, args, ctx) {
    if (name === 'boom') throw new Error('db down')
    ctx.evidence.set('S1', { ref: 'S1', key: 'k', title: 'Warfarin', url: 'https://x', source: 'medlineplus', drug: 'warfarin', text: 'Eat consistent amounts of vitamin K foods.' })
    return { passages: [{ ref: 'S1', text: 'Eat consistent amounts of vitamin K foods.' }] }
  },
}
const run = (question, chat, extra = {}) => runAgent({ question, deps: { chat, tools: extra.tools ?? tools, entities: async () => ({ drugs: ['warfarin'], foods: [] }) } })

test('happy path: tool call, then a cited answer', async () => {
  const { chat } = script(call('search_sources', { query: 'warfarin spinach' }), say('Keep vitamin K steady [S1].'))
  const r = await run('Can I eat spinach on warfarin?', chat)
  assert.equal(r.mode, 'agent')
  assert.deepEqual(r.sources.map(s => s.ref), ['S1'])
  assert.deepEqual(r.trace.filter(t => t.type === 'step').map(t => t.name), ['understand', 'search_sources'])
})

test('model that answers without calling a tool is pushed to use one', async () => {
  const { chat } = script(say('Spinach is fine.'), call('search_sources', { query: 'x' }), say('Keep it steady [S1].'))
  const r = await run('spinach and warfarin?', chat)
  assert.equal(r.mode, 'agent')
})

test('invented citation is repaired once, then falls back to the source text', async () => {
  const { chat } = script(call('search_sources', { query: 'x' }), say('Yes [S9].'), say('Still wrong [S7].'))
  const r = await run('Do consistent vitamin foods matter?', chat)
  assert.equal(r.mode, 'extractive')
  assert.match(r.answer, /vitamin K/)
  assert.ok(citationsOk(r.answer, new Map([['S1', {}]])))
})

test('no evidence means no guessing', async () => {
  const empty = { definitions: [], run: async () => ({ passages: [] }) }
  const { chat } = script(call('search_sources', { query: 'x' }), say('It is fine, trust me.'))
  const r = await run('cetirizine and kiwi?', chat, { tools: empty })
  assert.equal(r.mode, 'no_evidence')
  assert.match(r.answer, /could not find/)
  assert.deepEqual(r.sources, [])
})

test('a failing tool does not crash the run', async () => {
  const { chat } = script(call('boom', {}), say('I could not check.'))
  const r = await run('q', chat)
  assert.equal(r.mode, 'no_evidence')
})

test('emergency wording skips the model entirely', async () => {
  const { chat, sent } = script(say('should not be used'))
  const r = await run('I took an overdose of paracetamol', chat)
  assert.equal(r.mode, 'emergency')
  assert.equal(sent.length, 0)
  assert.ok(isEmergency('I have chest pain') && !isEmergency('can I eat dal'))
})

test('malformed tool arguments are tolerated', async () => {
  const bad = { role: 'assistant', content: null, tool_calls: [{ id: 'c', function: { name: 'search_sources', arguments: '{oops' } }] }
  const { chat } = script(bad, say('Steady intake [S1].'))
  assert.equal((await run('q', chat)).mode, 'agent')
})

test('vector index ranks by cosine and filters by drug', () => {
  const idx = new VectorIndex([
    { _id: 'a', drug: 'x', embedding: [1, 0] }, { _id: 'b', drug: 'y', embedding: [0, 1] }, { _id: 'c', drug: 'x', embedding: [0.6, 0.8] }])
  assert.equal(idx.search([0, 1], 3)[0]._id, 'b')
  assert.deepEqual(idx.search([0, 1], 3, 'x').map(h => h._id), ['c', 'a'])
})

test('citations in lists are understood', () => {
  assert.deepEqual(citedRefs('A [S1, S2]. B [S3][S1].'), ['S1', 'S2', 'S3'])
  assert.ok(citationsOk('ok [S1, S2]', new Map([['S1', 1], ['S2', 2]])))
  assert.ok(!citationsOk('bad [S1, S5]', new Map([['S1', 1]])))
})

test('fallback picks the sentence that matches the question', () => {
  const ev = new Map([['S1', { ref: 'S1', text: 'Talk to your doctor about feeding your baby. Do not drink alcoholic beverages while taking this medication.' }]])
  const [best] = bestSentences('Can I drink alcohol with metronidazole?', ev, 1)
  assert.match(best.sent, /alcoholic/)
})

test('answer that adds an unsupported food is rewritten, then dropped to the sources if still wrong', async () => {
  const verify = async t => ({ foods: /coffee/i.test(t) ? ['coffee'] : [], drugs: [] })
  const ok = script(call('search_sources', { query: 'x' }), say('Coffee matters [S1].'), say('Keep vitamin K steady [S1].'))
  const r1 = await runAgent({ question: 'q', deps: { chat: ok.chat, tools, verify, entities: async () => ({ drugs: [], foods: [] }) } })
  assert.equal(r1.mode, 'agent'); assert.match(r1.answer, /steady/)
  const bad = script(call('search_sources', { query: 'x' }), say('Coffee matters [S1].'), say('Coffee still [S1].'))
  const r2 = await runAgent({ question: 'Do consistent vitamin foods matter?', deps: { chat: bad.chat, tools, verify, entities: async () => ({ drugs: [], foods: [] }) } })
  assert.equal(r2.mode, 'extractive')
})

test('fallback with no matching sentence says not found instead of showing unrelated text', async () => {
  const { chat } = script(call('search_sources', { query: 'x' }), say('Bad [S9].'), say('Bad again [S9].'))
  const r = await run('Is turmeric okay with apixaban?', chat)   // the fake passage is about vitamin K, nothing matches
  assert.equal(r.mode, 'no_evidence'); assert.deepEqual(r.sources, [])
})
