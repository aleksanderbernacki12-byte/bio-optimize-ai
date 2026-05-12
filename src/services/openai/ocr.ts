import { supabase } from "../supabase/client";
import type { OcrScanResult, HealthDocumentScanResult } from "../../types";
import i18n from "../../i18n";

function lang() { return i18n.language ?? "sv"; }

export async function extractHealthDocument(
  base64Image: string,
  mimeType: "image/jpeg" | "image/png" | "application/pdf" = "image/jpeg",
  documentTypeHint?: string
): Promise<HealthDocumentScanResult> {
  const { data, error } = await supabase.functions.invoke("analyze-document", {
    body: { base64: base64Image, mimeType, documentTypeHint, language: lang() },
  });

  if (error) throw new Error(error.message ?? i18n.t("scanner.analysisError"));

  const parsed = data as HealthDocumentScanResult;
  if (!Array.isArray(parsed.metrics) || parsed.metrics.length === 0) {
    throw new Error(i18n.t("scanner.noMetrics"));
  }
  if (!Array.isArray(parsed.biomarkers)) parsed.biomarkers = [];
  return parsed;
}

export async function extractBiomarkersFromImage(
  base64Image: string,
  mimeType: "image/jpeg" | "image/png" | "application/pdf" = "image/jpeg"
): Promise<OcrScanResult> {
  const { data, error } = await supabase.functions.invoke("analyze-document", {
    body: { base64: base64Image, mimeType, legacy: true, language: lang() },
  });

  if (error) throw new Error(error.message ?? i18n.t("scanner.ocrFailed"));

  const parsed = data as OcrScanResult;
  if (!Array.isArray(parsed.biomarkers) || parsed.biomarkers.length === 0) {
    throw new Error(i18n.t("scanner.noBiomarkers"));
  }
  return parsed;
}
