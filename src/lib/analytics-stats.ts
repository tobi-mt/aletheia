export type AnalyticsBucketPeriod = "daily" | "weekly" | "monthly" | "yearly";

const SERIES_POINTS: Record<AnalyticsBucketPeriod, number> = {
  daily: 30,
  weekly: 12,
  monthly: 12,
  yearly: 5,
};

/**
 * The bounded window actually queried for a trend chart: at most the configured number of points
 * ending at range.endDate, never starting before range.startDate. Shared by the SQL builder and
 * the dashboard so partial-bucket detection uses the same window the query used.
 */
export function boundedSeriesRange(period: AnalyticsBucketPeriod, range: { startDate: string; endDate: string }) {
  const points = SERIES_POINTS[period];
  const end = new Date(`${range.endDate}T00:00:00Z`);
  const start = new Date(end);
  if (period === "daily") start.setUTCDate(start.getUTCDate() - (points - 1));
  else if (period === "weekly") start.setUTCDate(start.getUTCDate() - (points - 1) * 7);
  else if (period === "monthly") start.setUTCMonth(start.getUTCMonth() - (points - 1));
  else start.setUTCFullYear(start.getUTCFullYear() - (points - 1));
  const boundedStart = start.toISOString().slice(0, 10);
  return { startDate: boundedStart > range.startDate ? boundedStart : range.startDate, endDate: range.endDate };
}

/** Evenly spaced, human-friendly axis ticks (1/2/5 × 10^n steps) from 0 to at least `maxValue`. */
export function niceTicks(maxValue: number, targetCount = 4): number[] {
  const safeMax = Number.isFinite(maxValue) && maxValue > 0 ? maxValue : 1;
  const segments = Math.max(1, targetCount - 1);
  const rawStep = safeMax / segments;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rawStep) ?? 10 * magnitude;
  const roundedStep = Math.max(step, 1);
  const top = Math.ceil(safeMax / roundedStep) * roundedStep;
  const ticks: number[] = [];
  for (let value = 0; value <= top + roundedStep / 2; value += roundedStep) ticks.push(Math.round(value * 1e6) / 1e6);
  return ticks;
}

/** Rates are compared in percentage points; relative % change of a rate is misleading. */
export function percentagePointChange(current: number, previous: number) {
  return Math.round((current - previous) * 10) / 10;
}

export type ProportionComparison = {
  lift_pp: number;
  relative_lift_pct: number | null;
  p_value: number | null;
  sufficient_sample: boolean;
};

/**
 * Two-sided two-proportion z-test of a variant against control.
 * `p_value` is null when either arm is below `minimumPerArm` exposures or the pooled rate is 0/100%.
 */
export function compareProportions(
  control: { exposed: number; converted: number },
  variant: { exposed: number; converted: number },
  minimumPerArm = 30
): ProportionComparison {
  const controlRate = control.exposed > 0 ? control.converted / control.exposed : 0;
  const variantRate = variant.exposed > 0 ? variant.converted / variant.exposed : 0;
  const lift_pp = Math.round((variantRate - controlRate) * 1000) / 10;
  const relative_lift_pct = controlRate > 0 ? Math.round(((variantRate - controlRate) / controlRate) * 1000) / 10 : null;
  const sufficient_sample = control.exposed >= minimumPerArm && variant.exposed >= minimumPerArm;
  const pooled = (control.converted + variant.converted) / Math.max(1, control.exposed + variant.exposed);
  const standardError = Math.sqrt(pooled * (1 - pooled) * (1 / Math.max(1, control.exposed) + 1 / Math.max(1, variant.exposed)));
  if (!sufficient_sample || standardError === 0) return { lift_pp, relative_lift_pct, p_value: null, sufficient_sample };
  const z = Math.abs(variantRate - controlRate) / standardError;
  return { lift_pp, relative_lift_pct, p_value: Math.min(1, 2 * (1 - standardNormalCdf(z))), sufficient_sample };
}

