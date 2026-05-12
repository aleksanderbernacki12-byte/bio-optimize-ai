// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import OpenAI from "https://esm.sh/openai@4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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

  try {
    const input = await req.json() as {
      chronologicalAge: number;
      sex: string | null;
      heightCm: number | null;
      weightKg: number | null;
      biomarkers: any[];
      activityLast7Days: any[];
    };

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: BIO_AGE_SYSTEM_PROMPT },
        {
          role: "user",
          content: JSON.stringify({
            chronologicalAge: input.chronologicalAge,
            sex: input.sex ?? "okänt",
            heightCm: input.heightCm,
            weightKg: input.weightKg,
            biomarkers: input.biomarkers,
            activityLast7Days: input.activityLast7Days,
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
    if (!content) throw new Error("Inget svar från biologisk-ålder-tjänsten.");

    const parsed = JSON.parse(content);
    parsed.chronologicalAge = input.chronologicalAge;

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message ?? "Okänt fel" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
