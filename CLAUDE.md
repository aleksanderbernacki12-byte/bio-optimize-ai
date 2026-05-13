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
- **expo-image-manipulator** — bildkomprimering före OCR-uppladdning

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
| `006_protect_is_premium.sql` | RLS-policy som hindrar användare från att självskriva `is_premium` | ✅ Verifierad |
| `007_global_config.sql` | `global_config`-tabell för server-side feature flags (maintenance mode) — idempotent | ✅ Verifierad |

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

### Deep linking från notiser
Alla notiser bär `data: { screen: string }`. `App.tsx` lyssnar via `addNotificationResponseReceivedListener` och navigerar via `navigationRef` (skapad med `createNavigationContainerRef`, kopplad till `NavigationContainer`).

| Notis | `data.screen` | Destination |
|---|---|---|
| Avvikande värden (`notifyAbnormalValues`) | `"Coaching"` | Coaching-tabben |
| Blodprovspåminnelse (`scheduleBloodTestReminder`) | `"Dashboard"` | Dashboard-tabben |
| Aktivitetspåminnelse (`scheduleActivityReminder`) | `"Activity"` | ActivityScreen |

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
`AnimatedG = Animated.createAnimatedComponent(G)` — använder React Natives inbyggda `Animated` (Reanimated är borttaget). Puls-hook `usePulse()` loopar opacity 0.88→0.25→0.88 (700ms) för `"critical"`-organ.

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
- Konfigurera 3-dagars gratis provperiod i App Store Connect (koden stödjer det redan via `getTrialDays()` i UpgradeScreen)
- Lägg till Sentry (`@sentry/react-native`) för kraschrapportering — kräver konto + DSN-nyckel + tillägg i Privacy Policy

---

## Vad som ALDRIG ska ändras utan explicit instruktion
- Tabellen `biomarker_logs` och dess struktur
- Typerna `OcrScanResult`, `OcrBiomarker`, `BiomarkerLog`
- Befintliga queries mot `biomarker_logs`
- DashboardScreen, TrendScreen, CoachingScreen, ActivityScreen, HomeScreen (befintlig funktionalitet)
