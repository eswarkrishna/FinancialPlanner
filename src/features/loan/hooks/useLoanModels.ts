import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildCumulativeInterestCurve,
  buildPrincipalCurve,
  isGoalSeekSupported,
  solvePayoffGoalSeek,
  type GoalSeekMode,
  type GoalSeekResult,
} from "../../../lib/loan";
import { isCurrentEmiTooLow, resolveKeepEmi, computeEmi } from "../../../lib/loan/emi";
import {
  downloadBlob,
  downloadTextFile,
  ImportFileTooLargeError,
  readImportTextFile,
  scheduleToCsv,
  scheduleToPdfBytes,
  scenarioToJson,
  type ScenarioExportPayload,
} from "../../../lib/export";
import { parseScenarioImportJson } from "../../../lib/export/scenarioImport";
import {
  trackLoanExportScheduleCsv,
  trackLoanExportScenarioJson,
  trackLoanImportScenarioJson,
  trackLoanLoadReference,
  trackLoanStagedPrepayAdd,
  trackLoanStagedPrepayRemove,
  trackLoanAnnualBonusSweepAdd,
  trackLoanAnnualBonusSweepRemove,
} from "../../../lib/analytics";
import { EMPTY_LOAN_FORM } from "../../../lib/loan/loanFormFields";
import type { PrepaySource } from "../../../lib/loan/scenarioViews";
import { SCENARIO_LABELS, type ScenarioView } from "../../../lib/loan/scenarioViews";
import {
  buildTimedPrepayEvents,
  expandAnnualBonusSweeps,
  newAnnualBonusSweepEntry,
  parseAnnualBonusSweeps,
  type AnnualBonusSweepEntry,
} from "../../../lib/loan/annualBonusSweep";
import {
  newStagedPrepayEntry,
  parseStagedPrepays,
  stagedPrepaysFromEvents,
  type StagedPrepayEntry,
} from "../../../lib/loan/stagedPrepays";
import {
  newRateChangeEntry,
  parseRateChanges,
  buildRatePresetEntries,
  type RateChangeEntry,
  type RatePresetId,
} from "../../../lib/loan/rateChanges";
import { findPrincipalInterestCrossover } from "../../../lib/loan/crossover";
import {
  LOAN_FORM_STORAGE_VERSION,
  readLoanFormState,
  writeLoanFormState,
} from "../../../lib/persistence/loanFormState";
import {
  deleteLoanScenarioSlot,
  readLoanScenarioSlots,
  saveLoanScenarioSlot,
  type LoanScenarioSlot,
} from "../../../lib/persistence/loanScenarioSlots";
import { buildScenarioSlotRows } from "./buildScenarioSlotRows";
import type { LoanInput } from "../../../lib/schemas/index";
import { effectiveLiquidForLocale, parseLoanForm } from "./parseLoanForm";
import { computePfUnemploymentWithdrawalPlan } from "../../../lib/pf/index";
import { computeK401JobLossWithdrawalPlan } from "../../../lib/k401/index";
import {
  loanFormFromScenario,
  referenceScenarioForLocale,
  useLocale,
} from "../../locale/LocaleContext";
import { buildComparisonRows, buildPrepayStrategyCompare } from "./buildComparisonRows";
import { buildLoanModels } from "./buildLoanModels";
import {
  pfTrancheToLoanLabel,
  prepaySourceComparisonWord,
  prepaySourceHintLabel,
  prepaySourceScheduleLabel,
  scenarioViewIsAvailable,
} from "./loanModelHelpers";
import { resolveActiveBundle } from "./resolveActiveBundle";

export type { PrepaySource, ScenarioView };
export {
  pfTrancheToLoanLabel,
  prepaySourceComparisonWord,
  prepaySourceHintLabel,
  prepaySourceScheduleLabel,
};

