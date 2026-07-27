import { describe, expect, it } from "vitest";
import {
  scheduleFixedEmiWithMonthlyExtra,
  schedulePrepayKeepEmi,
} from "./amortisation";
import { solvePayoffGoalSeek } from "./goalSeek";

/** SPEC §15 reference loan. */
const REF = {
  principalInr: 5_000_000,
  annualPercent: 7.9,
  tenureMonths: 168,
};

describe("solvePayoffGoalSeek (§4.4.4 / §10.104–107)", () => {
  it("returns TARGET_ALREADY_MET with zero amount when target ≥ baseline payoff (§10.104)", () => {
    const result = solvePayoffGoalSeek({
      ...REF,
      targetPayoffMonth: 168,
      mode: "monthly_extra",
    });
    expect(result.warning).toBe("TARGET_ALREADY_MET");
    expect(result.required_amount_inr).toBe(0);
    expect(result.reachable).toBe(true);
    expect(result.achieved_payoff_month).toBe(168);
  });

  it("solves monthly extra so payoff ≤ target 120 (§10.105)", () => {
    const result = solvePayoffGoalSeek({
      ...REF,
      targetPayoffMonth: 120,
      mode: "monthly_extra",
    });
    expect(result.reachable).toBe(true);
    expect(result.warning).toBeUndefined();
    expect(result.required_amount_inr).toBeGreaterThan(0);
    expect(result.achieved_payoff_month).toBeLessThanOrEqual(120);

    const withAmount = scheduleFixedEmiWithMonthlyExtra(
      REF.principalInr,
      REF.annualPercent,
      REF.tenureMonths,
      result.required_amount_inr,
    );
    expect(withAmount.totals.payoff_month).toBeLessThanOrEqual(120);

    const slightlyLess = Math.max(0, result.required_amount_inr - 1);
    const withLess = scheduleFixedEmiWithMonthlyExtra(
      REF.principalInr,
      REF.annualPercent,
      REF.tenureMonths,
      slightlyLess,
    );
    expect(withLess.totals.payoff_month).toBeGreaterThan(120);
  });

  it("solves month-1 lump so payoff ≤ target 120 (§10.106)", () => {
    const result = solvePayoffGoalSeek({
      ...REF,
      targetPayoffMonth: 120,
      mode: "one_time_lump",
    });
    expect(result.reachable).toBe(true);
    expect(result.required_amount_inr).toBeGreaterThan(0);
    expect(result.achieved_payoff_month).toBeLessThanOrEqual(120);

    const withLump = schedulePrepayKeepEmi(
      REF.principalInr,
      REF.annualPercent,
      REF.tenureMonths,
      1,
      result.required_amount_inr,
    );
    expect(withLump.totals.payoff_month).toBeLessThanOrEqual(120);
  });

  it("rejects invalid target (§10.107)", () => {
    const result = solvePayoffGoalSeek({
      ...REF,
      targetPayoffMonth: 0,
      mode: "monthly_extra",
    });
    expect(result.warning).toBe("TARGET_INVALID");
    expect(result.reachable).toBe(false);
  });

  it("respects current-EMI override when solving", () => {
    const withBaseline = solvePayoffGoalSeek({
      ...REF,
      targetPayoffMonth: 120,
      mode: "monthly_extra",
    });
    const withHigherEmi = solvePayoffGoalSeek({
      ...REF,
      targetPayoffMonth: 120,
      mode: "monthly_extra",
      emiOverride: 55_000,
    });
    expect(withHigherEmi.required_amount_inr).toBeLessThan(
      withBaseline.required_amount_inr,
    );
  });
});
