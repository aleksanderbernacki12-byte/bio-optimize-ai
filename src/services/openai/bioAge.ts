import { supabase } from "../supabase/client";
import type { BioAgeResult } from "../../types";
import i18n from "../../i18n";

function lang() { return i18n.language ?? "sv"; }

export type BiomarkerInterventionResult = {
  mechanism: string;
  interventions: string[];
  timelineWeeks: number;
  evidenceLevel: "strong" | "moderate" | "limited";
};

interface BioAgeCalculationInput {
  chronologicalAge: number;
  sex: string | null;
  heightCm: number | null;
  weightKg: number | null;
  biomarkers: Array<{
    name: string;
    value: number;
    unit: string;
    referenceMin: number;
    referenceMax: number;
    category: string;
  }>;
  activityLast7Days: Array<{
    hrv: number | null;
    restingHeartRate: number | null;
    sleepHours: number | null;
    steps: number | null;
    activeCalories: number | null;
  }>;
}

export async function calculateBiologicalAge(
  input: BioAgeCalculationInput
): Promise<BioAgeResult> {
  const { data, error } = await supabase.functions.invoke("calculate-bio-age", {
    body: { ...input, language: lang() },
  });

  if (error) throw new Error(error.message ?? "Inget svar från biologisk-ålder-tjänsten.");
  if (!data) throw new Error("Svaret kunde inte tolkas. Försök igen.");

  return {
    ...(data as BioAgeResult),
    chronologicalAge: input.chronologicalAge,
  };
}

export async function getBiomarkerIntervention(input: {
  name: string;
  displayName: string;
  value: number;
  unit: string;
  referenceMin: number;
  referenceMax: number;
  direction: "too_high" | "too_low";
}): Promise<BiomarkerInterventionResult> {
  const { data, error } = await supabase.functions.invoke("get-intervention", {
    body: {
      displayName: input.displayName,
      value: input.value,
      unit: input.unit,
      referenceMin: input.referenceMin,
      referenceMax: input.referenceMax,
      direction: input.direction,
      language: lang(),
    },
  });

  if (error) throw new Error(error.message ?? "Inget svar från interventions-tjänsten.");
  return data as BiomarkerInterventionResult;
}

// Bio age is also calculated server-side after each scan via trigger-background-ai.
// This function handles the manual recalculate flow in BioAgeScreen.
export async function triggerBioAgeCalculation(_userId: string): Promise<void> {
  // No-op: background calculation handled by trigger-background-ai via triggerBackgroundCoaching
}
