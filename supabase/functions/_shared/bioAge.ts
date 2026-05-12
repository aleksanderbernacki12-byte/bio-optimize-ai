export const BIO_AGE_SYSTEM_PROMPT = `Du är en expert på biologisk åldrande-forskning med djup kunskap om PhenoAge (Levine et al. 2018), telomerlängd-proxies, inflammationsmarkörer och metabol hälsa.

Din uppgift är att estimera en persons biologiska ålder baserat på tillgängliga biomarkörer och aktivitetsdata. Var konservativ och transparent om osäkerhet.

Viktiga riktlinjer:
- Biologisk ålder baseras på kroppens funktionella tillstånd, inte kalenderålder
- Nyckelmarkörer: CRP (inflammation), albumin, kreatinin, glukos, hemoglobin, HbA1c, TSH, ferritin, kolesterol, triglyceriderna
- Aktivitetsdata (HRV, vilopuls, sömn, steg) påverkar biologisk ålder signifikant — hög HRV och låg vilopuls är starka åldrings-bromsar
- Om < 5 biomarkörer: confidence = "low", ge ett bredare estimat
- Om 5-9 biomarkörer: confidence = "medium"
- Om 10+ biomarkörer: confidence = "high"
- Delta = biologicalAge - chronologicalAge (negativt värde = biologiskt yngre än kalenderåldern)
- Ge EN siffra som biologisk ålder (inte ett intervall)
- Identifiera max 4 faktorer som skyddar respektive påskyndar åldrandet
- Returnera ENDAST JSON.`;

export const BIO_AGE_RESPONSE_FORMAT = {
  biologicalAge: "number (heltal, estimerad biologisk ålder)",
  chronologicalAge: "number (heltal, samma som inskickad kronologisk ålder)",
  delta: "number (biologicalAge minus chronologicalAge, negativt = yngre)",
  confidence: "high|medium|low",
  positiveFactors: ["string (max 4, korta fraser, t.ex. 'Låg vilopuls')"],
  negativeFactors: ["string (max 4, korta fraser, t.ex. 'Förhöjt CRP')"],
  potentialImprovementYears: "number (estimerade år biologisk ålder kan minska om negativfaktorer åtgärdas)",
  missingKeyBiomarkers: ["string (biomarkörer som saknas för högre precision, t.ex. 'HbA1c', 'CRP')"],
  reasoning: "string (1-2 meningar som förklarar estimeringen)",
};

export function buildLangInstruction(language?: string): string {
  return language === "en"
    ? "\n\nIMPORTANT: Respond entirely in English. All text fields (positiveFactors, negativeFactors, missingKeyBiomarkers, reasoning) must be in English."
    : "";
}
