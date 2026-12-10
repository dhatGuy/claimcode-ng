import { chatJson } from "./cf";
import { billableMap, loadIcd, type IcdEntry } from "./icd";

export type Issue = { rule: string; message: string; fix: string; review?: boolean };
export type ClaimItem = { code: string; qty: number; unitPrice: number };
export type Claim = {
  claimId: string; enrolleeId: string; nin: string; facilityCode: string; hmo: string;
  dateOfService: string; submittedOn: string; paCode: string; diagnoses: string[];
  items: ClaimItem[]; expected: string[]; seededError: string | null;
};
export type Enrollee = {
  enrolleeId: string; nin: string; plan: string; facilityCode: string;
  coverStart: string; coverEnd: string; usage: Record<string, number>;
};
export type PaRecord = {
  paCode: string; enrolleeId: string; issuedOn: string; validUntil: string; services: string[];
};
export type TariffService = {
  code: string; name: string; price: number; paRequired: boolean;
  annualLimit?: number; notCovered?: boolean; reason?: string;
};
export type Tariff = {
  plan: string; hmo: string;
  versions: { version: string; effectiveFrom: string; effectiveTo: string | null; multiplier: number }[];
  services: TariffService[];
};
export type Ctx = {
  enrollees: Map<string, Enrollee>;
  paRecords: Map<string, PaRecord>;
  history: Claim[];
  tariff: Tariff;
  tariffMap: Map<string, TariffService>;
  billable: Map<string, IcdEntry>;
};

export async function loadValidatorCtx(): Promise<Ctx> {
  const [enrollees, claimsHist, paRecords, tariff] = await Promise.all([
    Bun.file("data/enrollees.json").json() as Promise<Enrollee[]>,
    Bun.file("data/claim-history.json").json() as Promise<Claim[]>,
    Bun.file("data/pa-records.json").json() as Promise<PaRecord[]>,
    Bun.file("data/tariff.json").json() as Promise<Tariff>,
  ]);
  return {
    enrollees: new Map(enrollees.map((e) => [e.enrolleeId, e])),
    paRecords: new Map(paRecords.map((p) => [p.paCode, p])),
    history: claimsHist,
    tariff,
    tariffMap: new Map(tariff.services.map((s) => [s.code, s])),
    billable: billableMap(await loadIcd()),
  };
}

export function priceOn(tariff: Tariff, code: string, date: string): number | null {
  const svc = tariff.services.find((s) => s.code === code);
  if (!svc) return null;
  const v = tariff.versions.find(
    (v) => date >= v.effectiveFrom && (v.effectiveTo === null || date <= v.effectiveTo),
  );
  if (!v) return null;
  return Math.round(svc.price * v.multiplier);
}
export function versionOn(tariff: Tariff, date: string) {
  return tariff.versions.find(
    (v) => date >= v.effectiveFrom && (v.effectiveTo === null || date <= v.effectiveTo),
  );
}

const serviceKey = (items: ClaimItem[]) =>
  items.map((i) => `${i.code}x${i.qty}`).sort().join(",");

