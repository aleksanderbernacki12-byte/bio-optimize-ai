import { useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  useWindowDimensions,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import * as SecureStore from "expo-secure-store";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { supabase } from "../services/supabase/client";
import { useTranslation } from "react-i18next";

type Props = NativeStackScreenProps<RootStackParamList, "Onboarding">;

function WelcomeIllustration() {
  return (
    <Svg width={180} height={180} viewBox="0 0 180 180">
      <Circle cx={90} cy={90} r={80} stroke="rgba(0,229,199,0.08)" strokeWidth={1.5} fill="none" />
      <Circle cx={90} cy={90} r={62} stroke="rgba(0,229,199,0.12)" strokeWidth={1.5} fill="none" />
      <Circle cx={90} cy={90} r={44} stroke="rgba(0,229,199,0.18)" strokeWidth={2} fill="none" />
      <Circle cx={90} cy={90} r={26} fill="rgba(0,229,199,0.10)" />
      <Path d="M82 68 Q90 78 98 68 Q106 58 114 68" stroke="#00E5C7" strokeWidth={2} fill="none" strokeLinecap="round" />
      <Path d="M82 112 Q90 102 98 112 Q106 122 114 112" stroke="#00E5C7" strokeWidth={2} fill="none" strokeLinecap="round" />
      <Path d="M88 68 L88 112" stroke="rgba(0,229,199,0.3)" strokeWidth={1} strokeDasharray="3,4" />
      <Path d="M98 68 L98 112" stroke="rgba(0,229,199,0.3)" strokeWidth={1} strokeDasharray="3,4" />
      <Path d="M88 80 L98 80" stroke="#00E5C7" strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M88 90 L98 90" stroke="#00E5C7" strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M88 100 L98 100" stroke="#00E5C7" strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}

function HowToIllustration() {
  return (
    <Svg width={180} height={180} viewBox="0 0 180 180">
      <Circle cx={90} cy={90} r={80} stroke="rgba(167,139,250,0.08)" strokeWidth={1.5} fill="none" />
      <Circle cx={90} cy={90} r={60} stroke="rgba(167,139,250,0.12)" strokeWidth={1.5} fill="none" />
      <Circle cx={90} cy={90} r={40} fill="rgba(167,139,250,0.08)" />
      <Path d="M90 112 L90 72 M76 86 L90 72 L104 86" stroke="#A78BFA" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export async function markOnboardingDone(userId: string) {
  await SecureStore.setItemAsync(`onboarding_${userId}`, "done");
}

const SLIDE_IDS = ["welcome", "howto", "name", "dob", "sex", "height", "weight"] as const;
type SlideId = typeof SLIDE_IDS[number];

export default function OnboardingScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(0);
  const [consentGiven, setConsentGiven] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [fieldError, setFieldError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    date_of_birth: "",
    biological_sex: "" as "male" | "female" | "other" | "",
    height_cm: "",
    weight_kg: "",
  });
  const listRef = useRef<FlatList>(null);

  const SLIDES: { id: SlideId }[] = SLIDE_IDS.map((id) => ({ id }));
  const isLast = activeIndex === SLIDES.length - 1;
  const isInfoSlide = activeIndex < 2;
  const profileStep = activeIndex >= 2 ? activeIndex - 1 : 0; // 1-5
  const totalProfileSteps = 5;

  const stepLabel = isInfoSlide
    ? `0${activeIndex + 1} / 02`
    : `${profileStep} / ${totalProfileSteps}`;

  function validate(): boolean {
    setFieldError("");
    const id = SLIDES[activeIndex].id;
    if (id === "name" && !form.full_name.trim()) {
      setFieldError(t("onboarding.name.error"));
      return false;
    }
    if (id === "dob" && !/^\d{4}-\d{2}-\d{2}$/.test(form.date_of_birth)) {
      setFieldError(t("onboarding.dob.error"));
      return false;
    }
    if (id === "sex" && !form.biological_sex) {
      setFieldError(t("onboarding.sex.error"));
      return false;
    }
    if (id === "height") {
      const h = parseFloat(form.height_cm);
      if (!form.height_cm || isNaN(h) || h < 50 || h > 280) {
        setFieldError(t("onboarding.heightStep.error"));
        return false;
      }
    }
    if (id === "weight") {
      const w = parseFloat(form.weight_kg);
      if (!form.weight_kg || isNaN(w) || w < 20 || w > 500) {
        setFieldError(t("onboarding.weightStep.error"));
        return false;
      }
    }
    return true;
  }

  function scrollTo(index: number) {
    listRef.current?.scrollToIndex({ index, animated: true });
  }

  function goToNext() {
    if (!isInfoSlide && !validate()) return;
    if (activeIndex < SLIDES.length - 1) scrollTo(activeIndex + 1);
  }

  function goBack() {
    if (activeIndex > 0) scrollTo(activeIndex - 1);
  }

  async function finish() {
    if (!validate()) return;
    if (!consentGiven) { setConsentError(true); return; }
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from("user_profiles").upsert({
          id: user.id,
          full_name: form.full_name.trim(),
          date_of_birth: form.date_of_birth || null,
          biological_sex: form.biological_sex || null,
          height_cm: parseFloat(form.height_cm) || null,
          weight_kg: parseFloat(form.weight_kg) || null,
        });
        await markOnboardingDone(user.id);
        await SecureStore.setItemAsync(`gdpr_consent_${user.id}`, new Date().toISOString());
      }
      navigation.replace("Tabs", { screen: "Home" });
    } finally {
      setSaving(false);
    }
  }

  const SEX_OPTIONS = [
    { value: "male" as const, label: t("profile.male") },
    { value: "female" as const, label: t("profile.female") },
    { value: "other" as const, label: t("profile.other") },
  ];

  function renderSlide(id: SlideId) {
    switch (id) {
      case "welcome":
        return (
          <>
            <View style={{ marginBottom: 32 }}>
              <WelcomeIllustration />
            </View>
            <Text style={{ color: "#00E5C7", fontSize: 32, fontWeight: "700", textAlign: "center", letterSpacing: -0.8, marginBottom: 8 }}>
              {t("onboarding.welcome.title")}
            </Text>
            <Text style={{ color: "#f4f5f8", fontSize: 17, fontWeight: "600", textAlign: "center", marginBottom: 16 }}>
              {t("onboarding.welcome.subtitle")}
            </Text>
            <Text style={{ color: "#8a8b91", fontSize: 15, textAlign: "center", lineHeight: 23 }}>
              {t("onboarding.welcome.body")}
            </Text>
          </>
        );

      case "howto":
        return (
          <>
            <View style={{ marginBottom: 28 }}>
              <HowToIllustration />
            </View>
            <Text style={{ color: "#f4f5f8", fontSize: 28, fontWeight: "700", textAlign: "center", letterSpacing: -0.7, marginBottom: 4 }}>
              {t("onboarding.howto.title")}
            </Text>
            <Text style={{ color: "#8a8b91", fontSize: 14, textAlign: "center", marginBottom: 24 }}>
              {t("onboarding.howto.subtitle")}
            </Text>
            {([
              { icon: "📋", titleKey: "onboarding.howto.step1Title", descKey: "onboarding.howto.step1Desc" },
              { icon: "🔬", titleKey: "onboarding.howto.step2Title", descKey: "onboarding.howto.step2Desc" },
              { icon: "💡", titleKey: "onboarding.howto.step3Title", descKey: "onboarding.howto.step3Desc" },
            ] as const).map((step, i) => (
              <View
                key={i}
                style={{ flexDirection: "row", alignItems: "flex-start", backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028", borderRadius: 18, padding: 16, marginBottom: 10, width: "100%" }}
              >
                <Text style={{ fontSize: 24, marginRight: 14 }}>{step.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: "#f4f5f8", fontWeight: "700", fontSize: 14, marginBottom: 3 }}>
                    {t(step.titleKey)}
                  </Text>
                  <Text style={{ color: "#8a8b91", fontSize: 13, lineHeight: 19 }}>
                    {t(step.descKey)}
                  </Text>
                </View>
              </View>
            ))}
          </>
        );

      case "name":
        return (
          <>
            <Text style={{ color: "#f4f5f8", fontSize: 28, fontWeight: "700", textAlign: "center", letterSpacing: -0.7, marginBottom: 8 }}>
              {t("onboarding.name.title")}
            </Text>
            <Text style={{ color: "#8a8b91", fontSize: 14, textAlign: "center", marginBottom: 40 }}>
              {t("onboarding.name.subtitle")}
            </Text>
            <TextInput
              style={{
                width: "100%",
                backgroundColor: "#16171f",
                borderWidth: 1,
                borderColor: fieldError ? "#ff5d6c" : form.full_name ? "#00E5C7" : "#1e2028",
                borderRadius: 14,
                padding: 18,
                color: "#f4f5f8",
                fontSize: 18,
                fontWeight: "600",
              }}
              placeholder={t("onboarding.name.placeholder")}
              placeholderTextColor="#4a4b55"
              value={form.full_name}
              onChangeText={(v) => { setForm((f) => ({ ...f, full_name: v })); setFieldError(""); }}
              autoFocus
              returnKeyType="next"
              onSubmitEditing={goToNext}
            />
            {!!fieldError && (
              <Text style={{ color: "#ff5d6c", fontSize: 13, marginTop: 10, textAlign: "center" }}>{fieldError}</Text>
            )}
          </>
        );

      case "dob":
        return (
          <>
            <Text style={{ color: "#f4f5f8", fontSize: 28, fontWeight: "700", textAlign: "center", letterSpacing: -0.7, marginBottom: 8 }}>
              {t("onboarding.dob.title")}
            </Text>
            <Text style={{ color: "#8a8b91", fontSize: 14, textAlign: "center", marginBottom: 40 }}>
              {t("onboarding.dob.subtitle")}
            </Text>
            <TextInput
              style={{
                width: "100%",
                backgroundColor: "#16171f",
                borderWidth: 1,
                borderColor: fieldError ? "#ff5d6c" : form.date_of_birth ? "#00E5C7" : "#1e2028",
                borderRadius: 14,
                padding: 18,
                color: "#f4f5f8",
                fontSize: 18,
                fontWeight: "600",
                textAlign: "center",
                letterSpacing: 2,
              }}
              placeholder={t("onboarding.dob.placeholder")}
              placeholderTextColor="#4a4b55"
              value={form.date_of_birth}
              onChangeText={(v) => {
                const digits = v.replace(/\D/g, "").slice(0, 8);
                let formatted = digits;
                if (digits.length > 6) formatted = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
                else if (digits.length > 4) formatted = `${digits.slice(0, 4)}-${digits.slice(4)}`;
                setForm((f) => ({ ...f, date_of_birth: formatted }));
                setFieldError("");
              }}
              keyboardType="numeric"
              maxLength={10}
              autoFocus
              returnKeyType="next"
              onSubmitEditing={goToNext}
            />
            {!!fieldError && (
              <Text style={{ color: "#ff5d6c", fontSize: 13, marginTop: 10, textAlign: "center" }}>{fieldError}</Text>
            )}
          </>
        );

      case "sex":
        return (
          <>
            <Text style={{ color: "#f4f5f8", fontSize: 28, fontWeight: "700", textAlign: "center", letterSpacing: -0.7, marginBottom: 8 }}>
              {t("onboarding.sex.title")}
            </Text>
            <Text style={{ color: "#8a8b91", fontSize: 14, textAlign: "center", marginBottom: 40 }}>
              {t("onboarding.sex.subtitle")}
            </Text>
            <View style={{ width: "100%", gap: 12 }}>
              {SEX_OPTIONS.map((opt) => {
                const selected = form.biological_sex === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => { setForm((f) => ({ ...f, biological_sex: opt.value })); setFieldError(""); }}
                    style={{
                      backgroundColor: selected ? "rgba(0,229,199,0.10)" : "#16171f",
                      borderWidth: 1.5,
                      borderColor: selected ? "#00E5C7" : "#1e2028",
                      borderRadius: 14,
                      paddingVertical: 18,
                      alignItems: "center",
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={{ color: selected ? "#00E5C7" : "#8a8b91", fontSize: 16, fontWeight: selected ? "700" : "400" }}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {!!fieldError && (
              <Text style={{ color: "#ff5d6c", fontSize: 13, marginTop: 16, textAlign: "center" }}>{fieldError}</Text>
            )}
          </>
        );

      case "height":
        return (
          <>
            <Text style={{ color: "#f4f5f8", fontSize: 28, fontWeight: "700", textAlign: "center", letterSpacing: -0.7, marginBottom: 8 }}>
              {t("onboarding.heightStep.title")}
            </Text>
            <Text style={{ color: "#8a8b91", fontSize: 14, textAlign: "center", marginBottom: 40 }}>
              {t("onboarding.heightStep.subtitle")}
            </Text>
            <View style={{ width: "100%", flexDirection: "row", alignItems: "center", gap: 12 }}>
              <TextInput
                style={{
                  flex: 1,
                  backgroundColor: "#16171f",
                  borderWidth: 1,
                  borderColor: fieldError ? "#ff5d6c" : form.height_cm ? "#00E5C7" : "#1e2028",
                  borderRadius: 14,
                  padding: 18,
                  color: "#f4f5f8",
                  fontSize: 24,
                  fontWeight: "700",
                  textAlign: "center",
                }}
                placeholder="170"
                placeholderTextColor="#4a4b55"
                value={form.height_cm}
                onChangeText={(v) => { setForm((f) => ({ ...f, height_cm: v })); setFieldError(""); }}
                keyboardType="decimal-pad"
                autoFocus
                returnKeyType="next"
                onSubmitEditing={goToNext}
              />
              <Text style={{ color: "#8a8b91", fontSize: 20, fontWeight: "600", width: 36 }}>cm</Text>
            </View>
            {!!fieldError && (
              <Text style={{ color: "#ff5d6c", fontSize: 13, marginTop: 10, textAlign: "center" }}>{fieldError}</Text>
            )}
          </>
        );

      case "weight":
        return (
          <>
            <Text style={{ color: "#f4f5f8", fontSize: 28, fontWeight: "700", textAlign: "center", letterSpacing: -0.7, marginBottom: 8 }}>
              {t("onboarding.weightStep.title")}
            </Text>
            <Text style={{ color: "#8a8b91", fontSize: 14, textAlign: "center", marginBottom: 40 }}>
              {t("onboarding.weightStep.subtitle")}
            </Text>
            <View style={{ width: "100%", flexDirection: "row", alignItems: "center", gap: 12 }}>
              <TextInput
                style={{
                  flex: 1,
                  backgroundColor: "#16171f",
                  borderWidth: 1,
                  borderColor: fieldError ? "#ff5d6c" : form.weight_kg ? "#00E5C7" : "#1e2028",
                  borderRadius: 14,
                  padding: 18,
                  color: "#f4f5f8",
                  fontSize: 24,
                  fontWeight: "700",
                  textAlign: "center",
                }}
                placeholder="70"
                placeholderTextColor="#4a4b55"
                value={form.weight_kg}
                onChangeText={(v) => { setForm((f) => ({ ...f, weight_kg: v })); setFieldError(""); }}
                keyboardType="decimal-pad"
                autoFocus
                returnKeyType="done"
              />
              <Text style={{ color: "#8a8b91", fontSize: 20, fontWeight: "600", width: 36 }}>kg</Text>
            </View>
            {!!fieldError && (
              <Text style={{ color: "#ff5d6c", fontSize: 13, marginTop: 10, textAlign: "center" }}>{fieldError}</Text>
            )}
          </>
        );
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0a0a0f" }}>
      {/* Top row */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, paddingTop: 12, paddingBottom: 8 }}>
        {!isInfoSlide ? (
          <TouchableOpacity onPress={goBack} style={{ padding: 6 }}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
              <Path d="M19 12H5M5 12l7 7M5 12l7-7" stroke="#8a8b91" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 34 }} />
        )}
        <Text style={{ color: "#00E5C7", fontSize: 13, fontWeight: "700", letterSpacing: 0.5 }}>
          {stepLabel}
        </Text>
        <View style={{ width: 34 }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <FlatList
          ref={listRef}
          data={SLIDES}
          keyExtractor={(s) => s.id}
          horizontal
          pagingEnabled
          scrollEnabled={false}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onMomentumScrollEnd={(e) => {
            const index = Math.round(e.nativeEvent.contentOffset.x / width);
            setActiveIndex(index);
            setFieldError("");
          }}
          renderItem={({ item }) => (
            <View style={{ width, flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
              {renderSlide(item.id)}
            </View>
          )}
        />

        {/* Bottom controls */}
        <View style={{ paddingHorizontal: 24, paddingBottom: 36 }}>
          {/* Progress dots */}
          <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginBottom: 24 }}>
            {SLIDES.map((_, i) => (
              <View
                key={i}
                style={{
                  height: 6,
                  width: i === activeIndex ? 22 : 6,
                  borderRadius: 999,
                  backgroundColor: i === activeIndex ? "#00E5C7" : i < activeIndex ? "rgba(0,229,199,0.3)" : "#1e2028",
                }}
              />
            ))}
          </View>

          {isLast ? (
            <>
              {/* GDPR consent */}
              <TouchableOpacity
                onPress={() => { setConsentGiven(!consentGiven); setConsentError(false); }}
                style={{ flexDirection: "row", alignItems: "flex-start", marginBottom: 16, gap: 12 }}
                activeOpacity={0.7}
              >
                <View style={{
                  width: 22, height: 22, borderRadius: 6, marginTop: 1,
                  borderWidth: 1.5,
                  borderColor: consentGiven ? "#00E5C7" : (consentError ? "#ff5d6c" : "#3a3b45"),
                  backgroundColor: consentGiven ? "rgba(0,229,199,0.15)" : "transparent",
                  alignItems: "center", justifyContent: "center",
                }}>
                  {consentGiven && (
                    <Svg width={13} height={13} viewBox="0 0 12 12">
                      <Path d="M2 6l3 3 5-5" stroke="#00E5C7" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    </Svg>
                  )}
                </View>
                <Text style={{ flex: 1, color: "#8a8b91", fontSize: 12, lineHeight: 18 }}>
                  {t("onboarding.consentText")}
                </Text>
              </TouchableOpacity>
              {consentError && (
                <Text style={{ color: "#ff5d6c", fontSize: 12, marginBottom: 10, marginTop: -8 }}>
                  {t("onboarding.consentRequired")}
                </Text>
              )}
              <TouchableOpacity
                onPress={finish}
                disabled={saving}
                style={{
                  height: 56,
                  borderRadius: 999,
                  backgroundColor: consentGiven ? "#00E5C7" : "#1e2028",
                  alignItems: "center",
                  justifyContent: "center",
                  shadowColor: "#00E5C7",
                  shadowOffset: { width: 0, height: 6 },
                  shadowOpacity: consentGiven ? 0.3 : 0,
                  shadowRadius: 18,
                  elevation: consentGiven ? 6 : 0,
                }}
              >
                {saving ? (
                  <ActivityIndicator color="#00211d" />
                ) : (
                  <Text style={{ color: consentGiven ? "#00211d" : "#4a4b55", fontSize: 16, fontWeight: "700" }}>
                    {t("onboarding.finish")}
                  </Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              onPress={goToNext}
              style={{
                height: 56,
                borderRadius: 999,
                backgroundColor: "#00E5C7",
                alignItems: "center",
                justifyContent: "center",
                shadowColor: "#00E5C7",
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.3,
                shadowRadius: 18,
                elevation: 6,
              }}
            >
              <Text style={{ color: "#00211d", fontSize: 16, fontWeight: "700" }}>
                {t("onboarding.next")}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
