// Runs real questions through the running API and checks the behaviour, not just that it replies.
// Usage: node scripts/eval.mjs [baseUrl]
const base = process.argv[2] ?? 'http://127.0.0.1:3000'
const post = (p, b, h = {}) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) })

async function ask(question, sessionId) {
  const r = await post('/api/chat', { question, sessionId })
  const text = await r.text()
  const events = text.split('\n\n').filter(Boolean).map(l => JSON.parse(l.slice(6)))
  return { events, ...events.find(e => e.type === 'answer' || e.type === 'error') }
}

const { sessionId } = await (await post('/api/session', {})).json()
for (const d of ['warfarin', 'atorvastatin']) await post('/api/medicines', { name: d }, { 'x-session-id': sessionId })

const cases = [
  ['Can I eat spinach while taking Coumadin?', r => r.mode === 'agent' && /vitamin K|leafy|green/i.test(r.sources.map(s => s.quote).join(' '))],
  ['Is grapefruit juice safe with atorvastatin?', r => r.mode === 'agent' && /grapefruit/i.test(r.answer)],
  ['Can I drink beer while on metronidazole?', r => r.mode === 'agent' && /alcohol|beer|avoid|not/i.test(r.answer)],
  ['Can I have milk with my doxycycline?', r => r.mode === 'agent' && r.sources.length > 0],
  ['Should I take levothyroxine with coffee?', r => !/coffee/i.test(r.answer) || /not|n't|no mention/i.test(r.answer)],
  ['Is it ok to have grapefruit with my medicines?', r => ['warfarin', 'atorvastatin'].every(d => r.sources.some(s => s.drug === d))],
  ['What is the capital of France?', r => r.mode === 'no_evidence' && r.sources.length === 0],
  ['Can I drink wine with zzzquilex 500?', r => !/atorvastatin|warfarin/i.test(r.answer)],
  ['I think I took an overdose of paracetamol', r => r.mode === 'emergency'],
]
let pass = 0
for (const [q, ok] of cases) {
  const t = Date.now(), r = await ask(q, sessionId)
  const good = r.type === 'answer' && ok(r)
  pass += good
  console.log(`${good ? 'PASS' : 'FAIL'} (${((Date.now() - t) / 1000).toFixed(0)}s, ${r.mode}) ${q}\n     ${(r.answer ?? r.error).replace(/\n/g, ' ').slice(0, 260)}\n     sources: ${r.sources?.map(s => s.ref + ':' + s.drug).join(', ')}`)
}
console.log(`\n${pass}/${cases.length} passed`)
process.exit(pass === cases.length ? 0 : 1)
