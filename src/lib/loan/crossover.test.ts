import { describe, expect, it } from "vitest";
import { baselineSchedule } from "./amortisation";
import { findPrincipalInterestCrossover } from "./crossover";

describe("findPrincipalInterestCrossover (§4.9.2 / §10.109)", () => {
  it("finds first month where principal exceeds interest on reference loan", () => {
    const { rows } = baselineSchedule(5_000_000, 7.9, 168);
    const month = findPrincipalInterestCrossover(rows);
    expect(month).not.toBeNull();
    expect(month!).toBeGreaterThan(1);
    expect(month!).toBeLessThanOrEqual(168);

    const crossoverRow = rows.find((row) => row.month === month)!;
    expect(crossoverRow.principal_inr).toBeGreaterThan(crossoverRow.interest_inr);

    for (const row of rows) {
      if (row.month < month!) {
        expect(row.principal_inr).toBeLessThanOrEqual(row.interest_inr);
      }
    }
  });

  it("returns null when principal never exceeds interest", () => {
    expect(
      findPrincipalInterestCrossover([
        { month: 1, principal_inr: 100, interest_inr: 200 },
        { month: 2, principal_inr: 150, interest_inr: 180 },
      ]),
    ).toBeNull();
  });
});
