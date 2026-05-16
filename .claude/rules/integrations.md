# Integrationer

## IAP / Prenumerationer (`src/services/purchases.ts`)
Wrapper runt `react-native-purchases` (RevenueCat). Kräver native build.

| Funktion | Beskrivning |
|---|---|
| `configurePurchases()` | Initierar RC med plattformsspecifik API-nyckel. Kallas en gång i `App.tsx` (module-level). |
| `identifyPurchaseUser(userId)` | Loggar in användaren i RC med Supabase UID. |
| `fetchPremiumPackages()` | Hämtar `monthly` och `annual` packages från RC:s current offering. |
| `purchasePlan(plan, packages)` | IAP-köpflöde. Returnerar `"success" \| "cancelled" \| "error"`. Synkar `is_premium = true` vid success. |
| `restorePurchases()` | Återställer tidigare köp. Synkar till Supabase om aktiv entitlement. |

**Platshållare:** `RC_API_KEY_IOS` och `RC_API_KEY_ANDROID` i `purchases.ts`. Entitlement-ID: `"premium"`.
**Dev-fallback:** Om nycklarna är `REPLACE_*` hoppar `configurePurchases()` över initiering. UpgradeScreen faller tillbaka på direkt Supabase-uppdatering.
**`usePremium()`** i `src/hooks/usePremium.ts` — läser `is_premium` från `user_profiles`, query-nyckel `["user_premium"]`. Invalideras efter köp/restore.

---

## Hälsodata-integration (`src/services/health.ts`)
- **iOS** → `react-native-health` (HealthKit) via `plugins/withHealthKit.js`
- **Android** → `react-native-health-connect` via `plugins/withHealthConnect.js`

Returnerar `HealthSnapshot { hrv, resting_heart_rate, sleep_hours, steps, active_calories }`.
Kräver native build — fungerar **inte** i Expo Go.

`autoSyncTodayHealth(userId)` körs vid app-öppning och `ActivityScreen`-mount. Skriver bara om ingen post redan finns för dagens datum (duplicate guard).

---

## Notifikationer (`src/services/notifications.ts`)

| Funktion | Beskrivning |
|---|---|
| `requestNotificationPermissions()` | Begär tillstånd |
| `scheduleActivityReminder()` | Daglig påminnelse kl. 20:00, identifier: `"activity-reminder"` |
| `cancelActivityReminder()` | Avbokar påminnelsen |
| `isActivityReminderScheduled()` | Kontrollerar via `getAllScheduledNotificationsAsync()` |

ProfileScreen visar Switch-toggle. Om tillstånd saknas vid aktivering → begär → vid nekad öppnas `Linking.openSettings()`.

### Deep linking från notiser
Notiser bär `data: { screen: string }`. `App.tsx` lyssnar via `addNotificationResponseReceivedListener` och navigerar via `navigationRef`.

| Notis | `data.screen` | Destination |
|---|---|---|
| Avvikande värden | `"Coaching"` | Coaching-tabben |
| Blodprovspåminnelse | `"Dashboard"` | Dashboard-tabben |
| Aktivitetspåminnelse | `"Activity"` | ActivityScreen |

---

## MaintenanceScreen
Renderas utanför `NavigationContainer` om `useMaintenanceMode().enabled === true`. Hooken pollar `global_config` var 60:e sekund. Aktiveras via Supabase SQL Editor eller dashboard.
