import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import Svg, { Circle, Path } from "react-native-svg";
import type { TabScreenProps } from "../../App";
import { supabase } from "../services/supabase/client";
import { BIOMARKER_LABELS } from "../constants";
import { useTranslation } from "react-i18next";
import OfflineBanner from "../components/OfflineBanner";
import { usePremium } from "../hooks/usePremium";
import { computeCategoryScores, type CategoryScore } from "../services/healthScores";

function getDocTypeLabels(t: (k: string) => string): Record<string, string> {
  return {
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
}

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

type Props = TabScreenProps<"Home">;

function formatDate(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function todayFormatted(locale: string): string {
  return new Date().toLocaleDateString(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function capitalizeFirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function SmallRing({ score, color, size = 52 }: { score: number; color: string; size?: number }) {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ transform: [{ rotate: "-90deg" }] }}
    >
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke="rgba(255,255,255,0.06)"
        strokeWidth={stroke}
        fill="none"
      />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color}
        strokeWidth={stroke}
        fill="none"
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function CategoryCard({ item }: { item: CategoryScore }) {
  const { t } = useTranslation();
  const scoreColor =
    item.score >= 80 ? item.color : item.score >= 60 ? "#fbbf24" : "#ff5d6c";
  return (
    <View
      style={{
        width: 100,
        backgroundColor: "#16171f",
        borderRadius: 16,
        borderWidth: 0.5,
        borderColor: "#1e2028",
        alignItems: "center",
        paddingVertical: 14,
        paddingHorizontal: 8,
      }}
    >
      <View style={{ position: "relative", width: 52, height: 52, marginBottom: 8 }}>
        <SmallRing score={item.score} color={scoreColor} size={52} />
        <View
          style={{
            position: "absolute",
            inset: 0,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            style={{
              fontSize: 14,
              fontWeight: "700",
              color: "#f4f5f8",
              letterSpacing: -0.4,
            }}
          >
            {item.score}
          </Text>
        </View>
      </View>
      <Text
        style={{
          fontSize: 10,
          fontWeight: "600",
          color: "#4a4b55",
          textAlign: "center",
          letterSpacing: 0.2,
          lineHeight: 14,
        }}
        numberOfLines={2}
      >
        {t(`categories.${item.category}` as never)}
      </Text>
      <Text
        style={{ fontSize: 9, color: "#2e2f38", marginTop: 3 }}
      >
        {t("home.markerCount", { count: item.count })}
      </Text>
    </View>
  );
}

function ScoreRing({ score, size = 88 }: { score: number; size?: number }) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ transform: [{ rotate: "-90deg" }] }}
    >
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke="rgba(255,255,255,0.06)"
        strokeWidth={stroke}
        fill="none"
      />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke="#00E5C7"
        strokeWidth={stroke}
        fill="none"
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export default function HomeScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const DOC_TYPE_LABELS = getDocTypeLabels(t);
  const { data: biomarkerRows, isLoading: isLoadingBio } = useQuery({
    queryKey: ["home_latest_scan"],
    queryFn: async () => {
      const { data } = await supabase
        .from("biomarker_logs")
        .select("tested_at, value, reference_min, reference_max, name, category")
        .order("tested_at", { ascending: false })
        .limit(60);
      return data ?? [];
    },
  });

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

  const { data: totalCount } = useQuery({
    queryKey: ["home_total_count"],
    queryFn: async () => {
      const { count } = await supabase
        .from("biomarker_logs")
        .select("*", { count: "exact", head: true });
      return count ?? 0;
    },
  });

  const { isPremium } = usePremium();

  const { data: bioAge } = useQuery({
    queryKey: ["bio_age"],
    queryFn: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .from("bio_age_estimates")
        .select("biological_age, delta, calculated_at")
        .eq("user_id", user.id)
        .order("calculated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data as { biological_age: number; delta: number; calculated_at: string } | null;
    },
  });

  const { data: recentDocs } = useQuery({
    queryKey: ["home_recent_docs"],
    queryFn: async () => {
      const { data } = await supabase
        .from("health_documents")
        .select("id, document_type, document_date, ai_summary, health_metrics(is_abnormal)")
        .order("document_date", { ascending: false })
        .limit(4);
      return (data ?? []) as {
        id: string;
        document_type: string;
        document_date: string;
        ai_summary: string;
        health_metrics: { is_abnormal: boolean }[];
      }[];
    },
  });

  function handleNewScan() {
    if (!isPremium && (totalCount ?? 0) > 0) {
      navigation.navigate("Upgrade", {});
    } else {
      navigation.navigate("Scanner");
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  const firstName = profile?.full_name?.split(" ")[0] ?? "";

  const latestDate = biomarkerRows?.[0]?.tested_at?.slice(0, 10);

  const latestScanRows = useMemo(() => {
    return latestDate
      ? (biomarkerRows ?? []).filter((r) => r.tested_at.slice(0, 10) === latestDate)
      : [];
  }, [biomarkerRows, latestDate]);

  const { abnormalCount, optimalCount, score } = useMemo(() => {
    const abnormal = latestScanRows.filter(
      (r) => r.value < r.reference_min || r.value > r.reference_max
    ).length;
    const total = latestScanRows.length;
    return {
      abnormalCount: abnormal,
      optimalCount: total - abnormal,
      score: total > 0 ? Math.round(((total - abnormal) / total) * 100) : 0,
    };
  }, [latestScanRows]);

  const latestScanCount = latestScanRows.length;

  const trendRows = useMemo(() => latestScanRows.slice(0, 4), [latestScanRows]);

  const categoryScores = useMemo(() => computeCategoryScores(latestScanRows), [latestScanRows]);

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      <OfflineBanner />
      <ScrollView contentContainerClassName="px-4 pt-4 pb-28">

        {/* Header */}
        <View className="flex-row justify-between items-center mb-5 px-1">
          <View>
            <Text className="text-bio-muted" style={{ fontSize: 13, fontWeight: "500" }}>
              {capitalizeFirst(todayFormatted(i18n.language))}
            </Text>
            <Text
              className="text-bio-text font-bold mt-0.5"
              style={{ fontSize: 26, letterSpacing: -0.6 }}
            >
              {firstName ? t("home.greetingNamed", { name: firstName }) : t("home.greeting")}
            </Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate("Profile")}>
            <View
              className="w-11 h-11 rounded-full items-center justify-center"
              style={{
                backgroundColor: "#00211d",
                borderWidth: 2,
                borderColor: "#00E5C7",
              }}
            >
              <Text className="text-bio-accent font-bold" style={{ fontSize: 17 }}>
                {firstName ? firstName.charAt(0).toUpperCase() : "?"}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Hero card */}
        <View
          className="rounded-[18px] p-5 mb-3 overflow-hidden"
          style={{
            backgroundColor: "#1d1f2a",
            borderWidth: 0.5,
            borderColor: "#252630",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.03,
            shadowRadius: 0,
          }}
        >
          {/* Glow */}
          <View
            className="absolute -top-10 -right-10 w-44 h-44 rounded-full"
            style={{ backgroundColor: "rgba(0,229,199,0.12)" }}
            pointerEvents="none"
          />

          <View className="flex-row justify-between items-start mb-3">
            <View>
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 11, letterSpacing: 1.3 }}
              >
                {t("home.latestMeasurement")}
              </Text>
              <Text className="text-bio-text mt-1" style={{ fontSize: 13 }}>
                {latestDate ? `${formatDate(latestDate, i18n.language)} · ${t("home.biomarkersCount", { count: latestScanCount })}` : t("home.noData")}
              </Text>
            </View>
            {latestDate && (
              <View
                className="flex-row items-center gap-1 rounded-full px-3 py-1"
                style={{
                  backgroundColor: abnormalCount > 0
                    ? "rgba(255,93,108,0.14)"
                    : "rgba(0,229,199,0.13)",
                }}
              >
                <View
                  className="w-1.5 h-1.5 rounded-full"
                  style={{
                    backgroundColor: abnormalCount > 0 ? "#ff5d6c" : "#00E5C7",
                  }}
                />
                <Text
                  className="font-semibold"
                  style={{
                    fontSize: 10.5,
                    color: abnormalCount > 0 ? "#ff5d6c" : "#00E5C7",
                  }}
                >
                  {abnormalCount > 0 ? t("home.abnormalCount", { count: abnormalCount }) : t("home.allNormal")}
                </Text>
              </View>
            )}
          </View>

          {/* Score ring */}
          {isLoadingBio ? (
            <View className="items-center py-4">
              <ActivityIndicator color="#00E5C7" size="small" />
            </View>
          ) : latestDate ? (
            <View className="flex-row items-center gap-5 mt-2">
              <View style={{ position: "relative", width: 88, height: 88 }}>
                <ScoreRing score={score} size={88} />
                <View
                  className="absolute inset-0 items-center justify-center"
                  style={{ transform: [{ rotate: "0deg" }] }}
                >
                  <Text
                    className="text-bio-text font-bold"
                    style={{ fontSize: 22, letterSpacing: -0.8 }}
                  >
                    {score}
                  </Text>
                </View>
              </View>
              <View className="flex-1">
                <Text className="text-bio-muted" style={{ fontSize: 12, fontWeight: "500" }}>
                  {t("home.healthIndex")}
                </Text>
                <View className="flex-row items-baseline gap-1.5 mt-1">
                  <Text
                    className="text-bio-text font-bold"
                    style={{ fontSize: 38, letterSpacing: -1.4, lineHeight: 38 }}
                  >
                    {score}
                  </Text>
                  <Text className="text-bio-muted" style={{ fontSize: 14 }}>/ 100</Text>
                </View>
                <Text
                  className="text-bio-accent font-semibold mt-1"
                  style={{ fontSize: 12 }}
                >
                  {t("home.optimalOf", { optimal: optimalCount, total: latestScanCount })}
                </Text>
              </View>
            </View>
          ) : (
            <Text className="text-bio-muted text-sm mt-2">
              {t("home.uploadFirst")}
            </Text>
          )}
        </View>

        {/* Quick stats */}
        <View className="flex-row gap-2 mb-3">
          {[
            { label: t("common.total"), value: totalCount ?? "—", color: "text-bio-text" },
            { label: t("common.abnormal"), value: latestDate ? abnormalCount : "—", color: "text-bio-danger" },
            { label: t("common.optimal"), value: latestDate ? optimalCount : "—", color: "text-bio-accent" },
          ].map((s) => (
            <View
              key={s.label}
              className="flex-1 rounded-[18px] p-3"
              style={{
                backgroundColor: "#16171f",
                borderWidth: 0.5,
                borderColor: "#1e2028",
              }}
            >
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 11, letterSpacing: 0.4 }}
              >
                {s.label}
              </Text>
              <Text
                className={`${s.color} font-bold mt-1.5`}
                style={{ fontSize: 26, letterSpacing: -0.7, lineHeight: 26 }}
              >
                {s.value}
              </Text>
            </View>
          ))}
        </View>

        {/* Category scores */}
        {categoryScores.length > 0 && (
          <>
            <View className="flex-row justify-between items-center mb-2 px-1">
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 12, letterSpacing: 0.4 }}
              >
                {t("home.healthCategories")}
              </Text>
              <Text style={{ fontSize: 11, color: "#2e2f38" }}>
                {t("home.categoryCount", { count: categoryScores.length })}
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
              style={{ marginBottom: 12 }}
            >
              {categoryScores.map((item) => (
                <CategoryCard key={item.category} item={item} />
              ))}
            </ScrollView>
          </>
        )}

        {/* Bio Age widget */}
        <TouchableOpacity
          onPress={() => navigation.navigate("BioAge")}
          className="rounded-[18px] p-4 mb-3"
          style={{
            backgroundColor: "#16171f",
            borderWidth: 0.5,
            borderColor: bioAge ? (bioAge.delta <= 0 ? "rgba(0,229,199,0.2)" : "rgba(255,93,108,0.2)") : "#1e2028",
          }}
        >
          {bioAge ? (
            <View className="flex-row items-center justify-between">
              <View>
                <Text
                  className="text-bio-muted font-semibold uppercase"
                  style={{ fontSize: 11, letterSpacing: 0.4 }}
                >
                  {t("bioage.title")}
                </Text>
                <View className="flex-row items-baseline gap-1.5 mt-1">
                  <Text
                    className="text-bio-text font-bold"
                    style={{ fontSize: 38, letterSpacing: -1.4, lineHeight: 38 }}
                  >
                    {Math.round(bioAge.biological_age)}
                  </Text>
                  <Text className="text-bio-muted" style={{ fontSize: 14 }}>
                    {t("bioage.years")}
                  </Text>
                </View>
              </View>
              <View className="items-center">
                <View
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor:
                      bioAge.delta <= 0
                        ? "rgba(0,229,199,0.12)"
                        : "rgba(255,93,108,0.12)",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 16,
                      fontWeight: "700",
                      color: bioAge.delta <= 0 ? "#00E5C7" : "#ff5d6c",
                    }}
                  >
                    {bioAge.delta <= 0 ? "−" : "+"}
                    {Math.abs(Math.round(bioAge.delta))} {t("bioage.years")}
                  </Text>
                </View>
                <Text
                  className="text-bio-muted text-center mt-1"
                  style={{ fontSize: 10 }}
                >
                  {bioAge.delta <= 0 ? t("bioage.biologicallyYounger") : t("bioage.biologicallyOlder")}
                </Text>
              </View>
            </View>
          ) : (
            <View className="flex-row items-center justify-between">
              <View className="flex-1 mr-4">
                <Text
                  className="text-bio-muted font-semibold uppercase"
                  style={{ fontSize: 11, letterSpacing: 0.4 }}
                >
                  {t("bioage.title")}
                </Text>
                <Text
                  className="text-bio-text font-semibold mt-1"
                  style={{ fontSize: 14 }}
                >
                  {t("home.calculateBioAge")}
                </Text>
              </View>
              <Text
                style={{ fontSize: 38, color: "#2a2b35", fontWeight: "700", lineHeight: 38 }}
              >
                ?
              </Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Primary CTA */}
        <TouchableOpacity
          className="items-center mb-3"
          style={{
            height: 56,
            borderRadius: 999,
            backgroundColor: "#00E5C7",
            shadowColor: "#00E5C7",
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.3,
            shadowRadius: 18,
            elevation: 6,
            justifyContent: "center",
          }}
          onPress={handleNewScan}
        >
          <Text
            className="font-semibold"
            style={{ color: "#00211d", fontSize: 16, letterSpacing: -0.1 }}
          >
            {t("home.uploadDocument")}
          </Text>
        </TouchableOpacity>

        {/* Trend cards */}
        {trendRows.length > 0 && (
          <>
            <View className="flex-row justify-between items-center mb-2 px-1">
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 12, letterSpacing: 0.4 }}
              >
                {t("home.trends")}
              </Text>
            </View>
            <View className="flex-row flex-wrap gap-2 mb-3">
              {trendRows.map((r, i) => {
                const inRange = r.value >= r.reference_min && r.value <= r.reference_max;
                const label = BIOMARKER_LABELS[r.name] ?? r.name;
                return (
                  <View
                    key={i}
                    className="rounded-[18px] p-3.5"
                    style={{
                      width: "48.5%",
                      backgroundColor: "#16171f",
                      borderWidth: 0.5,
                      borderColor: "#1e2028",
                    }}
                  >
                    <Text
                      className="text-bio-muted font-medium"
                      style={{ fontSize: 12 }}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                    <Text
                      className="font-bold mt-2"
                      style={{
                        fontSize: 22,
                        letterSpacing: -0.5,
                        lineHeight: 22,
                        color: inRange ? "#f4f5f8" : "#ff5d6c",
                      }}
                    >
                      {r.value}
                    </Text>
                    <View
                      className="flex-row items-center gap-1 mt-0.5"
                      style={{ opacity: 0.6 }}
                    >
                      <View
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: inRange ? "#00E5C7" : "#ff5d6c" }}
                      />
                      <Text style={{ fontSize: 10, color: inRange ? "#00E5C7" : "#ff5d6c" }}>
                        {inRange ? t("common.normal") : t("common.abnormal")}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {/* Recent documents */}
        {recentDocs && recentDocs.length > 0 && (
          <>
            <View className="flex-row justify-between items-center mb-2 px-1">
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 12, letterSpacing: 0.4 }}
              >
                {t("home.recentDocuments")}
              </Text>
              <TouchableOpacity onPress={() => navigation.navigate("Dashboard")}>
                <Text className="text-bio-accent font-semibold" style={{ fontSize: 13 }}>
                  {t("home.viewAll")}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={{ gap: 8, marginBottom: 12 }}>
              {recentDocs.map((doc) => {
                const color = DOC_TYPE_COLORS[doc.document_type] ?? "#00E5C7";
                const label = DOC_TYPE_LABELS[doc.document_type] ?? t("home.healthDocument");
                const abnormal = doc.health_metrics.filter((m) => m.is_abnormal).length;
                const total = doc.health_metrics.length;
                const dateStr = new Date(doc.document_date).toLocaleDateString(i18n.language, {
                  month: "short",
                  day: "numeric",
                });
                return (
                  <View
                    key={doc.id}
                    style={{
                      backgroundColor: "#16171f",
                      borderRadius: 16,
                      borderWidth: 0.5,
                      borderColor: "#1e2028",
                      flexDirection: "row",
                      alignItems: "center",
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      gap: 12,
                    }}
                  >
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 10,
                        backgroundColor: `${color}18`,
                        borderWidth: 0.5,
                        borderColor: `${color}40`,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <View style={{ width: 10, height: 10, borderRadius: 99, backgroundColor: color }} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: "600", color: "#f4f5f8" }} numberOfLines={1}>
                        {label}
                      </Text>
                      <Text style={{ fontSize: 11, color: "#4a4b55", marginTop: 1 }}>
                        {dateStr} · {t("home.metricsCount", { count: total })}
                      </Text>
                    </View>
                    {abnormal > 0 ? (
                      <View
                        style={{
                          backgroundColor: "rgba(255,93,108,0.12)",
                          borderRadius: 999,
                          paddingHorizontal: 9,
                          paddingVertical: 4,
                        }}
                      >
                        <Text style={{ fontSize: 11, color: "#ff5d6c", fontWeight: "600" }}>
                          {t("home.abnormalShort", { count: abnormal })}
                        </Text>
                      </View>
                    ) : total > 0 ? (
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 99,
                          backgroundColor: color,
                          opacity: 0.7,
                        }}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          </>
        )}

        {/* AI Coach teaser */}
        <View className="flex-row justify-between items-center mb-2 px-1">
          <Text
            className="text-bio-muted font-semibold uppercase"
            style={{ fontSize: 12, letterSpacing: 0.4 }}
          >
            AI Coach
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate("Coaching")}>
            <Text className="text-bio-accent font-semibold" style={{ fontSize: 13 }}>
              {t("home.viewAll")}
            </Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          className="rounded-[18px] p-4 mb-4"
          style={{
            backgroundColor: "#16171f",
            borderWidth: 0.5,
            borderColor: "#1e2028",
          }}
          onPress={() => navigation.navigate("Coaching")}
        >
          <View className="flex-row gap-3">
            <View
              className="w-10 h-10 rounded-xl items-center justify-center flex-shrink-0"
              style={{ backgroundColor: "#00211d" }}
            >
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3z"
                  fill="#00E5C7"
                />
              </Svg>
            </View>
            <View className="flex-1">
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 11, letterSpacing: 0.6 }}
              >
                {t("home.personalRecommendation")}
              </Text>
              <Text
                className="text-bio-text font-semibold mt-1"
                style={{ fontSize: 15, lineHeight: 21 }}
              >
                {t("home.aiCoachTeaser")}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Secondary nav */}
        <View className="flex-row gap-2 mb-3">
          <TouchableOpacity
            className="flex-1 rounded-[18px] py-4 items-center"
            style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            onPress={() => navigation.navigate("Dashboard")}
          >
            <Text className="text-bio-text font-semibold" style={{ fontSize: 14 }}>
              Dashboard
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            className="flex-1 rounded-[18px] py-4 items-center"
            style={{ backgroundColor: "#16171f", borderWidth: 1, borderColor: "#00E5C7" }}
            onPress={() => navigation.navigate("Coaching")}
          >
            <Text className="text-bio-accent font-semibold" style={{ fontSize: 14 }}>
              AI Coaching
            </Text>
          </TouchableOpacity>
        </View>

        <View className="flex-row gap-2 mb-3">
          <TouchableOpacity
            className="flex-1 rounded-[18px] py-3.5 items-center"
            style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            onPress={() => navigation.navigate("Compare")}
          >
            <Text className="text-bio-muted font-semibold" style={{ fontSize: 13 }}>
              {t("dashboard.compare")}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            className="flex-1 rounded-[18px] py-3.5 items-center"
            style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            onPress={() => navigation.navigate("Activity")}
          >
            <Text className="text-bio-muted font-semibold" style={{ fontSize: 13 }}>
              {t("dashboard.logActivity")}
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          className="rounded-[18px] py-3.5 items-center mb-6"
          style={{
            backgroundColor: "rgba(0,229,199,0.07)",
            borderWidth: 0.5,
            borderColor: "rgba(0,229,199,0.3)",
          }}
          onPress={() => navigation.navigate("BodyMap")}
        >
          <Text style={{ color: "#00E5C7", fontSize: 13, fontWeight: "600" }}>
            {t("organs.bodyMap")}
          </Text>
        </TouchableOpacity>

        {/* Logout */}
        <TouchableOpacity className="items-center" onPress={handleLogout}>
          <Text className="text-bio-faint" style={{ fontSize: 12 }}>{t("home.logout")}</Text>
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  );
}