export async function validateClaim(claim: Claim, ctx: Ctx, useAI: boolean): Promise<Issue[]> {
  const issues: Issue[] = [];
  const add = (rule: string, message: string, fix: string, review = false) =>
    issues.push(review ? { rule, message, fix, review: true } : { rule, message, fix });
  const dos = claim.dateOfService || "";
  const enrollee = ctx.enrollees.get(claim.enrolleeId);

  // R1 format
  if (!/^HMOA\/\d{6}\/\d{2}$/.test(claim.enrolleeId || ""))
    add("R1", `Enrollee ID "${claim.enrolleeId}" does not match the required format HMOA/NNNNNN/NN.`, "Correct the enrollee ID to the format on the enrollee card (HMOA/NNNNNN/NN).");
  if (!/^\d{11}$/.test(claim.nin || ""))
    add("R1", `NIN "${claim.nin}" must be exactly 11 digits.`, "Re-enter the enrollee's full 11-digit National Identification Number.");
  if (!claim.facilityCode?.trim())
    add("R1", "Facility code is missing.", "Enter the facility code where the service was provided.");
  if (!dos)
    add("R1", "Date of service is missing.", "Enter the date the service was provided.");

  // R2 enrolment / cover / facility
  if (!enrollee) {
    add("R2", `Enrollee "${claim.enrolleeId}" is not registered.`, "Confirm the enrollee ID, or register the enrollee before submitting.");
  } else {
    if (dos && (dos < enrollee.coverStart || dos > enrollee.coverEnd))
      add("R2", `Date of service ${dos} is outside the enrollee's cover period (${enrollee.coverStart} to ${enrollee.coverEnd}).`, "Check the date of service against the enrollee's cover period.");
    if (enrollee.facilityCode !== claim.facilityCode)
      add("R2", `Enrollee is registered at facility ${enrollee.facilityCode}, but the claim facility is "${claim.facilityCode}".`, "Submit the claim through the enrollee's registered facility, or correct the facility code.");
  }

  // R3 prior authorisation (covered, PA-required items only)
  const paItems = claim.items.filter((i) => {
    const s = ctx.tariffMap.get(i.code);
    return s && !s.notCovered && s.paRequired;
  });
  if (paItems.length) {
    if (!claim.paCode?.trim()) {
      add("R3", `Prior authorisation is required for ${paItems.map((i) => i.code).join(", ")} but no PA code is on the claim.`, "Obtain prior authorisation and add the PA code to the claim.");
    } else {
      const pa = ctx.paRecords.get(claim.paCode);
      if (!pa) {
        add("R3", `No PA record found for PA code "${claim.paCode}".`, "Check the PA code, or obtain prior authorisation before submitting.");
      } else {
        if (pa.enrolleeId !== claim.enrolleeId)
          add("R3", `PA ${claim.paCode} was issued to enrollee ${pa.enrolleeId}, not ${claim.enrolleeId}.`, "Use a PA issued to this enrollee.");
        if (dos && (dos < pa.issuedOn || dos > pa.validUntil))
          add("R3", `PA ${claim.paCode} is not valid on the date of service ${dos} (valid ${pa.issuedOn} to ${pa.validUntil}).`, "Renew the prior authorisation or check the date of service.");
        const missing = paItems.map((i) => i.code).filter((c) => !pa.services.includes(c));
        if (missing.length)
          add("R3", `PA ${claim.paCode} does not cover: ${missing.join(", ")}.`, "Request authorisation covering every PA-required service on the claim.");
      }
    }
  }

  // R4 benefit cover + annual limits
  for (const item of claim.items) {
    const svc = ctx.tariffMap.get(item.code);
    if (!svc) {
      add("R4", `Service "${item.code}" is not in the tariff.`, "Remove the unknown service code or query the HMO tariff.");
    } else if (svc.notCovered) {
      add("R4", `${svc.name} (${item.code}) is not covered under the Standard plan${svc.reason ? `: ${svc.reason}` : ""}.`, "Remove this service from the claim; it is not billable to the HMO.");
    } else if (svc.annualLimit) {
      const used = enrollee?.usage[item.code] ?? 0;
      if (used + item.qty > svc.annualLimit)
        add("R4", `${svc.name} (${item.code}) exceeds the annual limit of ${svc.annualLimit} (already used ${used}, claimed ${item.qty}).`, "Remove the excess quantity or confirm the enrollee's remaining benefit.");
    }
  }

  // R5 pricing (covered items only)
  if (dos) {
    const ver = versionOn(ctx.tariff, dos);
    for (const item of claim.items) {
      const svc = ctx.tariffMap.get(item.code);
      if (!svc || svc.notCovered) continue;
      const allowed = priceOn(ctx.tariff, item.code, dos);
      if (allowed !== null && item.unitPrice > allowed)
        add("R5", `Unit price ₦${item.unitPrice.toLocaleString()} for ${item.code} exceeds the tariff price of ₦${allowed.toLocaleString()} in force on ${dos} (${ctx.tariff.plan} ${ver?.version ?? ""}).`, `Reduce the unit price for ${item.code} to at most ₦${allowed.toLocaleString()}.`);
    }
  }

  // R6 duplicate + late submission
  const dup = ctx.history.find(
    (h) =>
      h.enrolleeId === claim.enrolleeId &&
      h.dateOfService === claim.dateOfService &&
      serviceKey(h.items) === serviceKey(claim.items),
  );
  if (dup)
    add("R6", `This is a duplicate of earlier claim ${dup.claimId} (submitted ${dup.submittedOn}) for the same enrollee, date and services.`, "Remove the duplicate claim.");
  if (dos && claim.submittedOn) {
    const days = Math.round((Date.parse(claim.submittedOn) - Date.parse(dos)) / 86400000);
    if (days > 90)
      add("R6", `Claim submitted ${claim.submittedOn}, ${days} days after the date of service ${dos} (90-day deadline exceeded).`, "Submit claims within 90 days of the date of service, or seek a late-submission waiver.");
  }

  // R7 diagnoses
  if (!claim.diagnoses?.length) {
    add("R7", "No diagnosis is recorded on the claim.", "Add the confirmed diagnosis code(s) for this encounter.");
  } else {
    for (const dx of claim.diagnoses) {
      if (!ctx.billable.has(dx))
        add("R7", `Diagnosis "${dx}" is not a billable WHO ICD-10 code.`, "Use the most specific billable code (a leaf code) for the confirmed diagnosis.");
    }
  }

  // R8 AI clinical-reasonableness flag (review only)
  if (useAI) {
    const billableDx = (claim.diagnoses ?? []).filter((d) => ctx.billable.has(d));
    const reviewItems = claim.items.filter((i) => i.code !== "CONS-SPEC");
    if (billableDx.length && reviewItems.length) {
      try {
        const data = await chatJson<{ services?: any[] }>(
          [
            {
              role: "system",
              content:
                "You check whether billed services are clinically reasonable for the billed diagnoses. Be lenient with routine tests and admission care (blood counts, electrolytes, urinalysis, scans to investigate the diagnosis, fluids and analgesia during admission). Flag only services with no plausible link to any diagnosis.",
            },
            {
              role: "user",
              content:
                `Diagnoses:\n${billableDx.map((d) => `${d} | ${ctx.billable.get(d)!.title}`).join("\n")}` +
                `\n\nServices:\n${reviewItems.map((i) => `${i.code} (${ctx.tariffMap.get(i.code)?.name ?? i.code})`).join("\n")}` +
                `\n\nFor each service return JSON: {"services":[{"service":"CODE","supported":true,"reason":"short reason"}]}`,
            },
          ],
          1024,
        );
        for (const s of data.services ?? []) {
          if (s?.supported === false) {
            const code = String(s.service ?? "").trim().toUpperCase();
            const svc = ctx.tariffMap.get(code);
            add(
              "R8",
              `${svc ? `${svc.name} (${code})` : code} may not be supported by the diagnoses: ${String(s.reason ?? "")}`,
              "Review clinically — confirm the service is indicated for the diagnoses, or remove it.",
              true,
            );
          }
        }
      } catch (e) {
        add("R8", `AI clinical check unavailable: ${e instanceof Error ? e.message : String(e)}`, "Review this claim manually.", true);
      }
    }
  }

  return issues;
}
