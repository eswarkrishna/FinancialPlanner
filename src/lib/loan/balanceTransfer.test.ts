import { describe, expect, it } from "vitest";
import {
  compareBalanceTransfer,
  computeTransferCostsInr,
} from "./balanceTransfer";

const REFERENCE = {
  principalInr: 5_000_000,
  currentAnnualRatePct: 7.9,
  tenureMonths: 168,
};

describe("computeTransferCostsInr (§4.22.2)", () => {
  it("sums percent processing fee and other costs", () => {
    expect(computeTransferCostsInr(5_000_000, "percent", 0.5, 5_000)).toBe(30_000);
  });

  it("uses flat fee directly and clamps negatives to zero", () => {
    expect(computeTransferCostsInr(5_000_000, "flat", 100_000, 0)).toBe(100_000);
    expect(computeTransferCostsInr(5_000_000, "flat", -10, -20)).toBe(0);
  });
});

describe("compareBalanceTransfer (§4.22 / §10.116–118)", () => {
  it("matches the §10.116 reference switch numbers", () => {
    const result = compareBalanceTransfer({
      ...REFERENCE,
      newAnnualRatePct: 7.0,
      processingFeeType: "percent",
      processingFeeValue: 0.5,
      otherCostsInr: 5_000,
    });
    expect(result.current_emi_inr).toBe(49_282.45);
    expect(result.new_emi_inr).toBe(46_770.03);
    expect(result.monthly_saving_inr).toBe(2_512.42);
    expect(result.transfer_costs_inr).toBe(30_000);
    expect(result.breakeven_month).toBe(12);
    expect(result.gross_interest_saved_inr).toBe(422_086.56);
    expect(result.net_savings_inr).toBe(392_086.56);
    expect(result.warning).toBeUndefined();
  });

  it("warns NEW_RATE_NOT_LOWER when the new rate is equal or higher (§10.117)", () => {
    for (const newAnnualRatePct of [7.9, 8.5]) {
      const result = compareBalanceTransfer({
        ...REFERENCE,
        newAnnualRatePct,
        processingFeeType: "percent",
        processingFeeValue: 0.5,
        otherCostsInr: 5_000,
      });
      expect(result.warning).toBe("NEW_RATE_NOT_LOWER");
      expect(result.breakeven_month).toBeNull();
      expect(result.monthly_saving_inr).toBeLessThanOrEqual(0);
      expect(result.net_savings_inr).toBeLessThanOrEqual(
        -result.transfer_costs_inr + 0.01,
      );
    }
  });

  it("warns BREAKEVEN_BEYOND_TENURE when costs never recoup (§10.118)", () => {
    const result = compareBalanceTransfer({
      ...REFERENCE,
      newAnnualRatePct: 7.89,
      processingFeeType: "flat",
      processingFeeValue: 100_000,
      otherCostsInr: 0,
    });
    expect(result.monthly_saving_inr).toBe(28.3);
    expect(result.warning).toBe("BREAKEVEN_BEYOND_TENURE");
    expect(result.breakeven_month).toBeNull();
    expect(result.net_savings_inr).toBeLessThan(0);
  });

  it("returns breakeven month 1 for zero transfer costs (§10.118)", () => {
    const result = compareBalanceTransfer({
      ...REFERENCE,
      newAnnualRatePct: 7.0,
      processingFeeType: "flat",
      processingFeeValue: 0,
      otherCostsInr: 0,
    });
    expect(result.transfer_costs_inr).toBe(0);
    expect(result.breakeven_month).toBe(1);
    expect(result.warning).toBeUndefined();
  });

  it("keeps breakeven and net savings consistent (gross saved = tenure × monthly saving)", () => {
    const result = compareBalanceTransfer({
      ...REFERENCE,
      newAnnualRatePct: 7.25,
      processingFeeType: "percent",
      processingFeeValue: 1,
      otherCostsInr: 10_000,
    });
    expect(result.gross_interest_saved_inr).toBeCloseTo(
      result.monthly_saving_inr * REFERENCE.tenureMonths,
      2,
    );
    expect(result.net_savings_inr).toBeCloseTo(
      result.gross_interest_saved_inr - result.transfer_costs_inr,
      2,
    );
  });
});
