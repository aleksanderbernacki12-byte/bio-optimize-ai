import { supabase } from "../supabase/client";
import type { OcrBiomarker, ExtractedMetric, BiomarkerCategory } from "../../types";
import { BIOMARKER_LABELS } from "../../constants";
import i18n from "../../i18n";

function lang() { return i18n.language ?? "sv"; }

export type BiomarkerExplanation = {
  explanation: string;
  action: string;
};

export async function explainAbnormalBiomarkers(
  biomarkers: OcrBiomarker[]
): Promise<Record<string, BiomarkerExplanation>> {
  const abnormal = biomarkers.filter(
    (b) => b.value < b.referenceMin || b.value > b.referenceMax
  );
  if (abnormal.length === 0) return {};

  const { data, error } = await supabase.functions.invoke("explain-biomarkers", {
    body: {
      biomarkers: abnormal.map((b) => ({
        name: b.name,
        value: b.value,
        unit: b.unit,
        referenceMin: b.referenceMin,
        referenceMax: b.referenceMax,
      })),
      labels: BIOMARKER_LABELS,
      language: lang(),
    },
  });

  if (error) return {};

  const parsed = data as { explanations: Record<string, BiomarkerExplanation> };
  return parsed.explanations ?? {};
}

export async function explainAbnormalMetrics(
  metrics: ExtractedMetric[]
): Promise<Record<string, BiomarkerExplanation>> {
  const abnormal = metrics.filter(
    (m) => m.isAbnormal && m.valueNumeric !== null && m.referenceMin !== null && m.referenceMax !== null
  );
  if (abnormal.length === 0) return {};

  const adapted: OcrBiomarker[] = abnormal.map((m) => ({
    name: m.name,
    category: "metabolic" as BiomarkerCategory,
    value: m.valueNumeric!,
    unit: m.unit ?? "",
    referenceMin: m.referenceMin!,
    referenceMax: m.referenceMax!,
  }));

  return explainAbnormalBiomarkers(adapted);
}
