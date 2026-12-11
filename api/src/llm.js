import { config } from './config.js'

// One chat-completions call against any OpenAI-compatible server. Returns the assistant message.
export async function chat(messages, tools) {
  const r = await fetch(config.llm.baseUrl + '/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config.llm.apiKey}` },
    body: JSON.stringify({ model: config.llm.model, messages, tools, temperature: 0.1, stream: false }),
    signal: AbortSignal.timeout(120_000),
  })
  if (!r.ok) throw new Error(`llm ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return (await r.json()).choices[0].message
}
