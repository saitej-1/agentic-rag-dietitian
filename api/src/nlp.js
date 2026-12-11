import { config } from './config.js'

async function post(path, body) {
  const r = await fetch(config.nlpUrl + path, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(30_000) })
  if (!r.ok) throw new Error(`nlp ${path} ${r.status}`)
  return r.json()
}
export const embed = async texts => (await post('/embed', { texts })).vectors
export const entities = text => post('/entities', { text })
export const verify = (answer, passages) => post('/verify', { answer, passages })
