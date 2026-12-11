# Agentic RAG Dietitian

Ask whether a food, drink or supplement is a problem with a medicine. An agent looks the answer up in official drug labels, checks its own answer against them, and shows the exact sentences it relied on.

**Stack:** Node.js / Express REST API, Python (FastAPI) processing service, MySQL, MongoDB, a local or hosted LLM through any OpenAI-compatible endpoint. Plain HTML/CSS/JS frontend.

```
 browser ──SSE──▶ Express API ──tool calls──▶ MySQL   (drugs, foods, drug–food sentences, saved medicines)
                     │   │                └──▶ MongoDB (label text chunks + embeddings, agent traces)
                     │   └──▶ LLM (Ollama locally, or any OpenAI-compatible host)
                     └──▶ Python service: embeddings (bge-small, ONNX), entity detection, answer verification
```

## What makes it "agentic"
The model does not answer from memory. In a loop of up to 4 steps it chooses tools:

| Tool | Backed by | Use |
|---|---|---|
| `lookup_interactions(drug, food)` | MySQL | sentences from the sources that mention both |
| `search_sources(query, drug?)` | MongoDB vectors | semantic search over label text |
| `my_medicines()` | MySQL | the user's saved medicines |

Guardrails run **outside** the model, so they hold when it misbehaves:
1. Emergency wording (overdose, chest pain…) never reaches the model; it gets an emergency message.
2. Every answer must cite `[S#]` ids that were really retrieved. Bad citations get one repair attempt, then the app shows the source sentences directly.
3. The Python service checks that every food and medicine in the answer appears in the cited passages (or the answer says the sources don't mention it). Otherwise the answer is rewritten or replaced.
4. No evidence found means "I could not find this", never a guess.

## Data
Fetched once, cached on disk, ~1 request per second. No scraping of sites that block it.
- **MedlinePlus drug information** (US National Library of Medicine): sections on dietary instructions, precautions, usage.
- **openFDA drug labels**: drug interactions, patient counselling, dosage and warnings sections. Linked to DailyMed.

73 drugs → 2,976 text chunks → 930 drug–food sentences. The drug and food **name lists** (`nlp/app/lexicon.py`) are hand-written vocabulary; every statement the app makes comes from the fetched text. The advice label (avoid / separate / with food / monitor / mention) is assigned by wording rules and is not a clinical rating.

## Run it
Needs Docker, Node 20+, `uv` (or Python 3.12) and [Ollama](https://ollama.com).
```bash
ollama pull qwen2.5:7b-instruct
docker compose up -d mysql mongo
cd nlp && uv venv --python 3.12 .venv && uv pip install -r requirements.txt --python .venv/bin/python
.venv/bin/python -m app.ingest                 # fetch, embed, fill both databases (~5 min)
.venv/bin/python -m uvicorn app.server:app --port 8000 &
cd ../api && npm install && npm start          # http://localhost:3000
```
Everything in containers: `docker compose --profile app up -d --build`, then `docker compose --profile app run --rm nlp python -m app.ingest`. Server deployment: see [DEPLOY.md](DEPLOY.md).

## Tests
```bash
cd nlp && .venv/bin/python -m pytest      # chunking, entity detection, verification, HTTP service
cd api && npm test                        # agent loop with a scripted fake model, guardrails, routes
cd api && node scripts/eval.mjs           # 9 real questions through the live agent (needs the model running)
```

## Limits
- It reads label text; it is not a clinical decision tool, and labels are sometimes broader or narrower than the paraphrase. Always check the quoted source.
- 73 drugs. Brand-name matching only covers the aliases in the lexicon.
- Vector search is a brute-force scan in memory, fine for thousands of chunks.
- A 7B local model is sometimes verbose or over-cautious; the verification step trades some fluency for faithfulness.
- Rate limits are per server process.