function standardNormalCdf(z: number) {
  // Abramowitz & Stegun 7.1.26 approximation of erf; absolute error < 1.5e-7.
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

function addPeriod(start: Date, period: AnalyticsBucketPeriod) {
  const next = new Date(start);
  if (period === "daily") next.setUTCDate(next.getUTCDate() + 1);
  else if (period === "weekly") next.setUTCDate(next.getUTCDate() + 7);
  else if (period === "monthly") next.setUTCMonth(next.getUTCMonth() + 1);
  else next.setUTCFullYear(next.getUTCFullYear() + 1);
  return next;
}

/**
 * Indices of trend buckets that do not cover their full period: the first bucket when the
 * range starts mid-bucket, and the last bucket while it is still in progress or cut by the range end.
 */
export function partialBucketIndices(
  bucketStarts: string[],
  period: AnalyticsBucketPeriod,
  range: { startDate: string; endDate: string },
  generatedAt?: string | null
): number[] {
  if (bucketStarts.length === 0) return [];
  const rangeStart = Date.parse(`${range.startDate.slice(0, 10)}T00:00:00Z`);
  const rangeEndExclusive = Date.parse(`${range.endDate.slice(0, 10)}T00:00:00Z`) + 86_400_000;
  const generated = generatedAt ? Date.parse(generatedAt) : Number.NaN;
  const coverageEnd = Number.isFinite(generated) ? Math.min(rangeEndExclusive, generated) : rangeEndExclusive;
  const indices = new Set<number>();
  const first = new Date(bucketStarts[0]);
  if (Number.isFinite(rangeStart) && !Number.isNaN(first.valueOf()) && first.valueOf() < rangeStart) indices.add(0);
  const lastIndex = bucketStarts.length - 1;
  const last = new Date(bucketStarts[lastIndex]);
  if (Number.isFinite(coverageEnd) && !Number.isNaN(last.valueOf()) && coverageEnd < addPeriod(last, period).valueOf()) indices.add(lastIndex);
  return [...indices].sort((a, b) => a - b);
}

/**
 * Bucket-over-bucket growth in %, or null where it is not meaningful:
 * partial buckets, the bucket after a partial one, and buckets whose predecessor is zero.
 */
export function bucketGrowthSeries(values: number[], partialIndices: number[] = []): Array<number | null> {
  const partial = new Set(partialIndices);
  return values.map((value, index) => {
    if (index === 0 || partial.has(index) || partial.has(index - 1)) return null;
    const previous = values[index - 1];
    if (previous <= 0) return null;
    return Math.round(((value - previous) / previous) * 1000) / 10;
  });
}

export type PeriodGrowthSummary = {
  latestIndex: number;
  latest: number;
  previous: number;
  change_pct: number | null;
  /** Compound average growth per bucket across the most recent complete buckets (up to `window`). */
  compound_pct: number | null;
  compound_periods: number;
};

/** Growth of the latest complete bucket against the one before it; null when fewer than two complete buckets exist. */
export function latestPeriodGrowth(values: number[], partialIndices: number[] = [], window = 4): PeriodGrowthSummary | null {
  const partial = new Set(partialIndices);
  const complete = values.map((value, index) => ({ value, index })).filter((entry) => !partial.has(entry.index));
  if (complete.length < 2) return null;
  const latest = complete[complete.length - 1];
  const previous = complete[complete.length - 2];
  if (latest.index - previous.index !== 1) return null;
  const change_pct = previous.value > 0 ? Math.round(((latest.value - previous.value) / previous.value) * 1000) / 10 : null;
  const span = complete.slice(-(window + 1));
  const compound_periods = span.length - 1;
  const first = span[0].value;
  const compound_pct = compound_periods >= 2 && first > 0 && latest.value > 0
    ? Math.round((((latest.value / first) ** (1 / compound_periods)) - 1) * 1000) / 10
    : null;
  return { latestIndex: latest.index, latest: latest.value, previous: previous.value, change_pct, compound_pct, compound_periods };
}

/** Trailing moving average; early points average the values available so far. */
export function trailingAverage(values: number[], window: number) {
  return values.map((_, index) => {
    const slice = values.slice(Math.max(0, index - window + 1), index + 1);
    return Math.round((slice.reduce((sum, value) => sum + value, 0) / slice.length) * 10) / 10;
  });
}

// inferred counts people whose value is an estimate (country from device time zone) rather than observed.
export type SegmentPerformanceRow = { dimension: string; value: string; people: number; activated: number; returned: number; inferred?: number };

export type SegmentFinding = {
  dimension: string;
  value: string;
  metric: "activated" | "returned";
  people: number;
  converted: number;
  rate_pct: number;
  rest_rate_pct: number;
  lift_pp: number;
  p_value: number;
};

const UNATTRIBUTED_SEGMENT_VALUES = new Set(["unknown", "other", ""]);

/**
 * Segments whose activation or return rate differs significantly from the other known segments in
 * the same dimension. Each person belongs to exactly one value per dimension, so the baseline is the
 * attributed dimension total minus the segment. The significance threshold is Bonferroni-corrected for the
 * number of comparisons made, so scanning many segments does not manufacture chance findings.
 * Findings are ranked by impact (people x lift), so a large audience with a moderate gap outranks a
 * small segment with a dramatic one.
 */
export function segmentFindings(rows: SegmentPerformanceRow[], options: { minPeople?: number; alpha?: number } = {}): SegmentFinding[] {
  const minPeople = options.minPeople ?? 30;
  const alpha = options.alpha ?? 0.05;
  const totals = new Map<string, { people: number; activated: number; returned: number }>();
  for (const row of rows) {
    // Unattributed people are excluded from the baseline so an unknown bucket cannot skew it.
    if (UNATTRIBUTED_SEGMENT_VALUES.has(row.value)) continue;
    const total = totals.get(row.dimension) ?? { people: 0, activated: 0, returned: 0 };
    total.people += row.people;
    total.activated += row.activated;
    total.returned += row.returned;
    totals.set(row.dimension, total);
  }
  const candidates: Array<Omit<SegmentFinding, "p_value"> & { p_value: number | null }> = [];
  for (const row of rows) {
    if (UNATTRIBUTED_SEGMENT_VALUES.has(row.value) || row.people < minPeople) continue;
    const total = totals.get(row.dimension);
    if (!total || total.people - row.people < minPeople) continue;
    for (const metric of ["activated", "returned"] as const) {
      const rest = { exposed: total.people - row.people, converted: total[metric] - row[metric] };
      const comparison = compareProportions(rest, { exposed: row.people, converted: row[metric] }, minPeople);
      candidates.push({
        dimension: row.dimension,
        value: row.value,
        metric,
        people: row.people,
        converted: row[metric],
        rate_pct: Math.round((row[metric] / row.people) * 1000) / 10,
        rest_rate_pct: Math.round((rest.converted / rest.exposed) * 1000) / 10,
        lift_pp: comparison.lift_pp,
        p_value: comparison.p_value,
      });
    }
  }
  const threshold = alpha / Math.max(1, candidates.length);
  return candidates
    .filter((candidate): candidate is SegmentFinding => candidate.p_value !== null && candidate.p_value < threshold && candidate.lift_pp !== 0)
    .sort((a, b) => b.people * Math.abs(b.lift_pp) - a.people * Math.abs(a.lift_pp));
}

export type RetentionGridRow = { cohort_week: string; week_offset: number; people: number; eligible: number; retained: number };

export type RetentionCohort = {
  cohort_week: string;
  people: number;
  /** Indexed by week offset - 1; null until every member of the cohort has had that full week. */
  rates: Array<number | null>;
  retained: number[];
};

export type RetentionCurvePoint = { week_offset: number; rate_pct: number; retained: number; people: number; cohorts: number };

/**
 * Turns per-cohort, per-week rows into a cohort grid plus a people-weighted average retention curve.
 * Only fully mature cells count, so a cohort that has not yet lived through week N never reads as churn.
 */
export function summarizeRetentionGrid(rows: RetentionGridRow[], maxOffset = 8) {
  const byCohort = new Map<string, RetentionGridRow[]>();
  for (const row of rows) byCohort.set(row.cohort_week, [...(byCohort.get(row.cohort_week) ?? []), row]);
  const cohorts: RetentionCohort[] = [...byCohort.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([cohort_week, cells]) => {
      const people = cells[0]?.people ?? 0;
      const rates: Array<number | null> = [];
      const retained: number[] = [];
      for (let offset = 1; offset <= maxOffset; offset += 1) {
        const cell = cells.find((candidate) => candidate.week_offset === offset);
        const mature = cell !== undefined && people > 0 && cell.eligible >= people;
        rates.push(mature ? Math.round((cell.retained / people) * 1000) / 10 : null);
        retained.push(cell?.retained ?? 0);
      }
      return { cohort_week, people, rates, retained };
    });
  const curve: RetentionCurvePoint[] = [];
  for (let offset = 1; offset <= maxOffset; offset += 1) {
    const mature = cohorts.filter((cohort) => cohort.rates[offset - 1] !== null);
    const people = mature.reduce((sum, cohort) => sum + cohort.people, 0);
    if (people === 0) break;
    const retained = mature.reduce((sum, cohort) => sum + cohort.retained[offset - 1], 0);
    curve.push({ week_offset: offset, rate_pct: Math.round((retained / people) * 1000) / 10, retained, people, cohorts: mature.length });
  }
  return { cohorts, curve };
}

/**
 * People-weighted retention across every mature cohort. A single tiny cohort (e.g. 1 of 1) must never
 * headline a retention rate, so the dashboard pools all cohorts that have completed their window.
 */
export function pooledCohortRetention(rows: Array<{ signups: number; retained: number }>) {
  const withSignups = rows.filter((row) => row.signups > 0);
  const signups = withSignups.reduce((sum, row) => sum + row.signups, 0);
  if (signups === 0) return null;
  const retained = withSignups.reduce((sum, row) => sum + Math.min(row.retained, row.signups), 0);
  return { signups, retained, cohorts: withSignups.length, rate_pct: Math.round((retained / signups) * 1000) / 10 };
}

/** Share of a population as a readable percent: never rounds a non-zero share down to "0%". */
export function formatShare(part: number, whole: number) {
  if (!(whole > 0) || part <= 0) return "0%";
  const pct = (part / whole) * 100;
  if (pct < 1) return "<1%";
  return pct < 10 ? `${Math.round(pct * 10) / 10}%` : `${Math.round(pct)}%`;
}
