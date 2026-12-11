// In-memory vector index over the MongoDB chunks (about 3k x 384 floats). Embeddings are unit length, so cosine = dot.
// shortcut: brute-force scan, fine below ~50k chunks; switch to a vector database beyond that.
export class VectorIndex {
  constructor(chunks) {
    this.meta = chunks.map(({ embedding, ...m }) => m)
    this.dim = chunks[0]?.embedding.length ?? 0
    this.mat = new Float32Array(chunks.length * this.dim)
    chunks.forEach((c, i) => this.mat.set(c.embedding, i * this.dim))
  }
  get size() { return this.meta.length }
  search(q, k = 5, drug = null) {
    const hits = []
    for (let i = 0; i < this.meta.length; i++) {
      if (drug && this.meta[i].drug !== drug) continue
      let s = 0
      const o = i * this.dim
      for (let j = 0; j < this.dim; j++) s += this.mat[o + j] * q[j]
      hits.push({ ...this.meta[i], score: s })
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, k)
  }
}
