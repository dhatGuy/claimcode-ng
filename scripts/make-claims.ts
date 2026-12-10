// Generate data/enrollees.json, data/claims.json, data/pa-records.json, data/claim-history.json
// from data/scenarios.json + data/tariff.json, then apply the 19 seeded errors.
import type { Tariff } from "../src/validator";

const tariff: Tariff = await Bun.file("data/tariff.json").json();
const scenarios: any[] = await Bun.file("data/scenarios.json").json();
const price = new Map(tariff.services.map((s) => [s.code, s.price]));
const paRequired = new Set(tariff.services.filter((s) => s.paRequired).map((s) => s.code));

const enrollees: any[] = [], claims: any[] = [], pas: any[] = [];
scenarios.forEach((s, idx) => {
  const i = idx + 1;
  const n = String(i).padStart(3, "0");
  const day = String(1 + (idx % 25)).padStart(2, "0");
  const enrolleeId = `HMOA/${n}482/01`;
  const nin = String(70000000000 + idx * 1234567).slice(0, 11);
  const dos = `2026-11-${day}`;
  enrollees.push({
    enrolleeId, nin, plan: "Standard", facilityCode: "FAC-LAG-0042",
    coverStart: "2026-01-01", coverEnd: "2026-12-31", usage: {},
  });
  const items = s.services.map((v: any) => ({ code: v.code, qty: v.qty, unitPrice: price.get(v.code) ?? 0 }));
  const paCode = `PA-${s.id}-${day}11`;
  claims.push({
    claimId: `CLM-${s.id}`, enrolleeId, nin, facilityCode: "FAC-LAG-0042", hmo: "HMO-A",
    dateOfService: dos, submittedOn: "2026-12-05", paCode,
    diagnoses: [...s.reference], items, expected: [], seededError: null,
  });
  pas.push({
    paCode, enrolleeId, issuedOn: dos, validUntil: "2026-12-31",
    services: items.filter((it: any) => paRequired.has(it.code)).map((it: any) => it.code),
  });
});

// --- seeded errors (exactly one per listed claim) ---
const claimOf = (id: string) => claims.find((c) => c.claimId === `CLM-${id}`);
const enrolleeOf = (id: string) => enrollees.find((e) => e.enrolleeId === claimOf(id).enrolleeId);
const paOf = (id: string) => pas.find((p) => p.paCode === claimOf(id).paCode);
const seed = (id: string, rule: string, text: string) => {
  claimOf(id).expected = [rule];
  claimOf(id).seededError = text;
};
const addItem = (id: string, code: string, qty: number, withPa = false) => {
  claimOf(id).items.push({ code, qty, unitPrice: price.get(code) ?? 0 });
  if (withPa) paOf(id).services.push(code);
};
const history: any[] = [];

claimOf("S01").nin = claimOf("S01").nin.slice(0, 10);
seed("S01", "R1", "NIN truncated to 10 digits");
claimOf("S07").facilityCode = "";
seed("S07", "R1", "facility code empty");
enrolleeOf("S08").coverEnd = "2026-09-30";
seed("S08", "R2", "coverEnd 2026-09-30 (service date after cover ended)");
enrolleeOf("S21").facilityCode = "FAC-LAG-0099";
seed("S21", "R2", "enrollee registered at FAC-LAG-0099, claim at FAC-LAG-0042");
claimOf("S06").paCode = "";
pas.splice(pas.findIndex((p) => p.paCode.startsWith("PA-S06-")), 1);
seed("S06", "R3", "no PA code and no PA record for appendicectomy");
paOf("S13").validUntil = "2026-11-01";
seed("S13", "R3", "PA validUntil 2026-11-01 (expired before date of service)");
paOf("S19").services = ["CONS-SPEC"];
seed("S19", "R3", "PA covers only CONS-SPEC (biopsy and histology not authorised)");
seed("S24", "R4", "HSG not covered (natural tariff exclusion)");
seed("S15", "R4", "viral load not covered (natural tariff exclusion)");
enrolleeOf("S03").usage = { "ADM-BED-DAY": 8 };
seed("S03", "R4", "prior ADM-BED-DAY usage 8 (8 + 4 claimed > annual limit 10)");
claimOf("S12").items.find((it: any) => it.code === "IMG-ECHO").unitPrice = 45000;
seed("S12", "R5", "IMG-ECHO unit price 45000 (tariff 30000)");
claimOf("S18").items.find((it: any) => it.code === "PROC-MYOMECTOMY").unitPrice = 450000;
seed("S18", "R5", "PROC-MYOMECTOMY unit price 450000 (tariff 400000)");
history.push({ ...structuredClone(claimOf("S10")), claimId: "CLM-S10-HIST", submittedOn: "2026-11-28", expected: [], seededError: null });
seed("S10", "R6", "identical earlier copy in claim-history.json (submittedOn 2026-11-28)");
claimOf("S22").dateOfService = "2026-07-15";
paOf("S22").issuedOn = "2026-07-15";
paOf("S22").validUntil = "2026-08-14";
seed("S22", "R6", "dateOfService 2026-07-15 with submittedOn 2026-12-05 (>90 days; PA issued 2026-07-15 valid to 2026-08-14)");
claimOf("S17").diagnoses = [];
seed("S17", "R7", "diagnoses []");
claimOf("S27").diagnoses = ["H66"];
seed("S27", "R7", 'diagnoses ["H66"] (non-billable 3-char code with children)');
addItem("S26", "IMG-CT-HEAD", 1, true);
seed("S26", "R8", "add IMG-CT-HEAD x1 (also added to PA) — no plausible link to typhoid fever");
addItem("S20", "IMG-XRAY-KNEE", 1);
seed("S20", "R8", "add IMG-XRAY-KNEE x1 — no plausible link to thyrotoxicosis");
addItem("S30", "IMG-ECHO", 1, true);
seed("S30", "R8", "add IMG-ECHO x1 (also added to PA) — no plausible link to UTI");

await Bun.write("data/enrollees.json", JSON.stringify(enrollees, null, 2));
await Bun.write("data/claims.json", JSON.stringify(claims, null, 2));
await Bun.write("data/pa-records.json", JSON.stringify(pas, null, 2));
await Bun.write("data/claim-history.json", JSON.stringify(history, null, 2));
console.log(
  `wrote ${enrollees.length} enrollees, ${claims.length} claims, ${pas.length} PA records, ${history.length} history claim(s); seeded: ${claims.filter((c) => c.expected.length).length}, clean: ${claims.filter((c) => !c.expected.length).length}`,
);
