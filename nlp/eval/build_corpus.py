"""Rebuild the retrieval corpus exactly as app/ingest.py does (same fetch cache, same chunker), without MongoDB.
Run from nlp/:  .venv/bin/python -m eval.build_corpus"""
import json, re
from pathlib import Path
from app.lexicon import DRUGS
from app.sources import medlineplus_index, medlineplus_sections, openfda_label, openfda_sections
from app.text import chunk

ML_KEEP = re.compile(r"dietary|precaution|how should|other information|warning|why is", re.I)
OUT = Path(__file__).parent / "corpus.json"

def main():
    index = medlineplus_index()
    docs = []
    for generic in DRUGS:
        names = [generic, *DRUGS[generic]]
        ml_url = next((index[n.lower()] for n in names if n.lower() in index), None)
        label = openfda_label(generic) or next((l for n in DRUGS[generic] if (l := openfda_label(n))), None)
        if not ml_url and not label:
            continue
        sets = []
        if ml_url:
            sets.append(("medlineplus", ml_url, [(t, x) for t, x in medlineplus_sections(ml_url) if ML_KEEP.search(t)]))
        if label:
            sets.append(("openfda", "", openfda_sections(label)))
        for source, url, sections in sets:
            for title, text in sections:
                for piece in chunk(text):
                    docs.append({"id": f"{source[:2]}-{generic.replace(' ', '_')}-{len(docs)}", "drug": generic,
                                 "source": source, "section": title, "text": piece})
    OUT.write_text(json.dumps(docs, indent=1))
    print(len(docs), "chunks,", len({d['drug'] for d in docs}), "drugs")

if __name__ == "__main__":
    main()
