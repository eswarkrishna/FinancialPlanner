# Feature delivery — task checklist

This file lives **next to** [`SPEC.md`](SPEC.md). It lists **detailed tasks** for **creating a feature** and **implementing code**, aligned with **`.cursor/skills/sdd-create-feature/SKILL.md`**.

## How to use

- Mark work **done** by changing `- [ ]` to `- [x]`.
- **Option A — track on a branch:** edit this file on your feature branch; merge with checkboxes showing completion (or reset template tasks to `[ ]` in a follow-up commit if you want `main` to stay a clean template).
- **Option B — keep `main` as template:** copy the **Feature block** into your PR description or `docs/research/YYYY-MM-feature.md` and check boxes there; leave this file all `[ ]` on `main`.
- If a task is **N/A**, mark it `[x]` and add a short *italic note* on the same line, e.g. `*(N/A: no UI change)*`.

---

## Feature block (copy for each feature)

| Field | Value |
|-------|-------|
| **Feature name** | Loan-tab trust trio (RBI fee hint + crossover KPI + rate presets) |
| **SPEC sections** | §4.3.2, §4.4.1, §4.9.2, §10.108–111 |
| **Branch / PR** | `cursor/loan-trust-trio-1406` |
| **Started** | 2026-07-28 |

---

## Phase 0 — Intake & research

- [x] **0.1** Outcome. *Borrowers see RBI fee context, when principal overtakes interest, and one-click floating rate presets.*
- [x] **0.2** Assumptions. *IN-only RBI copy; presets replace rate_changes; crossover from active schedule rows.*
- [x] **0.3–0.5** Research. *`docs/research/2026-07-idea-backlog-expansion.md` A-4/A-5/A-6*

---

## Phase 1 — Requirements

- [x] **1.** SPEC v3.9: §4.3.2, §4.4.1 RBI note, §4.9.2, §10.108–111

---

## Phase 2 — Implementation

- [x] **2.** `crossover.ts`, `buildRatePresetEntries`, LoanSection / RateChangesEditor / LoanKpiStrip

---

## Phase 3 — Automated verification

- [x] **3.** Unit + LoanSection UI tests for §10.108–111

---

## Phase 4 — Feature sign-off

- [x] **4.** lint / test / build green

---

## Phase 5 — Harness & knowledge

- [x] **5.** TEST-MAP, FEATURE-ROADMAP, CHANGELOG, LEARNINGS

---

## Phase 6 — Ship

- [ ] **6.** Commit / PR
