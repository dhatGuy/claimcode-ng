import { embedOne } from "./cf";

export type IcdEntry = { code: string; title: string; leaf: boolean; parentTitle?: string };

let entriesCache: IcdEntry[] | null = null;
export async function loadIcd(): Promise<IcdEntry[]> {
  if (!entriesCache) entriesCache = await Bun.file("data/icd10.json").json();
  return entriesCache!;
}
export function billableMap(entries: IcdEntry[]): Map<string, IcdEntry> {
  return new Map(entries.filter((e) => e.leaf).map((e) => [e.code, e]));
}
export function embedText(e: IcdEntry): string {
  return e.parentTitle && !e.title.toLowerCase().includes(e.parentTitle.toLowerCase())
    ? `${e.parentTitle}: ${e.title}`
    : e.title;
}

// --- embedding index (data/embeddings.bin, Float32, aligned with billable entries in file order) ---
type Index = { entries: IcdEntry[]; vectors: Float32Array; norms: Float32Array; dim: number };
let indexCache: Index | null = null;
export async function loadIndex(): Promise<Index> {
  if (indexCache) return indexCache;
  const entries = (await loadIcd()).filter((e) => e.leaf);
  const dim = 768;
  const vectors = new Float32Array(await Bun.file("data/embeddings.bin").arrayBuffer());
  const norms = new Float32Array(entries.length);
  for (let i = 0; i < entries.length; i++) {
    let s = 0;
    for (let j = 0; j < dim; j++) s += vectors[i * dim + j] ** 2;
    norms[i] = Math.sqrt(s) || 1;
  }
  indexCache = { entries, vectors, norms, dim };
  return indexCache;
}

function tokens(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);
}

export function keywordTop(query: string, entries: IcdEntry[], n = 5): IcdEntry[] {
  const q = new Set(tokens(query));
  const scored: { e: IcdEntry; score: number; i: number }[] = [];
  entries.forEach((e, i) => {
    let score = 0;
    for (const t of new Set(tokens(embedText(e)))) if (q.has(t)) score++;
    if (score > 0) scored.push({ e, score, i });
  });
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  return scored.slice(0, n).map((s) => s.e);
}

export async function hybridSearch(term: string): Promise<IcdEntry[]> {
  const idx = await loadIndex();
  const q = await embedOne(term);
  const qNorm = Math.sqrt(q.reduce((s, v) => s + v * v, 0)) || 1;
  const scored: { e: IcdEntry; score: number; i: number }[] = [];
  for (let i = 0; i < idx.entries.length; i++) {
    let dot = 0;
    const off = i * idx.dim;
    for (let j = 0; j < idx.dim; j++) dot += idx.vectors[off + j] * q[j];
    scored.push({ e: idx.entries[i], score: dot / (idx.norms[i] * qNorm), i });
  }
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  const seen = new Set<string>();
  const out: IcdEntry[] = [];
  for (const { e } of [...scored.slice(0, 10), ...keywordTop(term, idx.entries, 5).map((e) => ({ e }))]) {
    if (!seen.has(e.code)) {
      seen.add(e.code);
      out.push(e);
    }
  }
  return out;
}
