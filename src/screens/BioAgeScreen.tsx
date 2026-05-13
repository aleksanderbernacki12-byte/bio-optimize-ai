import { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Svg, { Path } from "react-native-svg";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { supabase } from "../services/supabase/client";
import { calculateBiologicalAge, getBiomarkerIntervention, type BiomarkerInterventionResult } from "../services/openai/bioAge";
import { usePremium } from "../hooks/usePremium";
import { useTranslation } from "react-i18next";
import { computeBiomarkerImpacts, deviationColor, type BiomarkerImpact } from "../services/bioAgeImpact";
import { BIOMARKER_LABELS } from "../constants";
import OfflineBanner from "../components/OfflineBanner";

type Props = NativeStackScreenProps<RootStackParamList, "BioAge">;

type SavedBioAge = {
  biological_age: number;
  chronological_age: number;
  delta: number;
  confidence: "high" | "medium" | "low";
  positive_factors: string[];
  negative_factors: string[];
  potential_improvement_years: number;
  missing_key_biomarkers: string[];
  reasoning: string;
  calculated_at: string;
};

function getConfidenceLabel(confidence: SavedBioAge["confidence"], t: (k: string) => string): string {
  return t(`bioage.confidence.${confidence}`);
}

const CONFIDENCE_COLORS: Record<SavedBioAge["confidence"], string> = {
  high: "#00E5C7",
  medium: "#fb923c",
  low: "#ff5d6c",
};

export default function BioAgeScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();

  function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString(i18n.language, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }
  const queryClient = useQueryClient();
  const { isPremium } = usePremium();
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedImpact, setExpandedImpact] = useState<string | null>(null);
  const [loadingIntervention, setLoadingIntervention] = useState<string | null>(null);
  const [narrativeCache, setNarrativeCache] = useState<Record<string, BiomarkerInterventionResult>>({});

  const { data: estimate, isLoading } = useQuery({
    queryKey: ["bio_age"],
    queryFn: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .from("bio_age_estimates")
        .select("*")
        .eq("user_id", user.id)
        .order("calculated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return (data as SavedBioAge) ?? null;
    },
  });

  const { data: rawBiomarkers } = useQuery({
    queryKey: ["biomarker_logs"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      const { data } = await supabase
        .from("biomarker_logs")
        .select("name, value, unit, reference_min, reference_max")
        .eq("user_id", user.id)
        .order("tested_at", { ascending: false })
        .limit(50);
      return data ?? [];
    },
  });

  const biomarkerImpacts = computeBiomarkerImpacts(rawBiomarkers ?? [], BIOMARKER_LABELS);

  async function handleExpandImpact(impact: BiomarkerImpact) {
    const key = impact.name;
    if (expandedImpact === key) {
      setExpandedImpact(null);
      return;
    }
    setExpandedImpact(key);
    if (narrativeCache[key] || impact.direction === "optimal") return;
    setLoadingIntervention(key);
    try {
      const result = await getBiomarkerIntervention({
        name: impact.name,
        displayName: impact.displayName,
        value: impact.value,
        unit: impact.unit,
        referenceMin: impact.referenceMin,
        referenceMax: impact.referenceMax,
        direction: impact.direction as "too_high" | "too_low",
      });
      setNarrativeCache((prev) => ({ ...prev, [key]: result }));
    } catch {
      // silently fail — UI shows nothing
    } finally {
      setLoadingIntervention(null);
    }
  }

  async function handleCalculate() {
    if (!isPremium) {
      navigation.navigate("Upgrade", {});
      return;
    }
    setIsCalculating(true);
    setError(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error(t("profile.notLoggedIn"));

      const [profileResult, bioResult, activityResult] = await Promise.all([
        supabase
          .from("user_profiles")
          .select("date_of_birth, biological_sex, height_cm, weight_kg")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("biomarker_logs")
          .select("name, value, unit, reference_min, reference_max, category")
          .eq("user_id", user.id)
          .order("tested_at", { ascending: false })
          .limit(30),
        supabase
          .from("activity_logs")
          .select("hrv, resting_heart_rate, sleep_hours, steps, active_calories")
          .eq("user_id", user.id)
          .order("recorded_at", { ascending: false })
          .limit(7),
      ]);

      const profile = profileResult.data;
      if (!profile?.date_of_birth) {
        throw new Error(
          t("bioage.needBirthDate")
        );
      }

      const biomarkers = bioResult.data ?? [];
      if (biomarkers.length < 3) {
        throw new Error(
          t("bioage.needMoreData")
        );
      }

      const chronologicalAge = Math.floor(
        (Date.now() - new Date(profile.date_of_birth).getTime()) /
          (1000 * 60 * 60 * 24 * 365.25)
      );

      const result = await calculateBiologicalAge({
        chronologicalAge,
        sex: profile.biological_sex ?? null,
        heightCm: profile.height_cm ?? null,
        weightKg: profile.weight_kg ?? null,
        biomarkers: biomarkers.map((b) => ({
          name: b.name,
          value: b.value,
          unit: b.unit,
          referenceMin: b.reference_min,
          referenceMax: b.reference_max,
          category: b.category,
        })),
        activityLast7Days: (activityResult.data ?? []).map((a) => ({
          hrv: a.hrv,
          restingHeartRate: a.resting_heart_rate,
          sleepHours: a.sleep_hours,
          steps: a.steps,
          activeCalories: a.active_calories,
        })),
      });

      await supabase.from("bio_age_estimates").delete().eq("user_id", user.id);
      await supabase.from("bio_age_estimates").insert({
        user_id: user.id,
        biological_age: result.biologicalAge,
        chronological_age: result.chronologicalAge,
        delta: result.delta,
        confidence: result.confidence,
        positive_factors: result.positiveFactors,
        negative_factors: result.negativeFactors,
        potential_improvement_years: result.potentialImprovementYears,
        missing_key_biomarkers: result.missingKeyBiomarkers,
        reasoning: result.reasoning,
      });

      await queryClient.invalidateQueries({ queryKey: ["bio_age"] });
    } catch (e: unknown) {
      setError(
        e instanceof Error ? e.message : t("common.error")
      );
    } finally {
      setIsCalculating(false);
    }
  }

  const deltaColor =
    estimate && estimate.delta <= 0 ? "#00E5C7" : "#ff5d6c";
  const deltaSign = estimate && estimate.delta <= 0 ? "−" : "+";
  const deltaLabel = estimate && estimate.delta <= 0 ? t("bioage.younger") : t("bioage.older");
  const confColor = estimate ? CONFIDENCE_COLORS[estimate.confidence] : "#8a8b91";
  const confLabel = estimate ? getConfidenceLabel(estimate.confidence, t) : "";

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      <OfflineBanner />
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>

        {/* Top bar */}
        <View
          className="flex-row items-center justify-between px-4"
          style={{ paddingTop: 12, paddingBottom: 14 }}
        >
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={{
              width: 44,
              height: 44,
              borderRadius: 999,
              backgroundColor: "#16171f",
              borderWidth: 0.5,
              borderColor: "#1e2028",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              <Path
                d="M15 5l-7 7 7 7"
                stroke="#f4f5f8"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </TouchableOpacity>
          <Text className="text-bio-text font-semibold" style={{ fontSize: 15 }}>
            {t("bioage.title")}
          </Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Loading state */}
        {isLoading && (
          <View className="items-center mt-16">
            <ActivityIndicator size="large" color="#00E5C7" />
          </View>
        )}

        {/* Main content */}
        {!isLoading && (
          <>
            {/* Hero card */}
            <View className="px-4 mb-4">
              <View
                className="rounded-[18px] p-6"
                style={{
                  backgroundColor: "#16171f",
                  borderWidth: 0.5,
                  borderColor: estimate ? `${deltaColor}33` : "#1e2028",
                  overflow: "hidden",
                }}
              >
                {/* Glow */}
                {estimate && (
                  <View
                    className="absolute -top-12 -right-12 w-48 h-48 rounded-full"
                    style={{ backgroundColor: `${deltaColor}0d` }}
                    pointerEvents="none"
                  />
                )}

                {estimate ? (
                  <>
                    {/* Age number */}
                    <View className="items-center mb-5">
                      <Text
                        className="text-bio-muted font-semibold uppercase mb-3"
                        style={{ fontSize: 11, letterSpacing: 1.2 }}
                      >
                        {t("bioage.yourBioAge")}
                      </Text>
                      <View className="flex-row items-end gap-2">
                        <Text
                          className="text-bio-text font-bold"
                          style={{
                            fontSize: 88,
                            letterSpacing: -4,
                            lineHeight: 88,
                          }}
                        >
                          {Math.round(estimate.biological_age)}
                        </Text>
                        <Text
                          className="text-bio-muted font-semibold mb-3"
                          style={{ fontSize: 22 }}
                        >
                          {t("bioage.years")}
                        </Text>
                      </View>

                      {/* Delta badge */}
                      <View
                        className="flex-row items-center gap-1.5 rounded-full px-4 py-2 mt-3"
                        style={{ backgroundColor: `${deltaColor}18` }}
                      >
                        <Text
                          style={{
                            fontSize: 16,
                            fontWeight: "700",
                            color: deltaColor,
                          }}
                        >
                          {deltaSign}
                          {Math.abs(Math.round(estimate.delta))} {t("bioage.years")} {deltaLabel} {t("bioage.thanChronological")}
                        </Text>
                      </View>

                      {/* Confidence */}
                      <View
                        className="flex-row items-center gap-1.5 mt-3"
                      >
                        <View
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 99,
                            backgroundColor: confColor,
                          }}
                        />
                        <Text
                          style={{
                            fontSize: 12,
                            color: confColor,
                            fontWeight: "600",
                          }}
                        >
                          {confLabel}
                        </Text>
                      </View>
                    </View>

                    {/* Divider */}
                    <View
                      style={{
                        height: 0.5,
                        backgroundColor: "#1e2028",
                        marginBottom: 16,
                      }}
                    />

                    {/* Reasoning */}
                    {estimate.reasoning.length > 0 && (
                      <Text
                        className="text-bio-muted text-center"
                        style={{ fontSize: 13, lineHeight: 19 }}
                      >
                        {estimate.reasoning}
                      </Text>
                    )}

                    {/* Date */}
                    <Text
                      className="text-center mt-3"
                      style={{ fontSize: 11, color: "#4a4b55" }}
                    >
                      {t("bioage.calculatedOn", { date: formatDate(estimate.calculated_at) })}
                    </Text>
                  </>
                ) : (
                  /* Empty state */
                  <View className="items-center py-6">
                    <Text
                      style={{
                        fontSize: 64,
                        color: "#2a2b35",
                        fontWeight: "700",
                        lineHeight: 64,
                        letterSpacing: -3,
                      }}
                    >
                      ?
                    </Text>
                    <Text
                      className="text-bio-muted font-semibold uppercase mt-4"
                      style={{ fontSize: 11, letterSpacing: 1.2 }}
                    >
                      {t("bioage.yourBioAge")}
                    </Text>
                    <Text
                      className="text-bio-muted text-center mt-3"
                      style={{ fontSize: 13, lineHeight: 20, maxWidth: 240 }}
                    >
                      {t("bioage.emptyDescription")}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Factors */}
            {estimate && (
              <>
                <View className="px-4 flex-row gap-3 mb-4">
                  {/* Positive */}
                  <View
                    className="flex-1 rounded-[18px] p-4"
                    style={{
                      backgroundColor: "#16171f",
                      borderWidth: 0.5,
                      borderColor: "#1e2028",
                    }}
                  >
                    <Text
                      className="font-semibold uppercase mb-3"
                      style={{ fontSize: 11, letterSpacing: 0.4, color: "#00E5C7" }}
                    >
                      {t("bioage.protects")}
                    </Text>
                    {estimate.positive_factors.length > 0 ? (
                      <View style={{ gap: 8 }}>
                        {estimate.positive_factors.map((f, i) => (
                          <View key={i} className="flex-row items-start gap-2">
                            <Text
                              style={{
                                fontSize: 12,
                                color: "#00E5C7",
                                fontWeight: "700",
                                marginTop: 1,
                              }}
                            >
                              ●
                            </Text>
                            <Text
                              className="text-bio-text flex-1"
                              style={{ fontSize: 13, lineHeight: 18 }}
                            >
                              {f}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text className="text-bio-faint" style={{ fontSize: 12 }}>
                        {t("bioage.noneIdentified")}
                      </Text>
                    )}
                  </View>

                  {/* Negative */}
                  <View
                    className="flex-1 rounded-[18px] p-4"
                    style={{
                      backgroundColor: "#16171f",
                      borderWidth: 0.5,
                      borderColor: "#1e2028",
                    }}
                  >
                    <Text
                      className="font-semibold uppercase mb-3"
                      style={{ fontSize: 11, letterSpacing: 0.4, color: "#ff5d6c" }}
                    >
                      {t("bioage.accelerates")}
                    </Text>
                    {estimate.negative_factors.length > 0 ? (
                      <View style={{ gap: 8 }}>
                        {estimate.negative_factors.map((f, i) => (
                          <View key={i} className="flex-row items-start gap-2">
                            <Text
                              style={{
                                fontSize: 12,
                                color: "#ff5d6c",
                                fontWeight: "700",
                                marginTop: 1,
                              }}
                            >
                              ●
                            </Text>
                            <Text
                              className="text-bio-text flex-1"
                              style={{ fontSize: 13, lineHeight: 18 }}
                            >
                              {f}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text className="text-bio-faint" style={{ fontSize: 12 }}>
                        {t("bioage.noneIdentified")}
                      </Text>
                    )}
                  </View>
                </View>

                {/* Potential improvement */}
                {estimate.potential_improvement_years > 0 && (
                  <View className="px-4 mb-4">
                    <View
                      className="rounded-[18px] p-4"
                      style={{
                        backgroundColor: "#16171f",
                        borderWidth: 0.5,
                        borderColor: "rgba(0,229,199,0.2)",
                      }}
                    >
                      <View className="flex-row items-center gap-3">
                        <View
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 12,
                            backgroundColor: "#00211d",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          <Text style={{ fontSize: 18 }}>↑</Text>
                        </View>
                        <View className="flex-1">
                          <Text
                            className="text-bio-muted"
                            style={{ fontSize: 12 }}
                          >
                            {t("bioage.ifYouAddressFactors")}
                          </Text>
                          <Text
                            className="text-bio-text font-bold mt-0.5"
                            style={{ fontSize: 16 }}
                          >
                            {t("bioage.estimatedImprovement")}{" "}
                            <Text style={{ color: "#00E5C7" }}>
                              −{Math.round(estimate.potential_improvement_years)} {t("bioage.years")}
                            </Text>
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>
                )}

                {/* Biomarker impact ranking */}
                {biomarkerImpacts.length > 0 && (
                  <View className="px-4 mb-4">
                    <View
                      style={{
                        backgroundColor: "#16171f",
                        borderRadius: 18,
                        borderWidth: 0.5,
                        borderColor: "#1e2028",
                        overflow: "hidden",
                      }}
                    >
                      <View
                        style={{
                          paddingHorizontal: 16,
                          paddingTop: 14,
                          paddingBottom: 10,
                          borderBottomWidth: 0.5,
                          borderBottomColor: "#1e2028",
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "600",
                            color: "#8a8b91",
                            textTransform: "uppercase",
                            letterSpacing: 0.4,
                          }}
                        >
                          {t("bioage.improvementRadar")}
                        </Text>
                        <Text style={{ fontSize: 12, color: "#4a4b55", marginTop: 2 }}>
                          {t("bioage.biomarkersRanked")}
                        </Text>
                      </View>

                      {biomarkerImpacts.map((impact, i) => {
                        const isExpanded = expandedImpact === impact.name;
                        const isLoading = loadingIntervention === impact.name;
                        const narrative = narrativeCache[impact.name];
                        const color = deviationColor(impact.deviationScore);

                        return (
                          <View key={impact.name}>
                            <TouchableOpacity
                              onPress={() => handleExpandImpact(impact)}
                              style={{
                                paddingHorizontal: 16,
                                paddingVertical: 14,
                                borderBottomWidth: isExpanded ? 0 : (i < biomarkerImpacts.length - 1 ? 0.5 : 0),
                                borderBottomColor: "#1e2028",
                              }}
                            >
                              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                                <View style={{ flex: 1, marginRight: 10 }}>
                                  <Text style={{ fontSize: 13, fontWeight: "600", color: "#f4f5f8" }}>
                                    {impact.displayName}
                                  </Text>
                                  <Text style={{ fontSize: 11, color: "#4a4b55", marginTop: 1 }}>
                                    {impact.value} {impact.unit}
                                    {" · "}
                                    {impact.direction === "too_high" ? t("common.high") : impact.direction === "too_low" ? t("common.low") : t("results.near")}
                                    {" (ref "}
                                    {impact.referenceMin}–{impact.referenceMax}
                                    {")"}
                                  </Text>
                                </View>
                                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                                  <View
                                    style={{
                                      paddingHorizontal: 8,
                                      paddingVertical: 3,
                                      borderRadius: 999,
                                      backgroundColor: `${color}18`,
                                    }}
                                  >
                                    <Text style={{ fontSize: 11, fontWeight: "700", color }}>
                                      {impact.deviationScore}
                                    </Text>
                                  </View>
                                  <Text style={{ fontSize: 12, color: "#4a4b55" }}>
                                    {isExpanded ? "↑" : "↓"}
                                  </Text>
                                </View>
                              </View>

                              {/* Deviation bar */}
                              <View
                                style={{
                                  height: 4,
                                  backgroundColor: "#1e2028",
                                  borderRadius: 99,
                                  overflow: "hidden",
                                }}
                              >
                                <View
                                  style={{
                                    height: 4,
                                    width: `${impact.deviationScore}%` as `${number}%`,
                                    backgroundColor: color,
                                    borderRadius: 99,
                                    opacity: 0.85,
                                  }}
                                />
                              </View>
                            </TouchableOpacity>

                            {/* Expanded narrative */}
                            {isExpanded && (
                              <View
                                style={{
                                  marginHorizontal: 12,
                                  marginBottom: 12,
                                  backgroundColor: "#0e0f18",
                                  borderRadius: 12,
                                  padding: 14,
                                  borderWidth: 0.5,
                                  borderColor: "#1e2028",
                                }}
                              >
                                {isLoading ? (
                                  <View style={{ alignItems: "center", paddingVertical: 16 }}>
                                    <ActivityIndicator color="#00E5C7" size="small" />
                                    <Text style={{ fontSize: 12, color: "#4a4b55", marginTop: 8 }}>
                                      {t("bioage.fetchingResearch")}
                                    </Text>
                                  </View>
                                ) : narrative ? (
                                  <>
                                    <Text
                                      style={{
                                        fontSize: 12,
                                        color: "#8a8b91",
                                        lineHeight: 18,
                                        marginBottom: 12,
                                      }}
                                    >
                                      {narrative.mechanism}
                                    </Text>

                                    <Text
                                      style={{
                                        fontSize: 11,
                                        fontWeight: "600",
                                        color: "#4a4b55",
                                        textTransform: "uppercase",
                                        letterSpacing: 0.4,
                                        marginBottom: 8,
                                      }}
                                    >
                                      {t("bioage.evidenceBasedActions")}
                                    </Text>

                                    <View style={{ gap: 6, marginBottom: 12 }}>
                                      {narrative.interventions.map((intervention, idx) => (
                                        <View
                                          key={idx}
                                          style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}
                                        >
                                          <Text style={{ fontSize: 12, color: "#00E5C7", fontWeight: "700", marginTop: 1 }}>
                                            ●
                                          </Text>
                                          <Text style={{ fontSize: 12, color: "#f4f5f8", flex: 1, lineHeight: 17 }}>
                                            {intervention}
                                          </Text>
                                        </View>
                                      ))}
                                    </View>

                                    <View style={{ flexDirection: "row", gap: 8 }}>
                                      <View
                                        style={{
                                          flex: 1,
                                          backgroundColor: "#16171f",
                                          borderRadius: 8,
                                          padding: 8,
                                        }}
                                      >
                                        <Text style={{ fontSize: 10, color: "#4a4b55" }}>{t("bioage.timeline")}</Text>
                                        <Text style={{ fontSize: 13, fontWeight: "700", color: "#f4f5f8", marginTop: 2 }}>
                                          {t("bioage.weeks", { count: narrative.timelineWeeks })}
                                        </Text>
                                      </View>
                                      <View
                                        style={{
                                          flex: 1,
                                          backgroundColor: "#16171f",
                                          borderRadius: 8,
                                          padding: 8,
                                        }}
                                      >
                                        <Text style={{ fontSize: 10, color: "#4a4b55" }}>{t("bioage.evidenceSupport")}</Text>
                                        <Text
                                          style={{
                                            fontSize: 13,
                                            fontWeight: "700",
                                            marginTop: 2,
                                            color:
                                              narrative.evidenceLevel === "strong"
                                                ? "#00E5C7"
                                                : narrative.evidenceLevel === "moderate"
                                                ? "#fb923c"
                                                : "#8a8b91",
                                          }}
                                        >
                                          {narrative.evidenceLevel === "strong"
                                            ? t("evidence.strong")
                                            : narrative.evidenceLevel === "moderate"
                                            ? t("evidence.moderate")
                                            : t("evidence.limited")}
                                        </Text>
                                      </View>
                                    </View>

                                    <Text
                                      style={{
                                        fontSize: 10,
                                        color: "#2e2f38",
                                        marginTop: 10,
                                        lineHeight: 15,
                                      }}
                                    >
                                      {t("bioage.researchDisclaimer")}
                                    </Text>
                                  </>
                                ) : (
                                  <Text style={{ fontSize: 12, color: "#4a4b55" }}>
                                    {t("bioage.fetchError")}
                                  </Text>
                                )}
                              </View>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  </View>
                )}

                {/* Missing biomarkers */}
                {estimate.missing_key_biomarkers.length > 0 && (
                  <View className="px-4 mb-4">
                    <View
                      className="rounded-[18px] p-4"
                      style={{
                        backgroundColor: "#16171f",
                        borderWidth: 0.5,
                        borderColor: "#1e2028",
                      }}
                    >
                      <Text
                        className="text-bio-muted font-semibold uppercase mb-3"
                        style={{ fontSize: 11, letterSpacing: 0.4 }}
                      >
                        {t("bioage.missingForPrecision")}
                      </Text>
                      <View className="flex-row flex-wrap gap-2">
                        {estimate.missing_key_biomarkers.map((m, i) => (
                          <View
                            key={i}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                              borderRadius: 999,
                              backgroundColor: "rgba(255,255,255,0.05)",
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                color: "#8a8b91",
                                fontWeight: "600",
                              }}
                            >
                              {m}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>
                )}
              </>
            )}

            {/* Calculate / recalculate button */}
            <View className="px-4">
              {error && (
                <Text
                  style={{
                    color: "#ff5d6c",
                    fontSize: 13,
                    textAlign: "center",
                    marginBottom: 12,
                    lineHeight: 19,
                  }}
                >
                  {error}
                </Text>
              )}
              <TouchableOpacity
                onPress={handleCalculate}
                disabled={isCalculating}
                style={{
                  height: 56,
                  borderRadius: 999,
                  backgroundColor: isCalculating
                    ? "rgba(0,229,199,0.4)"
                    : "#00E5C7",
                  alignItems: "center",
                  justifyContent: "center",
                  shadowColor: "#00E5C7",
                  shadowOffset: { width: 0, height: 6 },
                  shadowOpacity: isCalculating ? 0 : 0.3,
                  shadowRadius: 18,
                  elevation: isCalculating ? 0 : 6,
                }}
              >
                {isCalculating ? (
                  <View className="flex-row items-center gap-2">
                    <ActivityIndicator color="#00211d" size="small" />
                    <Text
                      style={{
                        color: "#00211d",
                        fontSize: 15,
                        fontWeight: "600",
                      }}
                    >
                      {t("bioage.analysing")}
                    </Text>
                  </View>
                ) : (
                  <Text
                    style={{
                      color: "#00211d",
                      fontSize: 16,
                      fontWeight: "600",
                    }}
                  >
                    {estimate ? t("bioage.recalculate") : t("bioage.calculate")}
                  </Text>
                )}
              </TouchableOpacity>

              {!isPremium && (
                <Text
                  className="text-bio-muted text-center mt-3"
                  style={{ fontSize: 12 }}
                >
                  {t("bioage.requiresPremium")}
                </Text>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
