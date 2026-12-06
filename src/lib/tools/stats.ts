export interface ColumnStats {
  column: string;
  count: number;
  sum: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  stdDev: number;
}

export function describe(column: string, values: number[]): ColumnStats {
  const sorted = [...values].sort((a, b) => a - b);
  const count = sorted.length;
  const sum = sorted.reduce((total, value) => total + value, 0);
  const mean = count ? sum / count : 0;
  const middle = Math.floor(count / 2);
  const median = count === 0 ? 0 : count % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const variance = count > 1 ? sorted.reduce((total, value) => total + (value - mean) ** 2, 0) / (count - 1) : 0;
  return {
    column,
    count,
    sum,
    mean,
    median,
    min: sorted[0] ?? 0,
    max: sorted[count - 1] ?? 0,
    stdDev: Math.sqrt(variance),
  };
}

/** Least-squares slope of values against their position (0, 1, 2, ...). */
export function linearSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((total, value) => total + value, 0) / n;
  let numerator = 0;
  let denominator = 0;
  values.forEach((value, index) => {
    numerator += (index - meanX) * (value - meanY);
    denominator += (index - meanX) ** 2;
  });
  return denominator === 0 ? 0 : numerator / denominator;
}

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const twoDecimals = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmt = {
  int: (value: number) => whole.format(value),
  num: (value: number) => (Number.isInteger(value) ? whole.format(value) : oneDecimal.format(value)),
  money: (value: number) => `$${whole.format(value)}`,
  money2: (value: number) => `$${twoDecimals.format(value)}`,
  pct: (ratio: number) => `${oneDecimal.format(ratio * 100)}%`,
  signedPct: (ratio: number) => `${ratio >= 0 ? "+" : "−"}${oneDecimal.format(Math.abs(ratio) * 100)}%`,
  times: (value: number) => `${twoDecimals.format(value)}×`,
};
