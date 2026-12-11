import { attach, loadVocab } from './suggest.js'
const $ = id => document.getElementById(id)
const el = (tag, cls = '', text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text })
const KINDS = { agent: 'ANSWER', extractive: 'FROM THE LABEL', no_evidence: 'NOT FOUND', emergency: 'URGENT' }
const STEP = {
  understand: 'Read your question', lookup_interactions: 'Looked up the medicine and food pair',
  search_sources: 'Searched the drug labels', my_medicines: 'Opened your pill box', verify: 'Checked the answer against the sources',
}
let sessionId = localStorage.getItem('sid')
const history = []

async function api(path, opts = {}) {
  const r = await fetch('/api' + path, { ...opts, headers: { 'content-type': 'application/json', 'x-session-id': sessionId ?? '', ...opts.headers } })
  return r
}
async function newSession() {
  sessionId = (await (await fetch('/api/session', { method: 'POST' })).json()).sessionId
  localStorage.setItem('sid', sessionId)
}

/* ---------- pill box ---------- */
async function loadMeds() {
  let r = await api('/medicines')
  if (r.status === 404 || r.status === 400) { await newSession(); r = await api('/medicines') }
  const { medicines } = await r.json()
  const ul = $('meds'); ul.replaceChildren()
  for (const name of medicines) {
    const li = el('li', '', name)
    const x = el('button', '', '×'); x.type = 'button'; x.setAttribute('aria-label', `Remove ${name}`)
    x.onclick = async () => { await api('/medicines/' + encodeURIComponent(name), { method: 'DELETE' }); loadMeds() }
    li.append(x); ul.append(li)
  }
  if (!medicines.length) ul.append(el('li', 'none', 'none saved yet'))
  const ideas = $('ideas'); ideas.replaceChildren()
  for (const m of medicines.slice(0, 3)) for (const q of [`What foods should I avoid with ${m}?`, `Can I drink alcohol with ${m}?`]) {
    const li = el('li'), b = el('button', '', q); b.type = 'button'; b.onclick = () => ask(q); li.append(b); ideas.append(li)
  }
  $('ideashead').hidden = !medicines.length
}
$('addmed').onsubmit = async e => {
  e.preventDefault()
  const r = await api('/medicines', { method: 'POST', body: JSON.stringify({ name: $('med').value }) })
  $('medmsg').textContent = r.ok ? '' : (await r.json()).error
  if (r.ok) $('med').value = ''
  loadMeds()
}

/* ---------- quick check (no AI) ---------- */
$('check').onsubmit = async e => {
  e.preventDefault()
  const out = $('checkout'); out.replaceChildren(el('p', 'hint', 'Looking…'))
  const r = await fetch(`/api/check?drug=${encodeURIComponent($('cd').value)}&food=${encodeURIComponent($('cf').value)}`)
  const d = await r.json()
  if (!r.ok) return out.replaceChildren(el('p', 'msg', d.error))
  if (!d.results.length) return out.replaceChildren(el('p', 'hint', `No label sentence mentions ${d.medicine} and ${d.food} together.`))
  out.replaceChildren(...d.results.map(h => {
    const b = el('div', 'hit'); b.dataset.advice = h.advice
    b.append(el('small', '', `${h.advice.replace('_', ' ')} · ${h.source === 'openfda' ? 'FDA label' : 'MedlinePlus'}`), el('span', '', h.sentence))
    return b
  }))
}

/* ---------- chat ---------- */
function withCitations(text, sources) {
  const frag = document.createDocumentFragment()
  let last = 0
  for (const m of text.matchAll(/\[(S\d+(?:\s*,\s*S\d+)*)\]/g)) {
    frag.append(text.slice(last, m.index)); last = m.index + m[0].length
    for (const ref of m[1].split(/\s*,\s*/)) {
      const b = el('button', 'cite', ref); b.type = 'button'
      b.setAttribute('aria-label', `Show source ${ref}`)
      b.onclick = () => {
        const target = sources.querySelector(`[data-ref="${ref}"]`); if (!target) return
        sources.querySelectorAll('.src.on').forEach(n => n.classList.remove('on')); target.classList.add('on')
        target.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      }
      frag.append(b)
    }
  }
  frag.append(text.slice(last)); return frag
}

