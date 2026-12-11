import re

_SENT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(])")

def clean(text: str) -> str:
    text = text.replace("\xa0", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{2,}", "\n", text)
    return text.strip()

def sentences(text: str) -> list[str]:
    out = []
    for block in clean(text).split("\n"):
        out += [s.strip() for s in _SENT.split(block) if s.strip()]
    return out

def chunk(text: str, max_chars: int = 700) -> list[str]:
    """Pack whole sentences into chunks of at most max_chars (an oversized sentence becomes its own chunk)."""
    chunks, cur = [], ""
    for s in sentences(text):
        if cur and len(cur) + 1 + len(s) > max_chars:
            chunks.append(cur)
            cur = s
        else:
            cur = f"{cur} {s}".strip()
    if cur:
        chunks.append(cur)
    return chunks
