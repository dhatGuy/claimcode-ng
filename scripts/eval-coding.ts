// RQ1 evaluation: plain LLM coding vs retrieve-then-rank (RAG) over the 30 scenarios.
// Raw per-scenario output is saved to results/coding-raw.json as it goes and resumed from it.
// Usage: bun run eval-coding
import { CHAT_MODEL, EMBED_MODEL } from "../src/cf";
import { plainCode, ragCode } from "../src/coders";
import { billableMap, loadIcd } from "../src/icd";

const RAW = "results/coding-raw.json";
const scenarios: any[] = await Bun.file("data/scenarios.json").json();
const billable = billableMap(await loadIcd());

let entries: any[] = [];
if (await Bun.file(RAW).exists()) {
  entries = await Bun.file(RAW).json().catch(() => []);
  console.log(`resuming: ${entries.length}/${scenarios.length} scenarios already in ${RAW}`);
}
const done = new Set(entries.map((e: any) => e.id));

for (const s of scenarios) {
  if (done.has(s.id)) continue;
  const tPlain = performance.now();
  let plain: any;
  try {
    plain = { codes: await plainCode(s.note), seconds: (performance.now() - tPlain) / 1000 };
  } catch (e) {
    plain = { codes: [], seconds: (performance.now() - tPlain) / 1000, error: String(e) };
  }
  const tRag = performance.now();
  let rag: any;
  try {
    const conds = await ragCode(s.note);
    rag = {
      conditions: conds.map(({ candidates, ...c }) => c),
      seconds: (performance.now() - tRag) / 1000,
    };
  } catch (e) {
    rag = { conditions: [], seconds: (performance.now() - tRag) / 1000, error: String(e) };
  }
  entries.push({ id: s.id, specialty: s.specialty, reference: s.reference, plain, rag });
  await Bun.write(RAW, JSON.stringify(entries, null, 2));
  console.log(
    `${s.id}: plain=[${plain.codes.map((c: any) => c.code).join(",")}] rag=[${rag.conditions.map((c: any) => c.code ?? "manual").join(",")}] ${plain.seconds.toFixed(1)}s/${rag.seconds.toFixed(1)}s`,
  );
}

const cat = (code: string) => code.slice(0, 3);
const pct = (n: number, d: number) => (d ? `${(100 * n / d).toFixed(1)}%` : "—");
function metrics(sys: "plain" | "rag") {
  let primExact = 0, primCat = 0, exactHits = 0, catHits = 0, refTotal = 0;
  let suggested = 0, suggestedInRef = 0, invalid = 0, seconds = 0;
  for (const e of entries) {
    const codes: string[] =
      sys === "plain"
        ? e.plain.codes.map((c: any) => c.code)
        : e.rag.conditions.filter((c: any) => c.code).map((c: any) => c.code);
    const primary = codes[0] ?? null;
    if (primary === e.reference[0]) primExact++;
    if (primary && cat(primary) === cat(e.reference[0])) primCat++;
    for (const ref of e.reference) {
      refTotal++;
      if (codes.includes(ref)) exactHits++;
      if (codes.some((c: string) => cat(c) === cat(ref))) catHits++;
    }
    suggested += codes.length;
    suggestedInRef += codes.filter((c: string) => e.reference.includes(c)).length;
    invalid += codes.filter((c: string) => !billable.has(c)).length;
    seconds += sys === "plain" ? e.plain.seconds : e.rag.seconds;
  }
  return {
    primExact, primCat, exactHits, catHits, refTotal, suggested, suggestedInRef, invalid,
    manual: sys === "rag" ? entries.reduce((s: number, e: any) => s + e.rag.conditions.filter((c: any) => c.status === "manual coding").length, 0) : 0,
    meanSec: entries.length ? seconds / entries.length : 0,
  };
}
const p = metrics("plain"), r = metrics("rag");
const n = entries.length;

const L: string[] = [];
L.push("# Coding evaluation (RQ1)", "");
L.push(`- Run completed: ${new Date().toISOString()}`);
L.push(`- Chat model: \`${CHAT_MODEL()}\` (temperature 0, seed 42)`);
L.push(`- Embedding model: \`${EMBED_MODEL}\``);
L.push(`- Scenarios evaluated: ${n}/30; reference codes: ${p.refTotal} (primary diagnosis = first reference code; RAG emitted codes = accepted codes only)`, "");
L.push("## Summary by system", "");
L.push("| System | Primary exact | Primary 3-char category | Recall exact (all reference codes) | Recall 3-char category | Precision of suggested codes | Invalid / non-billable codes | Left for manual coding | Mean seconds / encounter |");
L.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
L.push(`| Plain LLM | ${p.primExact}/${n} (${pct(p.primExact, n)}) | ${p.primCat}/${n} (${pct(p.primCat, n)}) | ${p.exactHits}/${p.refTotal} (${pct(p.exactHits, p.refTotal)}) | ${p.catHits}/${p.refTotal} (${pct(p.catHits, p.refTotal)}) | ${p.suggestedInRef}/${p.suggested} (${pct(p.suggestedInRef, p.suggested)}) | ${p.invalid} | — | ${p.meanSec.toFixed(2)} |`);
L.push(`| RAG (retrieve-then-rank) | ${r.primExact}/${n} (${pct(r.primExact, n)}) | ${r.primCat}/${n} (${pct(r.primCat, n)}) | ${r.exactHits}/${r.refTotal} (${pct(r.exactHits, r.refTotal)}) | ${r.catHits}/${r.refTotal} (${pct(r.catHits, r.refTotal)}) | ${r.suggestedInRef}/${r.suggested} (${pct(r.suggestedInRef, r.suggested)}) | ${r.invalid} | ${r.manual} | ${r.meanSec.toFixed(2)} |`);
L.push("", "## Per-scenario results", "");
L.push("| Scenario | Reference codes | Plain codes | Plain invalid codes | RAG codes | Plain primary ✓ | RAG primary ✓ |");
L.push("| --- | --- | --- | --- | --- | --- | --- |");
for (const e of entries) {
  const plainCodes: string[] = e.plain.codes.map((c: any) => c.code);
  const plainInvalid: string[] = e.plain.codes.filter((c: any) => !c.valid).map((c: any) => c.code);
  const ragCodes: string[] = e.rag.conditions.filter((c: any) => c.code).map((c: any) => c.code);
  const manual = e.rag.conditions.filter((c: any) => c.status === "manual coding").length;
  L.push(
    `| ${e.id} | ${e.reference.join(", ")} | ${plainCodes.join(", ") || "—"} | ${plainInvalid.join(", ") || "—"} | ${ragCodes.join(", ") || "—"}${manual ? ` (${manual} manual)` : ""} | ${(plainCodes[0] ?? null) === e.reference[0] ? "✓" : "—"} | ${(ragCodes[0] ?? null) === e.reference[0] ? "✓" : "—"} |`,
  );
}
L.push("");

await Bun.write("results/coding-summary.md", L.join("\n"));
console.log(`plain primary exact ${p.primExact}/${n}, RAG primary exact ${r.primExact}/${n}; wrote results/coding-summary.md`);
