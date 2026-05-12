import type { OcrBiomarker } from "../../types";

interface UserProfile {
  full_name?: string;
  date_of_birth?: string;
  biological_sex?: string;
  height_cm?: number;
  weight_kg?: number;
}

// Correlation analysis is now handled by trigger-background-ai Edge Function,
// which is called from triggerBackgroundCoaching. This file is kept for
// backwards compatibility of imports in ResultsScreen.
export async function triggerCorrelationAnalysis(
  _userId: string,
  _biomarkers: OcrBiomarker[],
  _profile?: UserProfile
): Promise<void> {
  // No-op: handled by trigger-background-ai called from triggerBackgroundCoaching
}
