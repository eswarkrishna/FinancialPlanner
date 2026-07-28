export type RateChangeEntry = {
  id: string;
  month: string;
  annual_rate: string;
};

export type ParsedRateChange = {
  month: number;
  annual_rate: number;
};

export type RatePresetId =
  | "plus_50bps_m13"
  | "minus_25bps_yearly_x3"
  | "repo_cycle_shape";

export const RATE_PRESET_OPTIONS: {
  id: RatePresetId;
  label: string;
}[] = [
  { id: "plus_50bps_m13", label: "+50 bps in month 13" },
  { id: "minus_25bps_yearly_x3", label: "−25 bps every 12 months ×3" },
  { id: "repo_cycle_shape", label: "Illustrative repo-cycle shape" },
];

function roundRate(value: number): number {
  return Math.round(value * 100) / 100;
}

function entry(month: number, annualRate: number): RateChangeEntry {
  return {
    id: `rc-preset-${month}-${Math.random().toString(36).slice(2, 8)}`,
    month: String(month),
    annual_rate: String(roundRate(annualRate)),
  };
}

/** Build floating rate_changes rows for a named preset (SPEC §4.3.2). */
export function buildRatePresetEntries(
  presetId: RatePresetId,
  baseAnnualRate: number,
  tenureMonths: number,
): RateChangeEntry[] {
  const r0 = baseAnnualRate;
  let raw: { month: number; annual_rate: number }[];
  if (presetId === "plus_50bps_m13") {
    raw = [{ month: 13, annual_rate: r0 + 0.5 }];
  } else if (presetId === "minus_25bps_yearly_x3") {
    raw = [
      { month: 13, annual_rate: r0 - 0.25 },
      { month: 25, annual_rate: r0 - 0.5 },
      { month: 37, annual_rate: r0 - 0.75 },
    ];
  } else {
    raw = [
      { month: 13, annual_rate: r0 + 0.25 },
      { month: 25, annual_rate: r0 + 0.5 },
      { month: 37, annual_rate: r0 + 0.25 },
      { month: 49, annual_rate: r0 },
    ];
  }
  return raw
    .filter((row) => row.month >= 2 && row.month <= tenureMonths)
    .map((row) => entry(row.month, row.annual_rate));
}

export function newRateChangeEntry(): RateChangeEntry {
  return {
    id: `rc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    month: "",
    annual_rate: "",
  };
}

export function parseRateChanges(entries: RateChangeEntry[]): ParsedRateChange[] {
  const parsed: ParsedRateChange[] = [];
  for (const entryRow of entries) {
    const month = Number.parseInt(entryRow.month, 10);
    const annual_rate = Number.parseFloat(entryRow.annual_rate);
    if (!Number.isFinite(month) || month < 2) continue;
    if (!Number.isFinite(annual_rate) || annual_rate < 0 || annual_rate > 50) continue;
    parsed.push({ month, annual_rate });
  }
  parsed.sort((a, b) => a.month - b.month);
  const deduped: ParsedRateChange[] = [];
  for (const change of parsed) {
    if (deduped.some((row) => row.month === change.month)) continue;
    deduped.push(change);
  }
  return deduped;
}
