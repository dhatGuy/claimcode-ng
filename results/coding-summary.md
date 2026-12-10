# Coding evaluation (RQ1)

- Run completed: 2026-12-10T19:15:09.479Z
- Chat model: `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (temperature 0, seed 42)
- Embedding model: `@cf/baai/bge-base-en-v1.5`
- Scenarios evaluated: 30/30; reference codes: 32 (primary diagnosis = first reference code; RAG emitted codes = accepted codes only)

## Summary by system

| System | Primary exact | Primary 3-char category | Recall exact (all reference codes) | Recall 3-char category | Precision of suggested codes | Invalid / non-billable codes | Left for manual coding | Mean seconds / encounter |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Plain LLM | 15/30 (50.0%) | 27/30 (90.0%) | 16/32 (50.0%) | 29/32 (90.6%) | 16/32 (50.0%) | 5 | — | 1.51 |
| RAG (retrieve-then-rank) | 24/30 (80.0%) | 30/30 (100.0%) | 27/32 (84.4%) | 32/32 (100.0%) | 31/64 (48.4%) | 0 | 0 | 5.00 |

## Per-scenario results

| Scenario | Reference codes | Plain codes | Plain invalid codes | RAG codes | Plain primary ✓ | RAG primary ✓ |
| --- | --- | --- | --- | --- | --- | --- |
| S01 | I10 | I10 | — | I10 | ✓ | ✓ |
| S02 | E11.9, I10 | E11.9, I10 | — | E11.9, I10 | ✓ | ✓ |
| S03 | D57.0 | D57.0 | — | D57.0, D64.9, R52.0 | ✓ | ✓ |
| S04 | B50.9 | B50.0 | — | B50.8, R11, R50.9 | — | — |
| S05 | O14.1 | O14.1 | — | O14.1, O10.0, R80, R51, H53.9 | ✓ | ✓ |
| S06 | K35.8 | K35.0 | K35.0 | K35.3 | — | — |
| S07 | K40.9 | K40.1 | — | K40.9 | — | ✓ |
| S08 | N40 | N40.1 | N40.1 | N40 | — | ✓ |
| S09 | H25.9 | H25.9 | — | H25.9, H25.9 | ✓ | ✓ |
| S10 | H40.1 | H40.1 | — | H40.1 | ✓ | ✓ |
| S11 | M17.0 | M17.1 | — | M17.0 | — | ✓ |
| S12 | I11.0 | I11.0 | — | I11.0, I10, I11.0, I51.7, R60.1 | ✓ | ✓ |
| S13 | I63.9, I10 | I63.0, I10.0 | I10.0 | I63.9, I10, G81.1 | — | ✓ |
| S14 | J45.9 | J45.909 | J45.909 | J45.9, J45.9 | — | ✓ |
| S15 | B24 | B20.9 | — | B24 | — | ✓ |
| S16 | A15.0 | A15.0 | — | A15.0 | ✓ | ✓ |
| S17 | N18.9 | N18.9 | — | N18.4, I10, N27.1, N18.9, E72.2 | ✓ | — |
| S18 | D25.9 | D25.0 | — | D25.1, N92.4, R19.0, D25.1, N85.2 | — | — |
| S19 | C50.9 | C50.9 | — | C50.9 | ✓ | ✓ |
| S20 | E05.9 | E05.0 | — | E05.9 | — | ✓ |
| S21 | K80.2 | K80.0 | — | K80.2 | — | ✓ |
| S22 | G40.9 | G40.9 | — | G40.6 | ✓ | — |
| S23 | S82.2 | S82.2 | — | S82.2 | ✓ | ✓ |
| S24 | N97.9 | N97.0 | — | N97.9 | — | ✓ |
| S25 | O21.1 | O21.1 | — | O21.1 | ✓ | ✓ |
| S26 | A01.0 | A01.0 | — | A01.0, A01.0, R51, R10.4, K59.0, R00.1 | ✓ | ✓ |
| S27 | H66.9 | H65.1 | — | H66.0 | — | — |
| S28 | C61 | C61.9 | C61.9 | C61, R39.8, M54.5, R63.4 | — | ✓ |
| S29 | D50.0 | D50.0 | — | D50.0, N92.4 | ✓ | ✓ |
| S30 | N39.0 | N30.0 | — | N39.0 | — | ✓ |
