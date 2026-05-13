import { useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  useWindowDimensions,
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
      {/* Concentric rings */}
      <Circle cx={90} cy={90} r={80} stroke="rgba(0,229,199,0.08)" strokeWidth={1.5} fill="none" />
      <Circle cx={90} cy={90} r={62} stroke="rgba(0,229,199,0.12)" strokeWidth={1.5} fill="none" />
      <Circle cx={90} cy={90} r={44} stroke="rgba(0,229,199,0.18)" strokeWidth={2} fill="none" />
      <Circle cx={90} cy={90} r={26} fill="rgba(0,229,199,0.10)" />
      {/* DNA helix hint */}
      <Path
        d="M82 68 Q90 78 98 68 Q106 58 114 68"
        stroke="#00E5C7" strokeWidth={2} fill="none" strokeLinecap="round"
      />
      <Path
        d="M82 112 Q90 102 98 112 Q106 122 114 112"
        stroke="#00E5C7" strokeWidth={2} fill="none" strokeLinecap="round"
      />
      <Path d="M88 68 L88 112" stroke="rgba(0,229,199,0.3)" strokeWidth={1} strokeDasharray="3,4" />
      <Path d="M98 68 L98 112" stroke="rgba(0,229,199,0.3)" strokeWidth={1} strokeDasharray="3,4" />
      {/* Cross links */}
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
      {/* Arrow up */}
      <Path
        d="M90 112 L90 72 M76 86 L90 72 L104 86"
        stroke="#A78BFA" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round"
      />
    </Svg>
  );
}

function ProfileIllustration() {
  return (
    <Svg width={180} height={180} viewBox="0 0 180 180">
      <Circle cx={90} cy={90} r={80} stroke="rgba(0,229,199,0.08)" strokeWidth={1.5} fill="none" />
      <Circle cx={90} cy={90} r={60} stroke="rgba(0,229,199,0.12)" strokeWidth={2} fill="none" />
      <Circle cx={90} cy={90} r={40} fill="rgba(0,33,29,0.9)" />
      {/* Person icon */}
      <Circle cx={90} cy={80} r={12} fill="#00E5C7" />
      <Path
        d="M62 116 C62 100 78 92 90 92 C102 92 118 100 118 116"
        fill="#00E5C7"
      />
    </Svg>
  );
}

export async function markOnboardingDone(userId: string) {
  await SecureStore.setItemAsync(`onboarding_${userId}`, "done");
}

