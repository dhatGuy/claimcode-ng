// Embed every billable code title once; store vectors as data/embeddings.bin (Float32).
import { embed, EMBED_MODEL } from "../src/cf";
import { embedText, loadIcd } from "../src/icd";

const entries = (await loadIcd()).filter((e) => e.leaf);
const t0 = performance.now();
const vectors = await embed(
  entries.map(embedText),
  (done, total) => {
    if (done % 1000 < 100) console.log(`embedded ${done}/${total}`);
  },
);
const dim = vectors[0]?.length ?? 0;
if (dim !== 768) throw new Error(`expected 768-dim vectors, got ${dim}`);
const out = new Float32Array(entries.length * dim);
vectors.forEach((v, i) => out.set(v, i * dim));
await Bun.write("data/embeddings.bin", out.buffer as ArrayBuffer);
console.log(
  `${EMBED_MODEL}: wrote data/embeddings.bin for ${entries.length} codes (${dim}-dim) in ${((performance.now() - t0) / 1000).toFixed(1)}s`,
);
