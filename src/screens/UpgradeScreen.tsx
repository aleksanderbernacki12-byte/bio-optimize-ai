import { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import Svg, { Path, Circle, Defs, RadialGradient, Stop, Ellipse } from "react-native-svg";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList, ScanSummary } from "../../App";
import {
  fetchPremiumPackages,
  purchasePlan,
  restorePurchases,
  purchasesAvailable,
  type PurchasePlan,
  type PremiumPackages,
} from "../services/purchases";
import { supabase } from "../services/supabase/client";
import { useTranslation } from "react-i18next";
import HealthScoreRing from "../components/HealthScoreRing";
import OfflineBanner from "../components/OfflineBanner";

type Props = NativeStackScreenProps<RootStackParamList, "Upgrade">;

function getBenefits(t: (k: string) => string) {
  return [
    {
      title: t("upgrade.unlimitedAnalyses"),
      description: t("upgrade.uploadUnlimited"),
      iconPath: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2M9 12h6M9 16h4",
    },
    {
      title: t("upgrade.historyTrends"),
      description: t("coaching.followTrends"),
      iconPath: "M3 17l6-6 4 4 8-8",
    },
    {
      title: t("upgrade.aiCoachingWeekly"),
      description: t("upgrade.personalAdvice"),
      iconPath: "M12 2l2.4 6.4L21 10l-6.6 2.4L12 19l-2.4-6.6L3 10l6.6-2.6L12 2z",
      filled: true,
    },
    {
      title: t("coaching.correlationAnalysis"),
      description: t("coaching.connectData"),
      iconPath: "M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71",
    },
    {
      title: t("bioage.title"),
      description: t("coaching.seeBioAge"),
      iconPath: "M22 12h-4l-3 9L9 3l-3 9H2",
    },
  ];
}

function BenefitRow({
  title,
  description,
  iconPath,
  filled,
  isLast,
}: {
  title: string;
  description: string;
  iconPath: string;
  filled?: boolean;
  isLast: boolean;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderBottomWidth: isLast ? 0 : 0.5,
        borderBottomColor: "#1e2028",
        gap: 14,
      }}
    >
      {/* Icon bubble */}
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          backgroundColor: "rgba(0,229,199,0.1)",
          borderWidth: 0.5,
          borderColor: "rgba(0,229,199,0.25)",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          marginTop: 1,
        }}
      >
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
          <Path
            d={iconPath}
            stroke="#00E5C7"
            fill={filled ? "#00E5C7" : "none"}
            strokeWidth={filled ? 0 : "1.8"}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>

      {/* Text */}
      <View style={{ flex: 1 }}>
        <Text style={{ color: "#f4f5f8", fontSize: 14, fontWeight: "700", marginBottom: 3 }}>
          {title}
        </Text>
        <Text style={{ color: "#8a8b91", fontSize: 13, lineHeight: 19 }}>
          {description}
        </Text>
      </View>

      {/* Check */}
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 999,
          backgroundColor: "rgba(0,229,199,0.12)",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          marginTop: 10,
        }}
      >
        <Svg width={10} height={10} viewBox="0 0 24 24" fill="none">
          <Path
            d="M20 6L9 17l-5-5"
            stroke="#00E5C7"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
    </View>
  );
}

