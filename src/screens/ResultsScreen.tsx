import { useState, useMemo, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { useTranslation } from "react-i18next";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Svg, { Path } from "react-native-svg";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { notifyAbnormalValues, scheduleBloodTestReminder } from "../services/notifications";
import { getPersonalizedRange } from "../services/referenceRanges";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { supabase } from "../services/supabase/client";
import { BIOMARKER_LABELS } from "../constants";
import { explainAbnormalBiomarkers, explainAbnormalMetrics } from "../services/openai/explain";
import { triggerBackgroundCoaching } from "../services/openai/coaching";
import { triggerCorrelationAnalysis } from "../services/openai/correlations";
import { triggerBioAgeCalculation } from "../services/openai/bioAge";
import { usePremium } from "../hooks/usePremium";
import type { BiomarkerExplanation } from "../services/openai/explain";
import CatIcon from "../components/CatIcon";
import BioBadge from "../components/BioBadge";
import HealthScoreRing from "../components/HealthScoreRing";
import type { BiomarkerCategory, OcrBiomarker, HealthDocumentType, ExtractedMetric } from "../types";
import type { ScanSummary } from "../../App";
import OfflineBanner from "../components/OfflineBanner";

type Props = NativeStackScreenProps<RootStackParamList, "Results">;


const DOCUMENT_TYPE_COLORS: Record<HealthDocumentType, string> = {
  blood_test: "#00E5C7",
  hormone_panel: "#c084fc",
  urine_analysis: "#fbbf24",
  ekg: "#f87171",
  sleep_report: "#818cf8",
  dxa_scan: "#34d399",
  microbiome: "#fb923c",
  radiology: "#94a3b8",
  journal: "#64748b",
  other: "#00E5C7",
};

function pickTopAbnormalMetric(
  metrics: ExtractedMetric[],
  biomarkers: OcrBiomarker[],
  isBloodTest: boolean,
): string | null {
  if (isBloodTest) {
    const abnormals = biomarkers.filter(
      (b) => b.value < b.referenceMin || b.value > b.referenceMax
    );
    if (abnormals.length === 0) return null;
    let top = abnormals[0];
    let topDev = 0;
    for (const b of abnormals) {
      const safeMin = Math.abs(b.referenceMin) < 0.0001 ? 1 : b.referenceMin;
      const safeMax = Math.abs(b.referenceMax) < 0.0001 ? 1 : b.referenceMax;
      const dev = b.value < b.referenceMin
        ? (b.referenceMin - b.value) / safeMin
        : (b.value - b.referenceMax) / safeMax;
      if (dev > topDev) { topDev = dev; top = b; }
    }
    return BIOMARKER_LABELS[top.name] ?? top.name;
  }
  const abnormals = metrics.filter((m) => m.isAbnormal);
  if (abnormals.length === 0) return null;
  const numeric = abnormals.filter(
    (m) => m.valueNumeric !== null && m.referenceMin !== null && m.referenceMax !== null
  );
  if (numeric.length > 0) {
    let top = numeric[0];
    let topDev = 0;
    for (const m of numeric) {
      const v = m.valueNumeric!;
      const min = m.referenceMin!;
      const max = m.referenceMax!;
      const safeMin = Math.abs(min) < 0.0001 ? 1 : min;
      const safeMax = Math.abs(max) < 0.0001 ? 1 : max;
      const dev = v < min ? (min - v) / safeMin : (v - max) / safeMax;
      if (dev > topDev) { topDev = dev; top = m; }
    }
    return top.displayName || top.name;
  }
  return abnormals[0].displayName || abnormals[0].name;
}

function formatCategory(cat: string): string {
  return cat.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

type PdfStrings = {
  title: string;
  dateLabel: string;
  generatedBy: string;
  colBiomarker: string;
  colValue: string;
  colReference: string;
  colStatus: string;
  normal: string;
  abnormal: string;
};

function buildPdfHtml(
  grouped: Record<string, OcrBiomarker[]>,
  scannedAt: string,
  locale: string,
  categoryLabels: Record<string, string>,
  s: PdfStrings,
): string {
  const dateStr = new Date(scannedAt).toLocaleDateString(locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const categorySections = Object.entries(grouped)
    .map(([category, biomarkers]) => {
      const categoryLabel = categoryLabels[category] ?? category;
      const rows = biomarkers
        .map((b) => {
          const inRange = b.value >= b.referenceMin && b.value <= b.referenceMax;
          const label = BIOMARKER_LABELS[b.name] ?? b.name;
          return `
            <tr>
              <td>${label}</td>
              <td style="font-weight:600;color:${inRange ? "#00875a" : "#dc2626"}">${b.value} ${b.unit}</td>
              <td style="color:#666">${b.referenceMin}–${b.referenceMax} ${b.unit}</td>
              <td style="color:${inRange ? "#00875a" : "#dc2626"};font-weight:600">${inRange ? s.normal : s.abnormal}</td>
            </tr>`;
        })
        .join("");
      return `
        <h2>${categoryLabel}</h2>
        <table>
          <thead><tr><th>${s.colBiomarker}</th><th>${s.colValue}</th><th>${s.colReference}</th><th>${s.colStatus}</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="utf-8">
  <style>
    body{font-family:-apple-system,Helvetica Neue,Arial,sans-serif;margin:40px;color:#111;font-size:13px}
    h1{font-size:22px;margin:0 0 4px}
    .subtitle{color:#555;font-size:13px;margin-bottom:28px}
    h2{font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#555;margin:28px 0 8px;border-top:1px solid #eee;padding-top:16px}
    table{width:100%;border-collapse:collapse;margin-bottom:8px}
    th{text-align:left;padding:7px 10px;background:#f7f7f7;font-size:11px;font-weight:600;color:#444}
    td{padding:7px 10px;border-bottom:1px solid #f0f0f0}
    .footer{margin-top:40px;color:#aaa;font-size:11px;border-top:1px solid #eee;padding-top:12px}
  </style>
</head>
<body>
  <h1>${s.title}</h1>
  <p class="subtitle">${s.dateLabel}: ${dateStr} &nbsp;·&nbsp; Bio·AI</p>
  ${categorySections}
  <p class="footer">${s.generatedBy} · ${new Date().toLocaleDateString(locale)}</p>
</body>
</html>`;
}

function BioRefBar({ value, min, max, inRange, color = "#00E5C7" }: {
  value: number;
  min: number;
  max: number;
  inRange: boolean;
  color?: string;
}) {
  const pad = (max - min) * 0.15;
  const lo = min - pad;
  const hi = max + pad;
  const pct = Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
  const minPct = (min - lo) / (hi - lo);
  const maxPct = (max - lo) / (hi - lo);
  const dotColor = inRange ? color : "#ff5d6c";

  return (
    <View style={{ height: 22, position: "relative" }}>
      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 9,
          height: 4,
          borderRadius: 99,
          backgroundColor: "rgba(255,255,255,0.06)",
        }}
      />
      <View
        style={{
          position: "absolute",
          left: `${minPct * 100}%` as unknown as number,
          width: `${(maxPct - minPct) * 100}%` as unknown as number,
          top: 8,
          height: 6,
          borderRadius: 99,
          backgroundColor: `${color}2e`,
          borderWidth: 0.5,
          borderColor: `${color}59`,
        }}
      />
      <View
        style={{
          position: "absolute",
          left: `${pct * 100}%` as unknown as number,
          top: 4,
          width: 14,
          height: 14,
          marginLeft: -7,
          borderRadius: 999,
          backgroundColor: "#0a0a0f",
          borderWidth: 2,
          borderColor: dotColor,
        }}
      />
    </View>
  );
}

export default function ResultsScreen({ route, navigation }: Props) {
  const { t, i18n } = useTranslation();
  const { scanResult, scannedAt } = route.params;
  const queryClient = useQueryClient();
  const { isPremium } = usePremium();

  const CATEGORY_LABELS: Record<BiomarkerCategory, string> = {
    iron: t("categories.iron"),
    vitamins: t("categories.vitamins"),
    hormones: t("categories.hormones"),
    inflammation: t("categories.inflammation"),
    metabolic: t("categories.metabolic"),
    cardiovascular: t("categories.cardiovascular"),
  };

  const DOCUMENT_TYPE_LABELS: Record<HealthDocumentType, string> = {
    blood_test: t("documentTypes.blood_test"),
    hormone_panel: t("documentTypes.hormone_panel"),
    urine_analysis: t("documentTypes.urine_analysis"),
    ekg: t("documentTypes.ekg"),
    sleep_report: t("documentTypes.sleep_report"),
    dxa_scan: t("documentTypes.dxa_scan"),
    microbiome: t("documentTypes.microbiome"),
    radiology: t("documentTypes.radiology"),
    journal: t("documentTypes.journal"),
    other: t("documentTypes.other"),
  };
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [explanations, setExplanations] = useState<Record<string, BiomarkerExplanation>>({});
  const [isExplaining, setIsExplaining] = useState(true);

  const isBloodTestType =
    scanResult.documentType === "blood_test" ||
    scanResult.documentType === "hormone_panel";

  const typeColor = DOCUMENT_TYPE_COLORS[scanResult.documentType] ?? "#00E5C7";

  const { data: profile } = useQuery({
    queryKey: ["user_profile"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .from("user_profiles")
        .select("full_name, date_of_birth, biological_sex")
        .eq("id", user.id)
        .maybeSingle();
      return data;
    },
  });

  useEffect(() => {
    const promise = isBloodTestType
      ? explainAbnormalBiomarkers(scanResult.biomarkers)
      : explainAbnormalMetrics(scanResult.metrics);
    promise
      .then(setExplanations)
      .catch(() => {})
      .finally(() => setIsExplaining(false));
  }, []);

  const effectiveBiomarkers = useMemo(() => {
    if (!isBloodTestType) return [];
    const sex = profile?.biological_sex as "male" | "female" | "other" | undefined;
    if (!sex || sex === "other") return scanResult.biomarkers;
    return scanResult.biomarkers.map((b) => {
      const personalized = getPersonalizedRange(b.name, b.unit, sex);
      if (!personalized) return b;
      return { ...b, referenceMin: personalized.min, referenceMax: personalized.max };
    });
  }, [scanResult.biomarkers, profile, isBloodTestType]);

  const personalizedCount = isBloodTestType
    ? effectiveBiomarkers.filter(
        (b, i) =>
          b.referenceMin !== scanResult.biomarkers[i].referenceMin ||
          b.referenceMax !== scanResult.biomarkers[i].referenceMax
      ).length
    : 0;

  // Blood test: grouped by biomarker category
  const grouped = effectiveBiomarkers.reduce<Record<string, OcrBiomarker[]>>(
    (acc, b) => {
      const key = b.category ?? "metabolic";
      if (!acc[key]) acc[key] = [];
      acc[key].push(b);
      return acc;
    },
    {}
  );

  // Non-blood-test: grouped by metric category
  const groupedMetrics = useMemo(() => {
    if (isBloodTestType) return {} as Record<string, ExtractedMetric[]>;
    return scanResult.metrics.reduce<Record<string, ExtractedMetric[]>>((acc, m) => {
      const key = m.category || "other";
      if (!acc[key]) acc[key] = [];
      acc[key].push(m);
      return acc;
    }, {});
  }, [scanResult.metrics, isBloodTestType]);

  const hasMultipleMetricCategories = Object.keys(groupedMetrics).length > 1;

  const totalCount = isBloodTestType
    ? effectiveBiomarkers.length
    : scanResult.metrics.length;

  const abnormalCount = isBloodTestType
    ? effectiveBiomarkers.filter((b) => b.value < b.referenceMin || b.value > b.referenceMax).length
    : scanResult.metrics.filter((m) => m.isAbnormal).length;

  const optimalCount = totalCount - abnormalCount;
  const healthScore = totalCount === 0 ? 0 : Math.round((optimalCount / totalCount) * 100);

  function isInRange(value: number, min: number, max: number) {
    return value >= min && value <= max;
  }

  function buildScanSummary(): ScanSummary {
    return {
      healthScore,
      abnormalCount,
      totalCount,
      topAbnormalDisplayName: pickTopAbnormalMetric(
        scanResult.metrics,
        effectiveBiomarkers,
        isBloodTestType,
      ),
      documentType: scanResult.documentType,
    };
  }

  async function handleShare() {
    if (!isPremium) {
      navigation.navigate("Upgrade", { scanSummary: buildScanSummary() });
      return;
    }
    setIsSharing(true);
    try {
      const html = buildPdfHtml(grouped, scannedAt, i18n.language, CATEGORY_LABELS, {
        title: t("results.pdf.bloodTestTitle"),
        dateLabel: t("results.pdf.dateLabel"),
        generatedBy: t("results.pdf.generatedBy"),
        colBiomarker: t("results.pdf.colBiomarker"),
        colValue: t("results.pdf.colValue"),
        colReference: t("results.pdf.colReference"),
        colStatus: t("results.pdf.colStatus"),
        normal: t("common.normal"),
        abnormal: t("common.abnormal"),
      });
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri, {
        mimeType: "application/pdf",
        dialogTitle: t("results.shareDialogTitle"),
        UTI: "com.adobe.pdf",
      });
    } catch {
      // Användaren avbröt delningen
    } finally {
      setIsSharing(false);
    }
  }

  async function saveResults() {
    setIsSaving(true);
    setSaveError(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setSaveError(t("results.notLoggedIn"));
        return;
      }

      const documentDate = scanResult.documentDate ?? scannedAt;

      const { data: docData, error: docError } = await supabase
        .from("health_documents")
        .insert({
          user_id: user.id,
          document_type: scanResult.documentType,
          document_date: documentDate,
          raw_text: scanResult.rawText,
          confidence: scanResult.confidence,
          ai_summary: scanResult.aiSummary,
        })
        .select("id")
        .single();

      if (docError) throw new Error(docError.message);

      if (scanResult.metrics.length > 0) {
        const metricRows = scanResult.metrics.map((m) => ({
          document_id: docData.id,
          user_id: user.id,
          name: m.name,
          display_name: m.displayName,
          value_numeric: m.valueNumeric,
          value_text: m.valueText,
          unit: m.unit,
          reference_min: m.referenceMin,
          reference_max: m.referenceMax,
          reference_text: m.referenceText,
          is_abnormal: m.isAbnormal,
          category: m.category,
          document_date: documentDate,
        }));
        const { error: metricsError } = await supabase.from("health_metrics").insert(metricRows);
        if (metricsError) throw new Error(metricsError.message);
      }

      await queryClient.invalidateQueries({ queryKey: ["health_documents"] });
      await queryClient.invalidateQueries({ queryKey: ["home_recent_docs"] });

      if (isBloodTestType && scanResult.biomarkers.length > 0) {
        const bioRows = scanResult.biomarkers.map((b) => ({
          user_id: user.id,
          category: b.category,
          name: b.name,
          value: b.value,
          unit: b.unit,
          reference_min: b.referenceMin,
          reference_max: b.referenceMax,
          tested_at: b.testedAt ?? scannedAt,
        }));
        const { error: bioError } = await supabase.from("biomarker_logs").insert(bioRows);
        if (bioError) throw new Error(bioError.message);
        await queryClient.invalidateQueries({ queryKey: ["biomarker_logs"] });

        const abnormalLabels = scanResult.biomarkers
          .filter((b) => b.value < b.referenceMin || b.value > b.referenceMax)
          .map((b) => BIOMARKER_LABELS[b.name] ?? b.name);
        if (abnormalLabels.length > 0) {
          await notifyAbnormalValues(abnormalLabels);
        }
        await scheduleBloodTestReminder();
        triggerBackgroundCoaching(user.id, scanResult.biomarkers, profile ?? undefined).catch(() => {});
        triggerCorrelationAnalysis(user.id, scanResult.biomarkers, profile ?? undefined).catch(() => {});
        triggerBioAgeCalculation(user.id).catch(() => {});
      }

      if (isPremium) {
        navigation.replace("Tabs", { screen: "Dashboard" });
      } else {
        navigation.replace("Upgrade", { scanSummary: buildScanSummary() });
      }
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : t("results.couldNotSave"));
    } finally {
      setIsSaving(false);
    }
  }

  const date = new Date(scannedAt).toLocaleDateString(i18n.language, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const docTypeLabel = DOCUMENT_TYPE_LABELS[scanResult.documentType] ?? t("home.healthDocument");

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      <OfflineBanner />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>

        {/* Top bar */}
        <View
          className="flex-row items-center justify-between px-4"
          style={{ paddingTop: 12, paddingBottom: 14 }}
        >
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={{
              width: 40, height: 40, borderRadius: 999,
              backgroundColor: "#16171f",
              borderWidth: 0.5, borderColor: "#1e2028",
              alignItems: "center", justifyContent: "center",
            }}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              <Path d="M15 5l-7 7 7 7" stroke="#f4f5f8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </TouchableOpacity>
          <Text className="text-bio-text font-semibold" style={{ fontSize: 15 }}>{t("results.title")}</Text>
          {isBloodTestType ? (
            <TouchableOpacity
              onPress={handleShare}
              disabled={isSharing}
              style={{
                width: 40, height: 40, borderRadius: 999,
                backgroundColor: "#16171f",
                borderWidth: 0.5, borderColor: "#1e2028",
                alignItems: "center", justifyContent: "center",
              }}
            >
              {isSharing ? (
                <ActivityIndicator color={typeColor} size="small" />
              ) : (
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                  <Path d="M12 3v12M7 8l5-5 5 5M5 17v2a2 2 0 002 2h10a2 2 0 002-2v-2" stroke="#f4f5f8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              )}
            </TouchableOpacity>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>

        {/* Meta card */}
        <View className="px-4 mb-4">
          <View
            className="rounded-[18px] p-4"
            style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
          >
            <View className="flex-row justify-between items-start">
              <View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 99,
                      backgroundColor: typeColor,
                    }}
                  />
                  <Text
                    className="font-semibold uppercase"
                    style={{ fontSize: 11, letterSpacing: 1.2, color: typeColor }}
                  >
                    {docTypeLabel}
                  </Text>
                </View>
                <Text
                  className="text-bio-text font-bold"
                  style={{ fontSize: 17 }}
                >
                  {date}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text className="text-bio-muted font-semibold" style={{ fontSize: 11 }}>
                  {t("results.ocrConfidence")}
                </Text>
                <Text
                  className="font-bold mt-0.5"
                  style={{ fontSize: 22, letterSpacing: -0.5, color: typeColor }}
                >
                  {Math.round(scanResult.confidence * 100)}%
                </Text>
              </View>
            </View>

            {personalizedCount > 0 && (
              <>
                <View style={{ height: 0.5, backgroundColor: "#1e2028", marginVertical: 14 }} />
                <View className="flex-row items-center gap-2">
                  <Text style={{ color: typeColor, fontSize: 14 }}>★</Text>
                  <Text className="text-bio-muted" style={{ fontSize: 12, lineHeight: 17 }}>
                    <Text className="text-bio-text font-semibold">{t("results.adapted")}</Text>
                    {" — "}{t("results.intervalsAdjusted", { count: personalizedCount })}
                  </Text>
                </View>
              </>
            )}
          </View>
        </View>

        {/* Health Score */}
        <View className="px-4 mb-5">
          <View
            className="rounded-[18px] p-4"
            style={{
              backgroundColor: "#16171f",
              borderWidth: 0.5,
              borderColor: "#1e2028",
              alignItems: "center",
            }}
          >
            <HealthScoreRing
              score={healthScore}
              optimalCount={optimalCount}
              totalCount={totalCount}
            />
            {abnormalCount > 0 && (
              <View
                style={{
                  marginTop: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  backgroundColor: "rgba(255,93,108,0.08)",
                  borderRadius: 999,
                  borderWidth: 0.5,
                  borderColor: "rgba(255,93,108,0.2)",
                  paddingHorizontal: 12,
                  paddingVertical: 5,
                }}
              >
                <View style={{ width: 6, height: 6, borderRadius: 999, backgroundColor: "#ff5d6c" }} />
                <Text style={{ fontSize: 12, color: "#ff5d6c", fontWeight: "600" }}>
                  {t("results.abnormalValues", { count: abnormalCount })}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* AI summary — shown for all document types if non-empty */}
        {scanResult.aiSummary.length > 0 && (
          <View className="px-4 mb-5">
            <View
              className="rounded-[18px] p-4"
              style={{
                backgroundColor: "#16171f",
                borderWidth: 0.5,
                borderColor: `${typeColor}40`,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 }}>
                <View style={{ width: 5, height: 5, borderRadius: 99, backgroundColor: typeColor }} />
                <Text
                  className="font-semibold uppercase"
                  style={{ fontSize: 11, letterSpacing: 0.6, color: typeColor }}
                >
                  {t("results.aiSummary")}
                </Text>
              </View>
              <Text style={{ color: "#f4f5f8", fontSize: 14, lineHeight: 22 }}>
                {scanResult.aiSummary}
              </Text>
            </View>
          </View>
        )}

        {/* BLOOD TEST MODE: grouped by category with reference bars */}
        {isBloodTestType && Object.entries(grouped).map(([category, biomarkers]) => (
          <View key={category} className="mb-5">
            <View className="flex-row items-center gap-2 px-5 mb-2">
              <CatIcon
                category={category as BiomarkerCategory}
                size={14}
                color="#8a8b91"
              />
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 12, letterSpacing: 0.5 }}
              >
                {CATEGORY_LABELS[category as BiomarkerCategory] ?? category}
              </Text>
              <Text className="text-bio-faint" style={{ fontSize: 12 }}>
                · {biomarkers.length}
              </Text>
            </View>

            <View className="px-4 gap-2">
              {biomarkers.map((b, i) => {
                const inRange = isInRange(b.value, b.referenceMin, b.referenceMax);
                const label = BIOMARKER_LABELS[b.name] ?? b.name;
                const isPersonalized =
                  b.referenceMin !== scanResult.biomarkers.find((sb) => sb.name === b.name)?.referenceMin;
                return (
                  <View
                    key={i}
                    className="rounded-[18px] p-3.5"
                    style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
                  >
                    <View className="flex-row justify-between items-center mb-2.5">
                      <View className="flex-row items-center gap-2 flex-1">
                        <Text
                          className="text-bio-text font-semibold flex-shrink"
                          style={{ fontSize: 14 }}
                          numberOfLines={1}
                        >
                          {label}
                        </Text>
                        {isPersonalized && (
                          <Text style={{ color: typeColor, fontSize: 10, fontWeight: "700" }}>★</Text>
                        )}
                      </View>
                      <BioBadge kind={inRange ? "ok" : "bad"} label={inRange ? t("common.normal") : t("common.abnormal")} />
                    </View>

                    <View className="flex-row items-baseline gap-1.5 mb-2">
                      <Text
                        style={{
                          fontSize: 30, fontWeight: "700", letterSpacing: -1,
                          color: inRange ? "#f4f5f8" : "#ff5d6c", lineHeight: 32,
                        }}
                      >
                        {b.value}
                      </Text>
                      <Text className="text-bio-muted" style={{ fontSize: 13, fontWeight: "500" }}>
                        {b.unit}
                      </Text>
                    </View>

                    <BioRefBar
                      value={b.value}
                      min={b.referenceMin}
                      max={b.referenceMax}
                      inRange={inRange}
                      color={typeColor}
                    />

                    <View className="flex-row justify-between mt-1">
                      <Text style={{ fontSize: 11, color: "#4a4b55" }}>{b.referenceMin}</Text>
                      <Text style={{ fontSize: 11, color: "#4a4b55" }}>
                        Ref. {b.referenceMin}–{b.referenceMax} {b.unit}
                      </Text>
                      <Text style={{ fontSize: 11, color: "#4a4b55" }}>{b.referenceMax}</Text>
                    </View>

                    {!inRange && (
                      <View
                        style={{
                          marginTop: 12,
                          backgroundColor: "rgba(255,93,108,0.06)",
                          borderRadius: 12,
                          borderWidth: 0.5,
                          borderColor: "rgba(255,93,108,0.18)",
                          padding: 12,
                        }}
                      >
                        {isExplaining && !explanations[b.name] ? (
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <ActivityIndicator size="small" color="#ff5d6c" />
                            <Text style={{ color: "#8a8b91", fontSize: 12 }}>{t("results.analysing")}</Text>
                          </View>
                        ) : explanations[b.name] ? (
                          <>
                            <Text style={{ color: "#f4f5f8", fontSize: 13, lineHeight: 19, marginBottom: 6 }}>
                              {explanations[b.name].explanation}
                            </Text>
                            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
                              <Text style={{ color: "#ff5d6c", fontSize: 12, fontWeight: "700", marginTop: 1 }}>→</Text>
                              <Text style={{ color: "#ff8c94", fontSize: 13, fontWeight: "600", lineHeight: 19, flex: 1 }}>
                                {explanations[b.name].action}
                              </Text>
                            </View>
                          </>
                        ) : null}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        ))}

        {/* OTHER DOCUMENT TYPE MODE: grouped metric list */}
        {!isBloodTestType && Object.entries(groupedMetrics).map(([category, metrics]) => (
          <View key={category} className="mb-5">
            {hasMultipleMetricCategories && (
              <View className="flex-row items-center gap-2 px-5 mb-2">
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 99,
                    backgroundColor: typeColor,
                    opacity: 0.7,
                  }}
                />
                <Text
                  className="font-semibold uppercase"
                  style={{ fontSize: 12, letterSpacing: 0.5, color: "#8a8b91" }}
                >
                  {formatCategory(category)}
                </Text>
                <Text className="text-bio-faint" style={{ fontSize: 12 }}>
                  · {metrics.length}
                </Text>
              </View>
            )}

            <View className="px-4 gap-2">
              {metrics.map((m, i) => (
                <MetricCard
                  key={i}
                  metric={m}
                  typeColor={typeColor}
                  isExplaining={isExplaining}
                  explanation={explanations[m.name]}
                />
              ))}
            </View>
          </View>
        ))}

        {/* Medical disclaimer */}
        <View style={{
          marginHorizontal: 16,
          marginBottom: 12,
          backgroundColor: "rgba(245,158,11,0.08)",
          borderWidth: 0.5,
          borderColor: "rgba(245,158,11,0.3)",
          borderRadius: 10,
          padding: 10,
        }}>
          <Text style={{ color: "#F59E0B", fontSize: 11, lineHeight: 16 }}>
            {t("results.medicalDisclaimer")}
          </Text>
        </View>

        {/* Buttons */}
        <View className="px-4 gap-3 pt-2">
          <TouchableOpacity
            onPress={saveResults}
            disabled={isSaving}
            style={{
              height: 56,
              borderRadius: 999,
              backgroundColor: isSaving ? `${typeColor}66` : typeColor,
              alignItems: "center",
              justifyContent: "center",
              shadowColor: typeColor,
              shadowOffset: { width: 0, height: 6 },
              shadowOpacity: isSaving ? 0 : 0.3,
              shadowRadius: 18,
              elevation: isSaving ? 0 : 6,
            }}
          >
            {isSaving ? (
              <ActivityIndicator color="#00211d" />
            ) : (
              <Text style={{ color: "#00211d", fontSize: 16, fontWeight: "600" }}>
                {t("results.save")}
              </Text>
            )}
          </TouchableOpacity>

          {isBloodTestType && (
            <TouchableOpacity
              onPress={handleShare}
              disabled={isSharing}
              style={{
                height: 56,
                borderRadius: 999,
                backgroundColor: "#16171f",
                borderWidth: 0.5,
                borderColor: "#1e2028",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "600" }}>
                {t("results.shareAsPdf")}
              </Text>
            </TouchableOpacity>
          )}

          {saveError && (
            <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center" }}>
              {saveError}
            </Text>
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

function MetricCard({
  metric: m,
  typeColor,
  isExplaining,
  explanation,
}: {
  metric: ExtractedMetric;
  typeColor: string;
  isExplaining: boolean;
  explanation?: BiomarkerExplanation;
}) {
  const { t } = useTranslation();
  const hasRefBar =
    m.valueNumeric !== null &&
    m.referenceMin !== null &&
    m.referenceMax !== null;

  return (
    <View
      style={{
        borderRadius: 18,
        padding: 14,
        backgroundColor: "#16171f",
        borderWidth: 0.5,
        borderColor: "#1e2028",
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <Text
          style={{ fontSize: 14, fontWeight: "600", color: "#f4f5f8", flex: 1, marginRight: 8 }}
          numberOfLines={2}
        >
          {m.displayName || m.name}
        </Text>
        <BioBadge kind={m.isAbnormal ? "bad" : "ok"} label={m.isAbnormal ? t("common.abnormal") : t("common.normal")} />
      </View>

      {/* Numeric value */}
      {m.valueNumeric !== null && (
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginBottom: hasRefBar ? 8 : 4 }}>
          <Text
            style={{
              fontSize: 30,
              fontWeight: "700",
              letterSpacing: -1,
              color: m.isAbnormal ? "#ff5d6c" : "#f4f5f8",
              lineHeight: 32,
            }}
          >
            {m.valueNumeric}
          </Text>
          {m.unit && (
            <Text style={{ fontSize: 13, fontWeight: "500", color: "#8a8b91" }}>
              {m.unit}
            </Text>
          )}
        </View>
      )}

      {/* Text value — qualitative result */}
      {m.valueNumeric === null && m.valueText && (
        <View
          style={{
            backgroundColor: m.isAbnormal ? "rgba(255,93,108,0.08)" : `${typeColor}0d`,
            borderRadius: 10,
            paddingHorizontal: 12,
            paddingVertical: 8,
            marginBottom: 6,
            borderWidth: 0.5,
            borderColor: m.isAbnormal ? "rgba(255,93,108,0.2)" : `${typeColor}26`,
          }}
        >
          <Text
            style={{
              fontSize: 15,
              fontWeight: "600",
              color: m.isAbnormal ? "#ff5d6c" : "#f4f5f8",
              lineHeight: 22,
            }}
          >
            {m.valueText}
          </Text>
        </View>
      )}

      {/* Reference bar for numeric values with reference range */}
      {hasRefBar && (
        <>
          <BioRefBar
            value={m.valueNumeric!}
            min={m.referenceMin!}
            max={m.referenceMax!}
            inRange={!m.isAbnormal}
            color={typeColor}
          />
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
            <Text style={{ fontSize: 11, color: "#4a4b55" }}>{m.referenceMin}</Text>
            <Text style={{ fontSize: 11, color: "#4a4b55" }}>
              Ref. {m.referenceMin}–{m.referenceMax}{m.unit ? ` ${m.unit}` : ""}
            </Text>
            <Text style={{ fontSize: 11, color: "#4a4b55" }}>{m.referenceMax}</Text>
          </View>
        </>
      )}

      {/* Reference text for qualitative values */}
      {m.valueNumeric === null && m.referenceText && (
        <Text style={{ fontSize: 11, color: "#4a4b55", marginTop: 4 }}>
          {t("results.normalFor", { value: m.referenceText })}
        </Text>
      )}

      {/* AI explanation for abnormal values */}
      {m.isAbnormal && (
        <View
          style={{
            marginTop: 12,
            backgroundColor: "rgba(255,93,108,0.06)",
            borderRadius: 12,
            borderWidth: 0.5,
            borderColor: "rgba(255,93,108,0.18)",
            padding: 12,
          }}
        >
          {isExplaining && !explanation ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <ActivityIndicator size="small" color="#ff5d6c" />
              <Text style={{ color: "#8a8b91", fontSize: 12 }}>{t("results.analysing")}</Text>
            </View>
          ) : explanation ? (
            <>
              <Text style={{ color: "#f4f5f8", fontSize: 13, lineHeight: 19, marginBottom: 6 }}>
                {explanation.explanation}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
                <Text style={{ color: "#ff5d6c", fontSize: 12, fontWeight: "700", marginTop: 1 }}>→</Text>
                <Text style={{ color: "#ff8c94", fontSize: 13, fontWeight: "600", lineHeight: 19, flex: 1 }}>
                  {explanation.action}
                </Text>
              </View>
            </>
          ) : null}
        </View>
      )}
    </View>
  );
}
