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

171 drugs → 6,782 text chunks (rebuilt offline from the fetch cache by `nlp/eval/build_corpus.py`), plus the drug–food sentences stored in MySQL. The drug and food **name lists** (`nlp/app/lexicon.py`) are hand-written vocabulary; every statement the app makes comes from the fetched text. The advice label (avoid / separate / with food / monitor / mention) is assigned by wording rules and is not a clinical rating.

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

## Retrieval eval
24 plain-English questions about 14 drugs, each with an evidence phrase that the right passage must contain. The gold chunks are fixed by phrase match, not by what a retriever returns, and the questions avoid the source wording. Run it: `uv pip install -r nlp/eval/requirements.txt`, then from `nlp/`: `python -m eval.build_corpus` and `python -m eval.run_eval` (first run embeds the chunks, a few minutes).

| Retriever | hit@1 | hit@5 | recall@5 | MRR | nDCG@10 |
|---|---|---|---|---|---|
| dense (bge-small), drug-filtered, as the agent calls it | 0.833 | 0.958 | 0.917 | 0.883 | 0.881 |
| BM25, drug-filtered | 0.792 | 0.875 | 0.854 | 0.838 | 0.849 |
| hybrid (RRF), drug-filtered | 0.708 | 0.958 | 0.938 | 0.821 | 0.850 |
| dense, all 171 drugs | 0.750 | 0.917 | 0.842 | 0.814 | 0.796 |
| BM25, all 171 drugs | 0.667 | 0.792 | 0.750 | 0.718 | 0.728 |
| hybrid (RRF), all 171 drugs | 0.583 | 0.875 | 0.854 | 0.715 | 0.741 |

What the failures showed (looked at one by one, not just the averages):
- **Equal-weight hybrid did not beat dense here.** It found slightly more of the relevant chunks by rank 5 to 10, but pushed the best one lower: for "beer or wine on atorvastatin", BM25 has no word in common with "alcoholic beverages" and dragged the right chunk down. Dense alone is the best first-hit retriever on this set, so the app keeps it.
- **Brand names fail without the drug filter.** "Coumadin" and "Lipitor" do not appear in the label text, so unfiltered search for them misses. The app resolves brands through its alias lexicon first and filters by drug, which is the drug-filtered row.
- **Long chunks hide a short sentence.** The caffeine advice for phenelzine is the last sentence of a long chunk about tyramine, so the neighbouring alcohol chunk ranked first. Smaller or sentence-aware chunks are the next thing to try.

Limits of this eval: 24 questions is small (one question is about 4 points of any average), I wrote both the questions and the evidence phrases, and chunks that answer the question without containing the phrase count as misses. Treat it as a regression check, not a benchmark.

## Limits
- It reads label text; it is not a clinical decision tool, and labels are sometimes broader or narrower than the paraphrase. Always check the quoted source.
- 171 drugs. Brand-name matching only covers the aliases in the lexicon.
- Vector search is a brute-force scan in memory, fine for thousands of chunks.
- A 7B local model is sometimes verbose or over-cautious; the verification step trades some fluency for faithfulness.
- Rate limits are per server process.
