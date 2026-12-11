import re
from .text import sentences
from .lexicon import ADVICE_PATTERNS, DRUGS, FOODS

def _term_re(terms: list[str]) -> re.Pattern:
    terms = sorted(set(terms), key=len, reverse=True)
    return re.compile(r"(?<![\w-])(" + "|".join(re.escape(t) for t in terms) + r")(?![\w])", re.I)

_FOOD_TO_CANON = {}
for canon, (_cat, aliases) in FOODS.items():
    for a in [canon, *aliases]:
        _FOOD_TO_CANON[a.lower()] = canon
_DRUG_TO_CANON = {}
for canon, aliases in DRUGS.items():
    for a in [canon, *aliases]:
        _DRUG_TO_CANON[a.lower()] = canon

FOOD_RE = _term_re(list(_FOOD_TO_CANON))
DRUG_RE = _term_re(list(_DRUG_TO_CANON))
_ADVICE = [(label, re.compile(p, re.I)) for label, p in ADVICE_PATTERNS]

# "warfarin sodium", "losartan potassium": a salt name, not a dietary mention.
_SALTS = {"sodium", "potassium", "calcium", "magnesium"}
_PREV_WORD = re.compile(r"([\w-]+)\s+$")

def _is_salt_of_drug(text: str, m: re.Match) -> bool:
    if m.group(1).lower() not in _SALTS:
        return False
    prev = _PREV_WORD.search(text[: m.start()])
    return bool(prev) and prev.group(1).lower() in _DRUG_TO_CANON

def foods_in(text: str) -> list[str]:
    seen = []
    for m in FOOD_RE.finditer(text):
        if _is_salt_of_drug(text, m):
            continue
        c = _FOOD_TO_CANON[m.group(1).lower()]
        if c not in seen:
            seen.append(c)
    return seen

def drugs_in(text: str) -> list[str]:
    seen = []
    for m in DRUG_RE.finditer(text):
        c = _DRUG_TO_CANON[m.group(1).lower()]
        if c not in seen:
            seen.append(c)
    return seen

def advice_type(sentence: str) -> str:
    for label, rx in _ADVICE:
        if rx.search(sentence):
            return label
    return "mention"


_NEGATION = re.compile(r"\b(not|no mention|n't|cannot|couldn't|could not|does not say|nothing)\b", re.I)

def unsupported_terms(answer: str, passages: list[str]) -> dict[str, list[str]]:
    """Foods and medicines the answer asserts that none of the cited passages mention.
    A sentence that says the sources do NOT mention something is allowed."""
    ctx = " ".join(passages)
    ok_foods, ok_drugs = set(foods_in(ctx)), set(drugs_in(ctx))
    bad_foods, bad_drugs = [], []
    for sent in sentences(answer):
        if _NEGATION.search(sent):
            continue
        bad_foods += [f for f in foods_in(sent) if f not in ok_foods and f not in bad_foods]
        bad_drugs += [d for d in drugs_in(sent) if d not in ok_drugs and d not in bad_drugs]
    return {"foods": bad_foods, "drugs": bad_drugs}
