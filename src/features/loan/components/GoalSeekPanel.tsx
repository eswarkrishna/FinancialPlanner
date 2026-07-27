import { formatMoney } from "../../../lib/locale/formatMoney";
import type { Locale } from "../../../lib/locale/types";
import type {
  GoalSeekMode,
  GoalSeekResult,
} from "../../../lib/loan/goalSeek";

interface GoalSeekPanelProps {
  locale: Locale;
  currencyLabel: string;
  supported: boolean;
  targetMonth: string;
  mode: GoalSeekMode;
  result: GoalSeekResult | null;
  canApply: boolean;
  onTargetMonthChange: (value: string) => void;
  onModeChange: (mode: GoalSeekMode) => void;
  onApply: () => void;
}

const WARNING_COPY: Record<string, string> = {
  TARGET_ALREADY_MET:
    "Your loan already pays off by this target with no extra payments.",
  TARGET_UNREACHABLE:
    "Even paying the full principal as extra cash cannot meet this target month.",
  TARGET_INVALID: "Enter a target payoff month of 1 or greater.",
};

export function GoalSeekPanel({
  locale,
  currencyLabel,
  supported,
  targetMonth,
  mode,
  result,
  canApply,
  onTargetMonthChange,
  onModeChange,
  onApply,
}: GoalSeekPanelProps) {
  const money = (value: number) => formatMoney(value, locale);

  return (
    <section className="card" aria-labelledby="goal-seek-heading">
      <h2 id="goal-seek-heading">Payoff goal-seek</h2>
      {!supported ? (
        <p className="hint" role="status">
          Goal-seek for UK mortgages (ERC cashflow engine) is deferred in this
          version. Switch to India or US to solve for a target payoff month.
        </p>
      ) : (
        <>
          <p className="hint">
            Pick a target payoff month and solve for the smallest monthly extra or
            month-1 lump that gets you there (keep-EMI / reduce tenure). Apply writes
            the amount into the matching loan scenario. Lump mode accounts for your
            current monthly cash-to-loan and salary extras (same as staged prepays).
          </p>
          <div className="form-grid">
            <label>
              Target payoff month
              <input
                inputMode="numeric"
                value={targetMonth}
                onChange={(e) => onTargetMonthChange(e.target.value)}
                aria-describedby="goal-seek-target-hint"
              />
            </label>
            <fieldset className="radio-fieldset">
              <legend>Solve for</legend>
              <label className="inline">
                <input
                  type="radio"
                  name="goal-seek-mode"
                  checked={mode === "monthly_extra"}
                  onChange={() => onModeChange("monthly_extra")}
                />
                Monthly extra principal
              </label>
              <label className="inline">
                <input
                  type="radio"
                  name="goal-seek-mode"
                  checked={mode === "one_time_lump"}
                  onChange={() => onModeChange("one_time_lump")}
                />
                One-time lump (month 1)
              </label>
            </fieldset>
          </div>
          <p id="goal-seek-target-hint" className="hint">
            Month index from loan start (e.g. 120 = close within 10 years on a
            168-month loan).
          </p>

          {result ? (
            <dl className="kpi-strip goal-seek-kpis" aria-live="polite">
              <div>
                <dt>
                  Required {mode === "monthly_extra" ? "monthly extra" : "lump"} (
                  {currencyLabel})
                </dt>
                <dd>{money(result.required_amount_inr)}</dd>
              </div>
              <div>
                <dt>Achieved payoff</dt>
                <dd>
                  {result.achieved_payoff_month > 0
                    ? `${result.achieved_payoff_month} mo`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Reachable</dt>
                <dd>{result.reachable ? "Yes" : "No"}</dd>
              </div>
            </dl>
          ) : (
            <p className="hint">Load a valid loan to see the required amount.</p>
          )}

          {result?.warning ? (
            <p className="hint" role="status">
              {WARNING_COPY[result.warning] ?? result.warning}
            </p>
          ) : null}

          <div className="actions">
            <button
              type="button"
              className="btn"
              disabled={!canApply}
              onClick={onApply}
            >
              Apply to loan
            </button>
          </div>
        </>
      )}
    </section>
  );
}
