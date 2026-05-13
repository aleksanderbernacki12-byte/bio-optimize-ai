# Bio-Optimize AI — Full Code Review Export
Generated: 2026-05-13

React Native / Expo health app. TypeScript, Supabase (PostgreSQL + Edge Functions), OpenAI GPT-4o, RevenueCat IAP.
Architecture doc (CLAUDE.md) is first. All source files follow.

---
## `CLAUDE.md`

```md
# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Bio-Optimize AI — Projektöversikt för Claude

## Kommandon

```bash
npx expo start          # Starta dev-server (Expo Go eller dev build)
npx expo start --ios    # Kör direkt i iOS-simulator
npx expo start --android
npx tsc --noEmit        # Typkontroll — kör alltid innan du rapporterar klart
```

Det finns inga testfiler. Typkontroll med `tsc --noEmit` är den primära verifieringsmetoden.

---

## Stack
- **React Native / Expo** (TypeScript, NativeWind/Tailwind)
- **Supabase** — auth + PostgreSQL med RLS
- **OpenAI GPT-4o** — vision OCR + coaching + förklaringar
- **@tanstack/react-query** — datahämtning och cacheinvalidering (staleTime 5 min, retry 2)
- **@react-navigation** — NativeStackNavigator (root) + BottomTabNavigator (tabs)
- **react-native-purchases** — RevenueCat IAP (App Store + Google Play)

---

## Navigationsstruktur

```
RootStack
├── Auth          (AuthScreen)
├── Onboarding    (OnboardingScreen)
├── Tabs          (BottomTabNavigator)
│   ├── Home      (HomeScreen)
│   ├── Dashboard (DashboardScreen)
│   ├── Coaching  (CoachingScreen)
│   └── Profile   (ProfileScreen)
├── Scanner       (ScannerScreen)        ← kamera + dokumenttypsval
├── Results       (ResultsScreen)        ← OCR-resultat + spara
├── Trend         (TrendScreen)          ← biomarkörhistorik
├── Activity      (ActivityScreen)       ← hälsodata från enhet
├── Compare       (CompareScreen)        ← jämför biomarkörer mellan perioder
├── Upgrade       (UpgradeScreen)        ← premium-köp (RevenueCat IAP)
├── BioAge        (BioAgeScreen)         ← biologisk ålder
├── BodyMap       (BodyMapScreen)        ← interaktiv SVG-kroppskarta med organstatus
└── Legal         (LegalScreen)          ← juridik: privacy policy, terms, disclaimer
```

**CompareScreen-ingångspunkter:** HomeScreen (knapp bredvid Activity) + DashboardScreen (teal-knapp i header).

**BodyMapScreen-ingångspunkt:** HomeScreen (teal full-width-knapp under Compare/Activity-raden).

**Navigationstyper exporteras från `App.tsx`:** `RootStackParamList`, `TabParamList`, `TabScreenProps<T>`, `ScanSummary`.

**`Results`-param:** `{ scanResult: HealthDocumentScanResult; scannedAt: string }`

**`Dashboard`-param:** `{ initialCategory?: BiomarkerCategory } | undefined` — sätts av BodyMapScreen vid organpress för att förvälja kategorifilter.

**`Legal`-param:** `{ type: "privacy" | "terms" | "disclaimer" }` — navigeras till från ProfileScreen ("Juridik"-sektion). AuthScreen saknar navigation-prop (renderas utanför NavigationContainer) och använder `Linking.openURL()` för juridiklänkar istället.

---

## Databasschema (Supabase)

| Tabell | Innehåll |
|---|---|
| `user_profiles` | Användarinfo: namn, ålder, kön, längd, vikt, `is_premium` |
| `biomarker_logs` | Blodprovsresultat per biomarkör (legacy, behålls) |
| `activity_logs` | HRV, vilopuls, sömn, steg, kalorier |
| `coaching_insights` | AI-genererade coaching- och korrelationsinsikter (`category` inkl. `"correlation"`) |
| `health_documents` | Ett dokument per uppladdning (alla typer) |
| `health_metrics` | Extraherade datapunkter från dokumentet |
| `bio_age_estimates` | Biologisk ålder per användare (ersätts vid ny beräkning) |

Alla tabeller har RLS aktiverat — `auth.uid() = user_id`.

### Migrations-status
Alla migrationer är körda manuellt via Supabase SQL Editor och verifierade mot live-databasen (2026-05-12). Supabase CLI:s migrationsspårning (`supabase_migrations.schema_migrations`) används inte — kör **inte** `supabase db push` utan att verifiera mot live-databasen först.

| Migration | Innehåll | Status |
|---|---|---|
| `001_initial_schema.sql` | Basschema | ✅ Verifierad |
| `002_add_premium.sql` | `is_premium`-kolumn på `user_profiles` | ✅ Verifierad |
| `003_health_documents.sql` | `health_documents` + `health_metrics` | ✅ Verifierad |
| `004_bio_age.sql` | `bio_age_estimates`-tabell | ✅ Verifierad |
| `005_fix_correlation_category.sql` | `'correlation'` tillagd i `coaching_insights_category_check` — verifierad via `information_schema.check_constraints` | ✅ Verifierad |

---

## Nyckeltyper (`src/types/index.ts`)

```typescript
// Legacy — rör inte
OcrBiomarker     // Omit<BiomarkerLog, 'id'|'userId'|'createdAt'> & {testedAt?}
OcrScanResult    // { biomarkers, rawText, confidence }

// Nya typer (Fas 1)
HealthDocumentType  // union: "blood_test"|"hormone_panel"|"urine_analysis"|
                    //        "ekg"|"sleep_report"|"dxa_scan"|"microbiome"|
                    //        "radiology"|"journal"|"other"
ExtractedMetric     // { name, displayName, valueNumeric|null, valueText|null,
                    //   unit, referenceMin, referenceMax, referenceText,
                    //   isAbnormal, category }
HealthDocumentScanResult  // { documentType, documentDate, aiSummary,
                          //   metrics[], rawText, confidence, biomarkers[] }

// CoachingInsight.category
"training" | "nutrition" | "recovery" | "sleep" | "correlation"
```

---

## OpenAI-tjänster (`src/services/openai/`)

| Fil | Funktioner |
|---|---|
| `ocr.ts` | `extractHealthDocument(base64, mimeType, documentTypeHint?)` — returnerar `HealthDocumentScanResult` |
| `ocr.ts` | `extractBiomarkersFromImage(base64, mimeType)` — legacy, returnerar `OcrScanResult` |
| `explain.ts` | `explainAbnormalBiomarkers(biomarkers[])` — returnerar `Record<name, BiomarkerExplanation>` |
| `explain.ts` | `explainAbnormalMetrics(metrics[])` — adapter till ovan, för `ExtractedMetric[]` |
| `coaching.ts` | `generateCoachingInsights(input)` + `triggerBackgroundCoaching(userId, biomarkers, profile?)` |
| `correlations.ts` | `triggerCorrelationAnalysis()` — **no-op stub**; korrelationer körs av `trigger-background-ai` |
| `bioAge.ts` | `calculateBiologicalAge(input)` + `getBiomarkerIntervention(input)` + `triggerBioAgeCalculation()` (no-op) |

Alla AI-funktioner följer mönstret: system-prompt (svenska) → JSON-formaterad user-message → `gpt-4o` med `response_format: json_object` → parse → returnera. `trigger*`-funktioner är fire-and-forget wrappers som sparar till Supabase och aldrig kastar fel.

**Språkstöd:** Alla service-filer importerar `i18n` och skickar `language: lang()` till respektive Edge Function. `lang()` returnerar `i18n.language ?? "sv"`.

---

## Edge Functions (`supabase/functions/`)

| Funktion | Beskrivning |
|---|---|
| `analyze-document` | GPT-4o Vision OCR — returnerar `HealthDocumentScanResult` |
| `explain-biomarkers` | Förklarar avvikande biomarkörer |
| `generate-coaching` | Genererar 3 coaching-insikter |
| `get-intervention` | Returnerar interventionsplan för en enskild biomarkör |
| `calculate-bio-age` | Beräknar biologisk ålder, returnerar JSON direkt |
| `trigger-background-ai` | Fire-and-forget: kör coaching + korrelationer + bio-ålder parallellt, sparar till DB |
| `delete-user` | GDPR-kontoborttagning: verifierar JWT → `supabase.auth.admin.deleteUser()` via service role key |

Alla funktioner accepterar `language?: string` i request body och appender en engelsk override-instruktion till system-prompten om `language === "en"`.

**Delad kod:** `supabase/functions/_shared/bioAge.ts` exporterar `BIO_AGE_SYSTEM_PROMPT`, `BIO_AGE_RESPONSE_FORMAT` och `buildLangInstruction()` — används av både `calculate-bio-age` och `trigger-background-ai`. Supabase bundlar `_shared/` automatiskt vid deploy.

**Deploy:**
```bash
supabase functions deploy <function-name>
supabase functions deploy calculate-bio-age trigger-background-ai  # flera samtidigt
```

---

## Hälsodata-integration (`src/services/health.ts`)

Abstraktion över plattformsskillnader:
- **iOS** → `react-native-health` (HealthKit) via Expo config plugin `plugins/withHealthKit.js`
- **Android** → `react-native-health-connect` (Health Connect) via `plugins/withHealthConnect.js`

Returnerar `HealthSnapshot { hrv, resting_heart_rate, sleep_hours, steps, active_calories }`. Kräver native build — fungerar inte i Expo Go.

`autoSyncTodayHealth(userId)` körs automatiskt vid app-öppning (i `App.tsx` session-useEffect) och vid `ActivityScreen`-mount. Skriver bara om ingen post redan finns för dagens datum (duplicate guard).

---

## IAP / Prenumerationer (`src/services/purchases.ts`)

Wrapper runt `react-native-purchases` (RevenueCat). Kräver native build.

| Funktion | Beskrivning |
|---|---|
| `configurePurchases()` | Initierar RC med plattformsspecifik API-nyckel. Kallas en gång i `App.tsx` (module-level). |
| `identifyPurchaseUser(userId)` | Loggar in användaren i RC med Supabase UID. Kallas när session etableras. |
| `fetchPremiumPackages()` | Hämtar `monthly` och `annual` packages från RC:s current offering. |
| `purchasePlan(plan, packages)` | Kör IAP-köpflöde. Returnerar `"success" \| "cancelled" \| "error"`. Synkar `is_premium = true` till Supabase vid success. |
| `restorePurchases()` | Återställer tidigare köp. Synkar till Supabase om aktiv entitlement hittas. |

**Platshållare att fylla i före distribution:** `RC_API_KEY_IOS` och `RC_API_KEY_ANDROID` i `purchases.ts`. Entitlement-ID är `"premium"`.

**Dev-fallback:** Om API-nycklarna är platshållare (`REPLACE_*`) hoppar `configurePurchases()` över initiering och `UpgradeScreen` faller tillbaka på direkt Supabase-uppdatering — användbart för testning utan App Store.

`usePremium()` i `src/hooks/usePremium.ts` läser `is_premium` från `user_profiles` (query-nyckel `["user_premium"]`). Invalideras efter lyckad purchase eller restore.

---

## Notifikationer (`src/services/notifications.ts`)

| Funktion | Beskrivning |
|---|---|
| `requestNotificationPermissions()` | Begär tillstånd, returnerar `PermissionStatus` |
| `scheduleActivityReminder()` | Schemalägger daglig påminnelse kl. 20:00 (identifier: `"activity-reminder"`) |
| `cancelActivityReminder()` | Avbokar den schemalagda påminnelsen |
| `isActivityReminderScheduled()` | Kontrollerar om påminnelsen är aktiv via `getAllScheduledNotificationsAsync()` |

ProfileScreen läser `isActivityReminderScheduled()` vid mount och visar en `Switch`-toggle. Om tillstånd saknas och användaren aktiverar: begär tillstånd → vid nekad öppnas `Linking.openSettings()`.

---

## ResultsScreen — dubbelt display-läge

**Läge A** (`blood_test` / `hormone_panel`): BioRefBar-UI med kategorigruppering + AI-förklaringar. Läser `scanResult.biomarkers`.

**Läge B** (alla andra typer): MetricCard-UI med `aiSummary`-kort + metrics-lista + avvikande-badge. Läser `scanResult.metrics`.

### saveResults() — persisteringslogik
```
blood_test / hormone_panel  →  biomarker_logs[] + health_documents + health_metrics[]
                               + triggerBackgroundCoaching() + triggerCorrelationAnalysis()
Alla andra typer            →  health_documents + health_metrics[]
```

**Cache-invalidering efter spara** (alltid):
- `health_documents`
- `home_recent_docs`
- `biomarker_logs` (endast blood_test/hormone_panel)

---

## Personaliserade referensintervall (`src/services/referenceRanges.ts`)

`getPersonalizedRange(name, unit, sex)` returnerar könsanpassade intervall för biomarkörer där det är kliniskt relevant (hemoglobin, hematokrit, ferritin m.fl.). Används i ResultsScreen för att justera BioRefBar och avvikande-status.

---

## Färgkonventioner

| Syfte | Färg |
|---|---|
| Teal — primär accent, blood_test, normal zon i BioRefBar | `#00E5C7` |
| Röd — avvikande värden i BioRefBar | `#ff5d6c` |
| Orange — varning / mild avvikelse | `#fb923c` |
| Amber — korrelationsinsikter i CoachingScreen | `#F59E0B` |

**Viktig regel:** `#ff5d6c` (röd) är reserverad för "avvikande" i BioRefBar — använd aldrig röd som dokumenttyp-färg i ResultsScreen/Dashboard/HomeScreen.

---

## Query-nycklar (@tanstack/react-query)

| Nyckel | Källa |
|---|---|
| `["biomarker_logs"]` | DashboardScreen, TrendScreen |
| `["health_documents"]` | DashboardScreen (alla dokument) |
| `["home_recent_docs"]` | HomeScreen (senaste widget) |
| `["coaching_insights"]` | CoachingScreen |
| `["activity_logs"]` | ActivityScreen |
| `["activity_logs_trend"]` | TrendScreen (overlay + korrelation) |
| `["user_profile"]` | ProfileScreen |
| `["user_premium"]` | `usePremium()` hook — invalideras efter köp/restore |

---

## BodyMap — interaktiv organstatuskarta

### Filer
- `src/constants/organBiomarkerMap.ts` — exporterar `OrganId`, `OrganStatus`, `ORGAN_BIOMARKER_MAP`, `ORGAN_I18N_KEY`, `ORGAN_CATEGORY`, `ORGAN_STATUS_COLORS`, `ALL_ORGAN_IDS`
- `src/components/BodyMap.tsx` — SVG-komponent (ViewBox `0 0 170 280`)
- `src/screens/BodyMapScreen.tsx` — hämtar `biomarker_logs` + `user_profile`, beräknar status, visar karta + chip-rad

### Organ → BiomarkerCategory (för Dashboard-filter)
| OrganId | Kategori |
|---|---|
| `heart` | `cardiovascular` |
| `liver`, `kidneys`, `brain` | `metabolic` |
| `thyroid`, `adrenals` | `hormones` |
| `blood` | `iron` |
| `immune` | `inflammation` |

### Statuslogik (`computeOrganStatus`)
1. `"critical"` — ≥1 biomarkör >20% utanför referensintervall (`value < refMin×0.8` eller `> refMax×1.2`)
2. `"warning"` — ≥1 biomarkör utanför intervall ELLER negativ trend >15%: `(|value-center| - |prev-center|) / range > 0.15`
3. `"normal"` — alla värden inom intervall, inga negativa trender
4. `"noData"` — inga logs för organet

### Animering
`AnimatedG = Animated.createAnimatedComponent(G)` — **inte** Reanimated (v4.3.0 finns i package.json men saknar babel-plugin). Puls-hook `usePulse()` loopar opacity 0.88→0.25→0.88 (700ms) för `"critical"`-organ.

### Kroppssexmodeller
`MALE_BODY_PATH` och `FEMALE_BODY_PATH` — separata SVG path-strängar. `"other"` → female. Hämtas från `user_profiles.biological_sex` via `["user_profile"]`-query.

### i18n-nycklar
Nyckelgrupp `"organs"` i `en.json` och `sv.json`: `heart`, `liver`, `kidneys`, `thyroid`, `adrenals`, `blood`, `immune`, `brain`, `bodyMap`, `statusNormal`, `statusWarning`, `statusCritical`, `statusNoData`, `tapToExplore`.

---

## Juridik (`src/screens/LegalScreen.tsx`)

`LegalScreen` visar in-app juridiktexter utan extern URL. Param `type` styr vilken text som renderas:

| type | i18n-nyckel (titel) | i18n-nyckel (brödtext) |
|---|---|---|
| `"disclaimer"` | `legal.disclaimerTitle` | `legal.disclaimerFull` |
| `"privacy"` | `legal.privacyTitle` | `legal.privacyFull` |
| `"terms"` | `legal.termsTitle` | `legal.termsFull` |

**i18n-namespace `"legal"`** i `en.json` och `sv.json`: `sectionTitle`, `disclaimerTitle`, `privacyTitle`, `termsTitle`, `termsShortLink`, `disclaimerShort`, `disclaimerFull`, `privacyFull`, `termsFull`.

**Platshållare att fylla i:** `[Your Name/Company Name]` och `[your@email.com]` förekommer i `privacyFull` och `termsFull` i båda locale-filerna.

---

## TrendScreen — wearable overlay & korrelation

`TrendScreen` visar biomarkörhistorik med ett valbart aktivitetsoverlay (HRV, vilopuls, sömn, steg) plottat som en streckad amber-linje i samma SVG-graf. X-axeln är datumbaserad (inte index-baserad) så att glesa biomarkörpunkter och täta aktivitetsloggar kan samplottas korrekt.

Pearson-korrelation beräknas mellan biomarkörpunkter och närmaste aktivitetslogg inom ±7 dagar. Visas som ett kort med r-värde och textuell beskrivning (`"Stark positiv korrelation"` etc.) om n ≥ 3 matchade par.

---

## Vad som återstår före distribution

### Kodblockers (väntar på användarens konton/nycklar)
- Lägg till `bundleIdentifier` (iOS) och `package` (Android) i `app.json` + skapa `eas.json` — **blockerat av Apple/Google-registrering**
- Fyll i `RC_API_KEY_IOS` och `RC_API_KEY_ANDROID` i `purchases.ts` — **hämtas från RevenueCat-dashboarden**

### Manuella åtgärder (kräver inga kodändringar)
- Fyll i `[Your Name/Company Name]` och `[your@email.com]` i `src/i18n/locales/en.json` + `sv.json` (alla `legal.*Full`-nycklar)
- Uppdatera `PRIVACY_POLICY_URL` / `TERMS_URL` i `src/screens/AuthScreen.tsx` till publika URL:er
- Hosta Privacy Policy och Terms på publik URL (krävs av App Store, Google Play, HealthKit)
- Verifiera att `OPENAI_API_KEY` är satt i Supabase Edge Function secrets
- Deploya `delete-user` Edge Function: `supabase functions deploy delete-user`
- Registrera app i App Store Connect + Google Play Console
- Native build via `eas build` (HealthKit, Health Connect och RevenueCat kräver native)

---

## Vad som ALDRIG ska ändras utan explicit instruktion
- Tabellen `biomarker_logs` och dess struktur
- Typerna `OcrScanResult`, `OcrBiomarker`, `BiomarkerLog`
- Befintliga queries mot `biomarker_logs`
- DashboardScreen, TrendScreen, CoachingScreen, ActivityScreen, HomeScreen (befintlig funktionalitet)

```

---
## `App.tsx`

```tsx
import "./src/global.css";
import "./src/i18n";
import { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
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
import LegalScreen from "./src/screens/LegalScreen";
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
  Legal: { type: "privacy" | "terms" | "disclaimer" };
};

export type TabScreenProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  NativeStackScreenProps<RootStackParamList>
>;

configurePurchases();
initI18n();

const Stack = createNativeStackNavigator<RootStackParamList>();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      retry: 2,
    },
  },
});

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [onboardingDone, setOnboardingDone] = useState<boolean | undefined>(undefined);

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

  if (session === undefined) return null;
  if (session && onboardingDone === undefined) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        {session ? (
          <NavigationContainer>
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
            </Stack.Navigator>
          </NavigationContainer>
        ) : (
          <AuthScreen />
        )}
        <StatusBar style="light" />
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

```

---
## `src/navigation/TabNavigator.tsx`

```tsx
import { View, Text, TouchableOpacity } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, Circle } from "react-native-svg";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import HomeScreen from "../screens/HomeScreen";
import DashboardScreen from "../screens/DashboardScreen";
import CoachingScreen from "../screens/CoachingScreen";
import ProfileScreen from "../screens/ProfileScreen";
import type { TabParamList, RootStackParamList } from "../../App";

const Tab = createBottomTabNavigator<TabParamList>();

function HomeIcon({ active }: { active: boolean }) {
  const color = active ? "#00E5C7" : "#8a8b91";
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9.5z"
        stroke={color} strokeWidth="1.8" strokeLinejoin="round"
      />
      <Path
        d="M9 21V12h6v9"
        stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
      />
    </Svg>
  );
}

function DataIcon({ active }: { active: boolean }) {
  const color = active ? "#00E5C7" : "#8a8b91";
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path d="M18 20V10M12 20V4M6 20v-6" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

function CoachIcon({ active }: { active: boolean }) {
  const color = active ? "#00E5C7" : "#8a8b91";
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2l2.1 5.3L19.5 9l-5.4 2.1L12 16.5l-2.1-5.4L4.5 9l5.4-2.1L12 2z"
        fill={color}
      />
      <Path
        d="M19.5 17l1 2.5L23 20l-2.5 1L19.5 23.5l-1-2.5L16 20l2.5-1L19.5 17z"
        fill={color} opacity="0.45"
      />
    </Svg>
  );
}

function ProfileIcon({ active }: { active: boolean }) {
  const color = active ? "#00E5C7" : "#8a8b91";
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth="1.8" />
      <Path
        d="M4 20c0-4 3.6-7 8-7s8 3 8 7"
        stroke={color} strokeWidth="1.8" strokeLinecap="round"
      />
    </Svg>
  );
}

const TAB_ICONS = {
  Home: HomeIcon,
  Dashboard: DataIcon,
  Coaching: CoachIcon,
  Profile: ProfileIcon,
};

function CustomTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const TAB_LABELS: Record<keyof TabParamList, string> = {
    Home: t("home.title"),
    Dashboard: "Data",
    Coaching: "Coach",
    Profile: t("profile.title"),
  };
  const parentNav = navigation.getParent<NativeStackNavigationProp<RootStackParamList>>();

  const leftRoutes = state.routes.slice(0, 2);
  const rightRoutes = state.routes.slice(2);

  function renderTab(route: (typeof state.routes)[number]) {
    const index = state.routes.indexOf(route);
    const active = state.index === index;
    const Icon = TAB_ICONS[route.name as keyof typeof TAB_ICONS];
    const label = TAB_LABELS[route.name as keyof TabParamList];

    return (
      <TouchableOpacity
        key={route.key}
        onPress={() => navigation.navigate(route.name)}
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingVertical: 8,
          borderRadius: 18,
          backgroundColor: active ? "rgba(0,229,199,0.10)" : "transparent",
        }}
        activeOpacity={0.7}
      >
        <Icon active={active} />
        <Text
          style={{
            fontSize: 10,
            fontWeight: "600",
            marginTop: 3,
            color: active ? "#00E5C7" : "#8a8b91",
            letterSpacing: 0.2,
          }}
        >
          {label}
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <View
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        alignItems: "center",
        paddingBottom: insets.bottom + 8,
        pointerEvents: "box-none",
      }}
    >
      {/* FAB scanner button */}
      <TouchableOpacity
        onPress={() => parentNav?.navigate("Scanner")}
        style={{
          position: "absolute",
          top: -26,
          width: 54,
          height: 54,
          borderRadius: 27,
          backgroundColor: "#00E5C7",
          alignItems: "center",
          justifyContent: "center",
          shadowColor: "#00E5C7",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.55,
          shadowRadius: 14,
          elevation: 10,
          zIndex: 20,
          borderWidth: 3,
          borderColor: "#0a0a0f",
        }}
        activeOpacity={0.8}
      >
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 5v14M5 12h14"
            stroke="#00211d" strokeWidth="2.5" strokeLinecap="round"
          />
        </Svg>
      </TouchableOpacity>

      {/* Glass tab bar */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: "rgba(19,20,27,0.97)",
          borderRadius: 26,
          marginHorizontal: 16,
          borderWidth: 0.5,
          borderColor: "#252630",
          height: 64,
          paddingHorizontal: 6,
          width: "91%",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.25,
          shadowRadius: 16,
          elevation: 14,
        }}
      >
        {leftRoutes.map(renderTab)}
        {/* Spacer for FAB */}
        <View style={{ width: 58 }} />
        {rightRoutes.map(renderTab)}
      </View>
    </View>
  );
}

