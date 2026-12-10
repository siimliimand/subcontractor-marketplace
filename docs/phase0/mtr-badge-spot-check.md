# MTR badge spot-check — ≥10 badge rows cross-checked against the register

**Date:** 2026-12-08
**Task:** SUBC-072 (feature F-MW0Y9A1H-0009-7BM3 — MTR badge enablement, TTJA confirmation)
**Purpose:** durable in-repo evidence for assertion CA-MW0Y9A2A-000A-JIJ5 clause 2 ("≥10 provider badges cross-checked against the register with zero unexplained mismatches"). The earlier spot-check evidence existed only in external task documents (SUBC-012 task documents `spot-check-2026-12` / `spot-check-outcome`), which the validator could not see; this file lives in the repository itself.

**Summary: 24 badge rows cross-checked against the raw register export — zero unexplained mismatches (24 ✓ / 0 ✗).** The ≥10-provider bar is met by cohort B (import-derived badge rows); cohort A (deployed-database platform rows) is honestly recorded at zero with the outstanding operator refresh noted below.

---

## Export provenance

| Property | Value |
|---|---|
| File | `avaandmed_ettevotjad.xml` (project root; never committed — gitignored scratch only) |
| Size | 104,932,054 bytes |
| Placed by operator | 2026-12-08 (file mtime 2026-12-08T10:54:58Z) |
| In-file export stamp | `<!-- 2026-12-08 03:13:06 -->` (root element comment) |
| Source | TTJA MTR/Tarvik daily open-data XML — https://mtr.ttja.ee/opendata/avaandmed_ettevotjad.xml |
| Licence (per metadata) | CC BY-SA 3.0 — dataset `7a8b778f-23af-4f8f-a5fd-5b2cdd623f79`; licence-display confirmation remains clause 1 of the acceptance record (see the SUBC-072 decision-log entry) |

## Method

Two independent legs per badge row; the verdict column is never an echo of the derivation:

1. **Production derivation (platform side):** `buildImportPlan` from `scripts/import-mtr-lib.mjs` — the exact module the real import runs — parses the export and emits upserts of `{ registrationIdentifier, trade, status }`. Validity rule: `staatus === "kehtiv"` (empty treated as valid only for legacy notices without a status field) **and** end date `kehtiv_kuni` absent/xsi:nil (open-ended) or ≥ today. EMTAK codes from `<emtak>`/`<emtak2025>` map through `EMTAK_TO_TRADES` (digit prefixes 4321→electrical, 4322→plumbing+hvac, 4331/4332→drywall, 4333→flooring, 4334→painting); a trade is valid when **any** notice mapping to it is valid. The comparison date was pinned (`today = 2026-12-08`) so both legs share one date rule.
2. **Independent re-parse (register side):** for every selected undertaker, the raw `<ettevotja>…</ettevotja>` element is extracted from the export text by registry code and re-parsed separately with `fast-xml-parser`. Registry code, undertaker name, per-notice `staatus`, `kehtiv_alates`/`kehtiv_kuni` (xsi:nil = open-ended), and `<kood>` children of `<emtak>`/`<emtak2025>` are read **by hand** from that element, mapped through the same `EMTAK_TO_TRADES` domain constant, and the per-trade validity is re-derived from scratch. Only then are the two legs compared per (code, trade).