function PlanPill({
  plan,
  label,
  price,
  sub,
  badge,
  selected,
  loading,
  disabled,
  onPress,
}: {
  plan: PurchasePlan;
  label: string;
  price: string;
  sub: string;
  badge?: string;
  selected: boolean;
  loading: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.75}
      style={{
        flex: 1,
        borderRadius: 18,
        backgroundColor: selected ? "#071a18" : "#16171f",
        borderWidth: selected ? 1.5 : 0.5,
        borderColor: selected ? "#00E5C7" : "#252630",
        padding: 16,
        alignItems: "center",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {badge ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            backgroundColor: "#00E5C7",
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderBottomLeftRadius: 10,
            borderTopRightRadius: 17,
          }}
        >
          <Text style={{ color: "#00211d", fontSize: 9, fontWeight: "800", letterSpacing: 0.4 }}>
            {badge}
          </Text>
        </View>
      ) : null}

      <Text
        style={{
          color: selected ? "#00E5C7" : "#8a8b91",
          fontSize: 10,
          fontWeight: "700",
          letterSpacing: 1.2,
          textTransform: "uppercase",
          marginBottom: 6,
          marginTop: badge ? 8 : 0,
        }}
      >
        {label}
      </Text>

      {loading ? (
        <ActivityIndicator size="small" color={selected ? "#00E5C7" : "#8a8b91"} style={{ marginVertical: 6 }} />
      ) : (
        <Text
          style={{
            color: selected ? "#00E5C7" : "#f4f5f8",
            fontSize: 28,
            fontWeight: "800",
            letterSpacing: -1,
            lineHeight: 34,
          }}
        >
          {price}
        </Text>
      )}

      <Text style={{ color: "#5a5b62", fontSize: 11, marginTop: 2 }}>{sub}</Text>

      {/* Selected ring glow */}
      {selected && (
        <View
          style={{
            position: "absolute",
            top: -30,
            left: -30,
            right: -30,
            height: 60,
            backgroundColor: "rgba(0,229,199,0.06)",
            borderRadius: 999,
          }}
          pointerEvents="none"
        />
      )}
    </TouchableOpacity>
  );
}

function GlowHero() {
  const { t } = useTranslation();
  return (
    <View style={{ alignItems: "center", paddingTop: 32, paddingBottom: 28 }}>
      {/* Glow orb */}
      <View
        style={{
          width: 100,
          height: 100,
          borderRadius: 999,
          backgroundColor: "rgba(0,229,199,0.07)",
          alignItems: "center",
          justifyContent: "center",
          shadowColor: "#00E5C7",
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.55,
          shadowRadius: 38,
          elevation: 20,
          marginBottom: 22,
        }}
      >
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 22,
            backgroundColor: "#00211d",
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: "rgba(0,229,199,0.4)",
          }}
        >
          <Svg width={36} height={36} viewBox="0 0 24 24" fill="none">
            <Path
              d="M12 2l2.4 6.4L21 10l-6.6 2.4L12 19l-2.4-6.6L3 10l6.6-2.6L12 2z"
              fill="#00E5C7"
            />
          </Svg>
        </View>
      </View>

      <Text
        style={{
          color: "#00E5C7",
          fontSize: 11,
          fontWeight: "700",
          letterSpacing: 3,
          textTransform: "uppercase",
          marginBottom: 10,
        }}
      >
        Bio·AI Premium
      </Text>

      <Text
        style={{
          color: "#f4f5f8",
          fontSize: 30,
          fontWeight: "800",
          letterSpacing: -1,
          textAlign: "center",
          lineHeight: 36,
          marginBottom: 10,
          paddingHorizontal: 16,
        }}
      >
        {t("upgrade.heroHeadline")}
      </Text>

      <Text
        style={{
          color: "#8a8b91",
          fontSize: 14,
          textAlign: "center",
          lineHeight: 21,
          paddingHorizontal: 28,
        }}
      >
        {t("upgrade.heroSubheadline")}
      </Text>
    </View>
  );
}

