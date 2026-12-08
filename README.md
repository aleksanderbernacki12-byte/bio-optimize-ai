# Bio-Optimize AI

A mobile app that reads your lab results and turns them into plain-language explanations and coaching. Take a photo
or pick a PDF of a blood-test report; the app extracts the biomarkers, tracks them over time and explains what moved.

> Not medical advice. The app explains results and points to a doctor; it does not diagnose.

## What it does

- **Document scanning.** Photos are compressed on the device, then read with OpenAI vision in a Supabase Edge Function
  (`analyze-document`). The API key never ships in the app.
- **Biomarker explanations and coaching** (`explain-biomarkers`, `generate-coaching`, `get-intervention`).
- **Biological-age estimate** (`calculate-bio-age`) and a dashboard of trends.
- **Account deletion** that removes the user's data (`delete-user`).
- **Subscriptions** through RevenueCat (App Store and Google Play).

## Engineering notes

- Fixed start-up hangs and added Sentry monitoring with start-up diagnostics.
- Offline feedback and error recovery around every network call.
- Swedish and English (i18n), NativeWind styling, React Query with retries.
- End-to-end flows scripted with Maestro (`maestro/`); TypeScript strict mode is the main check (`npx tsc --noEmit`).

## Stack

React Native and Expo (TypeScript), Supabase (auth, PostgreSQL with RLS, Edge Functions), OpenAI, RevenueCat, Sentry,
Maestro.

## Run

```sh
npm install
npx expo start
```

Supabase and OpenAI keys are configured in the Supabase project and EAS, not in this repository.
