import { supabase } from "../supabase/client";
import type { BiomarkerLog, ActivityLog, CoachingInsight, OcrBiomarker } from "../../types";
import i18n from "../../i18n";

function lang() { return i18n.language ?? "sv"; }

interface UserProfile {
  full_name?: string;
  date_of_birth?: string;
  biological_sex?: string;
  height_cm?: number;
  weight_kg?: number;
}

interface CoachingInput {
  recentBiomarkers: BiomarkerLog[];
  recentActivity: ActivityLog[];
  profile?: UserProfile;
}

export async function generateCoachingInsights(
  input: CoachingInput
): Promise<CoachingInsight[]> {
  const { data, error } = await supabase.functions.invoke("generate-coaching", {
    body: {
      biomarkers: input.recentBiomarkers,
      activityLogs: input.recentActivity,
      profile: input.profile ?? null,
      language: lang(),
    },
  });

  if (error) throw new Error(error.message ?? i18n.t("coaching.noResponse"));

  const parsed = data as { insights: Omit<CoachingInsight, "id" | "userId" | "generatedAt">[] };
  if (!parsed.insights?.length) throw new Error(i18n.t("coaching.parseError"));

  return parsed.insights.map((insight, i) => ({
    ...insight,
    id: `local-${Date.now()}-${i}`,
    userId: "",
    generatedAt: new Date().toISOString(),
  }));
}

export async function triggerBackgroundCoaching(
  _userId: string,
  biomarkers: OcrBiomarker[],
  profile?: UserProfile
): Promise<void> {
  supabase.functions
    .invoke("trigger-background-ai", { body: { biomarkers, profile, language: lang() } })
    .catch(() => {});
}
