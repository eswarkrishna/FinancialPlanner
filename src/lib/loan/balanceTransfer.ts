import { roundInr } from "../money";
import { computeEmi } from "./emi";

/** Spec §4.22 — one-time processing fee charged by the new lender. */
export type ProcessingFeeType = "flat" | "percent";

export type BalanceTransferWarning =
  | "NEW_RATE_NOT_LOWER"
  | "BREAKEVEN_BEYOND_TENURE";

export interface BalanceTransferInput {
  /** Outstanding balance transferred to the new lender. */
  principalInr: number;
  /** Current lender's annual rate (%). */
  currentAnnualRatePct: number;
  /** New lender's annual rate (%). */
  newAnnualRatePct: number;
  /** Remaining months, held equal on both sides (§4.22.2). */
  tenureMonths: number;
  processingFeeType: ProcessingFeeType;
  /** Currency amount when `flat`; % of principal when `percent`. */
  processingFeeValue: number;
  /** Stamp duty / MOD / legal / current-lender foreclosure or ERC charges. */
  otherCostsInr: number;
}

export interface BalanceTransferResult {
  current_emi_inr: number;
  new_emi_inr: number;
  monthly_saving_inr: number;
  transfer_costs_inr: number;
  current_total_interest_inr: number;
  new_total_interest_inr: number;
  gross_interest_saved_inr: number;
  net_savings_inr: number;
  /** First month where cumulative EMI savings cover transfer costs; null when never. */
  breakeven_month: number | null;
  warning?: BalanceTransferWarning;
}

/** One-time cost of switching lenders (§4.22.2). */
export function computeTransferCostsInr(
  principalInr: number,
  processingFeeType: ProcessingFeeType,
  processingFeeValue: number,
  otherCostsInr: number,
): number {
  const feeValue = Math.max(0, processingFeeValue);
  const fee =
    processingFeeType === "percent" ? (feeValue / 100) * principalInr : feeValue;
  return roundInr(fee + Math.max(0, otherCostsInr));
}

/**
 * Switch-vs-stay comparison: same outstanding balance and remaining tenure on
 * both sides, formula EMI each side (SPEC §4.22). Advisory only — never feeds
 * the scenario engine or schedules.
 */
export function compareBalanceTransfer(
  input: BalanceTransferInput,
): BalanceTransferResult {
  const currentEmi = computeEmi(
    input.principalInr,
    input.currentAnnualRatePct,
    input.tenureMonths,
  );
  const newEmi = computeEmi(
    input.principalInr,
    input.newAnnualRatePct,
    input.tenureMonths,
  );
  const monthlySaving = roundInr(currentEmi - newEmi);
  const transferCosts = computeTransferCostsInr(
    input.principalInr,
    input.processingFeeType,
    input.processingFeeValue,
    input.otherCostsInr,
  );
  const currentTotalInterest = roundInr(
    currentEmi * input.tenureMonths - input.principalInr,
  );
  const newTotalInterest = roundInr(
    newEmi * input.tenureMonths - input.principalInr,
  );
  const grossInterestSaved = roundInr(currentTotalInterest - newTotalInterest);
  const netSavings = roundInr(grossInterestSaved - transferCosts);

  let breakevenMonth: number | null = null;
  let warning: BalanceTransferWarning | undefined;
  if (monthlySaving <= 0) {
    warning = "NEW_RATE_NOT_LOWER";
  } else {
    const month = Math.max(1, Math.ceil(transferCosts / monthlySaving));
    if (month > input.tenureMonths) {
      warning = "BREAKEVEN_BEYOND_TENURE";
    } else {
      breakevenMonth = month;
    }
  }

  return {
    current_emi_inr: currentEmi,
    new_emi_inr: newEmi,
    monthly_saving_inr: monthlySaving,
    transfer_costs_inr: transferCosts,
    current_total_interest_inr: currentTotalInterest,
    new_total_interest_inr: newTotalInterest,
    gross_interest_saved_inr: grossInterestSaved,
    net_savings_inr: netSavings,
    breakeven_month: breakevenMonth,
    ...(warning ? { warning } : {}),
  };
}
