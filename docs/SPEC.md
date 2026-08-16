# FinancialPlanner — Loan Payoff Simulator

**Project:** `FinancialPlanner`  
**Canonical spec (this file):** `docs/SPEC.md`  
**Spec-driven workflow:** See `AGENTS.md`. **New feature delivery:** `.cursor/skills/sdd-create-feature/SKILL.md`. **Task checklist (check off when done):** [`TASKS.md`](TASKS.md) (this folder). **Domain implementation:** `.cursor/skills/spec-driven-financial-planner/SKILL.md`.

---

# Loan Payoff Simulator — Product & Engineering Specification

**Version:** 3.11  
**Audience:** Engineers / Cursor agents implementing the application  
**Locale:** India (INR, lakhs in UI optional)  
**US locale spec:** [`SPEC-US.md`](SPEC-US.md) — parallel requirements for US employees (401(k), mortgage, USD)  
**UK locale spec:** [`SPEC-UK.md`](SPEC-UK.md) — parallel requirements for UK employees (redundancy/JSA/SMI job-loss bridge, ISA-first equity sleeve, GBP; no early pension access)  
**Status:** Draft for implementation  
**Gap-fill backlog:** [`research/2026-07-gap-fill-competitors.md`](research/2026-07-gap-fill-competitors.md) — competitor parity items; this version ships **prepayment fee modeling** + **Reduce EMI vs Reduce Tenure** comparison (§4.4.1 / §4.9), **deterministic floating-rate resets** on the loan tab (§4.3.1), India instrument calculators (**PPF** §4.17, **SIP** §4.18, **SSY** §4.19, **Gratuity** §4.20, **Lumpsum** §4.21), **PDF amortisation export** on the loan tab, **budget chart view toggle + savings-rate bands** (§4.16.5), **loan scenario save/compare slots** (§4.9.1), **current-EMI basis for keep-EMI schedules** (§4.4.3), **payoff goal-seek** (§4.4.4), **loan-tab trust trio** (§4.3.2 / §4.4.1 / §4.9.2 — RBI fee hint, principal/interest crossover KPI, repo-cycle rate presets), **annual bonus sweep** (§4.4.5 — yearly recurring lump prepay rules), and **balance transfer / refinance comparator** (§4.22 — switch-vs-stay breakeven). Bank parity cases: [`VALIDATION.md`](VALIDATION.md).  
**SEO gap-fill:** [`research/2026-07-seo-routes-noscript.md`](research/2026-07-seo-routes-noscript.md) — path routes, per-route HTML shells, noscript, on-page content (§8 extended; §10.52–58).

---

## 1. Purpose

Build a **client-side or lightweight web application** that lets a user model a **reducing-balance loan** (home / personal / LAP-style) and compare **multiple payoff strategies**, including:

- Lump-sum prepayments from **cash**, **gold liquidation**, and **PF (Provident Fund corpus)**  
- Prepayment policies: **reduce tenure** vs **reduce EMI** (where applicable)  
- Optional **extra monthly principal** payments  
- A dedicated **unemployment + PF staged withdrawal** timeline per product rules defined in this spec  

The app must produce **transparent numbers**: amortisation tables, totals, interest paid, payoff month, and scenario comparison tables.

Optional **strategic interaction** modelling (§4.13) compares borrower, lender, household, and nature moves using the same amortisation engine as a **payoff oracle**—not a replacement for §4.3–§4.6 deterministic scenarios.

---

## 2. Glossary

| Term | Meaning |
|------|---------|
| **Lakh** | 100,000 INR (UI may accept “lakhs” and store rupees internally) |
| **PF corpus** | Employee Provident Fund balance available for modelling (user-entered) |
| **Gold value** | User-entered liquidatable value (post haircut optional field) |
| **Prepayment** | Principal reduction outside scheduled EMI |
| **Moratorium** | Out of scope unless explicitly added later |
| **Player** | Decision-maker in §4.13 (`B` borrower, `L` lender, `H` household co-decider, `N` nature) |
| **Action profile** | One chosen action per active player in a game round |
| **Payoff oracle** | Existing simulation (§4.3–§4.8, §4.12) that maps actions → INR outcomes |
| **Normal-form game** | Simultaneous choices; payoff matrix per action profile |
| **Extensive-form game** | Sequential choices; solved by backward induction when information is perfect |
| **Nash equilibrium (pure)** | Action profile where no player gains by unilateral deviation |
| **Best response** | Optimal action for one player holding others’ actions fixed |

---

## 3. User Personas

1. **Borrower optimiser:** Employed, wants to minimise interest while keeping liquidity.  
2. **Stress tester:** Wants unemployment path + staged PF withdrawals + cash runway.  
3. **Comparator:** Wants side-by-side scenarios exportable to CSV.  
4. **Strategic planner:** Wants best responses and equilibria when lender fees, household splits, or unemployment paths interact with prepay choices (§4.13).

---

## 4. Functional Requirements

### 4.1 Core inputs (global)

| Field | Type | Required | Notes |
|------|------|----------|------|
| `principal_inr` | number | yes | > 0 |
| `annual_interest_rate` | number | yes | Nominal annual %, e.g. `7.9` |
| `tenure_months` | integer | yes | e.g. `168` |
| `start_date` | date | optional | For calendar output; default “today” |
| `rounding_mode` | enum | optional | `banker` / `floor` / `ceil` — document choice in README |
| `prepayment_fee_type` | enum | optional | `none` (default) / `flat` / `percent` — loan-tab fee on lump prepays (§4.4.1) |
| `prepayment_fee_inr` | number | optional | Flat fee when type = `flat`; default `0`. Also used by §4.13 `L_FEE_FLAT`. |
| `prepayment_fee_pct` | number | optional | % of prepaid principal when type = `percent`; default `0`. Also used by §4.13 `L_FEE_PCT` (game default 1% if unset). |
| `rate_type` | enum | optional | `fixed` (default) or `floating` — see §4.3.1 |
| `rate_changes` | array | optional | When `rate_type = floating`: `{ month, annual_rate }[]` discrete resets (month ≥ 2); ignored when fixed |
| `emi_basis` | enum | optional | `baseline` (default) or `current` — which EMI keep-EMI schedules hold fixed (§4.4.3) |
| `current_emi_inr` | number | optional | Contractual EMI when `emi_basis = current`; ignored when baseline. Must be &gt; 0 to take effect. |

### 4.2 Asset inputs (for labelling & constraints, not all are auto-spent)

| Field | Type | Required |
|------|------|----------|
| `cash_inr` | number | no |
| `pf_corpus_inr` | number | no |
| `gold_liquid_inr` | number | no |
| `gold_haircut_pct` | number | no | 0–100 applied to gold if user enables |
| `monthly_cash_to_loan_inr` | number | no | Recurring INR applied as **extra principal** after each month’s scheduled EMI (§4.5). v1 UI label: “Monthly cash to loan”; does **not** deduct living expenses—use §4.8 for budgeted cashflow. |
| `monthly_salary_inr` | number | no | Optional stress-test: INR routed as **extra principal** after EMI in scenarios that include salary sweep (`BASE_PLUS_SALARY_SWEEP`, prepay rows, §4.8 when configured). **Excluded from `BASE`.** v1 UI label: “Monthly salary”. |

### 4.3 Baseline computation

- Compute **monthly rate**: \( r = \frac{\text{annual\_rate}}{100 \times 12} \)  
- Compute **EMI** (standard annuity):

\[
\text{EMI} = P \cdot \frac{r(1+r)^n}{(1+r)^n - 1}
\]

- Generate **month-by-month schedule** for baseline: opening balance, interest portion, principal portion, closing balance.  
- Totals: **total paid**, **total interest**, **payoff month index**.

#### 4.3.1 Floating interest rate (deterministic)

When `rate_type = floating`, the loan uses a **piecewise-constant** annual nominal rate:

- Month **1** uses `annual_interest_rate` as the initial rate.
- Each entry in `rate_changes` is `{ month: M, annual_rate: R }` where `M` is an integer **≥ 2** and **≤ tenure_months**. From the **start** of month `M` onward (before EMI interest accrual), the annual rate becomes `R` until a later change supersedes it.
- Changes must be sorted by ascending `month`; duplicate months are invalid (validation error).
- On any month where the annual rate **changes** from the prior month, **EMI is recomputed** as `computeEmi(opening_balance, new_rate, remaining_months)` where `remaining_months = tenure_months − month + 1` (same reset rule as `recompute_emi_keep_tenure` at a rate reset — matches typical Indian floating home-loan behaviour).
- When `rate_type = fixed`, `rate_changes` is ignored and §4.3 baseline behaviour is unchanged.
- Floating rate applies to **baseline** amortisation and all loan-tab schedules that share the same principal/tenure engine (including prepay scenarios). Not stochastic — no live MCLR/repo feeds (§11).

**Methodology note (loan tab):** “Reducing-balance EMI; monthly rate = annual ÷ 12; amounts rounded half-up to 2 decimals (paise) per step unless noted.”

**Privacy note (loan tab):** Visible copy: “Your data never leaves your browser — inputs are stored in localStorage on this device only.”

#### 4.3.2 Repo-cycle rate presets (floating panel)

When `rate_type = floating`, the rate-reset editor must offer **one-click deterministic presets** that replace the current `rate_changes` array (idea backlog A-6). No live repo/MCLR feeds (§11).

| Preset ID | Label | Generated `rate_changes` (relative to form `annual_interest_rate` = R₀) |
|-----------|-------|------------------------------------------------------------------------|
| `plus_50bps_m13` | +50 bps in month 13 | `[{ month: 13, annual_rate: R₀ + 0.50 }]` |
| `minus_25bps_yearly_x3` | −25 bps every 12 months ×3 | months **13, 25, 37** at `R₀ − 0.25`, `R₀ − 0.50`, `R₀ − 0.75` |
| `repo_cycle_shape` | Illustrative repo-cycle shape | months **13, 25, 37, 49** at `R₀ + 0.25`, `R₀ + 0.50`, `R₀ + 0.25`, `R₀` |

- Skip any generated row whose `month > tenure_months` or `month < 2`.  
- Rates are rounded to **2 decimal places** (percent points).  
- Applying a preset **replaces** existing rate-change rows (does not merge).  
- Copy must label presets as **illustrative / educational**, not a forecast of RBI policy.

### 4.4 Prepayment engine (v1 must support)

Prepayments are applied **at month boundary after scheduled EMI** unless advanced setting `prepayment_timing` = `mid_month` (optional; default `month_start_after_emi`). Pro-rata mid-month interest accrual is **deferred** (v1 uses month boundary only).

**Policies when prepayment occurs:**

