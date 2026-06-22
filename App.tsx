import "./src/global.css";
import "./src/i18n";
import { useEffect, useState, useRef } from "react";
import { StatusBar } from "expo-status-bar";
import * as Sentry from "@sentry/react-native";
import * as SplashScreen from "expo-splash-screen";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import * as Notifications from "expo-notifications";
import type { NavigatorScreenParams } from "@react-navigation/native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { Session } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { supabase } from "./src/services/supabase/client";
import { initI18n } from "./src/i18n";
import { requestNotificationPermissions, scheduleActivityReminder } from "./src/services/notifications";
import { autoSyncTodayHealth } from "./src/services/health";
import { configurePurchases, identifyPurchaseUser } from "./src/services/purchases";
import AuthScreen from "./src/screens/AuthScreen";
import OnboardingScreen from "./src/screens/OnboardingScreen";
import TabNavigator from "./src/navigation/TabNavigator";
import ScannerScreen from "./src/screens/ScannerScreen";
import ResultsScreen from "./src/screens/ResultsScreen";
import TrendScreen from "./src/screens/TrendScreen";
import ActivityScreen from "./src/screens/ActivityScreen";
import UpgradeScreen from "./src/screens/UpgradeScreen";
import CompareScreen from "./src/screens/CompareScreen";
import BioAgeScreen from "./src/screens/BioAgeScreen";
import ErrorBoundary from "./src/components/ErrorBoundary";
import LegalScreen from "./src/screens/LegalScreen";
import MaintenanceScreen from "./src/screens/MaintenanceScreen";
import { useMaintenanceMode } from "./src/hooks/useMaintenanceMode";
import type { HealthDocumentScanResult, HealthDocumentType } from "./src/types";

export type ScanSummary = {
  healthScore: number;
  abnormalCount: number;
  totalCount: number;
  topAbnormalDisplayName: string | null;
  documentType: HealthDocumentType;
};

export type TabParamList = {
  Home: undefined;
  Dashboard: { initialCategory?: import("./src/types").BiomarkerCategory } | undefined;
  Coaching: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  Onboarding: undefined;
  Tabs: NavigatorScreenParams<TabParamList>;
  Scanner: undefined;
  Results: { scanResult: HealthDocumentScanResult; scannedAt: string };
  Trend: {
    name: string;
    label: string;
    unit: string;
    referenceMin: number;
    referenceMax: number;
  };
  Activity: undefined;
  Upgrade: { scanSummary?: ScanSummary };
  Compare: undefined;
  BioAge: undefined;
  Legal: { type: "privacy" | "terms" | "disclaimer" };
};

export type TabScreenProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  NativeStackScreenProps<RootStackParamList>
>;

Sentry.init({
  dsn: "https://40aa659e37d9ebb0730bcc67c4a5422b@o4511606192144384.ingest.de.sentry.io/4511606252765264",
  tracesSampleRate: 0.2,
});

// Logs to console AND drops a Sentry breadcrumb, so a stuck/hung bootstrap shows
// exactly how far it got in the Sentry session — even without a crash.
function logBoot(message: string) {
  console.log(message);
  Sentry.addBreadcrumb({ category: "boot", message, level: "info" });
}

logBoot("[boot] module init: preventAutoHide");
SplashScreen.preventAutoHideAsync();
try {
  logBoot("[boot] module init: configurePurchases");
  configurePurchases();
} catch (err) {
  logBoot(`[boot] configurePurchases threw (non-fatal): ${String(err)}`);
}
logBoot("[boot] module init: initI18n");
initI18n();

// Resolves with `fallback` if `promise` doesn't settle within `ms` — so a hung
// native call (e.g. SecureStore/Keychain on iPad) can never block the splash.
function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      retry: 2,
    },
  },
});

