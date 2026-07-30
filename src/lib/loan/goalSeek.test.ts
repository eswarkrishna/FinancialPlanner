import { describe, expect, it } from "vitest";
import {
  scheduleFixedEmiWithMonthlyExtra,
  scheduleTimedPrepaysKeepEmi,
} from "./amortisation";
import { isGoalSeekSupported, solvePayoffGoalSeek } from "./goalSeek";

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
      existingMonthlyExtraInr: 0,
    });
    expect(result.reachable).toBe(true);
    expect(result.required_amount_inr).toBeGreaterThan(0);
    expect(result.achieved_payoff_month).toBeLessThanOrEqual(120);

    const withLump = scheduleTimedPrepaysKeepEmi(
      REF.principalInr,
      REF.annualPercent,
      REF.tenureMonths,
      [{ month: 1, amount_inr: result.required_amount_inr }],
      0,
    );
    expect(withLump.totals.payoff_month).toBeLessThanOrEqual(120);
  });

  it("treats large existing monthly extra as already meeting lump target (§10.106)", () => {
    const result = solvePayoffGoalSeek({
      ...REF,
      targetPayoffMonth: 120,
      mode: "one_time_lump",
      existingMonthlyExtraInr: 100_000,
    });
    expect(result.warning).toBe("TARGET_ALREADY_MET");
    expect(result.required_amount_inr).toBe(0);
    expect(result.reachable).toBe(true);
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

  it("does not report ALREADY_MET when EMI cannot amortise (§10.107)", () => {
    const result = solvePayoffGoalSeek({
      principalInr: 5_000_000,
      annualPercent: 12,
      tenureMonths: 168,
      targetPayoffMonth: 12,
      mode: "monthly_extra",
      emiOverride: 1_000,
    });
    expect(result.warning).not.toBe("TARGET_ALREADY_MET");
    if (result.reachable) {
      expect(result.required_amount_inr).toBeGreaterThan(0);
    } else {
      expect(result.warning).toBe("TARGET_UNREACHABLE");
    }
  });

  it("supports IN and US only; UK is deferred (§10.107)", () => {
    expect(isGoalSeekSupported("IN")).toBe(true);
    expect(isGoalSeekSupported("US")).toBe(true);
    expect(isGoalSeekSupported("UK")).toBe(false);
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

  it("includes configured annual bonus sweeps in lump solve (§4.4.5)", () => {
    const bonusEvents = [
      { month: 12, amount_inr: 200_000 },
      { month: 24, amount_inr: 200_000 },
    ];
    const withoutBonus = solvePayoffGoalSeek({
      ...REF,
      targetPayoffMonth: 120,
      mode: "one_time_lump",
      existingMonthlyExtraInr: 0,
    });
    const withBonus = solvePayoffGoalSeek({
      ...REF,
      targetPayoffMonth: 120,
      mode: "one_time_lump",
      existingMonthlyExtraInr: 0,
      existingTimedPrepays: bonusEvents,
    });
    expect(withBonus.required_amount_inr).toBeLessThan(
      withoutBonus.required_amount_inr,
    );
  });

  it("treats bonus-only path as TARGET_ALREADY_MET when bonus closes by target", () => {
    const manyBonusEvents = Array.from({ length: 14 }, (_, i) => ({
      month: 12 * (i + 1),
      amount_inr: 500_000,
    }));
    const result = solvePayoffGoalSeek({
      ...REF,
      targetPayoffMonth: 120,
      mode: "one_time_lump",
      existingMonthlyExtraInr: 0,
      existingTimedPrepays: manyBonusEvents,
    });
    expect(result.warning).toBe("TARGET_ALREADY_MET");
    expect(result.required_amount_inr).toBe(0);
  });
});