export default function OnboardingScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(0);
  const [consentGiven, setConsentGiven] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const listRef = useRef<FlatList>(null);

  const SLIDES = [
    {
      id: "welcome",
      title: t("onboarding.welcome.title"),
      subtitle: t("onboarding.welcome.subtitle"),
      body: t("onboarding.welcome.body"),
      icon: "🧬",
    },
    {
      id: "howto",
      title: t("onboarding.howto.title"),
      subtitle: t("onboarding.howto.subtitle"),
      steps: [
        { icon: "📋", title: t("onboarding.howto.step1Title"), desc: t("onboarding.howto.step1Desc") },
        { icon: "🔬", title: t("onboarding.howto.step2Title"), desc: t("onboarding.howto.step2Desc") },
        { icon: "💡", title: t("onboarding.howto.step3Title"), desc: t("onboarding.howto.step3Desc") },
      ],
    },
    {
      id: "profile",
      title: t("onboarding.profile.title"),
      subtitle: t("onboarding.profile.subtitle"),
      body: t("onboarding.profile.body"),
      icon: "👤",
      cta: t("onboarding.profile.cta"),
      skip: t("onboarding.profile.skip"),
    },
  ];

  function goToNext() {
    if (activeIndex < SLIDES.length - 1) {
      listRef.current?.scrollToIndex({ index: activeIndex + 1, animated: true });
    }
  }

  async function finish(goToProfile: boolean) {
    if (!consentGiven) {
      setConsentError(true);
      return;
    }
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      await markOnboardingDone(user.id);
      await SecureStore.setItemAsync(`gdpr_consent_${user.id}`, new Date().toISOString());
    }
    navigation.replace("Tabs", { screen: goToProfile ? "Profile" : "Home" });
  }

  const isLast = activeIndex === SLIDES.length - 1;
  const stepLabel = `0${activeIndex + 1} / 0${SLIDES.length}`;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0a0a0f" }}>
      {/* Top row: step counter + skip */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 24,
          paddingTop: 12,
          paddingBottom: 8,
        }}
      >
        <Text style={{ color: "#00E5C7", fontSize: 13, fontWeight: "700", letterSpacing: 0.5 }}>
          {stepLabel}
        </Text>
        {!isLast && (
          <TouchableOpacity
            onPress={() => listRef.current?.scrollToIndex({ index: SLIDES.length - 1, animated: true })}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: "rgba(255,255,255,0.05)",
            }}
          >
            <Text style={{ color: "#8a8b91", fontSize: 13 }}>{t("onboarding.profile.skip")}</Text>
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(s) => s.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => {
          const index = Math.round(e.nativeEvent.contentOffset.x / width);
          setActiveIndex(index);
        }}
        renderItem={({ item }) => (
          <View style={{ width, flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
            {item.id === "welcome" && (
              <>
                <View style={{ marginBottom: 32 }}>
                  <WelcomeIllustration />
                </View>
                <Text
                  style={{
                    color: "#00E5C7",
                    fontSize: 32,
                    fontWeight: "700",
                    textAlign: "center",
                    letterSpacing: -0.8,
                    marginBottom: 8,
                  }}
                >
                  {item.title}
                </Text>
                <Text
                  style={{
                    color: "#f4f5f8",
                    fontSize: 17,
                    fontWeight: "600",
                    textAlign: "center",
                    marginBottom: 16,
                  }}
                >
                  {item.subtitle}
                </Text>
                <Text
                  style={{
                    color: "#8a8b91",
                    fontSize: 15,
                    textAlign: "center",
                    lineHeight: 23,
                  }}
                >
                  {item.body}
                </Text>
              </>
            )}

            {item.id === "howto" && (
              <>
                <View style={{ marginBottom: 28 }}>
                  <HowToIllustration />
                </View>
                <Text
                  style={{
                    color: "#f4f5f8",
                    fontSize: 28,
                    fontWeight: "700",
                    textAlign: "center",
                    letterSpacing: -0.7,
                    marginBottom: 4,
                  }}
                >
                  {item.title}
                </Text>
                <Text
                  style={{
                    color: "#8a8b91",
                    fontSize: 14,
                    textAlign: "center",
                    marginBottom: 24,
                  }}
                >
                  {item.subtitle}
                </Text>
                {item.steps?.map((step: { icon: string; title: string; desc: string }, i: number) => (
                  <View
                    key={i}
                    style={{
                      flexDirection: "row",
                      alignItems: "flex-start",
                      backgroundColor: "#16171f",
                      borderWidth: 0.5,
                      borderColor: "#1e2028",
                      borderRadius: 18,
                      padding: 16,
                      marginBottom: 10,
                      width: "100%",
                    }}
                  >
                    <Text style={{ fontSize: 24, marginRight: 14 }}>{step.icon}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: "#f4f5f8", fontWeight: "700", fontSize: 14, marginBottom: 3 }}>
                        {step.title}
                      </Text>
                      <Text style={{ color: "#8a8b91", fontSize: 13, lineHeight: 19 }}>
                        {step.desc}
                      </Text>
                    </View>
                  </View>
                ))}
              </>
            )}

            {item.id === "profile" && (
              <>
                <View style={{ marginBottom: 32 }}>
                  <ProfileIllustration />
                </View>
                <Text
                  style={{
                    color: "#f4f5f8",
                    fontSize: 28,
                    fontWeight: "700",
                    textAlign: "center",
                    letterSpacing: -0.7,
                    marginBottom: 4,
                  }}
                >
                  {item.title}
                </Text>
                <Text
                  style={{
                    color: "#00E5C7",
                    fontSize: 22,
                    fontWeight: "700",
                    textAlign: "center",
                    marginBottom: 16,
                    letterSpacing: -0.4,
                  }}
                >
                  {item.subtitle}
                </Text>
                <Text
                  style={{
                    color: "#8a8b91",
                    fontSize: 15,
                    textAlign: "center",
                    lineHeight: 23,
                  }}
                >
                  {item.body}
                </Text>
              </>
            )}
          </View>
        )}
      />

      {/* Bottom controls */}
      <View style={{ paddingHorizontal: 24, paddingBottom: 36 }}>
        {/* Pagination dots */}
        <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginBottom: 24 }}>
          {SLIDES.map((_, i) => (
            <View
              key={i}
              style={{
                height: 6,
                width: i === activeIndex ? 22 : 6,
                borderRadius: 999,
                backgroundColor: i === activeIndex ? "#00E5C7" : "#1e2028",
              }}
            />
          ))}
        </View>

        {isLast ? (
          <>
            {/* GDPR consent checkbox */}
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
              onPress={() => finish(true)}
              style={{
                height: 56,
                borderRadius: 999,
                backgroundColor: consentGiven ? "#00E5C7" : "#1e2028",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 12,
                shadowColor: "#00E5C7",
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: consentGiven ? 0.3 : 0,
                shadowRadius: 18,
                elevation: consentGiven ? 6 : 0,
              }}
            >
              <Text style={{ color: consentGiven ? "#00211d" : "#4a4b55", fontSize: 16, fontWeight: "700" }}>
                {SLIDES[SLIDES.length - 1].cta}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => finish(false)}
              style={{ alignItems: "center", paddingVertical: 10 }}
            >
              <Text style={{ color: "#8a8b91", fontSize: 14 }}>
                {SLIDES[SLIDES.length - 1].skip}
              </Text>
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
            <Text style={{ color: "#00211d", fontSize: 16, fontWeight: "700" }}>{t("onboarding.next")}</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}
