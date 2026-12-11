"""Build the knowledge base: fetch -> clean -> chunk -> embed -> MongoDB, and extract drug-food
sentences into MySQL. Run:  python -m app.ingest [--limit N]"""
import argparse, os, re
import pymongo, pymysql
from .embed import embed
from .extract import advice_type, foods_in
from .lexicon import DRUGS, FOODS
from .sources import medlineplus_index, medlineplus_sections, openfda_label, openfda_sections
from .text import chunk, sentences

MONGO_URL = os.getenv("MONGO_URL", "mongodb://127.0.0.1:27018")
MYSQL = dict(host=os.getenv("MYSQL_HOST", "127.0.0.1"), port=int(os.getenv("MYSQL_PORT", "3307")),
             user=os.getenv("MYSQL_USER", "dietitian"), password=os.getenv("MYSQL_PASSWORD", "dietitian_dev"),
             database=os.getenv("MYSQL_DATABASE", "dietitian"), autocommit=False)
# Sections that can talk about food; skip side effects, storage, etc. so retrieval stays on topic.
ML_KEEP = re.compile(r"dietary|precaution|how should|other information|warning|why is", re.I)

def seed_vocab(cur):
    for name, aliases in DRUGS.items():
        cur.execute("INSERT IGNORE INTO drugs(name) VALUES (%s)", (name,))
        cur.execute("SELECT id FROM drugs WHERE name=%s", (name,))
        did = cur.fetchone()[0]
        for a in aliases:
            cur.execute("INSERT IGNORE INTO drug_aliases(alias, drug_id) VALUES (%s,%s)", (a.lower(), did))
    for name, (cat, aliases) in FOODS.items():
        cur.execute("INSERT IGNORE INTO foods(name, category) VALUES (%s,%s)", (name, cat))
        cur.execute("SELECT id FROM foods WHERE name=%s", (name,))
        fid = cur.fetchone()[0]
        for a in aliases:
            cur.execute("INSERT IGNORE INTO food_aliases(alias, food_id) VALUES (%s,%s)", (a.lower(), fid))

def main(limit: int | None = None, sql_only: bool = False):
    mongo = pymongo.MongoClient(MONGO_URL)["dietitian"]
    db = pymysql.connect(**MYSQL)
    cur = db.cursor()
    seed_vocab(cur); db.commit()
    index = medlineplus_index()
    print(f"MedlinePlus index: {len(index)} drug pages")

    docs, found, missing = [], 0, []
    if sql_only:
        docs = list(mongo.chunks.find({}, {"embedding": 0}))
        found_drugs = []
    else:
        mongo.chunks.delete_many({})
    for generic in ([] if sql_only else list(DRUGS)[:limit]):
        names = [generic, *DRUGS[generic]]
        ml_url = next((index[n.lower()] for n in names if n.lower() in index), None)
        label = openfda_label(generic) or next((l for n in DRUGS[generic] if (l := openfda_label(n))), None)
        if not ml_url and not label:
            missing.append(generic); continue
        found += 1
        cur.execute("UPDATE drugs SET medlineplus_url=%s, openfda_set_id=%s WHERE name=%s",
                    (ml_url, (label or {}).get("set_id"), generic))
        sets = []
        if ml_url:
            sets.append(("medlineplus", ml_url, [(t, x) for t, x in medlineplus_sections(ml_url) if ML_KEEP.search(t)]))
        if label:
            sid = label.get("set_id", "")
            sets.append(("openfda", f"https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid={sid}", openfda_sections(label)))
        for source, url, sections in sets:
            for title, text in sections:
                for i, piece in enumerate(chunk(text)):
                    docs.append({"_id": f"{source[:2]}-{generic.replace(' ', '_')}-{len(docs)}", "drug": generic,
                                 "source": source, "url": url, "section": title, "text": piece})
    print(f"{found} drugs found, missing: {missing}")

    for i in range(0, 0 if sql_only else len(docs), 64):
        batch = docs[i:i + 64]
        for d, v in zip(batch, embed([f"{d['drug']}: {d['section']}. {d['text']}" for d in batch])):
            d["embedding"] = v
        mongo.chunks.insert_many(batch)
        print(f"embedded {min(i + 64, len(docs))}/{len(docs)}", end="\r")
    mongo.chunks.create_index("drug")
    print(f"\n{len(docs)} chunks {'loaded' if sql_only else 'stored'}")
    cur.execute("DELETE FROM interactions"); db.commit()

    cur.execute("SELECT name, id FROM drugs"); drug_id = dict(cur.fetchall())
    cur.execute("SELECT name, id FROM foods"); food_id = dict(cur.fetchall())
    rows = 0
    for d in docs:
        for s in sentences(d["text"]):
            for food in foods_in(s):
                if food in ("food", "diet", "water") and advice_type(s) == "mention":
                    continue  # too generic to be a useful pair unless the sentence gives advice
                cur.execute("INSERT INTO interactions(drug_id, food_id, advice_type, sentence, source, source_url, chunk_id)"
                            " VALUES (%s,%s,%s,%s,%s,%s,%s)",
                            (drug_id[d["drug"]], food_id[food], advice_type(s), s[:2000], d["source"], d["url"][:255], d["_id"]))
                rows += 1
    db.commit()
    print(f"{rows} drug-food sentences stored in MySQL")

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--limit", type=int)
    ap.add_argument("--sql-only", action="store_true", help="re-extract MySQL rows from stored chunks, no fetch or embedding")
    a = ap.parse_args()
    main(a.limit, a.sql_only)
