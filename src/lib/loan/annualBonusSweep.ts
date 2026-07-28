import { parseStagedPrepays, type StagedPrepayEntry } from "./stagedPrepays";

export interface AnnualBonusSweepEntry {
  id: string;
  month_of_year: string;
  amount_inr: string;
}

/** Parse annual bonus sweep form rows; skips invalid rows. */
export function parseAnnualBonusSweeps(
  entries: AnnualBonusSweepEntry[],
): { month_of_year: number; amount_inr: number }[] {
  const rules: { month_of_year: number; amount_inr: number }[] = [];
  for (const entry of entries) {
    const monthOfYear = Number.parseInt(entry.month_of_year, 10);
    const amount = Number.parseFloat(entry.amount_inr);
    if (!Number.isFinite(monthOfYear) || monthOfYear < 1 || monthOfYear > 12) continue;
    if (!Number.isFinite(amount) || amount <= 0) continue;
    rules.push({ month_of_year: monthOfYear, amount_inr: amount });
  }
  return rules;
}

let bonusSweepIdCounter = 0;

export function newAnnualBonusSweepEntry(): AnnualBonusSweepEntry {
  bonusSweepIdCounter += 1;
  return {
    id: `bonus-sweep-${bonusSweepIdCounter}`,
    month_of_year: "12",
    amount_inr: "",
  };
}

export function annualBonusSweepsFromRules(
  rules: { month_of_year: number; amount_inr: number }[],
): AnnualBonusSweepEntry[] {
  return rules.map((rule) => {
    bonusSweepIdCounter += 1;
    return {
      id: `bonus-sweep-${bonusSweepIdCounter}`,
      month_of_year: String(rule.month_of_year),
      amount_inr: String(rule.amount_inr),
    };
  });
}

/** Expand yearly repeat rules into timed prepay events (§4.4.5). */
export function expandAnnualBonusSweeps(
  rules: { month_of_year: number; amount_inr: number }[],
  tenureMonths: number,
): { month: number; amount_inr: number }[] {
  const cap = tenureMonths;
  const events: { month: number; amount_inr: number }[] = [];
  for (const rule of rules) {
    let month = rule.month_of_year;
    while (month <= cap) {
      events.push({ month, amount_inr: rule.amount_inr });
      month += 12;
    }
  }
  return events;
}

export function mergeTimedPrepayEvents(
  staged: { month: number; amount_inr: number }[],
  bonus: { month: number; amount_inr: number }[],
): { month: number; amount_inr: number }[] {
  const byMonth = new Map<number, number>();
  for (const event of [...staged, ...bonus]) {
    byMonth.set(event.month, (byMonth.get(event.month) ?? 0) + event.amount_inr);
  }
  return [...byMonth.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([month, amount_inr]) => ({ month, amount_inr }));
}

/** One-off staged rows plus expanded annual bonus sweeps for schedule simulation. */
export function buildTimedPrepayEvents(
  stagedEntries: StagedPrepayEntry[],
  bonusEntries: AnnualBonusSweepEntry[],
  tenureMonths: number,
): { month: number; amount_inr: number }[] {
  const staged = parseStagedPrepays(stagedEntries);
  const bonusRules = parseAnnualBonusSweeps(bonusEntries);
  const expandedBonus = expandAnnualBonusSweeps(bonusRules, tenureMonths);
  return mergeTimedPrepayEvents(staged, expandedBonus);
}
