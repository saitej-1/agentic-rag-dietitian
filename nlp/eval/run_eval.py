"""Retrieval eval for the Agentic RAG Dietitian.

Gold labels: for each question, every chunk of the right drug whose text matches the question's `evidence` regex.
They are fixed by phrase match, never by what a retriever returns.

Compares dense (the app's bge-small embeddings), BM25, and hybrid (reciprocal rank fusion), with and without the
drug filter the app's search_sources tool can apply.
Run from nlp/:  .venv/bin/python -m eval.run_eval
"""
import json, math, re, sys
from pathlib import Path
import numpy as np
from rank_bm25 import BM25Okapi
from app.embed import embed

HERE = Path(__file__).parent
docs = json.load(open(HERE / "corpus.json"))
qs = json.load(open(HERE / "questions.json"))
ids = [d["id"] for d in docs]
drugs = np.array([d["drug"] for d in docs])

emb_path = HERE / "chunk_embeddings.npy"
if emb_path.exists():
    E = np.load(emb_path)
else:  # same text the app embeds at ingest time
    texts = [f"{d['drug']}: {d['section']}. {d['text']}" for d in docs]
    E = np.vstack([np.array(embed(texts[i:i + 128]), dtype=np.float32) for i in range(0, len(texts), 128)])
    np.save(emb_path, E)

tok = lambda s: re.findall(r"[a-z0-9]+", s.lower())
bm25 = BM25Okapi([tok(f"{d['drug']} {d['section']} {d['text']}") for d in docs])

def dense(q, mask):
    s = E @ np.array(embed([q])[0], dtype=np.float32)
    s[~mask] = -1e9
    return np.argsort(-s)

def sparse(q, mask):
    s = np.array(bm25.get_scores(tok(q)))
    s[~mask] = -1e9
    return np.argsort(-s)

def hybrid(q, mask, k=60):
    score = {}
    for rank_list in (dense(q, mask)[:100], sparse(q, mask)[:100]):
        for r, i in enumerate(rank_list):
            score[i] = score.get(i, 0) + 1 / (k + r + 1)
    return np.array(sorted(score, key=score.get, reverse=True))

def metrics(ranked, gold, K=(1, 3, 5, 10)):
    ranked = [ids[i] for i in ranked[:10]]
    out = {f"recall@{k}": len(set(ranked[:k]) & gold) / len(gold) for k in K}
    out.update({f"hit@{k}": float(bool(set(ranked[:k]) & gold)) for k in (1, 3, 5)})
    first = next((r for r, c in enumerate(ranked, 1) if c in gold), None)
    out["mrr"] = 1 / first if first else 0.0
    dcg = sum(1 / math.log2(r + 1) for r, c in enumerate(ranked, 1) if c in gold)
    idcg = sum(1 / math.log2(r + 1) for r in range(1, min(len(gold), 10) + 1))
    out["ndcg@10"] = dcg / idcg
    return out

def run(retriever, scoped):
    rows, per_q = [], []
    for n, q in enumerate(qs):
        gold = {d["id"] for d in docs if d["drug"] == q["drug"] and re.search(q["evidence"], d["text"], re.I)}
        mask = (drugs == q["drug"]) if scoped else np.ones(len(docs), bool)
        m = metrics(retriever(q["q"], mask), gold)
        rows.append(m); per_q.append((n, q, gold, m))
    return {k: float(np.mean([r[k] for r in rows])) for k in rows[0]}, per_q

results, detail = {}, {}
for scoped in (True, False):
    for name, fn in (("dense", dense), ("bm25", sparse), ("hybrid", hybrid)):
        agg, per_q = run(fn, scoped)
        key = f"{name} | {'drug-filtered' if scoped else 'all 171 drugs'}"
        results[key], detail[key] = agg, per_q

cols = ["hit@1", "hit@3", "hit@5", "recall@5", "recall@10", "mrr", "ndcg@10"]
print(f"{len(qs)} questions, {len(docs)} chunks\n")
print(f"{'retriever':<34}" + "".join(f"{c:>10}" for c in cols))
for k, v in results.items():
    print(f"{k:<34}" + "".join(f"{v[c]:>10.3f}" for c in cols))

print("\nMisses (hit@5 = 0) for hybrid, all drugs:")
for n, q, gold, m in detail["hybrid | all 171 drugs"]:
    if m["hit@5"] == 0:
        print(f"  Q{n}: {q['q']}  (gold {sorted(gold)[:3]})")
json.dump(results, open(HERE / "results.json", "w"), indent=1)
