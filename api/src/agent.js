import { config } from './config.js'
import { DISCLAIMER, EMERGENCY_REPLY, citationsOk, citedRefs, isEmergency } from './guard.js'

const SYSTEM = `You are a careful food-and-medicine information assistant for patients. You are not a doctor.
Rules:
1. For any question about food, drink, supplements or timing with a medicine, call a tool first. Never answer from memory.
2. Use lookup_interactions for a specific medicine and food pair, and search_sources for anything broader. You may call several tools.
3. Answer in plain language, at most 120 words, using ONLY facts from tool results.
4. After each fact, cite its source id in square brackets, like [S1]. Use only ids that appeared in tool results.
5. Never give doses or tell the user to stop or change a medicine. Say to ask a doctor or pharmacist when unsure.
6. If lookup_interactions finds nothing, call search_sources before giving up. If the tools still return nothing relevant, say you could not find it in the sources.
7. If you are not sure a source supports a statement, leave the statement out. Do not mention any food or medicine that does not appear in the tool results, except to say the sources do not mention it.
8. If the question is not about food, nutrition or medicines, politely say you only help with those.`

const STOP = new Set('with while taking take that this have what does should about from your when can could would there their which'.split(' '))
// Pick the sentences from the evidence that best match the question, so a fallback answer is on topic.
export function bestSentences(question, evidence, n = 2) {
  const words = new Set((question.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter(w => !STOP.has(w)))
  const cands = []
  for (const e of evidence.values()) {
    for (const sent of e.text.split(/(?<=[.!?])\s+/)) {
      const hit = (sent.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter(w => words.has(w)).length
      if (sent.length > 25 && hit > 0) cands.push({ sent, ref: e.ref, hit })
    }
  }
  return cands.sort((a, b) => b.hit - a.hit).slice(0, n)
}

const clip = (s, n = 160) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const summarize = r => r.error ? r.error
  : r.passages ? `${r.passages.length} passage(s)` : r.found ? `${r.found.length} sentence(s)`
  : r.medicines ? `${r.medicines.length} medicine(s)` : 'ok'

export async function runAgent({ question, history = [], sessionId, deps, emit = () => {} }) {
  const { chat, tools, entities, verify = async () => ({ foods: [], drugs: [] }), profile = async () => [] } = deps
  const started = Date.now()
  const trace = []
  const log = ev => { trace.push(ev); emit(ev) }

  if (isEmergency(question)) {
    const out = { answer: EMERGENCY_REPLY, sources: [], disclaimer: DISCLAIMER, trace, mode: 'emergency' }
    log({ type: 'answer', ...out }); return out
  }

  const ctx = { evidence: new Map(), sessionId }
  let hint = ''
  try {
    const e = await entities(question)
    log({ type: 'step', name: 'understand', detail: `medicines: ${e.drugs.join(', ') || 'none'}; foods: ${e.foods.join(', ') || 'none'}` })
    if (e.drugs.length || e.foods.length) hint = `\n(Detected terms: medicines=${JSON.stringify(e.drugs)}, foods=${JSON.stringify(e.foods)}.)`
  } catch { /* hints are optional */ }

  if (sessionId) {
    const meds = await profile(sessionId).catch(() => [])
    if (meds.length) hint += `\n(Saved medicines of this user: ${JSON.stringify(meds)}. Use them ONLY if the user says "my medicines", "my tablets" or similar. Otherwise answer about the medicine the user named, even if it is not in this list.)`
  }

  const messages = [{ role: 'system', content: SYSTEM + hint },
    ...history.slice(-6).map(({ role, content }) => ({ role, content: clip(String(content), 800) })),
    { role: 'user', content: question }]

  let final = null
  for (let step = 0; step < config.maxSteps && final === null; step++) {
    const msg = await chat(messages, tools.definitions)
    if (msg.tool_calls?.length) {
      messages.push(msg)
      for (const call of msg.tool_calls) {
        let args = {}
        try { args = typeof call.function.arguments === 'string' ? JSON.parse(call.function.arguments || '{}') : call.function.arguments } catch { /* bad args handled by tool */ }
        log({ type: 'step', name: call.function.name, detail: clip(JSON.stringify(args)) })
        let result
        try { result = await tools.run(call.function.name, args, ctx) } catch (e) { result = { error: 'tool failed' }; console.error(e) }
        log({ type: 'observation', name: call.function.name, detail: summarize(result) })
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) })
      }
    } else if (ctx.evidence.size === 0 && step === 0) {
      messages.push(msg, { role: 'user', content: 'Call a tool first (search_sources or lookup_interactions) before answering.' })
    } else {
      final = String(msg.content ?? '')
    }
  }

  let text = final
  if (text !== null && ctx.evidence.size && !citationsOk(text, ctx.evidence)) {
    log({ type: 'step', name: 'verify', detail: 'citations missing or invalid, asking the model to fix them' })
    messages.push({ role: 'assistant', content: text }, { role: 'user',
      content: `Rewrite your answer. Cite sources like [S1], using only these ids: ${[...ctx.evidence.keys()].join(', ')}. Use only facts from the tool results.` })
    text = String((await chat(messages)).content ?? '')
  }

  // Check the answer against the passages it cites: no foods or medicines the sources never mention.
  const unsupported = async t => {
    const cited = citedRefs(t).map(r => ctx.evidence.get(r)?.text).filter(Boolean)
    try { const v = await verify(t, cited); return [...v.foods, ...v.drugs] } catch { return [] }
  }
  if (text !== null && ctx.evidence.size && citationsOk(text, ctx.evidence)) {
    const bad = await unsupported(text)
    if (bad.length) {
      log({ type: 'step', name: 'verify', detail: `answer mentions ${bad.join(', ')} which the sources do not support; rewriting` })
      messages.push({ role: 'assistant', content: text }, { role: 'user',
        content: `Your answer mentions ${bad.join(', ')}, which the cited sources do not say. Rewrite it using only what the sources say, keeping [S#] citations. If a source does not mention it, say so.` })
      text = String((await chat(messages)).content ?? '')
      if (!citationsOk(text, ctx.evidence) || (await unsupported(text)).length) text = null
    }
  }

  let mode = 'agent'
  if (ctx.evidence.size === 0) {
    mode = 'no_evidence'
    text = final && !/\[S\d+\]/.test(final) && /only help|not about|food, nutrition/i.test(final) ? final
      : 'I could not find this in my sources. Please ask a pharmacist or doctor.'
  } else if (text === null || !citationsOk(text, ctx.evidence)) {
    const best = bestSentences(question, ctx.evidence)
    if (best.length) {
      mode = 'extractive'
      log({ type: 'step', name: 'verify', detail: 'showing source passages directly' })
      text = best.map(c => `${c.sent} [${c.ref}]`).join('\n\n')
    } else {
      mode = 'no_evidence'   // nothing in the sources relates to the question's words
      text = 'I found the medicine in my sources, but nothing that answers this question. Please ask a pharmacist or doctor.'
      ctx.evidence.clear()
    }
  }

  const used = new Set(citedRefs(text))
  const sources = [...ctx.evidence.values()].filter(e => used.has(e.ref))
    .map(({ ref, title, url, source, drug, text: t }) => ({ ref, title, url, source, drug, quote: clip(t, 400) }))
  const out = { answer: text.trim(), sources, disclaimer: DISCLAIMER, trace, mode, ms: Date.now() - started }
  log({ type: 'answer', ...out })
  return out
}
