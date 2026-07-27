import { roundInr } from "../money";
import {
  scheduleFixedEmiWithMonthlyExtra,
  schedulePrepayKeepEmi,
} from "./amortisation";

export type GoalSeekMode = "monthly_extra" | "one_time_lump";

export type GoalSeekWarning =
  | "TARGET_ALREADY_MET"
  | "TARGET_UNREACHABLE"
  | "TARGET_INVALID";

export interface GoalSeekInput {
  principalInr: number;
  annualPercent: number;
  tenureMonths: number;
  targetPayoffMonth: number;
  mode: GoalSeekMode;
  /** Keep-EMI override from §4.4.3 when set. */
  emiOverride?: number;
}

export interface GoalSeekResult {
  required_amount_inr: number;
  achieved_payoff_month: number;
  reachable: boolean;
  warning?: GoalSeekWarning;
}

const AMOUNT_TOLERANCE_INR = 0.01;
const MAX_BISECTION_ITERS = 64;

function payoffForAmount(
  input: GoalSeekInput,
  amount: number,
): number {
  if (input.mode === "monthly_extra") {
    return scheduleFixedEmiWithMonthlyExtra(
      input.principalInr,
      input.annualPercent,
      input.tenureMonths,
      amount,
      undefined,
      input.emiOverride,
    ).totals.payoff_month;
  }
  return schedulePrepayKeepEmi(
    input.principalInr,
    input.annualPercent,
    input.tenureMonths,
    1,
    amount,
    input.emiOverride,
  ).totals.payoff_month;
}

/**
 * Inverse solver: find the smallest monthly extra or month-1 lump that closes
 * the loan by `targetPayoffMonth` (SPEC §4.4.4).
 */
export function solvePayoffGoalSeek(input: GoalSeekInput): GoalSeekResult {
  const target = input.targetPayoffMonth;
  if (!Number.isFinite(target) || target < 1) {
    return {
      required_amount_inr: 0,
      achieved_payoff_month: 0,
      reachable: false,
      warning: "TARGET_INVALID",
    };
  }

  const zeroPayoff = payoffForAmount(input, 0);
  if (zeroPayoff <= target) {
    return {
      required_amount_inr: 0,
      achieved_payoff_month: zeroPayoff,
      reachable: true,
      warning: "TARGET_ALREADY_MET",
    };
  }

  const highBound = roundInr(Math.max(0, input.principalInr));
  const highPayoff = payoffForAmount(input, highBound);
  if (highPayoff > target) {
    return {
      required_amount_inr: highBound,
      achieved_payoff_month: highPayoff,
      reachable: false,
      warning: "TARGET_UNREACHABLE",
    };
  }

  let low = 0;
  let high = highBound;
  for (let i = 0; i < MAX_BISECTION_ITERS; i++) {
    if (high - low <= AMOUNT_TOLERANCE_INR) break;
    const mid = roundInr((low + high) / 2);
    if (mid <= low || mid >= high) break;
    if (payoffForAmount(input, mid) <= target) {
      high = mid;
    } else {
      low = mid;
    }
  }

  const required = roundInr(high);
  return {
    required_amount_inr: required,
    achieved_payoff_month: payoffForAmount(input, required),
    reachable: true,
  };
}
