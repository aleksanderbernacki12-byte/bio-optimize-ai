import { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { supabase } from "../services/supabase/client";
import { fetchTodayHealth, healthAvailable } from "../services/health";
import { useTranslation } from "react-i18next";
import OfflineBanner from "../components/OfflineBanner";

type Props = NativeStackScreenProps<RootStackParamList, "Activity">;

type Field = {
  key: keyof FormState;
  label: string;
  unit: string;
  placeholder: string;
  decimal?: boolean;
};

type FormState = {
  hrv: string;
  resting_heart_rate: string;
  sleep_hours: string;
  sleep_quality: string;
  steps: string;
  active_calories: string;
  recorded_at: string;
};

function getFields(t: (k: string) => string): Field[] {
  return [
    { key: "hrv", label: t("activity.hrv"), unit: "ms", placeholder: "45" },
    { key: "resting_heart_rate", label: t("activity.restingHeartRate"), unit: "bpm", placeholder: "60" },
    { key: "sleep_hours", label: t("activity.sleepHours"), unit: "h", placeholder: "7.5", decimal: true },
    { key: "sleep_quality", label: t("activity.sleepScore"), unit: "/10", placeholder: "7" },
    { key: "steps", label: t("activity.steps"), unit: "st", placeholder: "8000" },
    { key: "active_calories", label: t("activity.activeCalories"), unit: "kcal", placeholder: "400" },
  ];
}

// Keys that Apple Health can populate (not sleep_quality — that's subjective)
const HEALTH_KEYS: Array<keyof FormState> = [
  "hrv",
  "resting_heart_rate",
  "sleep_hours",
  "steps",
  "active_calories",
];

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function HeartIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 21C12 21 3 14.5 3 8.5C3 5.42 5.42 3 8.5 3C10.24 3 11.91 3.81 13 5.08C14.09 3.81 15.76 3 17.5 3C20.58 3 23 5.42 23 8.5C23 14.5 12 21 12 21Z"
        fill="#ff6b81"
      />
    </Svg>
  );
}

