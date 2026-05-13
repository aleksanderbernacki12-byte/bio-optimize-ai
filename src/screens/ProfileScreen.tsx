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
  Alert,
  Linking,
  Switch,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import type { TabScreenProps } from "../../App";
import { supabase } from "../services/supabase/client";
import { usePremium } from "../hooks/usePremium";
import { useTranslation } from "react-i18next";
import { changeLanguage, LANGUAGES, type Language } from "../i18n";
import {
  requestNotificationPermissions,
  scheduleActivityReminder,
  cancelActivityReminder,
  isActivityReminderScheduled,
} from "../services/notifications";
import * as Notifications from "expo-notifications";
import OfflineBanner from "../components/OfflineBanner";

type Props = TabScreenProps<"Profile">;

type ProfileData = {
  full_name: string;
  date_of_birth: string;
  biological_sex: "male" | "female" | "other" | "";
  height_cm: string;
  weight_kg: string;
};

const SEX_OPTIONS: { value: "male" | "female" | "other"; labelKey: string }[] = [
  { value: "male", labelKey: "profile.male" },
  { value: "female", labelKey: "profile.female" },
  { value: "other", labelKey: "profile.other" },
];

export default function ProfileScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const { isPremium } = usePremium();
  const [form, setForm] = useState<ProfileData>({
    full_name: "",
    date_of_birth: "",
    biological_sex: "",
    height_cm: "",
    weight_kg: "",
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<string>("undetermined");

  useEffect(() => {
    Notifications.getPermissionsAsync().then(({ status }) => setNotificationPermission(status));
    isActivityReminderScheduled().then(setNotificationsEnabled);
  }, []);

  async function handleNotificationToggle(value: boolean) {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") {
      await requestNotificationPermissions();
      const { status: newStatus } = await Notifications.getPermissionsAsync();
      setNotificationPermission(newStatus);
      if (newStatus !== "granted") {
        Linking.openSettings();
        return;
      }
    }
    if (value) {
      await scheduleActivityReminder();
    } else {
      await cancelActivityReminder();
    }
    setNotificationsEnabled(value);
  }

  useEffect(() => {
    async function loadProfile() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;

        const { data, error } = await supabase
          .from("user_profiles")
          .select("full_name, date_of_birth, biological_sex, height_cm, weight_kg")
          .eq("id", user.id)
          .single();

        if (error && error.code !== "PGRST116") throw error;

        if (data) {
          setForm({
            full_name: data.full_name ?? "",
            date_of_birth: data.date_of_birth ?? "",
            biological_sex: (data.biological_sex as ProfileData["biological_sex"]) ?? "",
            height_cm: data.height_cm != null ? String(data.height_cm) : "",
            weight_kg: data.weight_kg != null ? String(data.weight_kg) : "",
          });
        }
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Kunde inte ladda profil.");
      } finally {
        setIsLoading(false);
      }
    }
    loadProfile();
  }, []);

  async function handleSignOut() {
    await supabase.auth.signOut();
  }

  function handleDeleteAccount() {
    Alert.alert(
      t("profile.deleteAccountTitle"),
      t("profile.deleteAccountMessage"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("profile.deleteAccount"),
          style: "destructive",
          onPress: () => {
            Alert.alert(
              t("profile.deleteAccountConfirmTitle"),
              t("profile.deleteAccountConfirmMessage"),
              [
                { text: t("common.cancel"), style: "cancel" },
                {
                  text: t("common.confirm"),
                  style: "destructive",
                  onPress: async () => {
                    const { data: { user } } = await supabase.auth.getUser();
                    if (user) {
                      const { data: docs } = await supabase
                        .from("health_documents")
                        .select("id")
                        .eq("user_id", user.id);
                      const docIds = (docs ?? []).map((d) => d.id);
                      if (docIds.length > 0) {
                        await supabase.from("health_metrics").delete().in("document_id", docIds);
                      }
                      await Promise.allSettled([
                        supabase.from("coaching_insights").delete().eq("user_id", user.id),
                        supabase.from("activity_logs").delete().eq("user_id", user.id),
                        supabase.from("health_documents").delete().eq("user_id", user.id),
                        supabase.from("biomarker_logs").delete().eq("user_id", user.id),
                        supabase.from("bio_age_estimates").delete().eq("user_id", user.id),
                        supabase.from("user_profiles").delete().eq("id", user.id),
                      ]);
                      // Delete the auth user so no trace remains (GDPR)
                      await supabase.functions.invoke("delete-user");
                    }
                    await supabase.auth.signOut();
                  },
                },
              ]
            );
          },
        },
      ]
    );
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

      const heightNum = form.height_cm ? parseFloat(form.height_cm) : null;
      const weightNum = form.weight_kg ? parseFloat(form.weight_kg) : null;

      const { error } = await supabase.from("user_profiles").upsert({
        id: user.id,
        email: user.email,
        full_name: form.full_name.trim(),
        date_of_birth: form.date_of_birth || null,
        biological_sex: form.biological_sex || null,
        height_cm: heightNum,
        weight_kg: weightNum,
      });

      if (error) throw new Error(error.message);
      setSaved(true);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("profile.couldNotSave"));
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-bio-dark items-center justify-center">
        <ActivityIndicator size="large" color="#00E5C7" />
      </SafeAreaView>
    );
  }

  const initial = form.full_name?.trim().charAt(0).toUpperCase() ?? "?";

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      <OfflineBanner />
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={{ paddingBottom: 120 }}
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
            <Text className="text-bio-text font-semibold" style={{ fontSize: 15 }}>{t("profile.title")}</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* Avatar + name */}
          <View className="flex-row items-center gap-4 px-5 pb-6">
            <View
              style={{
                width: 64, height: 64, borderRadius: 999,
                backgroundColor: "#00211d",
                borderWidth: 2, borderColor: "#00E5C7",
                alignItems: "center", justifyContent: "center",
              }}
            >
              <Text style={{ color: "#00E5C7", fontSize: 26, fontWeight: "700", letterSpacing: -0.5 }}>
                {initial}
              </Text>
            </View>
            <View>
              <Text
                className="text-bio-text font-bold"
                style={{ fontSize: 22, letterSpacing: -0.5 }}
              >
                {form.full_name || "—"}
              </Text>
            </View>
          </View>

          {/* Profilinformation section */}
          <View className="px-4 mb-5">
            <Text
              className="text-bio-muted font-semibold uppercase mb-2 px-1"
              style={{ fontSize: 11, letterSpacing: 0.4 }}
            >
              {t("profile.sectionInfo")}
            </Text>
            <View
              className="rounded-[18px] overflow-hidden"
              style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            >
              {/* Fullständigt namn */}
              <View style={{ padding: 16, borderBottomWidth: 0.5, borderBottomColor: "#1e2028" }}>
                <Text
                  className="text-bio-muted font-semibold uppercase mb-1"
                  style={{ fontSize: 11, letterSpacing: 0.3 }}
                >
                  {t("profile.fullName")}
                </Text>
                <TextInput
                  style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "500", padding: 0 }}
                  placeholder={t("profile.fullNamePlaceholder")}
                  placeholderTextColor="#4a4b55"
                  value={form.full_name}
                  onChangeText={(v) => setForm((f) => ({ ...f, full_name: v }))}
                  autoCapitalize="words"
                />
              </View>

              {/* Födelsedatum */}
              <View style={{ padding: 16, borderBottomWidth: 0.5, borderBottomColor: "#1e2028" }}>
                <Text
                  className="text-bio-muted font-semibold uppercase mb-1"
                  style={{ fontSize: 11, letterSpacing: 0.3 }}
                >
                  {t("profile.dateOfBirth")}
                </Text>
                <TextInput
                  style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "500", padding: 0 }}
                  placeholder={t("profile.dateOfBirthPlaceholder")}
                  placeholderTextColor="#4a4b55"
                  value={form.date_of_birth}
                  onChangeText={(v) => setForm((f) => ({ ...f, date_of_birth: v }))}
                  keyboardType="numeric"
                  maxLength={10}
                />
              </View>

              {/* Biologiskt kön */}
              <View style={{ padding: 16, borderBottomWidth: 0.5, borderBottomColor: "#1e2028" }}>
                <Text
                  className="text-bio-muted font-semibold uppercase mb-2"
                  style={{ fontSize: 11, letterSpacing: 0.3 }}
                >
                  {t("profile.biologicalSex")}
                </Text>
                <View className="flex-row gap-2">
                  {SEX_OPTIONS.map((opt) => {
                    const selected = form.biological_sex === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        style={{
                          flex: 1, paddingVertical: 10, borderRadius: 999,
                          alignItems: "center",
                          borderWidth: 1,
                          borderColor: selected ? "#00E5C7" : "#1e2028",
                          backgroundColor: selected ? "rgba(0,229,199,0.10)" : "transparent",
                        }}
                        onPress={() => setForm((f) => ({ ...f, biological_sex: opt.value }))}
                      >
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: "600",
                            color: selected ? "#00E5C7" : "#8a8b91",
                          }}
                        >
                          {t(opt.labelKey)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Längd + Vikt */}
              <View style={{ flexDirection: "row" }}>
                <View style={{ flex: 1, padding: 16, borderRightWidth: 0.5, borderRightColor: "#1e2028" }}>
                  <Text
                    className="text-bio-muted font-semibold uppercase mb-1"
                    style={{ fontSize: 11, letterSpacing: 0.3 }}
                  >
                    {t("profile.height")}
                  </Text>
                  <View className="flex-row items-baseline gap-1">
                    <TextInput
                      style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "500", padding: 0 }}
                      placeholder="178"
                      placeholderTextColor="#4a4b55"
                      value={form.height_cm}
                      onChangeText={(v) => setForm((f) => ({ ...f, height_cm: v }))}
                      keyboardType="decimal-pad"
                      maxLength={5}
                    />
                    <Text className="text-bio-muted" style={{ fontSize: 12 }}>cm</Text>
                  </View>
                </View>
                <View style={{ flex: 1, padding: 16 }}>
                  <Text
                    className="text-bio-muted font-semibold uppercase mb-1"
                    style={{ fontSize: 11, letterSpacing: 0.3 }}
                  >
                    {t("profile.weight")}
                  </Text>
                  <View className="flex-row items-baseline gap-1">
                    <TextInput
                      style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "500", padding: 0 }}
                      placeholder="75"
                      placeholderTextColor="#4a4b55"
                      value={form.weight_kg}
                      onChangeText={(f) => setForm((s) => ({ ...s, weight_kg: f }))}
                      keyboardType="decimal-pad"
                      maxLength={5}
                    />
                    <Text className="text-bio-muted" style={{ fontSize: 12 }}>kg</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>

          {/* Save button */}
          <View className="px-4 mb-6">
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
                  {t("profile.saveProfile")}
                </Text>
              )}
            </TouchableOpacity>

            {saved && (
              <Text style={{ color: "#00E5C7", fontSize: 13, textAlign: "center", marginTop: 12 }}>
                {t("profile.profileSaved")}
              </Text>
            )}
            {error && (
              <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center", marginTop: 12 }}>
                {error}
              </Text>
            )}
          </View>

          {/* Konto-section */}
          <View className="px-4 mb-5">
            <Text
              className="text-bio-muted font-semibold uppercase mb-2 px-1"
              style={{ fontSize: 11, letterSpacing: 0.4 }}
            >
              {t("profile.sectionAccount")}
            </Text>
            <View
              className="rounded-[18px] overflow-hidden"
              style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            >
              {/* Prenumeration */}
              <TouchableOpacity
                onPress={() => !isPremium && navigation.navigate("Upgrade", {})}
                activeOpacity={isPremium ? 1 : 0.7}
                style={{
                  flexDirection: "row", alignItems: "center", justifyContent: "space-between",
                  padding: 16, borderBottomWidth: 0.5, borderBottomColor: "#1e2028",
                }}
              >
                <Text style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "500" }}>
                  {t("profile.subscription")}
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <View style={{
                    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999,
                    backgroundColor: isPremium ? "rgba(0,229,199,0.12)" : "rgba(138,139,145,0.12)",
                  }}>
                    <Text style={{
                      fontSize: 12, fontWeight: "600",
                      color: isPremium ? "#00E5C7" : "#8a8b91",
                    }}>
                      {isPremium ? t("profile.premium") : t("profile.free")}
                    </Text>
                  </View>
                  {!isPremium && (
                    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                      <Path d="M9 5l7 7-7 7" stroke="#8a8b91" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  )}
                </View>
              </TouchableOpacity>

              {/* Notifikationer */}
              <View
                style={{
                  flexDirection: "row", alignItems: "center", justifyContent: "space-between",
                  padding: 16,
                }}
              >
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "500" }}>
                    {t("profile.notifications")}
                  </Text>
                  <Text style={{ color: "#8a8b91", fontSize: 12, marginTop: 2 }}>
                    {notificationPermission === "denied"
                      ? t("profile.notificationsPermissionDenied")
                      : t("profile.notificationsSubtitle")}
                  </Text>
                </View>
                <Switch
                  value={notificationsEnabled}
                  onValueChange={handleNotificationToggle}
                  trackColor={{ false: "#252630", true: "#00E5C7" }}
                  thumbColor="#fff"
                  ios_backgroundColor="#252630"
                />
              </View>
            </View>
          </View>

          {/* Språk */}
          <View className="px-4 mb-5">
            <Text
              className="text-bio-muted font-semibold uppercase mb-2 px-1"
              style={{ fontSize: 11, letterSpacing: 0.4 }}
            >
              {t("profile.sectionLanguage")}
            </Text>
            <View
              className="rounded-[18px] overflow-hidden"
              style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028", flexDirection: "row" }}
            >
              {LANGUAGES.map((lang, index) => {
                const selected = i18n.language === lang.code;
                return (
                  <TouchableOpacity
                    key={lang.code}
                    onPress={() => changeLanguage(lang.code)}
                    style={{
                      flex: 1,
                      paddingVertical: 14,
                      alignItems: "center",
                      borderRightWidth: index < LANGUAGES.length - 1 ? 0.5 : 0,
                      borderRightColor: "#1e2028",
                      backgroundColor: selected ? "rgba(0,229,199,0.08)" : "transparent",
                    }}
                  >
                    <Text style={{ fontSize: 20, marginBottom: 4 }}>{lang.flag}</Text>
                    <Text style={{
                      fontSize: 13, fontWeight: "600",
                      color: selected ? "#00E5C7" : "#8a8b91",
                    }}>
                      {lang.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Juridik */}
          <View className="px-4 mb-5">
            <Text
              className="text-bio-muted font-semibold uppercase mb-2 px-1"
              style={{ fontSize: 11, letterSpacing: 0.4 }}
            >
              {t("legal.sectionTitle")}
            </Text>
            <View
              className="rounded-[18px] overflow-hidden"
              style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            >
              {(["disclaimer", "privacy", "terms"] as const).map((type, index, arr) => {
                const labelKey = type === "disclaimer"
                  ? "legal.disclaimerTitle"
                  : type === "privacy"
                  ? "legal.privacyTitle"
                  : "legal.termsTitle";
                return (
                  <TouchableOpacity
                    key={type}
                    onPress={() => navigation.navigate("Legal", { type })}
                    style={{
                      flexDirection: "row", alignItems: "center", justifyContent: "space-between",
                      padding: 16,
                      borderBottomWidth: index < arr.length - 1 ? 0.5 : 0,
                      borderBottomColor: "#1e2028",
                    }}
                  >
                    <Text style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "500" }}>
                      {t(labelKey)}
                    </Text>
                    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                      <Path d="M9 18l6-6-6-6" stroke="#4a4b55" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Logga ut */}
          <View className="px-4 mb-4">
            <TouchableOpacity
              onPress={handleSignOut}
              style={{
                height: 52, borderRadius: 999,
                borderWidth: 1, borderColor: "#1e2028",
                alignItems: "center", justifyContent: "center",
                backgroundColor: "#16171f",
              }}
            >
              <Text style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "600" }}>
                {t("profile.signOut")}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Radera konto */}
          <View className="px-4 mb-8">
            <TouchableOpacity onPress={handleDeleteAccount} style={{ alignItems: "center", paddingVertical: 12 }}>
              <Text style={{ color: "#ff5d6c", fontSize: 14, fontWeight: "500" }}>
                {t("profile.deleteAccount")}
              </Text>
            </TouchableOpacity>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