function LockedCoachingCard({ topName }: { topName: string | null }) {
  const { t } = useTranslation();
  const chipLabel = topName
    ? t("upgrade.basedOn", { name: topName.toLowerCase() })
    : t("upgrade.basedOnTest");

  return (
    <View
      style={{
        borderRadius: 20,
        backgroundColor: "#16171f",
        borderWidth: 0.5,
        borderColor: "rgba(0,229,199,0.25)",
        padding: 16,
        marginBottom: 16,
        overflow: "hidden",
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
        <View style={{ flex: 1, marginRight: 8 }}>
          <Text style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "700", marginBottom: 6 }}>
            Din personliga hälsoplan
          </Text>
          <View
            style={{
              alignSelf: "flex-start",
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              backgroundColor: "rgba(0,229,199,0.1)",
              borderRadius: 999,
              borderWidth: 0.5,
              borderColor: "rgba(0,229,199,0.25)",
              paddingHorizontal: 10,
              paddingVertical: 4,
            }}
          >
            <View style={{ width: 5, height: 5, borderRadius: 999, backgroundColor: "#00E5C7" }} />
            <Text style={{ color: "#00E5C7", fontSize: 11, fontWeight: "600" }}>{chipLabel}</Text>
          </View>
        </View>
        <View
          style={{
            width: 34, height: 34, borderRadius: 999,
            backgroundColor: "rgba(0,229,199,0.08)",
            borderWidth: 0.5, borderColor: "rgba(0,229,199,0.2)",
            alignItems: "center", justifyContent: "center",
          }}
        >
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
            <Path
              d="M17 11H7a2 2 0 00-2 2v7a2 2 0 002 2h10a2 2 0 002-2v-7a2 2 0 00-2-2zM12 3a4 4 0 014 4v4H8V7a4 4 0 014-4z"
              stroke="#00E5C7"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      </View>

      <View style={{ gap: 10, marginTop: 4, marginBottom: 14 }}>
        <View style={{ height: 12, width: "92%", borderRadius: 6, backgroundColor: "rgba(255,255,255,0.07)" }} />
        <View style={{ height: 12, width: "76%", borderRadius: 6, backgroundColor: "rgba(255,255,255,0.05)" }} />
        <View style={{ height: 12, width: "84%", borderRadius: 6, backgroundColor: "rgba(255,255,255,0.06)" }} />
      </View>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          paddingTop: 12,
          borderTopWidth: 0.5,
          borderTopColor: "rgba(0,229,199,0.12)",
        }}
      >
        <Svg width={11} height={11} viewBox="0 0 24 24" fill="none">
          <Path
            d="M17 11H7a2 2 0 00-2 2v7a2 2 0 002 2h10a2 2 0 002-2v-7a2 2 0 00-2-2zM12 3a4 4 0 014 4v4H8V7a4 4 0 014-4z"
            stroke="#8a8b91"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        <Text style={{ color: "#8a8b91", fontSize: 12, fontWeight: "600" }}>{t("upgrade.unlockWithPremium")}</Text>
      </View>
    </View>
  );
}

function getTrialDays(pkg: unknown): number | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const intro = (pkg as any)?.product?.introductoryPrice;
  if (!intro || intro.price !== 0) return null;
  if (intro.periodUnit === "DAY") return intro.periodNumberOfUnits as number;
  if (intro.periodUnit === "WEEK") return (intro.periodNumberOfUnits as number) * 7;
  return null;
}

