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
├── Upgrade       (UpgradeScreen)        ← premium-köp (RevenueCat IAP)
└── BioAge        (BioAgeScreen)         ← biologisk ålder
```

**Navigationstyper exporteras från `App.tsx`:** `RootStackParamList`, `TabParamList`, `TabScreenProps<T>`, `ScanSummary`.

**`Results`-param:** `{ scanResult: HealthDocumentScanResult; scannedAt: string }`

---

## Databasschema (Supabase)

### Befintliga tabeller (migration 001 + 002) — ÄNDRAS INTE
| Tabell | Innehåll |
|---|---|
| `user_profiles` | Användarinfo: namn, ålder, kön, längd, vikt, `is_premium` |
| `biomarker_logs` | Blodprovsresultat per biomarkör (legacy, behålls) |
| `activity_logs` | HRV, vilopuls, sömn, steg, kalorier |
| `coaching_insights` | AI-genererade coachinginsikter inkl. korrelationer (`category = "correlation"`) |

### Nya tabeller (migration 003)
| Tabell | Innehåll |
|---|---|
| `health_documents` | Ett dokument per uppladdning (alla typer) |
| `health_metrics` | Extraherade datapunkter från dokumentet |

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
| `correlations.ts` | `generateCorrelationInsights(input)` + `triggerCorrelationAnalysis(userId, biomarkers, activityLogs, profile?)` |

Alla AI-funktioner följer mönstret: system-prompt (svenska) → JSON-formaterad user-message → `gpt-4o` med `response_format: json_object` → parse → returnera. `trigger*`-funktioner är fire-and-forget wrappers som sparar till Supabase och aldrig kastar fel.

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

**Platshållare att fylla i:** `RC_API_KEY_IOS` och `RC_API_KEY_ANDROID` i `purchases.ts`. Entitlement-ID är `"premium"`.

**Dev-fallback:** Om API-nycklarna är platshållare (`REPLACE_*`) hoppar `configurePurchases()` över initiering och `UpgradeScreen` faller tillbaka på direkt Supabase-uppdatering — användbart för testning utan App Store.

`usePremium()` i `src/hooks/usePremium.ts` läser `is_premium` från `user_profiles` (query-nyckel `["user_premium"]`). Invalideras efter lyckad purchase eller restore.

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

## TrendScreen — wearable overlay & korrelation

`TrendScreen` visar biomarkörhistorik med ett valbart aktivitetsoverlay (HRV, vilopuls, sömn, steg) plottat som en streckad amber-linje i samma SVG-graf. X-axeln är datumbaserad (inte index-baserad) så att glesa biomarkörpunkter och täta aktivitetsloggar kan samplottas korrekt.

Pearson-korrelation beräknas mellan biomarkörpunkter och närmaste aktivitetslogg inom ±7 dagar. Visas som ett kort med r-värde och textuell beskrivning (`"Stark positiv korrelation"` etc.) om n ≥ 3 matchade par.

---

## Vad som ALDRIG ska ändras utan explicit instruktion
- Tabellen `biomarker_logs` och dess struktur
- Typerna `OcrScanResult`, `OcrBiomarker`, `BiomarkerLog`
- Befintliga queries mot `biomarker_logs`
- DashboardScreen, TrendScreen, CoachingScreen, ActivityScreen, HomeScreen (befintlig funktionalitet)
