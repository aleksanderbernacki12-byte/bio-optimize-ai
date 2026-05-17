import { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import type { TabScreenProps } from "../../App";
import { supabase } from "../services/supabase/client";
import { useTranslation } from "react-i18next";
import { generateCoachingInsights } from "../services/openai/coaching";
import type { CoachingInsight } from "../types";
import { COACHING_CATEGORIES } from "../constants";
import { usePremium } from "../hooks/usePremium";
import OfflineBanner from "../components/OfflineBanner";

type Props = TabScreenProps<"Coaching">;

const CAT_COLORS: Record<CoachingInsight["category"], string> = {
  training:    "#A78BFA",
  nutrition:   "#ffb547",
  recovery:    "#00E5C7",
  sleep:       "#7DB9FF",
  correlation: "#F59E0B",
};

// Priority labels are now computed inside InsightCard with t()

type SavedInsight = {
  id: string;
  title: string;
  body: string;
  category: CoachingInsight["category"];
  priority: CoachingInsight["priority"];
  based_on_biomarkers: string[];
  generated_at: string;
};

function InsightCard({ insight }: { insight: SavedInsight }) {
  const { t } = useTranslation();
  const catColor = CAT_COLORS[insight.category] ?? "#00E5C7";
  const categoryLabel = t(`categories.${insight.category}` as never) || (COACHING_CATEGORIES[insight.category] ?? insight.category);
  const priorityLabelMap: Record<CoachingInsight["priority"], string> = {
    high: t("coaching.priorityHigh"),
    medium: t("coaching.priorityMedium"),
    low: t("coaching.priorityLow"),
  };
  const priorityLabel = priorityLabelMap[insight.priority];

  return (
    <View
      className="rounded-[18px] p-4"
      style={{
        backgroundColor: "#16171f",
        borderWidth: 0.5,
        borderColor: insight.category === "correlation" ? `${catColor}33` : "#1e2028",
      }}
    >
      {/* Category pill + priority */}
      <View className="flex-row justify-between items-center mb-3">
        <View
          className="flex-row items-center gap-1.5 rounded-full px-2.5 py-1"
          style={{ backgroundColor: `${catColor}1f` }}
        >
          <View style={{ width: 6, height: 6, borderRadius: 99, backgroundColor: catColor }} />
          <Text style={{ fontSize: 11, fontWeight: "600", color: catColor, letterSpacing: 0.3 }}>
            {categoryLabel.toUpperCase()}
          </Text>
        </View>
        <Text style={{ fontSize: 10, color: "#4a4b55", fontWeight: "600", letterSpacing: 0.6 }}>
          {priorityLabel}
        </Text>
      </View>

      {/* Title */}
      <Text
        className="text-bio-text font-bold mb-2"
        style={{ fontSize: 16, letterSpacing: -0.2, lineHeight: 21 }}
      >
        {insight.title}
      </Text>

      {/* Body */}
      <Text className="text-bio-muted" style={{ fontSize: 13, lineHeight: 19.5 }}>
        {insight.body}
      </Text>

      {/* Basis chips */}
      {insight.based_on_biomarkers.length > 0 && (
        <View className="flex-row flex-wrap gap-1.5 mt-3">
          {insight.based_on_biomarkers.map((b) => (
            <View
              key={b}
              style={{
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: insight.category === "correlation"
                  ? `${catColor}15`
                  : "rgba(255,255,255,0.05)",
                borderWidth: insight.category === "correlation" ? 0.5 : 0,
                borderColor: `${catColor}40`,
              }}
            >
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: "600",
                  color: insight.category === "correlation" ? catColor : "#8a8b91",
                }}
              >
                {b}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function formatDate(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function CoachingScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const [savedInsights, setSavedInsights] = useState<SavedInsight[]>([]);
  const [newInsights, setNewInsights] = useState<CoachingInsight[]>([]);
  const [isLoadingSaved, setIsLoadingSaved] = useState(true);
  const { isPremium } = usePremium();
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadSavedInsights();
  }, []);

  async function loadSavedInsights() {
    setIsLoadingSaved(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from("coaching_insights")
        .select("id, title, body, category, priority, based_on_biomarkers, generated_at")
        .eq("user_id", user.id)
        .order("generated_at", { ascending: false })
        .limit(9);

      if (error) throw error;
      setSavedInsights(data ?? []);
    } catch {
      // Tyst fel — sparade insikter är icke-kritiska
    } finally {
      setIsLoadingSaved(false);
    }
  }

  async function handleGenerate() {
    setIsGenerating(true);
    setError(null);
    setNewInsights([]);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error(t("profile.notLoggedIn"));

      const [biomarkersResult, profileResult, activityResult] = await Promise.all([
        supabase
          .from("biomarker_logs")
          .select("id, category, name, value, unit, reference_min, reference_max, tested_at")
          .eq("user_id", user.id)
          .order("tested_at", { ascending: false })
          .limit(30),
        supabase
          .from("user_profiles")
          .select("full_name, date_of_birth, biological_sex, height_cm, weight_kg")
          .eq("id", user.id)
          .single(),
        supabase
          .from("activity_logs")
          .select("hrv, resting_heart_rate, sleep_hours, sleep_quality, steps, active_calories, recorded_at")
          .eq("user_id", user.id)
          .order("recorded_at", { ascending: false })
          .limit(7),
      ]);

      if (biomarkersResult.error) throw new Error(biomarkersResult.error.message);

      const biomarkers = (biomarkersResult.data ?? []).map((b) => ({
        id: b.id,
        userId: user.id,
        category: b.category,
        name: b.name,
        value: b.value,
        unit: b.unit,
        referenceMin: b.reference_min,
        referenceMax: b.reference_max,
        testedAt: b.tested_at,
        createdAt: b.tested_at,
      }));

      if (biomarkers.length === 0) {
        throw new Error(t("coaching.noInsights"));
      }

      const activity = (activityResult.data ?? []).map((a) => ({
        id: "",
        userId: user.id,
        hrv: a.hrv ?? null,
        restingHeartRate: a.resting_heart_rate ?? null,
        sleepHours: a.sleep_hours ?? null,
        sleepQuality: a.sleep_quality ?? null,
        steps: a.steps ?? null,
        activeCalories: a.active_calories ?? null,
        recordedAt: a.recorded_at,
      }));

      const profile =
        profileResult.error?.code === "PGRST116"
          ? undefined
          : (profileResult.data ?? undefined);

      const result = await generateCoachingInsights({
        recentBiomarkers: biomarkers,
        recentActivity: activity,
        profile: profile ?? undefined,
      });

      setNewInsights(result);

      // Spara till DB
      setIsSaving(true);
      const rows = result.map((insight) => ({
        user_id: user.id,
        title: insight.title,
        body: insight.body,
        category: insight.category,
        priority: insight.priority,
        based_on_biomarkers: insight.basedOnBiomarkers,
      }));

      const { error: saveError } = await supabase
        .from("coaching_insights")
        .insert(rows);

      if (!saveError) {
        await loadSavedInsights();
        setNewInsights([]);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setIsGenerating(false);
      setIsSaving(false);
    }
  }

  const showEmpty = !isLoadingSaved && !isGenerating && savedInsights.length === 0 && newInsights.length === 0;
  const displayInsights = newInsights.length > 0 ? newInsights.map((i) => ({
    id: i.id,
    title: i.title,
    body: i.body,
    category: i.category,
    priority: i.priority,
    based_on_biomarkers: i.basedOnBiomarkers,
    generated_at: i.generatedAt,
  })) : savedInsights;

  const correlationInsights = displayInsights.filter((i) => i.category === "correlation");
  const coachingInsights = displayInsights.filter((i) => i.category !== "correlation");

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      <OfflineBanner />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>

        {/* Title block */}
        <View className="px-5 pt-4 pb-5">
          <Text className="text-bio-muted" style={{ fontSize: 13 }}>{t("coaching.personalRecommendations")}</Text>
          <Text className="text-bio-text font-bold mt-0.5" style={{ fontSize: 28, letterSpacing: -0.7 }}>
            {t("coaching.aiCoaching")}
          </Text>
        </View>

        {/* Header card */}
        <View className="px-4 mb-4">
          <View
            className="rounded-[18px] p-4"
            style={{
              backgroundColor: "#16171f",
              borderWidth: 0.5,
              borderColor: "#1e2028",
              overflow: "hidden",
            }}
          >
            {/* Violet tint overlay */}
            <View
              className="absolute top-0 left-0 right-0 bottom-0 rounded-[18px]"
              style={{ backgroundColor: "rgba(167,139,250,0.06)" }}
              pointerEvents="none"
            />
            <View className="flex-row items-center gap-3 mb-4">
              <View
                className="w-11 h-11 rounded-xl items-center justify-center flex-shrink-0"
                style={{ backgroundColor: "#00211d" }}
              >
                <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M12 2l1.8 4.6L18.5 8 14 11.5l1.5 5L12 14l-3.5 2.5L10 11.5 5.5 8l4.7-1.4L12 2z"
                    fill="#00E5C7"
                  />
                </Svg>
              </View>
              <View className="flex-1">
                <Text className="text-bio-text font-semibold" style={{ fontSize: 14 }}>
                  {displayInsights.length > 0
                    ? t("coaching.insightsCount", { count: displayInsights.length })
                    : t("upgrade.title")}
                </Text>
                <Text className="text-bio-muted mt-0.5" style={{ fontSize: 12 }}>
                  {t("coaching.basedOnData")}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => isPremium ? handleGenerate() : navigation.navigate("Upgrade", {})}
              disabled={isGenerating || isSaving}
              style={{
                height: 48,
                borderRadius: 999,
                backgroundColor: isGenerating || isSaving ? "rgba(0,229,199,0.4)" : "#00E5C7",
                alignItems: "center",
                justifyContent: "center",
                shadowColor: "#00E5C7",
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: isGenerating || isSaving ? 0 : 0.25,
                shadowRadius: 12,
                elevation: isGenerating || isSaving ? 0 : 4,
              }}
            >
              {isGenerating ? (
                <View className="flex-row items-center gap-2">
                  <ActivityIndicator color="#00211d" size="small" />
                  <Text style={{ color: "#00211d", fontSize: 15, fontWeight: "600" }}>{t("coaching.analysing")}</Text>
                </View>
              ) : isSaving ? (
                <View className="flex-row items-center gap-2">
                  <ActivityIndicator color="#00211d" size="small" />
                  <Text style={{ color: "#00211d", fontSize: 15, fontWeight: "600" }}>{t("coaching.saving")}</Text>
                </View>
              ) : (
                <Text style={{ color: "#00211d", fontSize: 15, fontWeight: "600" }}>
                  {savedInsights.length > 0 ? t("coaching.regenerate") : t("coaching.generate")}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Error */}
        {error && (
          <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center", marginBottom: 16, paddingHorizontal: 16 }}>
            {error}
          </Text>
        )}

        {/* Loading saved */}
        {isLoadingSaved && (
          <View className="items-center mt-8">
            <ActivityIndicator size="large" color="#00E5C7" />
          </View>
        )}

        {/* Empty state */}
        {showEmpty && (
          <View className="items-center mt-8 px-8">
            <Text className="text-bio-muted text-sm text-center" style={{ lineHeight: 20 }}>
              {t("coaching.emptyDescription")}
            </Text>
          </View>
        )}

        {/* Correlation insights — Samband & Mönster */}
        {!isLoadingSaved && correlationInsights.length > 0 && (
          <View className="px-4 gap-3 mb-4">
            <Text
              className="text-bio-muted font-semibold uppercase mb-1"
              style={{ fontSize: 11, letterSpacing: 0.4 }}
            >
              {t("coaching.correlationsPatterns")}
            </Text>
            {correlationInsights.map((insight) => (
              <InsightCard key={insight.id} insight={insight} />
            ))}
          </View>
        )}

        {/* Coaching insights */}
        {!isLoadingSaved && coachingInsights.length > 0 && (
          <View className="px-4 gap-3">
            {newInsights.length === 0 && (
              <Text
                className="text-bio-muted font-semibold uppercase mb-1"
                style={{ fontSize: 11, letterSpacing: 0.4 }}
              >
                {t("coaching.latestAnalysis", { date: formatDate(coachingInsights[0].generated_at, i18n.language) })}
              </Text>
            )}
            {coachingInsights.map((insight) => (
              <InsightCard key={insight.id} insight={insight} />
            ))}
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}
