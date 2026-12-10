// RQ2 evaluation: run the validator over all 30 claims and write results/validator-summary.md.
// Usage: bun run eval-validator [--no-ai]   (--no-ai = deterministic rules R1-R7 only)
import { CHAT_MODEL } from "../src/cf";
import { loadValidatorCtx, validateClaim, type Claim } from "../src/validator";

const noAI = process.argv.includes("--no-ai");
const claims: Claim[] = await Bun.file("data/claims.json").json();
const ctx = await loadValidatorCtx();

type Res = { claimId: string; expected: string[]; seededError: string | null; rules: string[]; issues: any[]; ms: number };
const results: Res[] = [];
for (const claim of claims) {
  const t0 = performance.now();
  const issues = await validateClaim(claim, ctx, !noAI);
  results.push({
    claimId: claim.claimId, expected: claim.expected, seededError: claim.seededError,
    rules: [...new Set(issues.map((i) => i.rule))], issues, ms: performance.now() - t0,
  });
  console.log(`${claim.claimId}: expected=[${claim.expected}] got=[${[...new Set(issues.map((i) => i.rule))]}]`);
}

const detected = (r: Res) => r.expected.some((x) => r.rules.includes(x));
const seeded = results.filter((r) => r.expected.length > 0);
const detSeeded = noAI ? seeded.filter((r) => r.expected.some((x) => x !== "R8")) : seeded;
const detCount = detSeeded.filter(detected).length;
const clean = results.filter((r) => r.expected.length === 0);
const falseAlarms = clean.filter((r) => r.issues.length > 0);
const extraOf = (r: Res) => r.issues.filter((i) => !r.expected.includes(i.rule));
const extraTotal = seeded.reduce((s, r) => s + extraOf(r).length, 0);
const extraClaims = seeded.filter((r) => extraOf(r).length > 0);
const meanMs = results.reduce((s, r) => s + r.ms, 0) / results.length;

const lines: string[] = [];
lines.push("# Validator evaluation (RQ2)", "");
lines.push(`- Run: ${new Date().toISOString()}`);
lines.push(`- Mode: ${noAI ? "deterministic rules R1–R7 only (--no-ai)" : `R1–R7 plus R8 AI check (${CHAT_MODEL()})`}`);
lines.push(`- Claims evaluated: ${results.length} (19 with a seeded error, 11 clean)`, "");
lines.push("## Headline results", "");
lines.push(`- Seeded errors detected: **${detCount}/${detSeeded.length}**${noAI ? " (16 deterministic-seeded claims; the 3 R8-seeded claims are excluded without AI)" : ""}`);
lines.push(`- Clean claims wrongly flagged: **${falseAlarms.length}/11**`);
lines.push(`- Error claims with extra rule hits: **${extraClaims.length}** (${extraTotal} extra hit(s)${extraClaims.length ? `: ${extraClaims.map((r) => `${r.claimId} (${[...new Set(extraOf(r).map((i) => i.rule))].join(", ")})`).join("; ")}` : ""})`);
lines.push(`- Mean time per claim: **${meanMs.toFixed(1)} ms**`, "");
lines.push("## Detection by rule", "");
lines.push("| Rule | Seeded claims | Detected |");
lines.push("| --- | --- | --- |");
for (let n = 1; n <= 8; n++) {
  const rule = `R${n}`;
  const exp = seeded.filter((r) => r.expected.includes(rule));
  const det = exp.filter((r) => r.rules.includes(rule)).length;
  lines.push(`| ${rule} | ${exp.length} | ${det} |`);
}
lines.push("", "## Per-claim results", "");
lines.push("| Claim | Seeded error (expected) | Rules fired | Result |");
lines.push("| --- | --- | --- | --- |");
for (const r of results) {
  const result = r.expected.length
    ? detected(r) ? "✓ detected" : "✗ missed"
    : r.issues.length ? "✗ false alarm" : "✓ clean";
  lines.push(`| ${r.claimId} | ${r.seededError ?? "—"} | ${r.rules.join(", ") || "—"} | ${result} |`);
}
lines.push("", "## Messages shown for flagged claims", "");
for (const r of results.filter((x) => x.issues.length)) {
  lines.push(`### ${r.claimId}`, "");
  for (const i of r.issues)
    lines.push(`- **[${i.rule}]** ${i.message} — Fix: ${i.fix}${i.review ? " (flagged for human review)" : ""}`);
  lines.push("");
}

await Bun.write("results/validator-summary.md", lines.join("\n"));
await Bun.write("results/validator-raw.json", JSON.stringify(results, null, 2));
console.log(`seeded detected ${detCount}/${detSeeded.length}, clean wrongly flagged ${falseAlarms.length}/11, extra hits ${extraTotal}, mean ${meanMs.toFixed(1)}ms`);
console.log("wrote results/validator-summary.md");