export default function ActivityScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const FIELDS = getFields(t);
  const [form, setForm] = useState<FormState>({
    hrv: "",
    resting_heart_rate: "",
    sleep_hours: "",
    sleep_quality: "",
    steps: "",
    active_calories: "",
    recorded_at: todayISO(),
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [healthPermissionDenied, setHealthPermissionDenied] = useState(false);

  useEffect(() => {
    if (healthAvailable) handleHealthSync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function update(key: keyof FormState, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
  }

  async function handleHealthSync() {
    setIsSyncing(true);
    setSyncError(null);
    setHealthPermissionDenied(false);
    try {
      const data = await fetchTodayHealth();
      if (!data) {
        setHealthPermissionDenied(true);
        setSyncError(t("activity.noData"));
        return;
      }
      setForm((f) => ({
        ...f,
        hrv: data.hrv != null ? String(data.hrv) : f.hrv,
        resting_heart_rate:
          data.resting_heart_rate != null
            ? String(data.resting_heart_rate)
            : f.resting_heart_rate,
        sleep_hours:
          data.sleep_hours != null ? String(data.sleep_hours) : f.sleep_hours,
        steps: data.steps != null ? String(data.steps) : f.steps,
        active_calories:
          data.active_calories != null
            ? String(data.active_calories)
            : f.active_calories,
      }));
      setSyncedAt(
        new Date().toLocaleTimeString(i18n.language, {
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    } catch {
      setSyncError(
        Platform.OS === "ios"
          ? t("activity.couldNotReadApple")
          : t("activity.couldNotReadHealth")
      );
    } finally {
      setIsSyncing(false);
    }
  }

  async function handleSave() {
    setIsSaving(true);
    setError(null);
    setSaved(false);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error(t("profile.notLoggedIn"));

      const toNum = (v: string) => (v.trim() ? parseFloat(v) : null);
      const toInt = (v: string) => (v.trim() ? parseInt(v, 10) : null);

      const sleepQuality = toNum(form.sleep_quality);
      if (sleepQuality !== null && (sleepQuality < 0 || sleepQuality > 10)) {
        throw new Error(t("activity.sleepScoreError"));
      }

      const { error } = await supabase.from("activity_logs").insert({
        user_id: user.id,
        hrv: toNum(form.hrv),
        resting_heart_rate: toNum(form.resting_heart_rate),
        sleep_hours: toNum(form.sleep_hours),
        sleep_quality: sleepQuality,
        steps: toInt(form.steps),
        active_calories: toNum(form.active_calories),
        recorded_at: form.recorded_at || todayISO(),
      });

      if (error) throw new Error(error.message);
      setSaved(true);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("profile.couldNotSave"));
    } finally {
      setIsSaving(false);
    }
  }

  const today = new Date().toLocaleDateString(i18n.language, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const capitalizeFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  const syncedFieldCount = HEALTH_KEYS.filter((k) => form[k] !== "").length;

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      <OfflineBanner />
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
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
            <Text className="text-bio-text font-semibold" style={{ fontSize: 15 }}>Logga aktivitet</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* Date heading */}
          <View className="px-5 mb-5">
            <Text className="text-bio-text font-bold" style={{ fontSize: 28, letterSpacing: -0.7 }}>Idag</Text>
            <Text className="text-bio-muted mt-0.5" style={{ fontSize: 13 }}>
              {capitalizeFirst(today)}
            </Text>
          </View>

          {/* Health sync card */}
          <View className="px-4 mb-4">
              <View
                style={{
                  backgroundColor: "#16171f",
                  borderWidth: 0.5,
                  borderColor: "#1e2028",
                  borderRadius: 18,
                  padding: 16,
                }}
              >
                <View className="flex-row items-center justify-between mb-3">
                  <View className="flex-row items-center gap-2">
                    <View
                      style={{
                        width: 32, height: 32, borderRadius: 8,
                        backgroundColor: "rgba(255,107,129,0.12)",
                        alignItems: "center", justifyContent: "center",
                      }}
                    >
                      <HeartIcon />
                    </View>
                    <View>
                      <Text
                        className="text-bio-text font-semibold"
                        style={{ fontSize: 14 }}
                      >
                        {Platform.OS === "ios" ? t("activity.appleHealth") : t("activity.healthConnect")}
                      </Text>
                      {syncedAt ? (
                        <Text
                          className="text-bio-muted"
                          style={{ fontSize: 11 }}
                        >
                          Synkad kl. {syncedAt} · {syncedFieldCount} fält ifyllda
                        </Text>
                      ) : (
                        <Text
                          className="text-bio-muted"
                          style={{ fontSize: 11 }}
                        >
                          Auto-fyll HRV, puls, steg och sömn
                        </Text>
                      )}
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={healthAvailable ? handleHealthSync : undefined}
                    disabled={isSyncing || !healthAvailable}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                      borderRadius: 999,
                      backgroundColor: healthAvailable
                        ? "rgba(255,107,129,0.12)"
                        : "rgba(255,255,255,0.04)",
                      borderWidth: 0.5,
                      borderColor: healthAvailable ? "rgba(255,107,129,0.3)" : "#1e2028",
                    }}
                    activeOpacity={0.7}
                  >
                    {isSyncing ? (
                      <ActivityIndicator size="small" color="#ff6b81" />
                    ) : (
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "600",
                          color: healthAvailable ? "#ff6b81" : "#4a4b55",
                        }}
                      >
                        {healthAvailable
                          ? syncedAt
                            ? t("activity.syncAgain")
                            : t("activity.sync")
                          : t("common.notAvailable")}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>

                {!healthAvailable && (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      backgroundColor: "rgba(255,181,71,0.08)",
                      borderRadius: 10,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                    }}
                  >
                    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
                      <Path
                        d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
                        stroke="#ffb547" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
                      />
                    </Svg>
                    <Text style={{ color: "#ffb547", fontSize: 11, fontWeight: "500", flex: 1 }}>
                      Kräver en custom dev-build (inte Expo Go) för att läsa från{" "}
                      {Platform.OS === "ios" ? "HealthKit." : "Health Connect."}
                    </Text>
                  </View>
                )}

                {healthPermissionDenied && (
                  <View
                    style={{
                      marginTop: 10,
                      backgroundColor: "rgba(245,158,11,0.08)",
                      borderRadius: 10,
                      padding: 12,
                      gap: 8,
                    }}
                  >
                    <Text style={{ color: "#F59E0B", fontSize: 12, lineHeight: 17 }}>
                      {t("activity.noData")} {t("activity.permissionDeniedHint")}
                    </Text>
                    <TouchableOpacity
                      onPress={() => Linking.openSettings()}
                      style={{
                        alignSelf: "flex-start",
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor: "rgba(245,158,11,0.15)",
                        borderWidth: 1,
                        borderColor: "rgba(245,158,11,0.4)",
                      }}
                    >
                      <Text style={{ color: "#F59E0B", fontSize: 12, fontWeight: "600" }}>
                        {t("activity.openSettings")}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
                {!healthPermissionDenied && syncError && (
                  <Text
                    style={{ color: "#ff5d6c", fontSize: 12, marginTop: 8 }}
                  >
                    {syncError}
                  </Text>
                )}
              </View>
            </View>

          {/* Datum input */}
          <View className="px-4 mb-4">
            <View
              className="rounded-[18px] p-4"
              style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            >
              <Text
                className="text-bio-muted font-semibold uppercase mb-2"
                style={{ fontSize: 11, letterSpacing: 0.4 }}
              >
                Datum (ÅÅÅÅ-MM-DD)
              </Text>
              <TextInput
                style={{ color: "#f4f5f8", fontSize: 15, paddingVertical: 0 }}
                value={form.recorded_at}
                onChangeText={(v) => update("recorded_at", v)}
                placeholder={todayISO()}
                placeholderTextColor="#4a4b55"
                keyboardType="numeric"
                maxLength={10}
              />
            </View>
          </View>

          {/* Metric cards 2-up grid */}
          <View
            className="px-4"
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}
          >
            {FIELDS.map((field) => {
              const val = parseFloat(form[field.key]);
              const maxVal =
                field.key === "sleep_hours" ? 10
                : field.key === "sleep_quality" ? 10
                : field.key === "steps" ? 15000
                : field.key === "active_calories" ? 1500
                : field.key === "hrv" ? 100
                : 80;
              const pct = !isNaN(val) ? Math.min(1, Math.max(0, val / maxVal)) : 0;
              const isSyncedField = HEALTH_KEYS.includes(field.key) && form[field.key] !== "" && syncedAt;

              return (
                <View
                  key={field.key}
                  className="rounded-[18px] p-3.5"
                  style={{
                    width: "48.5%",
                    backgroundColor: "#16171f",
                    borderWidth: 0.5,
                    borderColor: isSyncedField ? "rgba(255,107,129,0.25)" : "#1e2028",
                  }}
                >
                  <View className="flex-row items-center justify-between mb-0.5">
                    <Text
                      className="text-bio-muted font-semibold uppercase"
                      style={{ fontSize: 11, letterSpacing: 0.4 }}
                    >
                      {field.label}
                    </Text>
                    {isSyncedField && (
                      <View
                        style={{
                          width: 6, height: 6, borderRadius: 3,
                          backgroundColor: "#ff6b81",
                        }}
                      />
                    )}
                  </View>
                  <View className="flex-row items-baseline gap-1 mt-1.5 mb-3">
                    <TextInput
                      style={{
                        color: "#f4f5f8",
                        fontSize: 26,
                        fontWeight: "700",
                        letterSpacing: -0.7,
                        lineHeight: 28,
                        padding: 0,
                        minWidth: 48,
                      }}
                      placeholder={field.placeholder}
                      placeholderTextColor="#4a4b55"
                      value={form[field.key]}
                      onChangeText={(v) => update(field.key, v)}
                      keyboardType={field.decimal ? "decimal-pad" : "number-pad"}
                      maxLength={6}
                    />
                    <Text className="text-bio-muted" style={{ fontSize: 12 }}>
                      {field.unit}
                    </Text>
                  </View>
                  {/* Progress bar */}
                  <View
                    style={{
                      height: 4, borderRadius: 99,
                      backgroundColor: "rgba(255,255,255,0.05)",
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        height: "100%",
                        width: `${pct * 100}%`,
                        backgroundColor: isSyncedField ? "#ff6b81" : "#00E5C7",
                        borderRadius: 99,
                      }}
                    />
                  </View>
                </View>
              );
            })}
          </View>

          {/* Save button */}
          <View className="px-4 mt-5">
            <TouchableOpacity
              onPress={handleSave}
              disabled={isSaving}
              style={{
                height: 56, borderRadius: 999,
                backgroundColor: isSaving ? "rgba(0,229,199,0.4)" : "#00E5C7",
                alignItems: "center", justifyContent: "center",
                shadowColor: "#00E5C7",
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
                  Spara dagens logg
                </Text>
              )}
            </TouchableOpacity>

            {saved && (
              <Text
                className="text-bio-accent text-sm text-center mt-3"
                style={{ fontSize: 13 }}
              >
                Aktivitet sparad ✓
              </Text>
            )}
            {error && (
              <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center", marginTop: 12 }}>
                {error}
              </Text>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
