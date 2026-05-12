import { useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import Svg, { Path } from "react-native-svg";
import type { TabScreenProps } from "../../App";
import { supabase } from "../services/supabase/client";
import { BIOMARKER_LABELS } from "../constants";
import { useTranslation } from "react-i18next";
import { getPersonalizedRange } from "../services/referenceRanges";
import CatIcon from "../components/CatIcon";
import BioBadge from "../components/BioBadge";
import type { BiomarkerCategory } from "../types";
import OfflineBanner from "../components/OfflineBanner";
import { usePremium } from "../hooks/usePremium";

type Props = TabScreenProps<"Dashboard">;
type DashView = "biomarkers" | "documents";

type BiomarkerRow = {
  id: string;
  category: BiomarkerCategory;
  name: string;
  value: number;
  unit: string;
  reference_min: number;
  reference_max: number;
  tested_at: string;
};

type HealthDocRow = {
  id: string;
  document_type: string;
  document_date: string;
  ai_summary: string;
  confidence: number;
  health_metrics: { is_abnormal: boolean }[];
};

const PAGE_SIZE = 60;
type Period = "30" | "90" | "180" | "all";

const DOC_TYPE_COLORS: Record<string, string> = {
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

async function fetchBiomarkersPage(
  offset: number,
  category: BiomarkerCategory | null,
  period: Period
): Promise<BiomarkerRow[]> {
  let query = supabase
    .from("biomarker_logs")
    .select("id, category, name, value, unit, reference_min, reference_max, tested_at")
    .order("tested_at", { ascending: false })
    .range(offset, offset + PAGE_SIZE - 1);
  if (category) query = query.eq("category", category);
  if (period !== "all") {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - parseInt(period));
    query = query.gte("tested_at", cutoff.toISOString().slice(0, 10));
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

function groupByDate<T>(rows: T[], dateKey: keyof T): Record<string, T[]> {
  return rows.reduce<Record<string, T[]>>((acc, row) => {
    const raw = String(row[dateKey] ?? "");
    const date = raw.slice(0, 10);
    if (!acc[date]) acc[date] = [];
    acc[date].push(row);
    return acc;
  }, {});
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("sv-SE", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function isInRange(value: number, min: number, max: number): boolean {
  return value >= min && value <= max;
}

export default function DashboardScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [activeView, setActiveView] = useState<DashView>("biomarkers");
  const [activeCategory, setActiveCategory] = useState<BiomarkerCategory | null>(
    (route.params as { initialCategory?: BiomarkerCategory } | undefined)?.initialCategory ?? null
  );
  const [activePeriod, setActivePeriod] = useState<Period>("all");
  const { isPremium } = usePremium();

  const CATEGORY_LABELS: Record<BiomarkerCategory, string> = {
    iron: t("categories.iron"),
    vitamins: t("categories.vitamins"),
    hormones: t("categories.hormones"),
    inflammation: t("categories.inflammation"),
    metabolic: t("categories.metabolic"),
    cardiovascular: t("categories.cardiovascular"),
  };

  const PERIOD_LABELS: Record<Period, string> = {
    "30": "30d",
    "90": t("dashboard.period90"),
    "180": t("dashboard.period180"),
    "all": t("dashboard.all"),
  };

  const DOC_TYPE_LABELS: Record<string, string> = {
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

  const profileSex = (profile?.biological_sex ?? null) as "male" | "female" | "other" | null;

  function effectiveRange(b: BiomarkerRow): { min: number; max: number } {
    if (profileSex && profileSex !== "other") {
      const personalized = getPersonalizedRange(b.name, b.unit, profileSex);
      if (personalized) return personalized;
    }
    return { min: b.reference_min, max: b.reference_max };
  }

  // --- Biomarker query (existing) ---
  const {
    data: bioData,
    isLoading: isLoadingBio,
    error: bioError,
    refetch: refetchBio,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["biomarker_logs", activeCategory, activePeriod],
    queryFn: ({ pageParam }) => fetchBiomarkersPage(pageParam, activeCategory, activePeriod),
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === PAGE_SIZE ? allPages.flat().length : undefined,
    initialPageParam: 0,
  });

  // --- Health documents query (new) ---
  const {
    data: docsData,
    isLoading: isLoadingDocs,
    error: docsError,
    refetch: refetchDocs,
  } = useQuery({
    queryKey: ["health_documents", activePeriod],
    queryFn: async () => {
      let query = supabase
        .from("health_documents")
        .select("id, document_type, document_date, ai_summary, confidence, health_metrics(is_abnormal)")
        .order("document_date", { ascending: false })
        .limit(100);

      if (activePeriod !== "all") {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - parseInt(activePeriod));
        query = query.gte("document_date", cutoff.toISOString());
      }

      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data ?? []) as HealthDocRow[];
    },
    enabled: activeView === "documents",
  });

  async function handleDeleteScan(date: string) {
    Alert.alert(
      t("dashboard.deleteReading"),
      t("dashboard.deleteReadingMessage", { date: formatDate(date) }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            const nextDay = new Date(date);
            nextDay.setDate(nextDay.getDate() + 1);
            const { error } = await supabase
              .from("biomarker_logs")
              .delete()
              .eq("user_id", user.id)
              .gte("tested_at", date)
              .lt("tested_at", nextDay.toISOString().slice(0, 10));
            if (!error) {
              await queryClient.invalidateQueries({ queryKey: ["biomarker_logs"] });
              await queryClient.invalidateQueries({ queryKey: ["home_latest_scan"] });
              await queryClient.invalidateQueries({ queryKey: ["home_total_count"] });
            }
          },
        },
      ]
    );
  }

  async function handleDeleteDocument(doc: HealthDocRow) {
    Alert.alert(
      t("dashboard.deleteDocument"),
      t("dashboard.deleteDocumentMessage"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            const { error } = await supabase
              .from("health_documents")
              .delete()
              .eq("id", doc.id)
              .eq("user_id", user.id);
            if (!error) {
              await queryClient.invalidateQueries({ queryKey: ["health_documents"] });
              await queryClient.invalidateQueries({ queryKey: ["home_recent_docs"] });
            }
          },
        },
      ]
    );
  }

  const allBioRows = bioData?.pages.flat() ?? [];
  const groupedBio = groupByDate(allBioRows, "tested_at");
  const bioDates = Object.keys(groupedBio);

  const allDocs = docsData ?? [];
  const groupedDocs = groupByDate(allDocs, "document_date");
  const docDates = Object.keys(groupedDocs);

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      <OfflineBanner />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>

        {/* Header */}
        <View className="px-5 pt-4 pb-5 flex-row justify-between items-center">
          <View>
            <Text className="text-bio-muted" style={{ fontSize: 13 }}>{t("dashboard.overviewSubtitle")}</Text>
            <Text
              className="text-bio-text font-bold mt-0.5"
              style={{ fontSize: 28, letterSpacing: -0.7 }}
            >
              {t("dashboard.myValues")}
            </Text>
          </View>
          <View className="flex-row items-center gap-4">
            <TouchableOpacity
              onPress={() => navigation.navigate("Compare")}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: "rgba(0,229,199,0.10)",
                borderWidth: 0.5,
                borderColor: "#00E5C7",
              }}
            >
              <Text style={{ color: "#00E5C7", fontSize: 12, fontWeight: "600" }}>{t("dashboard.compare")}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.navigate("Profile")}>
              <Text className="text-bio-accent font-semibold" style={{ fontSize: 13 }}>{t("profile.title")}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Action buttons */}
        <View className="flex-row gap-3 px-4 mb-3">
          <TouchableOpacity
            style={{
              flex: 1, height: 48, borderRadius: 999,
              backgroundColor: "#00E5C7",
              alignItems: "center", justifyContent: "center",
              shadowColor: "#00E5C7", shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.25, shadowRadius: 12, elevation: 4,
            }}
            onPress={() => isPremium ? navigation.navigate("Scanner") : navigation.navigate("Upgrade", {})}
          >
            <Text style={{ color: "#00211d", fontSize: 14, fontWeight: "600" }}>{t("dashboard.uploadButton")}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={{
              flex: 1, height: 48, borderRadius: 999,
              backgroundColor: "#16171f",
              borderWidth: 1, borderColor: "#00E5C7",
              alignItems: "center", justifyContent: "center",
            }}
            onPress={() => navigation.navigate("Coaching")}
          >
            <Text style={{ color: "#00E5C7", fontSize: 14, fontWeight: "600" }}>{t("dashboard.aiCoaching")}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={{
            marginHorizontal: 16, height: 44, borderRadius: 999,
            backgroundColor: "#16171f",
            borderWidth: 0.5, borderColor: "#1e2028",
            alignItems: "center", justifyContent: "center",
            marginBottom: 20,
          }}
          onPress={() => navigation.navigate("Activity")}
        >
          <Text style={{ color: "#8a8b91", fontSize: 13, fontWeight: "600" }}>{t("dashboard.logActivity")}</Text>
        </TouchableOpacity>

        {/* View toggle */}
        <View className="px-4 mb-4">
          <View
            style={{
              flexDirection: "row",
              padding: 3,
              borderRadius: 999,
              backgroundColor: "rgba(255,255,255,0.05)",
              borderWidth: 0.5,
              borderColor: "#1e2028",
            }}
          >
            {([
              { key: "biomarkers", label: t("dashboard.biomarkers") },
              { key: "documents", label: t("dashboard.allDocuments") },
            ] as { key: DashView; label: string }[]).map((v) => (
              <TouchableOpacity
                key={v.key}
                onPress={() => setActiveView(v.key)}
                style={{
                  flex: 1,
                  paddingVertical: 9,
                  borderRadius: 999,
                  alignItems: "center",
                  backgroundColor: activeView === v.key ? "#1d1f2a" : "transparent",
                  borderWidth: activeView === v.key ? 0.5 : 0,
                  borderColor: "#252630",
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: activeView === v.key ? "#f4f5f8" : "#8a8b91",
                  }}
                >
                  {v.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Period segmented control */}
        <View className="px-4 mb-3">
          <View
            style={{
              flexDirection: "row",
              padding: 3,
              borderRadius: 999,
              backgroundColor: "rgba(255,255,255,0.05)",
              borderWidth: 0.5,
              borderColor: "#1e2028",
            }}
          >
            {(["30", "90", "180", "all"] as Period[]).map((p) => (
              <TouchableOpacity
                key={p}
                onPress={() => setActivePeriod(p)}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 999,
                  alignItems: "center",
                  backgroundColor: activePeriod === p ? "#1d1f2a" : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: activePeriod === p ? "#f4f5f8" : "#8a8b91",
                  }}
                >
                  {PERIOD_LABELS[p]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* ================================================================ */}
        {/* BLODVÄRDEN VIEW                                                  */}
        {/* ================================================================ */}
        {activeView === "biomarkers" && (
          <>
            {/* Category chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="mb-5"
              contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}
            >
              {([["all", t("common.all")], ...Object.entries(CATEGORY_LABELS)] as [string, string][]).map(
                ([key, label]) => {
                  const isActive = key === "all" ? activeCategory === null : activeCategory === key;
                  return (
                    <TouchableOpacity
                      key={key}
                      onPress={() =>
                        setActiveCategory(
                          key === "all" ? null : (activeCategory === key ? null : (key as BiomarkerCategory))
                        )
                      }
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor: isActive ? "#f4f5f8" : "transparent",
                        borderWidth: 0.5,
                        borderColor: isActive ? "transparent" : "#1e2028",
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "600",
                          color: isActive ? "#0a0a0f" : "#8a8b91",
                        }}
                      >
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                }
              )}
            </ScrollView>

            {isLoadingBio && (
              <View className="items-center mt-12">
                <ActivityIndicator size="large" color="#00E5C7" />
                <Text className="text-bio-muted mt-3" style={{ fontSize: 13 }}>{t("dashboard.fetchingResults")}</Text>
              </View>
            )}

            {bioError && (
              <View className="items-center mt-12">
                <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center", marginBottom: 16 }}>
                  {t("dashboard.couldNotFetchData")}
                </Text>
                <TouchableOpacity onPress={() => refetchBio()}>
                  <Text className="text-bio-accent" style={{ fontSize: 13 }}>{t("common.retry")}</Text>
                </TouchableOpacity>
              </View>
            )}

            {!isLoadingBio && !bioError && bioDates.length === 0 && (
              <View className="items-center mt-16 px-8">
                <Text className="text-bio-text font-semibold text-lg mb-2 text-center">
                  {activeCategory || activePeriod !== "all"
                    ? t("results.noResults")
                    : t("dashboard.noBloodTests")}
                </Text>
                <Text className="text-bio-muted text-sm text-center" style={{ lineHeight: 20 }}>
                  {activeCategory || activePeriod !== "all"
                    ? t("dashboard.tryAnotherFilter")
                    : t("dashboard.uploadFirst")}
                </Text>
              </View>
            )}

            {bioDates.map((date) => {
              const rows = groupedBio[date] as BiomarkerRow[];
              const abnormal = rows.filter((r) => {
                const { min, max } = effectiveRange(r);
                return !isInRange(r.value, min, max);
              });
              const byCategory = rows.reduce<Record<string, BiomarkerRow[]>>((acc, r) => {
                const key = r.category ?? "metabolic";
                if (!acc[key]) acc[key] = [];
                acc[key].push(r);
                return acc;
              }, {});

              return (
                <View key={date} className="mb-8 px-4">
                  <View className="flex-row justify-between items-center mb-3">
                    <View>
                      <Text className="text-bio-text font-bold" style={{ fontSize: 14 }}>
                        {formatDate(date)}
                      </Text>
                      <Text className="text-bio-muted" style={{ fontSize: 11, marginTop: 1 }}>
                        {rows.length} {t("dashboard.markers")}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-2">
                      {abnormal.length > 0 && (
                        <BioBadge kind="bad" label={`${abnormal.length} ${t("common.abnormal").toLowerCase()}`} />
                      )}
                      <TouchableOpacity
                        onPress={() => handleDeleteScan(date)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        style={{
                          width: 30, height: 30, borderRadius: 8,
                          alignItems: "center", justifyContent: "center",
                        }}
                      >
                        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                          <Path
                            d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"
                            stroke="#4a4b55"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                          />
                        </Svg>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {Object.entries(byCategory).map(([category, biomarkers]) => (
                    <View key={category} className="mb-3">
                      <Text
                        className="text-bio-muted font-semibold uppercase mb-2"
                        style={{ fontSize: 11, letterSpacing: 0.5 }}
                      >
                        {CATEGORY_LABELS[category as BiomarkerCategory] ?? category}
                      </Text>
                      <View
                        className="rounded-[18px] overflow-hidden"
                        style={{
                          backgroundColor: "#16171f",
                          borderWidth: 0.5,
                          borderColor: "#1e2028",
                        }}
                      >
                        {biomarkers.map((b, i) => {
                          const { min: eMin, max: eMax } = effectiveRange(b);
                          const ok = isInRange(b.value, eMin, eMax);
                          const label = BIOMARKER_LABELS[b.name] ?? b.name;
                          return (
                            <TouchableOpacity
                              key={b.id}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 12,
                                paddingHorizontal: 16,
                                paddingVertical: 14,
                                borderBottomWidth: i < biomarkers.length - 1 ? 0.5 : 0,
                                borderBottomColor: "#1e2028",
                              }}
                              onPress={() =>
                                isPremium
                                  ? navigation.navigate("Trend", {
                                      name: b.name,
                                      label,
                                      unit: b.unit,
                                      referenceMin: eMin,
                                      referenceMax: eMax,
                                    })
                                  : navigation.navigate("Upgrade", {})
                              }
                            >
                              <View
                                style={{
                                  width: 30, height: 30, borderRadius: 8,
                                  backgroundColor: "rgba(255,255,255,0.04)",
                                  alignItems: "center", justifyContent: "center",
                                }}
                              >
                                <CatIcon category={b.category} size={14} color="#8a8b91" />
                              </View>

                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text
                                  className="text-bio-text font-semibold"
                                  style={{ fontSize: 14 }}
                                  numberOfLines={1}
                                >
                                  {label}
                                </Text>
                                <Text style={{ fontSize: 11, color: "#4a4b55", marginTop: 1 }}>
                                  Ref {eMin}–{eMax} {b.unit}
                                </Text>
                              </View>

                              <View style={{ alignItems: "flex-end", minWidth: 56 }}>
                                <Text
                                  style={{
                                    fontSize: 16,
                                    fontWeight: "700",
                                    letterSpacing: -0.3,
                                    color: ok ? "#f4f5f8" : "#ff5d6c",
                                    lineHeight: 18,
                                  }}
                                >
                                  {b.value}
                                </Text>
                                <Text style={{ fontSize: 10, color: "#4a4b55", marginTop: 2 }}>
                                  {b.unit}
                                </Text>
                              </View>

                              <Svg width={8} height={14} viewBox="0 0 8 14">
                                <Path d="M1 1l6 6-6 6" stroke="#4a4b55" strokeWidth="1.5" fill="none" strokeLinecap="round" />
                              </Svg>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                </View>
              );
            })}

            {hasNextPage && (
              <View className="px-4">
                <TouchableOpacity
                  style={{
                    borderWidth: 0.5, borderColor: "#1e2028",
                    borderRadius: 999, height: 48,
                    alignItems: "center", justifyContent: "center",
                    marginBottom: 16,
                  }}
                  onPress={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                >
                  {isFetchingNextPage ? (
                    <ActivityIndicator color="#00E5C7" size="small" />
                  ) : (
                    <Text style={{ color: "#8a8b91", fontSize: 13 }}>{t("dashboard.loadMore")}</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </>
        )}

        {/* ================================================================ */}
        {/* ALLA DOKUMENT VIEW                                               */}
        {/* ================================================================ */}
        {activeView === "documents" && (
          <>
            {isLoadingDocs && (
              <View className="items-center mt-12">
                <ActivityIndicator size="large" color="#00E5C7" />
                <Text className="text-bio-muted mt-3" style={{ fontSize: 13 }}>{t("dashboard.fetchingDocuments")}</Text>
              </View>
            )}

            {docsError && (
              <View className="items-center mt-12">
                <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center", marginBottom: 16 }}>
                  {t("dashboard.couldNotFetchDocs")}
                </Text>
                <TouchableOpacity onPress={() => refetchDocs()}>
                  <Text className="text-bio-accent" style={{ fontSize: 13 }}>{t("common.retry")}</Text>
                </TouchableOpacity>
              </View>
            )}

            {!isLoadingDocs && !docsError && docDates.length === 0 && (
              <View className="items-center mt-16 px-8">
                <Text className="text-bio-text font-semibold text-lg mb-2 text-center">
                  {activePeriod !== "all" ? t("dashboard.noDocumentsFiltered") : t("dashboard.noDocuments")}
                </Text>
                <Text className="text-bio-muted text-sm text-center" style={{ lineHeight: 20 }}>
                  {activePeriod !== "all"
                    ? t("dashboard.tryAnotherFilter")
                    : t("dashboard.uploadFirst")}
                </Text>
              </View>
            )}

            {docDates.map((date) => {
              const docs = groupedDocs[date];
              return (
                <View key={date} className="mb-6 px-4">
                  {/* Date header */}
                  <View style={{ marginBottom: 10 }}>
                    <Text className="text-bio-text font-bold" style={{ fontSize: 14 }}>
                      {formatDate(date)}
                    </Text>
                    <Text className="text-bio-muted" style={{ fontSize: 11, marginTop: 1 }}>
                      {docs.length} {t("dashboard.title").toLowerCase()}
                    </Text>
                  </View>

                  {/* Document cards */}
                  <View style={{ gap: 10 }}>
                    {docs.map((doc) => {
                      const typeColor = DOC_TYPE_COLORS[doc.document_type] ?? "#00E5C7";
                      const typeLabel = DOC_TYPE_LABELS[doc.document_type] ?? t("documentTypes.other");
                      const totalMetrics = doc.health_metrics.length;
                      const abnormalMetrics = doc.health_metrics.filter((m) => m.is_abnormal).length;
                      const summary = doc.ai_summary?.trim() ?? "";

                      return (
                        <View
                          key={doc.id}
                          style={{
                            backgroundColor: "#16171f",
                            borderRadius: 18,
                            borderWidth: 0.5,
                            borderColor: "#1e2028",
                            overflow: "hidden",
                          }}
                        >
                          {/* Colored top strip */}
                          <View
                            style={{
                              height: 3,
                              backgroundColor: typeColor,
                              opacity: 0.7,
                            }}
                          />

                          <View style={{ padding: 14 }}>
                            {/* Type + delete row */}
                            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                              <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                                <View
                                  style={{
                                    width: 8,
                                    height: 8,
                                    borderRadius: 99,
                                    backgroundColor: typeColor,
                                  }}
                                />
                                <Text
                                  style={{
                                    fontSize: 12,
                                    fontWeight: "700",
                                    letterSpacing: 0.4,
                                    color: typeColor,
                                    textTransform: "uppercase",
                                  }}
                                >
                                  {typeLabel}
                                </Text>
                              </View>
                              <TouchableOpacity
                                onPress={() => handleDeleteDocument(doc)}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                style={{
                                  width: 28, height: 28, borderRadius: 8,
                                  alignItems: "center", justifyContent: "center",
                                }}
                              >
                                <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
                                  <Path
                                    d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"
                                    stroke="#4a4b55"
                                    strokeWidth="1.6"
                                    strokeLinecap="round"
                                  />
                                </Svg>
                              </TouchableOpacity>
                            </View>

                            {/* Metric counts */}
                            <View style={{ flexDirection: "row", gap: 8, marginBottom: summary ? 10 : 0 }}>
                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 5,
                                  backgroundColor: "rgba(255,255,255,0.04)",
                                  borderRadius: 999,
                                  paddingHorizontal: 10,
                                  paddingVertical: 5,
                                }}
                              >
                                <Text style={{ fontSize: 12, color: "#8a8b91", fontWeight: "500" }}>
                                  {totalMetrics} {t("dashboard.measurements")}
                                </Text>
                              </View>
                              {abnormalMetrics > 0 && (
                                <BioBadge kind="bad" label={`${abnormalMetrics} ${t("common.abnormal").toLowerCase()}`} />
                              )}
                              {abnormalMetrics === 0 && totalMetrics > 0 && (
                                <View
                                  style={{
                                    flexDirection: "row",
                                    alignItems: "center",
                                    gap: 4,
                                    backgroundColor: `${typeColor}14`,
                                    borderRadius: 999,
                                    paddingHorizontal: 10,
                                    paddingVertical: 5,
                                  }}
                                >
                                  <View style={{ width: 5, height: 5, borderRadius: 99, backgroundColor: typeColor }} />
                                  <Text style={{ fontSize: 11, color: typeColor, fontWeight: "600" }}>
                                    {t("dashboard.allNormal")}
                                  </Text>
                                </View>
                              )}
                            </View>

                            {/* AI summary */}
                            {summary.length > 0 && (
                              <Text
                                style={{
                                  fontSize: 13,
                                  color: "#8a8b91",
                                  lineHeight: 19,
                                }}
                                numberOfLines={3}
                              >
                                {summary}
                              </Text>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}
