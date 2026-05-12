// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import OpenAI from "https://esm.sh/openai@4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const INTERVENTION_SYSTEM_PROMPT = `Du är en expert på preventiv medicin och biokemi. Din uppgift är att förklara vad forskningen säger om ett specifikt blodvärde och hur det kan optimeras.

Riktlinjer:
- Fokusera på livsstilsinterventioner med starkt vetenskapligt stöd
- Var konkret och specifik (t.ex. "150 min aerob träning/vecka" istället för "träna mer")
- Ge max 4 interventioner, sorterade efter effektstyrka
- timelineWeeks = typisk tid för mätbar förbättring
- evidenceLevel: "strong" = RCT-stöd, "moderate" = observationsstudier, "limited" = preliminära data
- Skriv på svenska
- Returnera ENDAST JSON`;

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
      displayName: string;
      value: number;
      unit: string;
      referenceMin: number;
      referenceMax: number;
      direction: "too_high" | "too_low";
      language?: string;
    };

    const langInstruction = input.language === "en"
      ? "\n\nIMPORTANT: Respond entirely in English. All text fields (mechanism, interventions) must be in English."
      : "";

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: INTERVENTION_SYSTEM_PROMPT + langInstruction },
        {
          role: "user",
          content: JSON.stringify({
            biomarker: input.displayName,
            currentValue: `${input.value} ${input.unit}`,
            referenceRange: `${input.referenceMin}–${input.referenceMax} ${input.unit}`,
            status: input.direction === "too_high" ? "förhöjt" : "lågt",
            format: {
              mechanism: "string (1–2 meningar: varför detta värde påverkar biologisk ålder och hälsa)",
              interventions: ["string (konkret livsstilsintervention med dos/intensitet)"],
              timelineWeeks: "number (typiska veckor till mätbar förbättring)",
              evidenceLevel: "strong|moderate|limited",
            },
          }),
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 500,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error("Inget svar från interventions-tjänsten.");

    return new Response(content, {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message ?? "Okänt fel" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
