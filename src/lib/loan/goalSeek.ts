import { roundInr } from "../money";
import { BALANCE_EPSILON_INR } from "../shared/constants";
import type { Locale } from "../locale/types";
import { mergeTimedPrepayEvents } from "./annualBonusSweep";
import {
  scheduleFixedEmiWithMonthlyExtra,
  scheduleTimedPrepaysKeepEmi,
  type ScheduleTotals,
  type ScheduleRow,
  type TimedPrepaymentEvent,
} from "./amortisation";

export type GoalSeekMode = "monthly_extra" | "one_time_lump";

export type GoalSeekWarning =
  | "TARGET_ALREADY_MET"
  | "TARGET_UNREACHABLE"
  | "TARGET_INVALID";

/**
 * Goal-seek Apply targets (`BASE_INFLOW` / `STAGED_PREPAY`) use the §4.3–§4.5
 * amortisation helpers for IN and US. UK schedules use `simulateUkCashflowSchedule`
 * (ERC); inverse solve is deferred (§4.4.4).
 */
export function isGoalSeekSupported(locale: Locale): boolean {
  return locale === "IN" || locale === "US";
}

export interface GoalSeekInput {
  principalInr: number;
  annualPercent: number;
  tenureMonths: number;
  targetPayoffMonth: number;
  mode: GoalSeekMode;
  /** Keep-EMI override from §4.4.3 when set. */
  emiOverride?: number;
  /**
   * Recurring extra already applied on the Apply target path.
   * For `one_time_lump` this is `monthly_cash_to_loan + monthly_salary`
   * (same as STAGED_PREPAY). Ignored for `monthly_extra`.
   */
  existingMonthlyExtraInr?: number;
  /**
   * Expanded annual bonus sweep events (§4.4.5) already configured on the loan tab.
   * Included in forward simulation so goal-seek aligns with STAGED_PREPAY schedules.
   */
  existingTimedPrepays?: TimedPrepaymentEvent[];
}

export interface GoalSeekResult {
  required_amount_inr: number;
  achieved_payoff_month: number;
  reachable: boolean;
  warning?: GoalSeekWarning;
}

const AMOUNT_TOLERANCE_INR = 0.01;
const MAX_BISECTION_ITERS = 64;

type SimResult = { rows: ScheduleRow[]; totals: ScheduleTotals };

function simulate(input: GoalSeekInput, amount: number): SimResult {
  const configuredPrepays = input.existingTimedPrepays ?? [];

  if (input.mode === "monthly_extra") {
    if (configuredPrepays.length > 0) {
      return scheduleTimedPrepaysKeepEmi(
        input.principalInr,
        input.annualPercent,
        input.tenureMonths,
        configuredPrepays,
        amount,
        input.emiOverride,
      );
    }
    return scheduleFixedEmiWithMonthlyExtra(
      input.principalInr,
      input.annualPercent,
      input.tenureMonths,
      amount,
      undefined,
      input.emiOverride,
    );
  }

  const existingMonthly = Math.max(0, input.existingMonthlyExtraInr ?? 0);
  const prepayEvents =
    amount > 0
      ? mergeTimedPrepayEvents(configuredPrepays, [{ month: 1, amount_inr: amount }])
      : configuredPrepays;
  return scheduleTimedPrepaysKeepEmi(
    input.principalInr,
    input.annualPercent,
    input.tenureMonths,
    prepayEvents,
    existingMonthly,
    input.emiOverride,
  );
}

function scheduleClosed(sim: SimResult): boolean {
  if (sim.rows.length === 0) return false;
  return sim.rows[sim.rows.length - 1]!.closing_inr <= BALANCE_EPSILON_INR;
}

function meetsTarget(sim: SimResult, target: number): boolean {
  return scheduleClosed(sim) && sim.totals.payoff_month <= target;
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

  const zeroSim = simulate(input, 0);
  if (meetsTarget(zeroSim, target)) {
    return {
      required_amount_inr: 0,
      achieved_payoff_month: zeroSim.totals.payoff_month,
      reachable: true,
      warning: "TARGET_ALREADY_MET",
    };
  }

  const highBound = roundInr(Math.max(0, input.principalInr));
  const highSim = simulate(input, highBound);
  if (!meetsTarget(highSim, target)) {
    return {
      required_amount_inr: highBound,
      achieved_payoff_month: highSim.totals.payoff_month,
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
    if (meetsTarget(simulate(input, mid), target)) {
      high = mid;
    } else {
      low = mid;
    }
  }

  const required = roundInr(high);
  const finalSim = simulate(input, required);
  return {
    required_amount_inr: required,
    achieved_payoff_month: finalSim.totals.payoff_month,
    reachable: true,
  };
}
