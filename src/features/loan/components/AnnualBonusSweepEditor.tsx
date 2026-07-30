import type { AnnualBonusSweepEntry } from "../../../lib/loan/annualBonusSweep";
import { TableWrap } from "../../../components/TableWrap";

interface AnnualBonusSweepEditorProps {
  entries: AnnualBonusSweepEntry[];
  currencyLabel?: string;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onChange: (id: string, field: "month_of_year" | "amount_inr", value: string) => void;
}

export function AnnualBonusSweepEditor({
  entries,
  currencyLabel = "INR",
  onAdd,
  onRemove,
  onChange,
}: AnnualBonusSweepEditorProps) {
  return (
    <div className="annual-bonus-sweep">
      <h3>Annual bonus sweep</h3>
      <p className="hint">
        Yearly lump prepayments on the same loan month each year (e.g. Diwali bonus or
        RSU vest). Repeats every 12 months — month 12 is the end of year 1. Your EMI
        stays the same; the loan ends sooner.
      </p>
      {entries.length === 0 ? (
        <p className="hint">No annual bonus sweeps yet.</p>
      ) : (
        <TableWrap label="Annual bonus sweep rows" className="comparison annual-bonus-sweep-table">
          <table>
            <thead>
              <tr>
                <th>Bonus month (1–12)</th>
                <th>Amount ({currencyLabel})</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <input
                      inputMode="numeric"
                      min={1}
                      max={12}
                      aria-label={`Bonus month of year for row ${entry.id}`}
                      value={entry.month_of_year}
                      onChange={(e) => onChange(entry.id, "month_of_year", e.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      inputMode="decimal"
                      aria-label={`Bonus sweep amount for row ${entry.id}`}
                      value={entry.amount_inr}
                      onChange={(e) => onChange(entry.id, "amount_inr", e.target.value)}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn secondary btn-sm"
                      aria-label={`Remove annual bonus sweep row ${entry.id}`}
                      onClick={() => onRemove(entry.id)}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      <div className="actions">
        <button type="button" className="btn secondary" onClick={onAdd}>
          Add annual bonus
        </button>
      </div>
    </div>
  );
}

export type { AnnualBonusSweepEntry };
