export type HealthCategory =
  | "iron"
  | "vitamins"
  | "hormones"
  | "inflammation"
  | "metabolic"
  | "cardiovascular";

export type CategoryScore = {
  category: HealthCategory;
  label: string;
  score: number;
  color: string;
  count: number;
};

const CATEGORY_META: Record<HealthCategory, { label: string; color: string }> = {
  iron: { label: "Järn & blod", color: "#fb923c" },
  vitamins: { label: "Vitaminer", color: "#34d399" },
  hormones: { label: "Hormoner", color: "#c084fc" },
  inflammation: { label: "Inflammation", color: "#f87171" },
  metabolic: { label: "Metabolism", color: "#fbbf24" },
  cardiovascular: { label: "Hjärta & kärl", color: "#00E5C7" },
};

const CATEGORY_ORDER: HealthCategory[] = [
  "cardiovascular",
  "metabolic",
  "iron",
  "hormones",
  "inflammation",
  "vitamins",
];

function scoreBiomarker(value: number, refMin: number, refMax: number): number {
  if (refMin >= refMax) return 100;
  if (value >= refMin && value <= refMax) return 100;
  const rangeWidth = refMax - refMin;
  const distance = value < refMin ? refMin - value : value - refMax;
  const deviation = distance / rangeWidth;
  return Math.max(0, Math.round(100 - deviation * 60));
}

export function computeCategoryScores(
  rows: Array<{
    value: number;
    reference_min: number;
    reference_max: number;
    category: string;
  }>
): CategoryScore[] {
  const groups: Partial<Record<HealthCategory, number[]>> = {};

  for (const row of rows) {
    const cat = row.category as HealthCategory;
    if (!CATEGORY_META[cat]) continue;
    if (!groups[cat]) groups[cat] = [];
    groups[cat]!.push(scoreBiomarker(row.value, row.reference_min, row.reference_max));
  }

  return CATEGORY_ORDER.filter((cat) => groups[cat] && groups[cat]!.length > 0).map((cat) => {
    const scores = groups[cat]!;
    const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    return {
      category: cat,
      label: CATEGORY_META[cat].label,
      score: avg,
      color: CATEGORY_META[cat].color,
      count: scores.length,
    };
  });
}
