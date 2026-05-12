type Sex = "male" | "female" | "other";

interface RangeSpec {
  unitPatterns: string[];
  male: { min: number; max: number };
  female: { min: number; max: number };
}

// Sex-adjusted reference ranges for biomarkers where sex makes a clinically meaningful difference.
// Units: Swedish/European SI standard. Pattern matching is case-insensitive, trimmed.
const SEX_ADJUSTED: Record<string, RangeSpec> = {
  hemoglobin: {
    unitPatterns: ["g/l"],
    male: { min: 130, max: 170 },
    female: { min: 120, max: 160 },
  },
  hematocrit: {
    unitPatterns: ["%"],
    male: { min: 40, max: 52 },
    female: { min: 36, max: 48 },
  },
  ferritin: {
    unitPatterns: ["µg/l", "ug/l", "ng/ml", "μg/l"],
    male: { min: 30, max: 300 },
    female: { min: 13, max: 150 },
  },
  rbc: {
    unitPatterns: ["10¹²/l", "10^12/l", "×10¹²/l", "*10^12/l", "t/l"],
    male: { min: 4.2, max: 5.7 },
    female: { min: 3.9, max: 5.2 },
  },
  creatinine: {
    unitPatterns: ["µmol/l", "umol/l", "μmol/l"],
    male: { min: 60, max: 105 },
    female: { min: 45, max: 90 },
  },
  uricAcid: {
    unitPatterns: ["µmol/l", "umol/l", "μmol/l"],
    male: { min: 210, max: 430 },
    female: { min: 150, max: 360 },
  },
  hdl: {
    unitPatterns: ["mmol/l"],
    male: { min: 1.0, max: 2.2 },
    female: { min: 1.2, max: 2.5 },
  },
  testosterone: {
    unitPatterns: ["nmol/l"],
    male: { min: 9.0, max: 35.0 },
    female: { min: 0.4, max: 2.5 },
  },
  estradiol: {
    unitPatterns: ["pmol/l"],
    male: { min: 40, max: 160 },
    female: { min: 100, max: 600 },
  },
  shbg: {
    unitPatterns: ["nmol/l"],
    male: { min: 18, max: 54 },
    female: { min: 40, max: 120 },
  },
  igf1: {
    unitPatterns: ["nmol/l", "µg/l", "ug/l", "ng/ml", "μg/l"],
    male: { min: 12, max: 30 },
    female: { min: 10, max: 28 },
  },
  transferrinSaturation: {
    unitPatterns: ["%"],
    male: { min: 20, max: 50 },
    female: { min: 15, max: 45 },
  },
};

function unitMatches(biomarkerUnit: string, patterns: string[]): boolean {
  const normalized = biomarkerUnit.trim().toLowerCase();
  return patterns.some((p) => normalized === p);
}

export function getPersonalizedRange(
  name: string,
  unit: string,
  sex: Sex
): { min: number; max: number } | null {
  const spec = SEX_ADJUSTED[name];
  if (!spec) return null;
  if (!unitMatches(unit, spec.unitPatterns)) return null;
  if (sex === "male") return spec.male;
  if (sex === "female") return spec.female;
  return {
    min: Math.min(spec.male.min, spec.female.min),
    max: Math.max(spec.male.max, spec.female.max),
  };
}

export function calcAge(dateOfBirth: string): number {
  const today = new Date();
  const birth = new Date(dateOfBirth);
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}