function renderAnswer(label, work, ev) {
  label.dataset.kind = KINDS[ev.mode] ?? 'ANSWER'
  label.classList.toggle('emergency', ev.mode === 'emergency')
  const sources = el('ul', 'sources')
  for (const s of ev.sources) {
    const li = el('li', 'src'); li.dataset.ref = s.ref
    const link = el('a', '', 'Open source ↗'); link.href = s.url; link.target = '_blank'; link.rel = 'noopener noreferrer'
    li.append(el('h3', '', `${s.ref} · ${s.drug} · ${s.source === 'openfda' ? 'FDA label' : 'MedlinePlus'}`), el('blockquote', '', `“${s.quote}”`), link)
    sources.append(li)
  }
  const how = el('details', 'how'); how.append(el('summary', '', `How it answered · ${(ev.ms / 1000).toFixed(1)}s`), work)
  const kids = [el('p', 'answer'), sources, how]
  kids[0].append(withCitations(ev.answer, sources))
  if (ev.mode === 'extractive') kids.splice(1, 0, el('p', 'note', 'The assistant’s wording could not be verified against its sources, so the relevant sentences are shown exactly as written.'))
  if (ev.mode !== 'emergency') kids.push(el('p', 'note', ev.disclaimer))
  label.replaceChildren(...kids)
}

async function ask(question) {
  $('empty').hidden = true
  const log = $('log')
  const ql = el('li'); ql.append(el('div', 'q', question)); log.append(ql)
  const li = el('li'), label = el('div', 'label'); label.dataset.kind = 'WORKING'
  const work = el('ol', 'work'); label.append(work); li.append(label); log.append(li)
  li.scrollIntoView({ behavior: 'smooth', block: 'end' })
  $('go').disabled = true
  let running = null
  const finishStep = detail => { if (running) { running.classList.remove('run'); if (detail) running.append(` → ${detail}`); running = null } }
  try {
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question, sessionId, history: history.slice(-6) }) })
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'Request failed')
    const reader = r.body.getReader(), dec = new TextDecoder()
    let buf = '', answered = false
    for (;;) {
      const { done, value } = await reader.read(); if (done) break
      buf += dec.decode(value, { stream: true })
      const parts = buf.split('\n\n'); buf = parts.pop()
      for (const p of parts) {
        const ev = JSON.parse(p.replace(/^data: /, ''))
        if (ev.type === 'step') {
          finishStep()
          running = el('li', 'run'); running.append(el('b', '', STEP[ev.name] ?? ev.name), ` ${ev.detail ?? ''}`); work.append(running)
          if (ev.name === 'understand' || ev.name === 'verify') finishStep()
        } else if (ev.type === 'observation') finishStep(ev.detail)
        else if (ev.type === 'answer') { finishStep(); answered = true; renderAnswer(label, work, ev); history.push({ role: 'user', content: question }, { role: 'assistant', content: ev.answer.replace(/\[S\d+(?:\s*,\s*S\d+)*\]/g, '') }) }
        else if (ev.type === 'error') throw new Error(ev.error)
      }
    }
    if (!answered) throw new Error('No answer received')
  } catch (e) {
    label.dataset.kind = 'ERROR'; label.replaceChildren(el('p', 'answer', e.message))
  } finally { $('go').disabled = false; li.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }
}

$('ask').onsubmit = e => { e.preventDefault(); const q = $('q').value.trim(); if (q.length >= 3) { $('q').value = ''; ask(q) } }
document.querySelectorAll('.examples button').forEach(b => b.onclick = () => ask(b.textContent))

/* ---------- start ---------- */
;(async () => {
  if (!sessionId) await newSession()
  loadMeds()
  await loadVocab()
  attach($('q'), { token: true })
  attach($('med'), { only: 'drug' })
  attach($('cd'), { only: 'drug' })
  attach($('cf'), { only: 'food' })
})()