1. **`recompute_tenure_keep_emi`**  
   - EMI held fixed for the scenario from **`resolveKeepEmi`** (§4.4.3): by default the **baseline snapshot** `emi0 = computeEmi(P₀, r, N)` using the form principal, rate, and tenure. When the user selects advanced **current EMI**, `emi0` is the entered `current_emi_inr` instead (typical after earlier part-prepays left contractual EMI ≠ formula EMI on today's outstanding).  
   - After prepayment, recompute remaining months until balance ≤ 0 (or final fractional month if you support it; otherwise last month adjustment).  

2. **`recompute_emi_keep_tenure`**  
   - Remaining scheduled months unchanged from original end date (relative to scenario start).  
   - Recompute EMI from new principal and remaining months.  

3. **`lump_sum_full_payoff`**  
   - If prepayment + scheduled payments clear loan early, stop schedule.  

**Partial prepayment minimum:** configurable constant `MIN_PREPAYMENT_INR` default `0`.

#### 4.4.1 Prepayment fee modeling (loan tab)

Banks often charge a foreclosure / prepayment fee; without it, “interest saved” overstates the real benefit (gap-fill §1.2).

**Fee computation** (applied once per lump-prepay event that actually reduces principal by `prepaid_principal_inr > 0`):

| `prepayment_fee_type` | Fee amount |
|-----------------------|------------|
| `none` | `0` |
| `flat` | `prepayment_fee_inr` |
| `percent` | `prepayment_fee_pct / 100 × prepaid_principal_inr` |

- Fee is a **cash outflow** and does **not** reduce loan principal.  
- Sum fees across events as `prepayment_fees_inr` on the scenario.  
- **Gross interest saved** = `BASE.total_interest_inr − scenario.total_interest_inr`.  
- **Net savings after fee** = `gross_interest_saved_inr − prepayment_fees_inr`.  
- UI must show both KPIs on prepay scenarios and in the Reduce EMI vs Reduce Tenure panel (§4.9).  
- Default type = `none` so existing goldens / BASE behaviour are unchanged until the user opts in.

**RBI foreclosure-fee context (India, idea backlog A-4):** Near the fee inputs, show a standing educational note: floating-rate loans to individuals generally cannot carry foreclosure / prepayment penalties under RBI directions — **verify with your lender**. When `locale = IN`, `rate_type = floating`, and `prepayment_fee_type` is `flat` or `percent`, surface an additional **inline hint** with the same framing (not legal advice; §14). US/UK tabs omit the RBI-specific copy.

#### 4.4.2 Prepayment strategy comparison (Reduce EMI vs Reduce Tenure)

For a one-time prepay (month 1 from the selected source), the loan tab must surface a **side-by-side** comparison of:

| Column | Policy |
|--------|--------|
| **Reduce tenure** (keep EMI) | `recompute_tenure_keep_emi` → scenarios `PREPAY_*_EMI` / view `PREPAY_EMI` |
| **Reduce EMI** (keep tenure) | `recompute_emi_keep_tenure` → scenarios `PREPAY_*_TENURE` / view `PREPAY_TENURE` |

Each column shows: **new EMI**, **new tenure** (payoff months), **total interest**, **gross interest saved**, **prepayment fees**, **net savings after fee**. Selecting a column sets the active schedule view to that policy (gap-fill §1.3).

#### 4.4.3 Current EMI basis (keep-EMI schedules)

After earlier part-prepays, a borrower's **contractual EMI** often differs from `computeEmi(outstanding, rate, remaining_tenure)` — e.g. they chose keep-EMI previously and still pay the old EMI on a smaller balance. When modelling the next prepay from "today", keep-EMI schedules must be able to hold that contractual amount.

**Resolver** `resolveKeepEmi(principal, rate, tenure, emi_basis, current_emi_inr)` → `emi0`:

| `emi_basis` | `emi0` |
|-------------|--------|
| `baseline` (default) | `computeEmi(principal_inr, annual_interest_rate, tenure_months)` |
| `current` | `current_emi_inr` when &gt; 0; otherwise fall back to baseline formula |

**Applies to:** every schedule that holds EMI fixed under `recompute_tenure_keep_emi` / fixed-EMI + extra / timed prepays / IN cashflow keep-EMI loops — including the loan-tab baseline summary EMI when `emi_basis = current`. Does **not** change `recompute_emi_keep_tenure` (that policy always recomputes EMI from remaining balance and remaining months). When `rate_type = floating`, the **opening** rate segment uses `resolveKeepEmi`; after each subsequent rate reset, EMI is recomputed from remaining balance and remaining months (floating policy). The baseline KPI `emi_inr` still reports the opening (override) amount so it matches keep-EMI schedules.

**Warning:** `CURRENT_EMI_TOO_LOW` when `emi_basis = current` and `current_emi_inr ≤ principal_inr × monthly_rate` (negative amortisation / never pays down).

**UI:** loan-tab advanced control — checkbox "Use my current EMI" revealing a currency field; default unchecked (`baseline`). Not persisted as a scenario-view change; stored with form state / scenario slots like other inputs.

**Default:** `emi_basis = baseline` so existing goldens and §10.1–§10.4 reference numbers are unchanged.

#### 4.4.4 Payoff goal-seek (inverse solver)

Borrowers often know **when** they want the loan closed and need the tool to answer **how much** extra cash that requires — the inverse of §4.4 / §4.5 forward simulation (idea backlog A-1).

**Inputs** (loan-tab panel; not part of the persisted scenario-slot core shape until the user applies a result):

| Field | Type | Notes |
|-------|------|-------|
| `target_payoff_month` | integer ≥ 1 | Desired last month index (1-based), inclusive |
| `goal_seek_mode` | enum | `monthly_extra` (default) or `one_time_lump` |

**Engine** `solvePayoffGoalSeek(principal, rate, tenure, target, mode, emiOverride?)`:

1. Simulate the **zero-extra** keep-EMI path (baseline EMI from `resolveKeepEmi` / formula, no monthly extra, no lump). If its `payoff_month ≤ target`, return `required_amount_inr = 0` and warning `TARGET_ALREADY_MET`.
2. Otherwise **bisect** the unknown amount until the simulated schedule **closes** with `payoff_month ≤ target` at the smallest amount within **₹0.01** (paise) tolerance:
   - `monthly_extra` → `scheduleFixedEmiWithMonthlyExtra(..., amount)` (no one-time lump). Matches Apply → `BASE_INFLOW` (`monthly_cash_to_loan_inr` only; does **not** include `monthly_salary_inr`).
   - `one_time_lump` → `scheduleTimedPrepaysKeepEmi([{ month: 1, amount }], existing_monthly_extra)` where `existing_monthly_extra = monthly_cash_to_loan_inr + monthly_salary_inr`. Matches Apply → `STAGED_PREPAY` (same recurring extras as the staged-prepay engine).
3. Search upper bound = `principal_inr`. A schedule **meets** the target only if the final row `closing_inr ≤ ε` **and** `payoff_month ≤ target`. If the upper bound still leaves the loan open or past the target, return `reachable = false` and warning `TARGET_UNREACHABLE`. Cap-truncated schedules that never clear principal must **not** be treated as `TARGET_ALREADY_MET`.
4. Invalid `target_payoff_month` (&lt; 1 or non-finite) → `TARGET_INVALID`; do not run the schedule.

**Outputs:** `required_amount_inr`, `achieved_payoff_month`, `reachable`, optional `warning`.

**UI:** loan-tab **Payoff goal-seek** card — target month, mode radios, live result KPIs, and **Apply**:
- `monthly_extra` → writes `monthly_cash_to_loan_inr` and selects scenario view `BASE_INFLOW` (`BASE_PLUS_MONTHLY_INFLOW`).
- `one_time_lump` → replaces staged prepays with a single month-1 lump of `required_amount_inr` and selects `STAGED_PREPAY`. **Does not** clear `annualBonusSweeps` (§4.4.5).

**Bonus sweeps in solver:** forward simulation and bisection include expanded `annual_bonus_sweeps` events when configured, so results align with the `STAGED_PREPAY` schedule (bonus rules + solved lump + recurring extras). One-off staged rows are still replaced on lump Apply only.

Uses the same keep-EMI / `emi_basis` override as other keep-EMI schedules. Fixed-rate only for v3.8 (floating goal-seek deferred). **Locale:** ships for **IN** and **US** (both Apply targets use the §4.3–§4.5 amortisation helpers). **UK deferred** — UK `BASE_INFLOW` / `STAGED_PREPAY` run on `simulateUkCashflowSchedule` (ERC / UK cashflow); inverse solve against that engine is out of scope while UK is in maintenance mode. Educational planning only (§14) — not a lender quote.

#### 4.4.5 Annual bonus sweep (yearly recurring prepay)

Salaried borrowers often route an annual bonus (Diwali, RSU vest) as a **yearly lump prepay** alongside monthly extras. Extends the **`STAGED_PREPAY`** scenario path with **repeat rules** alongside one-off staged rows (idea backlog A-3).

**Rule shape** (each row in the loan-tab editor):

| Field | Type | Notes |
|-------|------|-------|
| `month_of_year` | integer **1–12** | Loan month index within each 12-month cycle from start (month **12** = end of year 1) |
| `amount_inr` | number &gt; 0 | Lump prepay amount at each occurrence |

**Expansion** `expandAnnualBonusSweeps(rules, tenure_months)`:

- For each rule, generate events at months `month_of_year`, `month_of_year + 12`, `month_of_year + 24`, … while `month ≤ tenure_months` (scheduled loan length from form inputs).
- **Merge** expanded bonus events with parsed one-off staged prepays by **summing** `amount_inr` on the same month index.

**Engine:** merged timed events feed `scheduleTimedPrepaysKeepEmi` (and UK cashflow `extra_prepayments`) with the same keep-EMI policy, `emi_basis` override, and `monthly_cash_to_loan_inr + monthly_salary_inr` recurring extras as existing staged prepays.

**UI:** loan-tab **Annual bonus sweep** card — columns **Bonus month (1–12)** and amount; add/remove rows. Hint: repeats every 12 months (e.g. month 12 = annual bonus at end of year 1). Placed adjacent to the custom staged prepay editor.

**Persistence:** stored in form state and §4.9.1 scenario slots as `annualBonusSweeps: [{ id, month_of_year, amount_inr }]` (string form fields like staged rows). Missing field on read → empty array.

**Export (§4.9):** JSON includes `annual_bonus_sweeps: [{ month_of_year, amount_inr }]` when any rules exist; `staged_prepayments` remains one-off staged events only (not expanded bonus occurrences).

**Import:** restores `annual_bonus_sweeps` when present and valid; invalid shapes reject the file.

### 4.5 Extra monthly principal

- Optional `extra_principal_inr` each month, or a single recurring amount.  
- Applied after EMI allocation for that month (document order: interest → scheduled principal → extra principal).  
- Must not drive balance negative; clamp overpayment to remaining principal + accrued interest rules (define: extra reduces principal after interest).

### 4.6 Scenario catalogue (employed)

Implement as named presets + freeform builder.

| Scenario ID | Description |
|-------------|-------------|
| `BASE` | No prepayment; scheduled EMI only for full original tenure (§4.3). **Ignores** `monthly_salary_inr` and `monthly_cash_to_loan_inr`. |
| `PREPAY_CASH_25L_TENURE` | One-time prepay ₹25,00,000 from cash at month 1; policy `recompute_tenure_keep_emi` |
| `PREPAY_CASH_25L_EMI` | One-time prepay ₹25,00,000 at month 1; policy `recompute_emi_keep_tenure` |
| `PREPAY_FULL_50L` | Full payoff at month 1 from combined sources (user selects funding mix) |
| `PREPAY_CUSTOM` | User-defined amount + month + policy |
| `EXTRA_EMI` | Recurring extra principal |
| `STAGED_PREPAY` | Multiple timed prepayments (array) |
| `BASE_PLUS_SALARY_SWEEP` | Baseline EMI + `monthly_salary_inr` as extra principal each month (§4.5); compare **payoff months** to `BASE` |
| `BASE_PLUS_MONTHLY_INFLOW` | Baseline EMI + fixed `monthly_cash_to_loan_inr` each month after EMI (§4.5); does **not** include `monthly_salary_inr`; compare **payoff months** to `BASE` |
| `PREPAY_EMI_PLUS_MONTHLY_INFLOW` | One-time prepay (e.g. ₹25L) month 1 + **keep original EMI** + same monthly extra to loan; compare payoff months |

### 4.7 Unemployment + PF withdrawal module (required)

**Trigger:** user toggles `unemployment_mode` and sets `unemployment_start_month` (integer offset from scenario start, default `1`).

**PF withdrawal rule set (canonical for this app — user-specified):**

> **Disclaimer:** Tranche fractions below are a **stress-test model** for liquidity planning. They are **not** EPFO Form 31 eligibility rules or legal withdrawal guidance (see §14).

Let `PF0` be PF corpus at unemployment start (default: user `pf_corpus_inr`; allow editing).

| Event time | Withdrawal fraction of `PF0` | Amount |
|------------|-------------------------------|--------|
| End of **month 1** after unemployment start | **75%** | `0.75 * PF0` |
| End of **month 12** after unemployment start | **25%** | `0.25 * PF0` |

**Constraints / modelling knobs:**

- `pf_withdrawal_destination`: enum per tranche  
  - `loan_prepay` | `cash_buffer` | `split`  
- If `split`, provide `loan_fraction` for each tranche.  
- Default suggestion in UI: user chooses; no hard default beyond `cash_buffer` for tranche 1 if `unemployment_priority` = `liquidity_first`.

**Scenarios (minimum):**

| Scenario ID | Description |
|-------------|-------------|
| `UE_PF_TO_LOAN` | Both tranches 100% to loan prepay; EMIs funded from `cash_inr` via a monthly budget rule (see 4.8) |
| `UE_PF_BRIDGE` | Tranche 1 funds living + EMI shortfall first; remainder prepays; tranche 2 per user split |
| `UE_DELAY_PREPAY` | No loan prepay until month 12 tranche (user configurable) |

### 4.8 Monthly budget / cashflow (unemployment)

Add optional fields:

- `monthly_living_expense_inr`  
- `monthly_income_inr` (default `0` in unemployment)  
- `emi_inr_override` (optional; else use computed EMI)

**Simulation order each month:**

1. Accrue interest on loan opening balance.  
2. Pay EMI if `cash_balance >= emi` OR use rules:  
   - `SHORTFALL_ACTION`: `skip_emi` (mark delinquent + penal interest **optional v2**), `use_pf_if_available` (not unless withdrawal month), `draw_cash_buffer`  
3. Apply PF inflows on scheduled withdrawal months to `cash_balance` and/or `loan_prepay` per user split.  
4. Apply any scheduled prepayments.

**Cash balance model:**

- Initialise `cash_balance = cash_inr` (user input).  
- Each month subtract living expenses + EMI (and add income if any).  
- PF withdrawals add to `cash_balance` before allocation if `split` workflow is used.

### 4.9 Outputs

For each scenario:

- **Summary KPIs:** payoff month (date), total interest, total outflows, total prepayments, interest vs baseline delta, **gross interest saved**, **prepayment fees**, **net savings after fee** (when a prepay scenario is active / fee modeling enabled)  
- **Strategy comparison panel (§4.4.2):** side-by-side Reduce EMI vs Reduce Tenure for the current one-time prepay; selecting a strategy updates the amortisation schedule.  
- **Payoff goal-seek panel (§4.4.4):** target payoff month → required monthly extra or month-1 lump; Apply writes the amount into the matching scenario path.  
- **Schedule table:** month index, opening balance, interest, principal, extra principal, prepayment, closing balance, cash_balance (if enabled), events  
- **Charts (optional v1.1):** remaining principal curve, cumulative interest  
- **Charts (v1.8):** debt tab — total balance over time; retirement tab — nominal corpus by year; strategies tab — net worth at horizon bar chart (reuse shared SVG components).

**Export:** CSV and **PDF** export of schedule + JSON export of scenario config. CSV text fields that begin with `=`, `+`, `-`, `@`, or tab are prefixed with `'` so spreadsheet apps do not treat them as formulas. PDF uses landscape A4 with the same columns as CSV (month, balances, interest, principal, prepayment).

**Import (v1.7):** JSON import of a previously exported loan scenario config (§4.9 payload shape). Restores numeric inputs, one-time prepay source, staged prepayments, and the exported scenario view when recognised. Invalid files surface an inline error; no silent partial apply. Imports are rejected when the file exceeds **5 MB**.

**Persistence (v1.7):** Loan tab form state (inputs, scenario view, prepay source, staged prepayments) is stored in **`localStorage`** using **separate keys per locale** (`financial-planner-loan-form-IN`, `financial-planner-loan-form-US`) so a refresh preserves user edits and switching the active locale does not overwrite another locale's saved state. Legacy single-key blobs are migrated on read. Locale switch resets to the reference scenario for the new locale (existing behaviour). Analytics must not transmit stored values (§5.1).

#### 4.9.1 Scenario save & compare slots (v3.6)

Named scenario slots on the **loan tab** — save the current form, reload it later, and compare saved scenarios side by side. Local-only (no backend), per gap-fill research §5.2.

**Storage.** Up to **5** slots per locale under `financial-planner-loan-scenarios-{locale}` (`IN` / `US` / `UK`). Each slot: `{ id, name, saved_at (ISO), state }` where `state` is the §4.9 persisted form snapshot (inputs, scenario view, prepay source, staged prepayments, rate changes). Slots that fail shape validation are dropped on read; a corrupt blob never crashes the tab.

**Save.** Requires a trimmed, non-empty name (≤ 40 chars). Saving with a name that matches an existing slot (case-insensitive) **overwrites** that slot; otherwise the slot is appended. When 5 slots exist and the name is new, the save is rejected with an inline `SLOTS_FULL` message and storage is unchanged.

**Load / delete.** Loading a slot applies its saved state to the form (same code path as JSON import) and persists it as the current form state. Deleting removes the slot immediately; no confirm dialog. The saved-scenarios card stays visible even when the **current** form inputs do not parse — save is disabled, but load / delete / compare remain usable so a saved slot can restore a working setup.

**Compare.** A table shows one row for the **current form** (omitted while current inputs do not parse) plus one per saved slot: name, saved scenario label, baseline EMI, payoff month, total interest, total paid — each slot computed with **its own** saved inputs and scenario view via the §4.3–§4.8 engine (no stored totals; recomputed on render). Slots whose inputs no longer parse render an "invalid" row instead of numbers. When a saved scenario view has no matching engine bundle after recompute, the row falls back to **Baseline** for the label and totals together (mirrors the live view reset).

**Privacy.** Slots live only in `localStorage`; analytics must not transmit slot names or stored values (§5.1).

#### 4.9.2 Interest / principal crossover KPI

For the **active** amortisation schedule, compute the first month index where the scheduled **principal portion** of that month's EMI exceeds the **interest portion** (`principal_inr > interest_inr` on the row; ignore `prepayment_inr` for the comparison). Helper: `findPrincipalInterestCrossover(rows)`.

- If found, show on the loan KPI strip: **“Principal > interest from month M”** (idea backlog A-5).  
- If never (e.g. short remaining tenure or interest-dominant path), omit the KPI (do not invent a month).  
- Optional schedule callout may repeat the same month; not required for §10.

### 4.10 Multi-debt payoff planner

**Parity:** US §4.10 / SPEC-US §4.10 with INR fields. Implementation: `src/lib/debt/`.

| Field | Type | Required |
|------|------|----------|
| `start_date` | date | yes |
| `monthly_debt_budget_inr` | number | yes |
| `debts[]` | array | yes (≥1) |

Each debt: `name`, `balance_inr`, `apr_pct`, `minimum_payment_inr`.

**Strategies:** `avalanche` (highest APR first), `snowball` (lowest balance first).

**Outputs:** month rows, payoff month, total interest, warning when budget &lt; sum of minimums.

**Export:** CSV export of active-strategy timeline + JSON export of debts, budget, and both strategy summaries.

---

### 4.11 Retirement planner

**Parity:** US §4.11 without Social Security field. Implementation: `src/lib/retirement/`.

| Field | Type | Required | Notes |
|------|------|----------|------|
| `current_corpus_inr` | number | yes | EPF/NPS/PPF aggregate or user choice |
| `monthly_contribution_inr` | number | yes | |
| `annual_return_pct` | number | yes | |
| `inflation_pct` | number | yes | |
| `years_to_retirement` | number | yes | |
| `annual_expense_today_inr` | number | yes | |
| `safe_withdrawal_rate_pct` | number | no | Default classic 4% when user enters value |

**Scenarios:** `base`, `conservative` (−2% return, +1% inflation), `optimistic` (+2% return, −1% inflation, +20% contribution).

**Outputs:** projected corpus, real corpus, expense at retirement, target corpus (expense / SWR), funded ratio, yearly accumulation timeline.

#### 4.11.2 Post-retirement drawdown phase

After the accumulation horizon, model **monthly withdrawals** against the projected corpus at retirement with continued growth at a (usually lower) post-retirement return rate.

| Field | Type | Required | Notes |
|------|------|----------|------|
| `monthly_withdrawal_inr` | number | yes | Default: `annual_expense_at_retirement_inr / 12` from the active scenario (expense gap after Social Security when SS is entered) |
| `post_retirement_return_pct` | number | yes | Default: active scenario `annual_return_pct` |

Each month after retirement:

- `growth_inr` = `roundInr(corpus × post_retirement_return_pct / 100 / 12)`
- `corpus` = `roundInr(corpus + growth_inr − monthly_withdrawal_inr)`

Year-end snapshots record opening, total growth, total withdrawals, and closing balance for each post-retirement year. Simulation runs up to **50 years** after retirement.

**Outputs:**

- `depletion_year` — post-retirement year when corpus reaches zero, or `null` when corpus remains positive through the 50-year horizon (`lasts_indefinitely = true`)
- **Drawdown KPI** and yearly table + chart on the retirement tab

**Warnings:**

| Code | Condition |
|------|-----------|
| `DRAWDOWN_NO_CORPUS` | `corpus_at_retirement_inr ≤ 0` |
| `DRAWDOWN_NO_WITHDRAWAL` | `monthly_withdrawal_inr ≤ 0` |

**Export:** drawdown yearly timeline included in retirement JSON export; optional CSV export of drawdown rows for the active scenario.

**Export (accumulation):** CSV export of selected-scenario yearly timeline + JSON export of inputs and all scenario projections.

#### 4.11.3 Nominal vs real display toggle

UI toggle switches corpus projections between **nominal** future values and **real (today's value)** purchasing power using the entered `inflation_pct`.

| Control | Values | Default |
|---------|--------|---------|
| `display_mode` | `nominal` \| `real` | `nominal` |

**When `display_mode = real`:**

- Charts and primary table columns use `corpus_real_inr` (accumulation) or balances deflated to today via `roundInr(value / (1 + inflation_pct/100)^(years_to_retirement + drawdown_year))` (drawdown closing).
- Scenario comparison shows **expense (today's value)** and **target corpus (today)** with `real_funded_ratio = projected_real_corpus / (annual_expense_today / SWR)`.
- Labels read **“Real (today's value)”** vs **“Nominal”**.

**Persistence:** `display_mode` stored in retirement form `localStorage` per locale. Included in JSON export/import when present.

---

### 4.12 Repayment strategy planner (household allocation)

Compare **three named strategies** over a user horizon. Reuses §4.3 EMI and §4.5 extra-principal engine; adds equity SIP + PF corpus projection.

#### 4.12.1 Inputs (extends §4.1–§4.2)

| Field | Type | Required | Notes |
|------|------|----------|------|
| `monthly_take_home_inr` | number | yes | > 0 for meaningful warnings |
| `monthly_living_expense_inr` | number | no | Used in emergency buffer |
| `extra_monthly_income_inr` | number | no | Post-tax optional via `extra_income_post_tax` |
| `marginal_tax_rate_pct` | number | no | When extra is pre-tax |
| `emergency_months_buffer` | number | no | Default `6` |
| `expected_equity_return_pct` | number | no | Nominal annual % for SIP/lump projection |
| `horizon_months` | number | yes | Compare KPIs at this month index |
| `repayment_pct_of_take_home` | number | no | Only for `STRATEGY_AGGRESSIVE_PREPAY`; 0–100 |

Emergency deployable cash: `deployable = max(0, cash_inr - emergency_months_buffer × (living + emi0))`. If `cash_inr < buffer`, deployable = 0 and warn `EMERGENCY_FUND_SHORTFALL`.

#### 4.12.2 Strategy IDs and allocation rules

| Strategy ID | One-time deployable | Monthly extra (post-EMI) | Equity sleeve |
|-------------|---------------------|--------------------------|---------------|
| `STRATEGY_EQUITY_BLEND` | 40% prepay, 60% equity lump | 60% to loan, 40% SIP | Lump + SIP during loan; post-loan redirect = `emi0 + extra` to equity |
| `STRATEGY_PREPAY_HEAVY` | 100% prepay | 100% to loan | None |
| `STRATEGY_AGGRESSIVE_PREPAY` | 100% prepay | `max(0, repayment_pct_of_take_home × take_home + extra − emi0)` | None |

Month-1 prepay uses `recompute_tenure_keep_emi` (§4.4 policy 1). Post-loan equity redirect runs for `horizon − loan_close_month` months.

#### 4.12.3 Outputs (per strategy row)

`loan_close_month`, `total_interest_inr`, `interest_saved_vs_base_inr`, allocation breakdown, `equity_corpus_at_horizon_inr`, `equity_corpus_at_horizon_post_tax_inr` (LTCG 12.5% on gain above ₹1,25,000 exemption), `pf_corpus_at_horizon_inr`, `net_worth_at_horizon_inr`, `min_living_budget_inr`, `warnings[]`.

**Export:** CSV export of strategy comparison table + JSON export of inputs and all strategy results.

#### 4.12.4 Tier presets (UI)

| Tier ID | Label | `monthly_take_home_inr` |
|---------|-------|-------------------------|
| `tier_a` | Tier A | 300,000 |
| `tier_b` | Tier B | 200,000 |
| `tier_c` | Tier C | 100,000 |

Nine golden fixtures: each tier × each strategy (§15.1).

#### 4.12.5 Warnings (strategy module)

| Code | Condition |
|------|-----------|
| `EMERGENCY_FUND_SHORTFALL` | `cash_inr` below emergency buffer |
| `FRAGILE_CASH_FLOW` | `emi0 > 0.5 × monthly_take_home_inr` |
| `BELOW_SUBSISTENCE` | `min_living_budget_inr < 15_000` |
| `AGGRESSIVE_PCT_INVALID` | `repayment_pct_of_take_home` outside 0–100 |
| `HORIZON_TOO_SHORT` | `horizon_months < loan_close_month` |

---

### 4.13 Strategic interaction (game theory)

Model **multi-agent** choices on top of deterministic simulation. Single-agent “pick the best scenario” (§4.6) is **not** §4.13; it remains brute-force comparison over named presets.

#### 4.13.1 Architecture

| Layer | Responsibility |
|-------|----------------|
| **Payoff oracle** | §4.3–§4.8 schedules, §4.12 `simulateStrategy` — no equilibrium logic inside |
| **Game definition** | Players, action sets, information, timing, payoff weights |
| **Solver** | Nash (pure), backward induction, max-min, Pareto scan, bargaining (phased) |
| **UI** | Select `game_profile_id`, opponent assumptions, show matrix / tree / recommendations |

Implement under `src/lib/game/` (names non-binding). Results are **educational** (§14); not lender negotiation or legal advice.

#### 4.13.2 Player roster

| ID | Role | Active when |
|----|------|-------------|
| `B` | Borrower / household principal | Always in §4.13 |
| `L` | Lender (fees, repricing) | `players` includes `L` |
| `H` | Co-decider (spouse/partner split) | `players` includes `H` |
| `N` | Nature (employment, shocks) | `players` includes `N` |

**Valid player sets** (7 configurations; `{B}` alone is excluded—use §4.6):

| `players` | Code | Description |
|-----------|------|-------------|
| `B,L` | `BL` | Prepay vs prepayment fee / reprice |
| `B,H` | `BH` | Surplus split: loan vs equity vs buffer |
| `B,N` | `BN` | Employed path vs unemployment + PF tranches (§4.7) |
| `B,L,H` | `BLH` | Fee + household split |
| `B,L,N` | `BLN` | Fee + unemployment timing |
| `B,H,N` | `BHN` | Split + unemployment |
| `B,L,H,N` | `BLHN` | Full stack (stress + strategic) |

#### 4.13.3 Action dimensions (enumerated levels)

Each dimension applies only if the relevant player is active. **Invalid** cells (e.g. `H` action when `H` ∉ `players`) are omitted from the catalogue.

**Borrower (`B`) — lump prepay at month 1**

| Action ID | Meaning |
|-----------|---------|
| `B_PREPAY_0` | No lump prepay |
| `B_PREPAY_25` | ₹25,00,000 (reference; scale via `prepay_fraction_of_deployable` optional) |
| `B_PREPAY_50` | 50% of deployable cash (after emergency buffer) |
| `B_PREPAY_100` | 100% of deployable |

**Borrower (`B`) — prepayment policy** (when lump > 0)

| Action ID | Maps to §4.4 |
|-----------|----------------|
| `B_POL_TENURE` | `recompute_tenure_keep_emi` |
| `B_POL_EMI` | `recompute_emi_keep_tenure` |

**Borrower (`B`) — recurring extra principal**

| Action ID | Meaning |
|-----------|---------|
| `B_EXTRA_0` | No monthly extra |
| `B_EXTRA_LOW` | `monthly_cash_to_loan_inr` default **₹10,000** |
| `B_EXTRA_HIGH` | `monthly_cash_to_loan_inr` default **₹50,000** |

**Borrower (`B`) — funding source** (labelling + constraint only)

| Action ID | Meaning |
|-----------|---------|
| `B_FUND_CASH` | Prepay from `cash_inr` only |
| `B_FUND_MIX` | Cash first, then gold (haircut), then PF (user fractions) |

**Lender (`L`)**

| Action ID | Meaning |
|-----------|---------|
| `L_FEE_0` | `prepayment_fee_inr = 0` |
| `L_FEE_FLAT` | Charge `prepayment_fee_inr` once per lump prepay event |
| `L_FEE_PCT` | Charge `prepayment_fee_pct × prepay_amount` (new input; default **1%** if unset) |
| `L_RATE_HOLD` | `annual_interest_rate` unchanged (v1 default) |
| `L_RATE_BUMP` | Add `lender_rate_bump_bps` (default **50** bps) after borrower lump prepay (v1.3) |

**Household (`H`) — maps to §4.12 strategy or custom split**

| Action ID | Maps to |
|-----------|---------|
| `H_BLEND` | `STRATEGY_EQUITY_BLEND` |
| `H_PREPAY` | `STRATEGY_PREPAY_HEAVY` |
| `H_AGGR` | `STRATEGY_AGGRESSIVE_PREPAY` |
| `H_CUSTOM_70_30` | 70% deployable + monthly surplus to loan, 30% equity |
| `H_CUSTOM_30_70` | 30% loan / 70% equity |

**Nature (`N`)**

| Action ID | Meaning |
|-----------|---------|
| `N_EMPLOYED` | `unemployment_mode = false` |
| `N_UE_M1` | Unemployment starts month **1** (§4.7) |
| `N_UE_M12` | Unemployment starts month **12** |
| `N_UE_M24` | Unemployment starts month **24** |

**PF tranche routing** (when `N` active and unemployment on)

| Action ID | Meaning |
|-----------|---------|
| `N_PF_LOAN` | Both tranches 100% `loan_prepay` (`UE_PF_TO_LOAN`) |
| `N_PF_BRIDGE` | `UE_PF_BRIDGE` preset |
| `N_PF_DELAY` | `UE_DELAY_PREPAY` preset |

#### 4.13.4 Information and timing

| `information` | Valid if | Semantics |
|---------------|----------|-----------|
| `SIM` | Any player set | Normal form: all players choose simultaneously |
| `SEQ_B` | `L` or `H` present | Borrower moves first; others observe then respond |
| `SEQ_L` | `L` present | Lender announces fee rule first; borrower then prepays |
| `SEQ_N` | `N` present | Nature reveals employment state first; then `B` (and `L`/`H` if present) |

| `game_form` | Requires | Solver |
|-------------|----------|--------|
| `NORMAL` | `information = SIM` | Pure Nash; optional mixed Nash v1.3 |
| `EXTENSIVE` | `SEQ_*` | Subgame-perfect (backward induction) |
| `STOCHASTIC` | `N` present + `game_form = STOCHASTIC` | Scenario-tree / max-min over nature branches (v1.3; not full MDP v2) |

#### 4.13.5 Payoff functions (per player)

Payoffs are computed from oracle outputs. User may select **objective** (applies to `B` / `H`; `L` uses lender objective when in competitive mode).

| `payoff_metric` | Formula (borrower / household) |
|-----------------|----------------------------------|
| `MINUS_TOTAL_INTEREST` | `−total_interest_inr` |
| `MINUS_TOTAL_OUTFLOW` | `−(total_paid_inr + prepayment_fees_inr)` |
| `NET_WORTH_HORIZON` | `net_worth_at_horizon_inr` from §4.12 when `H` active; else cash + PF + equity − loan balance at horizon |
| `INTEREST_SAVED_MINUS_FEES` | `interest_saved_vs_base_inr − prepayment_fees_inr` |
| `MIN_CASH_RUNWAY` | `min(cash_balance_inr)` over schedule (§4.8); maximise for risk-averse |

| `lender_objective` | Formula (`L` active, competitive) |
|--------------------|-----------------------------------|
| `L_FEE_INCOME` | `prepayment_fees_inr` |
| `L_INTEREST_INCOME` | `total_interest_inr` (lender prefers borrower **not** to prepay) |

**Cooperative mode** (`B,H` only, or user toggles `cooperative: true`): single welfare `W = w_b × U_B + w_h × U_H` with default `w_b = w_h = 0.5`; report **Pareto frontier** over deployable splits instead of zero-sum Nash.

#### 4.13.6 Solution concepts

| `solution` | Use when |
|------------|----------|
| `NASH_PURE` | `NORMAL`, finite action sets |
| `SUBGAME_PERFECT` | `EXTENSIVE`, perfect information |
| `MAXMIN_B` | Risk-averse borrower vs unknown `L` or `N` |
| `PARETO` | Cooperative `B,H` |
| `NASH_BARGAINING` | `B,H` with disagreement point = `B_PREPAY_0` + `H_BLEND` (v1.3) |
| `MIXED_NASH` | No pure equilibrium; 2×2 games only (v1.3) |

#### 4.13.7 Combination index (how profiles are built)

A **game profile** is a valid tuple:

```text
game_profile = ( players, information, game_form, solution,
                 b_lump, b_policy, b_extra, b_fund,
                 l_fee, l_rate,          -- omitted if L ∉ players
                 h_split,                -- omitted if H ∉ players
                 n_employment, n_pf_route )  -- omitted if N ∉ players
```

**Validity rules**

1. `{B}` only → not §4.13; use §4.6 / §4.12.  
2. `b_policy` required iff `b_lump ≠ B_PREPAY_0`.  
3. `l_fee`, `l_rate` require `L ∈ players`.  
4. `h_split` requires `H ∈ players`.  
5. `n_employment`, `n_pf_route` require `N ∈ players`; `n_pf_route` only if `n_employment ≠ N_EMPLOYED`.  
6. `SEQ_L` requires `L`; `SEQ_N` requires `N`.  
7. `STOCHASTIC` requires `N` and at least two nature branches in the run config.  
8. `B_FUND_MIX` requires sufficient labelled assets (§4.2); else profile runs with warning `INSUFFICIENT_ASSETS`.

**Raw combinatorial upper bound** (before validity):  
`7 player sets × 4 information × 3 game_form × 6 solution × 4 lump × 2 policy × 3 extra × 2 fund × 4 l_fee × 2 l_rate × 5 h_split × 3 n_emp × 3 n_pf` → millions of tuples; **§4.13.8** lists the **canonical** profiles the product actually names and ships.

#### 4.13.8 Canonical game profile catalogue

Naming: `GAME_{players}_{information}_{focus}` where `focus` summarises the strategic tension. Each row is one preset; implementation may expand action grids internally.

**Tier P0 — v1.2 (implement first)**

| Profile ID | players | information | Focus | B actions (grid) | Other actions | solution |
|------------|---------|-------------|-------|------------------|---------------|----------|
| `GAME_BL_SIM_FEE` | B,L | SIM | Prepay vs fee | lump × {0,25,50} × policy tenure | L: {FEE_0, FEE_FLAT} | NASH_PURE |
| `GAME_BL_SEQ_L_FEE` | B,L | SEQ_L | Lender commits fee rule first | lump × {0,25,50} | L: {FEE_0, FEE_FLAT, FEE_PCT} | SUBGAME_PERFECT |
| `GAME_BH_SIM_SPLIT` | B,H | SIM | Loan vs equity | via H: {BLEND, PREPAY, AGGR} | B: deployable fixed | PARETO |
| `GAME_BH_COOP_PARETO` | B,H | SIM | Custom splits | H: {CUSTOM_70_30, CUSTOM_30_70, BLEND} | cooperative | PARETO |
| `GAME_BN_SEQ_N_UE` | B,N | SEQ_N | Employment shock | B: {EXTRA_0, EXTRA_HIGH} | N: {EMPLOYED, UE_M1} × PF route | MAXMIN_B |
| `GAME_BN_SIM_UE_TIMING` | B,N | SIM | When unemployment hits | B: lump {0,25} | N: {UE_M1, UE_M12, UE_M24} × {PF_LOAN, PF_BRIDGE} | MAXMIN_B |

**Tier P1 — v1.3**

| Profile ID | players | information | Focus |
|------------|---------|-------------|-------|
| `GAME_BLH_SIM_FULL` | B,L,H | SIM | Fee + household split |
| `GAME_BLN_SEQ_N_FEE` | B,L,N | SEQ_N | UE timing + lender fee |
| `GAME_BHN_STOCH_RUNWAY` | B,H,N | STOCHASTIC | Min cash runway vs split |
| `GAME_BLHN_EXT_STRESS` | B,L,H,N | SEQ_N | Full stress + strategic |
| `GAME_BL_SIM_RATE_BUMP` | B,L | SIM | Prepay triggers rate bump |
| `GAME_BL_MIXED_FEE` | B,L | SIM | Mixed strategy Nash on 2×2 fee game |

**Tier P2 — research / non-shipping (document only)**

| Profile ID | Note |
|------------|------|
| `GAME_MULTI_CREDITOR` | >1 loan; blocked by §11 until spec revision |
| `GAME_REPEATED_LENDER` | Repeated game over months; needs horizon policy |
| `GAME_FLOATING_N` | Nature draws rate paths; blocked by §11 stochastic rates |
| `GAME_B_ONLY_OPTIM` | Alias to §4.6 grid search — not game theory |

**Cross-product within P0 `GAME_BL_SIM_FEE`** (explicit 3×2×2 = **12** raw cells):

- `b_lump ∈ {B_PREPAY_0, B_PREPAY_25, B_PREPAY_50}`  
- `b_policy ∈ {B_POL_TENURE, B_POL_EMI}` (ignored when lump = 0)  
- `l_fee ∈ {L_FEE_0, L_FEE_FLAT}`  

Collapsed distinct outcomes: **10** cells (when `b_lump = B_PREPAY_0`, the two policies share one payoff per `l_fee`).

**Expanded grid (optional UI):** include `b_extra ∈ {B_EXTRA_0, B_EXTRA_HIGH}` → 12 × 2 = **24** raw cells, **20** collapsed (same lump=0 policy merge per extra/fee pair).

**Cross-product within P0 `GAME_BN_SIM_UE_TIMING`**:  
`3` UE months × `2` PF routes × `2` lump = **12** cells (B lump {0, 25}).

#### 4.13.9 Outputs (game module)

For each `game_profile_id`:

| Output | Description |
|--------|-------------|
| `payoff_matrix` | Players × action profiles → INR (and lender column if competitive) |
| `equilibria[]` | Pure Nash or subgame-perfect profiles |
| `recommended_b_action` | Max-min or user-selected objective |
| `deviation_gains` | Unilateral deviation Δ payoff (explainability) |
| `warnings[]` | `INSUFFICIENT_ASSETS`, `NO_PURE_EQUILIBRIUM`, `AMBIGUOUS_EQUILIBRIUM` |
| `underlying_scenario_ids[]` | §4.6 scenario IDs used as oracle calls |

Export: JSON of matrix + equilibria; CSV optional v1.3.

#### 4.13.10 Inputs (game-specific)

| Field | Type | Required | Notes |
|------|------|----------|------|
| `game_profile_id` | enum | yes | §4.13.8 |
| `payoff_metric` | enum | no | Default `INTEREST_SAVED_MINUS_FEES` |
| `lender_objective` | enum | no | Default `L_FEE_INCOME` when `L` active |
| `cooperative` | boolean | no | Default `false`; force `true` for `GAME_BH_*` Pareto |
| `prepayment_fee_inr` | number | no | §4.1 |
| `prepayment_fee_pct` | number | no | For `L_FEE_PCT` |
| `lender_rate_bump_bps` | number | no | For `L_RATE_BUMP` |
| `horizon_months` | integer | no | Required when payoff uses `NET_WORTH_HORIZON` |
| `w_b`, `w_h` | number | no | Cooperative weights; default 0.5 / 0.5 |

All §4.1–§4.2 loan and asset fields apply to the oracle.

#### 4.13.11 UI (minimum)

1. **Game picker** — dropdown of Tier P0 profiles + short description.  
2. **Matrix view** — heatmap or table for `NORMAL` games; tree diagram for `EXTENSIVE` (optional v1.3).  
3. **Recommendation card** — equilibrium or max-min action with link to underlying amortisation scenario.  
4. **Disclaimer** — §14 plus: “Opponent behaviour is assumed, not predicted.”

### 4.16 Personal budget & investment tracker

**Parity:** IN / US / UK with locale-scaled reference amounts (stored field suffix `_inr` per §4.10). Implementation: `src/lib/budget/`, `src/features/budget/`.

Educational monthly budget planner with **50/30/20** bucket analysis and manual investment holdings projection. Complements §4.8 (loan unemployment cashflow), §4.10 (debt budget), and §4.11 (retirement corpus) without bank linking.

#### 4.16.1 Inputs

| Field | Type | Required | Notes |
|------|------|----------|------|
| `month_label` | string | no | Display label, e.g. `2026-07` |
| `income_lines[]` | array | yes (≥1) | Each: `id`, `name`, `amount_inr` ≥ 0 |
| `expense_lines[]` | array | yes (≥1) | Each: `id`, `name`, `amount_inr`, `bucket` ∈ `need` \| `want` \| `savings` |
| `investments[]` | array | no | Each: `id`, `name`, `asset_class` ∈ `equity` \| `debt` \| `gold` \| `cash` \| `other`, `current_value_inr`, `monthly_contribution_inr`, `expected_return_pct` |
| `emergency_fund_inr` | number | no | Liquid cash for runway KPI |
| `projection_months` | integer | no | Default `12`; horizon for portfolio projection chart |

#### 4.16.2 Computations

**Totals**

- `total_income_inr` = sum of income lines  
- `total_expenses_inr` = sum of expense lines  
- `net_cash_flow_inr` = income − expenses  
- `savings_rate_pct` = `max(0, net_cash_flow_inr) / total_income_inr × 100` when income &gt; 0, else `0`

**50/30/20 analysis** (expense buckets vs income)

- `needs_inr` = sum of expenses where `bucket = need`  
- `wants_inr` = sum where `bucket = want`  
- `savings_bucket_inr` = sum where `bucket = savings`  
- Report each as **% of total income** and compare to targets **50% / 30% / 20%**

**Emergency fund runway**

- `emergency_fund_months` = `emergency_fund_inr / total_expenses_inr` when expenses &gt; 0, else `0`

**Investment projection** (per holding, monthly compounding)

- Monthly rate \( r_i = \frac{\text{expected\_return\_pct}_i}{100 \times 12} \)  
- Each month: `value ← (value + monthly_contribution_inr) × (1 + r_i)`  
- Portfolio month total = sum of holding values  
- Output rows for months `0 … projection_months`

#### 4.16.3 Warnings

| Code | Condition |
|------|-----------|
| `BUDGET_DEFICIT` | `net_cash_flow_inr < 0` |
| `LOW_EMERGENCY_FUND` | `emergency_fund_months < 3` and `total_expenses_inr > 0` |
| `NEEDS_OVER_50` | needs &gt; 50% of income |
| `LOW_SAVINGS_RATE` | `savings_rate_pct < 10` and income &gt; 0 |

#### 4.16.4 Outputs

- **KPI strip:** total income, total expenses, net cash flow, savings rate %, emergency fund months  
- **50/30/20 table:** actual % vs target for needs / wants / savings bucket  
- **Expense breakdown chart** by category name  
- **Investment summary:** portfolio value, monthly contributions, projected value at horizon  
- **Portfolio projection chart** (line)  
- **Investment allocation table** by `asset_class`

**Export:** CSV of monthly budget summary + expense lines; JSON export of full inputs and computed summary.

**Import:** JSON round-trip of §4.16 export payload.

**Persistence (v1.8):** Budget tab form state in `localStorage` per locale (`financial-planner-budget-form-IN`, etc.). Locale switch resets to reference budget for the new locale.

#### 4.16.5 Chart view toggle & savings-rate bands (v3.5)

**Chart view (display-only).** The budget tab offers a `chart_view` segmented control ∈ `monthly` (default) | `yearly`. Inputs stay monthly; the **yearly** view multiplies charted amounts by **12** (simple annualisation, no compounding) on the expense-bucket and expense-by-category bar charts, and chart titles indicate the selected view. The KPI strip and 50/30/20 table always stay monthly. The toggle is ephemeral UI state — not persisted and not part of the §4.16 export payload.

**Savings-rate bands** (visual indicator on the savings-rate KPI):

| Band | Condition | KPI tone |
|------|-----------|----------|
| `low` | `savings_rate_pct < 10` | danger (red) |
| `medium` | `10 ≤ savings_rate_pct < 20` | warning (amber) |
| `high` | `savings_rate_pct ≥ 20` | positive (green) |

Implementation: pure helper `savingsRateBand(pct)` in `src/lib/budget/`, shared by the UI tone mapping. Boundaries: exactly 10 → `medium`; exactly 20 → `high` (the IN reference budget at 20.0% shows green).

### 4.17 Public Provident Fund (PPF) calculator

**Locale:** India-focused savings instrument; tab is visible for all locales with amounts stored in INR. US/UK users see an India-specific disclaimer. Implementation: `src/lib/ppf/`, `src/features/ppf/`.

Educational PPF maturity projection with annual compounding — complements §4.11 retirement corpus (which may aggregate EPF/NPS/PPF) without modelling EPF rules or tax deduction limits.

#### 4.17.1 Inputs

| Field | Type | Required | Notes |
|------|------|----------|------|
| `opening_balance_inr` | number | no | Default `0` — existing PPF balance |
| `annual_contribution_inr` | number | yes | Annual deposit; UI warns when outside ₹500–₹1,50,000 band |
| `interest_rate_pct` | number | yes | Default **7.1%** (government-notified rate for FY 2025–26 Q1; user must verify latest NSC/India Post notification) |
| `years` | integer | yes | Projection horizon ≥ 1; UI notes 15-year minimum account term |

#### 4.17.2 Computations

Simplified annual model (does **not** model monthly deposit timing or the “lowest balance between 5th and last day” rule):

Each year \(y = 1 \ldots \text{years}\):

- `opening_inr` = balance at start of year (year 1 = `opening_balance_inr`)
- `interest_inr` = `roundInr((opening_inr + annual_contribution_inr) × interest_rate_pct / 100)`
- `closing_inr` = `roundInr(opening_inr + annual_contribution_inr + interest_inr)`

Totals:

- `total_contributed_inr` = `annual_contribution_inr × years` (new deposits only; opening balance is separate)
- `maturity_value_inr` = final `closing_inr`
- `total_interest_inr` = `maturity_value_inr − opening_balance_inr − total_contributed_inr`

#### 4.17.3 Warnings

| Code | Condition |
|------|-----------|
| `PPF_BELOW_MIN` | `0 < annual_contribution_inr < 500` |
| `PPF_ABOVE_MAX` | `annual_contribution_inr > 150_000` |
| `PPF_INVALID_YEARS` | `years < 1` |

#### 4.17.4 Outputs

- **KPI strip:** maturity value, total contributed, total interest earned
- **Yearly table:** year, opening balance, contribution, interest credited, closing balance
- **Balance growth chart** (line)

**Trust copy:** methodology one-liner near inputs (annual compounding assumption + verify latest notified rate).

**Export:** CSV of yearly timeline + JSON export of inputs and summary.

**Persistence:** PPF tab form state in `localStorage` per locale (`financial-planner-ppf-form-IN`, etc.). Locale switch resets to reference PPF inputs for the new locale.

### 4.18 Systematic Investment Plan (SIP) calculator

**Locale:** India-focused mutual-fund SIP; tab visible for all locales with amounts in INR. US/UK users see a disclaimer that the model is illustrative DCA (not fund-specific). Implementation: `src/lib/sip/`, `src/features/sip/`.

Educational SIP maturity projection with **monthly** compounding — same engine pattern as §4.11 retirement corpus (monthly contribution after growth). Does not model expense ratios, STCG/LTCG, exit loads, or step-up SIP.

#### 4.18.1 Inputs

| Field | Type | Required | Notes |
|------|------|----------|------|
| `opening_balance_inr` | number | no | Default `0` — existing fund value |
| `monthly_investment_inr` | number | yes | SIP instalment each month |
| `expected_annual_return_pct` | number | yes | Default **12%** (illustrative equity CAGR; not a forecast) |
| `years` | integer | yes | Horizon ≥ 1 |

#### 4.18.2 Computations

Monthly nominal rate: \( r = \text{expected\_annual\_return\_pct} / 100 / 12 \).

Each month \(m = 1 \ldots \text{years} \times 12\):

- `growth_inr` = `roundInr(balance × r)`
- `balance` = `roundInr(balance + growth_inr + monthly_investment_inr)`

Year-end snapshot (months 12, 24, …): record `opening_inr`, `contribution_inr` (= `monthly_investment_inr × 12`), `gains_inr` (= `closing_inr − opening_inr − contribution_inr`), `closing_inr`.

Totals:

- `total_invested_inr` = `monthly_investment_inr × years × 12`
- `maturity_value_inr` = final balance
- `total_gains_inr` = `maturity_value_inr − opening_balance_inr − total_invested_inr`

#### 4.18.3 Warnings

| Code | Condition |
|------|-----------|
| `SIP_INVALID_YEARS` | `years < 1` |
| `SIP_NO_CONTRIBUTION` | `monthly_investment_inr = 0` and `opening_balance_inr = 0` |

#### 4.18.4 Outputs

- **KPI strip:** maturity value, total invested, total gains
- **Yearly table:** year, opening, contributions, gains, closing balance
- **Balance growth chart** (line)

**Trust copy:** methodology one-liner (monthly compounding, illustrative return, not fund advice).

**Export:** CSV of yearly timeline + JSON export of inputs and summary.

**Persistence:** SIP tab form state in `localStorage` per locale (`financial-planner-sip-form-IN`, etc.).

### 4.19 Sukanya Samriddhi Yojana (SSY) calculator

**Locale:** India-focused savings scheme for a girl child; tab visible for all locales with amounts in INR. US/UK users see an India-specific disclaimer. Implementation: `src/lib/ssy/`, `src/features/ssy/`.

Educational SSY maturity projection with annual compounding — complements §4.17 PPF and §4.18 SIP without modelling partial withdrawals, transfer rules, or Section 80C limits.

#### 4.19.1 Inputs

| Field | Type | Required | Notes |
|------|------|----------|------|
| `annual_contribution_inr` | number | yes | Annual deposit; UI warns when outside ₹250–₹1,50,000 band |
| `girl_age_years` | integer | yes | Girl child's age at account opening (today); UI warns when &gt; 10 or when maturity cannot be projected |
| `interest_rate_pct` | number | yes | Default **8.2%** (government-notified rate for FY 2025–26 Q1; user must verify latest NSC/India Post notification) |

Account is assumed opened **now** with zero opening balance. Maturity horizon is derived: `years_to_maturity = 21 − girl_age_years`.

#### 4.19.2 Computations

Simplified annual model (does **not** model monthly deposit timing or official lowest-balance interest rules):

- `deposit_years` = `min(years_to_maturity, 15)` — SSY allows deposits for up to 15 years from opening
- Each year \(y = 1 \ldots \text{years\_to\_maturity}\):
  - `contribution_inr` = `annual_contribution_inr` when \(y \le \text{deposit\_years}\), else `0`
  - `interest_inr` = `roundInr((opening_inr + contribution_inr) × interest_rate_pct / 100)`
  - `closing_inr` = `roundInr(opening_inr + contribution_inr + interest_inr)`
  - `girl_age` = `girl_age_years + y`

Totals:

- `total_contributed_inr` = `annual_contribution_inr × deposit_years`
- `maturity_value_inr` = final `closing_inr` (when girl child reaches age 21)
- `total_interest_inr` = `maturity_value_inr − total_contributed_inr`

#### 4.19.3 Warnings

| Code | Condition |
|------|-----------|
| `SSY_BELOW_MIN` | `0 < annual_contribution_inr < 250` |
| `SSY_ABOVE_MAX` | `annual_contribution_inr > 150_000` |
| `SSY_AGE_ABOVE_MAX` | `girl_age_years > 10` |
| `SSY_INVALID_AGE` | `girl_age_years < 0` or `years_to_maturity < 1` |

#### 4.19.4 Outputs

- **KPI strip:** maturity value at age 21, total contributed, total interest earned
- **Yearly table:** year, girl's age, opening balance, contribution, interest credited, closing balance
- **Balance growth chart** (line)

**Trust copy:** methodology one-liner (15-year deposit cap, interest until age 21, verify latest notified rate).

**Export:** CSV of yearly timeline + JSON export of inputs and summary.

**Persistence:** SSY tab form state in `localStorage` per locale (`financial-planner-ssy-form-IN`, etc.).

### 4.20 Gratuity calculator

**Locale:** India-focused employment benefit; tab visible for all locales with amounts in INR. US/UK users see an India-specific disclaimer. Implementation: `src/lib/gratuity/`, `src/features/gratuity/`.

Educational statutory gratuity estimate under the Payment of Gratuity Act — does not model tax exemption limits or employer-specific policies.

#### 4.20.1 Inputs

| Field | Type | Required | Notes |
|------|------|----------|------|
| `last_drawn_salary_inr` | number | yes | Monthly salary including basic + DA |
| `years_of_service` | number | yes | Completed years of continuous service |

#### 4.20.2 Computations

Statutory formula:

\[
\text{gratuity} = \text{roundInr}\left(\frac{\text{last\_drawn\_salary\_inr} \times 15 \times \text{years\_of\_service}}{26}\right)
\]

- `gratuity_payable_inr` = `min(raw_gratuity_inr, 20_00_000)` — statutory cap
- `is_capped` = `raw_gratuity_inr > 20_00_000`

#### 4.20.3 Warnings

| Code | Condition |
|------|-----------|
| `GRATUITY_BELOW_MIN_YEARS` | `years_of_service < 5` |
| `GRATUITY_CAPPED` | `raw_gratuity_inr > 20_00_000` |

#### 4.20.4 Outputs

- **KPI strip:** gratuity payable, formula amount, years of service
- **Trust copy:** methodology one-liner (formula, cap, basic+DA assumption)

**Export:** JSON export of inputs and summary.

**Persistence:** Gratuity tab form state in `localStorage` per locale (`financial-planner-gratuity-form-IN`, etc.).

### 4.21 Lumpsum investment calculator

**Locale:** general one-time investment projection; tab visible for all locales with amounts stored in INR (India), USD (US), or GBP (UK) via the locale currency field. Implementation: `src/lib/lumpsum/`, `src/features/lumpsum/`.

Educational lumpsum growth projection with **annual** compounding — complements §4.18 SIP (monthly instalments) without modelling expense ratios, taxes, or exit loads.

#### 4.21.1 Inputs

| Field | Type | Required | Notes |
|------|------|----------|------|
| `principal_inr` | number | yes | One-time investment at the start |
| `expected_annual_return_pct` | number | yes | Default **12%** (illustrative CAGR; not a forecast) |
| `years` | integer | yes | Holding period ≥ 1 |

#### 4.21.2 Computations

Simplified annual model (no ongoing contributions):

Each year \(y = 1 \ldots \text{years}\):

- `opening_inr` = balance at start of year (year 1 = `principal_inr`)
- `interest_inr` = `roundInr(opening_inr × expected_annual_return_pct / 100)`
- `closing_inr` = `roundInr(opening_inr + interest_inr)`

Totals:

- `principal_inr` = initial investment (rounded)
- `maturity_value_inr` = final `closing_inr`
- `total_gains_inr` = `maturity_value_inr − principal_inr`

#### 4.21.3 Warnings

| Code | Condition |
|------|-----------|
| `LUMPSUM_INVALID_YEARS` | `years < 1` |
| `LUMPSUM_NO_PRINCIPAL` | `principal_inr ≤ 0` |

#### 4.21.4 Outputs

- **KPI strip:** future value, principal invested, total gains
- **Yearly table:** year, opening balance, interest credited, closing balance
- **Balance growth chart** (line)

**Trust copy:** methodology one-liner (one-time principal, annual compounding, illustrative return, not investment advice).

**Export:** CSV of yearly timeline + JSON export of inputs and summary.

**Persistence:** Lumpsum tab form state in `localStorage` per locale (`financial-planner-lumpsum-form-IN`, etc.).

---

### 4.22 Balance transfer / refinance comparator

**Locale:** all locales (pure `computeEmi` math; currency label follows the active locale). Lives on the **loan tab** as an advisory panel — it does **not** change scenarios, schedules, or persisted form state (idea backlog A-2). Implementation: `src/lib/loan/balanceTransfer.ts`, loan-tab `BalanceTransferPanel`.

Answers "should I switch my lender": compare staying on the current loan vs transferring the **outstanding balance** to a new lender at a different rate with one-time transfer costs, and surface the **breakeven month** where cumulative EMI savings recover those costs.

#### 4.22.1 Inputs

The **current-loan** side reuses the loan form: `principal_inr` (treated as today's outstanding balance), `annual_interest_rate`, `tenure_months` (remaining months). The **new-lender** side is panel-local (not persisted with form state or §4.9.1 scenario slots — same treatment as §4.4.4 goal-seek inputs):

| Field | Type | Notes |
|-------|------|-------|
| `new_annual_rate_pct` | number &gt; 0 | New lender's annual rate |
| `processing_fee_type` | enum | `percent` (default; % of outstanding balance) or `flat` |
| `processing_fee_value` | number ≥ 0 | % of `principal_inr` when `percent`; currency amount when `flat` |
| `other_costs_inr` | number ≥ 0 | One-time extras: stamp duty / MOD / legal / admin — include any current-lender foreclosure or ERC charge here |

#### 4.22.2 Computations

Apples-to-apples: **tenure is held equal** (`tenure_months` on both sides) and both sides use the **formula EMI** — the §4.4.3 `emi_basis = current` override does **not** apply to this panel:

- `current_emi_inr = computeEmi(principal_inr, annual_interest_rate, tenure_months)`
- `new_emi_inr = computeEmi(principal_inr, new_annual_rate_pct, tenure_months)`
- `monthly_saving_inr = roundInr(current_emi_inr − new_emi_inr)`
- `transfer_costs_inr = roundInr(processing_fee + other_costs_inr)` where `processing_fee` = `processing_fee_value` (`flat`) or `processing_fee_value / 100 × principal_inr` (`percent`)
- `current_total_interest_inr = roundInr(current_emi_inr × tenure_months − principal_inr)`; same formula for `new_total_interest_inr` with `new_emi_inr`
- `gross_interest_saved_inr = roundInr(current_total_interest_inr − new_total_interest_inr)`
- `net_savings_inr = roundInr(gross_interest_saved_inr − transfer_costs_inr)`
- `breakeven_month` = smallest integer `m ≥ 1` with `m × monthly_saving_inr ≥ transfer_costs_inr`, i.e. `max(1, ceil(transfer_costs_inr / monthly_saving_inr))`; **null** when `monthly_saving_inr ≤ 0` or when that `m > tenure_months`

Because principal and tenure match on both sides, `gross_interest_saved_inr = tenure_months × monthly_saving_inr` (within paise rounding) — the breakeven and net-savings stories are consistent by construction.

#### 4.22.3 Warnings

| Code | Condition |
|------|-----------|
| `NEW_RATE_NOT_LOWER` | `new_annual_rate_pct ≥ annual_interest_rate` (no monthly saving; breakeven never) |
| `BREAKEVEN_BEYOND_TENURE` | `monthly_saving_inr > 0` but `ceil(transfer_costs_inr / monthly_saving_inr) > tenure_months` (costs never recouped in the remaining tenure) |

#### 4.22.4 Outputs (panel KPIs)

Current EMI, new EMI, **monthly saving**, transfer costs, **breakeven month** ("costs recovered by month M"), gross interest saved, **net savings** over the remaining tenure. Warnings render inline with plain-language copy. Empty or unparsable new-lender inputs show a hint instead of results (no warning spam). Educational only (§14) — actual transfer terms, top-up loans, and charges vary by lender.

---

## 5. Non-Functional Requirements

- **Deterministic:** same inputs → same outputs (document rounding).  
- **Explainability:** hover / help text showing formulas.  
- **Privacy:** default offline-first; no server required for v1.  
- **Accessibility:** labels for all inputs, readable tables; planner tab bar supports arrow-key navigation (WAI-ARIA tabs pattern).  
- **Validation:** block negative numbers; show inline errors.
- **Form persistence (v1.7):** loan tab inputs survive browser refresh via `localStorage`; locale-specific keys; cleared on confirmed locale switch.

### 5.1 Analytics (optional GA4)

When `VITE_GA_MEASUREMENT_ID` is set at build time, the hosted app may load **Google Analytics 4** (`gtag.js`). Analytics must **not** transmit loan amounts, form field values, or other user-entered financial data.

**Privacy rules (all tiers)**

- Never send principal, EMI, corpus, salary, export file contents, or free-text user input.
- `utm_*` and `referrer_host` are allowed only when they contain **no** email-like tokens or obvious PII; truncate each string to **64** characters; omit empty values.
- `locale` on any event is `IN` \| `US` \| `UK` (see [`SPEC-UK.md`](SPEC-UK.md) §5).
- Acquisition parameters captured on first load are stored in **`sessionStorage`** for the browser tab session only (not `localStorage`); they are attached to later events in the same session but never written to form-persistence keys (§5 form persistence).

**Page views**

- Initial load: virtual path `/`, title `FinancialPlanner — Home`.
- Tab change: virtual path `/tab/{tab_id}` with a human-readable title.

#### 5.1.1 Tier 1 — Acquisition & conversion capture

Ship first. Enables channel attribution and GA4 conversion reporting without new UI beyond an optional share control (§8).

**`session_start`** — fire **once** per browser tab session, immediately after `initAnalytics()` succeeds and before the first `page_view`:

| Parameter | Source | Notes |
|-----------|--------|-------|
| `utm_source` | `URLSearchParams` | Standard UTM |
| `utm_medium` | `URLSearchParams` | Standard UTM |
| `utm_campaign` | `URLSearchParams` | Standard UTM |
| `utm_content` | `URLSearchParams` | Optional |
| `utm_term` | `URLSearchParams` | Optional; search keywords only — never user-typed form text |
| `referrer_host` | `document.referrer` | Hostname only (e.g. `google.com`); empty when direct |
| `landing_tab` | `?tab=` or default `loan` | Tab ID at first paint |
| `locale` | active locale | `IN` \| `US` \| `UK` |
| `page_path` | current path | Same helper as other events |

**GA4 conversion events** — document in `README.md`; mark these as conversions in the GA4 property (operator step, not code):

| Event | Rationale |
|-------|-----------|
| `loan_export_schedule_csv` | Primary loan value moment |
| `loan_export_scenario_json` | Saved scenario |
| `debt_export_timeline_csv` | Debt planner value |
| `debt_export_json` | Debt planner value |
| `retirement_export_timeline_csv` | Retirement value |
| `retirement_export_json` | Retirement value |
| `strategy_export_comparison_csv` | Strategy comparison value |
| `strategy_export_json` | Strategy value |
| `game_export_json` | Strategic module value |
| `share_link_copy` | Viral distribution |
| `share_link_facebook` | Viral distribution (Facebook sharer) |
| `feedback_github_click` | Product feedback intent |

**`share_link_copy`** — user activates “Copy link to this tab” (§8):

| Parameter | Value |
|-----------|-------|
| `tab_id` | Active tab |
| `locale` | Active locale |
| `page_path` | Current path |

Copied URL must be the canonical tab URL (`tabPageUrl` from SEO helpers) with `utm_source=share` and `utm_medium=copy` appended. No scenario inputs or amounts in the URL.

**`share_link_facebook`** — user activates “Share on Facebook” (§8):

| Parameter | Value |
|-----------|-------|
| `tab_id` | Active tab |
| `locale` | Active locale |
| `page_path` | Current path |

Opens Facebook’s sharer dialog (`https://www.facebook.com/sharer/sharer.php`) in a new window/tab with `u` set to the canonical tab URL plus `utm_source=facebook` and `utm_medium=social`. No scenario inputs, amounts, or form text in the shared URL. Does **not** load the Meta Pixel or any Facebook SDK (§11).

#### 5.1.2 Tier 2 — Engagement & performance capture

Ship after Tier 1. Adds session-quality metrics. **Web consent banner:** when `VITE_GA_MEASUREMENT_ID` is set and the app runs in a normal browser (not the Capacitor native shell), show an accept/decline strip before loading `gtag.js`. Persist choice in `localStorage` key `financial-planner-analytics-consent` (`accept` \| `reject`). Call `initAnalytics()` only after `accept`. Users may still block GA via browser extensions or Google’s opt-out add-on (footer terms). The native Android shell (§5.2) continues to auto-init without a banner when GA is enabled.

**`session_summary`** — fire **once** on `pagehide` / `visibilitychange` (hidden) when analytics initialized; use `navigator.sendBeacon` or `gtag` `transport_type: 'beacon'` when available:

| Parameter | Value |
|-----------|-------|
| `tabs_visited_count` | Distinct `tab_id` values seen this session (integer ≥ 1) |
| `had_export` | `true` if any export event fired this session, else `false` |
| `locale` | Locale at session end |
| `page_path` | Path at unload |

**`web_vitals`** — fire when Core Web Vitals are available (e.g. `web-vitals` library); one event per metric per page load:

| Parameter | Value |
|-----------|-------|
| `metric_name` | `LCP` \| `INP` \| `CLS` \| `FCP` \| `TTFB` |
| `metric_value` | Rounded number (CLS to 3 decimal places) |
| `metric_rating` | `good` \| `needs-improvement` \| `poor` per web.dev thresholds |
| `page_path` | Current path |

**`feedback_helpful`** (optional Tier 2 UI) — thumbs up/down on active tab:

| Parameter | Value |
|-----------|-------|
| `helpful` | `true` \| `false` |
| `tab_id` | Active tab |
| `locale` | Active locale |
| `page_path` | Current path |

No free-text field; no follow-up PII.

#### 5.1.3 Named interaction events (baseline + Tier 1–2)

Explicit `gtag` events — not inferred from generic DOM clicks:

| Event name | When | Parameters (no PII) |
|------------|------|-------------------|
| `session_start` | First analytics init per tab session (§5.1.1) | `utm_*`, `referrer_host`, `landing_tab`, `locale`, `page_path` |
| `tab_select` | User selects a planner tab | `tab_id`, `page_path` |
| `locale_change` | User confirms locale switch | `locale` (`IN` \| `US` \| `UK`), `page_path` |
| `loan_load_reference` | “Load reference scenario” | `locale`, `page_path` |
| `loan_export_schedule_csv` | Loan schedule CSV export | `scenario_view`, `locale`, `page_path` |
| `loan_export_scenario_json` | Loan scenario JSON export | `scenario_view`, `locale`, `page_path` |
| `loan_import_scenario_json` | Loan scenario JSON import (file) | `scenario_view`, `locale`, `page_path`, `success` (`true` \| `false`) |
| `loan_scenario_view_change` | Loan schedule scenario dropdown | `scenario_view`, `locale`, `page_path` |
| `loan_prepay_source_change` | One-time prepay source dropdown | `prepay_source`, `locale`, `page_path` |
| `loan_staged_prepay_add` | Add staged prepayment row | `page_path` |
| `loan_staged_prepay_remove` | Remove staged prepayment row | `page_path` |
| `debt_add` | Add debt row | `debt_count`, `page_path` |
| `debt_remove` | Remove debt row | `debt_count`, `page_path` |
| `debt_strategy_change` | Avalanche / snowball schedule view | `strategy`, `page_path` |
| `debt_export_timeline_csv` | Debt payoff timeline CSV export | `strategy`, `locale`, `page_path` |
| `debt_export_json` | Debt planner JSON export | `strategy`, `locale`, `page_path` |
| `retirement_scenario_select` | Retirement yearly timeline scenario | `scenario_id`, `page_path` |
| `retirement_export_timeline_csv` | Retirement yearly timeline CSV export | `scenario_id`, `locale`, `page_path` |
| `retirement_export_json` | Retirement planner JSON export | `scenario_id`, `locale`, `page_path` |
| `strategy_tier_preset` | Strategy take-home tier shortcut | `preset_id`, `locale`, `page_path` |
| `strategy_export_comparison_csv` | Strategy comparison CSV export | `locale`, `page_path` |
| `strategy_export_json` | Strategy planner JSON export | `locale`, `page_path` |
| `game_profile_change` | Game profile dropdown | `profile_id`, `page_path` |
| `game_export_json` | Game payoff matrix JSON export | `profile_id`, `locale`, `page_path` |
| `share_link_copy` | “Copy link to this tab” (§5.1.1) | `tab_id`, `locale`, `page_path` |
| `share_link_facebook` | “Share on Facebook” (§5.1.1) | `tab_id`, `locale`, `page_path` |
| `session_summary` | Tab session end (§5.1.2) | `tabs_visited_count`, `had_export`, `locale`, `page_path` |
| `web_vitals` | Core Web Vitals sample (§5.1.2) | `metric_name`, `metric_value`, `metric_rating`, `page_path` |
| `feedback_helpful` | Thumbs up/down (§5.1.2, optional) | `helpful`, `tab_id`, `locale`, `page_path` |
| `feedback_github_click` | Footer “Report on GitHub” | `page_path` |
| `footer_commit_link_click` | Footer commit SHA link | `page_path` |
| `footer_terms_toggle` | Terms `<details>` open/close | `open` (boolean), `page_path` |
| `footer_ga_optout_click` | GA opt-out link in terms | `page_path` |

**Out of scope for analytics:** per-keystroke input changes, amortisation row data, exported file contents, blanket delegated click listeners on all DOM elements, third-party ad/marketing pixels, and cross-session user IDs derived from form data.

### 5.2 Android native wrapper (Capacitor)

Ship the same React SPA inside a **Capacitor** Android WebView shell (`android/`). The native app is an **offline-first** distribution of the calculator — no backend, no Play Store push backend in v1.

**Build & packaging**

| Item | Value |
|------|-------|
| App ID | `com.eswar.financialplanner` |
| Web bundle | `dist/` copied by `npx cap sync android` |
| Vite base (mobile) | `./` (relative asset paths for `file://` / WebView) |
| Min SDK | Capacitor 8 default (`android/variables.gradle`) |

**Scripts (repo root):** `npm run build:mobile` → `npm run cap:sync` → optional `npm run android:assemble` (debug APK via Gradle).

**Platform behaviour**

- **Loan / debt / retirement / strategy / game** — identical domain logic to the web SPA; `localStorage` persistence (§5 form persistence) works in the WebView.
- **Analytics (§5.1)** — optional when `VITE_GA_MEASUREMENT_ID` is set at mobile build time; same PII rules. Init on load with **no consent banner** in the native shell (§5.1.2).
- **Exports (CSV / JSON)** — use Capacitor share / download affordances where the WebView allows; file pickers for import follow Android WebView behaviour.

**Non-goals (Android v1):** iOS build, FCM push, in-app billing, Play Store listing automation, deep-link URL schemes beyond default Capacitor app links.

---

## 6. Data Models (TypeScript-friendly sketch)

```ts
type PrepaymentPolicy =
  | "recompute_tenure_keep_emi"
  | "recompute_emi_keep_tenure";

type PfTrancheDestination = "loan_prepay" | "cash_buffer" | "split";

interface PrepaymentEvent {
  month: number; // 1-based index from scenario start
  amount_inr: number;
  policy: PrepaymentPolicy;
  label?: string;
}

interface PfUnemploymentConfig {
  enabled: boolean;
  start_month: number; // when unemployment begins
  pf_corpus_start_inr: number;
  tranche1: { month: number; pct: 0.75; destination: PfTrancheDestination; loan_fraction?: number };
  tranche2: { month: number; pct: 0.25; destination: PfTrancheDestination; loan_fraction?: number };
}

interface Scenario {
  id: string;
  name: string;
  prepayments: PrepaymentEvent[];
  extra_principal_inr?: number;
  pf_unemployment?: PfUnemploymentConfig;
  monthly_income_inr?: number;
  monthly_living_expense_inr?: number;
}

interface SimulationResult {
  scenario_id: string;
  rows: AmortRow[];
  totals: {
    total_paid_inr: number;
    total_interest_inr: number;
    total_prepayments_inr: number;
    payoff_month: number;
  };
}

type PlayerId = "B" | "L" | "H" | "N";

type GameProfileId =
  | "GAME_BL_SIM_FEE"
  | "GAME_BL_SEQ_L_FEE"
  | "GAME_BH_SIM_SPLIT"
  | "GAME_BH_COOP_PARETO"
  | "GAME_BN_SEQ_N_UE"
  | "GAME_BN_SIM_UE_TIMING";
  // v1.3: BLH, BLN, BHN, BLHN, BL_SIM_RATE_BUMP, BL_MIXED_FEE

interface GameActionProfile {
  b_lump?: string;
  b_policy?: string;
  b_extra?: string;
  l_fee?: string;
  h_split?: string;
  n_employment?: string;
  n_pf_route?: string;
}

interface GameEquilibrium {
  action_profile: GameActionProfile;
  payoffs: Partial<Record<PlayerId, number>>;
  is_pure: boolean;
}

interface GameResult {
  game_profile_id: GameProfileId;
  payoff_matrix: unknown; // shape depends on profile; JSON-serialisable
  equilibria: GameEquilibrium[];
  recommended_b_action?: GameActionProfile;
  warnings: string[];
  underlying_scenario_ids: string[];
}

interface AmortRow {
  month: number;
  opening_principal_inr: number;
  interest_inr: number;
  scheduled_principal_inr: number;
  extra_principal_inr: number;
  prepayment_inr: number;
  closing_principal_inr: number;
  emi_inr: number;
  cash_balance_inr?: number;
  events?: string[];
}
```

---

## 7. Algorithm Notes (implementation hints)

### 7.1 EMI with changing principal / tenor

When `recompute_emi_keep_tenure` after prepayment at month `k`:

- Let `P_k` be balance after prepayment.  
- Remaining months `n_rem = n - (k - 1)` (define inclusive/exclusive consistently and test).  
- New EMI uses `P_k`, `r`, `n_rem`.

When `recompute_tenure_keep_emi`:

- Iterate month simulation until balance ≤ 0 using fixed EMI from **`resolveKeepEmi`** (§4.4.3): baseline formula by default, or the user-entered `current_emi_inr` when `emi_basis = current`.

### 7.2 Closed-form months-to-payoff (optional fast path)

For fixed EMI `A`, rate `r`, principal `P`:

\[
n = \frac{\ln\left(\frac{A}{A - Pr}\right)}{\ln(1+r)}
\]

Use only when `A > Pr`. Handle final-month fractional payoff by simulation for accuracy.

### 7.3 PF unemployment tranche months

Interpret “after 1 month” as **end of month 1 relative to unemployment start**:

- If `unemployment_start_month = S`, tranche1 applies at month `S` (or `S+0` depending on zero-index convention — **pick 1-based for UI**, document mapping).  
- Spec recommendation:  
  - `U` = unemployment start month index (1-based)  
  - Tranche1 at `U` (end of first unemployment month)  
  - Tranche2 at `U + 11` if tranche1 is month 1 and tranche2 end of month 12 of unemployment (i.e., 12 months later **inclusive**); implement exactly as:  
    - **Tranche1 month = U**  
    - **Tranche2 month = U + 11** (totals 12 months span) **OR** `U + 12` if you interpret “end of one year” as 12 months after tranche1.  

**Decision (canonical):**  
- Tranche1 at `U` (first month completion)  
- Tranche2 at `U + 11` to represent **month 12 of the unemployment year** from `U`  
Engineers must add unit tests for off-by-one with an example: `U=1` → tranche2 at month `12`.

---

## 8. UI Specification (minimum viable)

### Screens

1. **Inputs**  
   - Loan + assets + unemployment toggle + budget fields  
1b. **Budget tab**  
   - Income/expense category tables, investment holdings, KPI strip, 50/30/20 comparison, charts, export  
2. **Scenario builder**  
   - Checkboxes for presets + advanced JSON/YAML optional (defer)  
3. **Results**  
   - Comparison table + drill-down per scenario  
4. **Schedule**  
   - Virtualised table for 600 rows max  

### Deploy metadata (footer)

- At **build time**, embed the git commit used for the bundle: full SHA, short SHA (7+ chars), and commit timestamp (ISO 8601).  
- Show in the **site footer** on every screen: label **“Latest push”**, human-readable commit date, and short SHA linking to `https://github.com/{owner}/{repo}/commit/{sha}`. Default repo: `eswarkrishna/FinancialPlanner` (override via `VITE_GITHUB_REPO` at build).  
- If git metadata is unavailable (e.g. tarball without `.git`), **omit** the line — do not show placeholders or “unknown”.

### SEO metadata

Patterns follow [`docs/research/2026-07-financial-sites-seo.md`](research/2026-07-financial-sites-seo.md) (survey of NerdWallet/Bankrate/EMI-calculator page conventions). Path routes and crawler fallback follow [`docs/research/2026-07-seo-routes-noscript.md`](research/2026-07-seo-routes-noscript.md).

- **Titles:** keyword-first per tab, brand suffix last — `{Keyword phrase} | FinancialPlanner`, target ≤ ~65 characters (e.g. “Loan EMI Calculator with Prepayment | FinancialPlanner”). The loan tab doubles as the home/canonical `/` title.
- **Descriptions:** unique per tab, **120–160 characters**, lead with the tool’s benefit; “Free” allowed, no keyword stuffing.
- **Canonical URLs (path slugs):** each planner tab has a **path slug** under `VITE_BASE` (not query-param tabs):

  | Tab id | Path slug | Example (GitHub Pages) |
  |--------|-----------|-------------------------|
  | `loan` | `/` | `…/FinancialPlanner/` |
  | `debt` | `/debt` | `…/FinancialPlanner/debt` |
  | `retirement` | `/retirement` | `…/FinancialPlanner/retirement` |
  | `ppf` | `/ppf` | `…/FinancialPlanner/ppf` |
  | `sip` | `/sip` | `…/FinancialPlanner/sip` |
  | `strategies` | `/payoff-strategies` | `…/FinancialPlanner/payoff-strategies` |
  | `strategic` | `/what-if-games` | `…/FinancialPlanner/what-if-games` |
  | `budget` | `/budget` | `…/FinancialPlanner/budget` |

  `tabPageUrl(tabId)` returns the full absolute URL with the path slug. **Legacy** `/?tab={id}` URLs **redirect** to the path slug on load (`history.replaceState`); query params other than `tab` (e.g. UTM) are preserved. **Legacy path slugs** `/strategies` and `/strategic` redirect client-side to `/payoff-strategies` and `/what-if-games`; production builds also emit static redirect shells at the old paths (canonical + meta refresh). Capacitor / `VITE_BASE=./` mobile builds are exempt — they load `./index.html` only (web deploy targets carry path routing).

- **Build output (web):** production `vite build` emits:
  - `dist/index.html` — loan/home shell;
  - `dist/{slug}/index.html` for each non-loan tab (`debt`, `retirement`, `ppf`, `sip`, `payoff-strategies`, `what-if-games`, `budget`);
  - `dist/strategies/index.html` and `dist/strategic/index.html` — legacy redirect shells pointing at canonical slugs;
  - `dist/404.html` — copy of the home shell (safety net for unmatched paths).
  Each shell has tab-specific `<title>`, description, canonical, OG/Twitter tags, and JSON-LD baked at build time (same token injection as home).

- **`<noscript>` fallback:** each HTML shell includes a `<noscript>` block **before** `#root` with:
  - ≥ **2 sentences** of plain-text describing **that** calculator’s purpose (source: tab `description` or dedicated copy);
  - `<a href>` links to every other calculator path slug (relative to `VITE_BASE`).
  Enables crawlers and users without JavaScript to see meaningful content in the first HTML response.

- **Heading hierarchy:** exactly **one `<h1>` per tab view** — the calculator keyword phrase (e.g. “Loan EMI Calculator with Prepayment”), not the site brand. The brand “FinancialPlanner” appears in the header as styled text (not `<h1>`). Section headings use `<h2>` / `<h3>` without skipped levels.

- **Internal linking:** each tab panel includes a **“Related calculators”** (or equivalent) block with ≥ **1 contextual** `<a href>` to another calculator path (real links for crawlability; same-origin navigation may also update the active tab). Copy should be intent-based (e.g. loan → retirement), not a generic footer list only.

- **Home framing:** on the loan/home tab, a short **“suite of 11 tools”** tagline appears above the fold (including mobile) listing loan, debt, retirement, PPF, SIP, SSY, gratuity, lumpsum, budget, payoff strategies, and what-if games.

- **Explainer content:** each tab includes **100–200 words** of unique visible copy (formula summary + short example walkthrough) **below** the calculator inputs and results (after the KPI strip and schedule on loan/strategy tabs). Not duplicated across tabs; not hidden behind JS-only expanders for the primary paragraph.

- **Feedback:** optional “Helpful?” thumbs control appears **after** calculator results (below explainer copy on each tab).

- **JSON-LD (per tab, updated on tab change):**
  - `WebApplication` — `applicationCategory: FinanceApplication`, `featureList` (one entry per planner tab), `isAccessibleForFree: true`, `inLanguage` (`en-IN`, `en-US`, `en-GB`), `offers` price 0, `dateModified` from build commit date, `publisher` `Organization` with GitHub `sameAs`.
  - `BreadcrumbList` — `Home → {tab label}` for non-loan tabs; omitted on the loan/home tab.
  - No `FAQPage` markup unless matching visible Q&A content exists (Google deprecated FAQ rich results May 2026).
- **Head hygiene (static in `index.html`):** `robots` meta `index, follow, max-image-preview:large`, `og:site_name`, `og:locale` (default `en_IN` in build shells; runtime updates per IN/US/UK locale switch), `og:image:alt`, `theme-color` (teal accent `#0d9488`). Inter font is **self-hosted** via `@fontsource/inter` (no Google Fonts CDN). Production builds inject a **Content-Security-Policy** meta tag from `security/content-security-policy.txt`; CloudFront deploys add the same policy as an HTTP response header. **`dist/404.html`** carries `robots` `noindex` (must not inherit the home canonical for indexing).
- **Sitemap:** every tab path URL with `<lastmod>` set to the build commit date (ISO 8601 date); omit `<lastmod>` when git metadata is unavailable. Sitemap uses path slugs, not `?tab=` query strings.
- Existing rules stay: canonical per tab, OG/Twitter tags mirrored, `robots.txt` + `sitemap.xml` generated on build, no user data in URLs (§5.1).

### Analytics UI (§5.1 Tier 1–2)

- **Copy link to this tab** — control in the footer feedback region (`AppFooter`). Label: “Copy link to this tab”. On success, brief inline confirmation (“Link copied”). URL per §5.1.1 (`utm_source=share`, `utm_medium=copy`).  
- **Share on Facebook** — control next to the copy-link action in `AppFooter`. Label: “Share on Facebook”. Opens Facebook’s sharer with the tab URL per §5.1.1 (`utm_source=facebook`, `utm_medium=social`) and fires `share_link_facebook`. No Meta Pixel / Facebook SDK.  
- **Analytics consent (§5.1.2)** — when GA is enabled in the web app, show accept/decline strip before loading gtag; persist `financial-planner-analytics-consent`. Footer terms disclose GA, `localStorage` sensitivity, and link to Google’s opt-out add-on.  
- **Helpful? (Tier 2, optional)** — thumbs up/down **after** calculator results and explainer copy; one vote per tab per session (disable after click).

### Comparison table columns

Scenario name; Payoff month; Total interest; Δ interest vs BASE; Total outflows; Min cash balance (if simulated); Notes/warnings.

### Visual design (Calm planner)

Design tokens and layout follow [`docs/research/2026-07-ui-redesign-figma-direction.md`](research/2026-07-ui-redesign-figma-direction.md) (PR #14 Figma direction).

- **Shell:** Sticky header with brand + locale segmented control; **sidebar navigation on desktop** (≥1024px), horizontal tab scroll on smaller viewports.  
- **KPI strip:** Loan and Strategies tabs show a summary row (payoff, total interest, Δ vs baseline, min cash, warning count) when results are available — visible without horizontal scroll on mobile. **Headline KPI currency values** round to **whole rupees / dollars / pounds**; **INR KPIs ≥ ₹1 lakh** also show a lakh/crore suffix (e.g. `₹50,00,000 · 50 lakh`); paise and cents appear only in schedule and comparison tables.  
- **Grouped inputs:** Loan tab uses collapsible sections (loan terms, assets, cashflow/stress, advanced).  
- **Scenario selection:** Schedule drill-down uses **scenario cards** (radiogroup), not an exclusive long `<select>`. Comparison table remains for audit numbers.  
- **Strategic tab:** Payoff matrix includes a **heatmap** visualization alongside the table (§4.13.9 export unchanged).  
- **Typography:** `font-variant-numeric: tabular-nums` on currency columns.  
- **Tokens:** Teal accent (`#0d9488`), slate-100 page background, 12px card radius — mirrored in `src/index.css` CSS variables.

---

## 9. Edge Cases & Warnings (must surface in UI)

- Prepayment > outstanding principal → clamp + warning.  
- `recompute_tenure_keep_emi` with EMI too low to cover interest (`A ≤ Pr`) → error state explaining negative amortisation.  
- Unemployment mode with **no cash** and **no income** and **EMI > 0** → warn “EMI default risk”; do not silently succeed.  
- PF withdrawals exceeding corpus → error.  
- Gold haircut toggled → show effective liquidation value.

---

## 10. Testing / Acceptance Criteria

**How to verify:** Use **`.cursor/skills/sdd-verify-feature/SKILL.md`** (maps this section to tests + smoke + build). Check off **Phase 3–4** in **[`TASKS.md`](TASKS.md)** as you complete each task.

### Unit tests (required)

1. **EMI matches reference** for: `P=5_000_000`, `annual=7.9`, `n=168` within **₹1** tolerance after rounding policy documented.  
2. **Baseline total interest** within **0.1%** of a reference spreadsheet for same inputs.  
3. **Prepay ₹25L at month 1 + keep EMI**: payoff month ~ **62** for the reference loan (allow ±1 month due to rounding).  
4. **Prepay ₹25L at month 1 + keep tenure 168**: EMI ~ **half** of baseline within **₹50** (rounding).  
5. **PF unemployment**: for `PF0=2_500_000`, verify inflows **1,875,000** then **625,000** on correct months.  
6. **Cashflow**: constructed fixture where income=0, living+EMI exhaust cash in `k` months → system flags shortfall.  
7. **Monthly inflow to loan:** for fixed `monthly_cash_to_loan_inr` &gt; 0, payoff month count is **strictly less** than `BASE` for the same principal/rate/tenure (reference loan).  
7b. **BASE vs salary sweep:** reference loan (§15) with `monthly_salary_inr=100_000` and `monthly_cash_to_loan_inr=0` — `BASE` payoff month = **168**; `BASE_PLUS_SALARY_SWEEP` payoff month ~ **38** (±1 month).

### Multi-debt & retirement (§4.10–§4.11)

8. **Avalanche vs snowball:** for a two-debt fixture, avalanche pays less total interest than snowball when APRs differ and budgets cover minimums.  
9. **Retirement projection:** reference inputs produce `funded_ratio` within **0.01** of hand-calculated corpus / target.

### Personal budget (§4.16)

9b. **Reference budget:** IN fixture — `total_income_inr` = 1,75,000; `total_expenses_inr` = 1,40,000; `net_cash_flow_inr` = 35,000; `savings_rate_pct` = 20 (±0.1).  
9c. **50/30/20 buckets:** needs ₹95,000 (54.3% of income), wants ₹20,000, savings bucket ₹25,000 on reference fixture.  
9d. **Investment projection:** single holding ₹1,00,000, 12% annual, ₹10,000/mo contribution, 12 months — projected value within **₹1** of golden JSON.  
9e. **Deficit warning:** expenses &gt; income → `BUDGET_DEFICIT` in `warnings[]`.

### Golden files

Store JSON golden outputs for scenarios `BASE`, `PREPAY_CASH_25L_TENURE`, `UE_PF_TO_LOAN` with a fixed rounding policy.

### Strategy planner (§4.12)

10. **Equity blend** on reference §15 inputs: `one_time_prepay_inr` = 40% of deployable; `equity_lump_inr` = remainder.  
11. **Nine strategy goldens** (`tier_{a,b,c}` × three strategies) match `src/test/fixtures/strategy/` within documented rounding.

### Game theory (§4.13) — phased

12. **`GAME_BL_SIM_FEE`**: payoff matrix has **10** collapsed cells (12 raw); pure Nash exists for reference loan with `prepayment_fee_inr = 25_000` and fee objective — document equilibrium in golden JSON.  
13. **`GAME_BL_SIM_FEE`**: when `L_FEE_0`, borrower best response is maximum lump in `INTEREST_SAVED_MINUS_FEES` objective (reference loan).  
14. **`GAME_BN_SIM_UE_TIMING`**: **12** cells; max-min borrower action never chooses `B_PREPAY_25` if `min_cash_runway` < 3 months on reference budget fixture (construct in test).  
15. **Oracle purity**: `src/lib/game/` must not duplicate EMI math; all payoffs call §4.3–§4.8 or §4.12 helpers.  
16. **Tier P0 goldens** (when implemented): one JSON per profile in `src/test/fixtures/game/`.

### UI / deploy metadata (§8)

17. **Latest push footer:** when built from git, footer shows “Latest push”, commit date, and short SHA; SHA links to the matching GitHub commit URL for the default repo.

### Analytics (§5.1)

18. **Named events:** with GA enabled in tests, `tab_select` and `loan_export_schedule_csv` call `gtag` with the event names and parameters in §5.1; generic delegated `click` events are **not** emitted for arbitrary DOM clicks.  
19. **Tier 1 `session_start`:** with GA mocked, first init emits `session_start` with `referrer_host` and `landing_tab`; `utm_source` present when `?utm_source=test` in URL.  
20. **Tier 1 `share_link_copy`:** copy control produces a URL containing `utm_source=share` and fires `share_link_copy` with `tab_id`.  
20a. **Tier 1 `share_link_facebook`:** Share on Facebook control builds a sharer URL whose `u` query contains `utm_source=facebook` and `utm_medium=social` (no loan amounts), and fires `share_link_facebook` with `tab_id`.  
21. **Tier 1 locale param:** `locale_change` accepts `UK` as `locale` value. 
22. **Tier 2 `session_summary`:** after visiting two tabs and one export in a mocked session, unload handler emits `session_summary` with `tabs_visited_count` ≥ 2 and `had_export` = `true`.  
23. **Tier 2 analytics consent:** when `VITE_GA_MEASUREMENT_ID` is set, web app shows analytics consent strip; `initAnalytics` runs only after accept; reject leaves GA unloaded.  
24. **Tier 2 `web_vitals`:** mocked LCP sample emits `web_vitals` with `metric_name` = `LCP` and `metric_rating` in allowed enum.

### Persistence & import (§4.9 v1.7)

25. **Loan form persistence:** after loading the reference scenario and editing a field, a simulated refresh (re-mount) restores the same input values from `localStorage` for the active locale.  
26. **Scenario JSON round-trip:** export scenario JSON, parse via import helper, and verify principal/rate/tenure match exported `inputs` within coercion rules.  
27. **Import error handling:** malformed JSON or missing required numeric fields returns a user-visible error without mutating form state.  
28. **Import size cap:** JSON files larger than 5 MB are rejected with a user-visible error.

### Browser automation (E2E smoke)

Run with `npm run test:e2e` (builds the app, serves `dist/` via `vite preview`, drives **Puppeteer**). These complement Vitest/jsdom checks with real-browser smoke coverage.

29. **Shell:** app title, disclaimer footer, and terms summary render on first load.  
30. **Navigation:** all five planner tabs open from URL and tab controls; `?tab=debt` updates the address bar; loan tab clears `tab` query param.  
31. **Loan reference:** “Load reference scenario” shows comparison + schedule; BASE payoff month = **168**.  
32. **Reactive inputs:** editing principal changes comparison payoff month without a submit action.  
33. **Locale:** IN / US / UK segmented control updates `document.documentElement.lang` and principal currency label.  
34. **Persistence:** edited loan principal survives a full page reload (`localStorage`, §4.9).  
35. **Planner panels:** debt, retirement, strategies, and strategic tabs render their primary headings.  
36. **Exports:** after reference load, schedule **Export CSV** and **Export JSON** controls are present.
37. **Budget tab:** `?tab=budget` renders **Personal budget** heading, KPI strip with savings rate, and 50/30/20 comparison section.
38. **Budget reference:** IN reference fixture — income ₹1,75,000, expenses ₹1,40,000, net flow ₹35,000, savings rate **20%** (±0.1 pp).
39. **Budget E2E:** editing an income line updates net cash flow KPI without submit; budget JSON export control present.

### Android native wrapper (§5.2)

40. **Capacitor sync:** after `npm run cap:sync`, `android/app/src/main/assets/public/index.html` exists and references bundled JS/CSS under `assets/public/`.
41. **Debug APK:** `npm run android:assemble` completes `assembleDebug` without error when Android SDK is installed (CI optional).

### SEO metadata (§8)

45. **Keyword titles:** every tab title starts with its keyword phrase and ends with `| FinancialPlanner`; length ≤ 70 characters; titles are unique across tabs.
46. **Descriptions:** every tab description is 120–160 characters and unique across tabs.
47. **JSON-LD:** switching to a non-loan tab injects `WebApplication` (with `featureList`, `isAccessibleForFree`, `publisher.sameAs`) and `BreadcrumbList` (`Home → tab`) into the head; the loan tab omits `BreadcrumbList`; sitemap entries include `<lastmod>` when a build commit date exists.

### SEO path routes & on-page content (§8 extension)

52. **Path URLs:** `tabPageUrl(tabId)` returns path-slug canonicals (`/debt`, not `/?tab=debt`); `getTabFromLocation` resolves tab id from `pathname` relative to `VITE_BASE`; sitemap `<loc>` values use path slugs only.  
53. **Legacy redirect:** loading `/?tab=debt` (with or without other query params) replaces the URL with `/debt` preserving non-`tab` params.  
54. **Build shells:** after `npm run build`, `dist/debt/index.html` (and each non-loan slug) exists with tab-specific `<title>`; `dist/404.html` exists.  
55. **Noscript:** each built HTML shell contains a `<noscript>` block with ≥ 2 sentences describing that calculator and `<a href>` links to all other calculator paths.  
56. **Per-tab h1:** active tab panel has exactly one `<h1>` matching the tab keyword phrase; site brand is not `<h1>`.  
57. **Internal links:** each tab panel renders ≥ 1 contextual `<a href>` to another calculator path slug.  
58. **Explainer copy:** each tab’s visible explainer paragraph is **100–200 words**, unique across tabs (word-count helper or test).
59. **Canonical parity:** for every tab slug, `tabPageUrl(tabId)` equals the built-shell `<link rel="canonical">` and the matching sitemap `<loc>`; URLs must not double-compose the deploy base (e.g. `…/FinancialPlanner/FinancialPlanner/debt`).

### Prepayment fee & strategy comparison (§4.4.1–§4.4.2)

48. **Flat fee:** reference loan, ₹25L month-1 prepay, `prepayment_fee_type = flat`, `prepayment_fee_inr = 25_000` → `prepayment_fees_inr = 25_000` and `net_savings_after_fee_inr = gross_interest_saved_inr − 25_000` for both keep-EMI and keep-tenure policies.  
49. **Percent fee:** same prepay with `prepayment_fee_type = percent`, `prepayment_fee_pct = 1` → fee = **₹25,000** (1% of prepaid principal).  
50. **No fee default:** `prepayment_fee_type = none` → fees = 0 and net savings equals gross interest saved.  
51. **Strategy panel:** when a one-time prepay source has balance &gt; 0, UI shows side-by-side Reduce EMI vs Reduce Tenure with new EMI, payoff months, total interest, gross saved, fees, and net savings; selecting either policy switches the active schedule view.
52. **Floating baseline:** `rate_type = fixed` with empty `rate_changes` → identical totals to pre-§4.3.1 goldens for reference inputs.
53. **Floating reset:** principal ₹50,00,000, tenure 168, initial 7.9%, single change `{ month: 13, annual_rate: 8.5 }` → EMI on month 13 is recomputed from opening balance at 8.5% with 156 months remaining; total interest **greater** than fixed 7.9% baseline.
54. **Trust copy:** loan tab shows methodology one-liner (§4.3.1) and localStorage privacy note near inputs.
55. **Bank validation doc:** `docs/VALIDATION.md` exists with at least one reproducible HDFC or SBI EMI parity case and documented rounding policy.

### PPF calculator (§4.17)

60. **PPF reference:** opening ₹0, annual contribution ₹1,50,000, rate 7.1%, 15 years → `maturity_value_inr = 4,068,209.23`, `total_interest_inr = 1,818,209.23` (half-up paise rounding).  
61. **PPF limits:** annual contribution ₹2,00,000 → warning `PPF_ABOVE_MAX`; contribution ₹400 → warning `PPF_BELOW_MIN`.  
62. **PPF route:** `tabPageUrl("ppf")` resolves `/ppf`; `getTabFromLocation` maps pathname to `ppf` tab id; `dist/ppf/index.html` exists after build.  
63. **PPF trust copy:** PPF tab shows methodology one-liner (§4.17.4) near inputs.  
64. **PPF explainer:** visible explainer paragraph is **100–200 words**, unique across tabs (§8).

### SIP calculator (§4.18)

65. **SIP reference:** opening ₹0, monthly ₹10,000, expected return 12%, 10 years → `maturity_value_inr = 23,00,386.88`, `total_gains_inr = 11,00,386.88` (half-up paise rounding).  
66. **SIP empty:** monthly ₹0 and opening ₹0 → warning `SIP_NO_CONTRIBUTION`.  
67. **SIP route:** `tabPageUrl("sip")` resolves `/sip`; `dist/sip/index.html` exists after build.  
68. **SIP trust copy:** SIP tab shows methodology one-liner (§4.18.4) near inputs.  
69. **SIP explainer:** visible explainer paragraph is **100–200 words**, unique across tabs (§8).

### SSY calculator (§4.19)

70. **SSY reference:** girl age 5, annual contribution ₹1,50,000, rate 8.2% → `years_to_maturity = 16`, `deposit_years = 15`, `maturity_value_inr = 48,43,020.48`, `total_interest_inr = 25,93,020.48` (half-up paise rounding).  
71. **SSY limits:** annual contribution ₹2,00,000 → warning `SSY_ABOVE_MAX`; contribution ₹200 → warning `SSY_BELOW_MIN`; girl age 11 → warning `SSY_AGE_ABOVE_MAX`.  
72. **SSY route:** `tabPageUrl("ssy")` resolves `/ssy`; `getTabFromLocation` maps pathname to `ssy` tab id; `dist/ssy/index.html` exists after build.  
73. **SSY trust copy:** SSY tab shows methodology one-liner (§4.19.4) near inputs.  
74. **SSY explainer:** visible explainer paragraph is **100–200 words**, unique across tabs (§8).

### Gratuity calculator (§4.20)

75. **Gratuity reference:** last drawn salary ₹50,000/month, 10 years → `gratuity_payable_inr = 2,88,461.54` (half-up paise rounding).  
76. **Gratuity cap:** salary ₹1,50,000, 25 years → `gratuity_payable_inr = 20,00,000`, warning `GRATUITY_CAPPED`; 4 years service → warning `GRATUITY_BELOW_MIN_YEARS`.  
77. **Gratuity route:** `tabPageUrl("gratuity")` resolves `/gratuity`; `dist/gratuity/index.html` exists after build.  
78. **Gratuity trust copy:** gratuity tab shows methodology one-liner (§4.20.4) near inputs.

### Lumpsum calculator (§4.21)

83. **Lumpsum reference:** principal ₹1,00,000, expected return 12%, 10 years → `maturity_value_inr = 310,584.83`, `total_gains_inr = 210,584.83` (half-up paise rounding).  
84. **Lumpsum warnings:** principal ₹0 → warning `LUMPSUM_NO_PRINCIPAL`; years `0` → warning `LUMPSUM_INVALID_YEARS`.  
85. **Lumpsum route:** `tabPageUrl("lumpsum")` resolves `/lumpsum`; `dist/lumpsum/index.html` exists after build.  
86. **Lumpsum trust copy:** lumpsum tab shows methodology one-liner (§4.21.4) near inputs.  
87. **Lumpsum explainer:** visible explainer paragraph is **100–200 words**, unique across tabs (§8).

### Retirement drawdown (§4.11.2)

88. **Drawdown reference:** corpus at retirement ₹10,00,000, monthly withdrawal ₹10,000, post-retirement return 6% → `depletion_year = 12`, year-1 `closing_inr = 9,38,322.18` (half-up paise rounding).  
89. **Drawdown indefinite:** corpus ₹1,00,00,000, monthly withdrawal ₹10,000, post-retirement return 6% → `depletion_year = null`, `lasts_indefinitely = true`.  
90. **Drawdown warning:** corpus at retirement ₹0 → warning `DRAWDOWN_NO_CORPUS`.

### Retirement inflation display (§4.11.3)

91. **Display labels:** `corpusSeriesLabel("nominal")` → `Nominal`; `corpusSeriesLabel("real")` → `Real (today's value)`.  
92. **Real corpus selection:** reference retirement inputs → `projectedCorpusForMode(projection, "real")` &lt; `projectedCorpusForMode(projection, "nominal")`.  
93. **Drawdown real balance:** ₹10,00,000 closing at drawdown year 5 with 20 years to retirement and 6% inflation → `drawdownBalanceForMode(..., "real", 20, 5, 6)` matches `deflateToToday(10_00_000, 6, 25)`.

### Budget chart view & savings-rate bands (§4.16.5)

94. **Savings-rate bands:** `savingsRateBand(9.9)` = `low`, `savingsRateBand(10)` = `medium`, `savingsRateBand(19.9)` = `medium`, `savingsRateBand(20)` = `high`; KPI tone maps `low` → danger, `medium` → warning, `high` → positive (IN reference budget at 20.0% renders positive).  
95. **Yearly chart view:** with the IN reference budget, selecting **Yearly** scales the expense-bucket chart needs bar from ₹95,000 to ₹11,40,000 (×12) and chart titles indicate the yearly view; default view is **Monthly**.  
96. **View toggle UI:** the budget tab renders a Monthly | Yearly radiogroup near the charts; switching views changes chart values only — KPI strip and 50/30/20 table amounts stay monthly.

### Loan scenario slots (§4.9.1)

97. **Slot storage:** saving two named slots persists both under `financial-planner-loan-scenarios-IN`; saving a 6th distinct name is rejected with `SLOTS_FULL` and storage is unchanged; re-saving an existing name (case-insensitive) overwrites that slot without increasing the count; a corrupt stored blob reads back as an empty list.  
98. **Slot load:** loading a saved slot restores its inputs (e.g. principal) and saved scenario view into the loan form, replacing current values.  
99. **Slot compare:** the compare table renders one row for current inputs plus one per saved slot; a slot saved from the IN reference scenario shows payoff month **168** and the §10.1 reference EMI, computed from the slot's own saved state.

### Current EMI basis (§4.4.3)

100. **Baseline default:** `emi_basis = baseline` (or unset) → `resolveKeepEmi(5_000_000, 7.9, 168, "baseline", 0)` equals `computeEmi(5_000_000, 7.9, 168)` within paise; reference keep-EMI prepay payoff month unchanged vs pre-§4.4.3 goldens.  
101. **Current override:** `resolveKeepEmi(5_000_000, 7.9, 168, "current", 60_000)` = **60,000**; `schedulePrepayKeepEmi` with that override and a ₹25L month-1 prepay pays off in **fewer** months than the same call with baseline EMI.  
102. **Too-low warning:** `emi_basis = current` and `current_emi_inr` ≤ first-month interest on the reference principal → warning `CURRENT_EMI_TOO_LOW`.  
103. **Keep-tenure unchanged:** `recompute_emi_keep_tenure` / `schedulePrepayKeepTenure` results are identical whether `emi_basis` is baseline or current.

### Payoff goal-seek (§4.4.4)

104. **Already met:** reference loan (§15) with `target_payoff_month = 168` and mode `monthly_extra` → `required_amount_inr = 0`, warning `TARGET_ALREADY_MET`.  
105. **Monthly extra reaches target:** reference loan, `target_payoff_month = 120`, mode `monthly_extra` → `reachable = true`, `achieved_payoff_month ≤ 120`, and `scheduleFixedEmiWithMonthlyExtra` with `required_amount_inr` pays off by month 120; reducing the amount by ₹1 yields payoff after month 120 (or the solver amount is within ₹0.01 of the true minimum).  
106. **Lump mode:** same principal/rate/tenure with mode `one_time_lump`, `existing_monthly_extra = 0`, target 120 → `scheduleTimedPrepaysKeepEmi` with the solved month-1 amount pays off by month 120. When `existing_monthly_extra` is large enough that zero lump already closes by the target, return `TARGET_ALREADY_MET`.  
107. **Invalid / unreachable / open schedule / UK gate:** `target_payoff_month = 0` → `TARGET_INVALID`; a keep-EMI path that never clears principal (EMI below interest) must not report `TARGET_ALREADY_MET` from a truncated `payoff_month`; UI Apply is disabled when `reachable = false` or amount is already met with no write needed. On locale **UK**, the goal-seek panel does not run the IN amortisation solver or Apply (deferred; ERC cashflow engine mismatch).

### Loan-tab trust trio (§4.3.2 / §4.4.1 / §4.9.2)

108. **RBI fee hint:** on IN locale with `rate_type = floating` and `prepayment_fee_type = flat` (or `percent`), the loan tab shows an inline hint that floating-rate individual loans generally cannot carry foreclosure fees under RBI directions and to verify with the lender; the standing RBI note is visible near fee inputs for IN even when fee type is `none`.  
109. **Crossover KPI:** reference loan (§15) baseline schedule → `findPrincipalInterestCrossover` returns a month **M** with `1 < M ≤ 168` where row `M` has `principal_inr > interest_inr` and no earlier row does; KPI strip shows that month.  
110. **Rate presets:** with `rate_type = floating` and `annual_interest_rate = 7.9`, applying preset `plus_50bps_m13` yields a single change `{ month: 13, annual_rate: 8.4 }`; `minus_25bps_yearly_x3` yields three rows at months 13/25/37 with rates 7.65 / 7.40 / 7.15.  
111. **Preset replace:** applying a second preset replaces (does not append to) the previous `rate_changes` list.

### Annual bonus sweep (§4.4.5)

112. **Expansion:** rule `{ month_of_year: 12, amount_inr: 100_000 }` with `tenure_months = 168` → expanded events at months **12, 24, 36, …, 168** (14 occurrences).  
113. **Merge:** one-off staged month **12** ₹50,000 plus bonus sweep month **12** ₹100,000 → merged timed event month **12** ₹150,000 before schedule simulation.  
114. **Schedule:** reference loan (§15), bonus sweep only `{ month_of_year: 12, amount_inr: 200_000 }`, no one-off staged rows → `scheduleTimedPrepaysKeepEmi` payoff month **strictly less** than baseline-only (168).  
115. **Round-trip:** `annualBonusSweeps` survives loan form `localStorage` and scenario-slot save/load without dropping rules.

### Balance transfer comparator (§4.22)

116. **Reference switch:** reference loan (§15) vs new rate **7.0%**, processing fee `percent` **0.5**, other costs **₹5,000** → current EMI **₹49,282.45**, new EMI **₹46,770.03**, monthly saving **₹2,512.42**, transfer costs **₹30,000**, breakeven month **12**, gross interest saved **₹4,22,086.56**, net savings **₹3,92,086.56**.  
117. **Not lower:** same loan with new rate **7.9** (equal) or higher → warning `NEW_RATE_NOT_LOWER`, `breakeven_month = null`, `monthly_saving_inr ≤ 0`, `net_savings_inr ≤ −transfer_costs_inr + 0.01`.  
118. **Beyond tenure:** new rate **7.89** with flat fee **₹1,00,000** → `monthly_saving_inr` &gt; 0 (₹28.30) but breakeven 3,534 &gt; 168 → warning `BREAKEVEN_BEYOND_TENURE`, `breakeven_month = null`, `net_savings_inr` &lt; 0. Zero transfer costs with a lower rate → breakeven month **1** and no warning.  
119. **UI:** the loan tab renders a **Balance transfer comparator** card; with the reference loan loaded, entering new rate 7 and other costs 5,000 (default 0.5% processing fee) shows breakeven month 12 and positive net savings; raising the new rate to 8 replaces the KPIs' positive story with the not-lower warning. Panel inputs do not alter the amortisation schedule or comparison rows.

### Phase 5 platform (§8, §4.9)

79. **INR KPI lakh/crore:** `formatMoneyKpi(5_000_000, "IN")` → `₹50,00,000 · 50 lakh`; `formatMoneyKpi(25_000_000, "IN")` → `₹2,50,00,000 · 2.5 crore`.  
80. **Loan PDF export:** after reference load, loan schedule shows **Export PDF**; generated PDF contains header row and ≥ 1 data row for baseline schedule.  
81. **Trust copy (all tabs):** debt, retirement, budget, strategies, strategic, PPF, SIP, SSY, gratuity, and lumpsum tabs each show a methodology one-liner near inputs (§5.2.2).  
82. **Bank validation:** `docs/VALIDATION.md` documents reproducible HDFC Case 1 inputs and expected EMI; README links to it.

---

## 11. Non-Goals (v1)

- Tax advice, capital gains on gold, or EPFO compliance verification.  
- Floating-rate **stochastic** simulation (§4.13 `GAME_FLOATING_N` remains design-only).  
- **Multi-loan** creditor games (`GAME_MULTI_CREDITOR`) until §4.13.8 Tier P2 is promoted.  
- Lender-specific day-count conventions (ACT/365) unless user requests later.  
- **Machine-learned** or historical lender models; opponents use user-selected discrete actions only.  
- Legal settlement / IBC negotiation outcomes.  
- **Analytics:** third-party ad pixels (Meta, LinkedIn, etc.), fingerprinting, storing full `document.referrer` URLs with query strings, or encoding user financial inputs in share/UTM links (§5.1).
- **SEO campaigns:** paid link building, guest-posting for backlinks, or meta-description A/B testing (§8 covers on-page SEO only).
- **Multi-language SEO:** `hreflang` tags or translated calculator pages (English-only UI for now).
- **Server-side push:** FCM/APNs campaigns, browser deploy notifications, `version.json` polling, or service-worker update alerts (removed from web v1 — users refresh normally).
- **Bank / brokerage account linking** or live market-price feeds (§4.16 uses manual entry only).
- **Live bank rate APIs**, multi-language UI, and user accounts / server-side scenario sync (gap-fill §7 — localStorage is sufficient).

**Deferred (gap-fill backlog, not this version):** payment-in-advance timing toggle; budget category charts & savings-rate colours; named multi-scenario save/compare; tax-aware effective rate; **full HTML prerender / SSR** (§8 uses build-time shells + noscript instead). Track in [`research/2026-07-gap-fill-competitors.md`](research/2026-07-gap-fill-competitors.md) and [`FEATURE-ROADMAP.md`](FEATURE-ROADMAP.md). **Floating-rate stochastic** simulation remains out of scope (§4.13 `GAME_FLOATING_N` design-only).

**Frozen at P0 (no new Tier P1 work until India wedge wins):** §4.13 game-theory profiles beyond shipped P0; US/UK locale parity features (maintenance mode — bugfixes only).

**In scope (v1.2+):** §4.13 Tier **P0** two-player games with discrete actions and deterministic payoffs.

---

## 12. Suggested Tech (non-binding)

- **React + TypeScript + Vite** (or Next.js if SEO needed)  
- **Zod** for input validation  
- **TanStack Table** for schedules  
- **Vitest** for unit tests  
- **`src/lib/game/`** — payoff matrix + solvers; **no** React imports in lib

---

## 13. Open Questions (track in issues)

1. §4.13: Default `lender_objective` — `L_FEE_INCOME` vs `L_INTEREST_INCOME` in UI?  
2. §4.13: Show **all** Pareto-efficient splits for `GAME_BH_COOP_PARETO` or cap at top 5 by `NET_WORTH_HORIZON`?  
3. §4.13: Collapse duplicate normal-form cells when `b_lump = 0` in export vs show full grid?  
4. §4.13 v1.3: Implement `L_RATE_BUMP` before or after mixed Nash?

**Resolved (see §4.4, §4.7):** baseline EMI snapshot for `recompute_tenure_keep_emi` with optional **current EMI** override (§4.4.3); EPFO fiction disclaimer; month-boundary prepay timing (pro-rata deferred).

---

## 14. Legal / Product Disclaimer (show in app footer)

“This calculator is for educational planning only. EPF withdrawal eligibility, taxes, lender prepayment charges, and loan terms vary. Verify with EPFO, your lender, and a qualified financial adviser.”

---

## 15. Reference Scenario (for QA parity with prior chat)

- Principal: **₹50,00,000**  
- Rate: **7.9%** p.a. fixed  
- Tenure: **168** months  
- Assets for labelling: cash **₹25,00,000**, PF **₹25,00,000**, gold **₹25,00,000**  
- Unemployment PF rule: **75% month 1**, **25% month 12** of unemployment window  

### 15.1 Strategy golden matrix

Regenerate: `npm run goldens:update` (strategy fixtures).  
Paths: `src/test/fixtures/strategy/tier_{a,b,c}_{equity_blend,prepay_heavy,aggressive_prepay}.json`.

### 15.2 Game profile golden matrix (when §4.13 P0 ships)

One fixture per Tier P0 profile ID under `src/test/fixtures/game/{profile_id}.json` containing `payoff_matrix`, `equilibria`, and `recommended_b_action` for §15 reference inputs.

---

**End of specification**