export default function TabNavigator() {
  return (
    <Tab.Navigator
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="Coaching" component={CoachingScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

```

---
## `src/types/index.ts`

```ts
export type BiomarkerCategory =
  | "iron"
  | "vitamins"
  | "hormones"
  | "inflammation"
  | "metabolic"
  | "cardiovascular";

export interface BiomarkerLog {
  id: string;
  userId: string;
  category: BiomarkerCategory;
  name: string;
  value: number;
  unit: string;
  referenceMin: number;
  referenceMax: number;
  testedAt: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  hrv: number | null;
  restingHeartRate: number | null;
  sleepHours: number | null;
  sleepQuality: number | null;
  steps: number | null;
  activeCalories: number | null;
  recordedAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  dateOfBirth: string;
  biologicalSex: "male" | "female" | "other";
  heightCm: number;
  weightKg: number;
  createdAt: string;
}

export interface CoachingInsight {
  id: string;
  userId: string;
  title: string;
  body: string;
  category: "training" | "nutrition" | "recovery" | "sleep" | "correlation";
  priority: "low" | "medium" | "high";
  basedOnBiomarkers: string[];
  generatedAt: string;
}

export type OcrBiomarker = Omit<BiomarkerLog, "id" | "userId" | "createdAt" | "testedAt"> & {
  testedAt?: string;
};

export interface OcrScanResult {
  biomarkers: OcrBiomarker[];
  rawText: string;
  confidence: number;
}

export type HealthDocumentType =
  | "blood_test"
  | "hormone_panel"
  | "urine_analysis"
  | "ekg"
  | "sleep_report"
  | "dxa_scan"
  | "microbiome"
  | "radiology"
  | "journal"
  | "other";

export interface ExtractedMetric {
  name: string;
  displayName: string;
  valueNumeric: number | null;
  valueText: string | null;
  unit: string | null;
  referenceMin: number | null;
  referenceMax: number | null;
  referenceText: string | null;
  isAbnormal: boolean;
  category: string;
}

export interface BioAgeResult {
  biologicalAge: number;
  chronologicalAge: number;
  delta: number;
  confidence: "high" | "medium" | "low";
  positiveFactors: string[];
  negativeFactors: string[];
  potentialImprovementYears: number;
  missingKeyBiomarkers: string[];
  reasoning: string;
}

export interface HealthDocumentScanResult {
  documentType: HealthDocumentType;
  documentDate: string | null;
  aiSummary: string;
  metrics: ExtractedMetric[];
  rawText: string;
  confidence: number;
  biomarkers: OcrBiomarker[];
}

```

---
## `src/screens/AuthScreen.tsx`

```tsx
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

const PRIVACY_POLICY_URL = "https://bio-optimize.ai/privacy";
const TERMS_URL = "https://bio-optimize.ai/terms";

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
          contentContainerClassName="flex-1 px-6 pt-16 pb-10"
          keyboardShouldPersistTaps="handled"
        >
          {/* Logo */}
          <View className="mb-12">
            <Logomark />
          </View>

          {/* Headline */}
          <View className="flex-1 justify-center">
            <Text
              className="text-bio-text font-bold leading-tight mb-4"
              style={{ fontSize: 36, letterSpacing: -1 }}
            >
              {t("auth.headline")}{"\n"}
              <Text className="text-bio-accent">{t("auth.headlineAccent")}</Text>.
            </Text>
            <Text
              className="text-bio-muted leading-relaxed mb-8"
              style={{ fontSize: 15, maxWidth: 280 }}
            >
              {t("auth.subheadline")}
            </Text>

            {/* Inputs */}
            <TextInput
              className="bg-bio-card text-bio-text px-4 mb-3 text-base border border-bio-border"
              style={{ height: 52, borderRadius: 14 }}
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
              <Text className="text-bio-danger text-sm mt-3">{error}</Text>
            )}
          </View>

          {/* Medical Disclaimer — shown only during signup */}
          {mode === "signup" && (
            <View style={{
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
          <View className="gap-3">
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

```

---
## `src/screens/OnboardingScreen.tsx`

```tsx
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
    const { data: { user } } = await supabase.auth.getUser();
    if (user) await markOnboardingDone(user.id);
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
            onPress={() => finish(false)}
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
            <TouchableOpacity
              onPress={() => finish(true)}
              style={{
                height: 56,
                borderRadius: 999,
                backgroundColor: "#00E5C7",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 12,
                shadowColor: "#00E5C7",
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.3,
                shadowRadius: 18,
                elevation: 6,
              }}
            >
              <Text style={{ color: "#00211d", fontSize: 16, fontWeight: "700" }}>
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

```

---
## `src/screens/HomeScreen.tsx`

```tsx
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import Svg, { Circle, Path } from "react-native-svg";
import type { TabScreenProps } from "../../App";
import { supabase } from "../services/supabase/client";
import { BIOMARKER_LABELS } from "../constants";
import { useTranslation } from "react-i18next";
import OfflineBanner from "../components/OfflineBanner";
import { usePremium } from "../hooks/usePremium";
import { computeCategoryScores, type CategoryScore } from "../services/healthScores";

function getDocTypeLabels(t: (k: string) => string): Record<string, string> {
  return {
    blood_test: t("documentTypes.blood_test"),
    hormone_panel: t("documentTypes.hormone_panel"),
    urine_analysis: t("documentTypes.urine_analysis"),
    ekg: t("documentTypes.ekg"),
    sleep_report: t("documentTypes.sleep_report"),
    dxa_scan: t("documentTypes.dxa_scan"),
    microbiome: t("documentTypes.microbiome"),
    radiology: t("documentTypes.radiology"),
    journal: t("documentTypes.journal"),
    other: t("documentTypes.other"),
  };
}

const DOC_TYPE_COLORS: Record<string, string> = {
  blood_test: "#00E5C7",
  hormone_panel: "#c084fc",
  urine_analysis: "#fbbf24",
  ekg: "#f87171",
  sleep_report: "#818cf8",
  dxa_scan: "#34d399",
  microbiome: "#fb923c",
  radiology: "#94a3b8",
  journal: "#64748b",
  other: "#00E5C7",
};

type Props = TabScreenProps<"Home">;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("sv-SE", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function todayFormatted(): string {
  return new Date().toLocaleDateString("sv-SE", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function capitalizeFirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function SmallRing({ score, color, size = 52 }: { score: number; color: string; size?: number }) {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ transform: [{ rotate: "-90deg" }] }}
    >
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke="rgba(255,255,255,0.06)"
        strokeWidth={stroke}
        fill="none"
      />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color}
        strokeWidth={stroke}
        fill="none"
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function CategoryCard({ item }: { item: CategoryScore }) {
  const { t } = useTranslation();
  const scoreColor =
    item.score >= 80 ? item.color : item.score >= 60 ? "#fbbf24" : "#ff5d6c";
  return (
    <View
      style={{
        width: 100,
        backgroundColor: "#16171f",
        borderRadius: 16,
        borderWidth: 0.5,
        borderColor: "#1e2028",
        alignItems: "center",
        paddingVertical: 14,
        paddingHorizontal: 8,
      }}
    >
      <View style={{ position: "relative", width: 52, height: 52, marginBottom: 8 }}>
        <SmallRing score={item.score} color={scoreColor} size={52} />
        <View
          style={{
            position: "absolute",
            inset: 0,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            style={{
              fontSize: 14,
              fontWeight: "700",
              color: "#f4f5f8",
              letterSpacing: -0.4,
            }}
          >
            {item.score}
          </Text>
        </View>
      </View>
      <Text
        style={{
          fontSize: 10,
          fontWeight: "600",
          color: "#4a4b55",
          textAlign: "center",
          letterSpacing: 0.2,
          lineHeight: 14,
        }}
        numberOfLines={2}
      >
        {t(`categories.${item.category}` as never)}
      </Text>
      <Text
        style={{ fontSize: 9, color: "#2e2f38", marginTop: 3 }}
      >
        {t("home.markerCount", { count: item.count })}
      </Text>
    </View>
  );
}

function ScoreRing({ score, size = 88 }: { score: number; size?: number }) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ transform: [{ rotate: "-90deg" }] }}
    >
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke="rgba(255,255,255,0.06)"
        strokeWidth={stroke}
        fill="none"
      />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke="#00E5C7"
        strokeWidth={stroke}
        fill="none"
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export default function HomeScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const DOC_TYPE_LABELS = getDocTypeLabels(t);
  const { data: biomarkerRows, isLoading: isLoadingBio } = useQuery({
    queryKey: ["home_latest_scan"],
    queryFn: async () => {
      const { data } = await supabase
        .from("biomarker_logs")
        .select("tested_at, value, reference_min, reference_max, name, category")
        .order("tested_at", { ascending: false })
        .limit(60);
      return data ?? [];
    },
  });

  const { data: profile } = useQuery({
    queryKey: ["user_profile"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .from("user_profiles")
        .select("full_name, date_of_birth, biological_sex")
        .eq("id", user.id)
        .maybeSingle();
      return data;
    },
  });

  const { data: totalCount } = useQuery({
    queryKey: ["home_total_count"],
    queryFn: async () => {
      const { count } = await supabase
        .from("biomarker_logs")
        .select("*", { count: "exact", head: true });
      return count ?? 0;
    },
  });

  const { isPremium } = usePremium();

  const { data: bioAge } = useQuery({
    queryKey: ["bio_age"],
    queryFn: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .from("bio_age_estimates")
        .select("biological_age, delta, calculated_at")
        .eq("user_id", user.id)
        .order("calculated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data as { biological_age: number; delta: number; calculated_at: string } | null;
    },
  });

  const { data: recentDocs } = useQuery({
    queryKey: ["home_recent_docs"],
    queryFn: async () => {
      const { data } = await supabase
        .from("health_documents")
        .select("id, document_type, document_date, ai_summary, health_metrics(is_abnormal)")
        .order("document_date", { ascending: false })
        .limit(4);
      return (data ?? []) as {
        id: string;
        document_type: string;
        document_date: string;
        ai_summary: string;
        health_metrics: { is_abnormal: boolean }[];
      }[];
    },
  });

  function handleNewScan() {
    if (!isPremium && (totalCount ?? 0) > 0) {
      navigation.navigate("Upgrade", {});
    } else {
      navigation.navigate("Scanner");
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  const firstName = profile?.full_name?.split(" ")[0] ?? "";

  const latestDate = biomarkerRows?.[0]?.tested_at?.slice(0, 10);

  const latestScanRows = useMemo(() => {
    return latestDate
      ? (biomarkerRows ?? []).filter((r) => r.tested_at.slice(0, 10) === latestDate)
      : [];
  }, [biomarkerRows, latestDate]);

  const { abnormalCount, optimalCount, score } = useMemo(() => {
    const abnormal = latestScanRows.filter(
      (r) => r.value < r.reference_min || r.value > r.reference_max
    ).length;
    const total = latestScanRows.length;
    return {
      abnormalCount: abnormal,
      optimalCount: total - abnormal,
      score: total > 0 ? Math.round(((total - abnormal) / total) * 100) : 0,
    };
  }, [latestScanRows]);

  const latestScanCount = latestScanRows.length;

  const trendRows = useMemo(() => latestScanRows.slice(0, 4), [latestScanRows]);

  const categoryScores = useMemo(() => computeCategoryScores(latestScanRows), [latestScanRows]);

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      <OfflineBanner />
      <ScrollView contentContainerClassName="px-4 pt-4 pb-28">

        {/* Header */}
        <View className="flex-row justify-between items-center mb-5 px-1">
          <View>
            <Text className="text-bio-muted" style={{ fontSize: 13, fontWeight: "500" }}>
              {capitalizeFirst(todayFormatted())}
            </Text>
            <Text
              className="text-bio-text font-bold mt-0.5"
              style={{ fontSize: 26, letterSpacing: -0.6 }}
            >
              {firstName ? `Hej, ${firstName}` : "Hej!"}
            </Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate("Profile")}>
            <View
              className="w-11 h-11 rounded-full items-center justify-center"
              style={{
                backgroundColor: "#00211d",
                borderWidth: 2,
                borderColor: "#00E5C7",
              }}
            >
              <Text className="text-bio-accent font-bold" style={{ fontSize: 17 }}>
                {firstName ? firstName.charAt(0).toUpperCase() : "?"}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Hero card */}
        <View
          className="rounded-[18px] p-5 mb-3 overflow-hidden"
          style={{
            backgroundColor: "#1d1f2a",
            borderWidth: 0.5,
            borderColor: "#252630",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.03,
            shadowRadius: 0,
          }}
        >
          {/* Glow */}
          <View
            className="absolute -top-10 -right-10 w-44 h-44 rounded-full"
            style={{ backgroundColor: "rgba(0,229,199,0.12)" }}
            pointerEvents="none"
          />

          <View className="flex-row justify-between items-start mb-3">
            <View>
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 11, letterSpacing: 1.3 }}
              >
                {t("home.latestMeasurement")}
              </Text>
              <Text className="text-bio-text mt-1" style={{ fontSize: 13 }}>
                {latestDate ? `${formatDate(latestDate)} · ${t("home.biomarkersCount", { count: latestScanCount })}` : t("home.noData")}
              </Text>
            </View>
            {latestDate && (
              <View
                className="flex-row items-center gap-1 rounded-full px-3 py-1"
                style={{
                  backgroundColor: abnormalCount > 0
                    ? "rgba(255,93,108,0.14)"
                    : "rgba(0,229,199,0.13)",
                }}
              >
                <View
                  className="w-1.5 h-1.5 rounded-full"
                  style={{
                    backgroundColor: abnormalCount > 0 ? "#ff5d6c" : "#00E5C7",
                  }}
                />
                <Text
                  className="font-semibold"
                  style={{
                    fontSize: 10.5,
                    color: abnormalCount > 0 ? "#ff5d6c" : "#00E5C7",
                  }}
                >
                  {abnormalCount > 0 ? t("home.abnormalCount", { count: abnormalCount }) : t("home.allNormal")}
                </Text>
              </View>
            )}
          </View>

          {/* Score ring */}
          {isLoadingBio ? (
            <View className="items-center py-4">
              <ActivityIndicator color="#00E5C7" size="small" />
            </View>
          ) : latestDate ? (
            <View className="flex-row items-center gap-5 mt-2">
              <View style={{ position: "relative", width: 88, height: 88 }}>
                <ScoreRing score={score} size={88} />
                <View
                  className="absolute inset-0 items-center justify-center"
                  style={{ transform: [{ rotate: "0deg" }] }}
                >
                  <Text
                    className="text-bio-text font-bold"
                    style={{ fontSize: 22, letterSpacing: -0.8 }}
                  >
                    {score}
                  </Text>
                </View>
              </View>
              <View className="flex-1">
                <Text className="text-bio-muted" style={{ fontSize: 12, fontWeight: "500" }}>
                  Hälsoindex
                </Text>
                <View className="flex-row items-baseline gap-1.5 mt-1">
                  <Text
                    className="text-bio-text font-bold"
                    style={{ fontSize: 38, letterSpacing: -1.4, lineHeight: 38 }}
                  >
                    {score}
                  </Text>
                  <Text className="text-bio-muted" style={{ fontSize: 14 }}>/ 100</Text>
                </View>
                <Text
                  className="text-bio-accent font-semibold mt-1"
                  style={{ fontSize: 12 }}
                >
                  {t("home.optimalOf", { optimal: optimalCount, total: latestScanCount })}
                </Text>
              </View>
            </View>
          ) : (
            <Text className="text-bio-muted text-sm mt-2">
              {t("home.uploadFirst")}
            </Text>
          )}
        </View>

        {/* Quick stats */}
        <View className="flex-row gap-2 mb-3">
          {[
            { label: t("common.total"), value: totalCount ?? "—", color: "text-bio-text" },
            { label: t("common.abnormal"), value: latestDate ? abnormalCount : "—", color: "text-bio-danger" },
            { label: t("common.optimal"), value: latestDate ? optimalCount : "—", color: "text-bio-accent" },
          ].map((s) => (
            <View
              key={s.label}
              className="flex-1 rounded-[18px] p-3"
              style={{
                backgroundColor: "#16171f",
                borderWidth: 0.5,
                borderColor: "#1e2028",
              }}
            >
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 11, letterSpacing: 0.4 }}
              >
                {s.label}
              </Text>
              <Text
                className={`${s.color} font-bold mt-1.5`}
                style={{ fontSize: 26, letterSpacing: -0.7, lineHeight: 26 }}
              >
                {s.value}
              </Text>
            </View>
          ))}
        </View>

        {/* Category scores */}
        {categoryScores.length > 0 && (
          <>
            <View className="flex-row justify-between items-center mb-2 px-1">
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 12, letterSpacing: 0.4 }}
              >
                Hälsokategorier
              </Text>
              <Text style={{ fontSize: 11, color: "#2e2f38" }}>
                {categoryScores.length} kategorier
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
              style={{ marginBottom: 12 }}
            >
              {categoryScores.map((item) => (
                <CategoryCard key={item.category} item={item} />
              ))}
            </ScrollView>
          </>
        )}

        {/* Bio Age widget */}
        <TouchableOpacity
          onPress={() => navigation.navigate("BioAge")}
          className="rounded-[18px] p-4 mb-3"
          style={{
            backgroundColor: "#16171f",
            borderWidth: 0.5,
            borderColor: bioAge ? (bioAge.delta <= 0 ? "rgba(0,229,199,0.2)" : "rgba(255,93,108,0.2)") : "#1e2028",
          }}
        >
          {bioAge ? (
            <View className="flex-row items-center justify-between">
              <View>
                <Text
                  className="text-bio-muted font-semibold uppercase"
                  style={{ fontSize: 11, letterSpacing: 0.4 }}
                >
                  Biologisk ålder
                </Text>
                <View className="flex-row items-baseline gap-1.5 mt-1">
                  <Text
                    className="text-bio-text font-bold"
                    style={{ fontSize: 38, letterSpacing: -1.4, lineHeight: 38 }}
                  >
                    {Math.round(bioAge.biological_age)}
                  </Text>
                  <Text className="text-bio-muted" style={{ fontSize: 14 }}>
                    år
                  </Text>
                </View>
              </View>
              <View className="items-center">
                <View
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor:
                      bioAge.delta <= 0
                        ? "rgba(0,229,199,0.12)"
                        : "rgba(255,93,108,0.12)",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 16,
                      fontWeight: "700",
                      color: bioAge.delta <= 0 ? "#00E5C7" : "#ff5d6c",
                    }}
                  >
                    {bioAge.delta <= 0 ? "−" : "+"}
                    {Math.abs(Math.round(bioAge.delta))} år
                  </Text>
                </View>
                <Text
                  className="text-bio-muted text-center mt-1"
                  style={{ fontSize: 10 }}
                >
                  {bioAge.delta <= 0 ? "biologiskt yngre" : "biologiskt äldre"}
                </Text>
              </View>
            </View>
          ) : (
            <View className="flex-row items-center justify-between">
              <View className="flex-1 mr-4">
                <Text
                  className="text-bio-muted font-semibold uppercase"
                  style={{ fontSize: 11, letterSpacing: 0.4 }}
                >
                  Biologisk ålder
                </Text>
                <Text
                  className="text-bio-text font-semibold mt-1"
                  style={{ fontSize: 14 }}
                >
                  Beräkna din biologiska ålder →
                </Text>
              </View>
              <Text
                style={{ fontSize: 38, color: "#2a2b35", fontWeight: "700", lineHeight: 38 }}
              >
                ?
              </Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Primary CTA */}
        <TouchableOpacity
          className="items-center mb-3"
          style={{
            height: 56,
            borderRadius: 999,
            backgroundColor: "#00E5C7",
            shadowColor: "#00E5C7",
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.3,
            shadowRadius: 18,
            elevation: 6,
            justifyContent: "center",
          }}
          onPress={handleNewScan}
        >
          <Text
            className="font-semibold"
            style={{ color: "#00211d", fontSize: 16, letterSpacing: -0.1 }}
          >
            + Ladda upp dokument
          </Text>
        </TouchableOpacity>

        {/* Trend cards */}
        {trendRows.length > 0 && (
          <>
            <View className="flex-row justify-between items-center mb-2 px-1">
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 12, letterSpacing: 0.4 }}
              >
                Trender
              </Text>
            </View>
            <View className="flex-row flex-wrap gap-2 mb-3">
              {trendRows.map((r, i) => {
                const inRange = r.value >= r.reference_min && r.value <= r.reference_max;
                const label = BIOMARKER_LABELS[r.name] ?? r.name;
                return (
                  <View
                    key={i}
                    className="rounded-[18px] p-3.5"
                    style={{
                      width: "48.5%",
                      backgroundColor: "#16171f",
                      borderWidth: 0.5,
                      borderColor: "#1e2028",
                    }}
                  >
                    <Text
                      className="text-bio-muted font-medium"
                      style={{ fontSize: 12 }}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                    <Text
                      className="font-bold mt-2"
                      style={{
                        fontSize: 22,
                        letterSpacing: -0.5,
                        lineHeight: 22,
                        color: inRange ? "#f4f5f8" : "#ff5d6c",
                      }}
                    >
                      {r.value}
                    </Text>
                    <View
                      className="flex-row items-center gap-1 mt-0.5"
                      style={{ opacity: 0.6 }}
                    >
                      <View
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: inRange ? "#00E5C7" : "#ff5d6c" }}
                      />
                      <Text style={{ fontSize: 10, color: inRange ? "#00E5C7" : "#ff5d6c" }}>
                        {inRange ? t("common.normal") : t("common.abnormal")}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {/* Recent documents */}
        {recentDocs && recentDocs.length > 0 && (
          <>
            <View className="flex-row justify-between items-center mb-2 px-1">
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 12, letterSpacing: 0.4 }}
              >
                Senaste dokument
              </Text>
              <TouchableOpacity onPress={() => navigation.navigate("Dashboard")}>
                <Text className="text-bio-accent font-semibold" style={{ fontSize: 13 }}>
                  Visa alla
                </Text>
              </TouchableOpacity>
            </View>
            <View style={{ gap: 8, marginBottom: 12 }}>
              {recentDocs.map((doc) => {
                const color = DOC_TYPE_COLORS[doc.document_type] ?? "#00E5C7";
                const label = DOC_TYPE_LABELS[doc.document_type] ?? "Hälsodokument";
                const abnormal = doc.health_metrics.filter((m) => m.is_abnormal).length;
                const total = doc.health_metrics.length;
                const dateStr = new Date(doc.document_date).toLocaleDateString("sv-SE", {
                  month: "short",
                  day: "numeric",
                });
                return (
                  <View
                    key={doc.id}
                    style={{
                      backgroundColor: "#16171f",
                      borderRadius: 16,
                      borderWidth: 0.5,
                      borderColor: "#1e2028",
                      flexDirection: "row",
                      alignItems: "center",
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      gap: 12,
                    }}
                  >
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 10,
                        backgroundColor: `${color}18`,
                        borderWidth: 0.5,
                        borderColor: `${color}40`,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <View style={{ width: 10, height: 10, borderRadius: 99, backgroundColor: color }} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: "600", color: "#f4f5f8" }} numberOfLines={1}>
                        {label}
                      </Text>
                      <Text style={{ fontSize: 11, color: "#4a4b55", marginTop: 1 }}>
                        {dateStr} · {total} mätvärden
                      </Text>
                    </View>
                    {abnormal > 0 ? (
                      <View
                        style={{
                          backgroundColor: "rgba(255,93,108,0.12)",
                          borderRadius: 999,
                          paddingHorizontal: 9,
                          paddingVertical: 4,
                        }}
                      >
                        <Text style={{ fontSize: 11, color: "#ff5d6c", fontWeight: "600" }}>
                          {abnormal} avv.
                        </Text>
                      </View>
                    ) : total > 0 ? (
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 99,
                          backgroundColor: color,
                          opacity: 0.7,
                        }}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          </>
        )}

        {/* AI Coach teaser */}
        <View className="flex-row justify-between items-center mb-2 px-1">
          <Text
            className="text-bio-muted font-semibold uppercase"
            style={{ fontSize: 12, letterSpacing: 0.4 }}
          >
            AI Coach
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate("Coaching")}>
            <Text className="text-bio-accent font-semibold" style={{ fontSize: 13 }}>
              Visa allt
            </Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          className="rounded-[18px] p-4 mb-4"
          style={{
            backgroundColor: "#16171f",
            borderWidth: 0.5,
            borderColor: "#1e2028",
          }}
          onPress={() => navigation.navigate("Coaching")}
        >
          <View className="flex-row gap-3">
            <View
              className="w-10 h-10 rounded-xl items-center justify-center flex-shrink-0"
              style={{ backgroundColor: "#00211d" }}
            >
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3z"
                  fill="#00E5C7"
                />
              </Svg>
            </View>
            <View className="flex-1">
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 11, letterSpacing: 0.6 }}
              >
                Personlig rekommendation
              </Text>
              <Text
                className="text-bio-text font-semibold mt-1"
                style={{ fontSize: 15, lineHeight: 21 }}
              >
                Öppna AI Coach för insikter om dina värden.
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Secondary nav */}
        <View className="flex-row gap-2 mb-3">
          <TouchableOpacity
            className="flex-1 rounded-[18px] py-4 items-center"
            style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            onPress={() => navigation.navigate("Dashboard")}
          >
            <Text className="text-bio-text font-semibold" style={{ fontSize: 14 }}>
              Dashboard
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            className="flex-1 rounded-[18px] py-4 items-center"
            style={{ backgroundColor: "#16171f", borderWidth: 1, borderColor: "#00E5C7" }}
            onPress={() => navigation.navigate("Coaching")}
          >
            <Text className="text-bio-accent font-semibold" style={{ fontSize: 14 }}>
              AI Coaching
            </Text>
          </TouchableOpacity>
        </View>

        <View className="flex-row gap-2 mb-3">
          <TouchableOpacity
            className="flex-1 rounded-[18px] py-3.5 items-center"
            style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            onPress={() => navigation.navigate("Compare")}
          >
            <Text className="text-bio-muted font-semibold" style={{ fontSize: 13 }}>
              {t("dashboard.compare")}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            className="flex-1 rounded-[18px] py-3.5 items-center"
            style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            onPress={() => navigation.navigate("Activity")}
          >
            <Text className="text-bio-muted font-semibold" style={{ fontSize: 13 }}>
              {t("dashboard.logActivity")}
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          className="rounded-[18px] py-3.5 items-center mb-6"
          style={{
            backgroundColor: "rgba(0,229,199,0.07)",
            borderWidth: 0.5,
            borderColor: "rgba(0,229,199,0.3)",
          }}
          onPress={() => navigation.navigate("BodyMap")}
        >
          <Text style={{ color: "#00E5C7", fontSize: 13, fontWeight: "600" }}>
            {t("organs.bodyMap")}
          </Text>
        </TouchableOpacity>

        {/* Logout */}
        <TouchableOpacity className="items-center" onPress={handleLogout}>
          <Text className="text-bio-faint" style={{ fontSize: 12 }}>Logga ut</Text>
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  );
}

