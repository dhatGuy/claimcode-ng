# Validator evaluation (RQ2)

- Run: 2026-12-10T19:16:18.525Z
- Mode: R1–R7 plus R8 AI check (@cf/meta/llama-3.3-70b-instruct-fp8-fast)
- Claims evaluated: 30 (19 with a seeded error, 11 clean)

## Headline results

- Seeded errors detected: **19/19**
- Clean claims wrongly flagged: **0/11**
- Error claims with extra rule hits: **1** (1 extra hit(s): CLM-S07 (R2))
- Mean time per claim: **2034.5 ms**

## Detection by rule

| Rule | Seeded claims | Detected |
| --- | --- | --- |
| R1 | 2 | 2 |
| R2 | 2 | 2 |
| R3 | 3 | 3 |
| R4 | 3 | 3 |
| R5 | 2 | 2 |
| R6 | 2 | 2 |
| R7 | 2 | 2 |
| R8 | 3 | 3 |

## Per-claim results

| Claim | Seeded error (expected) | Rules fired | Result |
| --- | --- | --- | --- |
| CLM-S01 | NIN truncated to 10 digits | R1 | ✓ detected |
| CLM-S02 | — | — | ✓ clean |
| CLM-S03 | prior ADM-BED-DAY usage 8 (8 + 4 claimed > annual limit 10) | R4 | ✓ detected |
| CLM-S04 | — | — | ✓ clean |
| CLM-S05 | — | — | ✓ clean |
| CLM-S06 | no PA code and no PA record for appendicectomy | R3 | ✓ detected |
| CLM-S07 | facility code empty | R1, R2 | ✓ detected |
| CLM-S08 | coverEnd 2026-09-30 (service date after cover ended) | R2 | ✓ detected |
| CLM-S09 | — | — | ✓ clean |
| CLM-S10 | identical earlier copy in claim-history.json (submittedOn 2026-11-28) | R6 | ✓ detected |
| CLM-S11 | — | — | ✓ clean |
| CLM-S12 | IMG-ECHO unit price 45000 (tariff 30000) | R5 | ✓ detected |
| CLM-S13 | PA validUntil 2026-11-01 (expired before date of service) | R3 | ✓ detected |
| CLM-S14 | — | — | ✓ clean |
| CLM-S15 | viral load not covered (natural tariff exclusion) | R4 | ✓ detected |
| CLM-S16 | — | — | ✓ clean |
| CLM-S17 | diagnoses [] | R7 | ✓ detected |
| CLM-S18 | PROC-MYOMECTOMY unit price 450000 (tariff 400000) | R5 | ✓ detected |
| CLM-S19 | PA covers only CONS-SPEC (biopsy and histology not authorised) | R3 | ✓ detected |
| CLM-S20 | add IMG-XRAY-KNEE x1 — no plausible link to thyrotoxicosis | R8 | ✓ detected |
| CLM-S21 | enrollee registered at FAC-LAG-0099, claim at FAC-LAG-0042 | R2 | ✓ detected |
| CLM-S22 | dateOfService 2026-07-15 with submittedOn 2026-12-05 (>90 days; PA issued 2026-07-15 valid to 2026-08-14) | R6 | ✓ detected |
| CLM-S23 | — | — | ✓ clean |
| CLM-S24 | HSG not covered (natural tariff exclusion) | R4 | ✓ detected |
| CLM-S25 | — | — | ✓ clean |
| CLM-S26 | add IMG-CT-HEAD x1 (also added to PA) — no plausible link to typhoid fever | R8 | ✓ detected |
| CLM-S27 | diagnoses ["H66"] (non-billable 3-char code with children) | R7 | ✓ detected |
| CLM-S28 | — | — | ✓ clean |
| CLM-S29 | — | — | ✓ clean |
| CLM-S30 | add IMG-ECHO x1 (also added to PA) — no plausible link to UTI | R8 | ✓ detected |

## Messages shown for flagged claims

### CLM-S01

- **[R1]** NIN "7000000000" must be exactly 11 digits. — Fix: Re-enter the enrollee's full 11-digit National Identification Number.

### CLM-S03

- **[R4]** Admission, ward bed-day (incl. nursing) (ADM-BED-DAY) exceeds the annual limit of 10 (already used 8, claimed 4). — Fix: Remove the excess quantity or confirm the enrollee's remaining benefit.

