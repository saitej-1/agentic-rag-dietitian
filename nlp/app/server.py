"""Small internal HTTP service: the Node API calls it for embeddings and entity detection."""
from fastapi import FastAPI
from pydantic import BaseModel, Field
from .embed import embed
from .extract import drugs_in, foods_in, unsupported_terms

app = FastAPI(title="dietitian-nlp")

class EmbedIn(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=64)

class TextIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)

@app.get("/health")
def health():
    return {"ok": True}

@app.post("/embed")
def embed_route(body: EmbedIn):
    return {"vectors": embed([t[:2000] for t in body.texts])}

@app.post("/entities")
def entities(body: TextIn):
    return {"drugs": drugs_in(body.text), "foods": foods_in(body.text)}

class VerifyIn(BaseModel):
    answer: str = Field(min_length=1, max_length=4000)
    passages: list[str] = Field(max_length=12)

@app.post("/verify")
def verify(body: VerifyIn):
    return unsupported_terms(body.answer, body.passages)
