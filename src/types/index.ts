export type BiomarkerCategory =
  | "iron"
  | "vitamins"
  | "hormones"
  | "inflammation"
  | "metabolic"
  | "cardiovascular";

export interface BiomarkerLog {
  id: string;
  userId: string;
  category: BiomarkerCategory;
  name: string;
  value: number;
  unit: string;
  referenceMin: number;
  referenceMax: number;
  testedAt: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  hrv: number | null;
  restingHeartRate: number | null;
  sleepHours: number | null;
  sleepQuality: number | null;
  steps: number | null;
  activeCalories: number | null;
  recordedAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  dateOfBirth: string;
  biologicalSex: "male" | "female" | "other";
  heightCm: number;
  weightKg: number;
  createdAt: string;
}

export interface CoachingInsight {
  id: string;
  userId: string;
  title: string;
  body: string;
  category: "training" | "nutrition" | "recovery" | "sleep" | "correlation";
  priority: "low" | "medium" | "high";
  basedOnBiomarkers: string[];
  generatedAt: string;
}

export type OcrBiomarker = Omit<BiomarkerLog, "id" | "userId" | "createdAt" | "testedAt"> & {
  testedAt?: string;
};

export interface OcrScanResult {
  biomarkers: OcrBiomarker[];
  rawText: string;
  confidence: number;
}

export type HealthDocumentType =
  | "blood_test"
  | "hormone_panel"
  | "urine_analysis"
  | "ekg"
  | "sleep_report"
  | "dxa_scan"
  | "microbiome"
  | "radiology"
  | "journal"
  | "other";

export interface ExtractedMetric {
  name: string;
  displayName: string;
  valueNumeric: number | null;
  valueText: string | null;
  unit: string | null;
  referenceMin: number | null;
  referenceMax: number | null;
  referenceText: string | null;
  isAbnormal: boolean;
  category: string;
}

export interface BioAgeResult {
  biologicalAge: number;
  chronologicalAge: number;
  delta: number;
  confidence: "high" | "medium" | "low";
  positiveFactors: string[];
  negativeFactors: string[];
  potentialImprovementYears: number;
  missingKeyBiomarkers: string[];
  reasoning: string;
}

export interface HealthDocumentScanResult {
  documentType: HealthDocumentType;
  documentDate: string | null;
  aiSummary: string;
  metrics: ExtractedMetric[];
  rawText: string;
  confidence: number;
  biomarkers: OcrBiomarker[];
}
