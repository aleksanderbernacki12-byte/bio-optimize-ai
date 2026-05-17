import { useState, useMemo } from "react";
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Svg, { Path } from "react-native-svg";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { supabase } from "../services/supabase/client";
import TrendChart from "../components/TrendChart";
import BioBadge from "../components/BioBadge";
import { computeForecast } from "../services/trendForecast";
import { useTranslation } from "react-i18next";
import OfflineBanner from "../components/OfflineBanner";

type Props = NativeStackScreenProps<RootStackParamList, "Trend">;

type BiomarkerPoint = {
  value: number;
  tested_at: string;
};

type ActivityLog = {
  recorded_at: string;
  hrv: number | null;
  resting_heart_rate: number | null;
  sleep_hours: number | null;
  steps: number | null;
};

type ActivityMetric = "hrv" | "resting_heart_rate" | "sleep_hours" | "steps";

const METRIC_UNITS: Record<ActivityMetric, string> = {
  hrv: "ms",
  resting_heart_rate: "bpm",
  sleep_hours: "h",
  steps: "",
};

async function fetchTrend(name: string): Promise<BiomarkerPoint[]> {
  const { data, error } = await supabase
    .from("biomarker_logs")
    .select("value, tested_at")
    .eq("name", name)
    .order("tested_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

async function fetchActivityLogs(): Promise<ActivityLog[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from("activity_logs")
    .select("recorded_at, hrv, resting_heart_rate, sleep_hours, steps")
    .eq("user_id", user.id)
    .order("recorded_at", { ascending: true });
  return data ?? [];
}

function formatDate(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const num = xs.reduce((sum, x, i) => sum + (x - mx) * (ys[i] - my), 0);
  const den = Math.sqrt(
    xs.reduce((s, x) => s + (x - mx) ** 2, 0) *
      ys.reduce((s, y) => s + (y - my) ** 2, 0)
  );
  return den === 0 ? null : num / den;
}

// describeCorrelation is now called inside the component with t()

export default function TrendScreen({ route, navigation }: Props) {
  const { t, i18n } = useTranslation();
  const { name, label, unit, referenceMin, referenceMax } = route.params;

  const [selectedMetric, setSelectedMetric] = useState<ActivityMetric>("hrv");

  const METRIC_LABELS: Record<ActivityMetric, string> = {
    hrv: t("activity.hrv"),
    resting_heart_rate: t("activity.restingHeartRate"),
    sleep_hours: t("activity.sleepHours"),
    steps: t("activity.steps"),
  };

  function describeCorrelation(r: number): string {
    const abs = Math.abs(r);
    const pos = r > 0;
    if (abs >= 0.7) return pos ? t("trend.strongPositive") : t("trend.strongNegative");
    if (abs >= 0.4) return pos ? t("trend.moderatePositive") : t("trend.moderateNegative");
    return pos ? t("trend.weakPositive") : t("trend.weakNegative");
  }

  const { data, isLoading, error } = useQuery({
    queryKey: ["trend", name],
    queryFn: () => fetchTrend(name),
  });

  const { data: activityLogs } = useQuery({
    queryKey: ["activity_logs_trend"],
    queryFn: fetchActivityLogs,
  });

  const chartData = (data ?? []).map((p) => ({
    date: p.tested_at,
    value: Number(p.value),
  }));

  const overlayData = useMemo(() => {
    if (!activityLogs || chartData.length === 0) return [];
    const bioMin = new Date(chartData[0].date).getTime();
    const bioMax = new Date(chartData[chartData.length - 1].date).getTime();
    return activityLogs
      .filter((a) => {
        const t = new Date(a.recorded_at).getTime();
        const v = a[selectedMetric];
        return t >= bioMin && t <= bioMax && v !== null;
      })
      .map((a) => ({
        date: a.recorded_at,
        value: a[selectedMetric] as number,
      }));
  }, [activityLogs, chartData, selectedMetric]);

  const correlation = useMemo(() => {
    if (!activityLogs || chartData.length < 3) return null;
    const bioXs: number[] = [];
    const actYs: number[] = [];
    for (const bp of chartData) {
      const bpT = new Date(bp.date).getTime();
      let closest: { gap: number; value: number } | null = null;
      for (const al of activityLogs) {
        const v = al[selectedMetric];
        if (v === null) continue;
        const gap = Math.abs(new Date(al.recorded_at).getTime() - bpT);
        if (gap <= 7 * 86400000 && (closest === null || gap < closest.gap)) {
          closest = { gap, value: v };
        }
      }
      if (closest !== null) {
        bioXs.push(bp.value);
        actYs.push(closest.value);
      }
    }
    return pearson(bioXs, actYs);
  }, [activityLogs, chartData, selectedMetric]);

  const latest = chartData[chartData.length - 1];
  const latestInRange = latest
    ? latest.value >= referenceMin && latest.value <= referenceMax
    : false;

  const hasActivityData = activityLogs && activityLogs.length > 0;

  const forecast = useMemo(
    () => computeForecast(chartData, referenceMin, referenceMax),
    [chartData, referenceMin, referenceMax]
  );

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
          <Text className="text-bio-text font-semibold" style={{ fontSize: 15 }}>{label}</Text>
          <View style={{ width: 40 }} />
        </View>

        {isLoading && (
          <View className="items-center mt-16">
            <ActivityIndicator size="large" color="#00E5C7" />
          </View>
        )}

        {error && (
          <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center", marginTop: 48 }}>
            {t("dashboard.couldNotFetchData")}
          </Text>
        )}

        {!isLoading && !error && chartData.length > 0 && (
          <>
            {/* Big value */}
            <View className="px-6 mb-5">
              <View className="flex-row items-flex-end justify-between">
                <View>
                  <Text
                    className="text-bio-muted font-semibold uppercase"
                    style={{ fontSize: 11, letterSpacing: 0.6 }}
                  >
                    {t("trend.latest")}
                  </Text>
                  <View className="flex-row items-baseline gap-2 mt-1.5">
                    <Text
                      style={{
                        fontSize: 56,
                        fontWeight: "700",
                        letterSpacing: -2,
                        color: latestInRange ? "#f4f5f8" : "#ff5d6c",
                        lineHeight: 58,
                      }}
                    >
                      {latest.value}
                    </Text>
                    <Text
                      className="text-bio-muted"
                      style={{ fontSize: 16, fontWeight: "500" }}
                    >
                      {unit}
                    </Text>
                  </View>
                </View>
                <View style={{ paddingBottom: 8 }}>
                  <BioBadge
                    kind={latestInRange ? "ok" : "bad"}
                    size="lg"
                    label={latestInRange ? t("common.normal") : t("common.abnormal")}
                  />
                </View>
              </View>
            </View>

            {/* Chart */}
            <View className="px-4 mb-4">
              <View
                className="rounded-[18px] py-4 overflow-hidden"
                style={{
                  backgroundColor: "#16171f",
                  borderWidth: 0.5,
                  borderColor: "#1e2028",
                }}
              >
                <TrendChart
                  data={chartData}
                  referenceMin={referenceMin}
                  referenceMax={referenceMax}
                  unit={unit}
                  overlayData={hasActivityData ? overlayData : undefined}
                  overlayLabel={hasActivityData ? METRIC_UNITS[selectedMetric] : undefined}
                  forecastPoints={forecast?.points}
                />
              </View>
            </View>

            {/* Activity overlay chips */}
            {hasActivityData && (
              <View className="px-4 mb-4">
                <Text
                  className="text-bio-muted font-semibold uppercase mb-2"
                  style={{ fontSize: 11, letterSpacing: 0.4 }}
                >
                  {t("trend.activityOverlay")}
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {(Object.keys(METRIC_LABELS) as ActivityMetric[]).map((m) => {
                    const active = m === selectedMetric;
                    return (
                      <TouchableOpacity
                        key={m}
                        onPress={() => setSelectedMetric(m)}
                        style={{
                          paddingHorizontal: 14,
                          paddingVertical: 7,
                          borderRadius: 999,
                          backgroundColor: active ? "#F59E0B22" : "#16171f",
                          borderWidth: 0.5,
                          borderColor: active ? "#F59E0B" : "#1e2028",
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "600",
                            color: active ? "#F59E0B" : "#8a8b91",
                          }}
                        >
                          {METRIC_LABELS[m]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Correlation card */}
            {correlation !== null && (
              <View className="px-4 mb-5">
                <View
                  className="rounded-[18px] px-4 py-4"
                  style={{
                    backgroundColor: "#16171f",
                    borderWidth: 0.5,
                    borderColor: "#1e2028",
                  }}
                >
                  <Text
                    className="text-bio-muted font-semibold uppercase mb-2"
                    style={{ fontSize: 11, letterSpacing: 0.4 }}
                  >
                    {t("trend.correlationWith", { metric: METRIC_LABELS[selectedMetric] })}
                  </Text>
                  <View className="flex-row items-center gap-3">
                    <Text
                      style={{
                        fontSize: 32,
                        fontWeight: "700",
                        color: Math.abs(correlation) >= 0.4 ? "#F59E0B" : "#8a8b91",
                        letterSpacing: -1,
                      }}
                    >
                      {correlation > 0 ? "+" : ""}{correlation.toFixed(2)}
                    </Text>
                    <Text style={{ fontSize: 13, color: "#8a8b91", flex: 1 }}>
                      {describeCorrelation(correlation)}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* Forecast card */}
            {forecast && (
              <View className="px-4 mb-5">
                <View
                  style={{
                    backgroundColor: "#16171f",
                    borderRadius: 18,
                    borderWidth: 0.5,
                    borderColor: "#1e2028",
                    padding: 16,
                  }}
                >
                  {/* Header */}
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "600",
                        color: "#8a8b91",
                        textTransform: "uppercase",
                        letterSpacing: 0.4,
                      }}
                    >
                      {t("trend.forecast60")}
                    </Text>
                    <View
                      style={{
                        backgroundColor: "#1e1f2a",
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 3,
                      }}
                    >
                      <Text style={{ fontSize: 10, color: "#a78bfa", fontWeight: "600" }}>
                        R² {Math.round(forecast.r2 * 100)}%
                      </Text>
                    </View>
                  </View>

                  {/* Slope */}
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 }}>
                    <Text style={{ fontSize: 22, color: "#f4f5f8" }}>
                      {forecast.slope > 0.005 ? "↑" : forecast.slope < -0.005 ? "↓" : "→"}
                    </Text>
                    <View>
                      <Text style={{ fontSize: 18, fontWeight: "700", color: "#f4f5f8", letterSpacing: -0.5 }}>
                        {forecast.slope >= 0 ? "+" : ""}
                        {(forecast.slope * 7).toFixed(2)} {unit}{t("trend.perWeek")}
                      </Text>
                      <Text style={{ fontSize: 11, color: "#4a4b55", marginTop: 1 }}>
                        {Math.abs(forecast.slope) < 0.01
                          ? t("trend.stableTrend")
                          : forecast.slope > 0
                          ? t("trend.risingTrend")
                          : t("trend.fallingTrend")}
                      </Text>
                    </View>
                  </View>

                  {/* 30d / 60d projections */}
                  <View style={{ flexDirection: "row", gap: 10, marginBottom: 14 }}>
                    {[
                      { label: t("trend.in30Days"), point: forecast.points[2] },
                      { label: t("trend.in60Days"), point: forecast.points[5] },
                    ].map(({ label, point }) => {
                      if (!point) return null;
                      const inRange = point.value >= referenceMin && point.value <= referenceMax;
                      return (
                        <View
                          key={label}
                          style={{
                            flex: 1,
                            backgroundColor: "#0e0f18",
                            borderRadius: 12,
                            padding: 12,
                            borderWidth: 0.5,
                            borderColor: inRange ? "rgba(0,229,199,0.15)" : "rgba(255,93,108,0.15)",
                          }}
                        >
                          <Text style={{ fontSize: 10, color: "#4a4b55", marginBottom: 4 }}>{label}</Text>
                          <Text
                            style={{
                              fontSize: 20,
                              fontWeight: "700",
                              letterSpacing: -0.6,
                              color: inRange ? "#f4f5f8" : "#ff5d6c",
                            }}
                          >
                            {point.value}
                          </Text>
                          <Text style={{ fontSize: 9, color: "#2e2f38", marginTop: 2 }}>
                            ±{(point.upper - point.value).toFixed(2)} {unit}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  {/* Boundary warning */}
                  {(forecast.daysUntilMinCrossing !== null || forecast.daysUntilMaxCrossing !== null) && (
                    <View
                      style={{
                        backgroundColor: "rgba(251,146,60,0.08)",
                        borderRadius: 10,
                        padding: 10,
                        borderWidth: 0.5,
                        borderColor: "rgba(251,146,60,0.2)",
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <Text style={{ fontSize: 14 }}>⚠</Text>
                      <Text style={{ fontSize: 12, color: "#fb923c", flex: 1, lineHeight: 17 }}>
                        {forecast.daysUntilMinCrossing !== null
                          ? t("trend.willDropBelow", { days: forecast.daysUntilMinCrossing })
                          : t("trend.willRiseAbove", { days: forecast.daysUntilMaxCrossing })}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* History */}
            <View className="px-4">
              <Text
                className="text-bio-muted font-semibold uppercase mb-2"
                style={{ fontSize: 11, letterSpacing: 0.4 }}
              >
                {t("trend.history")}
              </Text>
              <View
                className="rounded-[18px] overflow-hidden"
                style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
              >
                {[...chartData].reverse().map((p, i) => {
                  const inRange = p.value >= referenceMin && p.value <= referenceMax;
                  return (
                    <View
                      key={i}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingHorizontal: 16,
                        paddingVertical: 14,
                        borderBottomWidth: i < chartData.length - 1 ? 0.5 : 0,
                        borderBottomColor: "#1e2028",
                      }}
                    >
                      <View>
                        <Text className="text-bio-text font-semibold" style={{ fontSize: 14 }}>
                          {formatDate(p.date, i18n.language)}
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-3">
                        <BioBadge kind={inRange ? "ok" : "bad"} label={inRange ? "OK" : t("common.abnormal")} />
                        <Text
                          style={{
                            fontSize: 16,
                            fontWeight: "700",
                            color: inRange ? "#f4f5f8" : "#ff5d6c",
                            minWidth: 40,
                            textAlign: "right",
                          }}
                        >
                          {p.value}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </>
        )}

        {!isLoading && !error && chartData.length === 0 && (
          <View className="items-center mt-16 px-8">
            <Text className="text-bio-text font-semibold text-base mb-2">
              {t("trend.noHistoricalData")}
            </Text>
            <Text className="text-bio-muted text-sm text-center">
              {t("trend.uploadMoreTests")}
            </Text>
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}