```

---
## `src/screens/DashboardScreen.tsx`

```tsx
import { useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import Svg, { Path } from "react-native-svg";
import type { TabScreenProps } from "../../App";
import { supabase } from "../services/supabase/client";
import { BIOMARKER_LABELS } from "../constants";
import { useTranslation } from "react-i18next";
import { getPersonalizedRange } from "../services/referenceRanges";
import CatIcon from "../components/CatIcon";
import BioBadge from "../components/BioBadge";
import type { BiomarkerCategory } from "../types";
import OfflineBanner from "../components/OfflineBanner";
import { usePremium } from "../hooks/usePremium";

type Props = TabScreenProps<"Dashboard">;
type DashView = "biomarkers" | "documents";

type BiomarkerRow = {
  id: string;
  category: BiomarkerCategory;
  name: string;
  value: number;
  unit: string;
  reference_min: number;
  reference_max: number;
  tested_at: string;
};

type HealthDocRow = {
  id: string;
  document_type: string;
  document_date: string;
  ai_summary: string;
  confidence: number;
  health_metrics: { is_abnormal: boolean }[];
};

const PAGE_SIZE = 60;
type Period = "30" | "90" | "180" | "all";

const DOC_TYPE_COLORS: Record<string, string> = {
  blood_test: "#00E5C7",
  hormone_panel: "#c084fc",
  urine_analysis: "#fbbf24",
  ekg: "#f87171",
  sleep_report: "#818cf8",
  dxa_scan: "#34d399",
  microbiome: "#fb923c",
  radiology: "#94a3b8",
  journal: "#64748b",
  other: "#00E5C7",
};

async function fetchBiomarkersPage(
  offset: number,
  category: BiomarkerCategory | null,
  period: Period
): Promise<BiomarkerRow[]> {
  let query = supabase
    .from("biomarker_logs")
    .select("id, category, name, value, unit, reference_min, reference_max, tested_at")
    .order("tested_at", { ascending: false })
    .range(offset, offset + PAGE_SIZE - 1);
  if (category) query = query.eq("category", category);
  if (period !== "all") {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - parseInt(period));
    query = query.gte("tested_at", cutoff.toISOString().slice(0, 10));
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

function groupByDate<T>(rows: T[], dateKey: keyof T): Record<string, T[]> {
  return rows.reduce<Record<string, T[]>>((acc, row) => {
    const raw = String(row[dateKey] ?? "");
    const date = raw.slice(0, 10);
    if (!acc[date]) acc[date] = [];
    acc[date].push(row);
    return acc;
  }, {});
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("sv-SE", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function isInRange(value: number, min: number, max: number): boolean {
  return value >= min && value <= max;
}

export default function DashboardScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [activeView, setActiveView] = useState<DashView>("biomarkers");
  const [activeCategory, setActiveCategory] = useState<BiomarkerCategory | null>(
    (route.params as { initialCategory?: BiomarkerCategory } | undefined)?.initialCategory ?? null
  );
  const [activePeriod, setActivePeriod] = useState<Period>("all");
  const { isPremium } = usePremium();

  const CATEGORY_LABELS: Record<BiomarkerCategory, string> = {
    iron: t("categories.iron"),
    vitamins: t("categories.vitamins"),
    hormones: t("categories.hormones"),
    inflammation: t("categories.inflammation"),
    metabolic: t("categories.metabolic"),
    cardiovascular: t("categories.cardiovascular"),
  };

  const PERIOD_LABELS: Record<Period, string> = {
    "30": "30d",
    "90": t("dashboard.period90"),
    "180": t("dashboard.period180"),
    "all": t("dashboard.all"),
  };

  const DOC_TYPE_LABELS: Record<string, string> = {
    blood_test: t("documentTypes.blood_test"),
    hormone_panel: t("documentTypes.hormone_panel"),
    urine_analysis: t("documentTypes.urine_analysis"),
    ekg: t("documentTypes.ekg"),
    sleep_report: t("documentTypes.sleep_report"),
    dxa_scan: t("documentTypes.dxa_scan"),
    microbiome: t("documentTypes.microbiome"),
    radiology: t("documentTypes.radiology"),
    journal: t("documentTypes.journal"),
    other: t("documentTypes.other"),
  };

  const { data: profile } = useQuery({
    queryKey: ["user_profile"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .from("user_profiles")
        .select("full_name, date_of_birth, biological_sex")
        .eq("id", user.id)
        .maybeSingle();
      return data;
    },
  });

  const profileSex = (profile?.biological_sex ?? null) as "male" | "female" | "other" | null;

  function effectiveRange(b: BiomarkerRow): { min: number; max: number } {
    if (profileSex && profileSex !== "other") {
      const personalized = getPersonalizedRange(b.name, b.unit, profileSex);
      if (personalized) return personalized;
    }
    return { min: b.reference_min, max: b.reference_max };
  }

  // --- Biomarker query (existing) ---
  const {
    data: bioData,
    isLoading: isLoadingBio,
    error: bioError,
    refetch: refetchBio,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["biomarker_logs", activeCategory, activePeriod],
    queryFn: ({ pageParam }) => fetchBiomarkersPage(pageParam, activeCategory, activePeriod),
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === PAGE_SIZE ? allPages.flat().length : undefined,
    initialPageParam: 0,
  });

  // --- Health documents query (new) ---
  const {
    data: docsData,
    isLoading: isLoadingDocs,
    error: docsError,
    refetch: refetchDocs,
  } = useQuery({
    queryKey: ["health_documents", activePeriod],
    queryFn: async () => {
      let query = supabase
        .from("health_documents")
        .select("id, document_type, document_date, ai_summary, confidence, health_metrics(is_abnormal)")
        .order("document_date", { ascending: false })
        .limit(100);

      if (activePeriod !== "all") {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - parseInt(activePeriod));
        query = query.gte("document_date", cutoff.toISOString());
      }

      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data ?? []) as HealthDocRow[];
    },
    enabled: activeView === "documents",
  });

  async function handleDeleteScan(date: string) {
    Alert.alert(
      t("dashboard.deleteReading"),
      t("dashboard.deleteReadingMessage", { date: formatDate(date) }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            const nextDay = new Date(date);
            nextDay.setDate(nextDay.getDate() + 1);
            const { error } = await supabase
              .from("biomarker_logs")
              .delete()
              .eq("user_id", user.id)
              .gte("tested_at", date)
              .lt("tested_at", nextDay.toISOString().slice(0, 10));
            if (!error) {
              await queryClient.invalidateQueries({ queryKey: ["biomarker_logs"] });
              await queryClient.invalidateQueries({ queryKey: ["home_latest_scan"] });
              await queryClient.invalidateQueries({ queryKey: ["home_total_count"] });
            }
          },
        },
      ]
    );
  }

  async function handleDeleteDocument(doc: HealthDocRow) {
    Alert.alert(
      t("dashboard.deleteDocument"),
      t("dashboard.deleteDocumentMessage"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            const { error } = await supabase
              .from("health_documents")
              .delete()
              .eq("id", doc.id)
              .eq("user_id", user.id);
            if (!error) {
              await queryClient.invalidateQueries({ queryKey: ["health_documents"] });
              await queryClient.invalidateQueries({ queryKey: ["home_recent_docs"] });
            }
          },
        },
      ]
    );
  }

  const allBioRows = bioData?.pages.flat() ?? [];
  const groupedBio = groupByDate(allBioRows, "tested_at");
  const bioDates = Object.keys(groupedBio);

  const allDocs = docsData ?? [];
  const groupedDocs = groupByDate(allDocs, "document_date");
  const docDates = Object.keys(groupedDocs);

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      <OfflineBanner />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>

        {/* Header */}
        <View className="px-5 pt-4 pb-5 flex-row justify-between items-center">
          <View>
            <Text className="text-bio-muted" style={{ fontSize: 13 }}>{t("dashboard.overviewSubtitle")}</Text>
            <Text
              className="text-bio-text font-bold mt-0.5"
              style={{ fontSize: 28, letterSpacing: -0.7 }}
            >
              {t("dashboard.myValues")}
            </Text>
          </View>
          <View className="flex-row items-center gap-4">
            <TouchableOpacity
              onPress={() => navigation.navigate("Compare")}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: "rgba(0,229,199,0.10)",
                borderWidth: 0.5,
                borderColor: "#00E5C7",
              }}
            >
              <Text style={{ color: "#00E5C7", fontSize: 12, fontWeight: "600" }}>{t("dashboard.compare")}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.navigate("Profile")}>
              <Text className="text-bio-accent font-semibold" style={{ fontSize: 13 }}>{t("profile.title")}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Action buttons */}
        <View className="flex-row gap-3 px-4 mb-3">
          <TouchableOpacity
            style={{
              flex: 1, height: 48, borderRadius: 999,
              backgroundColor: "#00E5C7",
              alignItems: "center", justifyContent: "center",
              shadowColor: "#00E5C7", shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.25, shadowRadius: 12, elevation: 4,
            }}
            onPress={() => isPremium ? navigation.navigate("Scanner") : navigation.navigate("Upgrade", {})}
          >
            <Text style={{ color: "#00211d", fontSize: 14, fontWeight: "600" }}>{t("dashboard.uploadButton")}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={{
              flex: 1, height: 48, borderRadius: 999,
              backgroundColor: "#16171f",
              borderWidth: 1, borderColor: "#00E5C7",
              alignItems: "center", justifyContent: "center",
            }}
            onPress={() => navigation.navigate("Coaching")}
          >
            <Text style={{ color: "#00E5C7", fontSize: 14, fontWeight: "600" }}>{t("dashboard.aiCoaching")}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={{
            marginHorizontal: 16, height: 44, borderRadius: 999,
            backgroundColor: "#16171f",
            borderWidth: 0.5, borderColor: "#1e2028",
            alignItems: "center", justifyContent: "center",
            marginBottom: 20,
          }}
          onPress={() => navigation.navigate("Activity")}
        >
          <Text style={{ color: "#8a8b91", fontSize: 13, fontWeight: "600" }}>{t("dashboard.logActivity")}</Text>
        </TouchableOpacity>

        {/* View toggle */}
        <View className="px-4 mb-4">
          <View
            style={{
              flexDirection: "row",
              padding: 3,
              borderRadius: 999,
              backgroundColor: "rgba(255,255,255,0.05)",
              borderWidth: 0.5,
              borderColor: "#1e2028",
            }}
          >
            {([
              { key: "biomarkers", label: t("dashboard.biomarkers") },
              { key: "documents", label: t("dashboard.allDocuments") },
            ] as { key: DashView; label: string }[]).map((v) => (
              <TouchableOpacity
                key={v.key}
                onPress={() => setActiveView(v.key)}
                style={{
                  flex: 1,
                  paddingVertical: 9,
                  borderRadius: 999,
                  alignItems: "center",
                  backgroundColor: activeView === v.key ? "#1d1f2a" : "transparent",
                  borderWidth: activeView === v.key ? 0.5 : 0,
                  borderColor: "#252630",
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: activeView === v.key ? "#f4f5f8" : "#8a8b91",
                  }}
                >
                  {v.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Period segmented control */}
        <View className="px-4 mb-3">
          <View
            style={{
              flexDirection: "row",
              padding: 3,
              borderRadius: 999,
              backgroundColor: "rgba(255,255,255,0.05)",
              borderWidth: 0.5,
              borderColor: "#1e2028",
            }}
          >
            {(["30", "90", "180", "all"] as Period[]).map((p) => (
              <TouchableOpacity
                key={p}
                onPress={() => setActivePeriod(p)}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 999,
                  alignItems: "center",
                  backgroundColor: activePeriod === p ? "#1d1f2a" : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: activePeriod === p ? "#f4f5f8" : "#8a8b91",
                  }}
                >
                  {PERIOD_LABELS[p]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* ================================================================ */}
        {/* BLODVÄRDEN VIEW                                                  */}
        {/* ================================================================ */}
        {activeView === "biomarkers" && (
          <>
            {/* Category chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="mb-5"
              contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}
            >
              {([["all", t("common.all")], ...Object.entries(CATEGORY_LABELS)] as [string, string][]).map(
                ([key, label]) => {
                  const isActive = key === "all" ? activeCategory === null : activeCategory === key;
                  return (
                    <TouchableOpacity
                      key={key}
                      onPress={() =>
                        setActiveCategory(
                          key === "all" ? null : (activeCategory === key ? null : (key as BiomarkerCategory))
                        )
                      }
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor: isActive ? "#f4f5f8" : "transparent",
                        borderWidth: 0.5,
                        borderColor: isActive ? "transparent" : "#1e2028",
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "600",
                          color: isActive ? "#0a0a0f" : "#8a8b91",
                        }}
                      >
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                }
              )}
            </ScrollView>

            {isLoadingBio && (
              <View className="items-center mt-12">
                <ActivityIndicator size="large" color="#00E5C7" />
                <Text className="text-bio-muted mt-3" style={{ fontSize: 13 }}>{t("dashboard.fetchingResults")}</Text>
              </View>
            )}

            {bioError && (
              <View className="items-center mt-12">
                <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center", marginBottom: 16 }}>
                  {t("dashboard.couldNotFetchData")}
                </Text>
                <TouchableOpacity onPress={() => refetchBio()}>
                  <Text className="text-bio-accent" style={{ fontSize: 13 }}>{t("common.retry")}</Text>
                </TouchableOpacity>
              </View>
            )}

            {!isLoadingBio && !bioError && bioDates.length === 0 && (
              <View className="items-center mt-16 px-8">
                <Text className="text-bio-text font-semibold text-lg mb-2 text-center">
                  {activeCategory || activePeriod !== "all"
                    ? t("results.noResults")
                    : t("dashboard.noBloodTests")}
                </Text>
                <Text className="text-bio-muted text-sm text-center" style={{ lineHeight: 20 }}>
                  {activeCategory || activePeriod !== "all"
                    ? t("dashboard.tryAnotherFilter")
                    : t("dashboard.uploadFirst")}
                </Text>
              </View>
            )}

            {bioDates.map((date) => {
              const rows = groupedBio[date] as BiomarkerRow[];
              const abnormal = rows.filter((r) => {
                const { min, max } = effectiveRange(r);
                return !isInRange(r.value, min, max);
              });
              const byCategory = rows.reduce<Record<string, BiomarkerRow[]>>((acc, r) => {
                const key = r.category ?? "metabolic";
                if (!acc[key]) acc[key] = [];
                acc[key].push(r);
                return acc;
              }, {});

              return (
                <View key={date} className="mb-8 px-4">
                  <View className="flex-row justify-between items-center mb-3">
                    <View>
                      <Text className="text-bio-text font-bold" style={{ fontSize: 14 }}>
                        {formatDate(date)}
                      </Text>
                      <Text className="text-bio-muted" style={{ fontSize: 11, marginTop: 1 }}>
                        {rows.length} {t("dashboard.markers")}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-2">
                      {abnormal.length > 0 && (
                        <BioBadge kind="bad" label={`${abnormal.length} ${t("common.abnormal").toLowerCase()}`} />
                      )}
                      <TouchableOpacity
                        onPress={() => handleDeleteScan(date)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        style={{
                          width: 30, height: 30, borderRadius: 8,
                          alignItems: "center", justifyContent: "center",
                        }}
                      >
                        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                          <Path
                            d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"
                            stroke="#4a4b55"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                          />
                        </Svg>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {Object.entries(byCategory).map(([category, biomarkers]) => (
                    <View key={category} className="mb-3">
                      <Text
                        className="text-bio-muted font-semibold uppercase mb-2"
                        style={{ fontSize: 11, letterSpacing: 0.5 }}
                      >
                        {CATEGORY_LABELS[category as BiomarkerCategory] ?? category}
                      </Text>
                      <View
                        className="rounded-[18px] overflow-hidden"
                        style={{
                          backgroundColor: "#16171f",
                          borderWidth: 0.5,
                          borderColor: "#1e2028",
                        }}
                      >
                        {biomarkers.map((b, i) => {
                          const { min: eMin, max: eMax } = effectiveRange(b);
                          const ok = isInRange(b.value, eMin, eMax);
                          const label = BIOMARKER_LABELS[b.name] ?? b.name;
                          return (
                            <TouchableOpacity
                              key={b.id}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 12,
                                paddingHorizontal: 16,
                                paddingVertical: 14,
                                borderBottomWidth: i < biomarkers.length - 1 ? 0.5 : 0,
                                borderBottomColor: "#1e2028",
                              }}
                              onPress={() =>
                                isPremium
                                  ? navigation.navigate("Trend", {
                                      name: b.name,
                                      label,
                                      unit: b.unit,
                                      referenceMin: eMin,
                                      referenceMax: eMax,
                                    })
                                  : navigation.navigate("Upgrade", {})
                              }
                            >
                              <View
                                style={{
                                  width: 30, height: 30, borderRadius: 8,
                                  backgroundColor: "rgba(255,255,255,0.04)",
                                  alignItems: "center", justifyContent: "center",
                                }}
                              >
                                <CatIcon category={b.category} size={14} color="#8a8b91" />
                              </View>

                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text
                                  className="text-bio-text font-semibold"
                                  style={{ fontSize: 14 }}
                                  numberOfLines={1}
                                >
                                  {label}
                                </Text>
                                <Text style={{ fontSize: 11, color: "#4a4b55", marginTop: 1 }}>
                                  Ref {eMin}–{eMax} {b.unit}
                                </Text>
                              </View>

                              <View style={{ alignItems: "flex-end", minWidth: 56 }}>
                                <Text
                                  style={{
                                    fontSize: 16,
                                    fontWeight: "700",
                                    letterSpacing: -0.3,
                                    color: ok ? "#f4f5f8" : "#ff5d6c",
                                    lineHeight: 18,
                                  }}
                                >
                                  {b.value}
                                </Text>
                                <Text style={{ fontSize: 10, color: "#4a4b55", marginTop: 2 }}>
                                  {b.unit}
                                </Text>
                              </View>

                              <Svg width={8} height={14} viewBox="0 0 8 14">
                                <Path d="M1 1l6 6-6 6" stroke="#4a4b55" strokeWidth="1.5" fill="none" strokeLinecap="round" />
                              </Svg>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                </View>
              );
            })}

            {hasNextPage && (
              <View className="px-4">
                <TouchableOpacity
                  style={{
                    borderWidth: 0.5, borderColor: "#1e2028",
                    borderRadius: 999, height: 48,
                    alignItems: "center", justifyContent: "center",
                    marginBottom: 16,
                  }}
                  onPress={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                >
                  {isFetchingNextPage ? (
                    <ActivityIndicator color="#00E5C7" size="small" />
                  ) : (
                    <Text style={{ color: "#8a8b91", fontSize: 13 }}>{t("dashboard.loadMore")}</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </>
        )}

        {/* ================================================================ */}
        {/* ALLA DOKUMENT VIEW                                               */}
        {/* ================================================================ */}
        {activeView === "documents" && (
          <>
            {isLoadingDocs && (
              <View className="items-center mt-12">
                <ActivityIndicator size="large" color="#00E5C7" />
                <Text className="text-bio-muted mt-3" style={{ fontSize: 13 }}>{t("dashboard.fetchingDocuments")}</Text>
              </View>
            )}

            {docsError && (
              <View className="items-center mt-12">
                <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center", marginBottom: 16 }}>
                  {t("dashboard.couldNotFetchDocs")}
                </Text>
                <TouchableOpacity onPress={() => refetchDocs()}>
                  <Text className="text-bio-accent" style={{ fontSize: 13 }}>{t("common.retry")}</Text>
                </TouchableOpacity>
              </View>
            )}

            {!isLoadingDocs && !docsError && docDates.length === 0 && (
              <View className="items-center mt-16 px-8">
                <Text className="text-bio-text font-semibold text-lg mb-2 text-center">
                  {activePeriod !== "all" ? t("dashboard.noDocumentsFiltered") : t("dashboard.noDocuments")}
                </Text>
                <Text className="text-bio-muted text-sm text-center" style={{ lineHeight: 20 }}>
                  {activePeriod !== "all"
                    ? t("dashboard.tryAnotherFilter")
                    : t("dashboard.uploadFirst")}
                </Text>
              </View>
            )}

            {docDates.map((date) => {
              const docs = groupedDocs[date];
              return (
                <View key={date} className="mb-6 px-4">
                  {/* Date header */}
                  <View style={{ marginBottom: 10 }}>
                    <Text className="text-bio-text font-bold" style={{ fontSize: 14 }}>
                      {formatDate(date)}
                    </Text>
                    <Text className="text-bio-muted" style={{ fontSize: 11, marginTop: 1 }}>
                      {docs.length} {t("dashboard.title").toLowerCase()}
                    </Text>
                  </View>

                  {/* Document cards */}
                  <View style={{ gap: 10 }}>
                    {docs.map((doc) => {
                      const typeColor = DOC_TYPE_COLORS[doc.document_type] ?? "#00E5C7";
                      const typeLabel = DOC_TYPE_LABELS[doc.document_type] ?? t("documentTypes.other");
                      const totalMetrics = doc.health_metrics.length;
                      const abnormalMetrics = doc.health_metrics.filter((m) => m.is_abnormal).length;
                      const summary = doc.ai_summary?.trim() ?? "";

                      return (
                        <View
                          key={doc.id}
                          style={{
                            backgroundColor: "#16171f",
                            borderRadius: 18,
                            borderWidth: 0.5,
                            borderColor: "#1e2028",
                            overflow: "hidden",
                          }}
                        >
                          {/* Colored top strip */}
                          <View
                            style={{
                              height: 3,
                              backgroundColor: typeColor,
                              opacity: 0.7,
                            }}
                          />

                          <View style={{ padding: 14 }}>
                            {/* Type + delete row */}
                            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                              <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                                <View
                                  style={{
                                    width: 8,
                                    height: 8,
                                    borderRadius: 99,
                                    backgroundColor: typeColor,
                                  }}
                                />
                                <Text
                                  style={{
                                    fontSize: 12,
                                    fontWeight: "700",
                                    letterSpacing: 0.4,
                                    color: typeColor,
                                    textTransform: "uppercase",
                                  }}
                                >
                                  {typeLabel}
                                </Text>
                              </View>
                              <TouchableOpacity
                                onPress={() => handleDeleteDocument(doc)}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                style={{
                                  width: 28, height: 28, borderRadius: 8,
                                  alignItems: "center", justifyContent: "center",
                                }}
                              >
                                <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
                                  <Path
                                    d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"
                                    stroke="#4a4b55"
                                    strokeWidth="1.6"
                                    strokeLinecap="round"
                                  />
                                </Svg>
                              </TouchableOpacity>
                            </View>

                            {/* Metric counts */}
                            <View style={{ flexDirection: "row", gap: 8, marginBottom: summary ? 10 : 0 }}>
                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 5,
                                  backgroundColor: "rgba(255,255,255,0.04)",
                                  borderRadius: 999,
                                  paddingHorizontal: 10,
                                  paddingVertical: 5,
                                }}
                              >
                                <Text style={{ fontSize: 12, color: "#8a8b91", fontWeight: "500" }}>
                                  {totalMetrics} {t("dashboard.measurements")}
                                </Text>
                              </View>
                              {abnormalMetrics > 0 && (
                                <BioBadge kind="bad" label={`${abnormalMetrics} ${t("common.abnormal").toLowerCase()}`} />
                              )}
                              {abnormalMetrics === 0 && totalMetrics > 0 && (
                                <View
                                  style={{
                                    flexDirection: "row",
                                    alignItems: "center",
                                    gap: 4,
                                    backgroundColor: `${typeColor}14`,
                                    borderRadius: 999,
                                    paddingHorizontal: 10,
                                    paddingVertical: 5,
                                  }}
                                >
                                  <View style={{ width: 5, height: 5, borderRadius: 99, backgroundColor: typeColor }} />
                                  <Text style={{ fontSize: 11, color: typeColor, fontWeight: "600" }}>
                                    {t("dashboard.allNormal")}
                                  </Text>
                                </View>
                              )}
                            </View>

                            {/* AI summary */}
                            {summary.length > 0 && (
                              <Text
                                style={{
                                  fontSize: 13,
                                  color: "#8a8b91",
                                  lineHeight: 19,
                                }}
                                numberOfLines={3}
                              >
                                {summary}
                              </Text>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

```

---
## `src/screens/CoachingScreen.tsx`

```tsx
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

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("sv-SE", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function CoachingScreen({ navigation }: Props) {
  const { t } = useTranslation();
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
            AI Coach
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
                {t("coaching.latestAnalysis", { date: formatDate(coachingInsights[0].generated_at) })}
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

```

---
## `src/screens/ProfileScreen.tsx`

```tsx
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

```

---
## `src/screens/ScannerScreen.tsx`

```tsx
import { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path, Circle } from "react-native-svg";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { extractHealthDocument } from "../services/openai/ocr";
import type { HealthDocumentType } from "../types";
import { useTranslation } from "react-i18next";

type Props = NativeStackScreenProps<RootStackParamList, "Scanner">;
type MimeType = "image/jpeg" | "image/png" | "application/pdf";

type DocTypeOption = {
  value: HealthDocumentType | "auto";
  label: string;
  hint: string;
  iconPath: string;
  color: string;
};

function getDocTypeOptions(t: (k: string) => string): DocTypeOption[] {
  return [
    { value: "auto", label: t("scanner.autoLabel"), hint: t("scanner.hints.auto"), iconPath: "M12 2a10 10 0 1 0 0 20A10 10 0 0 0 12 2zM12 6v6l4 2", color: "#00E5C7" },
    { value: "blood_test", label: t("documentTypes.blood_test"), hint: t("scanner.hints.blood_test"), iconPath: "M12 2C8 2 5 5 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-4-3-7-7-7z", color: "#00E5C7" },
    { value: "hormone_panel", label: t("documentTypes.hormone_panel"), hint: t("scanner.hints.hormone_panel"), iconPath: "M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18", color: "#c084fc" },
    { value: "urine_analysis", label: t("documentTypes.urine_analysis"), hint: t("scanner.hints.urine_analysis"), iconPath: "M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2z", color: "#fbbf24" },
    { value: "ekg", label: t("documentTypes.ekg"), hint: t("scanner.hints.ekg"), iconPath: "M22 12h-4l-3 9L9 3l-3 9H2", color: "#f87171" },
    { value: "sleep_report", label: t("documentTypes.sleep_report"), hint: t("scanner.hints.sleep_report"), iconPath: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z", color: "#818cf8" },
    { value: "dxa_scan", label: t("documentTypes.dxa_scan"), hint: t("scanner.hints.dxa_scan"), iconPath: "M4.5 6.375a4.125 4.125 0 1 1 8.25 0 4.125 4.125 0 0 1-8.25 0zM14.25 8.625a3.375 3.375 0 1 1 6.75 0 3.375 3.375 0 0 1-6.75 0zM1.5 19.125a7.125 7.125 0 0 1 14.25 0v.003l-.001.119a.75.75 0 0 1-.363.63 13.067 13.067 0 0 1-6.761 1.873c-2.472 0-4.786-.684-6.76-1.873a.75.75 0 0 1-.364-.63l-.001-.122zM17.25 19.128l-.001.144a2.25 2.25 0 0 1-.233.96 10.088 10.088 0 0 0 5.06-1.01.75.75 0 0 0 .42-.643 4.875 4.875 0 0 0-6.957-4.611 8.586 8.586 0 0 1 1.71 5.157v.003z", color: "#34d399" },
    { value: "microbiome", label: t("documentTypes.microbiome"), hint: t("scanner.hints.microbiome"), iconPath: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z", color: "#fb923c" },
    { value: "radiology", label: t("documentTypes.radiology"), hint: t("scanner.hints.radiology"), iconPath: "M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25zM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25z", color: "#94a3b8" },
    { value: "journal", label: t("documentTypes.journal"), hint: t("scanner.hints.journal"), iconPath: "M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9z", color: "#64748b" },
  ];
}

export default function ScannerScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const DOC_TYPE_OPTIONS = getDocTypeOptions(t);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState<string | null>(null);
  const [base64, setBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<MimeType>("image/jpeg");
  const [mode, setMode] = useState<"image" | "pdf">("image");
  const [selectedDocType, setSelectedDocType] = useState<HealthDocumentType | "auto">("auto");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function clearSelection() {
    setImageUri(null);
    setPdfName(null);
    setBase64(null);
    setError(null);
  }

  async function pickImage() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      setError(t("scanner.photoDenied"));
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      base64: true,
      quality: 0.9,
    });

    if (!picked.canceled && picked.assets[0]) {
      const asset = picked.assets[0];
      clearSelection();
      setImageUri(asset.uri);
      setBase64(asset.base64 ?? null);
      setMimeType(asset.mimeType === "image/png" ? "image/png" : "image/jpeg");
    }
  }

  async function pickPdf() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/pdf",
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        clearSelection();
        const b64 = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: "base64",
        });
        setPdfName(asset.name);
        setBase64(b64);
        setMimeType("application/pdf");
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("scanner.couldNotReadPdf"));
    }
  }

  async function analyzeDocument() {
    if (!base64) return;
    setIsLoading(true);
    setError(null);
    try {
      const hint = selectedDocType !== "auto" ? selectedDocType : undefined;
      const scanResult = await extractHealthDocument(base64, mimeType, hint);
      navigation.navigate("Results", {
        scanResult,
        scannedAt: new Date().toISOString(),
      });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("scanner.analysisError"));
    } finally {
      setIsLoading(false);
    }
  }

  const hasFile = !!base64;
  const selectedOption = DOC_TYPE_OPTIONS.find((o) => o.value === selectedDocType)!;

  function handleUploadPress() {
    if (mode === "image") {
      pickImage();
    } else {
      pickPdf();
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0a0a0f" }}>
      {/* Top bar */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 14,
        }}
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
        <Text style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "600" }}>Ladda upp hälsodokument</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Document type selector */}
        <View style={{ marginBottom: 20 }}>
          <Text style={{ color: "#8a8b91", fontSize: 12, fontWeight: "600", letterSpacing: 0.5, marginBottom: 10, paddingHorizontal: 20 }}>
            DOKUMENTTYP
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          >
            {DOC_TYPE_OPTIONS.map((option) => {
              const active = selectedDocType === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  onPress={() => setSelectedDocType(option.value)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 999,
                    backgroundColor: active ? `${option.color}18` : "#16171f",
                    borderWidth: active ? 1 : 0.5,
                    borderColor: active ? option.color : "#1e2028",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 7,
                  }}
                >
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                    <Path
                      d={option.iconPath}
                      stroke={active ? option.color : "#8a8b91"}
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "600",
                      color: active ? option.color : "#8a8b91",
                    }}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Hint text for selected type */}
          <Text style={{ color: "#5a5b63", fontSize: 12, marginTop: 8, paddingHorizontal: 20 }}>
            {selectedOption.hint}
          </Text>
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          {/* Mode segmented control */}
          <View
            style={{
              flexDirection: "row",
              backgroundColor: "#16171f",
              borderRadius: 999,
              padding: 4,
              marginBottom: 24,
              borderWidth: 0.5,
              borderColor: "#1e2028",
            }}
          >
            {(["image", "pdf"] as const).map((m) => {
              const active = mode === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => {
                    setMode(m);
                    clearSelection();
                  }}
                  style={{
                    flex: 1,
                    height: 38,
                    borderRadius: 999,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: active ? "#1d1f2a" : "transparent",
                    borderWidth: active ? 0.5 : 0,
                    borderColor: "#252630",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "600",
                      color: active ? "#f4f5f8" : "#8a8b91",
                    }}
                  >
                    {m === "image" ? t("scanner.imagePhoto") : t("scanner.pdf")}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Upload zone */}
          {!hasFile && (
            <TouchableOpacity
              onPress={handleUploadPress}
              style={{
                borderWidth: 1.5,
                borderColor: `${selectedOption.color}4d`,
                borderStyle: "dashed",
                borderRadius: 24,
                paddingVertical: 52,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: `${selectedOption.color}08`,
                marginBottom: 20,
              }}
            >
              <View style={{ marginBottom: 20, position: "relative", width: 64, height: 64, alignItems: "center", justifyContent: "center" }}>
                <Svg width={64} height={64} viewBox="0 0 64 64" fill="none">
                  {/* Corner brackets */}
                  <Path d="M4 20 L4 4 L20 4" stroke={selectedOption.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <Path d="M44 4 L60 4 L60 20" stroke={selectedOption.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <Path d="M4 44 L4 60 L20 60" stroke={selectedOption.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <Path d="M44 60 L60 60 L60 44" stroke={selectedOption.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  {/* Upload arrow */}
                  <Path d="M32 42 L32 24 M24 32 L32 24 L40 32" stroke={`${selectedOption.color}99`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </View>
              <Text style={{ color: "#f4f5f8", fontSize: 16, fontWeight: "600", marginBottom: 6 }}>
                {mode === "image" ? t("scanner.selectImage") : t("scanner.selectPdf")}
              </Text>
              <Text style={{ color: "#8a8b91", fontSize: 13 }}>
                {mode === "image" ? t("scanner.jpgPng") : t("scanner.pdfFile")}
              </Text>
            </TouchableOpacity>
          )}

          {/* Image preview */}
          {imageUri && (
            <View style={{ marginBottom: 16 }}>
              <Image
                source={{ uri: imageUri }}
                style={{
                  width: "100%",
                  height: 260,
                  borderRadius: 20,
                  backgroundColor: "#16171f",
                }}
                resizeMode="contain"
              />
              <TouchableOpacity
                onPress={clearSelection}
                style={{
                  position: "absolute",
                  top: 12,
                  right: 12,
                  width: 32,
                  height: 32,
                  borderRadius: 999,
                  backgroundColor: "rgba(10,10,15,0.8)",
                  borderWidth: 0.5,
                  borderColor: "#1e2028",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                  <Path d="M18 6L6 18M6 6l12 12" stroke="#f4f5f8" strokeWidth="2" strokeLinecap="round" />
                </Svg>
              </TouchableOpacity>
            </View>
          )}

          {/* PDF preview */}
          {pdfName && (
            <View
              style={{
                backgroundColor: "#16171f",
                borderWidth: 0.5,
                borderColor: "#1e2028",
                borderRadius: 18,
                paddingHorizontal: 16,
                paddingVertical: 16,
                marginBottom: 16,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  backgroundColor: "rgba(255,181,71,0.12)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"
                    stroke="#ffb547" strokeWidth="1.5" fill="none"
                  />
                  <Path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" stroke="#ffb547" strokeWidth="1.5" strokeLinecap="round" />
                </Svg>
              </View>
              <Text style={{ color: "#f4f5f8", fontSize: 14, fontWeight: "500", flex: 1 }} numberOfLines={2}>
                {pdfName}
              </Text>
              <TouchableOpacity onPress={clearSelection}>
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                  <Path d="M18 6L6 18M6 6l12 12" stroke="#8a8b91" strokeWidth="2" strokeLinecap="round" />
                </Svg>
              </TouchableOpacity>
            </View>
          )}

          {/* Hint pill */}
          {!hasFile && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                backgroundColor: `${selectedOption.color}0f`,
                borderRadius: 999,
                paddingHorizontal: 14,
                paddingVertical: 10,
                alignSelf: "center",
                marginBottom: 20,
              }}
            >
              <View style={{ width: 6, height: 6, borderRadius: 99, backgroundColor: selectedOption.color }} />
              <Text style={{ color: selectedOption.color, fontSize: 12, fontWeight: "600" }}>
                {selectedDocType === "auto"
                  ? "GPT-4o Vision identifierar och analyserar dokumentet"
                  : `GPT-4o Vision analyserar ${selectedOption.label.toLowerCase()}`}
              </Text>
            </View>
          )}

          {/* Analyze button */}
          {hasFile && !isLoading && (
            <TouchableOpacity
              onPress={analyzeDocument}
              style={{
                height: 56,
                borderRadius: 999,
                backgroundColor: selectedOption.color,
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 12,
                shadowColor: selectedOption.color,
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.3,
                shadowRadius: 18,
                elevation: 6,
              }}
            >
              <Text style={{ color: "#00211d", fontSize: 16, fontWeight: "700" }}>Analysera med AI</Text>
            </TouchableOpacity>
          )}

          {hasFile && !isLoading && (
            <TouchableOpacity onPress={handleUploadPress} style={{ alignItems: "center", paddingVertical: 8 }}>
              <Text style={{ color: "#8a8b91", fontSize: 13 }}>Byt fil</Text>
            </TouchableOpacity>
          )}

          {isLoading && (
            <View style={{ alignItems: "center", paddingVertical: 32 }}>
              <ActivityIndicator size="large" color={selectedOption.color} />
              <Text style={{ color: "#8a8b91", marginTop: 12, fontSize: 14 }}>Analyserar...</Text>
            </View>
          )}

          {error && (
            <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center", marginTop: 8 }}>
              {error}
            </Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

```

---
## `src/screens/ResultsScreen.tsx`

```tsx
import { useState, useMemo, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { useTranslation } from "react-i18next";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Svg, { Path } from "react-native-svg";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { notifyAbnormalValues, scheduleBloodTestReminder } from "../services/notifications";
import { getPersonalizedRange } from "../services/referenceRanges";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { supabase } from "../services/supabase/client";
import { BIOMARKER_LABELS } from "../constants";
import { explainAbnormalBiomarkers, explainAbnormalMetrics } from "../services/openai/explain";
import { triggerBackgroundCoaching } from "../services/openai/coaching";
import { triggerCorrelationAnalysis } from "../services/openai/correlations";
import { triggerBioAgeCalculation } from "../services/openai/bioAge";
import { usePremium } from "../hooks/usePremium";
import type { BiomarkerExplanation } from "../services/openai/explain";
import CatIcon from "../components/CatIcon";
import BioBadge from "../components/BioBadge";
import HealthScoreRing from "../components/HealthScoreRing";
import type { BiomarkerCategory, OcrBiomarker, HealthDocumentType, ExtractedMetric } from "../types";
import type { ScanSummary } from "../../App";

type Props = NativeStackScreenProps<RootStackParamList, "Results">;


const DOCUMENT_TYPE_COLORS: Record<HealthDocumentType, string> = {
  blood_test: "#00E5C7",
  hormone_panel: "#c084fc",
  urine_analysis: "#fbbf24",
  ekg: "#f87171",
  sleep_report: "#818cf8",
  dxa_scan: "#34d399",
  microbiome: "#fb923c",
  radiology: "#94a3b8",
  journal: "#64748b",
  other: "#00E5C7",
};

function pickTopAbnormalMetric(
  metrics: ExtractedMetric[],
  biomarkers: OcrBiomarker[],
  isBloodTest: boolean,
): string | null {
  if (isBloodTest) {
    const abnormals = biomarkers.filter(
      (b) => b.value < b.referenceMin || b.value > b.referenceMax
    );
    if (abnormals.length === 0) return null;
    let top = abnormals[0];
    let topDev = 0;
    for (const b of abnormals) {
      const safeMin = Math.abs(b.referenceMin) < 0.0001 ? 1 : b.referenceMin;
      const safeMax = Math.abs(b.referenceMax) < 0.0001 ? 1 : b.referenceMax;
      const dev = b.value < b.referenceMin
        ? (b.referenceMin - b.value) / safeMin
        : (b.value - b.referenceMax) / safeMax;
      if (dev > topDev) { topDev = dev; top = b; }
    }
    return BIOMARKER_LABELS[top.name] ?? top.name;
  }
  const abnormals = metrics.filter((m) => m.isAbnormal);
  if (abnormals.length === 0) return null;
  const numeric = abnormals.filter(
    (m) => m.valueNumeric !== null && m.referenceMin !== null && m.referenceMax !== null
  );
  if (numeric.length > 0) {
    let top = numeric[0];
    let topDev = 0;
    for (const m of numeric) {
      const v = m.valueNumeric!;
      const min = m.referenceMin!;
      const max = m.referenceMax!;
      const safeMin = Math.abs(min) < 0.0001 ? 1 : min;
      const safeMax = Math.abs(max) < 0.0001 ? 1 : max;
      const dev = v < min ? (min - v) / safeMin : (v - max) / safeMax;
      if (dev > topDev) { topDev = dev; top = m; }
    }
    return top.displayName || top.name;
  }
  return abnormals[0].displayName || abnormals[0].name;
}

function formatCategory(cat: string): string {
  return cat.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const PDF_CATEGORY_LABELS: Record<string, string> = {
  iron: "Järn", vitamins: "Vitaminer", hormones: "Hormoner",
  inflammation: "Inflammation", metabolic: "Metabol", cardiovascular: "Kardiovaskulärt",
};

function buildPdfHtml(
  grouped: Record<string, OcrBiomarker[]>,
  scannedAt: string
): string {
  const dateStr = new Date(scannedAt).toLocaleDateString("sv-SE", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const categorySections = Object.entries(grouped)
    .map(([category, biomarkers]) => {
      const categoryLabel =
        PDF_CATEGORY_LABELS[category] ?? category;
      const rows = biomarkers
        .map((b) => {
          const inRange = b.value >= b.referenceMin && b.value <= b.referenceMax;
          const label = BIOMARKER_LABELS[b.name] ?? b.name;
          return `
            <tr>
              <td>${label}</td>
              <td style="font-weight:600;color:${inRange ? "#00875a" : "#dc2626"}">${b.value} ${b.unit}</td>
              <td style="color:#666">${b.referenceMin}–${b.referenceMax} ${b.unit}</td>
              <td style="color:${inRange ? "#00875a" : "#dc2626"};font-weight:600">${inRange ? "Normal" : "Avvikande"}</td>
            </tr>`;
        })
        .join("");
      return `
        <h2>${categoryLabel}</h2>
        <table>
          <thead><tr><th>Biomarkör</th><th>Värde</th><th>Referensintervall</th><th>Status</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="sv">
<head>
  <meta charset="utf-8">
  <style>
    body{font-family:-apple-system,Helvetica Neue,Arial,sans-serif;margin:40px;color:#111;font-size:13px}
    h1{font-size:22px;margin:0 0 4px}
    .subtitle{color:#555;font-size:13px;margin-bottom:28px}
    h2{font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#555;margin:28px 0 8px;border-top:1px solid #eee;padding-top:16px}
    table{width:100%;border-collapse:collapse;margin-bottom:8px}
    th{text-align:left;padding:7px 10px;background:#f7f7f7;font-size:11px;font-weight:600;color:#444}
    td{padding:7px 10px;border-bottom:1px solid #f0f0f0}
    .footer{margin-top:40px;color:#aaa;font-size:11px;border-top:1px solid #eee;padding-top:12px}
  </style>
</head>
<body>
  <h1>Blodprovsresultat</h1>
  <p class="subtitle">Datum: ${dateStr} &nbsp;·&nbsp; Bio·AI</p>
  ${categorySections}
  <p class="footer">Genererat av Bio·AI · ${new Date().toLocaleDateString("sv-SE")}</p>
</body>
</html>`;
}

function BioRefBar({ value, min, max, inRange, color = "#00E5C7" }: {
  value: number;
  min: number;
  max: number;
  inRange: boolean;
  color?: string;
}) {
  const pad = (max - min) * 0.15;
  const lo = min - pad;
  const hi = max + pad;
  const pct = Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
  const minPct = (min - lo) / (hi - lo);
  const maxPct = (max - lo) / (hi - lo);
  const dotColor = inRange ? color : "#ff5d6c";

  return (
    <View style={{ height: 22, position: "relative" }}>
      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 9,
          height: 4,
          borderRadius: 99,
          backgroundColor: "rgba(255,255,255,0.06)",
        }}
      />
      <View
        style={{
          position: "absolute",
          left: `${minPct * 100}%` as unknown as number,
          width: `${(maxPct - minPct) * 100}%` as unknown as number,
          top: 8,
          height: 6,
          borderRadius: 99,
          backgroundColor: `${color}2e`,
          borderWidth: 0.5,
          borderColor: `${color}59`,
        }}
      />
      <View
        style={{
          position: "absolute",
          left: `${pct * 100}%` as unknown as number,
          top: 4,
          width: 14,
          height: 14,
          marginLeft: -7,
          borderRadius: 999,
          backgroundColor: "#0a0a0f",
          borderWidth: 2,
          borderColor: dotColor,
        }}
      />
    </View>
  );
}

export default function ResultsScreen({ route, navigation }: Props) {
  const { t } = useTranslation();
  const { scanResult, scannedAt } = route.params;
  const queryClient = useQueryClient();
  const { isPremium } = usePremium();

  const CATEGORY_LABELS: Record<BiomarkerCategory, string> = {
    iron: t("categories.iron"),
    vitamins: t("categories.vitamins"),
    hormones: t("categories.hormones"),
    inflammation: t("categories.inflammation"),
    metabolic: t("categories.metabolic"),
    cardiovascular: t("categories.cardiovascular"),
  };

  const DOCUMENT_TYPE_LABELS: Record<HealthDocumentType, string> = {
    blood_test: t("documentTypes.blood_test"),
    hormone_panel: t("documentTypes.hormone_panel"),
    urine_analysis: t("documentTypes.urine_analysis"),
    ekg: t("documentTypes.ekg"),
    sleep_report: t("documentTypes.sleep_report"),
    dxa_scan: t("documentTypes.dxa_scan"),
    microbiome: t("documentTypes.microbiome"),
    radiology: t("documentTypes.radiology"),
    journal: t("documentTypes.journal"),
    other: t("documentTypes.other"),
  };
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [explanations, setExplanations] = useState<Record<string, BiomarkerExplanation>>({});
  const [isExplaining, setIsExplaining] = useState(true);

  const isBloodTestType =
    scanResult.documentType === "blood_test" ||
    scanResult.documentType === "hormone_panel";

  const typeColor = DOCUMENT_TYPE_COLORS[scanResult.documentType] ?? "#00E5C7";

  const { data: profile } = useQuery({
    queryKey: ["user_profile"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .from("user_profiles")
        .select("full_name, date_of_birth, biological_sex")
        .eq("id", user.id)
        .maybeSingle();
      return data;
    },
  });

  useEffect(() => {
    const promise = isBloodTestType
      ? explainAbnormalBiomarkers(scanResult.biomarkers)
      : explainAbnormalMetrics(scanResult.metrics);
    promise
      .then(setExplanations)
      .catch(() => {})
      .finally(() => setIsExplaining(false));
  }, []);

  const effectiveBiomarkers = useMemo(() => {
    if (!isBloodTestType) return [];
    const sex = profile?.biological_sex as "male" | "female" | "other" | undefined;
    if (!sex || sex === "other") return scanResult.biomarkers;
    return scanResult.biomarkers.map((b) => {
      const personalized = getPersonalizedRange(b.name, b.unit, sex);
      if (!personalized) return b;
      return { ...b, referenceMin: personalized.min, referenceMax: personalized.max };
    });
  }, [scanResult.biomarkers, profile, isBloodTestType]);

  const personalizedCount = isBloodTestType
    ? effectiveBiomarkers.filter(
        (b, i) =>
          b.referenceMin !== scanResult.biomarkers[i].referenceMin ||
          b.referenceMax !== scanResult.biomarkers[i].referenceMax
      ).length
    : 0;

  // Blood test: grouped by biomarker category
  const grouped = effectiveBiomarkers.reduce<Record<string, OcrBiomarker[]>>(
    (acc, b) => {
      const key = b.category ?? "metabolic";
      if (!acc[key]) acc[key] = [];
      acc[key].push(b);
      return acc;
    },
    {}
  );

  // Non-blood-test: grouped by metric category
  const groupedMetrics = useMemo(() => {
    if (isBloodTestType) return {} as Record<string, ExtractedMetric[]>;
    return scanResult.metrics.reduce<Record<string, ExtractedMetric[]>>((acc, m) => {
      const key = m.category || "other";
      if (!acc[key]) acc[key] = [];
      acc[key].push(m);
      return acc;
    }, {});
  }, [scanResult.metrics, isBloodTestType]);

  const hasMultipleMetricCategories = Object.keys(groupedMetrics).length > 1;

  const totalCount = isBloodTestType
    ? effectiveBiomarkers.length
    : scanResult.metrics.length;

  const abnormalCount = isBloodTestType
    ? effectiveBiomarkers.filter((b) => b.value < b.referenceMin || b.value > b.referenceMax).length
    : scanResult.metrics.filter((m) => m.isAbnormal).length;

  const optimalCount = totalCount - abnormalCount;
  const healthScore = totalCount === 0 ? 0 : Math.round((optimalCount / totalCount) * 100);

  function isInRange(value: number, min: number, max: number) {
    return value >= min && value <= max;
  }

  function buildScanSummary(): ScanSummary {
    return {
      healthScore,
      abnormalCount,
      totalCount,
      topAbnormalDisplayName: pickTopAbnormalMetric(
        scanResult.metrics,
        effectiveBiomarkers,
        isBloodTestType,
      ),
      documentType: scanResult.documentType,
    };
  }

  async function handleShare() {
    if (!isPremium) {
      navigation.navigate("Upgrade", { scanSummary: buildScanSummary() });
      return;
    }
    setIsSharing(true);
    try {
      const html = buildPdfHtml(grouped, scannedAt);
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri, {
        mimeType: "application/pdf",
        dialogTitle: t("results.shareDialogTitle"),
        UTI: "com.adobe.pdf",
      });
    } catch {
      // Användaren avbröt delningen
    } finally {
      setIsSharing(false);
    }
  }

  async function saveResults() {
    setIsSaving(true);
    setSaveError(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setSaveError(t("results.notLoggedIn"));
        return;
      }

      const documentDate = scanResult.documentDate ?? scannedAt;

      const { data: docData, error: docError } = await supabase
        .from("health_documents")
        .insert({
          user_id: user.id,
          document_type: scanResult.documentType,
          document_date: documentDate,
          raw_text: scanResult.rawText,
          confidence: scanResult.confidence,
          ai_summary: scanResult.aiSummary,
        })
        .select("id")
        .single();

      if (docError) throw new Error(docError.message);

      if (scanResult.metrics.length > 0) {
        const metricRows = scanResult.metrics.map((m) => ({
          document_id: docData.id,
          user_id: user.id,
          name: m.name,
          display_name: m.displayName,
          value_numeric: m.valueNumeric,
          value_text: m.valueText,
          unit: m.unit,
          reference_min: m.referenceMin,
          reference_max: m.referenceMax,
          reference_text: m.referenceText,
          is_abnormal: m.isAbnormal,
          category: m.category,
          document_date: documentDate,
        }));
        const { error: metricsError } = await supabase.from("health_metrics").insert(metricRows);
        if (metricsError) throw new Error(metricsError.message);
      }

      await queryClient.invalidateQueries({ queryKey: ["health_documents"] });
      await queryClient.invalidateQueries({ queryKey: ["home_recent_docs"] });

      if (isBloodTestType && scanResult.biomarkers.length > 0) {
        const bioRows = scanResult.biomarkers.map((b) => ({
          user_id: user.id,
          category: b.category,
          name: b.name,
          value: b.value,
          unit: b.unit,
          reference_min: b.referenceMin,
          reference_max: b.referenceMax,
          tested_at: b.testedAt ?? scannedAt,
        }));
        const { error: bioError } = await supabase.from("biomarker_logs").insert(bioRows);
        if (bioError) throw new Error(bioError.message);
        await queryClient.invalidateQueries({ queryKey: ["biomarker_logs"] });

        const abnormalLabels = scanResult.biomarkers
          .filter((b) => b.value < b.referenceMin || b.value > b.referenceMax)
          .map((b) => BIOMARKER_LABELS[b.name] ?? b.name);
        if (abnormalLabels.length > 0) {
          await notifyAbnormalValues(abnormalLabels);
        }
        await scheduleBloodTestReminder();
        triggerBackgroundCoaching(user.id, scanResult.biomarkers, profile ?? undefined).catch(() => {});
        triggerCorrelationAnalysis(user.id, scanResult.biomarkers, profile ?? undefined).catch(() => {});
        triggerBioAgeCalculation(user.id).catch(() => {});
      }

      if (isPremium) {
        navigation.replace("Tabs", { screen: "Dashboard" });
      } else {
        navigation.replace("Upgrade", { scanSummary: buildScanSummary() });
      }
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : t("results.couldNotSave"));
    } finally {
      setIsSaving(false);
    }
  }

  const date = new Date(scannedAt).toLocaleDateString("sv-SE", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const docTypeLabel = DOCUMENT_TYPE_LABELS[scanResult.documentType] ?? "Hälsodokument";

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>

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
          <Text className="text-bio-text font-semibold" style={{ fontSize: 15 }}>{t("results.title")}</Text>
          {isBloodTestType ? (
            <TouchableOpacity
              onPress={handleShare}
              disabled={isSharing}
              style={{
                width: 40, height: 40, borderRadius: 999,
                backgroundColor: "#16171f",
                borderWidth: 0.5, borderColor: "#1e2028",
                alignItems: "center", justifyContent: "center",
              }}
            >
              {isSharing ? (
                <ActivityIndicator color={typeColor} size="small" />
              ) : (
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                  <Path d="M12 3v12M7 8l5-5 5 5M5 17v2a2 2 0 002 2h10a2 2 0 002-2v-2" stroke="#f4f5f8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              )}
            </TouchableOpacity>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>

        {/* Meta card */}
        <View className="px-4 mb-4">
          <View
            className="rounded-[18px] p-4"
            style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
          >
            <View className="flex-row justify-between items-start">
              <View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 99,
                      backgroundColor: typeColor,
                    }}
                  />
                  <Text
                    className="font-semibold uppercase"
                    style={{ fontSize: 11, letterSpacing: 1.2, color: typeColor }}
                  >
                    {docTypeLabel}
                  </Text>
                </View>
                <Text
                  className="text-bio-text font-bold"
                  style={{ fontSize: 17 }}
                >
                  {date}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text className="text-bio-muted font-semibold" style={{ fontSize: 11 }}>
                  {t("results.ocrConfidence")}
                </Text>
                <Text
                  className="font-bold mt-0.5"
                  style={{ fontSize: 22, letterSpacing: -0.5, color: typeColor }}
                >
                  {Math.round(scanResult.confidence * 100)}%
                </Text>
              </View>
            </View>

            {personalizedCount > 0 && (
              <>
                <View style={{ height: 0.5, backgroundColor: "#1e2028", marginVertical: 14 }} />
                <View className="flex-row items-center gap-2">
                  <Text style={{ color: typeColor, fontSize: 14 }}>★</Text>
                  <Text className="text-bio-muted" style={{ fontSize: 12, lineHeight: 17 }}>
                    <Text className="text-bio-text font-semibold">{t("results.adapted")}</Text>
                    {" — "}{t("results.intervalsAdjusted", { count: personalizedCount })}
                  </Text>
                </View>
              </>
            )}
          </View>
        </View>

        {/* Health Score */}
        <View className="px-4 mb-5">
          <View
            className="rounded-[18px] p-4"
            style={{
              backgroundColor: "#16171f",
              borderWidth: 0.5,
              borderColor: "#1e2028",
              alignItems: "center",
            }}
          >
            <HealthScoreRing
              score={healthScore}
              optimalCount={optimalCount}
              totalCount={totalCount}
            />
            {abnormalCount > 0 && (
              <View
                style={{
                  marginTop: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  backgroundColor: "rgba(255,93,108,0.08)",
                  borderRadius: 999,
                  borderWidth: 0.5,
                  borderColor: "rgba(255,93,108,0.2)",
                  paddingHorizontal: 12,
                  paddingVertical: 5,
                }}
              >
                <View style={{ width: 6, height: 6, borderRadius: 999, backgroundColor: "#ff5d6c" }} />
                <Text style={{ fontSize: 12, color: "#ff5d6c", fontWeight: "600" }}>
                  {t("results.abnormalValues", { count: abnormalCount })}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* AI summary — shown for all document types if non-empty */}
        {scanResult.aiSummary.length > 0 && (
          <View className="px-4 mb-5">
            <View
              className="rounded-[18px] p-4"
              style={{
                backgroundColor: "#16171f",
                borderWidth: 0.5,
                borderColor: `${typeColor}40`,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 }}>
                <View style={{ width: 5, height: 5, borderRadius: 99, backgroundColor: typeColor }} />
                <Text
                  className="font-semibold uppercase"
                  style={{ fontSize: 11, letterSpacing: 0.6, color: typeColor }}
                >
                  {t("results.aiSummary")}
                </Text>
              </View>
              <Text style={{ color: "#f4f5f8", fontSize: 14, lineHeight: 22 }}>
                {scanResult.aiSummary}
              </Text>
            </View>
          </View>
        )}

        {/* BLOOD TEST MODE: grouped by category with reference bars */}
        {isBloodTestType && Object.entries(grouped).map(([category, biomarkers]) => (
          <View key={category} className="mb-5">
            <View className="flex-row items-center gap-2 px-5 mb-2">
              <CatIcon
                category={category as BiomarkerCategory}
                size={14}
                color="#8a8b91"
              />
              <Text
                className="text-bio-muted font-semibold uppercase"
                style={{ fontSize: 12, letterSpacing: 0.5 }}
              >
                {CATEGORY_LABELS[category as BiomarkerCategory] ?? category}
              </Text>
              <Text className="text-bio-faint" style={{ fontSize: 12 }}>
                · {biomarkers.length}
              </Text>
            </View>

            <View className="px-4 gap-2">
              {biomarkers.map((b, i) => {
                const inRange = isInRange(b.value, b.referenceMin, b.referenceMax);
                const label = BIOMARKER_LABELS[b.name] ?? b.name;
                const isPersonalized =
                  b.referenceMin !== scanResult.biomarkers.find((sb) => sb.name === b.name)?.referenceMin;
                return (
                  <View
                    key={i}
                    className="rounded-[18px] p-3.5"
                    style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
                  >
                    <View className="flex-row justify-between items-center mb-2.5">
                      <View className="flex-row items-center gap-2 flex-1">
                        <Text
                          className="text-bio-text font-semibold flex-shrink"
                          style={{ fontSize: 14 }}
                          numberOfLines={1}
                        >
                          {label}
                        </Text>
                        {isPersonalized && (
                          <Text style={{ color: typeColor, fontSize: 10, fontWeight: "700" }}>★</Text>
                        )}
                      </View>
                      <BioBadge kind={inRange ? "ok" : "bad"} label={inRange ? t("common.normal") : t("common.abnormal")} />
                    </View>

                    <View className="flex-row items-baseline gap-1.5 mb-2">
                      <Text
                        style={{
                          fontSize: 30, fontWeight: "700", letterSpacing: -1,
                          color: inRange ? "#f4f5f8" : "#ff5d6c", lineHeight: 32,
                        }}
                      >
                        {b.value}
                      </Text>
                      <Text className="text-bio-muted" style={{ fontSize: 13, fontWeight: "500" }}>
                        {b.unit}
                      </Text>
                    </View>

                    <BioRefBar
                      value={b.value}
                      min={b.referenceMin}
                      max={b.referenceMax}
                      inRange={inRange}
                      color={typeColor}
                    />

                    <View className="flex-row justify-between mt-1">
                      <Text style={{ fontSize: 11, color: "#4a4b55" }}>{b.referenceMin}</Text>
                      <Text style={{ fontSize: 11, color: "#4a4b55" }}>
                        Ref. {b.referenceMin}–{b.referenceMax} {b.unit}
                      </Text>
                      <Text style={{ fontSize: 11, color: "#4a4b55" }}>{b.referenceMax}</Text>
                    </View>

                    {!inRange && (
                      <View
                        style={{
                          marginTop: 12,
                          backgroundColor: "rgba(255,93,108,0.06)",
                          borderRadius: 12,
                          borderWidth: 0.5,
                          borderColor: "rgba(255,93,108,0.18)",
                          padding: 12,
                        }}
                      >
                        {isExplaining && !explanations[b.name] ? (
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <ActivityIndicator size="small" color="#ff5d6c" />
                            <Text style={{ color: "#8a8b91", fontSize: 12 }}>{t("results.analysing")}</Text>
                          </View>
                        ) : explanations[b.name] ? (
                          <>
                            <Text style={{ color: "#f4f5f8", fontSize: 13, lineHeight: 19, marginBottom: 6 }}>
                              {explanations[b.name].explanation}
                            </Text>
                            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
                              <Text style={{ color: "#ff5d6c", fontSize: 12, fontWeight: "700", marginTop: 1 }}>→</Text>
                              <Text style={{ color: "#ff8c94", fontSize: 13, fontWeight: "600", lineHeight: 19, flex: 1 }}>
                                {explanations[b.name].action}
                              </Text>
                            </View>
                          </>
                        ) : null}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        ))}

        {/* OTHER DOCUMENT TYPE MODE: grouped metric list */}
        {!isBloodTestType && Object.entries(groupedMetrics).map(([category, metrics]) => (
          <View key={category} className="mb-5">
            {hasMultipleMetricCategories && (
              <View className="flex-row items-center gap-2 px-5 mb-2">
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 99,
                    backgroundColor: typeColor,
                    opacity: 0.7,
                  }}
                />
                <Text
                  className="font-semibold uppercase"
                  style={{ fontSize: 12, letterSpacing: 0.5, color: "#8a8b91" }}
                >
                  {formatCategory(category)}
                </Text>
                <Text className="text-bio-faint" style={{ fontSize: 12 }}>
                  · {metrics.length}
                </Text>
              </View>
            )}

            <View className="px-4 gap-2">
              {metrics.map((m, i) => (
                <MetricCard
                  key={i}
                  metric={m}
                  typeColor={typeColor}
                  isExplaining={isExplaining}
                  explanation={explanations[m.name]}
                />
              ))}
            </View>
          </View>
        ))}

        {/* Buttons */}
        <View className="px-4 gap-3 pt-2">
          <TouchableOpacity
            onPress={saveResults}
            disabled={isSaving}
            style={{
              height: 56,
              borderRadius: 999,
              backgroundColor: isSaving ? `${typeColor}66` : typeColor,
              alignItems: "center",
              justifyContent: "center",
              shadowColor: typeColor,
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
                {t("results.save")}
              </Text>
            )}
          </TouchableOpacity>

          {isBloodTestType && (
            <TouchableOpacity
              onPress={handleShare}
              disabled={isSharing}
              style={{
                height: 56,
                borderRadius: 999,
                backgroundColor: "#16171f",
                borderWidth: 0.5,
                borderColor: "#1e2028",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "600" }}>
                {t("results.shareAsPdf")}
              </Text>
            </TouchableOpacity>
          )}

          {saveError && (
            <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center" }}>
              {saveError}
            </Text>
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

function MetricCard({
  metric: m,
  typeColor,
  isExplaining,
  explanation,
}: {
  metric: ExtractedMetric;
  typeColor: string;
  isExplaining: boolean;
  explanation?: BiomarkerExplanation;
}) {
  const { t } = useTranslation();
  const hasRefBar =
    m.valueNumeric !== null &&
    m.referenceMin !== null &&
    m.referenceMax !== null;

  return (
    <View
      style={{
        borderRadius: 18,
        padding: 14,
        backgroundColor: "#16171f",
        borderWidth: 0.5,
        borderColor: "#1e2028",
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <Text
          style={{ fontSize: 14, fontWeight: "600", color: "#f4f5f8", flex: 1, marginRight: 8 }}
          numberOfLines={2}
        >
          {m.displayName || m.name}
        </Text>
        <BioBadge kind={m.isAbnormal ? "bad" : "ok"} label={m.isAbnormal ? t("common.abnormal") : t("common.normal")} />
      </View>

      {/* Numeric value */}
      {m.valueNumeric !== null && (
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginBottom: hasRefBar ? 8 : 4 }}>
          <Text
            style={{
              fontSize: 30,
              fontWeight: "700",
              letterSpacing: -1,
              color: m.isAbnormal ? "#ff5d6c" : "#f4f5f8",
              lineHeight: 32,
            }}
          >
            {m.valueNumeric}
          </Text>
          {m.unit && (
            <Text style={{ fontSize: 13, fontWeight: "500", color: "#8a8b91" }}>
              {m.unit}
            </Text>
          )}
        </View>
      )}

      {/* Text value — qualitative result */}
      {m.valueNumeric === null && m.valueText && (
        <View
          style={{
            backgroundColor: m.isAbnormal ? "rgba(255,93,108,0.08)" : `${typeColor}0d`,
            borderRadius: 10,
            paddingHorizontal: 12,
            paddingVertical: 8,
            marginBottom: 6,
            borderWidth: 0.5,
            borderColor: m.isAbnormal ? "rgba(255,93,108,0.2)" : `${typeColor}26`,
          }}
        >
          <Text
            style={{
              fontSize: 15,
              fontWeight: "600",
              color: m.isAbnormal ? "#ff5d6c" : "#f4f5f8",
              lineHeight: 22,
            }}
          >
            {m.valueText}
          </Text>
        </View>
      )}

      {/* Reference bar for numeric values with reference range */}
      {hasRefBar && (
        <>
          <BioRefBar
            value={m.valueNumeric!}
            min={m.referenceMin!}
            max={m.referenceMax!}
            inRange={!m.isAbnormal}
            color={typeColor}
          />
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
            <Text style={{ fontSize: 11, color: "#4a4b55" }}>{m.referenceMin}</Text>
            <Text style={{ fontSize: 11, color: "#4a4b55" }}>
              Ref. {m.referenceMin}–{m.referenceMax}{m.unit ? ` ${m.unit}` : ""}
            </Text>
            <Text style={{ fontSize: 11, color: "#4a4b55" }}>{m.referenceMax}</Text>
          </View>
        </>
      )}

      {/* Reference text for qualitative values */}
      {m.valueNumeric === null && m.referenceText && (
        <Text style={{ fontSize: 11, color: "#4a4b55", marginTop: 4 }}>
          {t("results.normalFor", { value: m.referenceText })}
        </Text>
      )}

      {/* AI explanation for abnormal values */}
      {m.isAbnormal && (
        <View
          style={{
            marginTop: 12,
            backgroundColor: "rgba(255,93,108,0.06)",
            borderRadius: 12,
            borderWidth: 0.5,
            borderColor: "rgba(255,93,108,0.18)",
            padding: 12,
          }}
        >
          {isExplaining && !explanation ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <ActivityIndicator size="small" color="#ff5d6c" />
              <Text style={{ color: "#8a8b91", fontSize: 12 }}>Analyserar...</Text>
            </View>
          ) : explanation ? (
            <>
              <Text style={{ color: "#f4f5f8", fontSize: 13, lineHeight: 19, marginBottom: 6 }}>
                {explanation.explanation}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
                <Text style={{ color: "#ff5d6c", fontSize: 12, fontWeight: "700", marginTop: 1 }}>→</Text>
                <Text style={{ color: "#ff8c94", fontSize: 13, fontWeight: "600", lineHeight: 19, flex: 1 }}>
                  {explanation.action}
                </Text>
              </View>
            </>
          ) : null}
        </View>
      )}
    </View>
  );
}

```

---
## `src/screens/TrendScreen.tsx`

```tsx
import { useState, useMemo } from "react";
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Svg, { Path } from "react-native-svg";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { supabase } from "../services/supabase/client";
import TrendChart from "../components/TrendChart";
import BioBadge from "../components/BioBadge";
import { computeForecast } from "../services/trendForecast";
import { useTranslation } from "react-i18next";

type Props = NativeStackScreenProps<RootStackParamList, "Trend">;

type BiomarkerPoint = {
  value: number;
  tested_at: string;
};

type ActivityLog = {
  recorded_at: string;
  hrv: number | null;
  resting_heart_rate: number | null;
  sleep_hours: number | null;
  steps: number | null;
};

type ActivityMetric = "hrv" | "resting_heart_rate" | "sleep_hours" | "steps";

const METRIC_UNITS: Record<ActivityMetric, string> = {
  hrv: "ms",
  resting_heart_rate: "bpm",
  sleep_hours: "h",
  steps: "",
};

async function fetchTrend(name: string): Promise<BiomarkerPoint[]> {
  const { data, error } = await supabase
    .from("biomarker_logs")
    .select("value, tested_at")
    .eq("name", name)
    .order("tested_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

async function fetchActivityLogs(): Promise<ActivityLog[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from("activity_logs")
    .select("recorded_at, hrv, resting_heart_rate, sleep_hours, steps")
    .eq("user_id", user.id)
    .order("recorded_at", { ascending: true });
  return data ?? [];
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("sv-SE", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const num = xs.reduce((sum, x, i) => sum + (x - mx) * (ys[i] - my), 0);
  const den = Math.sqrt(
    xs.reduce((s, x) => s + (x - mx) ** 2, 0) *
      ys.reduce((s, y) => s + (y - my) ** 2, 0)
  );
  return den === 0 ? null : num / den;
}

// describeCorrelation is now called inside the component with t()

export default function TrendScreen({ route, navigation }: Props) {
  const { t } = useTranslation();
  const { name, label, unit, referenceMin, referenceMax } = route.params;

  const [selectedMetric, setSelectedMetric] = useState<ActivityMetric>("hrv");

  const METRIC_LABELS: Record<ActivityMetric, string> = {
    hrv: t("activity.hrv"),
    resting_heart_rate: t("activity.restingHeartRate"),
    sleep_hours: t("activity.sleepHours"),
    steps: t("activity.steps"),
  };

  function describeCorrelation(r: number): string {
    const abs = Math.abs(r);
    const pos = r > 0;
    if (abs >= 0.7) return pos ? t("trend.strongPositive") : t("trend.strongNegative");
    if (abs >= 0.4) return pos ? t("trend.moderatePositive") : t("trend.moderateNegative");
    return pos ? t("trend.weakPositive") : t("trend.weakNegative");
  }

  const { data, isLoading, error } = useQuery({
    queryKey: ["trend", name],
    queryFn: () => fetchTrend(name),
  });

  const { data: activityLogs } = useQuery({
    queryKey: ["activity_logs_trend"],
    queryFn: fetchActivityLogs,
  });

  const chartData = (data ?? []).map((p) => ({
    date: p.tested_at,
    value: Number(p.value),
  }));

  const overlayData = useMemo(() => {
    if (!activityLogs || chartData.length === 0) return [];
    const bioMin = new Date(chartData[0].date).getTime();
    const bioMax = new Date(chartData[chartData.length - 1].date).getTime();
    return activityLogs
      .filter((a) => {
        const t = new Date(a.recorded_at).getTime();
        const v = a[selectedMetric];
        return t >= bioMin && t <= bioMax && v !== null;
      })
      .map((a) => ({
        date: a.recorded_at,
        value: a[selectedMetric] as number,
      }));
  }, [activityLogs, chartData, selectedMetric]);

  const correlation = useMemo(() => {
    if (!activityLogs || chartData.length < 3) return null;
    const bioXs: number[] = [];
    const actYs: number[] = [];
    for (const bp of chartData) {
      const bpT = new Date(bp.date).getTime();
      let closest: { gap: number; value: number } | null = null;
      for (const al of activityLogs) {
        const v = al[selectedMetric];
        if (v === null) continue;
        const gap = Math.abs(new Date(al.recorded_at).getTime() - bpT);
        if (gap <= 7 * 86400000 && (closest === null || gap < closest.gap)) {
          closest = { gap, value: v };
        }
      }
      if (closest !== null) {
        bioXs.push(bp.value);
        actYs.push(closest.value);
      }
    }
    return pearson(bioXs, actYs);
  }, [activityLogs, chartData, selectedMetric]);

  const latest = chartData[chartData.length - 1];
  const latestInRange = latest
    ? latest.value >= referenceMin && latest.value <= referenceMax
    : false;

  const hasActivityData = activityLogs && activityLogs.length > 0;

  const forecast = useMemo(
    () => computeForecast(chartData, referenceMin, referenceMax),
    [chartData, referenceMin, referenceMax]
  );

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>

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
          <Text className="text-bio-text font-semibold" style={{ fontSize: 15 }}>{label}</Text>
          <View style={{ width: 40 }} />
        </View>

        {isLoading && (
          <View className="items-center mt-16">
            <ActivityIndicator size="large" color="#00E5C7" />
          </View>
        )}

        {error && (
          <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center", marginTop: 48 }}>
            {t("dashboard.couldNotFetchData")}
          </Text>
        )}

        {!isLoading && !error && chartData.length > 0 && (
          <>
            {/* Big value */}
            <View className="px-6 mb-5">
              <View className="flex-row items-flex-end justify-between">
                <View>
                  <Text
                    className="text-bio-muted font-semibold uppercase"
                    style={{ fontSize: 11, letterSpacing: 0.6 }}
                  >
                    {t("trend.latest")}
                  </Text>
                  <View className="flex-row items-baseline gap-2 mt-1.5">
                    <Text
                      style={{
                        fontSize: 56,
                        fontWeight: "700",
                        letterSpacing: -2,
                        color: latestInRange ? "#f4f5f8" : "#ff5d6c",
                        lineHeight: 58,
                      }}
                    >
                      {latest.value}
                    </Text>
                    <Text
                      className="text-bio-muted"
                      style={{ fontSize: 16, fontWeight: "500" }}
                    >
                      {unit}
                    </Text>
                  </View>
                </View>
                <View style={{ paddingBottom: 8 }}>
                  <BioBadge
                    kind={latestInRange ? "ok" : "bad"}
                    size="lg"
                    label={latestInRange ? t("common.normal") : t("common.abnormal")}
                  />
                </View>
              </View>
            </View>

            {/* Chart */}
            <View className="px-4 mb-4">
              <View
                className="rounded-[18px] py-4 overflow-hidden"
                style={{
                  backgroundColor: "#16171f",
                  borderWidth: 0.5,
                  borderColor: "#1e2028",
                }}
              >
                <TrendChart
                  data={chartData}
                  referenceMin={referenceMin}
                  referenceMax={referenceMax}
                  unit={unit}
                  overlayData={hasActivityData ? overlayData : undefined}
                  overlayLabel={hasActivityData ? METRIC_UNITS[selectedMetric] : undefined}
                  forecastPoints={forecast?.points}
                />
              </View>
            </View>

            {/* Activity overlay chips */}
            {hasActivityData && (
              <View className="px-4 mb-4">
                <Text
                  className="text-bio-muted font-semibold uppercase mb-2"
                  style={{ fontSize: 11, letterSpacing: 0.4 }}
                >
                  {t("trend.activityOverlay")}
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {(Object.keys(METRIC_LABELS) as ActivityMetric[]).map((m) => {
                    const active = m === selectedMetric;
                    return (
                      <TouchableOpacity
                        key={m}
                        onPress={() => setSelectedMetric(m)}
                        style={{
                          paddingHorizontal: 14,
                          paddingVertical: 7,
                          borderRadius: 999,
                          backgroundColor: active ? "#F59E0B22" : "#16171f",
                          borderWidth: 0.5,
                          borderColor: active ? "#F59E0B" : "#1e2028",
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "600",
                            color: active ? "#F59E0B" : "#8a8b91",
                          }}
                        >
                          {METRIC_LABELS[m]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Correlation card */}
            {correlation !== null && (
              <View className="px-4 mb-5">
                <View
                  className="rounded-[18px] px-4 py-4"
                  style={{
                    backgroundColor: "#16171f",
                    borderWidth: 0.5,
                    borderColor: "#1e2028",
                  }}
                >
                  <Text
                    className="text-bio-muted font-semibold uppercase mb-2"
                    style={{ fontSize: 11, letterSpacing: 0.4 }}
                  >
                    {t("trend.correlationWith", { metric: METRIC_LABELS[selectedMetric] })}
                  </Text>
                  <View className="flex-row items-center gap-3">
                    <Text
                      style={{
                        fontSize: 32,
                        fontWeight: "700",
                        color: Math.abs(correlation) >= 0.4 ? "#F59E0B" : "#8a8b91",
                        letterSpacing: -1,
                      }}
                    >
                      {correlation > 0 ? "+" : ""}{correlation.toFixed(2)}
                    </Text>
                    <Text style={{ fontSize: 13, color: "#8a8b91", flex: 1 }}>
                      {describeCorrelation(correlation)}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* Forecast card */}
            {forecast && (
              <View className="px-4 mb-5">
                <View
                  style={{
                    backgroundColor: "#16171f",
                    borderRadius: 18,
                    borderWidth: 0.5,
                    borderColor: "#1e2028",
                    padding: 16,
                  }}
                >
                  {/* Header */}
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "600",
                        color: "#8a8b91",
                        textTransform: "uppercase",
                        letterSpacing: 0.4,
                      }}
                    >
                      {t("trend.forecast60")}
                    </Text>
                    <View
                      style={{
                        backgroundColor: "#1e1f2a",
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 3,
                      }}
                    >
                      <Text style={{ fontSize: 10, color: "#a78bfa", fontWeight: "600" }}>
                        R² {Math.round(forecast.r2 * 100)}%
                      </Text>
                    </View>
                  </View>

                  {/* Slope */}
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 }}>
                    <Text style={{ fontSize: 22, color: "#f4f5f8" }}>
                      {forecast.slope > 0.005 ? "↑" : forecast.slope < -0.005 ? "↓" : "→"}
                    </Text>
                    <View>
                      <Text style={{ fontSize: 18, fontWeight: "700", color: "#f4f5f8", letterSpacing: -0.5 }}>
                        {forecast.slope >= 0 ? "+" : ""}
                        {(forecast.slope * 7).toFixed(2)} {unit}{t("trend.perWeek")}
                      </Text>
                      <Text style={{ fontSize: 11, color: "#4a4b55", marginTop: 1 }}>
                        {Math.abs(forecast.slope) < 0.01
                          ? t("trend.stableTrend")
                          : forecast.slope > 0
                          ? t("trend.risingTrend")
                          : t("trend.fallingTrend")}
                      </Text>
                    </View>
                  </View>

                  {/* 30d / 60d projections */}
                  <View style={{ flexDirection: "row", gap: 10, marginBottom: 14 }}>
                    {[
                      { label: t("trend.in30Days"), point: forecast.points[2] },
                      { label: t("trend.in60Days"), point: forecast.points[5] },
                    ].map(({ label, point }) => {
                      if (!point) return null;
                      const inRange = point.value >= referenceMin && point.value <= referenceMax;
                      return (
                        <View
                          key={label}
                          style={{
                            flex: 1,
                            backgroundColor: "#0e0f18",
                            borderRadius: 12,
                            padding: 12,
                            borderWidth: 0.5,
                            borderColor: inRange ? "rgba(0,229,199,0.15)" : "rgba(255,93,108,0.15)",
                          }}
                        >
                          <Text style={{ fontSize: 10, color: "#4a4b55", marginBottom: 4 }}>{label}</Text>
                          <Text
                            style={{
                              fontSize: 20,
                              fontWeight: "700",
                              letterSpacing: -0.6,
                              color: inRange ? "#f4f5f8" : "#ff5d6c",
                            }}
                          >
                            {point.value}
                          </Text>
                          <Text style={{ fontSize: 9, color: "#2e2f38", marginTop: 2 }}>
                            ±{(point.upper - point.value).toFixed(2)} {unit}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  {/* Boundary warning */}
                  {(forecast.daysUntilMinCrossing !== null || forecast.daysUntilMaxCrossing !== null) && (
                    <View
                      style={{
                        backgroundColor: "rgba(251,146,60,0.08)",
                        borderRadius: 10,
                        padding: 10,
                        borderWidth: 0.5,
                        borderColor: "rgba(251,146,60,0.2)",
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <Text style={{ fontSize: 14 }}>⚠</Text>
                      <Text style={{ fontSize: 12, color: "#fb923c", flex: 1, lineHeight: 17 }}>
                        {forecast.daysUntilMinCrossing !== null
                          ? t("trend.willDropBelow", { days: forecast.daysUntilMinCrossing })
                          : t("trend.willRiseAbove", { days: forecast.daysUntilMaxCrossing })}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* History */}
            <View className="px-4">
              <Text
                className="text-bio-muted font-semibold uppercase mb-2"
                style={{ fontSize: 11, letterSpacing: 0.4 }}
              >
                {t("trend.history")}
              </Text>
              <View
                className="rounded-[18px] overflow-hidden"
                style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
              >
                {[...chartData].reverse().map((p, i) => {
                  const inRange = p.value >= referenceMin && p.value <= referenceMax;
                  return (
                    <View
                      key={i}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingHorizontal: 16,
                        paddingVertical: 14,
                        borderBottomWidth: i < chartData.length - 1 ? 0.5 : 0,
                        borderBottomColor: "#1e2028",
                      }}
                    >
                      <View>
                        <Text className="text-bio-text font-semibold" style={{ fontSize: 14 }}>
                          {formatDate(p.date)}
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-3">
                        <BioBadge kind={inRange ? "ok" : "bad"} label={inRange ? "OK" : t("common.abnormal")} />
                        <Text
                          style={{
                            fontSize: 16,
                            fontWeight: "700",
                            color: inRange ? "#f4f5f8" : "#ff5d6c",
                            minWidth: 40,
                            textAlign: "right",
                          }}
                        >
                          {p.value}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </>
        )}

        {!isLoading && !error && chartData.length === 0 && (
          <View className="items-center mt-16 px-8">
            <Text className="text-bio-text font-semibold text-base mb-2">
              {t("trend.noHistoricalData")}
            </Text>
            <Text className="text-bio-muted text-sm text-center">
              {t("trend.uploadMoreTests")}
            </Text>
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

```

---
## `src/screens/ActivityScreen.tsx`

```tsx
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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { supabase } from "../services/supabase/client";
import { fetchTodayHealth, healthAvailable } from "../services/health";
import { useTranslation } from "react-i18next";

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
  const { t } = useTranslation();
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
    try {
      const data = await fetchTodayHealth();
      if (!data) {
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
        new Date().toLocaleTimeString("sv-SE", {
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

  const today = new Date().toLocaleDateString("sv-SE", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const capitalizeFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  const syncedFieldCount = HEALTH_KEYS.filter((k) => form[k] !== "").length;

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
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

                {syncError && (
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

```

---
## `src/screens/UpgradeScreen.tsx`

```tsx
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
        Optimera din hälsa{"\n"}med precision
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
        Alla verktyg du behöver för att förstå och förbättra dina biomarkörer — på ett ställe.
      </Text>
    </View>
  );
}

function LockedCoachingCard({ topName }: { topName: string | null }) {
  const chipLabel = topName
    ? `Baserat på ditt ${topName.toLowerCase()}`
    : "Baserat på ditt prov";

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
        <Text style={{ color: "#8a8b91", fontSize: 12, fontWeight: "600" }}>Lås upp med Premium</Text>
      </View>
    </View>
  );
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
          width: 34,
          height: 34,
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
              Din hälsoscore är klar
            </Text>
            <Text style={{ color: "#8a8b91", fontSize: 14, textAlign: "center", lineHeight: 20 }}>
              {`Hälsoscore: ${scanSummary.healthScore} · ${scanSummary.abnormalCount} värde${scanSummary.abnormalCount !== 1 ? "n" : ""} kräver uppmärksamhet`}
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
            Välj plan
          </Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <PlanPill
              plan="monthly"
              label={t("upgrade.monthly")}
              price={monthlyPrice}
              sub={t("upgrade.billedMonthly")}
              selected={selectedPlan === "monthly"}
              loading={isLoadingPackages}
              disabled={isBusy}
              onPress={() => setSelectedPlan("monthly")}
            />
            <PlanPill
              plan="annual"
              label={t("upgrade.annual")}
              price={annualPrice}
              sub={t("upgrade.billedAnnually")}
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
                Lås upp Premium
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
                Kanske senare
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
                  Återställ tidigare köp
                </Text>
              )}
            </TouchableOpacity>
          </View>

          <Text
            style={{
              color: "#2e2f38",
              fontSize: 11,
              textAlign: "center",
              marginTop: 20,
              lineHeight: 17,
            }}
          >
            Avsluta prenumerationen när som helst.{"\n"}Betalning sker via App Store / Google Play.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

```

---
## `src/screens/CompareScreen.tsx`

```tsx
import { useState, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Svg, { Path } from "react-native-svg";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { supabase } from "../services/supabase/client";
import { BIOMARKER_LABELS } from "../constants";
import { getPersonalizedRange } from "../services/referenceRanges";
import type { BiomarkerCategory } from "../types";
import { useTranslation } from "react-i18next";

type Props = NativeStackScreenProps<RootStackParamList, "Compare">;


type BioRow = {
  name: string;
  value: number;
  unit: string;
  reference_min: number;
  reference_max: number;
  category: BiomarkerCategory;
};

type DeltaRow = {
  name: string;
  unit: string;
  category: BiomarkerCategory;
  before: number;
  after: number;
  refMin: number;
  refMax: number;
  delta: number;
  deltaPct: number;
  wasInRange: boolean;
  isInRange: boolean;
  rangeChange: "normalized" | "deviated" | null;
  improved: boolean;
};

function distanceToRange(value: number, min: number, max: number): number {
  if (value < min) return min - value;
  if (value > max) return value - max;
  return 0;
}

function computeDeltas(
  beforeRows: BioRow[],
  afterRows: BioRow[],
  sex?: "male" | "female" | "other"
): DeltaRow[] {
  const afterMap = new Map(afterRows.map((r) => [r.name, r]));
  const results: DeltaRow[] = [];

  for (const b of beforeRows) {
    const a = afterMap.get(b.name);
    if (!a) continue;

    const personalizedB = sex && sex !== "other"
      ? getPersonalizedRange(b.name, b.unit, sex)
      : null;
    const personalizedA = sex && sex !== "other"
      ? getPersonalizedRange(a.name, a.unit, sex)
      : null;

    const refMinB = personalizedB?.min ?? b.reference_min;
    const refMaxB = personalizedB?.max ?? b.reference_max;
    const refMinA = personalizedA?.min ?? a.reference_min;
    const refMaxA = personalizedA?.max ?? a.reference_max;

    const wasInRange = b.value >= refMinB && b.value <= refMaxB;
    const isInRange = a.value >= refMinA && a.value <= refMaxA;

    const delta = a.value - b.value;
    const deltaPct = b.value !== 0 ? (delta / b.value) * 100 : 0;

    const rangeChange: DeltaRow["rangeChange"] =
      !wasInRange && isInRange ? "normalized"
      : wasInRange && !isInRange ? "deviated"
      : null;

    const distBefore = distanceToRange(b.value, refMinB, refMaxB);
    const distAfter = distanceToRange(a.value, refMinA, refMaxA);
    const improved = isInRange || (!wasInRange && distAfter < distBefore);

    results.push({
      name: b.name,
      unit: b.unit,
      category: b.category,
      before: b.value,
      after: a.value,
      refMin: refMinA,
      refMax: refMaxA,
      delta,
      deltaPct,
      wasInRange,
      isInRange,
      rangeChange,
      improved,
    });
  }

  return results;
}

export default function CompareScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const [dateA, setDateA] = useState<string | null>(null);
  const [dateB, setDateB] = useState<string | null>(null);
  const [sex, setSex] = useState<"male" | "female" | "other" | undefined>(undefined);

  const CATEGORY_LABELS: Record<BiomarkerCategory, string> = {
    iron: t("categories.iron"),
    vitamins: t("categories.vitamins"),
    hormones: t("categories.hormones"),
    inflammation: t("categories.inflammation"),
    metabolic: t("categories.metabolic"),
    cardiovascular: t("categories.cardiovascular"),
  };

  // Load user profile for personalized ranges
  useQuery({
    queryKey: ["user_profile"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .from("user_profiles")
        .select("biological_sex")
        .eq("id", user.id)
        .maybeSingle();
      if (data?.biological_sex) {
        setSex(data.biological_sex as "male" | "female" | "other");
      }
      return data;
    },
  });

  // Load all available scan dates
  const { data: availableDates = [], isLoading: loadingDates } = useQuery({
    queryKey: ["compare_dates"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      const { data } = await supabase
        .from("biomarker_logs")
        .select("tested_at")
        .eq("user_id", user.id)
        .order("tested_at", { ascending: false });

      const unique = Array.from(
        new Set((data ?? []).map((r) => r.tested_at.slice(0, 10)))
      );
      // Pre-select: latest as dateB, oldest as dateA
      if (unique.length >= 2) {
        setDateB(unique[0]);
        setDateA(unique[unique.length - 1]);
      }
      return unique;
    },
  });

  // Fetch biomarkers for dateA
  const { data: beforeRows = [], isFetching: fetchingA } = useQuery({
    queryKey: ["compare", dateA],
    enabled: !!dateA,
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !dateA) return [];
      const { data } = await supabase
        .from("biomarker_logs")
        .select("name, value, unit, reference_min, reference_max, category")
        .eq("user_id", user.id)
        .gte("tested_at", `${dateA}T00:00:00`)
        .lt("tested_at", `${dateA}T23:59:59`);
      return (data ?? []) as BioRow[];
    },
  });

  // Fetch biomarkers for dateB
  const { data: afterRows = [], isFetching: fetchingB } = useQuery({
    queryKey: ["compare", dateB],
    enabled: !!dateB,
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !dateB) return [];
      const { data } = await supabase
        .from("biomarker_logs")
        .select("name, value, unit, reference_min, reference_max, category")
        .eq("user_id", user.id)
        .gte("tested_at", `${dateB}T00:00:00`)
        .lt("tested_at", `${dateB}T23:59:59`);
      return (data ?? []) as BioRow[];
    },
  });

  const isFetching = fetchingA || fetchingB;

  const deltas = useMemo(
    () => computeDeltas(beforeRows, afterRows, sex),
    [beforeRows, afterRows, sex]
  );

  const grouped = useMemo(() => {
    return deltas.reduce<Record<string, DeltaRow[]>>((acc, d) => {
      const key = d.category ?? "metabolic";
      if (!acc[key]) acc[key] = [];
      acc[key].push(d);
      return acc;
    }, {});
  }, [deltas]);

  const improvedCount = deltas.filter((d) => d.improved && d.delta !== 0).length;
  const worsenedCount = deltas.filter((d) => !d.improved && d.delta !== 0).length;
  const unchangedCount = deltas.filter((d) => d.delta === 0).length;

  function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString("sv-SE", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function formatDelta(d: DeltaRow): string {
    const sign = d.delta > 0 ? "+" : "";
    const arrow = d.delta > 0 ? "▲" : d.delta < 0 ? "▼" : "→";
    const pct = Math.abs(d.deltaPct) < 0.5 ? "" : ` (${d.delta > 0 ? "↑" : "↓"}${Math.abs(d.deltaPct).toFixed(0)}%)`;
    return `${arrow} ${sign}${d.delta % 1 === 0 ? d.delta.toFixed(0) : d.delta.toFixed(1)}${pct}`;
  }

  const hasEnoughDates = availableDates.length >= 2;

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">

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
        <Text className="text-bio-text font-semibold" style={{ fontSize: 15 }}>{t("compare.beforeAfter")}</Text>
        <View style={{ width: 40 }} />
      </View>

      {loadingDates ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#00E5C7" />
        </View>
      ) : !hasEnoughDates ? (
        <View className="flex-1 px-6 items-center justify-center">
          <View
            className="rounded-[18px] p-5"
            style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
          >
            <Text className="text-bio-text font-semibold mb-2" style={{ fontSize: 16 }}>
              {t("compare.minScansRequired")}
            </Text>
            <Text className="text-bio-muted" style={{ fontSize: 13, lineHeight: 20 }}>
              {t("compare.minScansDesc")}
            </Text>
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>

          {/* Date pickers */}
          <View className="px-4 mb-4">
            <View
              className="rounded-[18px] p-4"
              style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            >
              {/* dateA row */}
              <View className="mb-3">
                <Text
                  className="text-bio-muted font-semibold uppercase mb-2"
                  style={{ fontSize: 10, letterSpacing: 0.8 }}
                >
                  {t("compare.earlier")}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
                  <View className="flex-row gap-2">
                    {availableDates.map((d) => {
                      const selected = d === dateA;
                      const isAfterDate = d === dateB;
                      if (isAfterDate) return null;
                      return (
                        <TouchableOpacity
                          key={d}
                          onPress={() => setDateA(d)}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 7,
                            borderRadius: 999,
                            backgroundColor: selected ? "#00E5C7" : "rgba(255,255,255,0.05)",
                            borderWidth: 0.5,
                            borderColor: selected ? "#00E5C7" : "#2a2b34",
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: "600",
                              color: selected ? "#00211d" : "#8a8b91",
                            }}
                          >
                            {formatDate(d)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>

              <View style={{ height: 0.5, backgroundColor: "#1e2028", marginBottom: 12 }} />

              {/* dateB row */}
              <View>
                <Text
                  className="text-bio-muted font-semibold uppercase mb-2"
                  style={{ fontSize: 10, letterSpacing: 0.8 }}
                >
                  {t("compare.latest")}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View className="flex-row gap-2">
                    {availableDates.map((d) => {
                      const selected = d === dateB;
                      const isBeforeDate = d === dateA;
                      if (isBeforeDate) return null;
                      return (
                        <TouchableOpacity
                          key={d}
                          onPress={() => setDateB(d)}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 7,
                            borderRadius: 999,
                            backgroundColor: selected ? "#00E5C7" : "rgba(255,255,255,0.05)",
                            borderWidth: 0.5,
                            borderColor: selected ? "#00E5C7" : "#2a2b34",
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: "600",
                              color: selected ? "#00211d" : "#8a8b91",
                            }}
                          >
                            {formatDate(d)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            </View>
          </View>

          {/* Loading */}
          {isFetching && (
            <View className="items-center py-6">
              <ActivityIndicator color="#00E5C7" />
            </View>
          )}

          {/* Summary bar */}
          {!isFetching && deltas.length > 0 && (
            <View
              className="mx-4 mb-4 rounded-[18px] px-4 py-3 flex-row justify-around"
              style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
            >
              <View className="items-center">
                <Text style={{ fontSize: 20, fontWeight: "700", color: "#00E5C7", letterSpacing: -0.5 }}>
                  {improvedCount}
                </Text>
                <Text style={{ fontSize: 10, color: "#8a8b91", fontWeight: "600", marginTop: 2 }}>{t("compare.improved")}</Text>
              </View>
              <View style={{ width: 0.5, backgroundColor: "#1e2028" }} />
              <View className="items-center">
                <Text style={{ fontSize: 20, fontWeight: "700", color: "#ff5d6c", letterSpacing: -0.5 }}>
                  {worsenedCount}
                </Text>
                <Text style={{ fontSize: 10, color: "#8a8b91", fontWeight: "600", marginTop: 2 }}>{t("compare.worsened")}</Text>
              </View>
              <View style={{ width: 0.5, backgroundColor: "#1e2028" }} />
              <View className="items-center">
                <Text style={{ fontSize: 20, fontWeight: "700", color: "#4a4b55", letterSpacing: -0.5 }}>
                  {unchangedCount}
                </Text>
                <Text style={{ fontSize: 10, color: "#8a8b91", fontWeight: "600", marginTop: 2 }}>{t("compare.unchanged")}</Text>
              </View>
            </View>
          )}

          {/* No shared biomarkers */}
          {!isFetching && deltas.length === 0 && dateA && dateB && (
            <View className="px-4">
              <View
                className="rounded-[18px] p-4"
                style={{ backgroundColor: "#16171f", borderWidth: 0.5, borderColor: "#1e2028" }}
              >
                <Text className="text-bio-muted text-center" style={{ fontSize: 13 }}>
                  {t("compare.noSharedBiomarkers")}
                </Text>
              </View>
            </View>
          )}

          {/* Grouped comparison rows */}
          {!isFetching && Object.entries(grouped).map(([category, rows]) => (
            <View key={category} className="mb-5">
              <View className="flex-row items-center gap-2 px-5 mb-2">
                <Text
                  className="text-bio-muted font-semibold uppercase"
                  style={{ fontSize: 12, letterSpacing: 0.5 }}
                >
                  {CATEGORY_LABELS[category as BiomarkerCategory] ?? category}
                </Text>
                <Text className="text-bio-faint" style={{ fontSize: 12 }}>· {rows.length}</Text>
              </View>
              <View className="px-4 gap-2">
                {rows.map((d) => (
                  <ComparisonRow key={d.name} row={d} />
                ))}
              </View>
            </View>
          ))}

        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function ComparisonRow({ row: d }: { row: DeltaRow }) {
  const { t } = useTranslation();
  const label = BIOMARKER_LABELS[d.name] ?? d.name;
  const deltaColor = d.delta === 0 ? "#4a4b55" : d.improved ? "#00E5C7" : "#ff5d6c";
  const beforeStr = d.before % 1 === 0 ? d.before.toFixed(0) : d.before.toFixed(1);
  const afterStr = d.after % 1 === 0 ? d.after.toFixed(0) : d.after.toFixed(1);
  const arrow = d.delta > 0 ? "▲" : d.delta < 0 ? "▼" : "→";
  const sign = d.delta > 0 ? "+" : "";
  const deltaAbs = d.delta % 1 === 0 ? d.delta.toFixed(0) : d.delta.toFixed(1);
  const pctStr = Math.abs(d.deltaPct) >= 0.5
    ? ` (${d.delta > 0 ? "↑" : "↓"}${Math.abs(d.deltaPct).toFixed(0)}%)`
    : "";
  const deltaLabel = d.delta === 0 ? "→ 0" : `${arrow} ${sign}${deltaAbs}${pctStr}`;

  return (
    <View
      className="rounded-[18px] p-4"
      style={{
        backgroundColor: "#16171f",
        borderWidth: 0.5,
        borderColor: d.rangeChange ? `${deltaColor}33` : "#1e2028",
      }}
    >
      {/* Name + delta */}
      <View className="flex-row justify-between items-start">
        <Text
          className="text-bio-text font-semibold flex-1 mr-3"
          style={{ fontSize: 14 }}
          numberOfLines={1}
        >
          {label}
        </Text>
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
            backgroundColor: d.delta === 0 ? "rgba(255,255,255,0.04)" : `${deltaColor}1a`,
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: "700", color: deltaColor }}>
            {deltaLabel}
          </Text>
        </View>
      </View>

      {/* Before → After */}
      <View className="flex-row items-center gap-2 mt-2">
        <Text style={{ fontSize: 22, fontWeight: "700", color: "#4a4b55", letterSpacing: -0.5 }}>
          {beforeStr}
        </Text>
        <Text style={{ fontSize: 13, color: "#2a2b34" }}>→</Text>
        <Text
          style={{
            fontSize: 22,
            fontWeight: "700",
            letterSpacing: -0.5,
            color: d.isInRange ? "#f4f5f8" : "#ff5d6c",
          }}
        >
          {afterStr}
        </Text>
        <Text className="text-bio-muted" style={{ fontSize: 12 }}>{d.unit}</Text>
      </View>

      {/* Range change badge */}
      {d.rangeChange && (
        <View
          style={{
            marginTop: 8,
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
            backgroundColor: d.rangeChange === "normalized"
              ? "rgba(0,229,199,0.1)"
              : "rgba(255,93,108,0.1)",
            borderWidth: 0.5,
            borderColor: d.rangeChange === "normalized"
              ? "rgba(0,229,199,0.3)"
              : "rgba(255,93,108,0.3)",
          }}
        >
          <Text
            style={{
              fontSize: 11,
              fontWeight: "700",
              color: d.rangeChange === "normalized" ? "#00E5C7" : "#ff5d6c",
            }}
          >
            {d.rangeChange === "normalized" ? t("compare.normalized") : t("compare.deviated")}
          </Text>
        </View>
      )}
    </View>
  );
}

```

---
## `src/screens/BioAgeScreen.tsx`

```tsx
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
  const deltaLabel = estimate && estimate.delta <= 0 ? "yngre" : "äldre";
  const confColor = estimate ? CONFIDENCE_COLORS[estimate.confidence] : "#8a8b91";
  const confLabel = estimate ? getConfidenceLabel(estimate.confidence, t) : "";

  return (
    <SafeAreaView className="flex-1 bg-bio-dark">
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>

        {/* Top bar */}
        <View
          className="flex-row items-center justify-between px-4"
          style={{ paddingTop: 12, paddingBottom: 14 }}
        >
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={{
              width: 40,
              height: 40,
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
            Biologisk ålder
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
                        Din biologiska ålder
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
                          år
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
                          {Math.abs(Math.round(estimate.delta))} år {deltaLabel} än kalenderåldern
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
                      Beräknad {formatDate(estimate.calculated_at)}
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
                      Din biologiska ålder
                    </Text>
                    <Text
                      className="text-bio-muted text-center mt-3"
                      style={{ fontSize: 13, lineHeight: 20, maxWidth: 240 }}
                    >
                      GPT-4o analyserar dina blodvärden, aktivitetsdata och profil för att estimera din biologiska ålder.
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
                      Skyddar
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
                        Inga identifierade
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
                      Påskyndar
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
                        Inga identifierade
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
                            Om du åtgärdar negativfaktorerna
                          </Text>
                          <Text
                            className="text-bio-text font-bold mt-0.5"
                            style={{ fontSize: 16 }}
                          >
                            Estimerad förbättring:{" "}
                            <Text style={{ color: "#00E5C7" }}>
                              −{Math.round(estimate.potential_improvement_years)} år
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
                          Förbättringsradar
                        </Text>
                        <Text style={{ fontSize: 12, color: "#4a4b55", marginTop: 2 }}>
                          Biomarkörer sorterade efter avvikelse från optimalt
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
                                      Hämtar forskning...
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
                                      Evidensbaserade åtgärder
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
                                        <Text style={{ fontSize: 10, color: "#4a4b55" }}>Tidslinje</Text>
                                        <Text style={{ fontSize: 13, fontWeight: "700", color: "#f4f5f8", marginTop: 2 }}>
                                          {narrative.timelineWeeks} veckor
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
                                        <Text style={{ fontSize: 10, color: "#4a4b55" }}>Forskningsstöd</Text>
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
                                      Baserat på publicerad forskning. Inte medicinsk rådgivning — konsultera läkare.
                                    </Text>
                                  </>
                                ) : (
                                  <Text style={{ fontSize: 12, color: "#4a4b55" }}>
                                    Kunde inte hämta data. Försök igen.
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
                        Saknas för högre precision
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
                      Analyserar...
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
                  Kräver Premium
                </Text>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

```

---
## `src/screens/BodyMapScreen.tsx`

```tsx
import { View, Text, TouchableOpacity, ScrollView, Dimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useQuery } from "@tanstack/react-query";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { supabase } from "../services/supabase/client";
import type { BiomarkerLog } from "../types";
import { useTranslation } from "react-i18next";
import BodyMap from "../components/BodyMap";
import {
  type OrganId,
  type OrganStatus,
  ORGAN_BIOMARKER_MAP,
  ORGAN_I18N_KEY,
  ORGAN_CATEGORY,
  ORGAN_STATUS_COLORS,
  ALL_ORGAN_IDS,
} from "../constants/organBiomarkerMap";

type Props = NativeStackScreenProps<RootStackParamList, "BodyMap">;

const SCREEN_HEIGHT = Dimensions.get("window").height;

function computeOrganStatus(logs: BiomarkerLog[]): Record<OrganId, OrganStatus> {
  // Group logs by name, newest first
  const byName: Record<string, BiomarkerLog[]> = {};
  for (const log of logs) {
    if (!byName[log.name]) byName[log.name] = [];
    byName[log.name].push(log);
  }
  for (const key of Object.keys(byName)) {
    byName[key].sort((a, b) => new Date(b.testedAt).getTime() - new Date(a.testedAt).getTime());
  }

  const result = {} as Record<OrganId, OrganStatus>;

  for (const organ of ALL_ORGAN_IDS) {
    const names = ORGAN_BIOMARKER_MAP[organ];
    const relevantLogs = names.flatMap((n) => byName[n] ?? []);

    if (relevantLogs.length === 0) {
      result[organ] = "noData";
      continue;
    }

    // Deduplicate: take only the most recent entry per biomarker name
    const latest: Record<string, BiomarkerLog> = {};
    for (const log of relevantLogs) {
      if (!latest[log.name]) latest[log.name] = log;
    }
    const latestLogs = Object.values(latest);

    let hasCritical = false;
    let hasWarning = false;

    for (const log of latestLogs) {
      const { value, referenceMin, referenceMax, name } = log;
      const range = referenceMax - referenceMin;
      const center = (referenceMin + referenceMax) / 2;

      if (value < referenceMin * 0.8 || value > referenceMax * 1.2) {
        hasCritical = true;
        break;
      }

      if (value < referenceMin || value > referenceMax) {
        hasWarning = true;
      }

      // Trend check: compare with second most recent reading
      if (!hasCritical && range > 0) {
        const history = byName[name];
        if (history && history.length >= 2) {
          const prev = history[1];
          const distNow = Math.abs(value - center);
          const distPrev = Math.abs(prev.value - center);
          const deterioration = (distNow - distPrev) / range;
          if (deterioration > 0.15) hasWarning = true;
        }
      }
    }

    result[organ] = hasCritical ? "critical" : hasWarning ? "warning" : "normal";
  }

  return result;
}

const STATUS_LABEL_KEY: Record<OrganStatus, string> = {
  normal:   "organs.statusNormal",
  warning:  "organs.statusWarning",
  critical: "organs.statusCritical",
  noData:   "organs.statusNoData",
};

export default function BodyMapScreen({ navigation }: Props) {
  const { t } = useTranslation();

  const { data: logs = [] } = useQuery<BiomarkerLog[]>({
    queryKey: ["biomarker_logs"],
    queryFn: async () => {
      const { data } = await supabase
        .from("biomarker_logs")
        .select("*")
        .order("tested_at", { ascending: false });
      if (!data) return [];
      return data.map((r: Record<string, unknown>) => ({
        id: r.id as string,
        userId: r.user_id as string,
        category: r.category as BiomarkerLog["category"],
        name: r.name as string,
        value: r.value as number,
        unit: r.unit as string,
        referenceMin: r.reference_min as number,
        referenceMax: r.reference_max as number,
        testedAt: r.tested_at as string,
        createdAt: r.created_at as string,
      }));
    },
  });

  const { data: profile } = useQuery({
    queryKey: ["user_profile"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .from("user_profiles")
        .select("biological_sex")
        .eq("id", user.id)
        .maybeSingle();
      return data;
    },
  });

  const organStatus = computeOrganStatus(logs);
  const sex = (profile?.biological_sex ?? null) as "male" | "female" | "other" | null;

  function handleOrganPress(organ: OrganId) {
    navigation.navigate("Tabs", {
      screen: "Dashboard",
      params: { initialCategory: ORGAN_CATEGORY[organ] },
    });
  }

  const mapHeight = Math.min(SCREEN_HEIGHT * 0.62, 480);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0a0a0f" }}>
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 }}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={{
            width: 36, height: 36, borderRadius: 18,
            backgroundColor: "#16171f", alignItems: "center", justifyContent: "center",
            marginRight: 12,
          }}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path d="M19 12H5M5 12l7-7M5 12l7 7" stroke="#f4f5f8" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </TouchableOpacity>
        <Text style={{ color: "#f4f5f8", fontSize: 20, fontWeight: "700", letterSpacing: -0.4 }}>
          {t("organs.bodyMap")}
        </Text>
      </View>

      {/* Body map */}
      <View style={{ height: mapHeight, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 }}>
        <BodyMap
          organStatus={organStatus}
          onOrganPress={handleOrganPress}
          sex={sex}
        />
      </View>

      {/* Hint */}
      <Text style={{ color: "#4a4b55", fontSize: 12, textAlign: "center", marginBottom: 12 }}>
        {t("organs.tapToExplore")}
      </Text>

      {/* Organ status chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
        style={{ flexGrow: 0 }}
      >
        {ALL_ORGAN_IDS.map((id) => {
          const status = organStatus[id];
          const color = ORGAN_STATUS_COLORS[status];
          return (
            <TouchableOpacity
              key={id}
              onPress={() => handleOrganPress(id)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#16171f",
                borderWidth: 0.5,
                borderColor: status === "noData" ? "#1e2028" : `${color}55`,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 7,
                gap: 6,
              }}
            >
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
              <Text style={{ color: "#f4f5f8", fontSize: 13, fontWeight: "600" }}>
                {t(ORGAN_I18N_KEY[id])}
              </Text>
              <Text style={{ color: color, fontSize: 11 }}>
                {t(STATUS_LABEL_KEY[status])}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

```

---
## `src/screens/LegalScreen.tsx`

```tsx
import { ScrollView, View, Text, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { useTranslation } from "react-i18next";

type Props = NativeStackScreenProps<RootStackParamList, "Legal">;

const TITLE_KEY: Record<"privacy" | "terms" | "disclaimer", string> = {
  disclaimer: "legal.disclaimerTitle",
  privacy: "legal.privacyTitle",
  terms: "legal.termsTitle",
};

const BODY_KEY: Record<"privacy" | "terms" | "disclaimer", string> = {
  disclaimer: "legal.disclaimerFull",
  privacy: "legal.privacyFull",
  terms: "legal.termsFull",
};

export default function LegalScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const { type } = route.params;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0a0a0f" }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 }}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={{
            width: 36, height: 36, borderRadius: 18,
            backgroundColor: "#16171f", alignItems: "center", justifyContent: "center",
            marginRight: 12,
          }}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path d="M19 12H5M5 12l7-7M5 12l7 7" stroke="#f4f5f8" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </TouchableOpacity>
        <Text style={{ color: "#f4f5f8", fontSize: 18, fontWeight: "700", letterSpacing: -0.3 }}>
          {t(TITLE_KEY[type])}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ color: "#9a9ba8", fontSize: 14, lineHeight: 22 }}>
          {t(BODY_KEY[type])}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

```

---
## `src/components/BodyMap.tsx`

```tsx
import { useEffect, useRef } from "react";
import { Animated } from "react-native";
import Svg, {
  Path,
  Ellipse,
  Circle,
  Line,
  Text as SvgText,
  G,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  type OrganId,
  type OrganStatus,
  ORGAN_I18N_KEY,
  ORGAN_STATUS_COLORS,
  ALL_ORGAN_IDS,
} from "../constants/organBiomarkerMap";

// Animated wrapper for SVG groups — used to pulse critical organs
const AnimatedG = Animated.createAnimatedComponent(G);

// Male body silhouette — broader shoulders, straighter waist
const MALE_BODY_PATH =
  "M100 8 C88 8 80 16 78 24 C76 30 76 36 78 42 C70 44 62 50 58 58 C52 68 48 80 46 94 C44 106 44 116 46 124 C48 132 52 138 54 148 C56 158 56 170 54 182 C52 194 50 206 52 218 C54 226 58 232 60 238 L62 256 C62 260 64 262 68 262 C70 262 72 260 72 258 L74 244 C76 236 78 228 80 224 C82 220 86 218 90 218 C92 218 94 218 96 220 L100 228 L104 220 C106 218 108 218 110 218 C114 218 118 220 120 224 C122 228 124 236 126 244 L128 258 C128 260 130 262 132 262 C136 262 138 260 138 256 L140 238 C142 232 146 226 148 218 C150 206 148 194 146 182 C144 170 144 158 146 148 C148 138 152 132 154 124 C156 116 156 106 154 94 C152 80 148 68 142 58 C138 50 130 44 122 42 C124 36 124 30 122 24 C120 16 112 8 100 8 Z";

// Female body silhouette — narrower shoulders, curved waist, wider hips
const FEMALE_BODY_PATH =
  "M100 8 C89 8 81 16 79 24 C77 30 77 36 79 42 C72 44 64 50 60 58 C55 67 51 79 49 92 C47 103 47 113 49 121 C51 129 55 135 55 143 C55 151 53 161 51 173 C50 181 50 189 52 197 C55 207 62 215 68 222 C72 227 76 234 78 242 L80 256 C80 260 82 262 86 262 C88 262 90 260 90 258 L91 246 C92 240 94 234 96 230 C98 226 100 224 100 224 C100 224 102 226 104 230 C106 234 108 240 109 246 L110 258 C110 260 112 262 114 262 C118 262 120 260 120 256 L122 242 C124 234 128 227 132 222 C138 215 145 207 148 197 C150 189 150 181 149 173 C147 161 145 151 145 143 C145 135 149 129 151 121 C153 113 153 103 151 92 C149 79 145 67 140 58 C136 50 128 44 121 42 C123 36 123 30 121 24 C119 16 111 8 100 8 Z";

const SPINE_PATH = "M100 68 L100 210";
const RIBS_PATH =
  "M100 88 C92 88 84 90 78 96 M100 88 C108 88 116 90 122 96 M100 100 C91 100 82 102 76 108 M100 100 C109 100 118 102 124 108 M100 112 C91 112 82 114 76 120 M100 112 C109 112 118 114 124 120 M100 124 C92 124 84 126 80 132 M100 124 C108 124 116 126 120 132";
const PELVIS_PATH =
  "M78 196 C74 200 72 206 74 212 C76 218 82 220 88 220 C92 220 96 218 100 218 C104 218 108 220 112 220 C118 220 124 218 126 212 C128 206 126 200 122 196";

const LABEL_CONFIG: Record<
  OrganId,
  { lx: number; ly: number; ox: number; oy: number; side: "L" | "R" }
> = {
  brain:    { lx: 18,  ly: 32,  ox: 74,  oy: 38,  side: "L" },
  thyroid:  { lx: 18,  ly: 78,  ox: 83,  oy: 82,  side: "L" },
  heart:    { lx: 18,  ly: 118, ox: 76,  oy: 122, side: "L" },
  blood:    { lx: 18,  ly: 138, ox: 72,  oy: 134, side: "L" },
  immune:   { lx: 152, ly: 116, ox: 137, oy: 118, side: "R" },
  liver:    { lx: 152, ly: 165, ox: 126, oy: 170, side: "R" },
  adrenals: { lx: 152, ly: 196, ox: 127, oy: 200, side: "R" },
  kidneys:  { lx: 152, ly: 216, ox: 135, oy: 216, side: "R" },
};

// Hook that returns an Animated.Value looping between hi and lo for critical organs
function usePulse(status: OrganStatus) {
  const anim = useRef(new Animated.Value(0.88)).current;
  useEffect(() => {
    if (status !== "critical") {
      anim.setValue(0.88);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 0.25, duration: 700, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0.88, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [status, anim]);
  return anim;
}

type OrganGroupProps = {
  id: OrganId;
  status: OrganStatus;
  onPress: () => void;
  children: React.ReactNode;
};

function OrganGroup({ id: _id, status, onPress, children }: OrganGroupProps) {
  const opacity = usePulse(status);
  return (
    <AnimatedG opacity={opacity} onPress={onPress}>
      {children}
    </AnimatedG>
  );
}

type Props = {
  organStatus: Record<OrganId, OrganStatus>;
  onOrganPress: (organ: OrganId) => void;
  sex: "male" | "female" | "other" | null;
};

export default function BodyMap({ organStatus, onOrganPress, sex }: Props) {
  const { t } = useTranslation();
  const bodyPath = sex === "male" ? MALE_BODY_PATH : FEMALE_BODY_PATH;

  function colorFor(id: OrganId) {
    return ORGAN_STATUS_COLORS[organStatus[id] ?? "noData"];
  }

  function fillOpacityFor(id: OrganId) {
    return organStatus[id] === "noData" ? 0.35 : 0.88;
  }

  return (
    <Svg width="100%" height="100%" viewBox="0 0 170 280">
      {/* Body silhouette */}
      <Path d={bodyPath} fill="#16171f" stroke="#1e2028" strokeWidth={0.8} />

      {/* Skeleton hints */}
      <Path d={SPINE_PATH} stroke="#1e2028" strokeWidth={0.5} fill="none" strokeDasharray="2,3" />
      <Path d={RIBS_PATH} stroke="#1e2028" strokeWidth={0.5} fill="none" />
      <Path d={PELVIS_PATH} stroke="#1e2028" strokeWidth={0.5} fill="none" />

      {/* Brain */}
      <OrganGroup id="brain" status={organStatus.brain} onPress={() => onOrganPress("brain")}>
        <Ellipse cx={100} cy={38} rx={26} ry={20} fill={colorFor("brain")} fillOpacity={fillOpacityFor("brain")} />
      </OrganGroup>

      {/* Thyroid (two lobes) */}
      <OrganGroup id="thyroid" status={organStatus.thyroid} onPress={() => onOrganPress("thyroid")}>
        <Ellipse cx={91} cy={82} rx={8} ry={5} fill={colorFor("thyroid")} fillOpacity={fillOpacityFor("thyroid")} />
        <Ellipse cx={109} cy={82} rx={8} ry={5} fill={colorFor("thyroid")} fillOpacity={fillOpacityFor("thyroid")} />
      </OrganGroup>

      {/* Heart */}
      <OrganGroup id="heart" status={organStatus.heart} onPress={() => onOrganPress("heart")}>
        <Path
          d="M82 120 C82 116 85 114 88 114 C90 114 92 115 93 117 C94 115 96 114 98 114 C101 114 104 116 104 120 C104 126 93 134 93 134 C93 134 82 126 82 120 Z"
          fill={colorFor("heart")} fillOpacity={fillOpacityFor("heart")}
        />
      </OrganGroup>

      {/* Blood — left lung zone (hematopoiesis) */}
      <OrganGroup id="blood" status={organStatus.blood} onPress={() => onOrganPress("blood")}>
        <Ellipse cx={82} cy={132} rx={10} ry={14} fill={colorFor("blood")} fillOpacity={fillOpacityFor("blood")} />
      </OrganGroup>

      {/* Right lung (decorative faint fill only) */}
      <Ellipse cx={118} cy={132} rx={10} ry={14} fill="#1e2028" fillOpacity={0.5} />

      {/* Immune — 4 lymph nodes */}
      <OrganGroup id="immune" status={organStatus.immune} onPress={() => onOrganPress("immune")}>
        <Circle cx={68} cy={118} r={5} fill={colorFor("immune")} fillOpacity={fillOpacityFor("immune")} />
        <Circle cx={132} cy={118} r={5} fill={colorFor("immune")} fillOpacity={fillOpacityFor("immune")} />
        <Circle cx={65} cy={155} r={5} fill={colorFor("immune")} fillOpacity={fillOpacityFor("immune")} />
        <Circle cx={135} cy={155} r={5} fill={colorFor("immune")} fillOpacity={fillOpacityFor("immune")} />
      </OrganGroup>

      {/* Liver */}
      <OrganGroup id="liver" status={organStatus.liver} onPress={() => onOrganPress("liver")}>
        <Path
          d="M106 162 C110 160 120 160 126 164 C130 167 130 174 126 178 C122 182 114 182 108 180 C104 178 102 172 104 166 Z"
          fill={colorFor("liver")} fillOpacity={fillOpacityFor("liver")}
        />
      </OrganGroup>

      {/* Adrenals */}
      <OrganGroup id="adrenals" status={organStatus.adrenals} onPress={() => onOrganPress("adrenals")}>
        <Ellipse cx={80} cy={198} rx={7} ry={4} fill={colorFor("adrenals")} fillOpacity={fillOpacityFor("adrenals")} />
        <Ellipse cx={120} cy={198} rx={7} ry={4} fill={colorFor("adrenals")} fillOpacity={fillOpacityFor("adrenals")} />
      </OrganGroup>

      {/* Kidneys */}
      <OrganGroup id="kidneys" status={organStatus.kidneys} onPress={() => onOrganPress("kidneys")}>
        <Ellipse cx={78} cy={216} rx={13} ry={18} fill={colorFor("kidneys")} fillOpacity={fillOpacityFor("kidneys")} />
        <Ellipse cx={122} cy={216} rx={13} ry={18} fill={colorFor("kidneys")} fillOpacity={fillOpacityFor("kidneys")} />
      </OrganGroup>

      {/* Label connectors + organ name text */}
      {ALL_ORGAN_IDS.map((id) => {
        const cfg = LABEL_CONFIG[id];
        const color = colorFor(id);
        const label = t(ORGAN_I18N_KEY[id]);
        const isLeft = cfg.side === "L";
        const textX = isLeft ? cfg.lx + 24 : cfg.lx;
        return (
          <G key={id} onPress={() => onOrganPress(id)}>
            <Line
              x1={isLeft ? cfg.lx + 26 : cfg.lx}
              y1={cfg.ly}
              x2={cfg.ox}
              y2={cfg.oy}
              stroke={color}
              strokeWidth={0.6}
              strokeOpacity={0.55}
            />
            <SvgText
              x={textX}
              y={cfg.ly + 3}
              fontSize={7}
              fill={color}
              textAnchor={isLeft ? "end" : "start"}
              fontWeight="600"
            >
              {label}
            </SvgText>
          </G>
        );
      })}
    </Svg>
  );
}

```

---
## `src/components/TrendChart.tsx`

```tsx
import { useWindowDimensions } from "react-native";
import Svg, { Path, Circle, Rect, Line, Text as SvgText } from "react-native-svg";
import type { ForecastPoint } from "../services/trendForecast";

interface DataPoint {
  date: string;
  value: number;
}

interface Props {
  data: DataPoint[];
  referenceMin: number;
  referenceMax: number;
  unit: string;
  overlayData?: DataPoint[];
  overlayLabel?: string;
  forecastPoints?: ForecastPoint[];
}

const HEIGHT = 200;
const ACCENT = "#00E5C7";
const RED = "#ff5d6c";
const MUTED = "#8a8b91";
const CARD_BG = "#16171f";
const OVERLAY_COLOR = "#F59E0B";

function formatDateShort(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

const FORECAST_COLOR = "#a78bfa";

export default function TrendChart({ data, referenceMin, referenceMax, unit, overlayData, overlayLabel, forecastPoints }: Props) {
  const { width: screenWidth } = useWindowDimensions();

  const hasOverlay = overlayData && overlayData.length > 0;
  const padRight = hasOverlay ? 40 : 16;
  const PADDING = { top: 24, bottom: 36, left: 44, right: padRight };

  const chartWidth = screenWidth - 48;

  if (data.length === 0) return null;

  const plotW = chartWidth - PADDING.left - PADDING.right;
  const plotH = HEIGHT - PADDING.top - PADDING.bottom;

  // Date-based x positioning — extend to cover forecast horizon
  const bioTimes = data.map((d) => new Date(d.date).getTime());
  const forecastTimes = forecastPoints?.map((p) => new Date(p.date).getTime()) ?? [];
  const xMin = Math.min(...bioTimes);
  const xMax = Math.max(...bioTimes, ...forecastTimes);

  function xFromDate(iso: string): number {
    if (xMin === xMax) return PADDING.left + plotW / 2;
    const t = new Date(iso).getTime();
    return PADDING.left + ((t - xMin) / (xMax - xMin)) * plotW;
  }

  // Biomarker y-scale — include forecast band in domain
  const forecastBandValues = forecastPoints
    ? forecastPoints.flatMap((p) => [p.upper, p.lower])
    : [];
  const allBioValues = [
    ...data.map((d) => d.value),
    referenceMin,
    referenceMax,
    ...forecastBandValues,
  ];
  const rawMin = Math.min(...allBioValues);
  const rawMax = Math.max(...allBioValues);
  const bioPad = (rawMax - rawMin) * 0.15 || 1;
  const yMin = rawMin - bioPad;
  const yMax = rawMax + bioPad;

  function yPos(value: number): number {
    return PADDING.top + plotH - ((value - yMin) / (yMax - yMin)) * plotH;
  }

  // Overlay y-scale
  let oYPos: ((v: number) => number) | null = null;
  let overlayTickMin = 0;
  let overlayTickMax = 0;

  if (hasOverlay) {
    const oVals = overlayData!.map((d) => d.value);
    const oMin = Math.min(...oVals);
    const oMax = Math.max(...oVals);
    const oPad = (oMax - oMin) * 0.15 || 1;
    const oYMin = oMin - oPad;
    const oYMax = oMax + oPad;
    oYPos = (v: number) =>
      PADDING.top + plotH - ((v - oYMin) / (oYMax - oYMin)) * plotH;
    overlayTickMin = Math.round(oMin);
    overlayTickMax = Math.round(oMax);
  }

  const refTop = yPos(referenceMax);
  const refBot = yPos(referenceMin);

  const linePath = data
    .map((d, i) => `${i === 0 ? "M" : "L"} ${xFromDate(d.date)} ${yPos(d.value)}`)
    .join(" ");

  const overlayPath =
    hasOverlay && overlayData!.length > 1
      ? overlayData!
          .map((d, i) => `${i === 0 ? "M" : "L"} ${xFromDate(d.date)} ${oYPos!(d.value)}`)
          .join(" ")
      : null;

  return (
    <Svg width={chartWidth} height={HEIGHT}>
      {/* Reference band */}
      <Rect
        x={PADDING.left}
        y={refTop}
        width={plotW}
        height={refBot - refTop}
        fill={`${ACCENT}18`}
      />

      {/* Reference lines */}
      <Line
        x1={PADDING.left} y1={refTop} x2={PADDING.left + plotW} y2={refTop}
        stroke={`${ACCENT}55`} strokeWidth={1} strokeDasharray="4,3"
      />
      <Line
        x1={PADDING.left} y1={refBot} x2={PADDING.left + plotW} y2={refBot}
        stroke={`${ACCENT}55`} strokeWidth={1} strokeDasharray="4,3"
      />

      {/* Y-axis labels (left) */}
      {[referenceMin, referenceMax].map((tick) => (
        <SvgText
          key={tick}
          x={PADDING.left - 6}
          y={yPos(tick) + 4}
          fontSize={9}
          fill={MUTED}
          textAnchor="end"
        >
          {tick}
        </SvgText>
      ))}

      {/* Overlay line */}
      {overlayPath && (
        <Path
          d={overlayPath}
          stroke={OVERLAY_COLOR}
          strokeWidth={1.5}
          fill="none"
          strokeDasharray="5,3"
          opacity={0.8}
        />
      )}

      {/* Overlay y-axis labels (right) */}
      {hasOverlay && oYPos && (
        <>
          <SvgText
            x={PADDING.left + plotW + 5}
            y={oYPos(overlayTickMin) + 4}
            fontSize={9}
            fill={OVERLAY_COLOR}
            textAnchor="start"
          >
            {overlayTickMin}
          </SvgText>
          <SvgText
            x={PADDING.left + plotW + 5}
            y={oYPos(overlayTickMax) + 4}
            fontSize={9}
            fill={OVERLAY_COLOR}
            textAnchor="start"
          >
            {overlayTickMax}
          </SvgText>
          {overlayLabel && (
            <SvgText
              x={PADDING.left + plotW + 5}
              y={PADDING.top - 8}
              fontSize={9}
              fill={OVERLAY_COLOR}
              textAnchor="start"
            >
              {overlayLabel}
            </SvgText>
          )}
        </>
      )}

      {/* Forecast confidence band */}
      {forecastPoints && forecastPoints.length > 1 && (() => {
        const upperEdge = forecastPoints
          .map((p, i) => `${i === 0 ? "M" : "L"} ${xFromDate(p.date)} ${yPos(p.upper)}`)
          .join(" ");
        const lowerEdge = [...forecastPoints]
          .reverse()
          .map((p) => `L ${xFromDate(p.date)} ${yPos(p.lower)}`)
          .join(" ");
        return (
          <Path
            d={`${upperEdge} ${lowerEdge} Z`}
            fill={`${FORECAST_COLOR}14`}
            stroke="none"
          />
        );
      })()}

      {/* Forecast line (from last historical point) */}
      {forecastPoints && forecastPoints.length > 0 && (() => {
        const last = data[data.length - 1];
        const d = [
          `M ${xFromDate(last.date)} ${yPos(last.value)}`,
          ...forecastPoints.map((p) => `L ${xFromDate(p.date)} ${yPos(p.value)}`),
        ].join(" ");
        return (
          <Path
            d={d}
            stroke={FORECAST_COLOR}
            strokeWidth={1.5}
            fill="none"
            strokeDasharray="5,4"
            opacity={0.85}
          />
        );
      })()}

      {/* Forecast end-point circle */}
      {forecastPoints && forecastPoints.length > 0 && (() => {
        const last = forecastPoints[forecastPoints.length - 1];
        return (
          <Circle
            cx={xFromDate(last.date)}
            cy={yPos(last.value)}
            r={4}
            fill={CARD_BG}
            stroke={FORECAST_COLOR}
            strokeWidth={1.5}
            opacity={0.85}
          />
        );
      })()}

      {/* Forecast horizon date label */}
      {forecastPoints && forecastPoints.length > 0 && (() => {
        const last = forecastPoints[forecastPoints.length - 1];
        return (
          <SvgText
            x={xFromDate(last.date)}
            y={HEIGHT - 6}
            fontSize={9}
            fill={FORECAST_COLOR}
            textAnchor="middle"
            opacity={0.7}
          >
            {formatDateShort(last.date)}
          </SvgText>
        );
      })()}

      {/* Biomarker line */}
      <Path d={linePath} stroke={ACCENT} strokeWidth={2} fill="none" />

      {/* Biomarker points */}
      {data.map((d, i) => {
        const inRange = d.value >= referenceMin && d.value <= referenceMax;
        return (
          <Circle
            key={i}
            cx={xFromDate(d.date)}
            cy={yPos(d.value)}
            r={5}
            fill={CARD_BG}
            stroke={inRange ? ACCENT : RED}
            strokeWidth={2}
          />
        );
      })}

      {/* Value labels above points */}
      {data.map((d, i) => {
        const inRange = d.value >= referenceMin && d.value <= referenceMax;
        return (
          <SvgText
            key={i}
            x={xFromDate(d.date)}
            y={yPos(d.value) - 10}
            fontSize={9}
            fill={inRange ? ACCENT : RED}
            textAnchor="middle"
            fontWeight="bold"
          >
            {d.value}
          </SvgText>
        );
      })}

      {/* X-axis date labels */}
      {data.map((d, i) => (
        <SvgText
          key={i}
          x={xFromDate(d.date)}
          y={HEIGHT - 6}
          fontSize={9}
          fill={MUTED}
          textAnchor="middle"
        >
          {formatDateShort(d.date)}
        </SvgText>
      ))}

      {/* Unit label */}
      <SvgText
        x={PADDING.left + plotW}
        y={PADDING.top - 8}
        fontSize={9}
        fill={MUTED}
        textAnchor="end"
      >
        {unit}
      </SvgText>
    </Svg>
  );
}

```

---
## `src/components/HealthScoreRing.tsx`

```tsx
import { View, Text } from "react-native";
import Svg, { Circle } from "react-native-svg";

export function scoreColor(score: number): string {
  if (score >= 80) return "#00E5C7";
  if (score >= 60) return "#f59e0b";
  if (score >= 40) return "#fb923c";
  return "#ff5d6c";
}

export default function HealthScoreRing({
  score,
  optimalCount,
  totalCount,
  size = 96,
}: {
  score: number;
  optimalCount: number;
  totalCount: number;
  size?: number;
}) {
  const STROKE = 7;
  const RADIUS = (size - STROKE) / 2;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
  const progress = totalCount === 0 ? 0 : score / 100;
  const dashOffset = CIRCUMFERENCE * (1 - progress);
  const color = scoreColor(score);

  return (
    <View style={{ alignItems: "center" }}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={RADIUS}
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={STROKE}
            fill="none"
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={RADIUS}
            stroke={color}
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={`${CIRCUMFERENCE}`}
            strokeDashoffset={`${dashOffset}`}
            strokeLinecap="round"
            rotation="-90"
            origin={`${size / 2}, ${size / 2}`}
          />
        </Svg>
        <View
          style={{
            position: "absolute",
            top: 0, left: 0, right: 0, bottom: 0,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            style={{
              fontSize: 22,
              fontWeight: "800",
              color,
              letterSpacing: -0.5,
              lineHeight: 24,
            }}
          >
            {score}
          </Text>
          <Text
            style={{
              fontSize: 9,
              color: "#8a8b91",
              fontWeight: "600",
              letterSpacing: 0.5,
              marginTop: 1,
            }}
          >
            SCORE
          </Text>
        </View>
      </View>
      {totalCount > 0 && (
        <Text
          style={{
            fontSize: 12,
            color: "#8a8b91",
            marginTop: 8,
            textAlign: "center",
          }}
        >
          {optimalCount} av {totalCount} värden är optimala
        </Text>
      )}
    </View>
  );
}

```

---
## `src/components/BioBadge.tsx`

```tsx
import { View, Text } from "react-native";

type Kind = "ok" | "bad" | "warn" | "neutral";
type Size = "sm" | "lg";

const PALETTE: Record<Kind, { bg: string; fg: string; dot: string }> = {
  ok:      { bg: "rgba(0,229,199,0.13)",   fg: "#00E5C7", dot: "#00E5C7" },
  bad:     { bg: "rgba(255,93,108,0.14)",  fg: "#ff5d6c", dot: "#ff5d6c" },
  warn:    { bg: "rgba(255,181,71,0.14)",  fg: "#ffb547", dot: "#ffb547" },
  neutral: { bg: "rgba(255,255,255,0.06)", fg: "#8a8b91", dot: "#4a4b55" },
};

type Props = { kind?: Kind; label: string; size?: Size };

export default function BioBadge({ kind = "ok", label, size = "sm" }: Props) {
  const p = PALETTE[kind];
  const px = size === "lg" ? 12 : 8;
  const py = size === "lg" ? 6 : 3;
  const fs = size === "lg" ? 12 : 10.5;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: px,
        paddingVertical: py,
        borderRadius: 999,
        backgroundColor: p.bg,
      }}
    >
      <View style={{ width: 5, height: 5, borderRadius: 999, backgroundColor: p.dot }} />
      <Text style={{ color: p.fg, fontSize: fs, fontWeight: "600", letterSpacing: 0.2 }}>
        {label}
      </Text>
    </View>
  );
}

```

---
## `src/services/supabase/client.ts`

```ts
import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

// Persist session securely on-device (HIPAA/GDPR compliance)
const ExpoSecureStoreAdapter = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) =>
    SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

```

---
## `src/services/openai/client.ts`

```ts
// OpenAI calls are proxied through Supabase Edge Functions.
// The API key lives in Supabase secrets, not in the app bundle.

```

---
## `src/services/openai/ocr.ts`

```ts
import { supabase } from "../supabase/client";
import type { OcrScanResult, HealthDocumentScanResult } from "../../types";
import i18n from "../../i18n";

function lang() { return i18n.language ?? "sv"; }

export async function extractHealthDocument(
  base64Image: string,
  mimeType: "image/jpeg" | "image/png" | "application/pdf" = "image/jpeg",
  documentTypeHint?: string
): Promise<HealthDocumentScanResult> {
  const { data, error } = await supabase.functions.invoke("analyze-document", {
    body: { base64: base64Image, mimeType, documentTypeHint, language: lang() },
  });

  if (error) throw new Error(error.message ?? i18n.t("scanner.analysisError"));

  const parsed = data as HealthDocumentScanResult;
  if (!Array.isArray(parsed.metrics) || parsed.metrics.length === 0) {
    throw new Error(i18n.t("scanner.noMetrics"));
  }
  if (!Array.isArray(parsed.biomarkers)) parsed.biomarkers = [];
  return parsed;
}

export async function extractBiomarkersFromImage(
  base64Image: string,
  mimeType: "image/jpeg" | "image/png" | "application/pdf" = "image/jpeg"
): Promise<OcrScanResult> {
  const { data, error } = await supabase.functions.invoke("analyze-document", {
    body: { base64: base64Image, mimeType, legacy: true, language: lang() },
  });

  if (error) throw new Error(error.message ?? i18n.t("scanner.ocrFailed"));

  const parsed = data as OcrScanResult;
  if (!Array.isArray(parsed.biomarkers) || parsed.biomarkers.length === 0) {
    throw new Error(i18n.t("scanner.noBiomarkers"));
  }
  return parsed;
}

```

---
## `src/services/openai/explain.ts`

```ts
import { supabase } from "../supabase/client";
import type { OcrBiomarker, ExtractedMetric, BiomarkerCategory } from "../../types";
import { BIOMARKER_LABELS } from "../../constants";
import i18n from "../../i18n";

function lang() { return i18n.language ?? "sv"; }

export type BiomarkerExplanation = {
  explanation: string;
  action: string;
};

export async function explainAbnormalBiomarkers(
  biomarkers: OcrBiomarker[]
): Promise<Record<string, BiomarkerExplanation>> {
  const abnormal = biomarkers.filter(
    (b) => b.value < b.referenceMin || b.value > b.referenceMax
  );
  if (abnormal.length === 0) return {};

  const { data, error } = await supabase.functions.invoke("explain-biomarkers", {
    body: {
      biomarkers: abnormal.map((b) => ({
        name: b.name,
        value: b.value,
        unit: b.unit,
        referenceMin: b.referenceMin,
        referenceMax: b.referenceMax,
      })),
      labels: BIOMARKER_LABELS,
      language: lang(),
    },
  });

  if (error) return {};

  const parsed = data as { explanations: Record<string, BiomarkerExplanation> };
  return parsed.explanations ?? {};
}

export async function explainAbnormalMetrics(
  metrics: ExtractedMetric[]
): Promise<Record<string, BiomarkerExplanation>> {
  const abnormal = metrics.filter(
    (m) => m.isAbnormal && m.valueNumeric !== null && m.referenceMin !== null && m.referenceMax !== null
  );
  if (abnormal.length === 0) return {};

  const adapted: OcrBiomarker[] = abnormal.map((m) => ({
    name: m.name,
    category: "metabolic" as BiomarkerCategory,
    value: m.valueNumeric!,
    unit: m.unit ?? "",
    referenceMin: m.referenceMin!,
    referenceMax: m.referenceMax!,
  }));

  return explainAbnormalBiomarkers(adapted);
}

```

---
## `src/services/openai/coaching.ts`

```ts
import { supabase } from "../supabase/client";
import type { BiomarkerLog, ActivityLog, CoachingInsight, OcrBiomarker } from "../../types";
import i18n from "../../i18n";

function lang() { return i18n.language ?? "sv"; }

interface UserProfile {
  full_name?: string;
  date_of_birth?: string;
  biological_sex?: string;
  height_cm?: number;
  weight_kg?: number;
}

interface CoachingInput {
  recentBiomarkers: BiomarkerLog[];
  recentActivity: ActivityLog[];
  profile?: UserProfile;
}

export async function generateCoachingInsights(
  input: CoachingInput
): Promise<CoachingInsight[]> {
  const { data, error } = await supabase.functions.invoke("generate-coaching", {
    body: {
      biomarkers: input.recentBiomarkers,
      activityLogs: input.recentActivity,
      profile: input.profile ?? null,
      language: lang(),
    },
  });

  if (error) throw new Error(error.message ?? i18n.t("coaching.noResponse"));

  const parsed = data as { insights: Omit<CoachingInsight, "id" | "userId" | "generatedAt">[] };
  if (!parsed.insights?.length) throw new Error(i18n.t("coaching.parseError"));

  return parsed.insights.map((insight, i) => ({
    ...insight,
    id: `local-${Date.now()}-${i}`,
    userId: "",
    generatedAt: new Date().toISOString(),
  }));
}

export async function triggerBackgroundCoaching(
  _userId: string,
  biomarkers: OcrBiomarker[],
  profile?: UserProfile
): Promise<void> {
  supabase.functions
    .invoke("trigger-background-ai", { body: { biomarkers, profile, language: lang() } })
    .catch(() => {});
}

```

---
## `src/services/openai/bioAge.ts`

```ts
import { supabase } from "../supabase/client";
import type { BioAgeResult } from "../../types";
import i18n from "../../i18n";

function lang() { return i18n.language ?? "sv"; }

export type BiomarkerInterventionResult = {
  mechanism: string;
  interventions: string[];
  timelineWeeks: number;
  evidenceLevel: "strong" | "moderate" | "limited";
};

interface BioAgeCalculationInput {
  chronologicalAge: number;
  sex: string | null;
  heightCm: number | null;
  weightKg: number | null;
  biomarkers: Array<{
    name: string;
    value: number;
    unit: string;
    referenceMin: number;
    referenceMax: number;
    category: string;
  }>;
  activityLast7Days: Array<{
    hrv: number | null;
    restingHeartRate: number | null;
    sleepHours: number | null;
    steps: number | null;
    activeCalories: number | null;
  }>;
}

export async function calculateBiologicalAge(
  input: BioAgeCalculationInput
): Promise<BioAgeResult> {
  const { data, error } = await supabase.functions.invoke("calculate-bio-age", {
    body: { ...input, language: lang() },
  });

  if (error) throw new Error(error.message ?? "Inget svar från biologisk-ålder-tjänsten.");
  if (!data) throw new Error("Svaret kunde inte tolkas. Försök igen.");

  return {
    ...(data as BioAgeResult),
    chronologicalAge: input.chronologicalAge,
  };
}

export async function getBiomarkerIntervention(input: {
  name: string;
  displayName: string;
  value: number;
  unit: string;
  referenceMin: number;
  referenceMax: number;
  direction: "too_high" | "too_low";
}): Promise<BiomarkerInterventionResult> {
  const { data, error } = await supabase.functions.invoke("get-intervention", {
    body: {
      displayName: input.displayName,
      value: input.value,
      unit: input.unit,
      referenceMin: input.referenceMin,
      referenceMax: input.referenceMax,
      direction: input.direction,
      language: lang(),
    },
  });

  if (error) throw new Error(error.message ?? "Inget svar från interventions-tjänsten.");
  return data as BiomarkerInterventionResult;
}

// Bio age is also calculated server-side after each scan via trigger-background-ai.
// This function handles the manual recalculate flow in BioAgeScreen.
export async function triggerBioAgeCalculation(_userId: string): Promise<void> {
  // No-op: background calculation handled by trigger-background-ai via triggerBackgroundCoaching
}

```

---
## `src/services/openai/correlations.ts`

```ts
import type { OcrBiomarker } from "../../types";

interface UserProfile {
  full_name?: string;
  date_of_birth?: string;
  biological_sex?: string;
  height_cm?: number;
  weight_kg?: number;
}

// Correlation analysis is now handled by trigger-background-ai Edge Function,
// which is called from triggerBackgroundCoaching. This file is kept for
// backwards compatibility of imports in ResultsScreen.
export async function triggerCorrelationAnalysis(
  _userId: string,
  _biomarkers: OcrBiomarker[],
  _profile?: UserProfile
): Promise<void> {
  // No-op: handled by trigger-background-ai called from triggerBackgroundCoaching
}

```

---
## `src/services/purchases.ts`

```ts
import { Platform } from "react-native";
import { supabase } from "./supabase/client";

// ─── TODO: Fill in before App Store / Play Store submission ──────────────────
// Get these from revenueCat.com → Project → API Keys
export const RC_API_KEY_IOS = "REPLACE_WITH_REVENUECAT_IOS_PUBLIC_API_KEY";
export const RC_API_KEY_ANDROID = "REPLACE_WITH_REVENUECAT_ANDROID_PUBLIC_API_KEY";

// Must match the entitlement identifier in your RevenueCat dashboard
const ENTITLEMENT_ID = "premium";
// ─────────────────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let RC: any = null;

try {
  RC = require("react-native-purchases").default;
} catch {
  // Not available (Expo Go or web)
}

const isConfigured = (): boolean => {
  const key = Platform.OS === "ios" ? RC_API_KEY_IOS : RC_API_KEY_ANDROID;
  return RC !== null && !key.startsWith("REPLACE_");
};

export const purchasesAvailable = RC !== null;

export function configurePurchases(): void {
  if (!isConfigured()) return;
  try {
    const apiKey = Platform.OS === "ios" ? RC_API_KEY_IOS : RC_API_KEY_ANDROID;
    RC.configure({ apiKey });
  } catch {
    // Non-fatal — SDK may already be configured
  }
}

export async function identifyPurchaseUser(userId: string): Promise<void> {
  if (!isConfigured()) return;
  try {
    await RC.logIn(userId);
  } catch {
    // Non-fatal
  }
}

export type PurchasePlan = "monthly" | "annual";

export type PremiumPackages = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  monthly: any | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  annual: any | null;
};

export async function fetchPremiumPackages(): Promise<PremiumPackages> {
  if (!isConfigured()) return { monthly: null, annual: null };
  try {
    const offerings = await RC.getOfferings();
    const current = offerings?.current;
    if (!current) return { monthly: null, annual: null };
    return {
      monthly: current.monthly ?? null,
      annual: current.annual ?? null,
    };
  } catch {
    return { monthly: null, annual: null };
  }
}

export type PurchaseResult = "success" | "cancelled" | "error";

export async function purchasePlan(
  plan: PurchasePlan,
  packages: PremiumPackages
): Promise<PurchaseResult> {
  if (!isConfigured()) return "error";
  const pkg = plan === "annual" ? packages.annual : packages.monthly;
  if (!pkg) return "error";
  try {
    const { customerInfo } = await RC.purchasePackage(pkg);
    const isPremium = !!customerInfo?.entitlements?.active?.[ENTITLEMENT_ID];
    if (isPremium) {
      await syncPremiumToSupabase(true);
      return "success";
    }
    return "error";
  } catch (e: unknown) {
    if (e && typeof e === "object" && "userCancelled" in e && (e as { userCancelled: boolean }).userCancelled) {
      return "cancelled";
    }
    return "error";
  }
}

export async function restorePurchases(): Promise<boolean> {
  if (!isConfigured()) return false;
  try {
    const customerInfo = await RC.restorePurchases();
    const isPremium = !!customerInfo?.entitlements?.active?.[ENTITLEMENT_ID];
    if (isPremium) await syncPremiumToSupabase(true);
    return isPremium;
  } catch {
    return false;
  }
}

async function syncPremiumToSupabase(value: boolean): Promise<void> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    await supabase
      .from("user_profiles")
      .update({ is_premium: value })
      .eq("id", user.id);
  } catch {
    // Best-effort
  }
}

```

---
## `src/services/health.ts`

```ts
import { Platform } from "react-native";
import { supabase } from "./supabase/client";

export type HealthSnapshot = {
  hrv: number | null;
  resting_heart_rate: number | null;
  sleep_hours: number | null;
  steps: number | null;
  active_calories: number | null;
};

// ── iOS: react-native-health (HealthKit) ─────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let HK: any = null;

if (Platform.OS === "ios") {
  try {
    HK = require("react-native-health").default;
  } catch {
    // Native module not linked (Expo Go)
  }
}

// ── Android: react-native-health-connect (Health Connect) ────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let HC: any = null;

if (Platform.OS === "android") {
  try {
    HC = require("react-native-health-connect");
  } catch {
    // Native module not linked (Expo Go)
  }
}

export const healthAvailable =
  (Platform.OS === "ios" && HK !== null) ||
  (Platform.OS === "android" && HC !== null);

// ── iOS helpers ───────────────────────────────────────────────────────────────

const IOS_READ_PERMISSIONS = [
  "HeartRateVariability",
  "RestingHeartRate",
  "StepCount",
  "ActiveEnergyBurned",
  "SleepAnalysis",
];

function initHealthKit(): Promise<boolean> {
  return new Promise((resolve) => {
    HK.initHealthKit(
      { permissions: { read: IOS_READ_PERMISSIONS, write: [] } },
      (err: string | null) => resolve(!err)
    );
  });
}

function promisify<T>(
  method: (opts: object, cb: (err: string | null, result: T) => void) => void,
  opts: object
): Promise<T | null> {
  return new Promise((resolve) =>
    method(opts, (err, result) => resolve(err ? null : result))
  );
}

async function fetchTodayHealthIOS(): Promise<HealthSnapshot | null> {
  if (!HK) return null;

  try {
    const ok = await initHealthKit();
    if (!ok) return null;

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);

    // Sleep can span midnight — look back from 20:00 yesterday
    const sleepStart = new Date(now);
    sleepStart.setDate(sleepStart.getDate() - 1);
    sleepStart.setHours(20, 0, 0, 0);

    const dayRange = {
      startDate: startOfDay.toISOString(),
      endDate: now.toISOString(),
    };
    const sleepRange = {
      startDate: sleepStart.toISOString(),
      endDate: now.toISOString(),
    };

    const [hrvSamples, restingHR, stepData, calorieSamples, sleepSamples] =
      await Promise.all([
        promisify<Array<{ value: number }>>(
          HK.getHeartRateVariabilitySamples.bind(HK),
          { ...dayRange, ascending: false, limit: 20 }
        ),
        promisify<{ value: number }>(
          HK.getRestingHeartRate.bind(HK),
          dayRange
        ),
        promisify<{ value: number }>(HK.getStepCount.bind(HK), dayRange),
        promisify<Array<{ value: number }>>(
          HK.getActiveEnergyBurned.bind(HK),
          dayRange
        ),
        promisify<Array<{ value: string; startDate: string; endDate: string }>>(
          HK.getSleepSamples.bind(HK),
          sleepRange
        ),
      ]);

    const hrv =
      hrvSamples && hrvSamples.length > 0
        ? Math.round(
            hrvSamples.reduce((s, r) => s + r.value, 0) / hrvSamples.length
          )
        : null;

    const resting_heart_rate = restingHR?.value
      ? Math.round(restingHR.value)
      : null;

    const steps = stepData?.value ? Math.round(stepData.value) : null;

    const active_calories =
      calorieSamples && calorieSamples.length > 0
        ? Math.round(calorieSamples.reduce((s, r) => s + r.value, 0))
        : null;

    let sleep_hours: number | null = null;
    if (sleepSamples && sleepSamples.length > 0) {
      const asleepMs = sleepSamples
        .filter((s) => ["ASLEEP", "CORE", "DEEP", "REM"].includes(s.value))
        .reduce((sum, s) => {
          return (
            sum +
            (new Date(s.endDate).getTime() - new Date(s.startDate).getTime())
          );
        }, 0);
      if (asleepMs > 0) {
        sleep_hours = Math.round((asleepMs / 3_600_000) * 10) / 10;
      }
    }

    return { hrv, resting_heart_rate, sleep_hours, steps, active_calories };
  } catch {
    return null;
  }
}

// ── Android helpers ───────────────────────────────────────────────────────────

// Health Connect sleep stage numbers for "actually asleep" states
const ASLEEP_STAGES = new Set([
  2, // SLEEPING (generic)
  4, // LIGHT
  5, // DEEP
  6, // REM
]);

async function fetchTodayHealthAndroid(): Promise<HealthSnapshot | null> {
  if (!HC) return null;

  try {
    const initialized = await HC.initialize();
    if (!initialized) return null;

    const granted = await HC.requestPermission([
      { accessType: "read", recordType: "HeartRateVariabilityRmssd" },
      { accessType: "read", recordType: "RestingHeartRate" },
      { accessType: "read", recordType: "Steps" },
      { accessType: "read", recordType: "ActiveCaloriesBurned" },
      { accessType: "read", recordType: "SleepSession" },
    ]);

    if (!granted.length) return null;

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);

    const sleepStart = new Date(now);
    sleepStart.setDate(sleepStart.getDate() - 1);
    sleepStart.setHours(20, 0, 0, 0);

    const dayRange = {
      operator: "between" as const,
      startTime: startOfDay.toISOString(),
      endTime: now.toISOString(),
    };
    const sleepRange = {
      operator: "between" as const,
      startTime: sleepStart.toISOString(),
      endTime: now.toISOString(),
    };

    const [hrvResult, rhResult, stepsResult, caloriesResult, sleepResult] =
      await Promise.all([
        HC.readRecords("HeartRateVariabilityRmssd", {
          timeRangeFilter: dayRange,
        }),
        HC.readRecords("RestingHeartRate", { timeRangeFilter: dayRange }),
        HC.readRecords("Steps", { timeRangeFilter: dayRange }),
        HC.readRecords("ActiveCaloriesBurned", { timeRangeFilter: dayRange }),
        HC.readRecords("SleepSession", { timeRangeFilter: sleepRange }),
      ]);

    const hrvRecords = hrvResult?.records ?? [];
    const hrv =
      hrvRecords.length > 0
        ? Math.round(
            hrvRecords.reduce(
              (s: number, r: { heartRateVariabilityMillis: number }) =>
                s + r.heartRateVariabilityMillis,
              0
            ) / hrvRecords.length
          )
        : null;

    const rhRecords = rhResult?.records ?? [];
    const resting_heart_rate =
      rhRecords.length > 0
        ? Math.round(rhRecords[rhRecords.length - 1].beatsPerMinute)
        : null;

    const stepsRecords = stepsResult?.records ?? [];
    const steps =
      stepsRecords.length > 0
        ? stepsRecords.reduce((s: number, r: { count: number }) => s + r.count, 0)
        : null;

    const calorieRecords = caloriesResult?.records ?? [];
    const active_calories =
      calorieRecords.length > 0
        ? Math.round(
            calorieRecords.reduce(
              (s: number, r: { energy: { value: number; unit: string } }) => {
                const { value, unit } = r.energy;
                const kcal =
                  unit === "kilocalories" ? value
                  : unit === "calories" ? value / 1000
                  : unit === "joules" ? value / 4184
                  : value / 4.184; // kilojoules
                return s + kcal;
              },
              0
            )
          )
        : null;

    const sleepRecords = sleepResult?.records ?? [];
    let sleep_hours: number | null = null;
    if (sleepRecords.length > 0) {
      let asleepMs = 0;
      for (const session of sleepRecords) {
        if (session.stages?.length > 0) {
          for (const stage of session.stages) {
            if (ASLEEP_STAGES.has(stage.stage)) {
              asleepMs +=
                new Date(stage.endTime).getTime() -
                new Date(stage.startTime).getTime();
            }
          }
        } else {
          // No stage breakdown — treat whole session as asleep
          asleepMs +=
            new Date(session.endTime).getTime() -
            new Date(session.startTime).getTime();
        }
      }
      if (asleepMs > 0) {
        sleep_hours = Math.round((asleepMs / 3_600_000) * 10) / 10;
      }
    }

    return { hrv, resting_heart_rate, sleep_hours, steps, active_calories };
  } catch {
    return null;
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function fetchTodayHealth(): Promise<HealthSnapshot | null> {
  if (Platform.OS === "android") return fetchTodayHealthAndroid();
  return fetchTodayHealthIOS();
}

export async function autoSyncTodayHealth(userId: string): Promise<void> {
  if (!healthAvailable) return;

  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const { data: existing } = await supabase
      .from("activity_logs")
      .select("id")
      .eq("user_id", userId)
      .gte("recorded_at", todayStart.toISOString())
      .limit(1)
      .maybeSingle();

    if (existing) return;

    const snapshot = await fetchTodayHealth();
    if (!snapshot) return;

    const hasData = Object.values(snapshot).some((v) => v !== null);
    if (!hasData) return;

    await supabase.from("activity_logs").insert({
      user_id: userId,
      hrv: snapshot.hrv,
      resting_heart_rate: snapshot.resting_heart_rate,
      sleep_hours: snapshot.sleep_hours,
      steps: snapshot.steps,
      active_calories: snapshot.active_calories,
      recorded_at: new Date().toISOString(),
    });
  } catch {
    // Silent failure — auto-sync is best-effort
  }
}

```

---
## `src/services/notifications.ts`

```ts
import * as Notifications from "expo-notifications";

const BLOOD_TEST_REMINDER_ID = "blood-test-reminder";
const ACTIVITY_REMINDER_ID = "activity-reminder";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

async function hasPermission(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === "granted";
}

export async function requestNotificationPermissions(): Promise<void> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status === "granted") return;
  await Notifications.requestPermissionsAsync();
}

export async function notifyAbnormalValues(
  abnormalLabels: string[]
): Promise<void> {
  if (!(await hasPermission())) return;

  const count = abnormalLabels.length;
  const preview = abnormalLabels.slice(0, 3).join(", ");
  const suffix = abnormalLabels.length > 3 ? ` +${abnormalLabels.length - 3} till` : "";

  await Notifications.scheduleNotificationAsync({
    content: {
      title: `${count} avvikande ${count === 1 ? "värde" : "värden"} hittade`,
      body: `${preview}${suffix} ligger utanför referensintervallet.`,
    },
    trigger: null,
  });
}

export async function scheduleBloodTestReminder(): Promise<void> {
  if (!(await hasPermission())) return;

  await Notifications.cancelScheduledNotificationAsync(BLOOD_TEST_REMINDER_ID).catch(() => {});

  const fireDate = new Date();
  fireDate.setDate(fireDate.getDate() + 90);

  await Notifications.scheduleNotificationAsync({
    identifier: BLOOD_TEST_REMINDER_ID,
    content: {
      title: "Dags för ett nytt blodprov!",
      body: "Det är 3 månader sedan din senaste mätning. Boka en tid för uppföljning.",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fireDate,
    },
  });
}

export async function scheduleActivityReminder(): Promise<void> {
  if (!(await hasPermission())) return;

  await Notifications.cancelScheduledNotificationAsync(ACTIVITY_REMINDER_ID).catch(() => {});

  await Notifications.scheduleNotificationAsync({
    identifier: ACTIVITY_REMINDER_ID,
    content: {
      title: "Glöm inte logga aktiviteten idag!",
      body: "HRV, sömn och steg hjälper AI Coaching ge dig bättre råd.",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 20,
      minute: 0,
    },
  });
}

export async function cancelActivityReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(ACTIVITY_REMINDER_ID).catch(() => {});
}

export async function isActivityReminderScheduled(): Promise<boolean> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled.some((n) => n.identifier === ACTIVITY_REMINDER_ID);
}

```

---
## `src/services/referenceRanges.ts`

```ts
type Sex = "male" | "female" | "other";

interface RangeSpec {
  unitPatterns: string[];
  male: { min: number; max: number };
  female: { min: number; max: number };
}

// Sex-adjusted reference ranges for biomarkers where sex makes a clinically meaningful difference.
// Units: Swedish/European SI standard. Pattern matching is case-insensitive, trimmed.
const SEX_ADJUSTED: Record<string, RangeSpec> = {
  hemoglobin: {
    unitPatterns: ["g/l"],
    male: { min: 130, max: 170 },
    female: { min: 120, max: 160 },
  },
  hematocrit: {
    unitPatterns: ["%"],
    male: { min: 40, max: 52 },
    female: { min: 36, max: 48 },
  },
  ferritin: {
    unitPatterns: ["µg/l", "ug/l", "ng/ml", "μg/l"],
    male: { min: 30, max: 300 },
    female: { min: 13, max: 150 },
  },
  rbc: {
    unitPatterns: ["10¹²/l", "10^12/l", "×10¹²/l", "*10^12/l", "t/l"],
    male: { min: 4.2, max: 5.7 },
    female: { min: 3.9, max: 5.2 },
  },
  creatinine: {
    unitPatterns: ["µmol/l", "umol/l", "μmol/l"],
    male: { min: 60, max: 105 },
    female: { min: 45, max: 90 },
  },
  uricAcid: {
    unitPatterns: ["µmol/l", "umol/l", "μmol/l"],
    male: { min: 210, max: 430 },
    female: { min: 150, max: 360 },
  },
  hdl: {
    unitPatterns: ["mmol/l"],
    male: { min: 1.0, max: 2.2 },
    female: { min: 1.2, max: 2.5 },
  },
  testosterone: {
    unitPatterns: ["nmol/l"],
    male: { min: 9.0, max: 35.0 },
    female: { min: 0.4, max: 2.5 },
  },
  estradiol: {
    unitPatterns: ["pmol/l"],
    male: { min: 40, max: 160 },
    female: { min: 100, max: 600 },
  },
  shbg: {
    unitPatterns: ["nmol/l"],
    male: { min: 18, max: 54 },
    female: { min: 40, max: 120 },
  },
  igf1: {
    unitPatterns: ["nmol/l", "µg/l", "ug/l", "ng/ml", "μg/l"],
    male: { min: 12, max: 30 },
    female: { min: 10, max: 28 },
  },
  transferrinSaturation: {
    unitPatterns: ["%"],
    male: { min: 20, max: 50 },
    female: { min: 15, max: 45 },
  },
};

function unitMatches(biomarkerUnit: string, patterns: string[]): boolean {
  const normalized = biomarkerUnit.trim().toLowerCase();
  return patterns.some((p) => normalized === p);
}

export function getPersonalizedRange(
  name: string,
  unit: string,
  sex: Sex
): { min: number; max: number } | null {
  const spec = SEX_ADJUSTED[name];
  if (!spec) return null;
  if (!unitMatches(unit, spec.unitPatterns)) return null;
  if (sex === "male") return spec.male;
  if (sex === "female") return spec.female;
  return {
    min: Math.min(spec.male.min, spec.female.min),
    max: Math.max(spec.male.max, spec.female.max),
  };
}

export function calcAge(dateOfBirth: string): number {
  const today = new Date();
  const birth = new Date(dateOfBirth);
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

```

---
## `src/services/healthScores.ts`

```ts
export type HealthCategory =
  | "iron"
  | "vitamins"
  | "hormones"
  | "inflammation"
  | "metabolic"
  | "cardiovascular";

export type CategoryScore = {
  category: HealthCategory;
  label: string;
  score: number;
  color: string;
  count: number;
};

const CATEGORY_META: Record<HealthCategory, { label: string; color: string }> = {
  iron: { label: "Järn & blod", color: "#fb923c" },
  vitamins: { label: "Vitaminer", color: "#34d399" },
  hormones: { label: "Hormoner", color: "#c084fc" },
  inflammation: { label: "Inflammation", color: "#f87171" },
  metabolic: { label: "Metabolism", color: "#fbbf24" },
  cardiovascular: { label: "Hjärta & kärl", color: "#00E5C7" },
};

const CATEGORY_ORDER: HealthCategory[] = [
  "cardiovascular",
  "metabolic",
  "iron",
  "hormones",
  "inflammation",
  "vitamins",
];

function scoreBiomarker(value: number, refMin: number, refMax: number): number {
  if (refMin >= refMax) return 100;
  if (value >= refMin && value <= refMax) return 100;
  const rangeWidth = refMax - refMin;
  const distance = value < refMin ? refMin - value : value - refMax;
  const deviation = distance / rangeWidth;
  return Math.max(0, Math.round(100 - deviation * 60));
}

export function computeCategoryScores(
  rows: Array<{
    value: number;
    reference_min: number;
    reference_max: number;
    category: string;
  }>
): CategoryScore[] {
  const groups: Partial<Record<HealthCategory, number[]>> = {};

  for (const row of rows) {
    const cat = row.category as HealthCategory;
    if (!CATEGORY_META[cat]) continue;
    if (!groups[cat]) groups[cat] = [];
    groups[cat]!.push(scoreBiomarker(row.value, row.reference_min, row.reference_max));
  }

  return CATEGORY_ORDER.filter((cat) => groups[cat] && groups[cat]!.length > 0).map((cat) => {
    const scores = groups[cat]!;
    const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    return {
      category: cat,
      label: CATEGORY_META[cat].label,
      score: avg,
      color: CATEGORY_META[cat].color,
      count: scores.length,
    };
  });
}

```

---
## `src/services/bioAgeImpact.ts`

```ts
export type BiomarkerImpact = {
  name: string;
  displayName: string;
  value: number;
  unit: string;
  referenceMin: number;
  referenceMax: number;
  deviationScore: number; // 0–100, higher = more deviated from optimal
  direction: "too_high" | "too_low" | "optimal";
};

export function computeBiomarkerImpacts(
  biomarkers: Array<{
    name: string;
    value: number;
    unit: string;
    reference_min: number;
    reference_max: number;
  }>,
  labels: Record<string, string>
): BiomarkerImpact[] {
  return biomarkers
    .map((b): BiomarkerImpact => {
      const { reference_min: refMin, reference_max: refMax, value } = b;
      const rangeWidth = refMax - refMin;

      let deviationScore = 0;
      let direction: BiomarkerImpact["direction"] = "optimal";

      if (rangeWidth > 0) {
        const center = (refMin + refMax) / 2;
        const halfRange = rangeWidth / 2;
        const distance = Math.abs(value - center);

        if (value < refMin) {
          direction = "too_low";
          // 50 at boundary, 100 at 1 range-width beyond
          deviationScore = Math.min(100, 50 + ((refMin - value) / halfRange) * 50);
        } else if (value > refMax) {
          direction = "too_high";
          deviationScore = Math.min(100, 50 + ((value - refMax) / halfRange) * 50);
        } else {
          direction = "optimal";
          // Within range: 0 at center, 49 at boundary
          deviationScore = Math.min(49, (distance / halfRange) * 49);
        }
      }

      return {
        name: b.name,
        displayName: labels[b.name] ?? b.name,
        value,
        unit: b.unit,
        referenceMin: refMin,
        referenceMax: refMax,
        deviationScore: Math.round(deviationScore),
        direction,
      };
    })
    .filter((b) => b.deviationScore >= 15)
    .sort((a, b) => b.deviationScore - a.deviationScore)
    .slice(0, 6);
}

export function deviationColor(score: number): string {
  if (score >= 60) return "#ff5d6c";
  if (score >= 35) return "#fb923c";
  return "#fbbf24";
}

```

---
## `src/services/trendForecast.ts`

```ts
export type ForecastPoint = {
  date: string;
  value: number;
  upper: number;
  lower: number;
};

export type ForecastResult = {
  slope: number;
  r2: number;
  stdError: number;
  points: ForecastPoint[];
  daysUntilMinCrossing: number | null;
  daysUntilMaxCrossing: number | null;
};

export function computeForecast(
  data: Array<{ date: string; value: number }>,
  referenceMin: number,
  referenceMax: number,
  horizonDays = 60
): ForecastResult | null {
  if (data.length < 3) return null;

  const t0 = new Date(data[0].date).getTime();
  const xs = data.map((d) => (new Date(d.date).getTime() - t0) / 86400000);
  const ys = data.map((d) => d.value);
  const n = xs.length;

  const xMean = xs.reduce((a, b) => a + b, 0) / n;
  const yMean = ys.reduce((a, b) => a + b, 0) / n;

  const ssxx = xs.reduce((s, x) => s + (x - xMean) ** 2, 0);
  const ssxy = xs.reduce((s, x, i) => s + (x - xMean) * (ys[i] - yMean), 0);

  if (ssxx === 0) return null;

  const slope = ssxy / ssxx;
  const intercept = yMean - slope * xMean;

  const ssTot = ys.reduce((s, y) => s + (y - yMean) ** 2, 0);
  const ssRes = ys.reduce((s, y, i) => s + (y - (intercept + slope * xs[i])) ** 2, 0);
  const r2 = ssTot === 0 ? 1 : Math.max(0, 1 - ssRes / ssTot);
  const stdError = n > 2 ? Math.sqrt(ssRes / (n - 2)) : 0;

  const lastX = xs[n - 1];

  const STEPS = 6;
  const stepSize = horizonDays / STEPS;
  const points: ForecastPoint[] = [];

  for (let i = 1; i <= STEPS; i++) {
    const dx = lastX + i * stepSize;
    const predicted = intercept + slope * dx;
    const margin =
      1.96 *
      stdError *
      Math.sqrt(1 + 1 / n + (dx - xMean) ** 2 / ssxx);
    const date = new Date(t0 + dx * 86400000).toISOString();
    points.push({
      date,
      value: round2(predicted),
      upper: round2(predicted + margin),
      lower: round2(predicted - margin),
    });
  }

  const lastValue = ys[n - 1];

  function daysFromLastPoint(boundary: number): number | null {
    if (slope === 0) return null;
    const crossX = (boundary - intercept) / slope;
    const days = Math.round(crossX - lastX);
    return days >= 1 && days <= 365 ? days : null;
  }

  const daysUntilMinCrossing =
    slope < 0 && lastValue > referenceMin
      ? daysFromLastPoint(referenceMin)
      : null;

  const daysUntilMaxCrossing =
    slope > 0 && lastValue < referenceMax
      ? daysFromLastPoint(referenceMax)
      : null;

  return {
    slope,
    r2,
    stdError,
    points,
    daysUntilMinCrossing,
    daysUntilMaxCrossing,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

```

---
## `src/hooks/usePremium.ts`

```ts
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../services/supabase/client";

export function usePremium() {
  const { data, isLoading } = useQuery({
    queryKey: ["user_premium"],
    queryFn: async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return false;
        const { data } = await supabase
          .from("user_profiles")
          .select("is_premium")
          .eq("id", user.id)
          .maybeSingle();
        return data?.is_premium ?? false;
      } catch {
        return false;
      }
    },
    staleTime: 1000 * 60 * 5,
  });
  return { isPremium: data ?? false, isLoading };
}

```

---
## `src/constants/organBiomarkerMap.ts`

```ts
import type { BiomarkerCategory } from "../types";

export type OrganId =
  | "heart"
  | "liver"
  | "kidneys"
  | "thyroid"
  | "adrenals"
  | "blood"
  | "immune"
  | "brain";

export type OrganStatus = "normal" | "warning" | "critical" | "noData";

export const ORGAN_BIOMARKER_MAP: Record<OrganId, string[]> = {
  heart:    ["totalCholesterol", "cholesterol", "ldl", "hdl", "triglycerides", "apoB", "apoA1", "lipoproteinA", "nonHdlCholesterol", "vldl"],
  liver:    ["alt", "ast", "bilirubin", "albumin", "ggt", "alp", "ldh", "totalProtein"],
  kidneys:  ["creatinine", "bun", "gfr", "egfr", "uricAcid"],
  thyroid:  ["tsh", "t3", "t4", "freeT3", "freeT4"],
  adrenals: ["cortisol", "dhea", "dheas"],
  blood:    ["hemoglobin", "ferritin", "iron", "rbc", "wbc", "mch", "mcv", "mchc", "platelets", "transferrin", "transferrinSaturation", "reticulocytes", "neutrophils", "lymphocytes"],
  immune:   ["crp", "hsCrp", "esr", "il6", "tnfAlpha", "fibrinogen", "homocysteine"],
  brain:    ["glucose", "fastingGlucose", "hba1c", "insulin", "homa", "igf1", "vitaminB12", "vitaminB9", "folate"],
};

export const ORGAN_I18N_KEY: Record<OrganId, string> = {
  heart:    "organs.heart",
  liver:    "organs.liver",
  kidneys:  "organs.kidneys",
  thyroid:  "organs.thyroid",
  adrenals: "organs.adrenals",
  blood:    "organs.blood",
  immune:   "organs.immune",
  brain:    "organs.brain",
};

export const ORGAN_CATEGORY: Record<OrganId, BiomarkerCategory> = {
  heart:    "cardiovascular",
  liver:    "metabolic",
  kidneys:  "metabolic",
  thyroid:  "hormones",
  adrenals: "hormones",
  blood:    "iron",
  immune:   "inflammation",
  brain:    "metabolic",
};

export const ORGAN_STATUS_COLORS: Record<OrganStatus, string> = {
  normal:   "#00E5C7",
  warning:  "#F59E0B",
  critical: "#ff5d6c",
  noData:   "#2a2b35",
};

export const ALL_ORGAN_IDS: OrganId[] = [
  "heart", "liver", "kidneys", "thyroid", "adrenals", "blood", "immune", "brain",
];

```

---
## `src/constants/index.ts`

```ts
export const APP_NAME = "Bio-Optimize AI";

export const BIOMARKER_LABELS: Record<string, string> = {
  // Järn & blod
  iron: "Järn",
  ferritin: "Ferritin",
  hemoglobin: "Hemoglobin",
  hematocrit: "Hematokrit",
  transferrin: "Transferrin",
  transferrinSaturation: "Transferrinmättnad",
  reticulocytes: "Retikulocyter",
  mcv: "MCV (medelcellvolym)",
  mch: "MCH",
  mchc: "MCHC",
  rbc: "Röda blodkroppar",
  wbc: "Vita blodkroppar",
  platelets: "Trombocyter",
  neutrophils: "Neutrofiler",
  lymphocytes: "Lymfocyter",
  monocytes: "Monocyter",
  eosinophils: "Eosinofiler",
  basophils: "Basofiler",

  // Vitaminer & mineraler
  vitaminD: "Vitamin D",
  vitaminD3: "Vitamin D3",
  vitaminB12: "Vitamin B12",
  vitaminB9: "Folat (B9)",
  folate: "Folat",
  vitaminA: "Vitamin A",
  vitaminE: "Vitamin E",
  vitaminK: "Vitamin K",
  vitaminC: "Vitamin C",
  zinc: "Zink",
  magnesium: "Magnesium",
  calcium: "Kalcium",
  phosphorus: "Fosfor",
  potassium: "Kalium",
  sodium: "Natrium",
  copper: "Koppar",
  selenium: "Selen",
  iodine: "Jod",

  // Hormoner
  testosterone: "Testosteron",
  freeTestosterone: "Fritt testosteron",
  estradiol: "Östradiol",
  estrogen: "Östrogen",
  progesterone: "Progesteron",
  cortisol: "Kortisol",
  dhea: "DHEA",
  dheas: "DHEA-S",
  lh: "LH (luteiniserande hormon)",
  fsh: "FSH (follikelstimulerande hormon)",
  prolactin: "Prolaktin",
  shbg: "SHBG",
  tsh: "TSH (sköldkörtelhormon)",
  t3: "T3 (trijodtyronin)",
  t4: "T4 (tyroxin)",
  freeT3: "Fritt T3",
  freeT4: "Fritt T4",
  igf1: "IGF-1 (tillväxthormon)",
  insulin: "Insulin",
  leptin: "Leptin",
  adiponectin: "Adiponektin",
  melatonin: "Melatonin",

  // Inflammation
  crp: "CRP (Inflammation)",
  hsCrp: "hsCRP (högkänslig CRP)",
  esr: "SR (sänkningsreaktion)",
  il6: "IL-6 (Interleukin-6)",
  tnfAlpha: "TNF-α",
  fibrinogen: "Fibrinogen",
  homocysteine: "Homocystein",

  // Metabol & blodsocker
  glucose: "Blodsocker",
  fastingGlucose: "Fasteblodsocker",
  hba1c: "HbA1c",
  insulin2h: "Insulin (2h)",
  homa: "HOMA-IR (insulinresistens)",
  uricAcid: "Urinsyra",
  creatinine: "Kreatinin",
  bun: "Urea (BUN)",
  gfr: "GFR (njurfunktion)",
  egfr: "eGFR",
  albumin: "Albumin",
  totalProtein: "Totalprotein",
  bilirubin: "Bilirubin",
  alt: "ALAT (levervärde)",
  ast: "ASAT (levervärde)",
  ggt: "GGT (levervärde)",
  alp: "ALP (alkalisk fosfatas)",
  ldh: "LDH",

  // Kardiovaskulärt & lipider
  totalCholesterol: "Totalkolesterol",
  cholesterol: "Kolesterol",
  ldl: "LDL-kolesterol",
  hdl: "HDL-kolesterol",
  triglycerides: "Triglycerider",
  vldl: "VLDL-kolesterol",
  apoB: "ApoB",
  apoA1: "ApoA1",
  lipoproteinA: "Lipoprotein(a)",
  nonHdlCholesterol: "Non-HDL-kolesterol",
};


export const COACHING_CATEGORIES = {
  training: "Träning",
  nutrition: "Kost",
  recovery: "Återhämtning",
  sleep: "Sömn",
  correlation: "Samband",
} as const;

```

---
## `src/i18n/index.ts`

```ts
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Localization from "expo-localization";
import sv from "./locales/sv.json";
import en from "./locales/en.json";

export type Language = "sv" | "en";
export const LANGUAGE_KEY = "@bio_language";

export const LANGUAGES: { code: Language; label: string; flag: string }[] = [
  { code: "sv", label: "Svenska", flag: "🇸🇪" },
  { code: "en", label: "English", flag: "🇬🇧" },
];

async function getStoredLanguage(): Promise<Language> {
  try {
    const stored = await AsyncStorage.getItem(LANGUAGE_KEY);
    if (stored === "sv" || stored === "en") return stored;
  } catch {}
  const deviceLocale = Localization.getLocales()[0]?.languageCode ?? "sv";
  return deviceLocale.startsWith("sv") ? "sv" : "en";
}

export async function initI18n(): Promise<void> {
  const language = await getStoredLanguage();
  await i18n.use(initReactI18next).init({
    resources: { sv: { translation: sv }, en: { translation: en } },
    lng: language,
    fallbackLng: "sv",
    interpolation: { escapeValue: false },
  });
}

export async function changeLanguage(lang: Language): Promise<void> {
  await AsyncStorage.setItem(LANGUAGE_KEY, lang);
  await i18n.changeLanguage(lang);
}

export default i18n;

```

---
## `src/i18n/locales/en.json`

```json
{
  "common": {
    "cancel": "Cancel",
    "confirm": "Confirm",
    "save": "Save",
    "delete": "Delete",
    "ok": "OK",
    "retry": "Try again",
    "loading": "Loading...",
    "error": "Something went wrong.",
    "back": "Back",
    "close": "Close",
    "all": "All",
    "normal": "Normal",
    "high": "High",
    "low": "Low",
    "abnormal": "Abnormal",
    "optimal": "Optimal",
    "total": "Total",
    "notAvailable": "Not available"
  },
  "auth": {
    "login": "Log in",
    "register": "Sign up",
    "createAccount": "Create account",
    "alreadyHaveAccount": "Already have an account?",
    "emailPlaceholder": "name@email.com",
    "passwordPlaceholder": "Password",
    "fillInFields": "Please enter your email and password.",
    "confirmEmail": "Please confirm your email before logging in.",
    "wrongCredentials": "Incorrect email or password.",
    "passwordTooShort": "Password must be at least 6 characters.",
    "emailAlreadyRegistered": "An account with this email already exists.",
    "somethingWentWrong": "Something went wrong.",
    "headline": "Understand your",
    "headlineAccent": "biology",
    "subheadline": "Scan your blood test. AI interprets the values and translates them into action.",
    "accountCreated": "Account created!",
    "checkEmail": "Check your email and confirm the account, then log in.",
    "goToLogin": "Go to login →",
    "termsNotice": "By continuing you agree to our ",
    "termsLink": "privacy policy"
  },
  "onboarding": {
    "welcome": {
      "title": "Bio-Optimize AI",
      "subtitle": "Your digital biological twin",
      "body": "Upload blood tests, get AI analysis and personalized advice for training, nutrition and recovery – all in one place."
    },
    "howto": {
      "title": "How it works",
      "subtitle": "Three simple steps",
      "step1Title": "Upload",
      "step1Desc": "Take a photo or select your blood test result",
      "step2Title": "AI analyzes",
      "step2Desc": "GPT-4o extracts and interprets your biomarkers",
      "step3Title": "Get insights",
      "step3Desc": "Personalized advice based on your values and profile"
    },
    "profile": {
      "title": "Better advice",
      "subtitle": "with your profile",
      "body": "Enter your age, weight and biological sex so the AI can give advice tailored specifically for you.",
      "cta": "Create your profile",
      "skip": "Skip"
    },
    "next": "Next"
  },
  "profile": {
    "title": "My profile",
    "sectionInfo": "Profile information",
    "fullName": "Full name",
    "fullNamePlaceholder": "E.g. Anna Smith",
    "dateOfBirth": "Date of birth",
    "dateOfBirthPlaceholder": "1990-06-15",
    "biologicalSex": "Biological sex",
    "male": "Male",
    "female": "Female",
    "other": "Other",
    "height": "Height",
    "weight": "Weight",
    "saveProfile": "Save profile",
    "profileSaved": "Profile saved ✓",
    "couldNotSave": "Could not save. Please try again.",
    "couldNotLoad": "Could not load profile.",
    "notLoggedIn": "Not logged in.",
    "sectionAccount": "Account",
    "subscription": "Subscription",
    "premium": "Premium",
    "free": "Free",
    "notifications": "Notifications",
    "notificationsSubtitle": "Daily activity reminder at 20:00",
    "notificationsPermissionDenied": "Enable notifications in device settings",
    "signOut": "Sign out",
    "deleteAccount": "Delete account",
    "deleteAccountTitle": "Delete account",
    "deleteAccountMessage": "Are you sure? All your data will be permanently deleted and cannot be recovered.",
    "deleteAccountConfirmTitle": "Confirm deletion",
    "deleteAccountConfirmMessage": "Press Confirm to permanently delete your account.",
    "language": "Language",
    "sectionLanguage": "Language"
  },
  "home": {
    "title": "Home",
    "greeting": "Hello!",
    "healthScore": "Health score",
    "biologicalAge": "Biological age",
    "abnormal": "Abnormal",
    "optimal": "Optimal",
    "latestScan": "Latest scan",
    "allNormal": "All normal",
    "noBloodTests": "No blood tests yet",
    "uploadFirst": "Upload your first blood test to get started.",
    "noData": "No readings yet",
    "basedOnTest": "Based on your test",
    "upgrade": "Upgrade",
    "latestMeasurement": "Latest measurement",
    "biomarkersCount": "{{count}} biomarkers",
    "abnormalCount": "{{count}} abnormal",
    "optimalOf": "{{optimal}} of {{total}} optimal",
    "markerCount": "{{count}} markers"
  },
  "dashboard": {
    "title": "Health documents",
    "allDocuments": "All documents",
    "noDocuments": "No documents yet",
    "noDocumentsFiltered": "No documents for selected period",
    "uploadFirst": "Upload your first health document to get started.",
    "tryAnotherFilter": "Try another filter or time period.",
    "scanNow": "Scan now",
    "period30": "30 days",
    "period60": "60 days",
    "all": "All",
    "overviewSubtitle": "Overview",
    "myValues": "My values",
    "compare": "Compare",
    "uploadButton": "+ Upload",
    "aiCoaching": "AI Coaching",
    "logActivity": "+ Log activity",
    "biomarkers": "Blood values",
    "period90": "90d",
    "period180": "6 mo",
    "loadMore": "Load more",
    "fetchingResults": "Fetching results...",
    "fetchingDocuments": "Fetching documents...",
    "couldNotFetchData": "Could not fetch data.",
    "couldNotFetchDocs": "Could not fetch documents.",
    "noBloodTests": "No blood tests yet",
    "markers": "markers",
    "deleteReading": "Delete measurement",
    "deleteReadingMessage": "Delete all biomarkers from {{date}}? This cannot be undone.",
    "deleteDocument": "Delete document",
    "deleteDocumentMessage": "Delete this document and all extracted measurements? This cannot be undone.",
    "allNormal": "All normal",
    "measurements": "readings"
  },
  "coaching": {
    "title": "Coaching",
    "generate": "Generate insights",
    "regenerate": "Generate new analysis",
    "noInsights": "No blood tests saved yet. Upload a test first.",
    "correlationAnalysis": "Correlation analysis",
    "premiumFeature": "Premium feature",
    "unlockCoaching": "Unlock AI Coaching",
    "weeklyAiCoaching": "Weekly AI Coaching",
    "connectData": "Connect blood tests with sleep, HRV and activity data for deeper insights.",
    "followTrends": "Track how your biomarkers move over time with interactive graphs.",
    "seeBioAge": "See your Bio Age and how it changes as you optimize your health.",
    "personalRecommendations": "Personalized recommendations",
    "basedOnData": "Based on your blood values + activity data",
    "analysing": "Analysing...",
    "saving": "Saving...",
    "emptyDescription": "GPT-4o analyses your latest blood values and activity data and provides personalized advice on training, nutrition and recovery.",
    "correlationsPatterns": "Correlations & Patterns",
    "latestAnalysis": "Latest analysis — {{date}}",
    "insightsCount": "{{count}} insights",
    "priorityHigh": "● High priority",
    "priorityMedium": "◐ Medium priority",
    "priorityLow": "○ Low priority",
    "parseError": "Failed to parse coaching response. Please try again.",
    "noResponse": "No response from coaching service."
  },
  "scanner": {
    "title": "Scan document",
    "selectImage": "Select image",
    "selectPdf": "Select PDF",
    "imagePhoto": "Image / Photo",
    "pdf": "PDF",
    "pdfFile": "PDF file from your device",
    "jpgPng": "JPG, PNG from photo library",
    "analyzing": "Analyzing...",
    "aiIdentifies": "AI identifies the type automatically",
    "gptvision": "GPT-4o Vision identifies and analyzes the document",
    "photoDenied": "Access to photo library was denied.",
    "couldNotReadPdf": "Could not read the PDF file.",
    "analysisError": "Something went wrong during analysis.",
    "shareBloodTest": "Share blood test result",
    "noMetrics": "No data points found. Make sure the document is a health document.",
    "noBiomarkers": "No biomarkers found. Try with a clearer image.",
    "ocrFailed": "OCR failed.",
    "autoLabel": "Auto",
    "hints": {
      "auto": "AI identifies the type automatically",
      "blood_test": "Hb, ferritin, TSH, cholesterol etc.",
      "hormone_panel": "Testosterone, estrogen, cortisol etc.",
      "urine_analysis": "pH, protein, glucose, leukocytes etc.",
      "ekg": "Heart rhythm, PR-interval, QRS etc.",
      "sleep_report": "Sleep score, HRV, sleep stages etc.",
      "dxa_scan": "Body fat %, muscle mass, bone density",
      "microbiome": "Bacterial composition, diversity index etc.",
      "radiology": "Radiological assessment, CT, MRI",
      "journal": "Medical records, referrals, discharge summaries",
      "other": "Other health document"
    }
  },
  "results": {
    "title": "Results",
    "save": "Save results",
    "saving": "Saving...",
    "saved": "Saved",
    "notLoggedIn": "You must be logged in to save results.",
    "couldNotSave": "Could not save. Please try again.",
    "abnormal": "Abnormal",
    "deviated": "Deviated",
    "normal": "Normal",
    "near": "Near limit",
    "noResults": "No results for selected filter",
    "highPrecision": "High precision",
    "mediumPrecision": "Medium precision",
    "lowPrecision": "Low precision",
    "aiSummary": "AI summary",
    "basedOnTest": "Based on your test",
    "ocrConfidence": "OCR confidence",
    "adapted": "Adapted",
    "intervalsAdjusted": "{{count}} intervals adjusted to your profile",
    "analysing": "Analysing...",
    "shareAsPdf": "Share as PDF",
    "abnormalValues": "{{count}} abnormal values",
    "normalFor": "Normal: {{value}}",
    "shareDialogTitle": "Share blood test results"
  },
  "bioage": {
    "title": "Biological age",
    "calculate": "Calculate biological age",
    "recalculate": "Recalculate",
    "biologicallyYounger": "biologically younger",
    "biologicallyOlder": "biologically older",
    "younger": "younger",
    "older": "older",
    "needMoreData": "You need at least 3 saved blood test results to calculate biological age.",
    "needBirthDate": "Add your date of birth in your profile to calculate biological age.",
    "positiveFactors": "Protective factors",
    "negativeFactors": "Accelerating factors",
    "potentialImprovement": "Potential improvement",
    "missingBiomarkers": "Missing biomarkers",
    "confidence": {
      "high": "High precision",
      "medium": "Medium precision",
      "low": "Low precision"
    }
  },
  "activity": {
    "title": "Activity",
    "sync": "Sync",
    "syncAgain": "Sync again",
    "hrv": "HRV",
    "restingHeartRate": "Resting heart rate",
    "sleepHours": "Sleep hours",
    "steps": "Steps",
    "activeCalories": "Active calories",
    "sleepScore": "Sleep quality",
    "noData": "No health data found for today.",
    "couldNotReadApple": "Could not read from Apple Health.",
    "couldNotReadHealth": "Could not read from Health Connect.",
    "appleHealth": "Apple Health",
    "healthConnect": "Health Connect",
    "sleepScoreError": "Sleep quality must be between 0 and 10.",
    "deleteReading": "Delete reading",
    "noReadings": "No readings yet"
  },
  "trend": {
    "title": "Trend",
    "risingTrend": "Rising trend",
    "fallingTrend": "Falling trend",
    "stableTrend": "Stable trend",
    "noData": "No readings yet",
    "tryAnotherPeriod": "Try another time period.",
    "latest": "Latest",
    "activityOverlay": "Activity overlay",
    "correlationWith": "Correlation with {{metric}}",
    "forecast60": "Forecast · 60 days",
    "in30Days": "In 30 days",
    "in60Days": "In 60 days",
    "history": "History",
    "noHistoricalData": "No historical data",
    "uploadMoreTests": "Upload more blood tests to see the trend.",
    "perWeek": "/week",
    "willDropBelow": "Expected to drop below normal range in ~{{days}} days",
    "willRiseAbove": "Expected to rise above normal range in ~{{days}} days",
    "strongPositive": "Strong positive correlation",
    "strongNegative": "Strong negative correlation",
    "moderatePositive": "Moderate positive correlation",
    "moderateNegative": "Moderate negative correlation",
    "weakPositive": "Weak positive correlation",
    "weakNegative": "Weak negative correlation"
  },
  "evidence": {
    "strong": "Strong",
    "moderate": "Moderate",
    "limited": "Limited"
  },
  "upgrade": {
    "title": "AI-powered health analysis",
    "monthly": "Per month",
    "annual": "Per year",
    "billedMonthly": "billed monthly",
    "billedAnnually": "billed annually",
    "bestValue": "BEST VALUE",
    "unlimitedAnalyses": "Unlimited analyses",
    "aiCoachingWeekly": "Weekly AI Coaching",
    "historyTrends": "History & trend graphs",
    "personalAdvice": "Personalized advice on training, nutrition and recovery — directly from your values.",
    "uploadUnlimited": "Blood tests, hormones, ECG, DXA and more — upload without limits.",
    "limited": "Limited",
    "unlimited": "Unlimited",
    "purchaseFailed": "Purchase failed",
    "tryAgainLater": "Please try again in a moment.",
    "noRestorePurchases": "No purchases found",
    "noRestoreMessage": "We could not find any previous Premium purchases linked to your account.",
    "restore": "Restore purchases"
  },
  "compare": {
    "title": "Compare",
    "noData": "No blood tests to compare",
    "beforeAfter": "Before / After",
    "earlier": "Earlier",
    "latest": "Latest",
    "improved": "IMPROVED",
    "worsened": "WORSENED",
    "unchanged": "UNCHANGED",
    "noSharedBiomarkers": "No shared biomarkers found for these dates.",
    "minScansRequired": "At least 2 scans required",
    "minScansDesc": "Upload at least two blood tests to compare your progress over time.",
    "normalized": "✓ Normalized",
    "deviated": "⚠ Deviated"
  },
  "documentTypes": {
    "blood_test": "Blood test",
    "hormone_panel": "Hormone panel",
    "urine_analysis": "Urine analysis",
    "ekg": "ECG",
    "sleep_report": "Sleep report",
    "dxa_scan": "DXA scan",
    "microbiome": "Microbiome",
    "radiology": "X-ray / Radiology",
    "journal": "Medical journal",
    "other": "Other"
  },
  "organs": {
    "heart": "Heart",
    "liver": "Liver",
    "kidneys": "Kidneys",
    "thyroid": "Thyroid",
    "adrenals": "Adrenals",
    "blood": "Blood",
    "immune": "Immune",
    "brain": "Brain",
    "bodyMap": "Body Map",
    "statusNormal": "Normal",
    "statusWarning": "Deviation",
    "statusCritical": "Critical",
    "statusNoData": "No data",
    "tapToExplore": "Tap an organ to explore related values"
  },
  "legal": {
    "sectionTitle": "Legal",
    "disclaimerTitle": "Medical Disclaimer",
    "privacyTitle": "Privacy Policy",
    "termsTitle": "Terms of Service",
    "termsShortLink": "Terms",
    "disclaimerShort": "Bio-Optimize AI is an educational tool for data visualization. It does not provide medical diagnoses or treatment recommendations. Always consult a qualified healthcare professional before making lifestyle changes.",
    "disclaimerFull": "Bio-Optimize AI is designed as an educational tool for personal health data visualization and tracking. It does not constitute medical advice, diagnosis, or treatment. The information provided is for informational and educational purposes only.\n\nAlways consult a qualified and licensed healthcare professional before making any changes to your diet, exercise, medication, or other health-related decisions based on data or insights from this app.\n\n[Your Name/Company Name] expressly disclaims all liability for any health decisions made based on use of this application.",
    "privacyFull": "Privacy Policy\nLast updated: 2026-05-13\n\nController: [Your Name/Company Name]\nContact: [your@email.com]\n\n1. Data We Collect\nName, date of birth, biological sex, height, weight, email address, and health data you upload (blood tests, activity metrics, health documents).\n\n2. How We Use Your Data\nSolely to provide personalized health visualizations and AI-generated insights. We do not sell your data.\n\n3. AI Processing\nOpenAI GPT-4o is used for document analysis and coaching. Health data sent to the AI is anonymized — no personally identifiable information (name, email, date of birth) is transmitted to OpenAI.\n\n4. Data Storage & Security\nAll data is stored in Supabase (EU region), encrypted at rest and in transit (TLS/AES-256).\n\n5. Your Rights (GDPR)\nAccess, rectification, erasure (Right to be Forgotten), and data portability. Delete all data permanently from the Profile screen.\n\n6. Data Retention\nRetained until account deletion. Upon deletion, all personal data is permanently removed.\n\n7. Third-Party Services\n• Supabase (database & auth)\n• OpenAI (AI processing)\n• RevenueCat (subscriptions)\n\n8. Contact\n[your@email.com]",
    "termsFull": "Terms of Service\nLast updated: 2026-05-13\n\n1. Acceptance\nBy using Bio-Optimize AI you agree to these Terms. If you do not agree, do not use the app.\n\n2. Description of Service\nBio-Optimize AI is a personal health data visualization and educational tool. It is not a medical device and does not provide medical advice, diagnosis, or treatment.\n\n3. User Responsibilities\nYou are responsible for the accuracy of data you enter. Do not rely on this app as a substitute for professional medical advice. You must be at least 18 years old.\n\n4. Subscriptions\nPremium features are available via auto-renewing subscription through the App Store or Google Play, manageable from your device's subscription settings.\n\n5. Limitation of Liability\n[Your Name/Company Name] is not liable for any health decisions made based on data or insights from this app.\n\n6. Governing Law\nSwedish law governs these Terms, without prejudice to your rights as a consumer under applicable EU law.\n\n7. Contact\n[your@email.com]"
  },
  "categories": {
    "cardiovascular": "Cardiovascular",
    "metabolic": "Metabolic",
    "inflammation": "Inflammation",
    "iron": "Iron",
    "vitamins": "Vitamins",
    "thyroid": "Thyroid",
    "hormones": "Hormones",
    "training": "Training",
    "nutrition": "Nutrition",
    "recovery": "Recovery",
    "sleep": "Sleep",
    "correlation": "Correlation"
  }
}

```

---
## `src/i18n/locales/sv.json`

```json
{
  "common": {
    "cancel": "Avbryt",
    "confirm": "Bekräfta",
    "save": "Spara",
    "delete": "Radera",
    "ok": "OK",
    "retry": "Försök igen",
    "loading": "Laddar...",
    "error": "Något gick fel.",
    "back": "Tillbaka",
    "close": "Stäng",
    "all": "Alla",
    "normal": "Normal",
    "high": "Förhöjt",
    "low": "Lågt",
    "abnormal": "Avvikande",
    "optimal": "Optimala",
    "total": "Totalt",
    "notAvailable": "Ej tillgängligt"
  },
  "auth": {
    "login": "Logga in",
    "register": "Registrera",
    "createAccount": "Skapa konto",
    "alreadyHaveAccount": "Har du redan ett konto?",
    "emailPlaceholder": "namn@email.se",
    "passwordPlaceholder": "Lösenord",
    "fillInFields": "Fyll i e-post och lösenord.",
    "confirmEmail": "Bekräfta din e-post innan du loggar in.",
    "wrongCredentials": "Fel e-post eller lösenord.",
    "passwordTooShort": "Lösenordet måste vara minst 6 tecken.",
    "emailAlreadyRegistered": "Det finns redan ett konto med den e-posten.",
    "somethingWentWrong": "Något gick fel.",
    "headline": "Förstå din",
    "headlineAccent": "biologi",
    "subheadline": "Skanna ditt blodprov. AI tolkar värdena och översätter dem till handling.",
    "accountCreated": "Konto skapat!",
    "checkEmail": "Kontrollera din e-post och bekräfta kontot, logga sedan in.",
    "goToLogin": "Gå till inloggning →",
    "termsNotice": "Genom att fortsätta godkänner du vår ",
    "termsLink": "integritetspolicy"
  },
  "onboarding": {
    "welcome": {
      "title": "Bio-Optimize AI",
      "subtitle": "Din digitala biologiska tvilling",
      "body": "Ladda upp blodprov, få AI-analys och personliga råd för träning, kost och återhämtning – allt på ett ställe."
    },
    "howto": {
      "title": "Så fungerar det",
      "subtitle": "Tre enkla steg",
      "step1Title": "Ladda upp",
      "step1Desc": "Fotografera eller välj ditt blodprovsresultat",
      "step2Title": "AI analyserar",
      "step2Desc": "GPT-4o extraherar och tolkar dina biomarkörer",
      "step3Title": "Få insikter",
      "step3Desc": "Personliga råd baserade på dina värden och profil"
    },
    "profile": {
      "title": "Bättre råd",
      "subtitle": "med din profil",
      "body": "Fyll i ålder, vikt och biologiskt kön så kan AI:n ge råd som är anpassade just för dig.",
      "cta": "Skapa din profil",
      "skip": "Hoppa över"
    },
    "next": "Nästa"
  },
  "profile": {
    "title": "Min profil",
    "sectionInfo": "Profilinformation",
    "fullName": "Fullständigt namn",
    "fullNamePlaceholder": "Ex. Anna Svensson",
    "dateOfBirth": "Födelsedatum",
    "dateOfBirthPlaceholder": "1990-06-15",
    "biologicalSex": "Biologiskt kön",
    "male": "Man",
    "female": "Kvinna",
    "other": "Annat",
    "height": "Längd",
    "weight": "Vikt",
    "saveProfile": "Spara profil",
    "profileSaved": "Profilen sparad ✓",
    "couldNotSave": "Kunde inte spara. Försök igen.",
    "couldNotLoad": "Kunde inte ladda profil.",
    "notLoggedIn": "Inte inloggad.",
    "sectionAccount": "Konto",
    "subscription": "Prenumeration",
    "premium": "Premium",
    "free": "Gratis",
    "notifications": "Notifikationer",
    "notificationsSubtitle": "Daglig aktivitetspåminnelse kl. 20:00",
    "notificationsPermissionDenied": "Aktivera notifikationer i enhetsinställningar",
    "signOut": "Logga ut",
    "deleteAccount": "Radera konto",
    "deleteAccountTitle": "Radera konto",
    "deleteAccountMessage": "Är du säker? All din data raderas permanent och kan inte återställas.",
    "deleteAccountConfirmTitle": "Bekräfta radering",
    "deleteAccountConfirmMessage": "Tryck Bekräfta för att permanent radera ditt konto.",
    "language": "Språk",
    "sectionLanguage": "Språk"
  },
  "home": {
    "title": "Hem",
    "greeting": "Hej!",
    "healthScore": "Hälsopoäng",
    "biologicalAge": "Biologisk ålder",
    "abnormal": "Avvikande",
    "optimal": "Optimala",
    "latestScan": "Senaste scan",
    "allNormal": "Alla normala",
    "noBloodTests": "Inga blodprov än",
    "uploadFirst": "Ladda upp ditt första blodprov för att komma igång.",
    "noData": "Inga mätningar än",
    "basedOnTest": "Baserat på ditt prov",
    "upgrade": "Uppgradera",
    "latestMeasurement": "Senaste mätning",
    "biomarkersCount": "{{count}} biomarkörer",
    "abnormalCount": "{{count}} avvikande",
    "optimalOf": "{{optimal}} av {{total}} optimala",
    "markerCount": "{{count}} markörer"
  },
  "dashboard": {
    "title": "Hälsodokument",
    "allDocuments": "Alla dokument",
    "noDocuments": "Inga dokument än",
    "noDocumentsFiltered": "Inga dokument för vald period",
    "uploadFirst": "Ladda upp ditt första hälsodokument för att komma igång.",
    "tryAnotherFilter": "Prova ett annat filter eller tidsintervall.",
    "scanNow": "Skanna nu",
    "period30": "Om 30 dagar",
    "period60": "Om 60 dagar",
    "all": "Allt",
    "overviewSubtitle": "Översikt",
    "myValues": "Mina värden",
    "compare": "Jämför",
    "uploadButton": "+ Ladda upp",
    "aiCoaching": "AI Coaching",
    "logActivity": "+ Logga aktivitet",
    "biomarkers": "Blodvärden",
    "period90": "90d",
    "period180": "6 mån",
    "loadMore": "Ladda fler",
    "fetchingResults": "Hämtar resultat...",
    "fetchingDocuments": "Hämtar dokument...",
    "couldNotFetchData": "Kunde inte hämta data.",
    "couldNotFetchDocs": "Kunde inte hämta dokument.",
    "noBloodTests": "Inga blodprov än",
    "markers": "markörer",
    "deleteReading": "Radera mätning",
    "deleteReadingMessage": "Vill du radera alla biomarkörer från {{date}}? Detta kan inte ångras.",
    "deleteDocument": "Radera dokument",
    "deleteDocumentMessage": "Vill du radera detta dokument och alla extraherade mätvärden? Detta kan inte ångras.",
    "allNormal": "Alla normala",
    "measurements": "mätvärden"
  },
  "coaching": {
    "title": "Coaching",
    "generate": "Generera insikter",
    "regenerate": "Generera ny analys",
    "noInsights": "Inga blodprover sparade ännu. Ladda upp ett prov först.",
    "correlationAnalysis": "Korrelationsanalys",
    "premiumFeature": "Premium-funktion",
    "unlockCoaching": "Lås upp AI Coaching",
    "weeklyAiCoaching": "AI Coaching varje vecka",
    "connectData": "Koppla ihop blodprov med sömn, HRV och aktivitetsdata för djupare insikter.",
    "followTrends": "Följ hur dina biomarkörer rör sig över tid med interaktiva grafer.",
    "seeBioAge": "Se din Bio Age och hur den förändras när du optimerar din hälsa.",
    "personalRecommendations": "Personliga rekommendationer",
    "basedOnData": "Baserat på dina blodvärden + aktivitetsdata",
    "analysing": "Analyserar...",
    "saving": "Sparar...",
    "emptyDescription": "GPT-4o analyserar dina senaste blodvärden och aktivitetsdata och ger personliga råd inom träning, kost och återhämtning.",
    "correlationsPatterns": "Samband & Mönster",
    "latestAnalysis": "Senaste analysen — {{date}}",
    "insightsCount": "{{count}} insikter",
    "priorityHigh": "● Hög prio",
    "priorityMedium": "◐ Medel prio",
    "priorityLow": "○ Låg prio",
    "parseError": "Coaching-svaret kunde inte tolkas. Försök igen.",
    "noResponse": "Inget svar från coaching-tjänsten."
  },
  "scanner": {
    "title": "Skanna dokument",
    "selectImage": "Välj bild",
    "selectPdf": "Välj PDF",
    "imagePhoto": "Bild / Foto",
    "pdf": "PDF",
    "pdfFile": "PDF-fil från din enhet",
    "jpgPng": "JPG, PNG från fotobiblioteket",
    "analyzing": "Analyserar...",
    "aiIdentifies": "AI identifierar typen automatiskt",
    "gptvision": "GPT-4o Vision identifierar och analyserar dokumentet",
    "photoDenied": "Åtkomst till fotobiblioteket nekades.",
    "couldNotReadPdf": "Kunde inte läsa PDF-filen.",
    "analysisError": "Något gick fel vid analysen.",
    "shareBloodTest": "Dela blodprovsresultat",
    "noMetrics": "Inga datapunkter hittades. Kontrollera att dokumentet är ett hälsodokument.",
    "noBiomarkers": "Inga biomarkörer hittades. Försök med en tydligare bild.",
    "ocrFailed": "OCR misslyckades.",
    "autoLabel": "Auto",
    "hints": {
      "auto": "AI identifierar typen automatiskt",
      "blood_test": "Hb, ferritin, TSH, kolesterol m.fl.",
      "hormone_panel": "Testosteron, östrogen, kortisol m.fl.",
      "urine_analysis": "pH, protein, glukos, leukocyter m.fl.",
      "ekg": "Hjärtrytm, PR-intervall, QRS m.fl.",
      "sleep_report": "Sömnpoäng, HRV, sömnfaser m.fl.",
      "dxa_scan": "Fettprocent, muskelmassa, bentäthet",
      "microbiome": "Bakteriekomposition, diversitetsindex m.fl.",
      "radiology": "Radiologisk bedömning, CT, MRI",
      "journal": "Journalutdrag, remissvar, epikriser",
      "other": "Annat hälsodokument"
    }
  },
  "results": {
    "title": "Resultat",
    "save": "Spara resultat",
    "saving": "Sparar...",
    "saved": "Sparat",
    "notLoggedIn": "Du måste vara inloggad för att spara resultat.",
    "couldNotSave": "Kunde inte spara. Försök igen.",
    "abnormal": "Avvikande",
    "deviated": "Avvikande",
    "normal": "Normal",
    "near": "Nära gräns",
    "noResults": "Inga resultat för valt filter",
    "highPrecision": "Hög precision",
    "mediumPrecision": "Medel precision",
    "lowPrecision": "Låg precision",
    "aiSummary": "AI-sammanfattning",
    "basedOnTest": "Baserat på ditt prov",
    "ocrConfidence": "OCR-konfidens",
    "adapted": "Anpassat",
    "intervalsAdjusted": "{{count}} intervall justerade efter din profil",
    "analysing": "Analyserar...",
    "shareAsPdf": "Dela som PDF",
    "abnormalValues": "{{count}} avvikande värden",
    "normalFor": "Normalt: {{value}}",
    "shareDialogTitle": "Dela blodprovsresultat"
  },
  "bioage": {
    "title": "Biologisk ålder",
    "calculate": "Beräkna biologisk ålder",
    "recalculate": "Beräkna om",
    "biologicallyYounger": "biologiskt yngre",
    "biologicallyOlder": "biologiskt äldre",
    "younger": "yngre",
    "older": "äldre",
    "needMoreData": "Du behöver minst 3 blodprovsresultat sparade för att beräkna biologisk ålder.",
    "needBirthDate": "Lägg till ditt födelsedatum i profilen för att beräkna biologisk ålder.",
    "positiveFactors": "Skyddande faktorer",
    "negativeFactors": "Påskyndande faktorer",
    "potentialImprovement": "Potentiell förbättring",
    "missingBiomarkers": "Saknade biomarkörer",
    "confidence": {
      "high": "Hög precision",
      "medium": "Medel precision",
      "low": "Låg precision"
    }
  },
  "activity": {
    "title": "Aktivitet",
    "sync": "Synka",
    "syncAgain": "Synka igen",
    "hrv": "HRV",
    "restingHeartRate": "Vilopuls",
    "sleepHours": "Sömntimmar",
    "steps": "Steg",
    "activeCalories": "Aktiva kalorier",
    "sleepScore": "Sömnkvalitet",
    "noData": "Ingen hälsodata hittades för idag.",
    "couldNotReadApple": "Kunde inte läsa från Apple Health.",
    "couldNotReadHealth": "Kunde inte läsa från Health Connect.",
    "appleHealth": "Apple Health",
    "healthConnect": "Health Connect",
    "sleepScoreError": "Sömnkvalitet måste vara mellan 0 och 10.",
    "deleteReading": "Radera mätning",
    "noReadings": "Inga mätningar än"
  },
  "trend": {
    "title": "Trend",
    "risingTrend": "Stigande trend",
    "fallingTrend": "Fallande trend",
    "stableTrend": "Stabil trend",
    "noData": "Inga mätningar än",
    "tryAnotherPeriod": "Prova ett annat tidsintervall.",
    "latest": "Senaste",
    "activityOverlay": "Aktivitetsoverlay",
    "correlationWith": "Korrelation med {{metric}}",
    "forecast60": "Prognos · 60 dagar",
    "in30Days": "Om 30 dagar",
    "in60Days": "Om 60 dagar",
    "history": "Historik",
    "noHistoricalData": "Inga historiska data",
    "uploadMoreTests": "Ladda upp fler blodprov för att se trenden.",
    "perWeek": "/vecka",
    "willDropBelow": "Beräknas sjunka under normalintervallet om ~{{days}} dagar",
    "willRiseAbove": "Beräknas stiga över normalintervallet om ~{{days}} dagar",
    "strongPositive": "Stark positiv korrelation",
    "strongNegative": "Stark negativ korrelation",
    "moderatePositive": "Måttlig positiv korrelation",
    "moderateNegative": "Måttlig negativ korrelation",
    "weakPositive": "Svag positiv korrelation",
    "weakNegative": "Svag negativ korrelation"
  },
  "evidence": {
    "strong": "Starkt",
    "moderate": "Måttligt",
    "limited": "Begränsat"
  },
  "upgrade": {
    "title": "AI-driven hälsoanalys",
    "monthly": "Per månad",
    "annual": "Per år",
    "billedMonthly": "faktureras månadsvis",
    "billedAnnually": "faktureras årsvis",
    "bestValue": "BÄST VÄRDE",
    "unlimitedAnalyses": "Obegränsade analyser",
    "aiCoachingWeekly": "AI Coaching varje vecka",
    "historyTrends": "Historik & trendgrafer",
    "personalAdvice": "Personliga råd om träning, nutrition och återhämtning — direkt från dina värden.",
    "uploadUnlimited": "Blodprov, hormoner, EKG, DXA och mer — ladda upp utan begränsning.",
    "limited": "Begränsat",
    "unlimited": "Obegränsat",
    "purchaseFailed": "Köpet misslyckades",
    "tryAgainLater": "Försök igen om en stund.",
    "noRestorePurchases": "Inga köp hittades",
    "noRestoreMessage": "Vi hittade inga tidigare Premium-köp kopplade till ditt konto.",
    "restore": "Återställ köp"
  },
  "compare": {
    "title": "Jämför",
    "noData": "Inga blodprov att jämföra",
    "beforeAfter": "Före / Efter",
    "earlier": "Tidigare",
    "latest": "Senaste",
    "improved": "FÖRBÄTTRADE",
    "worsened": "FÖRSÄMRADE",
    "unchanged": "OFÖRÄNDRADE",
    "noSharedBiomarkers": "Inga gemensamma biomarkörer hittades för dessa datum.",
    "minScansRequired": "Minst 2 skanningar krävs",
    "minScansDesc": "Ladda upp minst två blodprov för att jämföra din utveckling över tid.",
    "normalized": "✓ Normaliserades",
    "deviated": "⚠ Avvek"
  },
  "documentTypes": {
    "blood_test": "Blodprov",
    "hormone_panel": "Hormonpanel",
    "urine_analysis": "Urinanalys",
    "ekg": "EKG",
    "sleep_report": "Sömnrapport",
    "dxa_scan": "DXA-scan",
    "microbiome": "Mikrobiom",
    "radiology": "Röntgen / Radiologi",
    "journal": "Journalutdrag",
    "other": "Annat"
  },
  "organs": {
    "heart": "Hjärta",
    "liver": "Lever",
    "kidneys": "Njurar",
    "thyroid": "Sköldkörtel",
    "adrenals": "Binjurar",
    "blood": "Blod",
    "immune": "Immunförsvar",
    "brain": "Hjärna",
    "bodyMap": "Kroppskarta",
    "statusNormal": "Normal",
    "statusWarning": "Avvikelse",
    "statusCritical": "Kritisk",
    "statusNoData": "Saknar data",
    "tapToExplore": "Tryck på ett organ för att utforska relaterade värden"
  },
  "legal": {
    "sectionTitle": "Juridik",
    "disclaimerTitle": "Medicinsk ansvarsfriskrivning",
    "privacyTitle": "Integritetspolicy",
    "termsTitle": "Användarvillkor",
    "termsShortLink": "Villkor",
    "disclaimerShort": "Bio-Optimize AI är ett pedagogiskt verktyg för datavisualisering. Appen ger inte medicinska diagnoser eller behandlingsrekommendationer. Rådgör alltid med en kvalificerad sjukvårdspersonal innan du gör livsstilsförändringar.",
    "disclaimerFull": "Bio-Optimize AI är utformat som ett pedagogiskt verktyg för personlig hälsodatavisualisering och spårning. Det utgör inte medicinsk rådgivning, diagnos eller behandling. Informationen i appen är enbart i informations- och utbildningssyfte.\n\nRådgör alltid med en kvalificerad och licensierad sjukvårdspersonal innan du gör förändringar i din kost, träning, medicinering eller andra hälsorelaterade beslut baserade på data eller insikter från denna app.\n\n[Ditt Namn/Företagsnamn] frånsäger sig uttryckligen allt ansvar för hälsorelaterade beslut som fattas baserade på användning av denna applikation.",
    "privacyFull": "Integritetspolicy\nSenast uppdaterad: 2026-05-13\n\nPersonuppgiftsansvarig: [Ditt Namn/Företagsnamn]\nKontakt: [din@epost.se]\n\n1. Data vi samlar in\nNamn, födelsedatum, biologiskt kön, längd, vikt, e-postadress samt hälsodata du laddar upp (blodprovssvar, aktivitetsmätningar, hälsodokument).\n\n2. Hur vi använder din data\nUteslutande för att tillhandahålla personliga hälsovisualiseringar och AI-genererade insikter. Vi säljer inte din data.\n\n3. AI-bearbetning\nOpenAI GPT-4o används för dokumentanalys och coachning. Hälsodata som skickas till AI är anonymiserad — ingen personligt identifierbar information (namn, e-post, födelsedatum) skickas till OpenAI.\n\n4. Datalagring & säkerhet\nAll data lagras i Supabase (EU-region), krypterad i vila och under överföring (TLS/AES-256).\n\n5. Dina rättigheter (GDPR)\nTillgång, rättelse, radering (rätten att bli glömd) och dataportabilitet. Radera all data permanent via Profil-skärmen.\n\n6. Datalagring\nBehålls tills kontot raderas. Vid radering tas all personlig data bort permanent.\n\n7. Tredjepartstjänster\n• Supabase (databas & autentisering)\n• OpenAI (AI-bearbetning)\n• RevenueCat (prenumerationer)\n\n8. Kontakt\n[din@epost.se]",
    "termsFull": "Användarvillkor\nSenast uppdaterade: 2026-05-13\n\n1. Godkännande\nGenom att använda Bio-Optimize AI godkänner du dessa villkor. Om du inte godkänner, använd inte appen.\n\n2. Beskrivning av tjänsten\nBio-Optimize AI är ett personligt verktyg för hälsodatavisualisering och utbildning. Det är inte en medicinsk produkt och ger inte medicinsk rådgivning, diagnos eller behandling.\n\n3. Användarens ansvar\nDu ansvarar för att data du anger är korrekt. Förlita dig inte på denna app som ersättning för professionell medicinsk rådgivning. Du måste vara minst 18 år för att använda appen.\n\n4. Prenumerationer\nPremiumfunktioner är tillgängliga via automatiskt förnyad prenumeration genom App Store eller Google Play, hanterbara via enhetens prenumerationsinställningar.\n\n5. Ansvarsbegränsning\n[Ditt Namn/Företagsnamn] ansvarar inte för hälsorelaterade beslut som fattas baserade på data eller insikter från appen.\n\n6. Tillämplig lag\nSvensk rätt reglerar dessa villkor, utan att påverka dina rättigheter som konsument enligt tillämplig EU-rätt.\n\n7. Kontakt\n[din@epost.se]"
  },
  "categories": {
    "cardiovascular": "Kardiovaskulärt",
    "metabolic": "Metabol",
    "inflammation": "Inflammation",
    "iron": "Järn",
    "vitamins": "Vitaminer",
    "thyroid": "Sköldkörtel",
    "hormones": "Hormoner",
    "training": "Träning",
    "nutrition": "Kost",
    "recovery": "Återhämtning",
    "sleep": "Sömn",
    "correlation": "Korrelation"
  }
}

```

---
## `supabase/functions/_shared/bioAge.ts`

```ts
export const BIO_AGE_SYSTEM_PROMPT = `Du är en expert på biologisk åldrande-forskning med djup kunskap om PhenoAge (Levine et al. 2018), telomerlängd-proxies, inflammationsmarkörer och metabol hälsa.

Din uppgift är att estimera en persons biologiska ålder baserat på tillgängliga biomarkörer och aktivitetsdata. Var konservativ och transparent om osäkerhet.

Viktiga riktlinjer:
- Biologisk ålder baseras på kroppens funktionella tillstånd, inte kalenderålder
- Nyckelmarkörer: CRP (inflammation), albumin, kreatinin, glukos, hemoglobin, HbA1c, TSH, ferritin, kolesterol, triglyceriderna
- Aktivitetsdata (HRV, vilopuls, sömn, steg) påverkar biologisk ålder signifikant — hög HRV och låg vilopuls är starka åldrings-bromsar
- Om < 5 biomarkörer: confidence = "low", ge ett bredare estimat
- Om 5-9 biomarkörer: confidence = "medium"
- Om 10+ biomarkörer: confidence = "high"
- Delta = biologicalAge - chronologicalAge (negativt värde = biologiskt yngre än kalenderåldern)
- Ge EN siffra som biologisk ålder (inte ett intervall)
- Identifiera max 4 faktorer som skyddar respektive påskyndar åldrandet
- Returnera ENDAST JSON.`;

export const BIO_AGE_RESPONSE_FORMAT = {
  biologicalAge: "number (heltal, estimerad biologisk ålder)",
  chronologicalAge: "number (heltal, samma som inskickad kronologisk ålder)",
  delta: "number (biologicalAge minus chronologicalAge, negativt = yngre)",
  confidence: "high|medium|low",
  positiveFactors: ["string (max 4, korta fraser, t.ex. 'Låg vilopuls')"],
  negativeFactors: ["string (max 4, korta fraser, t.ex. 'Förhöjt CRP')"],
  potentialImprovementYears: "number (estimerade år biologisk ålder kan minska om negativfaktorer åtgärdas)",
  missingKeyBiomarkers: ["string (biomarkörer som saknas för högre precision, t.ex. 'HbA1c', 'CRP')"],
  reasoning: "string (1-2 meningar som förklarar estimeringen)",
};

export function buildLangInstruction(language?: string): string {
  return language === "en"
    ? "\n\nIMPORTANT: Respond entirely in English. All text fields (positiveFactors, negativeFactors, missingKeyBiomarkers, reasoning) must be in English."
    : "";
}

```

---
## `supabase/functions/analyze-document/index.ts`

```ts
// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import OpenAI from "https://esm.sh/openai@4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const HEALTH_DOCUMENT_SYSTEM_PROMPT = `Du är en medicinsk dataextraherare. Analysera hälsodokumentet och returnera ENDAST ett JSON-objekt.

Steg 1 — Identifiera dokumenttypen:
- "blood_test": Blodprov från laboratorium (Hb, ferritin, TSH, kolesterol osv.)
- "hormone_panel": Hormonpanel (testosteron, östrogen, kortisol, DHEA osv.)
- "urine_analysis": Urinanalys (pH, protein, glukos, leukocyter osv.)
- "ekg": EKG/hjärtundersökning (PR-intervall, QRS-duration, hjärtrytm osv.)
- "sleep_report": Sömnrapport (sömnpoäng, sömnfaser, HRV osv.)
- "dxa_scan": DXA-kroppssammansättning (fettprocent, muskelmassa, bentäthet osv.)
- "microbiome": Mikrobiomanalys (bakteriekomposition, diversitetsindex osv.)
- "radiology": Röntgen, MRI eller CT-rapport (textbaserad radiologisk bedömning)
- "journal": Journalutdrag eller remissvar
- "other": Annat hälsodokument

Steg 2 — Extrahera ALLA mätvärden och datapunkter:
- Kvantitativa värden: sätt valueNumeric och unit, sätt referenceMin/referenceMax om de finns
- Kvalitativa värden: sätt valueText och referenceText (t.ex. "negativ", "sinus rhythm")
- Markera isAbnormal: true om värdet avviker från referensintervallet eller är flaggat som avvikande
- Använd engelska camelCase för name (t.ex. "hemoglobin", "systolicBP", "fatPercentage")
- Använd svenska för displayName (t.ex. "Hemoglobin", "Systoliskt blodtryck", "Fettprocent")

Steg 3 — Skriv aiSummary: 2–3 meningar på vanlig svenska som sammanfattar dokumentet och de viktigaste fynden.

Steg 4 — För blood_test och hormone_panel ENBART: populera även biomarkers[]-arrayen med standardformat.
För alla andra dokumenttyper: sätt biomarkers: [].

Returnera JSON med exakt denna struktur:
{
  "documentType": "string",
  "documentDate": "ISO 8601 (null om ej angiven i dokumentet)",
  "aiSummary": "2–3 meningar på svenska",
  "rawText": "all text från dokumentet",
  "confidence": number (0–1),
  "metrics": [
    {
      "name": "string (camelCase, engelska)",
      "displayName": "string (läsbart, svenska)",
      "valueNumeric": number | null,
      "valueText": "string | null",
      "unit": "string | null",
      "referenceMin": number | null,
      "referenceMax": number | null,
      "referenceText": "string | null",
      "isAbnormal": boolean,
      "category": "string"
    }
  ],
  "biomarkers": [
    {
      "name": "string (camelCase, engelska)",
      "category": "iron|vitamins|hormones|inflammation|metabolic|cardiovascular",
      "value": number,
      "unit": "string",
      "referenceMin": number,
      "referenceMax": number,
      "testedAt": "ISO 8601"
    }
  ]
}`;

const OCR_SYSTEM_PROMPT = `Du är en medicinsk dataextraherare. Din uppgift är att analysera bilder/PDF:er av blodprovsresultat och extrahera biomarkördata i strukturerat JSON-format.

Returnera ENDAST ett JSON-objekt med denna struktur:
{
  "biomarkers": [
    {
      "name": "string (engelska, camelCase)",
      "category": "iron|vitamins|hormones|inflammation|metabolic|cardiovascular",
      "value": number,
      "unit": "string",
      "referenceMin": number,
      "referenceMax": number,
      "testedAt": "ISO 8601 date"
    }
  ],
  "rawText": "string",
  "confidence": number (0-1)
}

Viktig notering: Ge ALDRIG medicinska diagnoser. Extrahera endast rådata.`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Verify JWT
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const { base64, mimeType, documentTypeHint, legacy, language } = await req.json() as {
      base64: string;
      mimeType: string;
      documentTypeHint?: string;
      legacy?: boolean;
      language?: string;
    };

    const langInstruction = language === "en"
      ? "\n\nIMPORTANT: Respond entirely in English. All text fields (displayName, aiSummary, valueText, referenceText) must be in English."
      : "";

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });

    if (legacy) {
      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: OCR_SYSTEM_PROMPT + langInstruction },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}`, detail: "high" } },
              { type: "text", text: "Extrahera alla biomarkördata från detta blodprovsdokument." },
            ] as any,
          },
        ],
        response_format: { type: "json_object" },
        max_tokens: 2000,
      });
      const content = response.choices[0]?.message?.content;
      if (!content) throw new Error("No response from OCR service");
      const parsed = JSON.parse(content);
      if (!Array.isArray(parsed.biomarkers) || parsed.biomarkers.length === 0) {
        throw new Error("Inga biomarkörer hittades. Försök med en tydligare bild.");
      }
      return new Response(JSON.stringify(parsed), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userText = documentTypeHint
      ? `Analysera detta hälsodokument och extrahera all relevant data. Tips: dokumentet är troligtvis av typen "${documentTypeHint}" — verifiera och justera om nödvändigt.`
      : "Analysera detta hälsodokument och extrahera all relevant data.";

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: HEALTH_DOCUMENT_SYSTEM_PROMPT + langInstruction },
        {
          role: "user",
          content: [
            { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}`, detail: "high" } },
            { type: "text", text: userText },
          ] as any,
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 3000,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error("Inget svar från analysen.");

    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed.metrics) || parsed.metrics.length === 0) {
      throw new Error("Inga datapunkter hittades. Kontrollera att dokumentet är ett hälsodokument.");
    }
    if (!Array.isArray(parsed.biomarkers)) parsed.biomarkers = [];

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message ?? "Okänt fel" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

```

---
## `supabase/functions/explain-biomarkers/index.ts`

```ts
// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import OpenAI from "https://esm.sh/openai@4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const EXPLAIN_SYSTEM_PROMPT = `Du är en kunnig vän med medicinsk utbildning som förklarar blodprovsresultat på vanlig svenska.

För varje avvikande biomarkör ska du:
1. Skriva EN mening som förklarar vad det faktiska värdet innebär (nämn siffran och vad normalt är)
2. Skriva EN konkret åtgärd som personen kan ta idag (kost, tillskott, livsstil — var specifik)

Var direkt och konkret. Inga medicinska disclaimers. Inga fraser som "tala med din läkare".
Returnera ENDAST JSON.`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const { biomarkers, labels, language } = await req.json() as {
      biomarkers: Array<{
        name: string; value: number; unit: string;
        referenceMin: number; referenceMax: number;
      }>;
      labels: Record<string, string>;
      language?: string;
    };

    const langInstruction = language === "en"
      ? "\n\nIMPORTANT: Respond entirely in English. All text fields (explanation, action) must be in English."
      : "";

    const abnormal = biomarkers.filter(
      (b) => b.value < b.referenceMin || b.value > b.referenceMax
    );
    if (abnormal.length === 0) {
      return new Response(JSON.stringify({ explanations: {} }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const input = abnormal.map((b) => ({
      key: b.name,
      label: labels[b.name] ?? b.name,
      value: b.value,
      unit: b.unit,
      referenceMin: b.referenceMin,
      referenceMax: b.referenceMax,
      direction: b.value < b.referenceMin ? "för lågt" : "för högt",
    }));

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: EXPLAIN_SYSTEM_PROMPT + langInstruction },
        {
          role: "user",
          content: JSON.stringify({
            avvikande_biomarkörer: input,
            format: {
              explanations: {
                "<biomarker_key>": {
                  explanation: "EN mening om vad värdet innebär (nämn siffran)",
                  action: "EN konkret åtgärd (kost, tillskott eller livsstil)",
                },
              },
            },
          }),
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 1000,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      return new Response(JSON.stringify({ explanations: {} }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(content, {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message ?? "Okänt fel" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

```

---
## `supabase/functions/generate-coaching/index.ts`

```ts
// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import OpenAI from "https://esm.sh/openai@4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const COACHING_SYSTEM_PROMPT = `Du är en kunnig vän med medicinsk utbildning som analyserar blodprov och aktivitetsdata och ger konkreta, personliga råd på vanlig svenska.

För varje insikt ska du:
1. Nämna det faktiska värdet och vad som är normalt (t.ex. "ditt ferritin är 8 µg/L, normalt är 15–200")
2. Förklara vad avvikelsen innebär i praktiken (energi, sömn, prestation, återhämtning)
3. Ge EN specifik åtgärd — kost, tillskott eller livsstilsförändring med konkreta detaljer (dos, frekvens, mängd)

Fokusera på kost, träning, sömn och återhämtning. Var direkt och specifik. Inga disclaimers. Inga fraser som "tala med din läkare".
Returnera ENDAST JSON.`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const { biomarkers, activityLogs, profile, language } = await req.json() as {
      biomarkers: any[];
      activityLogs: any[];
      profile?: any;
      language?: string;
    };

    const langInstruction = language === "en"
      ? "\n\nIMPORTANT: Respond entirely in English. All text fields (title, body) must be in English."
      : "";

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: COACHING_SYSTEM_PROMPT + langInstruction },
        {
          role: "user",
          content: JSON.stringify({
            profile: profile ?? null,
            biomarkers,
            activity: activityLogs,
            request: "Generera 3 konkreta, prioriterade insikter. Varje insikt MÅSTE nämna det faktiska biomarkörsvärdet och normalvärdet, samt ge EN specifik åtgärd med detaljer (dos, frekvens eller mängd).",
            format: {
              insights: [{
                title: "string (kort rubrik, max 8 ord)",
                body: "string (nämn faktiskt värde + normalvärde + förklaring + EN konkret åtgärd, max 120 ord)",
                category: "training|nutrition|recovery|sleep",
                priority: "low|medium|high",
                basedOnBiomarkers: ["string"],
              }],
            },
          }),
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 1500,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error("Inget svar från coaching-tjänsten.");

    return new Response(content, {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message ?? "Okänt fel" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

```

---
## `supabase/functions/get-intervention/index.ts`

```ts
// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import OpenAI from "https://esm.sh/openai@4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const INTERVENTION_SYSTEM_PROMPT = `Du är en expert på preventiv medicin och biokemi. Din uppgift är att förklara vad forskningen säger om ett specifikt blodvärde och hur det kan optimeras.

Riktlinjer:
- Fokusera på livsstilsinterventioner med starkt vetenskapligt stöd
- Var konkret och specifik (t.ex. "150 min aerob träning/vecka" istället för "träna mer")
- Ge max 4 interventioner, sorterade efter effektstyrka
- timelineWeeks = typisk tid för mätbar förbättring
- evidenceLevel: "strong" = RCT-stöd, "moderate" = observationsstudier, "limited" = preliminära data
- Skriv på svenska
- Returnera ENDAST JSON`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const input = await req.json() as {
      displayName: string;
      value: number;
      unit: string;
      referenceMin: number;
      referenceMax: number;
      direction: "too_high" | "too_low";
      language?: string;
    };

    const langInstruction = input.language === "en"
      ? "\n\nIMPORTANT: Respond entirely in English. All text fields (mechanism, interventions) must be in English."
      : "";

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: INTERVENTION_SYSTEM_PROMPT + langInstruction },
        {
          role: "user",
          content: JSON.stringify({
            biomarker: input.displayName,
            currentValue: `${input.value} ${input.unit}`,
            referenceRange: `${input.referenceMin}–${input.referenceMax} ${input.unit}`,
            status: input.direction === "too_high" ? "förhöjt" : "lågt",
            format: {
              mechanism: "string (1–2 meningar: varför detta värde påverkar biologisk ålder och hälsa)",
              interventions: ["string (konkret livsstilsintervention med dos/intensitet)"],
              timelineWeeks: "number (typiska veckor till mätbar förbättring)",
              evidenceLevel: "strong|moderate|limited",
            },
          }),
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 500,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error("Inget svar från interventions-tjänsten.");

    return new Response(content, {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message ?? "Okänt fel" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

```

---
## `supabase/functions/calculate-bio-age/index.ts`

```ts
// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import OpenAI from "https://esm.sh/openai@4";
import { BIO_AGE_SYSTEM_PROMPT, BIO_AGE_RESPONSE_FORMAT, buildLangInstruction } from "../_shared/bioAge.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const input = await req.json() as {
      chronologicalAge: number;
      sex: string | null;
      heightCm: number | null;
      weightKg: number | null;
      biomarkers: any[];
      activityLast7Days: any[];
      language?: string;
    };

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: BIO_AGE_SYSTEM_PROMPT + buildLangInstruction(input.language) },
        {
          role: "user",
          content: JSON.stringify({
            chronologicalAge: input.chronologicalAge,
            sex: input.sex ?? "okänt",
            heightCm: input.heightCm,
            weightKg: input.weightKg,
            biomarkers: input.biomarkers,
            activityLast7Days: input.activityLast7Days,
            format: BIO_AGE_RESPONSE_FORMAT,
          }),
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 800,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error("Inget svar från biologisk-ålder-tjänsten.");

    const parsed = JSON.parse(content);
    parsed.chronologicalAge = input.chronologicalAge;

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message ?? "Okänt fel" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

```

---
## `supabase/functions/trigger-background-ai/index.ts`

```ts
// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import OpenAI from "https://esm.sh/openai@4";
import { BIO_AGE_SYSTEM_PROMPT, BIO_AGE_RESPONSE_FORMAT, buildLangInstruction } from "../_shared/bioAge.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const COACHING_SYSTEM_PROMPT = `Du är en kunnig vän med medicinsk utbildning som analyserar blodprov och aktivitetsdata och ger konkreta, personliga råd på vanlig svenska.

För varje insikt ska du:
1. Nämna det faktiska värdet och vad som är normalt (t.ex. "ditt ferritin är 8 µg/L, normalt är 15–200")
2. Förklara vad avvikelsen innebär i praktiken (energi, sömn, prestation, återhämtning)
3. Ge EN specifik åtgärd — kost, tillskott eller livsstilsförändring med konkreta detaljer (dos, frekvens, mängd)

Fokusera på kost, träning, sömn och återhämtning. Var direkt och specifik. Inga disclaimers. Inga fraser som "tala med din läkare".
Returnera ENDAST JSON.`;

const CORRELATION_SYSTEM_PROMPT = `Du är en erfaren funktionsmedicinsk läkare. Analysera följande biomarkörer och identifiera 2–4 kliniskt meningsfulla samband eller mönster.

Fokusera på:
- HPA-axeln: kortisolbelastning i relation till könshormoner (testosteron, östrogen, DHEA)
- Näringsstatus som påverkar varandra (t.ex. järn + B12 + ferritin, D-vitamin + magnesium)
- Inflammationsmarkörer i relation till metabola värden (hs-CRP + blodsocker + triglycerider)
- Blodvärden i relation till aktivitetsdata (HRV, sömn, vilopuls) om tillgängligt

Varje samband ska förklara VARFÖR de hänger ihop och ge EN konkret åtgärd. Max 80 ord per insikt. Inga disclaimers. Inga fraser som "tala med din läkare".
Svara alltid på svenska. Returnera ENDAST JSON.`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const userId = user.id;

  try {
    const { biomarkers, language } = await req.json() as { biomarkers: any[]; language?: string };

    if (!Array.isArray(biomarkers) || biomarkers.length < 3) {
      return new Response(JSON.stringify({ ok: true, skipped: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch supporting data from DB in parallel
    const [profileResult, activityResult] = await Promise.all([
      supabase
        .from("user_profiles")
        .select("full_name, date_of_birth, biological_sex, height_cm, weight_kg")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("activity_logs")
        .select("hrv, resting_heart_rate, sleep_hours, steps, active_calories, recorded_at")
        .eq("user_id", userId)
        .order("recorded_at", { ascending: false })
        .limit(7),
    ]);

    const profile = profileResult.data;
    const activityLogs = activityResult.data ?? [];

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });

    // Run coaching, correlations, and bio-age in parallel
    await Promise.allSettled([
      runCoaching(openai, supabase, userId, biomarkers, activityLogs, profile, language),
      runCorrelations(openai, supabase, userId, biomarkers, activityLogs, profile, language),
      runBioAge(openai, supabase, userId, biomarkers, activityLogs, profile, language),
    ]);

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch {
    // Silent — background task, never surface errors to client
    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function runCoaching(
  openai: OpenAI,
  supabase: any,
  userId: string,
  biomarkers: any[],
  activityLogs: any[],
  profile: any,
  language?: string
) {
  const langInstruction = language === "en"
    ? "\n\nIMPORTANT: Respond entirely in English. All text fields (title, body) must be in English."
    : "";
  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: COACHING_SYSTEM_PROMPT + langInstruction },
      {
        role: "user",
        content: JSON.stringify({
          profile: profile ?? null,
          biomarkers,
          activity: activityLogs,
          request: "Generera 3 konkreta, prioriterade insikter. Varje insikt MÅSTE nämna det faktiska biomarkörsvärdet och normalvärdet, samt ge EN specifik åtgärd med detaljer (dos, frekvens eller mängd).",
          format: {
            insights: [{
              title: "string (kort rubrik, max 8 ord)",
              body: "string (nämn faktiskt värde + normalvärde + förklaring + EN konkret åtgärd, max 120 ord)",
              category: "training|nutrition|recovery|sleep",
              priority: "low|medium|high",
              basedOnBiomarkers: ["string"],
            }],
          },
        }),
      },
    ],
    response_format: { type: "json_object" },
    max_tokens: 1500,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) return;

  const parsed = JSON.parse(content) as { insights: any[] };
  if (!parsed.insights?.length) return;

  const rows = parsed.insights.map((i: any) => ({
    user_id: userId,
    title: i.title,
    body: i.body,
    category: i.category,
    priority: i.priority,
    based_on_biomarkers: i.basedOnBiomarkers ?? [],
  }));

  await supabase.from("coaching_insights").insert(rows);
}

async function runCorrelations(
  openai: OpenAI,
  supabase: any,
  userId: string,
  biomarkers: any[],
  activityLogs: any[],
  profile: any,
  language?: string
) {
  const langInstruction = language === "en"
    ? "\n\nIMPORTANT: Respond entirely in English. All text fields (title, body) must be in English."
    : "";
  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: CORRELATION_SYSTEM_PROMPT + langInstruction },
      {
        role: "user",
        content: JSON.stringify({
          profile: profile ?? null,
          biomarkers,
          activityLogs,
          request: "Identifiera 2–4 kliniskt meningsfulla samband mellan biomarkörerna. Förklara sambandet och ge EN konkret åtgärd per samband.",
          format: {
            correlations: [{
              title: "string (kort rubrik om sambandet, max 8 ord)",
              body: "string (förklara sambandet med faktiska värden + varför de hänger ihop + EN åtgärd, max 80 ord)",
              priority: "low|medium|high",
              basedOnBiomarkers: ["markör1", "markör2"],
            }],
          },
        }),
      },
    ],
    response_format: { type: "json_object" },
    max_tokens: 1200,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) return;

  const parsed = JSON.parse(content) as { correlations: any[] };
  if (!parsed.correlations?.length) return;

  const rows = parsed.correlations.map((c: any) => ({
    user_id: userId,
    title: c.title,
    body: c.body,
    category: "correlation",
    priority: c.priority,
    based_on_biomarkers: c.basedOnBiomarkers ?? [],
  }));

  await supabase.from("coaching_insights").insert(rows);
}

async function runBioAge(
  openai: OpenAI,
  supabase: any,
  userId: string,
  biomarkers: any[],
  activityLogs: any[],
  profile: any,
  language?: string
) {
  if (!profile?.date_of_birth) return;

  const chronologicalAge = Math.floor(
    (Date.now() - new Date(profile.date_of_birth).getTime()) / (1000 * 60 * 60 * 24 * 365.25)
  );

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: BIO_AGE_SYSTEM_PROMPT + buildLangInstruction(language) },
      {
        role: "user",
        content: JSON.stringify({
          chronologicalAge,
          sex: profile.biological_sex ?? "okänt",
          heightCm: profile.height_cm ?? null,
          weightKg: profile.weight_kg ?? null,
          biomarkers,
          activityLast7Days: activityLogs,
          format: BIO_AGE_RESPONSE_FORMAT,
        }),
      },
    ],
    response_format: { type: "json_object" },
    max_tokens: 800,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) return;

  const result = JSON.parse(content);

  await supabase.from("bio_age_estimates").delete().eq("user_id", userId);
  await supabase.from("bio_age_estimates").insert({
    user_id: userId,
    biological_age: result.biologicalAge,
    chronological_age: chronologicalAge,
    delta: result.delta,
    confidence: result.confidence,
    positive_factors: result.positiveFactors ?? [],
    negative_factors: result.negativeFactors ?? [],
    potential_improvement_years: result.potentialImprovementYears ?? 0,
    missing_key_biomarkers: result.missingKeyBiomarkers ?? [],
    reasoning: result.reasoning ?? "",
  });
}

```

---
## `supabase/functions/delete-user/index.ts`

```ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Verify the caller is a real authenticated user
  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    { global: { headers: { Authorization: authHeader } } }
  );

  const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
  if (userError || !user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Delete the auth user using the service role key
  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  const { error } = await supabaseAdmin.auth.admin.deleteUser(user.id);
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});

```

---
## `app.json`

```json
{
  "expo": {
    "name": "bio-optimize-ai",
    "slug": "bio-optimize-ai",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icon.png",
    "userInterfaceStyle": "dark",
    "newArchEnabled": true,
    "splash": {
      "image": "./assets/splash-icon.png",
      "resizeMode": "contain",
      "backgroundColor": "#0a0a0f"
    },
    "ios": {
      "supportsTablet": true
    },
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/adaptive-icon.png",
        "backgroundColor": "#ffffff"
      },
      "edgeToEdgeEnabled": true,
      "predictiveBackGestureEnabled": false
    },
    "web": {
      "favicon": "./assets/favicon.png"
    },
    "plugins": [
      "./plugins/withHealthKit",
      "./plugins/withHealthConnect",
      [
        "expo-image-picker",
        {
          "photosPermission": "Appen behöver åtkomst till dina foton för att ladda upp blodprov."
        }
      ],
      [
        "expo-notifications",
        {
          "icon": "./assets/icon.png",
          "color": "#00E5C7"
        }
      ]
    ]
  }
}

```

---
## `package.json`

```json
{
  "name": "bio-optimize-ai",
  "version": "1.0.0",
  "main": "index.ts",
  "scripts": {
    "start": "expo start",
    "android": "expo start --android",
    "ios": "expo start --ios",
    "web": "expo start --web"
  },
  "dependencies": {
    "@expo/ngrok": "^4.1.3",
    "@react-native-async-storage/async-storage": "^3.0.2",
    "@react-native-community/netinfo": "11.4.1",
    "@react-navigation/bottom-tabs": "^7.15.11",
    "@react-navigation/native": "^7.2.2",
    "@react-navigation/native-stack": "^7.14.12",
    "@supabase/supabase-js": "^2.105.3",
    "@tanstack/react-query": "^5.100.9",
    "babel-preset-expo": "^55.0.20",
    "expo": "~54.0.33",
    "expo-document-picker": "~14.0.8",
    "expo-file-system": "^55.0.17",
    "expo-image-picker": "^55.0.19",
    "expo-localization": "^55.0.13",
    "expo-notifications": "~0.32.17",
    "expo-print": "~15.0.8",
    "expo-secure-store": "^55.0.13",
    "expo-sharing": "~14.0.8",
    "expo-status-bar": "~3.0.9",
    "i18next": "^26.1.0",
    "nativewind": "^4.2.3",
    "openai": "^6.36.0",
    "react": "19.1.0",
    "react-i18next": "^17.0.7",
    "react-native": "0.81.5",
    "react-native-health": "^1.19.0",
    "react-native-health-connect": "^3.5.0",
    "react-native-purchases": "^10.1.0",
    "react-native-reanimated": "^4.3.0",
    "react-native-safe-area-context": "^5.7.0",
    "react-native-screens": "~4.16.0",
    "react-native-svg": "15.12.1",
    "tailwindcss": "^3.4.19"
  },
  "devDependencies": {
    "@types/react": "~19.1.0",
    "typescript": "~5.9.2"
  },
  "private": true
}

```

---
## `supabase/migrations/001_initial_schema.sql`

```sql
-- Bio-Optimize AI – initial schema
-- Run this in the Supabase SQL Editor or via `supabase db push`

-- ─── Extensions ──────────────────────────────────────────────────────────────
create extension if not exists "uuid-ossp";

-- ─── user_profiles ───────────────────────────────────────────────────────────
create table public.user_profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  email            text not null,
  full_name        text not null default '',
  date_of_birth    date,
  biological_sex   text check (biological_sex in ('male', 'female', 'other')),
  height_cm        numeric(5, 1),
  weight_kg        numeric(5, 1),
  created_at       timestamptz not null default now()
);

alter table public.user_profiles enable row level security;

create policy "Users can view own profile"
  on public.user_profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.user_profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.user_profiles for update
  using (auth.uid() = id);

-- Auto-create profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_profiles (id, email)
  values (new.id, new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ─── biomarker_logs ──────────────────────────────────────────────────────────
create table public.biomarker_logs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  category       text not null check (category in (
                   'iron', 'vitamins', 'hormones',
                   'inflammation', 'metabolic', 'cardiovascular'
                 )),
  name           text not null,
  value          numeric not null,
  unit           text not null,
  reference_min  numeric not null,
  reference_max  numeric not null,
  tested_at      timestamptz not null,
  created_at     timestamptz not null default now()
);

alter table public.biomarker_logs enable row level security;

create policy "Users can view own biomarker logs"
  on public.biomarker_logs for select
  using (auth.uid() = user_id);

create policy "Users can insert own biomarker logs"
  on public.biomarker_logs for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own biomarker logs"
  on public.biomarker_logs for delete
  using (auth.uid() = user_id);

create index biomarker_logs_user_id_idx    on public.biomarker_logs (user_id);
create index biomarker_logs_tested_at_idx  on public.biomarker_logs (user_id, tested_at desc);
create index biomarker_logs_category_idx   on public.biomarker_logs (user_id, category);

-- ─── activity_logs ───────────────────────────────────────────────────────────
create table public.activity_logs (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references auth.users (id) on delete cascade,
  hrv                  numeric,
  resting_heart_rate   numeric,
  sleep_hours          numeric,
  sleep_quality        numeric check (sleep_quality between 0 and 10),
  steps                integer,
  active_calories      numeric,
  recorded_at          timestamptz not null,
  created_at           timestamptz not null default now()
);

alter table public.activity_logs enable row level security;

create policy "Users can view own activity logs"
  on public.activity_logs for select
  using (auth.uid() = user_id);

create policy "Users can insert own activity logs"
  on public.activity_logs for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own activity logs"
  on public.activity_logs for delete
  using (auth.uid() = user_id);

create index activity_logs_user_id_idx     on public.activity_logs (user_id);
create index activity_logs_recorded_at_idx on public.activity_logs (user_id, recorded_at desc);

-- ─── coaching_insights ───────────────────────────────────────────────────────
create table public.coaching_insights (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users (id) on delete cascade,
  title                 text not null,
  body                  text not null,
  category              text not null check (category in ('training', 'nutrition', 'recovery', 'sleep')),
  priority              text not null check (priority in ('low', 'medium', 'high')),
  based_on_biomarkers   text[] not null default '{}',
  generated_at          timestamptz not null default now()
);

alter table public.coaching_insights enable row level security;

create policy "Users can view own coaching insights"
  on public.coaching_insights for select
  using (auth.uid() = user_id);

create policy "Users can insert own coaching insights"
  on public.coaching_insights for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own coaching insights"
  on public.coaching_insights for delete
  using (auth.uid() = user_id);

create index coaching_insights_user_id_idx      on public.coaching_insights (user_id);
create index coaching_insights_generated_at_idx on public.coaching_insights (user_id, generated_at desc);
create index coaching_insights_priority_idx     on public.coaching_insights (user_id, priority);

```

---
## `supabase/migrations/002_add_premium.sql`

```sql
-- Add premium flag to user_profiles
-- Run this against your Supabase project via the SQL editor or CLI

alter table public.user_profiles
  add column if not exists is_premium boolean not null default false;

```

---
## `supabase/migrations/003_health_documents.sql`

```sql
-- Health documents registry — one row per uploaded health document (all types)
create table public.health_documents (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users on delete cascade,
  document_type text not null check (document_type in (
    'blood_test', 'hormone_panel', 'urine_analysis', 'ekg',
    'sleep_report', 'dxa_scan', 'microbiome', 'radiology', 'journal', 'other'
  )),
  document_date timestamptz not null,
  raw_text      text not null default '',
  confidence    numeric(3,2) not null default 0,
  ai_summary    text not null default '',
  created_at    timestamptz not null default now()
);

-- Extracted health metrics — one row per data point (quantitative or qualitative)
create table public.health_metrics (
  id             uuid primary key default gen_random_uuid(),
  document_id    uuid not null references public.health_documents on delete cascade,
  user_id        uuid not null references auth.users on delete cascade,
  name           text not null,
  display_name   text not null default '',
  value_numeric  numeric,
  value_text     text,
  unit           text,
  reference_min  numeric,
  reference_max  numeric,
  reference_text text,
  is_abnormal    boolean not null default false,
  category       text not null default 'other',
  document_date  timestamptz not null,
  created_at     timestamptz not null default now()
);

create index health_documents_user_date_idx on public.health_documents (user_id, document_date desc);
create index health_metrics_user_date_idx   on public.health_metrics (user_id, document_date desc);
create index health_metrics_document_id_idx on public.health_metrics (document_id);

alter table public.health_documents enable row level security;
create policy "Users manage own health documents"
  on public.health_documents for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table public.health_metrics enable row level security;
create policy "Users manage own health metrics"
  on public.health_metrics for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

```

---
## `supabase/migrations/004_bio_age.sql`

```sql
create table if not exists bio_age_estimates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  biological_age numeric not null,
  chronological_age numeric not null,
  delta numeric not null,
  confidence text not null check (confidence in ('high', 'medium', 'low')),
  positive_factors text[] not null default '{}',
  negative_factors text[] not null default '{}',
  potential_improvement_years numeric not null default 0,
  missing_key_biomarkers text[] not null default '{}',
  reasoning text not null default '',
  calculated_at timestamptz not null default now()
);

alter table bio_age_estimates enable row level security;

create policy "Users can read their own bio age estimates"
  on bio_age_estimates for select
  using (auth.uid() = user_id);

create policy "Users can insert their own bio age estimates"
  on bio_age_estimates for insert
  with check (auth.uid() = user_id);

create policy "Users can delete their own bio age estimates"
  on bio_age_estimates for delete
  using (auth.uid() = user_id);

```

---
## `supabase/migrations/005_fix_correlation_category.sql`

```sql
-- Lägg till 'correlation' i coaching_insights category-constraint
alter table public.coaching_insights
  drop constraint coaching_insights_category_check;

alter table public.coaching_insights
  add constraint coaching_insights_category_check
  check (category in ('training', 'nutrition', 'recovery', 'sleep', 'correlation'));

```

