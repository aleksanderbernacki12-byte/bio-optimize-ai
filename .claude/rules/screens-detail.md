# Skärm-detaljer

## OnboardingScreen

Sju slides: `welcome → howto → name → dob → sex → height → weight`

- Slides 0–1: infodiabilder, ingen validering, ingen bakknapp, räknare `"01/02"` / `"02/02"`
- Slides 2–6: profilsteg, validering krävs, bakknapp synlig, räknare `"1/5"` … `"5/5"`

**Validering:**
| Slide | Kontroll |
|---|---|
| `name` | `full_name.trim()` ej tom |
| `dob` | regex `/^\d{4}-\d{2}-\d{2}$/` |
| `sex` | `"male"` / `"female"` / `"other"` |
| `height` | 50–280 cm |
| `weight` | 20–500 kg |

Sista slide: GDPR-checkbox krävs. `finish()` → upsert `user_profiles` → `markOnboardingDone()` → SecureStore gdpr_consent → `navigation.replace("Tabs")`.
`FlatList`: `scrollEnabled={false}`, scrollning sker programmatiskt via `listRef.current?.scrollToIndex()`.

---

## ResultsScreen — dubbelt display-läge

**Läge A** (`blood_test` / `hormone_panel`): BioRefBar-UI, kategorigruppering, AI-förklaringar. Läser `scanResult.biomarkers`.
**Läge B** (alla andra typer): MetricCard-UI, `aiSummary`-kort, metrics-lista, avvikande-badge. Läser `scanResult.metrics`.

### saveResults() — persisteringslogik
```
blood_test / hormone_panel  →  biomarker_logs[] + health_documents + health_metrics[]
                               + triggerBackgroundCoaching() + triggerCorrelationAnalysis()
Alla andra typer            →  health_documents + health_metrics[]
```

**Cache-invalidering efter spara:**
- `health_documents` (alltid)
- `home_recent_docs` (alltid)
- `biomarker_logs` (endast blood_test/hormone_panel)

---

## BodyMap

**Filer:**
- `src/constants/organBiomarkerMap.ts` — `OrganId`, `OrganStatus`, `ORGAN_BIOMARKER_MAP`, `ORGAN_I18N_KEY`, `ORGAN_CATEGORY`, `ORGAN_STATUS_COLORS`, `ALL_ORGAN_IDS`
- `src/components/BodyMap.tsx` — SVG-komponent, ViewBox `0 0 170 280`
- `src/screens/BodyMapScreen.tsx` — hämtar `biomarker_logs` + `user_profile`, beräknar status

**Organ → BiomarkerCategory:**
| OrganId | Kategori |
|---|---|
| `heart` | `cardiovascular` |
| `liver`, `kidneys`, `brain` | `metabolic` |
| `thyroid`, `adrenals` | `hormones` |
| `blood` | `iron` |
| `immune` | `inflammation` |

**Statuslogik (`computeOrganStatus`):**
1. `"critical"` — ≥1 biomarkör >20% utanför intervall
2. `"warning"` — ≥1 utanför intervall ELLER negativ trend >15%
3. `"normal"` — alla inom intervall
4. `"noData"` — inga logs

**Animering:** `AnimatedG = Animated.createAnimatedComponent(G)` — Reanimated är borttaget, använd React Natives inbyggda `Animated`. Puls-hook `usePulse()` loopar opacity 0.88→0.25→0.88 (700ms) för `"critical"`.
**Kroppsmodeller:** `MALE_BODY_PATH` / `FEMALE_BODY_PATH`. `"other"` → female.

---

## TrendScreen

Biomarkörhistorik med aktivitetsoverlay (HRV, vilopuls, sömn, steg) som streckad amber-linje i samma SVG-graf.
X-axel är datumbaserad (inte index-baserad) för att hantera glesa biomarkörpunkter + täta aktivitetsloggar.
Pearson-korrelation beräknas mot närmaste aktivitetslogg ±7 dagar. Visas om n ≥ 3 matchade par.

---

## LegalScreen

`type`-param styr vilken text som renderas:
| type | i18n-nyckel |
|---|---|
| `"disclaimer"` | `legal.disclaimerTitle` / `legal.disclaimerFull` |
| `"privacy"` | `legal.privacyTitle` / `legal.privacyFull` |
| `"terms"` | `legal.termsTitle` / `legal.termsFull` |

**AuthScreen** saknar navigation-prop (renderas utanför NavigationContainer) — använder `Linking.openURL()` för juridiklänkar.

---

## Personaliserade referensintervall

`getPersonalizedRange(name, unit, sex)` i `src/services/referenceRanges.ts` — könsanpassade intervall för hemoglobin, hematokrit, ferritin m.fl. Används i ResultsScreen för BioRefBar och avvikande-status.
