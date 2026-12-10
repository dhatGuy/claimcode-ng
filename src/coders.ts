import { chatJson } from "./cf";
import { billableMap, hybridSearch, loadIcd } from "./icd";

export type PlainCode = { code: string; title: string; evidence: string; valid: boolean };
export type RagCondition = {
  term: string;
  evidence: string;
  code: string | null;
  title: string;
  reason: string;
  status: "awaiting approval" | "manual coding";
  candidates: string[];
};

export async function plainCode(note: string): Promise<PlainCode[]> {
  const data = await chatJson<{ codes?: any[] }>(
    [
      {
        role: "system",
        content:
          "You are a medical coding expert for WHO ICD-10 (2019), not ICD-10-CM. Assign codes only for confirmed diagnoses stated in the note. Choose the most specific billable code: a 4-character code with a decimal point, or a 3-character code that has no subcategories. Order codes with the main diagnosis first. Do not code suspected, ruled-out, or merely mentioned conditions.",
      },
      {
        role: "user",
        content: `Clinical note:\n${note}\n\nReturn JSON: {"codes":[{"code":"...","title":"...","evidence":"short quote from the note"}]}`,
      },
    ],
    1024,
  );
  const billable = billableMap(await loadIcd());
  return (data.codes ?? []).map((c) => {
    const code = String(c?.code ?? "").trim().toUpperCase();
    return {
      code,
      title: String(c?.title ?? ""),
      evidence: String(c?.evidence ?? ""),
      valid: billable.has(code),
    };
  });
}

export async function extractConditions(
  note: string,
): Promise<{ term: string; evidence: string }[]> {
  const data = await chatJson<{ conditions?: any[] }>(
    [
      {
        role: "system",
        content:
          "You extract confirmed diagnoses from clinical notes for ICD-10 coding. Expand abbreviations into full clinical terms (HTN -> essential hypertension, T2DM -> type 2 diabetes mellitus, BPH -> hyperplasia of prostate). Include type, site, severity, laterality and complication or cause where stated. Exclude conditions that are ruled out or merely suspected. Put the main diagnosis first.",
      },
      {
        role: "user",
        content: `Clinical note:\n${note}\n\nReturn JSON: {"conditions":[{"term":"full clinical term","evidence":"short quote from the note"}]}`,
      },
    ],
    1024,
  );
  return (data.conditions ?? []).map((c) => ({
    term: String(c?.term ?? "").trim(),
    evidence: String(c?.evidence ?? ""),
  }));
}

export async function ragCode(note: string): Promise<RagCondition[]> {
  const billable = billableMap(await loadIcd());
  const conditions = await extractConditions(note);
  const out: RagCondition[] = [];
  for (const cond of conditions) {
    const candidates = await hybridSearch(cond.term);
    const list = candidates.map((e) => `${e.code} | ${e.title}`).join("\n");
    const pick = await chatJson<{ code?: any; reason?: any }>(
      [
        {
          role: "system",
          content:
            "You are a medical coding expert for WHO ICD-10 (2019). Choose exactly ONE code ONLY from the candidate list provided, or NONE if none fits. Do not invent codes.",
        },
        {
          role: "user",
          content: `Clinical note:\n${note}\n\nCondition: ${cond.term}\n\nCandidates:\n${list}\n\nReturn JSON: {"code":"...","reason":"short reason"}`,
        },
      ],
      512,
    );
    const code = String(pick?.code ?? "NONE").trim().toUpperCase();
    const entry = candidates.find((e) => e.code === code);
    const accepted = !!entry && billable.has(code);
    out.push({
      term: cond.term,
      evidence: cond.evidence,
      code: accepted ? code : null,
      title: entry?.title ?? "",
      reason: String(pick?.reason ?? ""),
      status: accepted ? "awaiting approval" : "manual coding",
      candidates: candidates.map((e) => e.code),
    });
  }
  return out;
}