export default function UpgradeScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const BENEFITS = getBenefits(t);
  const scanSummary: ScanSummary | undefined = route.params?.scanSummary;
  const queryClient = useQueryClient();

  const [selectedPlan, setSelectedPlan] = useState<PurchasePlan>("annual");
  const [packages, setPackages] = useState<PremiumPackages>({ monthly: null, annual: null });
  const [isLoadingPackages, setIsLoadingPackages] = useState(true);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    fetchPremiumPackages().then((pkgs) => {
      setPackages(pkgs);
      setIsLoadingPackages(false);
    });
  }, []);

  const monthlyPrice = packages.monthly?.product?.priceString ?? "79 kr";
  const annualPrice = packages.annual?.product?.priceString ?? "599 kr";
  const monthlyTrialDays = getTrialDays(packages.monthly);
  const annualTrialDays = getTrialDays(packages.annual);
  const selectedTrialDays = selectedPlan === "annual" ? annualTrialDays : monthlyTrialDays;
  const selectedPrice = selectedPlan === "annual" ? annualPrice : monthlyPrice;

  async function grantPremiumAndNavigate() {
    await queryClient.invalidateQueries({ queryKey: ["user_premium"] });
    navigation.replace("Tabs", { screen: "Dashboard" });
  }

  async function handlePurchase() {
    setIsPurchasing(true);
    try {
      if (purchasesAvailable) {
        const result = await purchasePlan(selectedPlan, packages);
        if (result === "success") {
          await grantPremiumAndNavigate();
        } else if (result === "error") {
          Alert.alert(
            t("upgrade.purchaseFailed"),
            t("common.error"),
            [{ text: t("common.ok") }]
          );
        }
      } else {
        // Dev fallback — direct Supabase grant
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          await supabase.from("user_profiles").update({ is_premium: true }).eq("id", user.id);
          await grantPremiumAndNavigate();
        }
      }
    } catch {
      Alert.alert(t("upgrade.purchaseFailed"), t("upgrade.tryAgainLater"), [{ text: t("common.ok") }]);
    } finally {
      setIsPurchasing(false);
    }
  }

  async function handleRestore() {
    setIsRestoring(true);
    try {
      const restored = await restorePurchases();
      if (restored) {
        await grantPremiumAndNavigate();
      } else {
        Alert.alert(
          t("upgrade.noRestorePurchases"),
          t("upgrade.noRestoreMessage"),
          [{ text: t("common.ok") }]
        );
      }
    } finally {
      setIsRestoring(false);
    }
  }

  function handleSkip() {
    navigation.replace("Tabs", { screen: "Dashboard" });
  }

  const isBusy = isPurchasing || isRestoring;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0a0a0f" }}>
      {/* Close button — floating */}
      <TouchableOpacity
        onPress={handleSkip}
        disabled={isBusy}
        style={{
          position: "absolute",
          top: 56,
          right: 20,
          zIndex: 10,
          width: 44,
          height: 44,
          borderRadius: 999,
          backgroundColor: "rgba(22,23,31,0.9)",
          borderWidth: 0.5,
          borderColor: "#252630",
          alignItems: "center",
          justifyContent: "center",
          opacity: isBusy ? 0.3 : 1,
        }}
      >
        <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
          <Path d="M18 6L6 18M6 6l12 12" stroke="#8a8b91" strokeWidth="2" strokeLinecap="round" />
        </Svg>
      </TouchableOpacity>

      <OfflineBanner />

      <ScrollView
        contentContainerStyle={{ paddingBottom: 48 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        {scanSummary ? (
          <View style={{ alignItems: "center", paddingTop: 32, paddingBottom: 12 }}>
            <Text
              style={{
                color: "#00E5C7",
                fontSize: 11,
                fontWeight: "700",
                letterSpacing: 3,
                textTransform: "uppercase",
                marginBottom: 10,
              }}
            >
              Bio·AI Premium
            </Text>
            <Text
              style={{
                color: "#f4f5f8",
                fontSize: 26,
                fontWeight: "800",
                letterSpacing: -0.8,
                textAlign: "center",
                lineHeight: 32,
                marginBottom: 8,
              }}
            >
              {t("upgrade.scanHeroTitle")}
            </Text>
            <Text style={{ color: "#8a8b91", fontSize: 14, textAlign: "center", lineHeight: 20 }}>
              {t("upgrade.scanHeroSub", { score: scanSummary.healthScore, count: scanSummary.abnormalCount })}
            </Text>
            <View style={{ marginTop: 20, marginBottom: 8 }}>
              <HealthScoreRing
                score={scanSummary.healthScore}
                optimalCount={scanSummary.totalCount - scanSummary.abnormalCount}
                totalCount={scanSummary.totalCount}
              />
            </View>
          </View>
        ) : (
          <GlowHero />
        )}

        {/* Locked coaching preview (only when coming from Results) */}
        {scanSummary && (
          <View style={{ paddingHorizontal: 20, marginBottom: 8 }}>
            <LockedCoachingCard topName={scanSummary.topAbnormalDisplayName} />
          </View>
        )}

        {/* Benefits card */}
        <View style={{ paddingHorizontal: 20, marginBottom: 24 }}>
          <View
            style={{
              borderRadius: 22,
              backgroundColor: "#16171f",
              borderWidth: 0.5,
              borderColor: "#252630",
              overflow: "hidden",
            }}
          >
            {BENEFITS.map((b, i) => (
              <BenefitRow
                key={b.title}
                title={b.title}
                description={b.description}
                iconPath={b.iconPath}
                filled={b.filled}
                isLast={i === BENEFITS.length - 1}
              />
            ))}
          </View>
        </View>

        {/* Plan selection */}
        <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
          <Text
            style={{
              color: "#5a5b62",
              fontSize: 11,
              fontWeight: "600",
              textTransform: "uppercase",
              letterSpacing: 1,
              marginBottom: 12,
              textAlign: "center",
            }}
          >
            {t("upgrade.choosePlan")}
          </Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <PlanPill
              plan="monthly"
              label={t("upgrade.monthly")}
              price={monthlyPrice}
              sub={monthlyTrialDays ? t("upgrade.daysFree", { days: monthlyTrialDays }) : t("upgrade.billedMonthly")}
              selected={selectedPlan === "monthly"}
              loading={isLoadingPackages}
              disabled={isBusy}
              onPress={() => setSelectedPlan("monthly")}
            />
            <PlanPill
              plan="annual"
              label={t("upgrade.annual")}
              price={annualPrice}
              sub={annualTrialDays ? t("upgrade.daysFree", { days: annualTrialDays }) : t("upgrade.billedAnnually")}
              badge={t("upgrade.bestValue")}
              selected={selectedPlan === "annual"}
              loading={isLoadingPackages}
              disabled={isBusy}
              onPress={() => setSelectedPlan("annual")}
            />
          </View>
        </View>

        {/* CTA */}
        <View style={{ paddingHorizontal: 20 }}>
          <TouchableOpacity
            onPress={handlePurchase}
            disabled={isBusy}
            activeOpacity={0.85}
            style={{
              height: 60,
              borderRadius: 999,
              backgroundColor: "#00E5C7",
              alignItems: "center",
              justifyContent: "center",
              shadowColor: "#00E5C7",
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.45,
              shadowRadius: 24,
              elevation: 10,
              marginBottom: 16,
              opacity: isBusy ? 0.7 : 1,
            }}
          >
            {isPurchasing ? (
              <ActivityIndicator color="#00211d" />
            ) : (
              <Text style={{ color: "#00211d", fontSize: 17, fontWeight: "800", letterSpacing: -0.3 }}>
                {selectedTrialDays ? t("upgrade.startTrial", { days: selectedTrialDays }) : t("upgrade.unlockPremium")}
              </Text>
            )}
          </TouchableOpacity>

          {/* Secondary actions */}
          <View style={{ alignItems: "center", gap: 4 }}>
            <TouchableOpacity
              onPress={handleSkip}
              disabled={isBusy}
              style={{ paddingVertical: 10 }}
            >
              <Text style={{ color: "#5a5b62", fontSize: 13, opacity: isBusy ? 0.4 : 1 }}>
                {t("upgrade.maybeLater")}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleRestore}
              disabled={isBusy}
              style={{ paddingVertical: 10 }}
            >
              {isRestoring ? (
                <ActivityIndicator size="small" color="#5a5b62" />
              ) : (
                <Text
                  style={{
                    color: "#5a5b62",
                    fontSize: 13,
                    textDecorationLine: "underline",
                    opacity: isBusy ? 0.4 : 1,
                  }}
                >
                  {t("upgrade.restore")}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          {selectedTrialDays ? (
            <Text style={{ color: "#5a5b62", fontSize: 12, textAlign: "center", marginTop: 16, lineHeight: 18 }}>
              {t("upgrade.trialThenPrice", { price: selectedPrice })}
            </Text>
          ) : (
            <Text
              style={{
                color: "#2e2f38",
                fontSize: 11,
                textAlign: "center",
                marginTop: 20,
                lineHeight: 17,
              }}
            >
              {t("upgrade.cancelAnytime")}
            </Text>
          )}

          <Text style={{ color: "#2e2f38", fontSize: 11, textAlign: "center", marginTop: 10, lineHeight: 18 }}>
            <Text
              style={{ color: "#3a3b46", textDecorationLine: "underline" }}
              onPress={() => navigation.push("Legal", { type: "privacy" })}
            >
              {t("legal.privacyTitle")}
            </Text>
            {"  ·  "}
            <Text
              style={{ color: "#3a3b46", textDecorationLine: "underline" }}
              onPress={() => navigation.push("Legal", { type: "terms" })}
            >
              {t("legal.termsTitle")}
            </Text>
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
