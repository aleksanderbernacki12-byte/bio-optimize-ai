# i18n & Tester

## i18n (`src/i18n/`)

Locale-filer: `src/i18n/locales/en.json` (auktoritativ) + `sv.json`.
**Språkväxling:** `i18n.changeLanguage("en" | "sv")` — sparas till AsyncStorage, laddas vid start via `initI18n()`.

| Namespace | Innehåll |
|---|---|
| `common` | Delade strängar (error, cancel, save, …) |
| `auth` | Inloggning, registrering, lösenord |
| `onboarding` | Välkommen, howto, profilsteg, consent |
| `tabs` | Fliknamn |
| `home` | HomeScreen |
| `profile` | ProfileScreen, kön, notLoggedIn |
| `dashboard` | DashboardScreen |
| `coaching` | CoachingScreen, priorityHigh/Medium/Low, kategorinamn |
| `categories` | Biomarkör-kategorier |
| `bioAge` | BioAgeScreen |
| `activity` | ActivityScreen |
| `compare` | CompareScreen |
| `upgrade` | UpgradeScreen |
| `legal` | sectionTitle, disclaimerTitle/Full, privacyTitle/Full, termsTitle/Full, termsShortLink, disclaimerShort |
| `results` | ResultsScreen |
| `scanner` | ScannerScreen |
| `trend` | TrendScreen |

---

## Maestro E2E-tester (`maestro/`)

Alla tester använder `appId: com.biooptimize.dev`. Svenska UI-strängar i assertions.

| Fil | Vad den testar |
|---|---|
| `00_login.yaml` | Inloggning → assertVisible "Biologisk ålder" |
| `01_tabs.yaml` | Navigering mellan flikar |
| `03_scanner.yaml` | Scanner-flöde |
| `04_bio_age.yaml` | Bio-ålder-skärmen |
| `05_profile_legal.yaml` | Juridik-sektion i profilen |
| `06_compare.yaml` | Compare-skärmen |
| `run_all.sh` | Kör alla i ordning |

```bash
maestro test maestro/00_login.yaml --env TEST_EMAIL=x@x.com --env TEST_PASSWORD=secret
bash maestro/run_all.sh
```
