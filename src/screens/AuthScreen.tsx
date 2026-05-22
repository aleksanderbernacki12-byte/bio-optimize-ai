import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path, Circle } from "react-native-svg";
import { supabase } from "../services/supabase/client";
import { useTranslation } from "react-i18next";

const PRIVACY_POLICY_URL = "https://biooptimizerai.carrd.co";
const TERMS_URL = "https://biooptimizerai.carrd.co";

function Logomark() {
  return (
    <View className="flex-row items-center gap-3">
      <View
        className="w-9 h-9 rounded-xl items-center justify-center"
        style={{ backgroundColor: "#00E5C7" }}
      >
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 3v18M5 8c4 1 10 1 14 0M5 16c4-1 10-1 14 0"
            stroke="#00211d"
            strokeWidth={2}
            strokeLinecap="round"
          />
        </Svg>
      </View>
      <Text className="text-bio-text text-lg font-bold tracking-tight">
        Bio<Text className="text-bio-accent">·</Text>AI
      </Text>
    </View>
  );
}

export default function AuthScreen() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signupDone, setSignupDone] = useState(false);

  async function handleSubmit() {
    if (!email.trim() || !password.trim()) {
      setError(t("auth.fillInFields"));
      return;
    }
    setIsLoading(true);
    setError(null);

    try {
      if (mode === "login") {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
      } else {
        const { error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        setSignupDone(true);
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : t("auth.somethingWentWrong");
      setError(translateError(msg, t));
    } finally {
      setIsLoading(false);
    }
  }

  if (signupDone) {
    return (
      <SafeAreaView className="flex-1 bg-bio-dark items-center justify-center px-8">
        <Text className="text-bio-accent text-2xl font-bold mb-4 text-center">
          {t("auth.accountCreated")}
        </Text>
        <Text className="text-bio-muted text-base text-center mb-8">
          {t("auth.checkEmail")}
        </Text>
        <TouchableOpacity
          onPress={() => { setSignupDone(false); setMode("login"); }}
        >
          <Text className="text-bio-accent text-base font-semibold">
            {t("auth.goToLogin")}
          </Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      {/* Decorative glow — top-left */}
      <View
        className="absolute -top-24 -left-24 w-80 h-80 rounded-full"
        style={{ backgroundColor: "rgba(0,229,199,0.12)" }}
        pointerEvents="none"
      />
      {/* Decorative glow — bottom-right */}
      <View
        className="absolute -bottom-28 -right-24 w-80 h-80 rounded-full"
        style={{ backgroundColor: "rgba(167,139,250,0.14)" }}
        pointerEvents="none"
      />

      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 64, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Logo */}
          <View style={{ marginBottom: 40 }}>
            <Logomark />
          </View>

          {/* Headline */}
          <Text
            className="text-bio-text font-bold leading-tight"
            style={{ fontSize: 36, letterSpacing: -1, marginBottom: 12 }}
          >
            {t("auth.headline")}{"\n"}
            <Text className="text-bio-accent">{t("auth.headlineAccent")}</Text>.
          </Text>
          <Text
            className="text-bio-muted leading-relaxed"
            style={{ fontSize: 15, maxWidth: 280, marginBottom: 32 }}
          >
            {t("auth.subheadline")}
          </Text>

          {/* Inputs */}
          <TextInput
            className="bg-bio-card text-bio-text px-4 text-base border border-bio-border"
            style={{ height: 52, borderRadius: 14, marginBottom: 12 }}
            placeholder={t("auth.emailPlaceholder")}
            placeholderTextColor="#4a4b55"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
          <TextInput
            className="bg-bio-card text-bio-text px-4 text-base border border-bio-border"
            style={{ height: 52, borderRadius: 14 }}
            placeholder={t("auth.passwordPlaceholder")}
            placeholderTextColor="#4a4b55"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
          />

          {error && (
            <Text className="text-bio-danger text-sm" style={{ marginTop: 10 }}>{error}</Text>
          )}

          {/* Medical Disclaimer — shown only during signup */}
          {mode === "signup" && (
            <View style={{
              marginTop: 20,
              backgroundColor: "rgba(245,158,11,0.08)",
              borderWidth: 0.5,
              borderColor: "rgba(245,158,11,0.3)",
              borderRadius: 12,
              padding: 12,
            }}>
              <Text style={{ color: "#F59E0B", fontSize: 11, lineHeight: 17 }}>
                {t("legal.disclaimerShort")}
              </Text>
            </View>
          )}

          {/* Buttons */}
          <View style={{ marginTop: 28, gap: 12 }}>
            <TouchableOpacity
              className="items-center"
              style={{
                height: 56,
                borderRadius: 999,
                backgroundColor: isLoading ? "rgba(0,229,199,0.4)" : "#00E5C7",
                shadowColor: "#00E5C7",
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.35,
                shadowRadius: 18,
                elevation: 8,
                justifyContent: "center",
              }}
              onPress={handleSubmit}
              disabled={isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color="#00211d" />
              ) : (
                <Text
                  className="font-semibold"
                  style={{ color: "#00211d", fontSize: 16, letterSpacing: -0.1 }}
                >
                  {mode === "login" ? t("auth.login") : t("auth.register")}
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              className="items-center border border-bio-border bg-bio-card"
              style={{ height: 56, borderRadius: 999, justifyContent: "center" }}
              onPress={() => { setMode(mode === "login" ? "signup" : "login"); setError(null); }}
            >
              <Text className="text-bio-text font-semibold" style={{ fontSize: 15 }}>
                {mode === "login" ? t("auth.createAccount") : t("auth.alreadyHaveAccount")}
              </Text>
            </TouchableOpacity>

            <Text className="text-bio-faint text-xs text-center mt-1">
              {t("auth.termsNotice")}
              <Text
                style={{ color: "#00E5C7", textDecorationLine: "underline" }}
                onPress={() => Linking.openURL(PRIVACY_POLICY_URL)}
              >
                {t("auth.termsLink")}
              </Text>
              {" & "}
              <Text
                style={{ color: "#00E5C7", textDecorationLine: "underline" }}
                onPress={() => Linking.openURL(TERMS_URL)}
              >
                {t("legal.termsShortLink")}
              </Text>
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

    </SafeAreaView>
  );
}

function translateError(msg: string, t: (key: string) => string): string {
  if (msg.includes("Invalid login credentials")) return t("auth.wrongCredentials");
  if (msg.includes("Email not confirmed")) return t("auth.confirmEmail");
  if (msg.includes("User already registered")) return t("auth.emailAlreadyRegistered");
  if (msg.includes("Password should be at least")) return t("auth.passwordTooShort");
  return msg;
}
