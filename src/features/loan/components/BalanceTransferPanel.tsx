import { useMemo, useState } from "react";
import { formatMoney } from "../../../lib/locale/formatMoney";
import type { Locale } from "../../../lib/locale/types";
import {
  compareBalanceTransfer,
  type BalanceTransferResult,
  type ProcessingFeeType,
} from "../../../lib/loan/balanceTransfer";

interface BalanceTransferPanelProps {
  locale: Locale;
  currencyLabel: string;
  /** Outstanding balance from the loan form. */
  principalInr: number;
  /** Current lender's annual rate (%) from the loan form. */
  currentAnnualRatePct: number;
  /** Remaining months from the loan form. */
  tenureMonths: number;
}

const WARNING_COPY: Record<string, string> = {
  NEW_RATE_NOT_LOWER:
    "The new rate is not lower than your current rate — switching saves nothing on the EMI.",
  BREAKEVEN_BEYOND_TENURE:
    "Monthly savings never recover the transfer costs within the remaining tenure — switching costs more than it saves.",
};

function parseNonNegative(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

/** Advisory switch-vs-stay comparator (SPEC §4.22). Panel-local inputs; never touches scenarios. */
export function BalanceTransferPanel({
  locale,
  currencyLabel,
  principalInr,
  currentAnnualRatePct,
  tenureMonths,
}: BalanceTransferPanelProps) {
  const [newRate, setNewRate] = useState("");
  const [feeType, setFeeType] = useState<ProcessingFeeType>("percent");
  const [feeValue, setFeeValue] = useState("0.5");
  const [otherCosts, setOtherCosts] = useState("0");

  const money = (value: number) => formatMoney(value, locale);

  const result: BalanceTransferResult | null = useMemo(() => {
    const rate = parseNonNegative(newRate);
    if (rate === null || rate <= 0) return null;
    const fee = parseNonNegative(feeValue);
    const costs = parseNonNegative(otherCosts);
    return compareBalanceTransfer({
      principalInr,
      currentAnnualRatePct,
      newAnnualRatePct: rate,
      tenureMonths,
      processingFeeType: feeType,
      processingFeeValue: fee ?? 0,
      otherCostsInr: costs ?? 0,
    });
  }, [
    newRate,
    feeType,
    feeValue,
    otherCosts,
    principalInr,
    currentAnnualRatePct,
    tenureMonths,
  ]);

  return (
    <section className="card" aria-labelledby="balance-transfer-heading">
      <h2 id="balance-transfer-heading">Balance transfer comparator</h2>
      <p className="hint">
        Compare staying with your current lender vs transferring the outstanding
        balance ({money(principalInr)}, {currentAnnualRatePct}% now, {tenureMonths}{" "}
        months left) to a new lender. Tenure is held equal on both sides; results
        are advisory only and do not change your scenarios below.
      </p>
      <div className="form-grid">
        <label>
          New lender rate (%)
          <input
            inputMode="decimal"
            value={newRate}
            onChange={(e) => setNewRate(e.target.value)}
          />
        </label>
        <label>
          Processing fee type
          <select
            value={feeType}
            onChange={(e) => setFeeType(e.target.value as ProcessingFeeType)}
          >
            <option value="percent">Percent of balance</option>
            <option value="flat">Flat amount</option>
          </select>
        </label>
        <label>
          {feeType === "percent"
            ? "Processing fee (%)"
            : `Processing fee (${currencyLabel})`}
          <input
            inputMode="decimal"
            value={feeValue}
            onChange={(e) => setFeeValue(e.target.value)}
          />
        </label>
        <label>
          Other transfer costs ({currencyLabel})
          <input
            inputMode="decimal"
            value={otherCosts}
            onChange={(e) => setOtherCosts(e.target.value)}
            aria-describedby="balance-transfer-costs-hint"
          />
        </label>
      </div>
      <p id="balance-transfer-costs-hint" className="hint">
        Include stamp duty, MOD / legal / admin charges, and any foreclosure or
        early-repayment charge from your current lender.
      </p>

      {result ? (
        <>
          <dl className="kpi-strip balance-transfer-kpis" aria-live="polite">
            <div>
              <dt>Current EMI</dt>
              <dd>{money(result.current_emi_inr)}</dd>
            </div>
            <div>
              <dt>New EMI</dt>
              <dd>{money(result.new_emi_inr)}</dd>
            </div>
            <div>
              <dt>Monthly saving</dt>
              <dd>{money(result.monthly_saving_inr)}</dd>
            </div>
            <div>
              <dt>Transfer costs</dt>
              <dd>{money(result.transfer_costs_inr)}</dd>
            </div>
            <div>
              <dt>Breakeven month</dt>
              <dd>
                {result.breakeven_month !== null
                  ? `Month ${result.breakeven_month}`
                  : "—"}
              </dd>
            </div>
            <div>
              <dt>Net savings over tenure</dt>
              <dd>{money(result.net_savings_inr)}</dd>
            </div>
          </dl>
          {result.breakeven_month !== null ? (
            <p className="hint" role="status">
              Switching recovers its one-time costs by month{" "}
              {result.breakeven_month}; after that the lower EMI is pure saving
              (gross interest saved {money(result.gross_interest_saved_inr)}).
            </p>
          ) : null}
          {result.warning ? (
            <p className="hint balance-transfer-warning" role="status">
              {WARNING_COPY[result.warning] ?? result.warning}
            </p>
          ) : null}
        </>
      ) : (
        <p className="hint">
          Enter the new lender's rate to compare switch vs stay.
        </p>
      )}
      <p className="hint">
        Educational comparison only — actual transfer terms, top-up loans, and
        charges vary by lender.
      </p>
    </section>
  );
}
