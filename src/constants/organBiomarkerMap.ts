import type { BiomarkerCategory } from "../types";

export type OrganId =
  | "heart"
  | "liver"
  | "kidneys"
  | "thyroid"
  | "adrenals"
  | "blood"
  | "immune"
  | "brain";

export type OrganStatus = "normal" | "warning" | "critical" | "noData";

export const ORGAN_BIOMARKER_MAP: Record<OrganId, string[]> = {
  heart:    ["totalCholesterol", "cholesterol", "ldl", "hdl", "triglycerides", "apoB", "apoA1", "lipoproteinA", "nonHdlCholesterol", "vldl"],
  liver:    ["alt", "ast", "bilirubin", "albumin", "ggt", "alp", "ldh", "totalProtein"],
  kidneys:  ["creatinine", "bun", "gfr", "egfr", "uricAcid"],
  thyroid:  ["tsh", "t3", "t4", "freeT3", "freeT4"],
  adrenals: ["cortisol", "dhea", "dheas"],
  blood:    ["hemoglobin", "ferritin", "iron", "rbc", "wbc", "mch", "mcv", "mchc", "platelets", "transferrin", "transferrinSaturation", "reticulocytes", "neutrophils", "lymphocytes"],
  immune:   ["crp", "hsCrp", "esr", "il6", "tnfAlpha", "fibrinogen", "homocysteine"],
  brain:    ["glucose", "fastingGlucose", "hba1c", "insulin", "homa", "igf1", "vitaminB12", "vitaminB9", "folate"],
};

export const ORGAN_I18N_KEY: Record<OrganId, string> = {
  heart:    "organs.heart",
  liver:    "organs.liver",
  kidneys:  "organs.kidneys",
  thyroid:  "organs.thyroid",
  adrenals: "organs.adrenals",
  blood:    "organs.blood",
  immune:   "organs.immune",
  brain:    "organs.brain",
};

export const ORGAN_CATEGORY: Record<OrganId, BiomarkerCategory> = {
  heart:    "cardiovascular",
  liver:    "metabolic",
  kidneys:  "metabolic",
  thyroid:  "hormones",
  adrenals: "hormones",
  blood:    "iron",
  immune:   "inflammation",
  brain:    "metabolic",
};

export const ORGAN_STATUS_COLORS: Record<OrganStatus, string> = {
  normal:   "#00E5C7",
  warning:  "#F59E0B",
  critical: "#ff5d6c",
  noData:   "#2a2b35",
};

export const ALL_ORGAN_IDS: OrganId[] = [
  "heart", "liver", "kidneys", "thyroid", "adrenals", "blood", "immune", "brain",
];
