import "./src/global.css";
import "./src/i18n";
import { useEffect, useState, useRef } from "react";
import { StatusBar } from "expo-status-bar";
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
import BodyMapScreen from "./src/screens/BodyMapScreen";
import ErrorBoundary from "./src/components/ErrorBoundary";
import LegalScreen from "./src/screens/LegalScreen";
import BodyMapTestScreen from "./src/screens/BodyMapTestScreen";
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
  BodyMap: undefined;
  BodyMapTest: undefined;
  Legal: { type: "privacy" | "terms" | "disclaimer" };
};

export type TabScreenProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  NativeStackScreenProps<RootStackParamList>
>;

configurePurchases();
initI18n();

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

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_, s) =>
      setSession(s)
    );
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) {
      setOnboardingDone(undefined);
      return;
    }
    requestNotificationPermissions().then(() => scheduleActivityReminder());
    autoSyncTodayHealth(session.user.id);
    identifyPurchaseUser(session.user.id);
    SecureStore.getItemAsync(`onboarding_${session.user.id}`).then((val) => {
      setOnboardingDone(val === "done");
    });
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
            <Stack.Screen name="BodyMap" component={BodyMapScreen} />
            <Stack.Screen name="Legal" component={LegalScreen} />
            <Stack.Screen name="BodyMapTest" component={BodyMapTestScreen} />
          </Stack.Navigator>
        </NavigationContainer>
      ) : (
        <AuthScreen />
      )}
      <StatusBar style="light" />
    </>
  );
}

export default function App() {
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
