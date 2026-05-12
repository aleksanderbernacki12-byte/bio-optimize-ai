export type BiomarkerImpact = {
  name: string;
  displayName: string;
  value: number;
  unit: string;
  referenceMin: number;
  referenceMax: number;
  deviationScore: number; // 0–100, higher = more deviated from optimal
  direction: "too_high" | "too_low" | "optimal";
};

export function computeBiomarkerImpacts(
  biomarkers: Array<{
    name: string;
    value: number;
    unit: string;
    reference_min: number;
    reference_max: number;
  }>,
  labels: Record<string, string>
): BiomarkerImpact[] {
  return biomarkers
    .map((b): BiomarkerImpact => {
      const { reference_min: refMin, reference_max: refMax, value } = b;
      const rangeWidth = refMax - refMin;

      let deviationScore = 0;
      let direction: BiomarkerImpact["direction"] = "optimal";

      if (rangeWidth > 0) {
        const center = (refMin + refMax) / 2;
        const halfRange = rangeWidth / 2;
        const distance = Math.abs(value - center);

        if (value < refMin) {
          direction = "too_low";
          // 50 at boundary, 100 at 1 range-width beyond
          deviationScore = Math.min(100, 50 + ((refMin - value) / halfRange) * 50);
        } else if (value > refMax) {
          direction = "too_high";
          deviationScore = Math.min(100, 50 + ((value - refMax) / halfRange) * 50);
        } else {
          direction = "optimal";
          // Within range: 0 at center, 49 at boundary
          deviationScore = Math.min(49, (distance / halfRange) * 49);
        }
      }

      return {
        name: b.name,
        displayName: labels[b.name] ?? b.name,
        value,
        unit: b.unit,
        referenceMin: refMin,
        referenceMax: refMax,
        deviationScore: Math.round(deviationScore),
        direction,
      };
    })
    .filter((b) => b.deviationScore >= 15)
    .sort((a, b) => b.deviationScore - a.deviationScore)
    .slice(0, 6);
}

export function deviationColor(score: number): string {
  if (score >= 60) return "#ff5d6c";
  if (score >= 35) return "#fb923c";
  return "#fbbf24";
}
