# CLAUDE.md
Guidance for Claude Code when working with this repository.

## Bio-Optimize AI — Projektöversikt

## Kommandon

```bash
npx expo start                     # Starta dev-server
npx expo start --ios               # iOS-simulator
npx expo start --android
npx expo run:ios                   # Native debug-build (kräver expo-dev-client)
npx expo run:ios --no-build-cache  # Tvinga ombyggnad efter nya native-paket
npx tsc --noEmit                   # Typkontroll — kör ALLTID innan du rapporterar klart
supabase functions deploy <name>   # Deploya edge function
maestro test maestro/00_login.yaml --env TEST_EMAIL=x@x.com --env TEST_PASSWORD=secret
bash maestro/run_all.sh            # Kör alla E2E-flöden
```

Inga testfiler. `tsc --noEmit` är primär verifieringsmetod.

---

## Arbetssätt
- Kör alltid `tsc --noEmit` efter varje ändring innan du rapporterar klart
- Presentera alltid en plan i text och vänta på godkännande innan du rör kod
- Jobba i små avgränsade steg — en sak i taget
- Om du är osäker på om något påverkar befintlig funktionalitet, fråga först

## Context7
Context7 MCP är installerat och aktivt. Använd det automatiskt — utan att fråga —
när du jobbar med externa bibliotek, API:er eller konfiguration där dokumentationen
kan ha förändrats: Expo, EAS, React Query, Supabase, RevenueCat, react-native-purchases,
react-native-health, NativeWind. Hämta alltid aktuell dokumentation via Context7
innan du skriver kod som beror på ett specifikt biblioteks API eller konfigurationsformat.

---

## Stack
- **React Native / Expo** (TypeScript, NativeWind/Tailwind)
- **expo-dev-client** — krävs för `expo run:ios` / `expo run:android`
- **Supabase** — auth + PostgreSQL med RLS
- **OpenAI GPT-4o** — vision OCR + coaching + förklaringar (via Edge Functions)
- **@tanstack/react-query** — staleTime 5 min, retry 2
- **@react-navigation** — NativeStackNavigator (root) + BottomTabNavigator (tabs)
- **react-native-purchases** — RevenueCat IAP (App Store + Google Play)
- **expo-image-manipulator** — bildkomprimering före OCR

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
├── Scanner       (ScannerScreen)   ← kamera + dokumenttypsval
├── Results       (ResultsScreen)   ← OCR-resultat + spara
├── Trend         (TrendScreen)     ← biomarkörhistorik + wearable overlay
├── Activity      (ActivityScreen)  ← hälsodata från enhet
├── Compare       (CompareScreen)   ← jämför biomarkörer mellan perioder
├── Upgrade       (UpgradeScreen)   ← premium-köp (RevenueCat IAP)
├── BioAge        (BioAgeScreen)    ← biologisk ålder
├── BodyMap       (BodyMapScreen)   ← interaktiv SVG-kroppskarta
└── Legal         (LegalScreen)     ← privacy policy, terms, disclaimer
```

**Navigationstyper exporteras från `App.tsx`:** `RootStackParamList`, `TabParamList`, `TabScreenProps<T>`, `ScanSummary`

**Viktiga params:**
- `Results`: `{ scanResult: HealthDocumentScanResult; scannedAt: string }`
- `Dashboard`: `{ initialCategory?: BiomarkerCategory } | undefined`
- `Legal`: `{ type: "privacy" | "terms" | "disclaimer" }`

**Ingångspunkter:** CompareScreen nås från HomeScreen + DashboardScreen. BodyMapScreen nås från HomeScreen.

---

## App.tsx — routing-logik

```
maintenance.enabled === true  → <MaintenanceScreen>  (utanför NavigationContainer)
session === undefined         → null (splash)
!session                      → <AuthScreen>
session && onboardingDone === undefined → null
session && !onboardingDone    → initialRoute = "Onboarding"
session && onboardingDone     → initialRoute = "Tabs"
```

**SecureStore-nycklar:** `onboarding_{userId}`, `gdpr_consent_{userId}`

**Session-sidoeffekter:** `requestNotificationPermissions()` + `scheduleActivityReminder()` + `autoSyncTodayHealth()` + `identifyPurchaseUser()`

---

## Nyckeltyper (`src/types/index.ts`)

```typescript
// Legacy — rör inte
OcrBiomarker / OcrScanResult / BiomarkerLog

// Aktiva typer
HealthDocumentType  // "blood_test"|"hormone_panel"|"urine_analysis"|"ekg"|
                    // "sleep_report"|"dxa_scan"|"microbiome"|"radiology"|"journal"|"other"
ExtractedMetric     // { name, displayName, valueNumeric|null, valueText|null,
                    //   unit, referenceMin, referenceMax, referenceText, isAbnormal, category }
HealthDocumentScanResult  // { documentType, documentDate, aiSummary, metrics[], rawText, confidence, biomarkers[] }

// CoachingInsight.category
"training" | "nutrition" | "recovery" | "sleep" | "correlation"
```

---

## Färgkonventioner

| Syfte | Färg |
|---|---|
| Primär accent / normal zon BioRefBar | `#00E5C7` (teal) |
| Avvikande värden i BioRefBar | `#ff5d6c` (röd) |
| Varning / mild avvikelse | `#fb923c` (orange) |
| Korrelationsinsikter CoachingScreen | `#F59E0B` (amber) |

**Regel:** `#ff5d6c` är RESERVERAD för avvikande i BioRefBar — använd aldrig röd som dokumenttyp-färg.

---

## Query-nycklar

| Nyckel | Används i |
|---|---|
| `["biomarker_logs"]` | DashboardScreen, TrendScreen |
| `["health_documents"]` | DashboardScreen |
| `["home_recent_docs"]` | HomeScreen |
| `["coaching_insights"]` | CoachingScreen |
| `["activity_logs"]` | ActivityScreen |
| `["activity_logs_trend"]` | TrendScreen |
| `["user_profile"]` | ProfileScreen |
| `["user_premium"]` | `usePremium()` — invalideras efter köp/restore |

---

## Vad som ALDRIG ändras utan explicit instruktion
- Tabellen `biomarker_logs` och dess struktur
- Typerna `OcrScanResult`, `OcrBiomarker`, `BiomarkerLog`
- Befintliga queries mot `biomarker_logs`
- DashboardScreen, TrendScreen, CoachingScreen, ActivityScreen, HomeScreen (befintlig funktionalitet)
