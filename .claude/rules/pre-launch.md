# Vad som återstår före distribution

## Kodblockers (väntar på externa konton/nycklar)
- [ ] Lägg till `bundleIdentifier` (iOS) och `package` (Android) i `app.json` + skapa `eas.json` — **blockerat av Apple/Google-registrering**
- [ ] Fyll i `RC_API_KEY_IOS` och `RC_API_KEY_ANDROID` i `purchases.ts` — **hämtas från RevenueCat-dashboarden**

## Manuella åtgärder (inga kodändringar krävs)
- [ ] Fyll i `[Your Name/Company Name]` och `[your@email.com]` i `src/i18n/locales/en.json` + `sv.json` (alla `legal.*Full`-nycklar)
- [ ] Uppdatera `PRIVACY_POLICY_URL` / `TERMS_URL` i `src/screens/AuthScreen.tsx` till publika URL:er
- [ ] Hosta Privacy Policy och Terms på publik URL (krävs av App Store, Google Play, HealthKit)
- [ ] Verifiera att `OPENAI_API_KEY` är satt i Supabase Edge Function secrets
- [ ] Deploya `delete-user` Edge Function: `supabase functions deploy delete-user`
- [ ] Registrera app i App Store Connect + Google Play Console
- [ ] Native build via `eas build` (HealthKit, Health Connect och RevenueCat kräver native)
- [ ] Konfigurera 3-dagars gratis provperiod i App Store Connect (koden stödjer det via `getTrialDays()` i UpgradeScreen)
- [ ] Lägg till Sentry (`@sentry/react-native`) för kraschrapportering — kräver konto + DSN-nyckel + tillägg i Privacy Policy