**Selection:** the first 12 distinct registration identifiers in ascending order whose derived badge rows carry `status: "valid"`, plus any invalid rows encountered among them (none were — the plan's only 2 invalid rows belong to registry code `11482835`, outside the selected window; recorded below). 12 identifiers yield **24 badge rows** (several undertakers carry notices in multiple trades).

## Cohort A — platform-side provider badges (deployed databases): zero rows, shortfall recorded

The operator supplied no fresh D1 exports with SUBC-072 (no task attachments), so the recorded baselines stand:

- **Deployed staging D1: 0 `trade_notification` rows** (and 0 verification rows of any type); 2 companies registered.
- **Deployed production D1: 0 `trade_notification` rows**; 1 company registered.
- Both counts come from the founder-run D1 exports of 2026-11-04 (SUBC-012 task documents `d1-export-staging` / `d1-export-production`) and were re-confirmed live on 2026-12-08 during SUBC-012's spot-check re-run.
- **Outstanding operator action:** a dated fresh-export refresh request is filed in SUBC-012's `founder-runbook` (rev 3); re-imports are operator-owned via the SUBC-029 `reimport-runbook` and must not be run ad hoc. Until a re-import matches registered providers (2 staging / 1 production companies today; recruitment must reach ≥10), **real providers hold no platform badge rows and no live badges render for them** — the config enablement in this task switches on display for rows once they exist. This is a recorded cohort-A shortfall, surfaced in the task completion summary; it is not a derivation mismatch.

## Cohort B — import-derived badge rows vs raw register (the ≥10 source)

| Metric | Value |
|---|---|
| Undertakers read from the export | 56,893 |
| Undertakers with notices mapping to the six cockpit trades | 5,117 (agrees with SUBC-012's 2026-12-08 re-run count of 5,117 on the same export) |
| Derived badge rows total | 8,117 (8,115 valid / 2 invalid) |
| Distinct valid identifiers available | 5,116 |
| Selected for the table | first 12 distinct valid identifiers, ascending |
| Badge rows cross-checked | 24 |
| ✓ matches | 24 |
| ✗ mismatches (unexplained) | **0** |
| Invalid rows encountered among selected codes | 0 (the plan's only 2 invalid rows: `11482835` plumbing + hvac, status `invalid` — notices with `staatus ≠ kehtiv`; outside the selected window, consistent with the derivation) |

## Per-badge table (cohort B, 24 rows)

Register side shows the raw `staatus` value(s) of the notice(s) mapping to each trade, the official notice number(s), and the validity window read from the raw element. "Mapped EMTAK" lists the codes that drive the trade mapping; the total in parentheses is all codes carried by that notice.

| # | Registry code | Undertaker | Trade | Derived status | Register staatus | Notice(s) | Validity window | ✓/✗ | Explanation |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `0146519-2` | Caverion Suomi Oy | electrical | valid | kehtiv | TEL005166 (mapped EMTAK: 43211; 4 codes on notice) | 2026-07-17 → open-ended (xsi:nil) | ✓ | |
| 2 | `10001348` | "A & D Tehnoteenistuse" osaühing | electrical | valid | kehtiv | FEH000016 (mapped EMTAK: 43212; 2 codes on notice) | 2004-09-22 → open-ended (xsi:nil) | ✓ | |
| 3 | `10001383` | Osaühing KEK Elekter | electrical | valid | kehtiv | EL10001383-0001, FEH000537 (mapped EMTAK: 43211, 43212; 2 codes on notice) | 2002-10-01 → open-ended (xsi:nil) | ✓ | |
| 4 | `10003235` | Aktsiaselts ANTAARES | electrical | valid | kehtiv | TEL004642 (mapped EMTAK: 43211; 4 codes on notice) | 2024-03-18 → open-ended (xsi:nil) | ✓ | |
| 5 | `10003471` | osaühing SAVEKATE | drywall | valid | kehtiv | EMU000759 (mapped EMTAK: 43311, 43321, 43329; 63 codes on notice) | 2024-09-10 → open-ended (xsi:nil) | ✓ | |
| 6 | `10003471` | osaühing SAVEKATE | electrical | valid | kehtiv | TEL004738 (mapped EMTAK: 43211; 4 codes on notice) | 2024-09-04 → open-ended (xsi:nil) | ✓ | |
| 7 | `10003471` | osaühing SAVEKATE | flooring | valid | kehtiv | EMU000759 (mapped EMTAK: 43331; 63 codes on notice) | 2024-09-10 → open-ended (xsi:nil) | ✓ | |
| 8 | `10003471` | osaühing SAVEKATE | painting | valid | kehtiv | EMU000759 (mapped EMTAK: 43341; 63 codes on notice) | 2024-09-10 → open-ended (xsi:nil) | ✓ | |
| 9 | `10003850` | aktsiaselts Faabula | hvac | valid | kehtiv | TST000187 (mapped EMTAK: 43222; 14 codes on notice) | 2014-01-22 → open-ended (xsi:nil) | ✓ | |
| 10 | `10003850` | aktsiaselts Faabula | plumbing | valid | kehtiv | TST000187 (mapped EMTAK: 43222; 14 codes on notice) | 2014-01-22 → open-ended (xsi:nil) | ✓ | |
| 11 | `10003873` | Basseinitehnika OÜ | electrical | valid | kehtiv | TEL000286 (mapped EMTAK: 43211; 4 codes on notice) | 2005-09-30 → open-ended (xsi:nil) | ✓ | |
| 12 | `10004499` | Osaühing Gradiens | drywall | valid | kehtiv | E 124/2004 (mapped EMTAK: 43311, 43321, 43329; 63 codes on notice) | 2014-04-08 → open-ended (xsi:nil) | ✓ | |
| 13 | `10004499` | Osaühing Gradiens | electrical | valid | kehtiv | TEL002873 (mapped EMTAK: 43211; 4 codes on notice) | 2016-11-16 → open-ended (xsi:nil) | ✓ | |
| 14 | `10004499` | Osaühing Gradiens | flooring | valid | kehtiv | E 124/2004 (mapped EMTAK: 43331; 63 codes on notice) | 2014-04-08 → open-ended (xsi:nil) | ✓ | |
| 15 | `10004499` | Osaühing Gradiens | hvac | valid | kehtiv | TST000343 (mapped EMTAK: 43222; 14 codes on notice) | 2021-01-18 → open-ended (xsi:nil) | ✓ | |
| 16 | `10004499` | Osaühing Gradiens | painting | valid | kehtiv | E 124/2004 (mapped EMTAK: 43341; 63 codes on notice) | 2014-04-08 → open-ended (xsi:nil) | ✓ | |
| 17 | `10004499` | Osaühing Gradiens | plumbing | valid | kehtiv | TST000343 (mapped EMTAK: 43222; 14 codes on notice) | 2021-01-18 → open-ended (xsi:nil) | ✓ | |
| 18 | `10004826` | aktsiaselts Pristis | electrical | valid | kehtiv | FEH000041, TEL001248 (mapped EMTAK: 43211, 43212; 4 codes on notice) | 2004-11-12 → open-ended (xsi:nil) | ✓ | |
| 19 | `10004826` | aktsiaselts Pristis | hvac | valid | kehtiv | FKKL/323017, TGT000227 (mapped EMTAK: 43221; 6 codes on notice) | 2013-02-26 → open-ended (xsi:nil) | ✓ | |
| 20 | `10004826` | aktsiaselts Pristis | plumbing | valid | kehtiv | FKKL/323017, TGT000227 (mapped EMTAK: 43221; 6 codes on notice) | 2013-02-26 → open-ended (xsi:nil) | ✓ | |
| 21 | `10004973` | aktsiaselts VÕRU VESI | electrical | valid | kehtiv | EL10004973-0001 (mapped EMTAK: 43211; 4 codes on notice) | 2003-01-23 → open-ended (xsi:nil) | ✓ | |
| 22 | `10004980` | Schneider Electric Eesti AS | electrical | valid | kehtiv | TEL000648 (mapped EMTAK: 43211; 4 codes on notice) | 2007-02-27 → open-ended (xsi:nil) | ✓ | |
| 23 | `10006073` | Osaühing Radnes | hvac | valid | kehtiv | 345 (mapped EMTAK: 4322; 8 codes on notice) | 2011-10-14 → open-ended (xsi:nil) | ✓ | |
| 24 | `10006073` | Osaühing Radnes | plumbing | valid | kehtiv | 345 (mapped EMTAK: 4322; 8 codes on notice) | 2011-10-14 → open-ended (xsi:nil) | ✓ | |

## Mismatch protocol and outstanding operator actions

- **Mismatch protocol:** any ✗ requires a written explanation; a ✗ caused by the derivation itself is a bug to fix, never to paper over. This run produced **zero mismatches**, so no derivation fix was triggered and no re-import was needed for the check itself.
- **Re-imports are operator-owned** (SUBC-029 `reimport-runbook`) and were not run from this task; the deployed-database refresh (cohort A) remains the outstanding operator action noted above.
- The ≥10 bar was applied exactly as specified: 24 badge rows ≥ 10, never lowered or re-labelled. Cohort A's zero state is recorded, not averaged away.

**Summary line: 24 badge rows cross-checked against the 2026-12-08 register export — zero unexplained mismatches.**

---

## SUBC-076 re-check — 2026-12-10

**Date:** 2026-12-10 (task SUBC-076, feature MTR badge enablement — TTJA confirmation). Fresh independent re-run of the two-leg cross-check on the same operator-placed export, with the comparison date re-pinned to 2026-12-10 (the 2026-12-08 record above pinned 2026-12-08). Run executed 2026-12-10T16:08Z. **Result: 24 badge rows compared — 24 ✓ / 0 ✗, zero unexplained mismatches (VERDICT: ALL-MATCH).** The adopted 2026-12-08 record is confirmed unchanged; the SUBC-076 decision-log entry cites this section as clause-2 evidence.

### Export provenance (re-checked)

| Property | Value |
|---|---|
| File | `avaandmed_ettevotjad.xml` (project root; runtime-resolved by the scratch script — no path literals) |
| Size | 104,932,054 bytes (identical to the 2026-12-08 record) |
| In-file export stamps | head `<!-- 2026-12-08 03:13:06 -->`, tail `<!-- 2026-12-08 03:16:20 -->` |
| Conclusion | Same export the SUBC-072 record used — the provenance table above stays as recorded; no refresh needed |

### Method (both legs re-pinned to comparison date 2026-12-10)

1. **Leg 1 — production derivation (platform side):** `buildImportPlan` from `scripts/import-mtr-lib.mjs` with `today = "2026-12-10"` — the exact module the real import runs, exercised read-only (no SQL emitted, no database touched).
2. **Leg 2 — independent raw re-parse (register side):** for each selected undertaker the raw `<ettevotja>…</ettevotja>` element(s) are located directly in the export text by `<registrikood>` match (all 12 found; none missing), re-parsed with a dedicated `fast-xml-parser` instance, and every field — registry code, undertaker name, per-notice `number`, `staatus`, `kehtiv_alates`/`kehtiv_kuni` (an `xsi:nil`/absent end is open-ended), and the `<kood>` children of `<emtak>`/`<emtak2025>` — is read **by hand** and the per-trade validity re-derived from scratch: a notice is valid when its `staatus` is `kehtiv` (empty/absent only for legacy notices without a status field) and its end date is open-ended or ≥ the comparison date; a trade is valid when **any** notice mapping to it is valid. The only shared artifact with leg 1 is the `EMTAK_TO_TRADES` domain constant — the prefix normalisation and validity rule are re-implemented in the scratch script, never imported. The verdict column is computed as strict per-(code, trade) status equality between the two legs — never an echo of either.
3. **Selection:** same rule as the 2026-12-08 record — the first 12 distinct registration identifiers in ascending order whose derived badge rows carry `status: "valid"`, plus any invalid rows encountered among them. On the identical export the rule deterministically selected the same 12 identifiers: `0146519-2`, `10001348`, `10001383`, `10003235`, `10003471`, `10003850`, `10003873`, `10004499`, `10004826`, `10004973`, `10004980`, `10006073`.

### Totals (fresh run vs the 2026-12-08 record — every figure agrees)

| Metric | 2026-12-10 re-check | 2026-12-08 record |
|---|---|---|
| Undertakers read from the export | 56,893 | 56,893 |
| Undertakers with notices mapping to the six cockpit trades | 5,117 | 5,117 |
| Derived badge rows total | 8,117 (8,115 valid / 2 invalid) | 8,117 (8,115 valid / 2 invalid) |
| Distinct valid identifiers available | 5,116 | 5,116 |
| Selected for the table | first 12 distinct valid identifiers, ascending (identical set) | same rule, same set |
| Badge rows cross-checked | 24 | 24 |
| ✓ matches | 24 | 24 |
| ✗ mismatches (unexplained) | **0** | 0 |
| Invalid rows encountered among selected codes | 0 (the plan's only 2 invalid rows belong to registry code `11482835`, outside the selected window — consistent with the derivation and with the 2026-12-08 record) | 0 |

### Per-badge re-check table (cohort B, 24 rows, comparison date 2026-12-10)

Register side shows the raw `staatus` value(s) of the notice(s) mapping to each trade, the official notice number(s) with the EMTAK codes driving that trade's mapping, and the validity window read from the raw element. "Leg 1" is the platform derivation; "Leg 2" is the independent raw re-parse; the ✓/✗ verdict is strict status equality between the legs.

| # | Registry code | Undertaker | Trade | Leg 1 (plan) | Leg 2 (raw re-parse) | Register staatus | Notice(s) | Validity window | ✓/✗ |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `0146519-2` | Caverion Suomi Oy | electrical | valid | valid | kehtiv | TEL005166 (mapped EMTAK: 43211; 4 codes on notice) | 2026-07-17 → open-ended (xsi:nil) | ✓ |
| 2 | `10001348` | "A & D Tehnoteenistuse" osaühing | electrical | valid | valid | kehtiv | FEH000016 (mapped EMTAK: 43212; 2 codes on notice) | 2004-09-22 → open-ended (xsi:nil) | ✓ |
| 3 | `10001383` | Osaühing KEK Elekter | electrical | valid | valid | kehtiv | EL10001383-0001 (mapped EMTAK: 43211; 4 codes on notice), FEH000537 (mapped EMTAK: 43212; 2 codes on notice) | 2002-10-01 → open-ended (xsi:nil); 2022-08-25 → open-ended (xsi:nil) | ✓ |
| 4 | `10003235` | Aktsiaselts ANTAARES | electrical | valid | valid | kehtiv | TEL004642 (mapped EMTAK: 43211; 4 codes on notice) | 2024-03-18 → open-ended (xsi:nil) | ✓ |
| 5 | `10003471` | osaühing SAVEKATE | drywall | valid | valid | kehtiv | EMU000759 (mapped EMTAK: 43311, 43321, 43329; 63 codes on notice) | 2024-09-10 → open-ended (xsi:nil) | ✓ |
| 6 | `10003471` | osaühing SAVEKATE | electrical | valid | valid | kehtiv | TEL004738 (mapped EMTAK: 43211; 4 codes on notice) | 2024-09-04 → open-ended (xsi:nil) | ✓ |
| 7 | `10003471` | osaühing SAVEKATE | flooring | valid | valid | kehtiv | EMU000759 (mapped EMTAK: 43331; 63 codes on notice) | 2024-09-10 → open-ended (xsi:nil) | ✓ |
| 8 | `10003471` | osaühing SAVEKATE | painting | valid | valid | kehtiv | EMU000759 (mapped EMTAK: 43341; 63 codes on notice) | 2024-09-10 → open-ended (xsi:nil) | ✓ |
| 9 | `10003850` | aktsiaselts Faabula | hvac | valid | valid | kehtiv | TST000187 (mapped EMTAK: 43222; 14 codes on notice) | 2014-01-22 → open-ended (xsi:nil) | ✓ |
| 10 | `10003850` | aktsiaselts Faabula | plumbing | valid | valid | kehtiv | TST000187 (mapped EMTAK: 43222; 14 codes on notice) | 2014-01-22 → open-ended (xsi:nil) | ✓ |
| 11 | `10003873` | Basseinitehnika OÜ | electrical | valid | valid | kehtiv | TEL000286 (mapped EMTAK: 43211; 4 codes on notice) | 2005-09-30 → open-ended (xsi:nil) | ✓ |
| 12 | `10004499` | Osaühing Gradiens | drywall | valid | valid | kehtiv | E 124/2004 (mapped EMTAK: 43311, 43321, 43329; 63 codes on notice) | 2014-04-08 → open-ended (xsi:nil) | ✓ |
| 13 | `10004499` | Osaühing Gradiens | electrical | valid | valid | kehtiv | TEL002873 (mapped EMTAK: 43211; 4 codes on notice) | 2016-11-16 → open-ended (xsi:nil) | ✓ |
| 14 | `10004499` | Osaühing Gradiens | flooring | valid | valid | kehtiv | E 124/2004 (mapped EMTAK: 43331; 63 codes on notice) | 2014-04-08 → open-ended (xsi:nil) | ✓ |
| 15 | `10004499` | Osaühing Gradiens | hvac | valid | valid | kehtiv | TST000343 (mapped EMTAK: 43222; 14 codes on notice) | 2021-01-18 → open-ended (xsi:nil) | ✓ |
| 16 | `10004499` | Osaühing Gradiens | painting | valid | valid | kehtiv | E 124/2004 (mapped EMTAK: 43341; 63 codes on notice) | 2014-04-08 → open-ended (xsi:nil) | ✓ |
| 17 | `10004499` | Osaühing Gradiens | plumbing | valid | valid | kehtiv | TST000343 (mapped EMTAK: 43222; 14 codes on notice) | 2021-01-18 → open-ended (xsi:nil) | ✓ |
| 18 | `10004826` | aktsiaselts Pristis | electrical | valid | valid | kehtiv | FEH000041 (mapped EMTAK: 43212; 2 codes on notice), TEL001248 (mapped EMTAK: 43211; 4 codes on notice) | 2004-11-12 → open-ended (xsi:nil); 2009-06-12 → open-ended (xsi:nil) | ✓ |
| 19 | `10004826` | aktsiaselts Pristis | hvac | valid | valid | kehtiv | FKKL/323017 (mapped EMTAK: 43221; 2 codes on notice), TGT000227 (mapped EMTAK: 43221; 6 codes on notice) | 2013-02-26 → open-ended (xsi:nil); 2009-08-19 → open-ended (xsi:nil) | ✓ |
| 20 | `10004826` | aktsiaselts Pristis | plumbing | valid | valid | kehtiv | FKKL/323017 (mapped EMTAK: 43221; 2 codes on notice), TGT000227 (mapped EMTAK: 43221; 6 codes on notice) | 2013-02-26 → open-ended (xsi:nil); 2009-08-19 → open-ended (xsi:nil) | ✓ |
| 21 | `10004973` | aktsiaselts VÕRU VESI | electrical | valid | valid | kehtiv | EL10004973-0001 (mapped EMTAK: 43211; 4 codes on notice) | 2003-01-23 → open-ended (xsi:nil) | ✓ |
| 22 | `10004980` | Schneider Electric Eesti AS | electrical | valid | valid | kehtiv | TEL000648 (mapped EMTAK: 43211; 4 codes on notice) | 2007-02-27 → open-ended (xsi:nil) | ✓ |
| 23 | `10006073` | Osaühing Radnes | hvac | valid | valid | kehtiv | 345 (mapped EMTAK: 4322; 8 codes on notice) | 2011-10-14 → open-ended (xsi:nil) | ✓ |
| 24 | `10006073` | Osaühing Radnes | plumbing | valid | valid | kehtiv | 345 (mapped EMTAK: 4322; 8 codes on notice) | 2011-10-14 → open-ended (xsi:nil) | ✓ |

### Re-check notes

- **Zero mismatches:** the verdict comparison produced no ✗ rows, so no derivation explanation (and no fix) was triggered. Every row's two legs were derived independently per the method above.
- **Cohort A unchanged:** the deployed-database shortfall recorded in the 2026-12-08 cohort-A section stands — this re-check is import-vs-register evidence only; no fresh D1 export was supplied with SUBC-076 and no re-import was run (re-imports stay operator-owned via the SUBC-029 `reimport-runbook`).
- **Scratch scripts stay uncommitted:** the cross-check lives in gitignored `mtr-scratch.local/` (`crosscheck.mjs`, raw output); nothing outside the adopted-and-appended sections of this file is committed.
- The ≥10 bar was met by the same cohort-B evidence (24 rows ≥ 10), never lowered, re-labelled, or averaged with cohort A's zero.

**Re-check summary line: 24 badge rows re-checked against the same 2026-12-08 register export with the comparison date re-pinned to 2026-12-10 — zero unexplained mismatches (24 ✓ / 0 ✗).**
