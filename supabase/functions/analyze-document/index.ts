// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import OpenAI from "https://esm.sh/openai@4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const HEALTH_DOCUMENT_SYSTEM_PROMPT = `Du är en medicinsk dataextraherare. Analysera hälsodokumentet och returnera ENDAST ett JSON-objekt.

Steg 1 — Identifiera dokumenttypen:
- "blood_test": Blodprov från laboratorium (Hb, ferritin, TSH, kolesterol osv.)
- "hormone_panel": Hormonpanel (testosteron, östrogen, kortisol, DHEA osv.)
- "urine_analysis": Urinanalys (pH, protein, glukos, leukocyter osv.)
- "ekg": EKG/hjärtundersökning (PR-intervall, QRS-duration, hjärtrytm osv.)
- "sleep_report": Sömnrapport (sömnpoäng, sömnfaser, HRV osv.)
- "dxa_scan": DXA-kroppssammansättning (fettprocent, muskelmassa, bentäthet osv.)
- "microbiome": Mikrobiomanalys (bakteriekomposition, diversitetsindex osv.)
- "radiology": Röntgen, MRI eller CT-rapport (textbaserad radiologisk bedömning)
- "journal": Journalutdrag eller remissvar
- "other": Annat hälsodokument

Steg 2 — Extrahera ALLA mätvärden och datapunkter:
- Kvantitativa värden: sätt valueNumeric och unit, sätt referenceMin/referenceMax om de finns
- Kvalitativa värden: sätt valueText och referenceText (t.ex. "negativ", "sinus rhythm")
- Markera isAbnormal: true om värdet avviker från referensintervallet eller är flaggat som avvikande
- Använd engelska camelCase för name (t.ex. "hemoglobin", "systolicBP", "fatPercentage")
- Använd svenska för displayName (t.ex. "Hemoglobin", "Systoliskt blodtryck", "Fettprocent")

Steg 3 — Skriv aiSummary: 2–3 meningar på vanlig svenska som sammanfattar dokumentet och de viktigaste fynden.

Steg 4 — För blood_test och hormone_panel ENBART: populera även biomarkers[]-arrayen med standardformat.
För alla andra dokumenttyper: sätt biomarkers: [].

Returnera JSON med exakt denna struktur:
{
  "documentType": "string",
  "documentDate": "ISO 8601 (null om ej angiven i dokumentet)",
  "aiSummary": "2–3 meningar på svenska",
  "rawText": "all text från dokumentet",
  "confidence": number (0–1),
  "metrics": [
    {
      "name": "string (camelCase, engelska)",
      "displayName": "string (läsbart, svenska)",
      "valueNumeric": number | null,
      "valueText": "string | null",
      "unit": "string | null",
      "referenceMin": number | null,
      "referenceMax": number | null,
      "referenceText": "string | null",
      "isAbnormal": boolean,
      "category": "string"
    }
  ],
  "biomarkers": [
    {
      "name": "string (camelCase, engelska)",
      "category": "iron|vitamins|hormones|inflammation|metabolic|cardiovascular",
      "value": number,
      "unit": "string",
      "referenceMin": number,
      "referenceMax": number,
      "testedAt": "ISO 8601"
    }
  ]
}`;

const OCR_SYSTEM_PROMPT = `Du är en medicinsk dataextraherare. Din uppgift är att analysera bilder/PDF:er av blodprovsresultat och extrahera biomarkördata i strukturerat JSON-format.

Returnera ENDAST ett JSON-objekt med denna struktur:
{
  "biomarkers": [
    {
      "name": "string (engelska, camelCase)",
      "category": "iron|vitamins|hormones|inflammation|metabolic|cardiovascular",
      "value": number,
      "unit": "string",
      "referenceMin": number,
      "referenceMax": number,
      "testedAt": "ISO 8601 date"
    }
  ],
  "rawText": "string",
  "confidence": number (0-1)
}

Viktig notering: Ge ALDRIG medicinska diagnoser. Extrahera endast rådata.`;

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

  // Verify JWT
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
    const { base64, mimeType, documentTypeHint, legacy, language } = await req.json() as {
      base64: string;
      mimeType: string;
      documentTypeHint?: string;
      legacy?: boolean;
      language?: string;
    };

    const langInstruction = language === "en"
      ? "\n\nIMPORTANT: Respond entirely in English. All text fields (displayName, aiSummary, valueText, referenceText) must be in English."
      : "";

    const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY") });

    if (legacy) {
      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: OCR_SYSTEM_PROMPT + langInstruction },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}`, detail: "high" } },
              { type: "text", text: "Extrahera alla biomarkördata från detta blodprovsdokument." },
            ] as any,
          },
        ],
        response_format: { type: "json_object" },
        max_tokens: 2000,
      });
      const content = response.choices[0]?.message?.content;
      if (!content) throw new Error("No response from OCR service");
      const parsed = JSON.parse(content);
      if (!Array.isArray(parsed.biomarkers) || parsed.biomarkers.length === 0) {
        throw new Error("Inga biomarkörer hittades. Försök med en tydligare bild.");
      }
      return new Response(JSON.stringify(parsed), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userText = documentTypeHint
      ? `Analysera detta hälsodokument och extrahera all relevant data. Tips: dokumentet är troligtvis av typen "${documentTypeHint}" — verifiera och justera om nödvändigt.`
      : "Analysera detta hälsodokument och extrahera all relevant data.";

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: HEALTH_DOCUMENT_SYSTEM_PROMPT + langInstruction },
        {
          role: "user",
          content: [
            { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}`, detail: "high" } },
            { type: "text", text: userText },
          ] as any,
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 3000,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error("Inget svar från analysen.");

    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed.metrics) || parsed.metrics.length === 0) {
      throw new Error("Inga datapunkter hittades. Kontrollera att dokumentet är ett hälsodokument.");
    }
    if (!Array.isArray(parsed.biomarkers)) parsed.biomarkers = [];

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
