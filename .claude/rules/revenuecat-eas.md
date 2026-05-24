# Skill: RevenueCat + EAS Build

## När denna skill används
När du jobbar med IAP-konfiguration, RevenueCat-integration, EAS-byggen,
app.json/eas.json-konfiguration, provisioning profiles eller App Store/Google Play-distribution.
Använd alltid Context7 för att hämta aktuell dokumentation för `react-native-purchases` och `eas-cli`.

---

## RevenueCat

### Konfiguration
- API-nycklar finns i `src/services/purchases.ts` som `RC_API_KEY_IOS` och `RC_API_KEY_ANDROID`
- Entitlement-ID är `"premium"` — ändras aldrig
- `configurePurchases()` kallas en gång på module-level i `App.tsx`
- `identifyPurchaseUser(userId)` kallas när Supabase-session etableras

### Regler
- Rör aldrig `purchasePlan()` eller `restorePurchases()` utan explicit instruktion — de skriver till Supabase
- Dev-fallback är aktiv så länge nycklarna är `REPLACE_*` — detta är avsiktligt, rör det inte
- `usePremium()`-hooken läser från Supabase, inte direkt från RevenueCat — invalidera alltid `["user_premium"]` efter köp/restore
- 3-dagars gratis provperiod konfigureras i App Store Connect, inte i koden — `getTrialDays()` i UpgradeScreen hämtar det dynamiskt

### Felsökning
- Om `fetchPremiumPackages()` returnerar tomt: verifiera att offering är aktivt i RevenueCat-dashboarden
- Om entitlement inte känns igen: kontrollera att entitlement-ID i RC-dashboarden matchar `"premium"`
- Testa alltid restore-flödet separat från köpflödet

---

## EAS Build

### Filer att konfigurera
**`app.json`** — lägg till före första bygge:
```json
{
  "expo": {
    "ios": {
      "bundleIdentifier": "com.dittnamn.biooptimize"
    },
    "android": {
      "package": "com.dittnamn.biooptimize"
    }
  }
}
```

**`eas.json`** — skapa i projektroten:
```json
{
  "cli": {
    "version": ">= 10.0.0"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    },
    "preview": {
      "distribution": "internal"
    },
    "production": {
      "autoIncrement": true
    }
  },
  "submit": {
    "production": {}
  }
}
```

### Byggkommandon
```bash
eas build --platform ios --profile development     # Dev-build med expo-dev-client
eas build --platform ios --profile production      # App Store-build
eas build --platform android --profile production  # Google Play-build
eas build --platform all --profile production      # Båda samtidigt
eas submit --platform ios                          # Skicka till App Store Connect
```

### Krav för native build
Dessa paket kräver native build — fungerar inte i Expo Go:
- `react-native-purchases` (RevenueCat)
- `react-native-health` (HealthKit/iOS)
- `react-native-health-connect` (Health Connect/Android)
- `expo-dev-client`

### Regler
- Kör alltid `npx tsc --noEmit` och verifiera att appen startar i simulator innan du triggar EAS-bygge
- `autoIncrement: true` i production-profilen hanterar versionsnummer automatiskt — rör inte `version` eller `buildNumber` manuellt
- Om nya native-paket läggs till: kör `npx expo run:ios --no-build-cache` lokalt först för att verifiera innan EAS-bygge
- Secrets (`OPENAI_API_KEY` m.fl.) sätts i Supabase — inte i EAS Secrets, de används inte i detta projekt

### Vanliga fel
- **HealthKit-behörigheter saknas i App Store-granskning:** Verifiera att `NSHealthShareUsageDescription` och `NSHealthUpdateUsageDescription` finns i `app.json` under `ios.infoPlist`
- **RevenueCat-produkter syns inte:** Produkterna måste vara godkända i App Store Connect innan de dyker upp i RC
- **Bygget misslyckas efter nytt native-paket:** Kör `npx expo run:ios --no-build-cache` lokalt och lös eventuella fel innan EAS