function AppInner() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [onboardingDone, setOnboardingDone] = useState<boolean | undefined>(undefined);
  const maintenance = useMaintenanceMode();

  // Last-resort watchdog: no matter what the bootstrap does, never let the app
  // sit on the splash/blank screen. After 12s, force every render gate to a
  // resolved value and force-dismiss the native splash. Normal boots resolve in
  // well under a second, so this only ever fires on an unforeseen hang.
  useEffect(() => {
    const watchdog = setTimeout(() => {
      logBoot("[boot] WATCHDOG fired → forcing render + hiding splash");
      setSession((s) => (s === undefined ? null : s));
      setOnboardingDone((d) => (d === undefined ? false : d));
      SplashScreen.hideAsync().catch(() => {});
    }, 12_000);
    return () => clearTimeout(watchdog);
  }, []);

  useEffect(() => {
    logBoot("[boot] session effect: restoring session");
    const timeout = setTimeout(() => {
      logBoot("[boot] session restore timed out (10s) → treating as no session");
      setSession(null);
      SplashScreen.hideAsync();
    }, 10_000);
    supabase.auth
      .getSession()
      .then(({ data }) => {
        logBoot(`[boot] getSession resolved ${data.session ? "with session" : "no session"}`);
        clearTimeout(timeout);
        setSession(data.session);
      })
      .catch((err) => {
        logBoot(`[boot] getSession rejected → treating as no session: ${String(err)}`);
        clearTimeout(timeout);
        setSession(null);
      });
    const { data: listener } = supabase.auth.onAuthStateChange((_, s) =>
      setSession(s)
    );
    return () => {
      clearTimeout(timeout);
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session === undefined) return;

    if (!session) {
      logBoot("[boot] no session → showing Auth, hiding splash");
      setOnboardingDone(undefined);
      SplashScreen.hideAsync();
      return;
    }

    logBoot("[boot] session present → kicking off side effects");
    requestNotificationPermissions().then(() => scheduleActivityReminder());
    autoSyncTodayHealth(session.user.id);
    identifyPurchaseUser(session.user.id);

    async function loadOnboarding() {
      logBoot("[boot] loadOnboarding: reading SecureStore");
      try {
        const val = await withTimeout(
          SecureStore.getItemAsync(`onboarding_${session!.user.id}`),
          8_000,
          null
        );
        logBoot(`[boot] SecureStore resolved: ${val}`);
        setOnboardingDone(val === "done");
      } catch (err) {
        logBoot(`[boot] SecureStore failed → assuming onboarding not done: ${String(err)}`);
        setOnboardingDone(false);
      } finally {
        logBoot("[boot] loadOnboarding done → hiding splash");
        SplashScreen.hideAsync();
      }
    }

    loadOnboarding();
  }, [session]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const screen = response.notification.request.content.data?.screen as string | undefined;
      if (!screen || !navigationRef.isReady()) return;
      if (screen === "Coaching") {
        navigationRef.navigate("Tabs", { screen: "Coaching" });
      } else if (screen === "Activity") {
        navigationRef.navigate("Activity");
      } else if (screen === "Dashboard") {
        navigationRef.navigate("Tabs", { screen: "Dashboard" });
      }
    });
    return () => sub.remove();
  }, []);

  if (maintenance.enabled) {
    return <MaintenanceScreen message={maintenance.message} />;
  }

  if (session === undefined) return null;
  if (session && onboardingDone === undefined) return null;

  return (
    <>
      {session ? (
        <NavigationContainer ref={navigationRef}>
          <Stack.Navigator
            initialRouteName={onboardingDone ? "Tabs" : "Onboarding"}
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: "#0a0a0f" },
            }}
          >
            <Stack.Screen name="Onboarding" component={OnboardingScreen} />
            <Stack.Screen name="Tabs" component={TabNavigator} />
            <Stack.Screen name="Scanner" component={ScannerScreen} />
            <Stack.Screen name="Results" component={ResultsScreen} />
            <Stack.Screen name="Trend" component={TrendScreen} />
            <Stack.Screen name="Activity" component={ActivityScreen} />
            <Stack.Screen name="Upgrade" component={UpgradeScreen} />
            <Stack.Screen name="Compare" component={CompareScreen} />
            <Stack.Screen name="BioAge" component={BioAgeScreen} />
            <Stack.Screen name="Legal" component={LegalScreen} />
          </Stack.Navigator>
        </NavigationContainer>
      ) : (
        <AuthScreen />
      )}
      <StatusBar style="light" />
    </>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <AppInner />
        </SafeAreaProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default Sentry.wrap(App);
