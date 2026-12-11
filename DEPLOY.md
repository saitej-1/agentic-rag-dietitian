# Deploying

The whole app is four containers (MySQL, MongoDB, Python service, Node API) plus an HTTPS proxy. It needs one place to run Docker and one language model endpoint.

## 1. A server
Any Linux VM with Docker and 2 GB RAM or more (Oracle Cloud Always Free, a small VPS, a spare machine). Point a domain's A record at it.

## 2. A language model
A 7B model on a small CPU server is too slow, so use a hosted OpenAI-compatible endpoint. Create a key with the provider you prefer and set these three values. Examples:

| Provider | LLM_BASE_URL | LLM_MODEL |
|---|---|---|
| Groq (free tier) | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |
| OpenRouter | `https://openrouter.ai/api/v1` | any model that supports tool calling |
| Your own Ollama | `http://<host>:11434/v1` | `qwen2.5:7b-instruct` |

The model must support OpenAI-style tool calling. After switching models, run `node api/scripts/eval.mjs https://your.domain` and read the answers.

## 3. Start
```bash
git clone <your repo> && cd agentic-rag-dietitian
cat > .env <<'ENV'
DOMAIN=your.domain
MYSQL_PASSWORD=<long random>
MYSQL_ROOT_PASSWORD=<long random>
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_API_KEY=<your key>
LLM_MODEL=llama-3.3-70b-versatile
ENV
F="-f docker-compose.yml -f docker-compose.prod.yml --profile app"
docker compose $F up -d --build
docker compose $F run --rm nlp python -m app.ingest     # once: fills the knowledge base (~5 min)
docker compose $F restart api                           # reload the vector index
```
Caddy gets a TLS certificate automatically. The databases and API are not exposed publicly; only ports 80 and 443 are.

## 4. Updating the knowledge base
Re-run the ingest command, then restart `api`. Cached downloads live in the `nlp_cache` volume.
