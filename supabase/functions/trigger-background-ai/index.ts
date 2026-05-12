// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import OpenAI from "https://esm.sh/openai@4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const COACHING_SYSTEM_PROMPT = `Du är en kunnig vän med medicinsk utbildning som analyserar blodprov och aktivitetsdata och ger konkreta, personliga råd på vanlig svenska.

För varje insikt ska du:
1. Nämna det faktiska värdet och vad som är normalt (t.ex. "ditt ferritin är 8 µg/L, normalt är 15–200")
2. Förklara vad avvikelsen innebär i praktiken (energi, sömn, prestation, återhämtning)
3. Ge EN specifik åtgärd — kost, tillskott eller livsstilsförändring med konkreta detaljer (dos, frekvens, mängd)

Fokusera på kost, träning, sömn och återhämtning. Var direkt och specifik. Inga disclaimers. Inga fraser som "tala med din läkare".
Returnera ENDAST JSON.`;

const CORRELATION_SYSTEM_PROMPT = `Du är en erfaren funktionsmedicinsk läkare. Analysera följande biomarkörer och identifiera 2–4 kliniskt meningsfulla samband eller mönster.

Fokusera på:
- HPA-axeln: kortisolbelastning i relation till könshormoner (testosteron, östrogen, DHEA)
- Näringsstatus som påverkar varandra (t.ex. järn + B12 + ferritin, D-vitamin + magnesium)
- Inflammationsmarkörer i relation till metabola värden (hs-CRP + blodsocker + triglycerider)
- Blodvärden i relation till aktivitetsdata (HRV, sömn, vilopuls) om tillgängligt

Varje samband ska förklara VARFÖR de hänger ihop och ge EN konkret åtgärd. Max 80 ord per insikt. Inga disclaimers. Inga fraser som "tala med din läkare".
Svara alltid på svenska. Returnera ENDAST JSON.`;

const BIO_AGE_SYSTEM_PROMPT = `Du är en expert på biologisk åldrande-forskning med djup kunskap om PhenoAge (Levine et al. 2018), telomerlängd-proxies, inflammationsmarkörer och metabol hälsa.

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

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const userId = user.id;

  try {
    const { biomarkers, language } = await req.json() as { biomarkers: any[]; language?: string };

    if (!Array.isArray(biomarkers) || biomarkers.length < 3) {
      return new Response(JSON.stringify({ ok: true, skipped: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch supporting data from DB in parallel
    const [profileResult, activityResult] = await Promise.all([
      supabase
        .from("user_profiles")
        .select("full_name, date_of_birth, biological_sex, height_cm, weight_kg")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("activity_logs")
        .select("hrv, resting_heart_rate, sleep_hours, steps, active_calories, recorded_at")
        .eq("user_id", userId)
        .order("recorded_at", { ascending: false })
        .limit(7),
    ]);

    const profile = profileResult.data;
    const activityLogs = activityResult.data ?? [];

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });

    // Run coaching, correlations, and bio-age in parallel
    await Promise.allSettled([
      runCoaching(openai, supabase, userId, biomarkers, activityLogs, profile, language),
      runCorrelations(openai, supabase, userId, biomarkers, activityLogs, profile, language),
      runBioAge(openai, supabase, userId, biomarkers, activityLogs, profile, language),
    ]);

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch {
    // Silent — background task, never surface errors to client
    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function runCoaching(
  openai: OpenAI,
  supabase: any,
  userId: string,
  biomarkers: any[],
  activityLogs: any[],
  profile: any,
  language?: string
) {
  const langInstruction = language === "en"
    ? "\n\nIMPORTANT: Respond entirely in English. All text fields (title, body) must be in English."
    : "";
  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: COACHING_SYSTEM_PROMPT + langInstruction },
      {
        role: "user",
        content: JSON.stringify({
          profile: profile ?? null,
          biomarkers,
          activity: activityLogs,
          request: "Generera 3 konkreta, prioriterade insikter. Varje insikt MÅSTE nämna det faktiska biomarkörsvärdet och normalvärdet, samt ge EN specifik åtgärd med detaljer (dos, frekvens eller mängd).",
          format: {
            insights: [{
              title: "string (kort rubrik, max 8 ord)",
              body: "string (nämn faktiskt värde + normalvärde + förklaring + EN konkret åtgärd, max 120 ord)",
              category: "training|nutrition|recovery|sleep",
              priority: "low|medium|high",
              basedOnBiomarkers: ["string"],
            }],
          },
        }),
      },
    ],
    response_format: { type: "json_object" },
    max_tokens: 1500,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) return;

  const parsed = JSON.parse(content) as { insights: any[] };
  if (!parsed.insights?.length) return;

  const rows = parsed.insights.map((i: any) => ({
    user_id: userId,
    title: i.title,
    body: i.body,
    category: i.category,
    priority: i.priority,
    based_on_biomarkers: i.basedOnBiomarkers ?? [],
  }));

  await supabase.from("coaching_insights").insert(rows);
}

async function runCorrelations(
  openai: OpenAI,
  supabase: any,
  userId: string,
  biomarkers: any[],
  activityLogs: any[],
  profile: any,
  language?: string
) {
  const langInstruction = language === "en"
    ? "\n\nIMPORTANT: Respond entirely in English. All text fields (title, body) must be in English."
    : "";
  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: CORRELATION_SYSTEM_PROMPT + langInstruction },
      {
        role: "user",
        content: JSON.stringify({
          profile: profile ?? null,
          biomarkers,
          activityLogs,
          request: "Identifiera 2–4 kliniskt meningsfulla samband mellan biomarkörerna. Förklara sambandet och ge EN konkret åtgärd per samband.",
          format: {
            correlations: [{
              title: "string (kort rubrik om sambandet, max 8 ord)",
              body: "string (förklara sambandet med faktiska värden + varför de hänger ihop + EN åtgärd, max 80 ord)",
              priority: "low|medium|high",
              basedOnBiomarkers: ["markör1", "markör2"],
            }],
          },
        }),
      },
    ],
    response_format: { type: "json_object" },
    max_tokens: 1200,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) return;

  const parsed = JSON.parse(content) as { correlations: any[] };
  if (!parsed.correlations?.length) return;

  const rows = parsed.correlations.map((c: any) => ({
    user_id: userId,
    title: c.title,
    body: c.body,
    category: "correlation",
    priority: c.priority,
    based_on_biomarkers: c.basedOnBiomarkers ?? [],
  }));

  await supabase.from("coaching_insights").insert(rows);
}

