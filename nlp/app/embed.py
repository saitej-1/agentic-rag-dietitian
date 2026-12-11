from functools import lru_cache
import numpy as np

MODEL = "BAAI/bge-small-en-v1.5"  # 384 dimensions, runs on CPU through ONNX

@lru_cache(maxsize=1)
def _model():
    from fastembed import TextEmbedding
    return TextEmbedding(MODEL)

def embed(texts: list[str]) -> list[list[float]]:
    """L2-normalised vectors, so cosine similarity is a dot product."""
    vecs = np.array(list(_model().embed(texts)), dtype=np.float32)
    vecs /= np.linalg.norm(vecs, axis=1, keepdims=True)
    return vecs.tolist()
