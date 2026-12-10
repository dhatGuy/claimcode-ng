// Build data/icd10.json from icd-src/data/icd10_v1.csv (WHO ICD-10 via cghr-toronto/icd, MIT).
// Keep rows where kind is category/modifiedcategory. Billable ("leaf") = dotted code,
// or 3-char code with no X00.* children.
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const text = await Bun.file("icd-src/data/icd10_v1.csv").text();
const rows = parseCsv(text);
const header = rows[0];
const ki = header.indexOf("kind"), ci = header.indexOf("code"), ti = header.indexOf("title");

const filtered = rows.slice(1)
  .filter((r) => r[ki] === "category" || r[ki] === "modifiedcategory")
  .map((r) => ({ code: r[ci].trim(), title: r[ti].trim() }));

const titleByCode = new Map(filtered.map((r) => [r.code, r.title]));
const hasChild = new Set<string>();
for (const r of filtered) if (r.code.includes(".")) hasChild.add(r.code.slice(0, 3));

const entries = filtered.map((r) => {
  const leaf = r.code.includes(".") || !hasChild.has(r.code);
  return {
    code: r.code,
    title: r.title,
    leaf,
    ...(r.code.includes(".") ? { parentTitle: titleByCode.get(r.code.slice(0, 3)) ?? "" } : {}),
  };
});
const billable = entries.filter((e) => e.leaf);

// Verify every scenario reference code exists and is billable.
const scenarios = await Bun.file("data/scenarios.json").json();
const refs = [...new Set(scenarios.flatMap((s: any) => s.reference as string[]))];
const byCode = new Map(entries.map((e) => [e.code, e]));
const bad = refs.filter((c) => !byCode.get(c)?.leaf);
if (bad.length) {
  console.error(`ERROR: reference codes not billable/existing: ${bad.join(", ")}`);
  process.exit(1);
}

await Bun.write("data/icd10.json", JSON.stringify(entries));
console.log(`category/modifiedcategory rows: ${entries.length}`);
console.log(`billable (leaf) codes: ${billable.length}`);
console.log(`reference codes verified billable: ${refs.length} (${refs.join(", ")})`);
