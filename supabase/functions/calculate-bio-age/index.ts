// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import OpenAI from "https://esm.sh/openai@4";
import { BIO_AGE_SYSTEM_PROMPT, BIO_AGE_RESPONSE_FORMAT, buildLangInstruction } from "../_shared/bioAge.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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
      language?: string;
    };

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: BIO_AGE_SYSTEM_PROMPT + buildLangInstruction(input.language) },
        {
          role: "user",
          content: JSON.stringify({
            chronologicalAge: input.chronologicalAge,
            sex: input.sex ?? "okänt",
            heightCm: input.heightCm,
            weightKg: input.weightKg,
            biomarkers: input.biomarkers,
            activityLast7Days: input.activityLast7Days,
            format: BIO_AGE_RESPONSE_FORMAT,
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
