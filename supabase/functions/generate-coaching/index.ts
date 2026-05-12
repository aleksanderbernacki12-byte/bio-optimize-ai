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
    const { biomarkers, activityLogs, profile, language } = await req.json() as {
      biomarkers: any[];
      activityLogs: any[];
      profile?: any;
      language?: string;
    };

    const langInstruction = language === "en"
      ? "\n\nIMPORTANT: Respond entirely in English. All text fields (title, body) must be in English."
      : "";

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });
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
    if (!content) throw new Error("Inget svar från coaching-tjänsten.");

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
