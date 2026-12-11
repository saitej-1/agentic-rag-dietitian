"""Fetch public drug information. Both sources are free to use: MedlinePlus (US National Library of Medicine)
and openFDA (US FDA drug labels). Responses are cached on disk and requests are spaced out."""
import hashlib, json, re, string, time
from pathlib import Path
import requests
from bs4 import BeautifulSoup

CACHE = Path(__file__).resolve().parent.parent / "data" / "cache"
UA = {"User-Agent": "agentic-rag-dietitian (student project; educational)"}
ML = "https://medlineplus.gov/druginfo/"
_last = [0.0]

def _get(url: str, params: dict | None = None, delay: float = 1.0) -> requests.Response | None:
    key = hashlib.sha1((url + json.dumps(params or {}, sort_keys=True)).encode()).hexdigest()
    path = CACHE / key
    CACHE.mkdir(parents=True, exist_ok=True)
    if path.exists():
        r = requests.Response(); r.status_code = 200; r._content = path.read_bytes(); r.url = url
        return r
    wait = delay - (time.time() - _last[0])
    if wait > 0:
        time.sleep(wait)
    r = requests.get(url, params=params, headers=UA, timeout=30)
    _last[0] = time.time()
    if r.status_code == 200:
        path.write_bytes(r.content)
        return r
    return None

def medlineplus_index() -> dict[str, str]:
    """drug name (lower case) -> page URL, from the A-Z index pages."""
    out: dict[str, str] = {}
    for letter in string.ascii_uppercase:
        r = _get(f"{ML}drug_{letter}a.html")
        if not r:
            continue
        for a in BeautifulSoup(r.text, "html.parser").select('a[href^="./meds/"]'):
            out.setdefault(a.get_text(strip=True).lower(), ML + a["href"][2:])
    return out

def medlineplus_sections(url: str) -> list[tuple[str, str]]:
    """[(section title, plain text)] for one drug page."""
    r = _get(url)
    if not r:
        return []
    soup = BeautifulSoup(r.text, "html.parser")
    out = []
    for sec in soup.select("div.section"):
        h = sec.select_one("h2")
        body = sec.select_one("div.section-body")
        if h and body:
            for br in body.find_all("br"):
                br.replace_with("\n")
            for li in body.find_all("li"):
                li.insert_before("\n- ")
            out.append((h.get_text(" ", strip=True).rstrip(":"), body.get_text(" ", strip=False)))
    return out

# openFDA label fields that talk about interactions and patient advice
OPENFDA_FIELDS = {
    "drug_interactions": "Drug interactions (label)",
    "information_for_patients": "Patient counselling (label)",
    "dosage_and_administration": "Dosage and administration (label)",
    "warnings_and_cautions": "Warnings and precautions (label)",
}

def openfda_label(generic: str) -> dict | None:
    q = f'openfda.generic_name:"{generic}"'
    r = _get("https://api.fda.gov/drug/label.json", {"search": q, "limit": 1}, delay=0.5)
    if not r:
        return None
    res = r.json().get("results") or []
    return res[0] if res else None

def openfda_sections(label: dict) -> list[tuple[str, str]]:
    out = []
    for field, title in OPENFDA_FIELDS.items():
        parts = label.get(field)
        if parts:
            text = re.sub(r"\s+", " ", " ".join(parts)).strip()
            out.append((title, text))
    return out