### CLM-S06

- **[R3]** Prior authorisation is required for PROC-APPENDICECTOMY, ADM-BED-DAY but no PA code is on the claim. — Fix: Obtain prior authorisation and add the PA code to the claim.

### CLM-S07

- **[R1]** Facility code is missing. — Fix: Enter the facility code where the service was provided.
- **[R2]** Enrollee is registered at facility FAC-LAG-0042, but the claim facility is "". — Fix: Submit the claim through the enrollee's registered facility, or correct the facility code.

### CLM-S08

- **[R2]** Date of service 2026-11-08 is outside the enrollee's cover period (2026-01-01 to 2026-09-30). — Fix: Check the date of service against the enrollee's cover period.

### CLM-S10

- **[R6]** This is a duplicate of earlier claim CLM-S10-HIST (submitted 2026-11-28) for the same enrollee, date and services. — Fix: Remove the duplicate claim.

### CLM-S12

- **[R5]** Unit price ₦45,000 for IMG-ECHO exceeds the tariff price of ₦30,000 in force on 2026-11-12 (Standard 2025-04). — Fix: Reduce the unit price for IMG-ECHO to at most ₦30,000.

### CLM-S13

- **[R3]** PA PA-S13-1311 is not valid on the date of service 2026-11-13 (valid 2026-11-13 to 2026-11-01). — Fix: Renew the prior authorisation or check the date of service.

### CLM-S15

- **[R4]** HIV viral load (LAB-VIRAL-LOAD) is not covered under the Standard plan: Provided free under national HIV programme; not billable to HMO. — Fix: Remove this service from the claim; it is not billable to the HMO.

### CLM-S17

- **[R7]** No diagnosis is recorded on the claim. — Fix: Add the confirmed diagnosis code(s) for this encounter.

### CLM-S18

- **[R5]** Unit price ₦450,000 for PROC-MYOMECTOMY exceeds the tariff price of ₦400,000 in force on 2026-11-18 (Standard 2025-04). — Fix: Reduce the unit price for PROC-MYOMECTOMY to at most ₦400,000.

### CLM-S19

- **[R3]** PA PA-S19-1911 does not cover: PROC-BIOPSY, LAB-HISTOLOGY. — Fix: Request authorisation covering every PA-required service on the claim.

### CLM-S20

- **[R8]** Knee X-ray (per knee) (IMG-XRAY-KNEE) may not be supported by the diagnoses: No plausible link to Thyrotoxicosis diagnosis — Fix: Review clinically — confirm the service is indicated for the diagnoses, or remove it. (flagged for human review)

### CLM-S21

- **[R2]** Enrollee is registered at facility FAC-LAG-0099, but the claim facility is "FAC-LAG-0042". — Fix: Submit the claim through the enrollee's registered facility, or correct the facility code.

### CLM-S22

- **[R6]** Claim submitted 2026-12-05, 143 days after the date of service 2026-07-15 (90-day deadline exceeded). — Fix: Submit claims within 90 days of the date of service, or seek a late-submission waiver.

### CLM-S24

- **[R4]** Hysterosalpingography (IMG-HSG) is not covered under the Standard plan: Infertility investigation excluded from Standard plan. — Fix: Remove this service from the claim; it is not billable to the HMO.

### CLM-S26

- **[R8]** CT scan, brain (IMG-CT-HEAD) may not be supported by the diagnoses: No direct link between typhoid fever and CT scan of the brain — Fix: Review clinically — confirm the service is indicated for the diagnoses, or remove it. (flagged for human review)

### CLM-S27

- **[R7]** Diagnosis "H66" is not a billable WHO ICD-10 code. — Fix: Use the most specific billable code (a leaf code) for the confirmed diagnosis.

### CLM-S30

- **[R8]** Malaria parasite (blood film / mRDT) (LAB-MP) may not be supported by the diagnoses: No link to urinary tract infection — Fix: Review clinically — confirm the service is indicated for the diagnoses, or remove it. (flagged for human review)
- **[R8]** Echocardiography (IMG-ECHO) may not be supported by the diagnoses: No plausible link to urinary tract infection — Fix: Review clinically — confirm the service is indicated for the diagnoses, or remove it. (flagged for human review)
