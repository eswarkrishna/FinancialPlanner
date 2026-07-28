import type { ScheduleRow } from "./amortisation";

/**
 * First month where EMI principal portion exceeds interest (§4.9.2).
 * Ignores prepayment_inr when comparing.
 */
export function findPrincipalInterestCrossover(
  rows: Pick<ScheduleRow, "month" | "principal_inr" | "interest_inr">[],
): number | null {
  for (const row of rows) {
    if (row.principal_inr > row.interest_inr) {
      return row.month;
    }
  }
  return null;
}
