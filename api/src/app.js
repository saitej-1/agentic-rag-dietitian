import { randomUUID } from 'node:crypto'
import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { runAgent } from './agent.js'

const chatBody = z.object({
  question: z.string().trim().min(3).max(400),
  sessionId: z.string().uuid().optional(),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(2000) })).max(12).default([]),
})
const nameBody = z.object({ name: z.string().trim().min(2).max(80) })
const sessionHeader = z.string().uuid()

export function createApp({ db, mongo, tools, index, chat, entities, verify, webDir }) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"], fontSrc: ["'self'"] } } }))
  app.use(express.json({ limit: '32kb' }))
  const api = express.Router()
  api.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }))

  const needSession = async (req, res, next) => {
    const id = sessionHeader.safeParse(req.get('x-session-id'))
    if (!id.success) return res.status(400).json({ error: 'Missing or invalid x-session-id' })
    const [[row]] = await db.query('SELECT id FROM user_sessions WHERE id=?', [id.data])
    if (!row) return res.status(404).json({ error: 'Unknown session' })
    req.sessionId = id.data
    next()
  }
  const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)

  api.get('/health', wrap(async (_req, res) => {
    const [[d]] = await db.query('SELECT COUNT(*) n FROM drugs WHERE medlineplus_url IS NOT NULL OR openfda_set_id IS NOT NULL')
    const [[i]] = await db.query('SELECT COUNT(*) n FROM interactions')
    res.json({ ok: true, chunks: index.size, drugs: d.n, interactionSentences: i.n })
  }))

  api.post('/session', wrap(async (_req, res) => {
    const id = randomUUID()
    await db.query('INSERT INTO user_sessions(id) VALUES (?)', [id])
    res.status(201).json({ sessionId: id })
  }))

  api.get('/drugs', wrap(async (_req, res) => {
    const [rows] = await db.query('SELECT name FROM drugs WHERE medlineplus_url IS NOT NULL OR openfda_set_id IS NOT NULL ORDER BY name')
    res.json({ drugs: rows.map(r => r.name) })
  }))

  // Names the UI can suggest while typing: medicines and foods, each with brand or common aliases.
  let vocab = null
  api.get('/vocab', wrap(async (_req, res) => {
    if (!vocab) {
      const group = rows => { const m = new Map(); for (const r of rows) { (m.get(r.name) ?? m.set(r.name, { name: r.name, category: r.category, aliases: [] }).get(r.name)).aliases.push(...(r.alias ? [r.alias] : [])) } return [...m.values()] }
      const [d] = await db.query("SELECT d.name, 'medicine' category, a.alias FROM drugs d LEFT JOIN drug_aliases a ON a.drug_id=d.id WHERE d.medlineplus_url IS NOT NULL OR d.openfda_set_id IS NOT NULL ORDER BY d.name")
      const [f] = await db.query('SELECT f.name, f.category, a.alias FROM foods f LEFT JOIN food_aliases a ON a.food_id=f.id ORDER BY f.name')
      vocab = { drugs: group(d), foods: group(f) }
    }
    res.set('cache-control', 'public, max-age=3600').json(vocab)
  }))

  api.get('/medicines', needSession, wrap(async (req, res) => {
    const [rows] = await db.query('SELECT d.name FROM user_medicines m JOIN drugs d ON d.id=m.drug_id WHERE m.session_id=? ORDER BY d.name', [req.sessionId])
    res.json({ medicines: rows.map(r => r.name) })
  }))
  api.post('/medicines', needSession, wrap(async (req, res) => {
    const body = nameBody.safeParse(req.body)
    if (!body.success) return res.status(400).json({ error: 'name is required' })
    const drug = await tools.resolveDrug(body.data.name)
    if (!drug) return res.status(404).json({ error: `"${body.data.name}" is not in the database` })
    await db.query('INSERT IGNORE INTO user_medicines(session_id, drug_id) VALUES (?,?)', [req.sessionId, drug.id])
    res.status(201).json({ added: drug.name })
  }))
  api.delete('/medicines/:name', needSession, wrap(async (req, res) => {
    const drug = await tools.resolveDrug(req.params.name)
    if (drug) await db.query('DELETE FROM user_medicines WHERE session_id=? AND drug_id=?', [req.sessionId, drug.id])
    res.status(204).end()
  }))

  // Direct lookup with no language model: every row is a sentence from an official source.
  api.get('/check', wrap(async (req, res) => {
    const q = z.object({ drug: z.string().trim().min(2).max(80), food: z.string().trim().min(2).max(80) }).safeParse(req.query)
    if (!q.success) return res.status(400).json({ error: 'drug and food are required' })
    const ctx = { evidence: new Map() }
    const r = await tools.run('lookup_interactions', q.data, ctx)
    if (r.error) return res.status(404).json({ error: r.error })
    res.json({ medicine: r.medicine, food: r.food, results: r.found.map(f => ({ ...f, url: ctx.evidence.get(f.ref).url, source: ctx.evidence.get(f.ref).source })) })
  }))

  api.post('/chat', rateLimit({ windowMs: 60_000, limit: 12, standardHeaders: true, legacyHeaders: false }), wrap(async (req, res) => {
    const body = chatBody.safeParse(req.body)
    if (!body.success) return res.status(400).json({ error: 'Ask a question of 3 to 400 characters.' })
    res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive', 'x-accel-buffering': 'no' })
    res.flushHeaders()
    const send = ev => res.write(`data: ${JSON.stringify(ev)}\n\n`)
    let sessionId = body.data.sessionId
    if (sessionId) {
      const [[row]] = await db.query('SELECT id FROM user_sessions WHERE id=?', [sessionId])
      if (!row) sessionId = undefined
    }
    try {
      const out = await runAgent({ question: body.data.question, history: body.data.history, sessionId, deps: { chat, tools, entities, verify, profile: id => tools.run('my_medicines', {}, { sessionId: id, evidence: new Map() }).then(r => r.medicines) }, emit: ev => ev.type !== 'answer' && send(ev) })
      send({ type: 'answer', answer: out.answer, sources: out.sources, disclaimer: out.disclaimer, mode: out.mode, ms: out.ms })
      mongo.collection('traces').insertOne({ at: new Date(), question: body.data.question, mode: out.mode, ms: out.ms, trace: out.trace, answer: out.answer }).catch(() => {})
    } catch (e) {
      console.error(e)
      send({ type: 'error', error: 'The assistant is unavailable right now. Try again in a moment.' })
    }
    res.end()
  }))

  app.use('/api', api)
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }))
  app.use(express.static(webDir))
  app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ error: 'Server error' }) })
  return app
}
