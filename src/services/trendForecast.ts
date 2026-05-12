export type ForecastPoint = {
  date: string;
  value: number;
  upper: number;
  lower: number;
};

export type ForecastResult = {
  slope: number;
  r2: number;
  stdError: number;
  points: ForecastPoint[];
  daysUntilMinCrossing: number | null;
  daysUntilMaxCrossing: number | null;
};

export function computeForecast(
  data: Array<{ date: string; value: number }>,
  referenceMin: number,
  referenceMax: number,
  horizonDays = 60
): ForecastResult | null {
  if (data.length < 3) return null;

  const t0 = new Date(data[0].date).getTime();
  const xs = data.map((d) => (new Date(d.date).getTime() - t0) / 86400000);
  const ys = data.map((d) => d.value);
  const n = xs.length;

  const xMean = xs.reduce((a, b) => a + b, 0) / n;
  const yMean = ys.reduce((a, b) => a + b, 0) / n;

  const ssxx = xs.reduce((s, x) => s + (x - xMean) ** 2, 0);
  const ssxy = xs.reduce((s, x, i) => s + (x - xMean) * (ys[i] - yMean), 0);

  if (ssxx === 0) return null;

  const slope = ssxy / ssxx;
  const intercept = yMean - slope * xMean;

  const ssTot = ys.reduce((s, y) => s + (y - yMean) ** 2, 0);
  const ssRes = ys.reduce((s, y, i) => s + (y - (intercept + slope * xs[i])) ** 2, 0);
  const r2 = ssTot === 0 ? 1 : Math.max(0, 1 - ssRes / ssTot);
  const stdError = n > 2 ? Math.sqrt(ssRes / (n - 2)) : 0;

  const lastX = xs[n - 1];

  const STEPS = 6;
  const stepSize = horizonDays / STEPS;
  const points: ForecastPoint[] = [];

  for (let i = 1; i <= STEPS; i++) {
    const dx = lastX + i * stepSize;
    const predicted = intercept + slope * dx;
    const margin =
      1.96 *
      stdError *
      Math.sqrt(1 + 1 / n + (dx - xMean) ** 2 / ssxx);
    const date = new Date(t0 + dx * 86400000).toISOString();
    points.push({
      date,
      value: round2(predicted),
      upper: round2(predicted + margin),
      lower: round2(predicted - margin),
    });
  }

  const lastValue = ys[n - 1];

  function daysFromLastPoint(boundary: number): number | null {
    if (slope === 0) return null;
    const crossX = (boundary - intercept) / slope;
    const days = Math.round(crossX - lastX);
    return days >= 1 && days <= 365 ? days : null;
  }

  const daysUntilMinCrossing =
    slope < 0 && lastValue > referenceMin
      ? daysFromLastPoint(referenceMin)
      : null;

  const daysUntilMaxCrossing =
    slope > 0 && lastValue < referenceMax
      ? daysFromLastPoint(referenceMax)
      : null;

  return {
    slope,
    r2,
    stdError,
    points,
    daysUntilMinCrossing,
    daysUntilMaxCrossing,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
