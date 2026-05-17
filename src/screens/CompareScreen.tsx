import { useState, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Svg, { Path } from "react-native-svg";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { supabase } from "../services/supabase/client";
import { BIOMARKER_LABELS } from "../constants";
import { getPersonalizedRange } from "../services/referenceRanges";
import type { BiomarkerCategory } from "../types";
import { useTranslation } from "react-i18next";
import OfflineBanner from "../components/OfflineBanner";

type Props = NativeStackScreenProps<RootStackParamList, "Compare">;


type BioRow = {
  name: string;
  value: number;
  unit: string;
  reference_min: number;
  reference_max: number;
  category: BiomarkerCategory;
};

type DeltaRow = {
  name: string;
  unit: string;
  category: BiomarkerCategory;
  before: number;
  after: number;
  refMin: number;
  refMax: number;
  delta: number;
  deltaPct: number;
  wasInRange: boolean;
  isInRange: boolean;
  rangeChange: "normalized" | "deviated" | null;
  improved: boolean;
};

function distanceToRange(value: number, min: number, max: number): number {
  if (value < min) return min - value;
  if (value > max) return value - max;
  return 0;
}

function computeDeltas(
  beforeRows: BioRow[],
  afterRows: BioRow[],
  sex?: "male" | "female" | "other"
): DeltaRow[] {
  const afterMap = new Map(afterRows.map((r) => [r.name, r]));
  const results: DeltaRow[] = [];

  for (const b of beforeRows) {
    const a = afterMap.get(b.name);
    if (!a) continue;

    const personalizedB = sex && sex !== "other"
      ? getPersonalizedRange(b.name, b.unit, sex)
      : null;
    const personalizedA = sex && sex !== "other"
      ? getPersonalizedRange(a.name, a.unit, sex)
      : null;

    const refMinB = personalizedB?.min ?? b.reference_min;
    const refMaxB = personalizedB?.max ?? b.reference_max;
    const refMinA = personalizedA?.min ?? a.reference_min;
    const refMaxA = personalizedA?.max ?? a.reference_max;

    const wasInRange = b.value >= refMinB && b.value <= refMaxB;
    const isInRange = a.value >= refMinA && a.value <= refMaxA;

    const delta = a.value - b.value;
    const deltaPct = b.value !== 0 ? (delta / b.value) * 100 : 0;

    const rangeChange: DeltaRow["rangeChange"] =
      !wasInRange && isInRange ? "normalized"
      : wasInRange && !isInRange ? "deviated"
      : null;

    const distBefore = distanceToRange(b.value, refMinB, refMaxB);
    const distAfter = distanceToRange(a.value, refMinA, refMaxA);
    const improved = isInRange || (!wasInRange && distAfter < distBefore);

    results.push({
      name: b.name,
      unit: b.unit,
      category: b.category,
      before: b.value,
      after: a.value,
      refMin: refMinA,
      refMax: refMaxA,
      delta,
      deltaPct,
      wasInRange,
      isInRange,
      rangeChange,
      improved,
    });
  }

  return results;
}

export default function CompareScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const [dateA, setDateA] = useState<string | null>(null);
  const [dateB, setDateB] = useState<string | null>(null);
  const [sex, setSex] = useState<"male" | "female" | "other" | undefined>(undefined);

  const CATEGORY_LABELS: Record<BiomarkerCategory, string> = {
    iron: t("categories.iron"),
    vitamins: t("categories.vitamins"),
    hormones: t("categories.hormones"),
    inflammation: t("categories.inflammation"),
    metabolic: t("categories.metabolic"),
    cardiovascular: t("categories.cardiovascular"),
  };

  // Load user profile for personalized ranges
  useQuery({
    queryKey: ["user_profile"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .from("user_profiles")
        .select("biological_sex")
        .eq("id", user.id)
        .maybeSingle();
      if (data?.biological_sex) {
        setSex(data.biological_sex as "male" | "female" | "other");
      }
      return data;
    },
  });

  // Load all available scan dates
  const { data: availableDates = [], isLoading: loadingDates } = useQuery({
    queryKey: ["compare_dates"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      const { data } = await supabase
        .from("biomarker_logs")
        .select("tested_at")
        .eq("user_id", user.id)
        .order("tested_at", { ascending: false });

      const unique = Array.from(
        new Set((data ?? []).map((r) => r.tested_at.slice(0, 10)))
      );
      // Pre-select: latest as dateB, oldest as dateA
      if (unique.length >= 2) {
        setDateB(unique[0]);
        setDateA(unique[unique.length - 1]);
      }
      return unique;
    },
  });

  // Fetch biomarkers for dateA
  const { data: beforeRows = [], isFetching: fetchingA } = useQuery({
    queryKey: ["compare", dateA],
    enabled: !!dateA,
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !dateA) return [];
      const { data } = await supabase
        .from("biomarker_logs")
        .select("name, value, unit, reference_min, reference_max, category")
        .eq("user_id", user.id)
        .gte("tested_at", `${dateA}T00:00:00`)
        .lt("tested_at", `${dateA}T23:59:59`);
      return (data ?? []) as BioRow[];
    },
  });

  // Fetch biomarkers for dateB
  const { data: afterRows = [], isFetching: fetchingB } = useQuery({
    queryKey: ["compare", dateB],
    enabled: !!dateB,
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !dateB) return [];
      const { data } = await supabase
        .from("biomarker_logs")
        .select("name, value, unit, reference_min, reference_max, category")
        .eq("user_id", user.id)
        .gte("tested_at", `${dateB}T00:00:00`)
        .lt("tested_at", `${dateB}T23:59:59`);
      return (data ?? []) as BioRow[];
    },
  });

  const isFetching = fetchingA || fetchingB;

  const deltas = useMemo(
    () => computeDeltas(beforeRows, afterRows, sex),
    [beforeRows, afterRows, sex]
  );

  const grouped = useMemo(() => {
    return deltas.reduce<Record<string, DeltaRow[]>>((acc, d) => {
      const key = d.category ?? "metabolic";
      if (!acc[key]) acc[key] = [];
      acc[key].push(d);
      return acc;
    }, {});
  }, [deltas]);

  const improvedCount = deltas.filter((d) => d.improved && d.delta !== 0).length;
  const worsenedCount = deltas.filter((d) => !d.improved && d.delta !== 0).length;
  const unchangedCount = deltas.filter((d) => d.delta === 0).length;

  function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString(i18n.language, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function formatDelta(d: DeltaRow): string {
    const sign = d.delta > 0 ? "+" : "";
    const arrow = d.delta > 0 ? "▲" : d.delta < 0 ? "▼" : "→";
    const pct = Math.abs(d.deltaPct) < 0.5 ? "" : ` (${d.delta > 0 ? "↑" : "↓"}${Math.abs(d.deltaPct).toFixed(0)}%)`;
    return `${arrow} ${sign}${d.delta % 1 === 0 ? d.delta.toFixed(0) : d.delta.toFixed(1)}${pct}`;
  }

  const hasEnoughDates = availableDates.length >= 2;

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">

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
        <Text className="text-bio-text font-semibold" style={{ fontSize: 15 }}>{t("compare.beforeAfter")}</Text>
        <View style={{ width: 40 }} />
      </View>

      <OfflineBanner />

      {loadingDates ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#00E5C7" />
        </View>
      ) : !hasEnoughDates ? (
        <View className="flex-1 px-6 items-center justify-center">
          <View
            className="rounded-[18px] p-5"
            style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
          >
            <Text className="text-bio-text font-semibold mb-2" style={{ fontSize: 16 }}>
              {t("compare.minScansRequired")}
            </Text>
            <Text className="text-bio-muted" style={{ fontSize: 13, lineHeight: 20 }}>
              {t("compare.minScansDesc")}
            </Text>
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>

          {/* Date pickers */}
          <View className="px-4 mb-4">
            <View
              className="rounded-[18px] p-4"
              style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            >
              {/* dateA row */}
              <View className="mb-3">
                <Text
                  className="text-bio-muted font-semibold uppercase mb-2"
                  style={{ fontSize: 10, letterSpacing: 0.8 }}
                >
                  {t("compare.earlier")}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
                  <View className="flex-row gap-2">
                    {availableDates.map((d) => {
                      const selected = d === dateA;
                      const isAfterDate = d === dateB;
                      if (isAfterDate) return null;
                      return (
                        <TouchableOpacity
                          key={d}
                          onPress={() => setDateA(d)}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 7,
                            borderRadius: 999,
                            backgroundColor: selected ? "#00E5C7" : "rgba(255,255,255,0.05)",
                            borderWidth: 0.5,
                            borderColor: selected ? "#00E5C7" : "#2a2b34",
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: "600",
                              color: selected ? "#00211d" : "#8a8b91",
                            }}
                          >
                            {formatDate(d)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>

              <View style={{ height: 0.5, backgroundColor: "#1e2028", marginBottom: 12 }} />

              {/* dateB row */}
              <View>
                <Text
                  className="text-bio-muted font-semibold uppercase mb-2"
                  style={{ fontSize: 10, letterSpacing: 0.8 }}
                >
                  {t("compare.latest")}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View className="flex-row gap-2">
                    {availableDates.map((d) => {
                      const selected = d === dateB;
                      const isBeforeDate = d === dateA;
                      if (isBeforeDate) return null;
                      return (
                        <TouchableOpacity
                          key={d}
                          onPress={() => setDateB(d)}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 7,
                            borderRadius: 999,
                            backgroundColor: selected ? "#00E5C7" : "rgba(255,255,255,0.05)",
                            borderWidth: 0.5,
                            borderColor: selected ? "#00E5C7" : "#2a2b34",
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: "600",
                              color: selected ? "#00211d" : "#8a8b91",
                            }}
                          >
                            {formatDate(d)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            </View>
          </View>

          {/* Loading */}
          {isFetching && (
            <View className="items-center py-6">
              <ActivityIndicator color="#00E5C7" />
            </View>
          )}

          {/* Summary bar */}
          {!isFetching && deltas.length > 0 && (
            <View
              className="mx-4 mb-4 rounded-[18px] px-4 py-3 flex-row justify-around"
              style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            >
              <View className="items-center">
                <Text style={{ fontSize: 20, fontWeight: "700", color: "#00E5C7", letterSpacing: -0.5 }}>
                  {improvedCount}
                </Text>
                <Text style={{ fontSize: 10, color: "#8a8b91", fontWeight: "600", marginTop: 2 }}>{t("compare.improved")}</Text>
              </View>
              <View style={{ width: 0.5, backgroundColor: "#1e2028" }} />
              <View className="items-center">
                <Text style={{ fontSize: 20, fontWeight: "700", color: "#ff5d6c", letterSpacing: -0.5 }}>
                  {worsenedCount}
                </Text>
                <Text style={{ fontSize: 10, color: "#8a8b91", fontWeight: "600", marginTop: 2 }}>{t("compare.worsened")}</Text>
              </View>
              <View style={{ width: 0.5, backgroundColor: "#1e2028" }} />
              <View className="items-center">
                <Text style={{ fontSize: 20, fontWeight: "700", color: "#4a4b55", letterSpacing: -0.5 }}>
                  {unchangedCount}
                </Text>
                <Text style={{ fontSize: 10, color: "#8a8b91", fontWeight: "600", marginTop: 2 }}>{t("compare.unchanged")}</Text>
              </View>
            </View>
          )}

          {/* No shared biomarkers */}
          {!isFetching && deltas.length === 0 && dateA && dateB && (
            <View className="px-4">
              <View
                className="rounded-[18px] p-4"
                style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
              >
                <Text className="text-bio-muted text-center" style={{ fontSize: 13 }}>
                  {t("compare.noSharedBiomarkers")}
                </Text>
              </View>
            </View>
          )}

          {/* Grouped comparison rows */}
          {!isFetching && Object.entries(grouped).map(([category, rows]) => (
            <View key={category} className="mb-5">
              <View className="flex-row items-center gap-2 px-5 mb-2">
                <Text
                  className="text-bio-muted font-semibold uppercase"
                  style={{ fontSize: 12, letterSpacing: 0.5 }}
                >
                  {CATEGORY_LABELS[category as BiomarkerCategory] ?? category}
                </Text>
                <Text className="text-bio-faint" style={{ fontSize: 12 }}>· {rows.length}</Text>
              </View>
              <View className="px-4 gap-2">
                {rows.map((d) => (
                  <ComparisonRow key={d.name} row={d} />
                ))}
              </View>
            </View>
          ))}

        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function ComparisonRow({ row: d }: { row: DeltaRow }) {
  const { t } = useTranslation();
  const label = BIOMARKER_LABELS[d.name] ?? d.name;
  const deltaColor = d.delta === 0 ? "#4a4b55" : d.improved ? "#00E5C7" : "#ff5d6c";
  const beforeStr = d.before % 1 === 0 ? d.before.toFixed(0) : d.before.toFixed(1);
  const afterStr = d.after % 1 === 0 ? d.after.toFixed(0) : d.after.toFixed(1);
  const arrow = d.delta > 0 ? "▲" : d.delta < 0 ? "▼" : "→";
  const sign = d.delta > 0 ? "+" : "";
  const deltaAbs = d.delta % 1 === 0 ? d.delta.toFixed(0) : d.delta.toFixed(1);
  const pctStr = Math.abs(d.deltaPct) >= 0.5
    ? ` (${d.delta > 0 ? "↑" : "↓"}${Math.abs(d.deltaPct).toFixed(0)}%)`
    : "";
  const deltaLabel = d.delta === 0 ? "→ 0" : `${arrow} ${sign}${deltaAbs}${pctStr}`;

  return (
    <View
      className="rounded-[18px] p-4"
      style={{
        backgroundColor: "#16171f",
        borderWidth: 0.5,
        borderColor: d.rangeChange ? `${deltaColor}33` : "#1e2028",
      }}
    >
      {/* Name + delta */}
      <View className="flex-row justify-between items-start">
        <Text
          className="text-bio-text font-semibold flex-1 mr-3"
          style={{ fontSize: 14 }}
          numberOfLines={1}
        >
          {label}
        </Text>
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
            backgroundColor: d.delta === 0 ? "rgba(255,255,255,0.04)" : `${deltaColor}1a`,
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: "700", color: deltaColor }}>
            {deltaLabel}
          </Text>
        </View>
      </View>

      {/* Before → After */}
      <View className="flex-row items-center gap-2 mt-2">
        <Text style={{ fontSize: 22, fontWeight: "700", color: "#4a4b55", letterSpacing: -0.5 }}>
          {beforeStr}
        </Text>
        <Text style={{ fontSize: 13, color: "#2a2b34" }}>→</Text>
        <Text
          style={{
            fontSize: 22,
            fontWeight: "700",
            letterSpacing: -0.5,
            color: d.isInRange ? "#f4f5f8" : "#ff5d6c",
          }}
        >
          {afterStr}
        </Text>
        <Text className="text-bio-muted" style={{ fontSize: 12 }}>{d.unit}</Text>
      </View>

      {/* Range change badge */}
      {d.rangeChange && (
        <View
          style={{
            marginTop: 8,
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
            backgroundColor: d.rangeChange === "normalized"
              ? "rgba(0,229,199,0.1)"
              : "rgba(255,93,108,0.1)",
            borderWidth: 0.5,
            borderColor: d.rangeChange === "normalized"
              ? "rgba(0,229,199,0.3)"
              : "rgba(255,93,108,0.3)",
          }}
        >
          <Text
            style={{
              fontSize: 11,
              fontWeight: "700",
              color: d.rangeChange === "normalized" ? "#00E5C7" : "#ff5d6c",
            }}
          >
            {d.rangeChange === "normalized" ? t("compare.normalized") : t("compare.deviated")}
          </Text>
        </View>
      )}
    </View>
  );
}
