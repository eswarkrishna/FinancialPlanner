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
| **Feature name** | Payoff goal-seek (inverse solver) |
| **SPEC sections** | §4.4.4, §4.9, §10.104–107 |
| **Branch / PR** | `cursor/payoff-goal-seek-1406` |
| **Started** | 2026-07-27 |

---

## Phase 0 — Intake & research

- [x] **0.1** User outcome. *Borrowers enter a target payoff month and get the required monthly extra or month-1 lump.*
- [x] **0.2** Assumptions. *Keep-EMI path only; fixed-rate v3.8; bisection to ₹0.01.*
- [x] **0.3** Open questions. *(N/A — floating goal-seek deferred)*
- [x] **0.4** Spike. *(N/A — idea backlog A-1)*
- [x] **0.5** Research. *`docs/research/2026-07-idea-backlog-expansion.md`*

---

## Phase 1 — Requirements (`docs/SPEC.md`)

- [x] **1.** SPEC v3.8: §4.4.4, §4.9 panel bullet, §10.104–107.

---

## Phase 2 — Implementation (code)

- [x] **2.B** `src/lib/loan/goalSeek.ts` bisection solver
- [x] **2.C** `GoalSeekPanel` + `useLoanModels` Apply wiring
- [x] **2.D** CSS for radio fieldset / KPIs

---

## Phase 3 — Automated verification

- [x] **3.** Vitest §10.104–107 + LoanSection Apply smoke

---

## Phase 4 — Feature sign-off

- [x] **4.** `npm run test` / `lint` / `build` green on branch

---

## Phase 5 — Harness & knowledge

- [x] **5.** TEST-MAP, FEATURE-ROADMAP, CHANGELOG, LEARNINGS updates

---

## Phase 6 — Ship

- [ ] **6.** Commit / PR cite SPEC §4.4.4
