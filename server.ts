import { ragCode } from "./src/coders";
import { billableMap, loadIcd } from "./src/icd";
import { loadValidatorCtx, validateClaim, type Claim, type Tariff } from "./src/validator";

const scenarios: any[] = await Bun.file("data/scenarios.json").json();
const claims: Claim[] = await Bun.file("data/claims.json").json();
const tariff: Tariff = await Bun.file("data/tariff.json").json();
const billable = billableMap(await loadIcd());
const svcName = new Map(tariff.services.map((s) => [s.code, s.name]));
let ctx: Awaited<ReturnType<typeof loadValidatorCtx>> | null = null;

const publicClaims = claims.map((c) => ({
  claimId: c.claimId, enrolleeId: c.enrolleeId, nin: c.nin, facilityCode: c.facilityCode,
  hmo: c.hmo, dateOfService: c.dateOfService, submittedOn: c.submittedOn, paCode: c.paCode,
  diagnoses: c.diagnoses.map((d) => ({ code: d, title: billable.get(d)?.title ?? null })),
  items: c.items.map((i) => ({ ...i, name: svcName.get(i.code) ?? i.code })),
}));

Bun.serve({
  port: 3000,
  async fetch(req) {
    const url = new URL(req.url);
    try {
      if (url.pathname === "/") {
        return new Response(Bun.file("index.html"), { headers: { "content-type": "text/html" } });
      }
      if (url.pathname === "/api/scenarios") {
        return Response.json(scenarios.map(({ id, specialty, note }) => ({ id, specialty, note })));
      }
      if (url.pathname === "/api/claims") return Response.json(publicClaims);
      if (url.pathname === "/api/suggest" && req.method === "POST") {
        const body = await req.json();
        const scenario = scenarios.find((s) => s.id === body.scenarioId);
        const note = String(body.note || scenario?.note || "");
        const conditions = await ragCode(note);
        return Response.json({
          conditions: conditions.map(({ candidates, ...c }) => c),
        });
      }
      if (url.pathname === "/api/validate" && req.method === "POST") {
        const body = await req.json();
        const claim = claims.find((c) => c.claimId === body.claimId);
        if (!claim) return Response.json({ error: "claim not found" }, { status: 404 });
        ctx ??= await loadValidatorCtx();
        const issues = await validateClaim(claim, ctx, !!body.includeR8);
        return Response.json({ issues });
      }
      return new Response("not found", { status: 404 });
    } catch (e) {
      return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
    }
  },
});
console.log("ClaimCode NG prototype listening on http://localhost:3000");
