# OpenAI-tjänster & Edge Functions

## Tjänster (`src/services/openai/`)

| Fil | Funktioner |
|---|---|
| `ocr.ts` | `extractHealthDocument(base64, mimeType, documentTypeHint?)` → `HealthDocumentScanResult` |
| `ocr.ts` | `extractBiomarkersFromImage(base64, mimeType)` → `OcrScanResult` (legacy) |
| `explain.ts` | `explainAbnormalBiomarkers(biomarkers[])` → `Record<name, BiomarkerExplanation>` |
| `explain.ts` | `explainAbnormalMetrics(metrics[])` — adapter för `ExtractedMetric[]` |
| `coaching.ts` | `generateCoachingInsights(input)` + `triggerBackgroundCoaching(userId, biomarkers, profile?)` |
| `correlations.ts` | `triggerCorrelationAnalysis()` — **no-op stub**; körs av `trigger-background-ai` |
| `bioAge.ts` | `calculateBiologicalAge(input)` + `getBiomarkerIntervention(input)` + `triggerBioAgeCalculation()` (no-op) |

**Mönster:** system-prompt (svenska) → JSON user-message → `gpt-4o` med `response_format: json_object` → parse → returnera.
`trigger*`-funktioner är fire-and-forget wrappers som sparar till Supabase och aldrig kastar fel.
**Språkstöd:** Alla service-filer importerar `i18n` och skickar `language: lang()` till edge functions. `lang()` returnerar `i18n.language ?? "sv"`.

## Edge Functions (`supabase/functions/`)

| Funktion | Beskrivning |
|---|---|
| `analyze-document` | GPT-4o Vision OCR → `HealthDocumentScanResult` |
| `explain-biomarkers` | Förklarar avvikande biomarkörer |
| `generate-coaching` | Genererar 3 coaching-insikter |
| `get-intervention` | Interventionsplan för enskild biomarkör |
| `calculate-bio-age` | Beräknar biologisk ålder, returnerar JSON direkt |
| `trigger-background-ai` | Fire-and-forget: coaching + korrelationer + bio-ålder parallellt, sparar till DB |
| `delete-user` | GDPR-kontoborttagning: verifierar JWT → `supabase.auth.admin.deleteUser()` via service role key |

Alla functions accepterar `language?: string` i request body.
**Delad kod:** `supabase/functions/_shared/bioAge.ts` — `BIO_AGE_SYSTEM_PROMPT`, `BIO_AGE_RESPONSE_FORMAT`, `buildLangInstruction()`. Supabase bundlar `_shared/` automatiskt.

```bash
supabase functions deploy <function-name>
supabase functions deploy calculate-bio-age trigger-background-ai  # flera samtidigt
```