function initialLoanState(locale: ReturnType<typeof useLocale>["locale"]) {
  const stored = readLoanFormState(locale);
  if (stored) {
    return {
      inputs: stored.inputs,
      scenarioView: stored.scenarioView,
      prepaySource: stored.prepaySource,
      stagedPrepays: stored.stagedPrepays,
      annualBonusSweeps: stored.annualBonusSweeps ?? [],
      rateChanges: stored.rateChanges,
    };
  }
  return {
    inputs: EMPTY_LOAN_FORM,
    scenarioView: "BASE" as ScenarioView,
    prepaySource: "cash" as PrepaySource,
    stagedPrepays: [] as StagedPrepayEntry[],
    annualBonusSweeps: [] as AnnualBonusSweepEntry[],
    rateChanges: [] as RateChangeEntry[],
  };
}

export function useLoanModels() {
  const { locale } = useLocale();
  const skipPersistRef = useRef(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [inputs, setInputs] = useState<Record<keyof LoanInput, string>>(
    () => initialLoanState(locale).inputs,
  );
  const [scenarioView, setScenarioView] = useState<ScenarioView>(
    () => initialLoanState(locale).scenarioView,
  );
  const [prepaySource, setPrepaySource] = useState<PrepaySource>(
    () => initialLoanState(locale).prepaySource,
  );
  const [stagedPrepays, setStagedPrepays] = useState<StagedPrepayEntry[]>(
    () => initialLoanState(locale).stagedPrepays,
  );
  const [annualBonusSweeps, setAnnualBonusSweeps] = useState<AnnualBonusSweepEntry[]>(
    () => initialLoanState(locale).annualBonusSweeps,
  );
  const [rateChanges, setRateChanges] = useState<RateChangeEntry[]>(
    () => initialLoanState(locale).rateChanges,
  );
  const [goalSeekTargetMonth, setGoalSeekTargetMonth] = useState("120");
  const [goalSeekMode, setGoalSeekMode] = useState<GoalSeekMode>("monthly_extra");
  const [scenarioSlots, setScenarioSlots] = useState<LoanScenarioSlot[]>(() =>
    readLoanScenarioSlots(locale),
  );
  const [slotError, setSlotError] = useState<string | null>(null);

  const parsed = useMemo(() => parseLoanForm(inputs), [inputs]);

  const effectiveLiquidInr = useMemo(() => {
    if (!parsed.success) return 0;
    return effectiveLiquidForLocale(parsed.data, locale);
  }, [parsed, locale]);

  const stagedEvents = useMemo(() => {
    if (!parsed.success) return [];
    return buildTimedPrepayEvents(
      stagedPrepays,
      annualBonusSweeps,
      parsed.data.tenure_months,
    );
  }, [stagedPrepays, annualBonusSweeps, parsed]);
  const parsedRateChanges = useMemo(() => parseRateChanges(rateChanges), [rateChanges]);

  const bonusTimedEvents = useMemo(() => {
    if (!parsed.success) return [];
    return expandAnnualBonusSweeps(
      parseAnnualBonusSweeps(annualBonusSweeps),
      parsed.data.tenure_months,
    );
  }, [annualBonusSweeps, parsed]);

  const models = useMemo(() => {
    if (!parsed.success) return null;
    return buildLoanModels(
      parsed.data,
      prepaySource,
      effectiveLiquidInr,
      stagedEvents,
      locale,
      parsedRateChanges,
    );
  }, [parsed, prepaySource, effectiveLiquidInr, stagedEvents, locale, parsedRateChanges]);

  useEffect(() => {
    if (!models) return;
    if (!scenarioViewIsAvailable(scenarioView, models)) {
      setScenarioView("BASE");
    }
  }, [models, scenarioView]);

  const baseInterest = models?.base.totals.total_interest_inr ?? 0;

  const comparisonRows = useMemo(
    () =>
      models
        ? buildComparisonRows(models, baseInterest, stagedEvents.length, locale)
        : [],
    [models, baseInterest, stagedEvents.length, locale],
  );

  const prepayStrategyCompare = useMemo(
    () =>
      models ? buildPrepayStrategyCompare(models, baseInterest, locale) : null,
    [models, baseInterest, locale],
  );

  const goalSeekResult: GoalSeekResult | null = useMemo(() => {
    if (!models || !isGoalSeekSupported(locale)) return null;
    const target = Number.parseInt(goalSeekTargetMonth, 10);
    const keepEmi = resolveKeepEmi(
      models.v.principal_inr,
      models.v.annual_interest_rate,
      models.v.tenure_months,
      models.v.emi_basis ?? "baseline",
      models.v.current_emi_inr ?? 0,
    );
    const formulaEmi = computeEmi(
      models.v.principal_inr,
      models.v.annual_interest_rate,
      models.v.tenure_months,
    );
    const existingMonthlyExtra =
      models.v.monthly_cash_to_loan_inr + models.v.monthly_salary_inr;
    return solvePayoffGoalSeek({
      principalInr: models.v.principal_inr,
      annualPercent: models.v.annual_interest_rate,
      tenureMonths: models.v.tenure_months,
      targetPayoffMonth: target,
      mode: goalSeekMode,
      emiOverride: keepEmi !== formulaEmi ? keepEmi : undefined,
      existingMonthlyExtraInr:
        goalSeekMode === "one_time_lump" ? existingMonthlyExtra : undefined,
      existingTimedPrepays:
        bonusTimedEvents.length > 0 ? bonusTimedEvents : undefined,
    });
  }, [models, goalSeekTargetMonth, goalSeekMode, locale, bonusTimedEvents]);

  const goalSeekSupported = isGoalSeekSupported(locale);
  const goalSeekCanApply = Boolean(
    goalSeekSupported &&
      goalSeekResult?.reachable &&
      goalSeekResult.warning !== "TARGET_ALREADY_MET" &&
      goalSeekResult.required_amount_inr > 0,
  );

  const withdrawalPlan = useMemo(() => {
    if (!models) return null;
    if (locale === "US") {
      return computeK401JobLossWithdrawalPlan(
        models.v.pf_corpus_inr,
        models.v.vested_fraction_pct,
      );
    }
    return computePfUnemploymentWithdrawalPlan(
      models.v.pf_corpus_inr,
      models.v.pf_annual_interest_rate_pct,
      models.v.monthly_pf_addition_inr,
    );
  }, [models, locale]);

  const activeBundle = useMemo(
    () => (models ? resolveActiveBundle(models, scenarioView, locale) : null),
    [models, scenarioView, locale],
  );

  const activeRows = activeBundle?.rows ?? [];
  const activeCashBalances = activeBundle?.cashBalances;
  const activeWarnings = useMemo(() => {
    const warnings = [...(activeBundle?.warnings ?? [])];
    if (
      parsed.success &&
      parsed.data.emi_basis === "current" &&
      isCurrentEmiTooLow(
        parsed.data.principal_inr,
        parsed.data.annual_interest_rate,
        parsed.data.current_emi_inr,
      )
    ) {
      warnings.push("CURRENT_EMI_TOO_LOW");
    }
    return warnings;
  }, [activeBundle, parsed]);
  const principalCurve = useMemo(
    () => buildPrincipalCurve(activeRows),
    [activeRows],
  );
  const interestCurve = useMemo(
    () => buildCumulativeInterestCurve(activeRows),
    [activeRows],
  );

  const crossoverMonth = useMemo(
    () => findPrincipalInterestCrossover(activeRows),
    [activeRows],
  );

  useEffect(() => {
    if (skipPersistRef.current) {
      skipPersistRef.current = false;
      return;
    }
    writeLoanFormState({
      version: LOAN_FORM_STORAGE_VERSION,
      locale,
      inputs,
      scenarioView,
      prepaySource,
      stagedPrepays,
      annualBonusSweeps,
      rateChanges,
    });
  }, [locale, inputs, scenarioView, prepaySource, stagedPrepays, annualBonusSweeps, rateChanges]);

  function setField<K extends keyof LoanInput>(key: K, value: string) {
    setImportError(null);
    setInputs((prev) => ({ ...prev, [key]: value }));
  }

  function setBoolField(
    key:
      | "gold_haircut_enabled"
      | "unemployment_mode"
      | "pmi_active"
      | "smi_enabled"
      | "rule_of_55_eligible"
      | "secure2_emergency_1k",
    checked: boolean,
  ) {
    setImportError(null);
    setInputs((prev) => ({ ...prev, [key]: checked ? "true" : "false" }));
  }

  function applyLoanState(next: {
    inputs: Record<keyof LoanInput, string>;
    scenarioView: ScenarioView;
    prepaySource: PrepaySource;
    stagedPrepays: StagedPrepayEntry[];
    annualBonusSweeps: AnnualBonusSweepEntry[];
    rateChanges: RateChangeEntry[];
  }) {
    skipPersistRef.current = true;
    setInputs(next.inputs);
    setScenarioView(next.scenarioView);
    setPrepaySource(next.prepaySource);
    setStagedPrepays(next.stagedPrepays);
    setAnnualBonusSweeps(next.annualBonusSweeps);
    setRateChanges(next.rateChanges);
    writeLoanFormState({
      version: LOAN_FORM_STORAGE_VERSION,
      locale,
      inputs: next.inputs,
      scenarioView: next.scenarioView,
      prepaySource: next.prepaySource,
      stagedPrepays: next.stagedPrepays,
      annualBonusSweeps: next.annualBonusSweeps,
      rateChanges: next.rateChanges,
    });
  }

  function loadReference() {
    setImportError(null);
    applyLoanState({
      inputs: loanFormFromScenario(referenceScenarioForLocale(locale)) as Record<
        keyof LoanInput,
        string
      >,
      scenarioView: "BASE",
      prepaySource: "cash",
      stagedPrepays: [],
      annualBonusSweeps: [],
      rateChanges: [],
    });
    trackLoanLoadReference(locale);
  }

  const prevLocaleRef = useRef<typeof locale | null>(null);
  useEffect(() => {
    if (prevLocaleRef.current === null) {
      prevLocaleRef.current = locale;
      return;
    }
    if (prevLocaleRef.current === locale) return;
    prevLocaleRef.current = locale;
    setImportError(null);
    setSlotError(null);
    setScenarioSlots(readLoanScenarioSlots(locale));
    applyLoanState({
      inputs: loanFormFromScenario(referenceScenarioForLocale(locale)) as Record<
        keyof LoanInput,
        string
      >,
      scenarioView: "BASE",
      prepaySource: "cash",
      stagedPrepays: [],
      annualBonusSweeps: [],
      rateChanges: [],
    });
  }, [locale]);

  const scenarioSlotRows = useMemo(
    () => buildScenarioSlotRows(scenarioSlots, locale),
    [scenarioSlots, locale],
  );

  function saveScenarioSlot(name: string) {
    const result = saveLoanScenarioSlot(locale, name, {
      inputs,
      scenarioView,
      prepaySource,
      stagedPrepays,
      annualBonusSweeps,
      rateChanges,
    });
    if (!result.success) {
      setSlotError(
        result.reason === "SLOTS_FULL"
          ? "All 5 slots are used — delete a saved scenario or reuse an existing name."
          : "Enter a name for the scenario.",
      );
      return false;
    }
    setSlotError(null);
    setScenarioSlots(result.slots);
    return true;
  }

  function loadScenarioSlot(id: string) {
    const slot = scenarioSlots.find((entry) => entry.id === id);
    if (!slot) return;
    setSlotError(null);
    setImportError(null);
    applyLoanState(slot.state);
  }

  function deleteScenarioSlot(id: string) {
    setSlotError(null);
    setScenarioSlots(deleteLoanScenarioSlot(locale, id));
  }

  function addStagedPrepay() {
    setStagedPrepays((prev) => [...prev, newStagedPrepayEntry()]);
    trackLoanStagedPrepayAdd();
  }

  function removeStagedPrepay(id: string) {
    setStagedPrepays((prev) => prev.filter((e) => e.id !== id));
    trackLoanStagedPrepayRemove();
  }

  function updateStagedPrepay(
    id: string,
    field: "month" | "amount_inr",
    value: string,
  ) {
    setStagedPrepays((prev) =>
      prev.map((e) => (e.id === id ? { ...e, [field]: value } : e)),
    );
  }

  function addAnnualBonusSweep() {
    setAnnualBonusSweeps((prev) => [...prev, newAnnualBonusSweepEntry()]);
    trackLoanAnnualBonusSweepAdd();
  }

  function removeAnnualBonusSweep(id: string) {
    setAnnualBonusSweeps((prev) => prev.filter((e) => e.id !== id));
    trackLoanAnnualBonusSweepRemove();
  }

  function updateAnnualBonusSweep(
    id: string,
    field: "month_of_year" | "amount_inr",
    value: string,
  ) {
    setAnnualBonusSweeps((prev) =>
      prev.map((e) => (e.id === id ? { ...e, [field]: value } : e)),
    );
  }

  function addRateChange() {
    setRateChanges((prev) => [...prev, newRateChangeEntry()]);
  }

  function removeRateChange(id: string) {
    setRateChanges((prev) => prev.filter((entry) => entry.id !== id));
  }

  function updateRateChange(
    id: string,
    field: "month" | "annual_rate",
    value: string,
  ) {
    setRateChanges((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, [field]: value } : entry)),
    );
  }

  function applyRatePreset(presetId: RatePresetId) {
    if (!parsed.success) return;
    setRateChanges(
      buildRatePresetEntries(
        presetId,
        parsed.data.annual_interest_rate,
        parsed.data.tenure_months,
      ),
    );
  }

  function applyGoalSeek() {
    if (!isGoalSeekSupported(locale) || !goalSeekResult || !goalSeekCanApply) {
      return;
    }
    const amount = String(goalSeekResult.required_amount_inr);
    if (goalSeekMode === "monthly_extra") {
      setField("monthly_cash_to_loan_inr", amount);
      setScenarioView("BASE_INFLOW");
      return;
    }
    setStagedPrepays(
      stagedPrepaysFromEvents([
        { month: 1, amount_inr: goalSeekResult.required_amount_inr },
      ]),
    );
    setScenarioView("STAGED_PREPAY");
  }

  function importScenarioJson(file: File) {
    void readImportTextFile(file)
      .then((text) => {
        const outcome = parseScenarioImportJson(text, locale);
        if (!outcome.success) {
          setImportError(outcome.message);
          trackLoanImportScenarioJson(scenarioView, locale, false);
          return;
        }
        setImportError(null);
        applyLoanState({
          inputs: outcome.inputs,
          scenarioView: outcome.scenarioView,
          prepaySource: outcome.prepaySource,
          stagedPrepays: outcome.stagedPrepays,
          annualBonusSweeps: outcome.annualBonusSweeps,
          rateChanges: [],
        });
        trackLoanImportScenarioJson(outcome.scenarioView, locale, true);
      })
      .catch((error: unknown) => {
        setImportError(
          error instanceof ImportFileTooLargeError
            ? error.message
            : "Failed to read file.",
        );
        trackLoanImportScenarioJson(scenarioView, locale, false);
      });
  }

  function exportScheduleCsv() {
    if (!models || !activeBundle) return;
    const csv = scheduleToCsv(activeRows, {
      includeCashBalance: activeCashBalances !== undefined,
      cashBalances: activeCashBalances,
      startDateIso: models.v.start_date,
    });
    const slug = SCENARIO_LABELS[scenarioView].toLowerCase();
    downloadTextFile(`loan-schedule-${slug}.csv`, csv, "text/csv;charset=utf-8");
    trackLoanExportScheduleCsv(scenarioView, locale);
  }

  function exportSchedulePdf() {
    if (!models || !activeBundle) return;
    const bytes = scheduleToPdfBytes(activeRows, {
      includeCashBalance: activeCashBalances !== undefined,
      cashBalances: activeCashBalances,
      startDateIso: models.v.start_date,
      title: `Loan schedule — ${SCENARIO_LABELS[scenarioView]}`,
    });
    const slug = SCENARIO_LABELS[scenarioView].toLowerCase();
    downloadBlob(`loan-schedule-${slug}.pdf`, new Blob([bytes], { type: "application/pdf" }));
    trackLoanExportScheduleCsv(scenarioView, locale);
  }

  function exportScenarioJson() {
    if (!models || !activeBundle) return;
    const comp = comparisonRows.find((r) => r.id === scenarioView);
    const oneOffStaged = parseStagedPrepays(stagedPrepays);
    const bonusRules = parseAnnualBonusSweeps(annualBonusSweeps);
    const payload: ScenarioExportPayload = {
      exported_at: new Date().toISOString(),
      locale,
      scenario_id: SCENARIO_LABELS[scenarioView],
      scenario_label: comp?.label ?? SCENARIO_LABELS[scenarioView],
      inputs: {
        ...models.v,
        prepay_source: prepaySource,
        staged_prepayments: oneOffStaged,
        ...(locale === "US"
          ? { monthly_401k_with_match_inr: models.monthly401kWithMatch }
          : {}),
      },
      totals: {
        payoff_month: activeBundle.totals.payoff_month,
        total_interest_inr: activeBundle.totals.total_interest_inr,
        total_paid_inr: activeBundle.totals.total_paid_inr,
        total_prepayments_inr: activeBundle.totals.total_prepayments_inr,
        interest_delta_vs_base_inr: comp?.deltaInterestVsBase,
        min_cash_balance_inr: comp?.minCashBalance,
      },
      staged_prepayments:
        oneOffStaged.length > 0 ? oneOffStaged : undefined,
      annual_bonus_sweeps: bonusRules.length > 0 ? bonusRules : undefined,
    };
    const slug = SCENARIO_LABELS[scenarioView].toLowerCase();
    downloadTextFile(
      `loan-scenario-${slug}.json`,
      scenarioToJson(payload),
      "application/json;charset=utf-8",
    );
    trackLoanExportScenarioJson(scenarioView, locale);
  }

  return {
    inputs,
    setField,
    setBoolField,
    loadReference,
    importScenarioJson,
    importError,
    parsed,
    locale,
    models,
    comparisonRows,
    prepayStrategyCompare,
    withdrawalPlan,
    activeRows,
    activeCashBalances,
    activeWarnings,
    principalCurve,
    interestCurve,
    crossoverMonth,
    scenarioView,
    setScenarioView,
    prepaySource,
    setPrepaySource,
    effectiveLiquidInr,
    stagedPrepays,
    addStagedPrepay,
    removeStagedPrepay,
    updateStagedPrepay,
    annualBonusSweeps,
    addAnnualBonusSweep,
    removeAnnualBonusSweep,
    updateAnnualBonusSweep,
    rateChanges,
    addRateChange,
    removeRateChange,
    updateRateChange,
    applyRatePreset,
    exportScheduleCsv,
    exportSchedulePdf,
    exportScenarioJson,
    scenarioSlots,
    scenarioSlotRows,
    slotError,
    saveScenarioSlot,
    loadScenarioSlot,
    deleteScenarioSlot,
    goalSeekTargetMonth,
    setGoalSeekTargetMonth,
    goalSeekMode,
    setGoalSeekMode,
    goalSeekResult,
    goalSeekCanApply,
    goalSeekSupported,
    applyGoalSeek,
  };
}
