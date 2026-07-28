import { describe, expect, it } from "vitest";
import { scheduleTimedPrepaysKeepEmi } from "./amortisation";
import {
  buildTimedPrepayEvents,
  expandAnnualBonusSweeps,
  mergeTimedPrepayEvents,
  parseAnnualBonusSweeps,
} from "./annualBonusSweep";

describe("annualBonusSweep (§4.4.5)", () => {
  it("expands month 12 yearly through tenure 168", () => {
    const events = expandAnnualBonusSweeps(
      [{ month_of_year: 12, amount_inr: 100_000 }],
      168,
    );
    expect(events).toHaveLength(14);
    expect(events[0]).toEqual({ month: 12, amount_inr: 100_000 });
    expect(events[13]).toEqual({ month: 168, amount_inr: 100_000 });
  });

  it("merges same-month staged and bonus amounts", () => {
    const merged = mergeTimedPrepayEvents(
      [{ month: 12, amount_inr: 50_000 }],
      [{ month: 12, amount_inr: 100_000 }],
    );
    expect(merged).toEqual([{ month: 12, amount_inr: 150_000 }]);
  });

  it("buildTimedPrepayEvents combines staged rows and bonus rules", () => {
    const events = buildTimedPrepayEvents(
      [{ id: "s1", month: "6", amount_inr: "25000" }],
      [{ id: "b1", month_of_year: "12", amount_inr: "100000" }],
      24,
    );
    expect(events).toEqual([
      { month: 6, amount_inr: 25_000 },
      { month: 12, amount_inr: 100_000 },
      { month: 24, amount_inr: 100_000 },
    ]);
  });

  it("parseAnnualBonusSweeps rejects invalid month_of_year", () => {
    const rules = parseAnnualBonusSweeps([
      { id: "1", month_of_year: "0", amount_inr: "1000" },
      { id: "2", month_of_year: "13", amount_inr: "1000" },
      { id: "3", month_of_year: "3", amount_inr: "5000" },
    ]);
    expect(rules).toEqual([{ month_of_year: 3, amount_inr: 5000 }]);
  });

  it("bonus sweep alone shortens reference loan payoff vs baseline", () => {
    const bonusOnly = buildTimedPrepayEvents(
      [],
      [{ id: "b1", month_of_year: "12", amount_inr: "200000" }],
      168,
    );
    const baseline = scheduleTimedPrepaysKeepEmi(5_000_000, 7.9, 168, [], 0);
    const withBonus = scheduleTimedPrepaysKeepEmi(
      5_000_000,
      7.9,
      168,
      bonusOnly,
      0,
    );
    expect(withBonus.totals.payoff_month).toBeLessThan(baseline.totals.payoff_month);
    expect(baseline.totals.payoff_month).toBe(168);
  });
});
