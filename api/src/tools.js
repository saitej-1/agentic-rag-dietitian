import { config } from './config.js'

const PRIORITY = ['avoid', 'separate', 'monitor', 'with_food', 'mention']
export const MIN_SCORE = 0.5 // below this a passage is treated as not relevant

export const definitions = [
  { type: 'function', function: {
    name: 'search_sources', description: 'Semantic search over official drug label text (MedlinePlus and FDA labels). Use for any question about food, drink, supplements or timing with a medicine.',
    parameters: { type: 'object', properties: {
      query: { type: 'string', description: 'What to look up, in plain words' },
      drug: { type: 'string', description: 'Optional generic or brand medicine name to restrict the search' } }, required: ['query'] } } },
  { type: 'function', function: {
    name: 'lookup_interactions', description: 'Look up sentences from official sources that mention both a specific medicine and a specific food, drink or supplement.',
    parameters: { type: 'object', properties: {
      drug: { type: 'string' }, food: { type: 'string' } }, required: ['drug', 'food'] } } },
  { type: 'function', function: {
    name: 'my_medicines', description: "List the medicines this user saved in their profile. Use when the user says 'my medicines' or 'my tablets'.",
    parameters: { type: 'object', properties: {} } } },
]

export function createTools({ db, index, embed }) {
  const one = async (sql, args) => (await db.query(sql, args))[0][0]

  async function resolveDrug(name) {
    const n = String(name ?? '').trim().toLowerCase()
    return (await one('SELECT id, name FROM drugs WHERE name=?', [n]))
      ?? (await one('SELECT d.id, d.name FROM drug_aliases a JOIN drugs d ON d.id=a.drug_id WHERE a.alias=?', [n]))
  }
  async function resolveFood(name) {
    const n = String(name ?? '').trim().toLowerCase()
    return (await one('SELECT id, name FROM foods WHERE LOWER(name)=?', [n]))
      ?? (await one('SELECT f.id, f.name FROM food_aliases a JOIN foods f ON f.id=a.food_id WHERE a.alias=?', [n]))
  }
  const add = (ctx, e) => {
    for (const [ref, v] of ctx.evidence) if (v.key === e.key) return ref
    const ref = `S${ctx.evidence.size + 1}`
    ctx.evidence.set(ref, { ref, ...e })
    return ref
  }

  const impl = {
    async search_sources({ query, drug }, ctx) {
      if (!query || typeof query !== 'string') return { error: 'query is required' }
      const d = drug ? await resolveDrug(drug) : null
      const [qv] = await embed([query.slice(0, 500)])
      const hits = index.search(qv, 4, d?.name).filter(h => h.score >= MIN_SCORE)
      if (!hits.length) return { passages: [], note: 'No relevant passages found.' }
      return { passages: hits.map(h => ({
        ref: add(ctx, { key: h._id, drug: h.drug, source: h.source, title: h.section, url: h.url, text: h.text }),
        medicine: h.drug, section: h.section, text: h.text.slice(0, 700) })) }
    },
    async lookup_interactions({ drug, food }, ctx) {
      const d = await resolveDrug(drug), f = await resolveFood(food)
      if (!d) return { error: `Medicine "${drug}" is not in the database.` }
      if (!f) return { error: `"${food}" is not a recognised food term. Use search_sources instead.` }
      const [rows] = await db.query(
        'SELECT MIN(id) id, advice_type, sentence, MIN(source) source, MIN(source_url) source_url FROM interactions WHERE drug_id=? AND food_id=? GROUP BY advice_type, sentence', [d.id, f.id])
      rows.sort((a, b) => PRIORITY.indexOf(a.advice_type) - PRIORITY.indexOf(b.advice_type))
      if (!rows.length) return { medicine: d.name, food: f.name, found: [], note: 'No source sentence mentions both. Call search_sources with the medicine name before giving up.' }
      return { medicine: d.name, food: f.name, found: rows.slice(0, 4).map(r => ({
        ref: add(ctx, { key: 'i' + r.id, drug: d.name, source: r.source, title: `${d.name} and ${f.name}`, url: r.source_url, text: r.sentence }),
        advice: r.advice_type, sentence: r.sentence })) }
    },
    async my_medicines(_args, ctx) {
      if (!ctx.sessionId) return { medicines: [] }
      const [rows] = await db.query('SELECT d.name FROM user_medicines m JOIN drugs d ON d.id=m.drug_id WHERE m.session_id=? ORDER BY d.name', [ctx.sessionId])
      return { medicines: rows.map(r => r.name) }
    },
  }

  return {
    definitions, resolveDrug,
    async run(name, args, ctx) {
      if (!impl[name]) return { error: `unknown tool ${name}` }
      return impl[name](args ?? {}, ctx)
    },
  }
}
