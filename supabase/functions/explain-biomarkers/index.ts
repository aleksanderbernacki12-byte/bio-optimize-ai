// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import OpenAI from "https://esm.sh/openai@4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const EXPLAIN_SYSTEM_PROMPT = `Du är en kunnig vän med medicinsk utbildning som förklarar blodprovsresultat på vanlig svenska.

För varje avvikande biomarkör ska du:
1. Skriva EN mening som förklarar vad det faktiska värdet innebär (nämn siffran och vad normalt är)
2. Skriva EN konkret åtgärd som personen kan ta idag (kost, tillskott, livsstil — var specifik)

Var direkt och konkret. Inga medicinska disclaimers. Inga fraser som "tala med din läkare".
Returnera ENDAST JSON.`;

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
    const { biomarkers, labels, language } = await req.json() as {
      biomarkers: Array<{
        name: string; value: number; unit: string;
        referenceMin: number; referenceMax: number;
      }>;
      labels: Record<string, string>;
      language?: string;
    };

    const langInstruction = language === "en"
      ? "\n\nIMPORTANT: Respond entirely in English. All text fields (explanation, action) must be in English."
      : "";

    const abnormal = biomarkers.filter(
      (b) => b.value < b.referenceMin || b.value > b.referenceMax
    );
    if (abnormal.length === 0) {
      return new Response(JSON.stringify({ explanations: {} }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const input = abnormal.map((b) => ({
      key: b.name,
      label: labels[b.name] ?? b.name,
      value: b.value,
      unit: b.unit,
      referenceMin: b.referenceMin,
      referenceMax: b.referenceMax,
      direction: b.value < b.referenceMin ? "för lågt" : "för högt",
    }));

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: EXPLAIN_SYSTEM_PROMPT + langInstruction },
        {
          role: "user",
          content: JSON.stringify({
            avvikande_biomarkörer: input,
            format: {
              explanations: {
                "<biomarker_key>": {
                  explanation: "EN mening om vad värdet innebär (nämn siffran)",
                  action: "EN konkret åtgärd (kost, tillskott eller livsstil)",
                },
              },
            },
          }),
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 1000,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      return new Response(JSON.stringify({ explanations: {} }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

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
