# Databasschema (Supabase)

## Tabeller

| Tabell | Innehåll |
|---|---|
| `user_profiles` | Användarinfo: namn, ålder, kön, längd, vikt, `is_premium` |
| `biomarker_logs` | Blodprovsresultat per biomarkör (legacy, behålls) |
| `activity_logs` | HRV, vilopuls, sömn, steg, kalorier |
| `coaching_insights` | AI-genererade coaching- och korrelationsinsikter |
| `health_documents` | Ett dokument per uppladdning (alla typer) |
| `health_metrics` | Extraherade datapunkter från dokumentet |
| `bio_age_estimates` | Biologisk ålder per användare (ersätts vid ny beräkning) |
| `global_config` | Server-side feature flags: `maintenance_mode` (bool), `maintenance_message` (text) |

Alla tabeller har RLS aktiverat — `auth.uid() = user_id`.

## Migrations-status
Alla migrationer körda manuellt via Supabase SQL Editor och verifierade mot live-databasen (2026-05-12).
Supabase CLI:s migrationsspårning används INTE — kör **inte** `supabase db push` utan att verifiera mot live-databasen först.

| Migration | Innehåll | Status |
|---|---|---|
| `001_initial_schema.sql` | Basschema | ✅ Verifierad |
| `002_add_premium.sql` | `is_premium` på `user_profiles` | ✅ Verifierad |
| `003_health_documents.sql` | `health_documents` + `health_metrics` | ✅ Verifierad |
| `004_bio_age.sql` | `bio_age_estimates` | ✅ Verifierad |
| `005_fix_correlation_category.sql` | `'correlation'` i `coaching_insights_category_check` | ✅ Verifierad |
| `006_protect_is_premium.sql` | RLS-policy — hindrar användare från att skriva `is_premium` | ✅ Verifierad |
| `007_global_config.sql` | `global_config`-tabell, idempotent | ✅ Verifierad |
