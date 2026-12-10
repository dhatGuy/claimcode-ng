# ClaimCode NG — MIT 8212 seminar prototype

Small Bun-native prototype for the paper *“Development of a Retrieval-Augmented LLM System for ICD-10 Coding and HMO Claims Validation”* (Nigeria).

> **Synthetic data only.** All patients, claims and the tariff in `data/` are invented for this
> seminar prototype. The tariff is **not** a real HMO tariff and must not be used for billing.

## Stack

- Runtime/package manager: **Bun only** (`bun run`, `bun <file>`), zero dependencies, no Node/npm.
- Server: `Bun.serve` serving `index.html`; `Bun.file`/`Bun.write` for all file I/O; `Bun.env` for config.
- AI: Cloudflare Workers AI REST (chat + BGE embeddings) — credentials in `.env` (see below).

## Setup

```sh
cp .env.example .env   # fill in CF_ACCOUNT_ID and CF_API_TOKEN (Workers AI Read + Edit)
# or copy them from a local `wrangler login` session: the OAuth token lives in
# ~/Library/Preferences/.wrangler/config/default.toml (oauth_token) on macOS.
bun run build-icd      # clone https://github.com/cghr-toronto/icd into icd-src/ first if missing
bun run make-claims    # generate enrollees/claims/PA records + the 19 seeded errors
bun run build-index    # embed all billable ICD-10 titles -> data/embeddings.bin
```

The WHO ICD-10 source CSV is from `cghr-toronto/icd` (MIT licence, copy kept at
`data/ICD10-LICENSE.txt`). `build-icd` keeps `category`/`modifiedcategory` rows (12,301) and marks
billable leaf codes (10,675) into `data/icd10.json`.

## Run

```sh
bun run eval-validator --no-ai   # deterministic rules R1-R7 sanity: expect 16/16, 0/11, 1 extra hit
bun run eval-coding              # RQ1: plain LLM vs RAG over 30 scenarios (resumable)
bun run eval-validator           # RQ2: with the R8 AI check
bun run start                    # web UI at http://localhost:3000
```

Results land in `results/` (`coding-summary.md`, `validator-summary.md`, raw JSON alongside).
`eval-coding` saves raw output after every scenario and resumes from `results/coding-raw.json`.

## Layout

- `src/cf.ts` — Workers AI client (retries, JSON extraction/repair)
- `src/icd.ts` — ICD-10 table + embedding index + hybrid (embedding + keyword) search
- `src/coders.ts` — `plainCode()` and retrieve-then-rank `ragCode()`
- `src/validator.ts` — claim rules R1–R8
- `scripts/` — `build-icd`, `build-index`, `make-claims`, `eval-coding`, `eval-validator`
- `data/` — `tariff.json` (synthetic, two versions 2024-07 @0.6× and 2025-04 @1.0×), `scenarios.json`, generated claims/enrollees/PA records/history
- `server.ts` + `index.html` — minimal demo UI for screenshots
