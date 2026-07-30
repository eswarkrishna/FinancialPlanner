import { z } from "zod";
import type { Locale } from "../locale/types";
import { loanInputToFormFields } from "../loan/loanFormFields";
import {
  parsePrepaySource,
  SCENARIO_ID_TO_VIEW,
  type PrepaySource,
  type ScenarioView,
} from "../loan/scenarioViews";
import {
  annualBonusSweepsFromRules,
  type AnnualBonusSweepEntry,
} from "../loan/annualBonusSweep";
import {
  stagedPrepaysFromEvents,
  type StagedPrepayEntry,
} from "../loan/stagedPrepays";
import { loanInputSchema, type LoanInput } from "../schemas/index";

const stagedPrepayEventSchema = z.object({
  month: z.number().int().positive(),
  amount_inr: z.number().positive(),
});

const annualBonusSweepRuleSchema = z.object({
  month_of_year: z.number().int().min(1).max(12),
  amount_inr: z.number().positive(),
});

const scenarioImportSchema = z.object({
  scenario_id: z.string().min(1),
  locale: z.enum(["IN", "US", "UK"]).optional(),
  inputs: z.record(z.unknown()),
  staged_prepayments: z.array(z.unknown()).optional(),
  annual_bonus_sweeps: z.array(z.unknown()).optional(),
});

export type ScenarioImportResult = {
  inputs: Record<keyof LoanInput, string>;
  scenarioView: ScenarioView;
  prepaySource: PrepaySource;
  stagedPrepays: StagedPrepayEntry[];
  annualBonusSweeps: AnnualBonusSweepEntry[];
};

export type ScenarioImportError = {
  success: false;
  message: string;
};

export type ScenarioImportOutcome =
  | ({ success: true } & ScenarioImportResult)
  | ScenarioImportError;

function extractLoanInputs(
  raw: Record<string, unknown>,
): z.SafeParseReturnType<unknown, LoanInput> {
  const {
    prepay_source: _prepaySource,
    staged_prepayments: _staged,
    monthly_401k_with_match_inr: _match,
    ...rest
  } = raw;
  return loanInputSchema.safeParse(rest);
}

export function parseScenarioImportJson(
  json: string,
  activeLocale?: Locale,
): ScenarioImportOutcome {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { success: false, message: "Invalid JSON file." };
  }

  const envelope = scenarioImportSchema.safeParse(parsed);
  if (!envelope.success) {
    return {
      success: false,
      message: "File is not a recognised loan scenario export.",
    };
  }

  const loanParse = extractLoanInputs(envelope.data.inputs);
  if (!loanParse.success) {
    const first = loanParse.error.issues[0];
    return {
      success: false,
      message: first?.message ?? "Scenario inputs failed validation.",
    };
  }

  if (
    envelope.data.locale !== undefined &&
    activeLocale !== undefined &&
    envelope.data.locale !== activeLocale
  ) {
    return {
      success: false,
      message: `This export is for the ${envelope.data.locale} locale; switch locale before importing.`,
    };
  }

  const scenarioView = SCENARIO_ID_TO_VIEW[envelope.data.scenario_id];
  if (!scenarioView) {
    return {
      success: false,
      message: `Unrecognised scenario_id "${envelope.data.scenario_id}".`,
    };
  }
  const prepaySource = parsePrepaySource(envelope.data.inputs.prepay_source);
  const rawStaged =
    envelope.data.staged_prepayments ?? envelope.data.inputs.staged_prepayments;

  if (rawStaged !== undefined && !Array.isArray(rawStaged)) {
    return {
      success: false,
      message: "Staged prepayments failed validation.",
    };
  }

  const stagedEvents = rawStaged ?? [];
  const stagedParse = z.array(stagedPrepayEventSchema).safeParse(stagedEvents);
  if (!stagedParse.success) {
    return {
      success: false,
      message: "Staged prepayments failed validation.",
    };
  }
  const stagedPrepays = stagedPrepaysFromEvents(stagedParse.data);

  const rawBonus =
    envelope.data.annual_bonus_sweeps ?? envelope.data.inputs.annual_bonus_sweeps;
  if (rawBonus !== undefined && !Array.isArray(rawBonus)) {
    return {
      success: false,
      message: "Annual bonus sweeps failed validation.",
    };
  }
  const bonusRules = rawBonus ?? [];
  const bonusParse = z.array(annualBonusSweepRuleSchema).safeParse(bonusRules);
  if (!bonusParse.success) {
    return {
      success: false,
      message: "Annual bonus sweeps failed validation.",
    };
  }
  const annualBonusSweeps = annualBonusSweepsFromRules(bonusParse.data);

  return {
    success: true,
    inputs: loanInputToFormFields(loanParse.data),
    scenarioView,
    prepaySource,
    stagedPrepays,
    annualBonusSweeps,
  };
}
