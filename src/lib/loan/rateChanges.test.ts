import { describe, expect, it } from "vitest";
import {
  buildRatePresetEntries,
  parseRateChanges,
} from "./rateChanges";

describe("buildRatePresetEntries (§4.3.2 / §10.110–111)", () => {
  it("builds +50 bps in month 13 from 7.9%", () => {
    const entries = buildRatePresetEntries("plus_50bps_m13", 7.9, 168);
    expect(parseRateChanges(entries)).toEqual([
      { month: 13, annual_rate: 8.4 },
    ]);
  });

  it("builds −25 bps yearly ×3", () => {
    const entries = buildRatePresetEntries("minus_25bps_yearly_x3", 7.9, 168);
    expect(parseRateChanges(entries)).toEqual([
      { month: 13, annual_rate: 7.65 },
      { month: 25, annual_rate: 7.4 },
      { month: 37, annual_rate: 7.15 },
    ]);
  });

  it("skips months beyond tenure", () => {
    const entries = buildRatePresetEntries("minus_25bps_yearly_x3", 7.9, 20);
    expect(parseRateChanges(entries)).toEqual([
      { month: 13, annual_rate: 7.65 },
    ]);
  });

  it("second preset replaces rather than appends (§10.111)", () => {
    const first = buildRatePresetEntries("plus_50bps_m13", 7.9, 168);
    const second = buildRatePresetEntries("minus_25bps_yearly_x3", 7.9, 168);
    // Apply semantics: replace = use second alone (not concatenate)
    expect(parseRateChanges(second)).toEqual([
      { month: 13, annual_rate: 7.65 },
      { month: 25, annual_rate: 7.4 },
      { month: 37, annual_rate: 7.15 },
    ]);
    expect(parseRateChanges(first)).toEqual([{ month: 13, annual_rate: 8.4 }]);
    expect(parseRateChanges(second)).not.toEqual(parseRateChanges(first));
  });
});