async function runBioAge(
  openai: OpenAI,
  supabase: any,
  userId: string,
  biomarkers: any[],
  activityLogs: any[],
  profile: any,
  language?: string
) {
  if (!profile?.date_of_birth) return;

  const chronologicalAge = Math.floor(
    (Date.now() - new Date(profile.date_of_birth).getTime()) / (1000 * 60 * 60 * 24 * 365.25)
  );

  const langInstruction = language === "en"
    ? "\n\nIMPORTANT: Respond entirely in English. All text fields (positiveFactors, negativeFactors, missingKeyBiomarkers, reasoning) must be in English."
    : "";
  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: BIO_AGE_SYSTEM_PROMPT + langInstruction },
      {
        role: "user",
        content: JSON.stringify({
          chronologicalAge,
          sex: profile.biological_sex ?? "okänt",
          heightCm: profile.height_cm ?? null,
          weightKg: profile.weight_kg ?? null,
          biomarkers,
          activityLast7Days: activityLogs,
          format: {
            biologicalAge: "number (heltal, estimerad biologisk ålder)",
            chronologicalAge: "number (heltal, samma som inskickad kronologisk ålder)",
            delta: "number (biologicalAge minus chronologicalAge, negativt = yngre)",
            confidence: "high|medium|low",
            positiveFactors: ["string (max 4, svenska, korta fraser, t.ex. 'Låg vilopuls')"],
            negativeFactors: ["string (max 4, svenska, korta fraser, t.ex. 'Förhöjt CRP')"],
            potentialImprovementYears: "number (estimerade år biologisk ålder kan minska om negativfaktorer åtgärdas)",
            missingKeyBiomarkers: ["string (biomarkörer som saknas för högre precision, t.ex. 'HbA1c', 'CRP')"],
            reasoning: "string (1-2 meningar på svenska som förklarar estimeringen)",
          },
        }),
      },
    ],
    response_format: { type: "json_object" },
    max_tokens: 800,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) return;

  const result = JSON.parse(content);

  await supabase.from("bio_age_estimates").delete().eq("user_id", userId);
  await supabase.from("bio_age_estimates").insert({
    user_id: userId,
    biological_age: result.biologicalAge,
    chronological_age: chronologicalAge,
    delta: result.delta,
    confidence: result.confidence,
    positive_factors: result.positiveFactors ?? [],
    negative_factors: result.negativeFactors ?? [],
    potential_improvement_years: result.potentialImprovementYears ?? 0,
    missing_key_biomarkers: result.missingKeyBiomarkers ?? [],
    reasoning: result.reasoning ?? "",
  });
}
