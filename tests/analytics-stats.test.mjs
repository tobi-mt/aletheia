import assert from "node:assert/strict";
import test from "node:test";

import { boundedSeriesRange, bucketGrowthSeries, compareProportions, formatShare, latestPeriodGrowth, niceTicks, partialBucketIndices, percentagePointChange, pooledCohortRetention, segmentFindings, summarizeRetentionGrid, trailingAverage } from "../src/lib/analytics-stats.ts";

test("axis ticks are unique, ascending, and cover small and large maxima", () => {
  assert.deepEqual(niceTicks(2), [0, 1, 2]);
  assert.deepEqual(niceTicks(0), [0, 1]);
  const large = niceTicks(1234);
  assert.deepEqual(large, [0, 500, 1000, 1500]);
  assert.equal(new Set(large).size, large.length);
});

test("rate comparisons use percentage points", () => {
  assert.equal(percentagePointChange(12.5, 10), 2.5);
  assert.equal(percentagePointChange(4, 6.2), -2.2);
});

test("experiment comparison reports lift and a two-sided p-value only with enough sample", () => {
  const strong = compareProportions({ exposed: 1000, converted: 100 }, { exposed: 1000, converted: 150 });
  assert.equal(strong.lift_pp, 5);
  assert.equal(strong.relative_lift_pct, 50);
  assert.ok(strong.p_value !== null && strong.p_value < 0.01, `p=${strong.p_value}`);

  const noise = compareProportions({ exposed: 200, converted: 20 }, { exposed: 200, converted: 21 });
  assert.ok(noise.p_value !== null && noise.p_value > 0.5);

  const small = compareProportions({ exposed: 8, converted: 1 }, { exposed: 9, converted: 4 });
  assert.equal(small.sufficient_sample, false);
  assert.equal(small.p_value, null);
});

test("partial buckets flag an in-progress last bucket and a mid-bucket range start", () => {
  const range = { startDate: "2026-11-05", endDate: "2026-12-05" };
  assert.deepEqual(
    partialBucketIndices(["2026-11-01", "2026-12-01"], "monthly", range, "2026-12-05T10:00:00Z"),
    [0, 1]
  );
  assert.deepEqual(
    partialBucketIndices(["2026-12-03", "2026-12-04"], "daily", { startDate: "2026-12-03", endDate: "2026-12-04" }, "2026-12-05T10:00:00Z"),
    []
  );
  assert.deepEqual(
    partialBucketIndices(["2026-12-04", "2026-12-05"], "daily", { startDate: "2026-12-04", endDate: "2026-12-05" }, "2026-12-05T10:00:00Z"),
    [1]
  );
});

test("bucket growth skips partial buckets and zero baselines", () => {
  assert.deepEqual(bucketGrowthSeries([10, 15, 0, 5, 2], [4]), [null, 50, -100, null, null]);
});

test("latest period growth uses only complete, adjacent buckets and reports compound growth", () => {
  const summary = latestPeriodGrowth([5, 10, 20, 40, 3], [4]);
  assert.equal(summary?.latest, 40);
  assert.equal(summary?.previous, 20);
  assert.equal(summary?.change_pct, 100);
  assert.equal(summary?.compound_periods, 3);
  assert.equal(summary?.compound_pct, 100);
  assert.equal(latestPeriodGrowth([4, 9], [0, 1]), null);
  assert.equal(latestPeriodGrowth([7], []), null);
});

test("trailing average smooths daily noise", () => {
  assert.deepEqual(trailingAverage([2, 4, 6, 8], 3), [2, 3, 4, 6]);
});

test("segment findings flag only significant differences against the other known segments", () => {
  const rows = [
    { dimension: "os", value: "ios", people: 200, activated: 80, returned: 40 },
    { dimension: "os", value: "android", people: 800, activated: 80, returned: 160 },
    { dimension: "os", value: "unknown", people: 500, activated: 0, returned: 0 },
    { dimension: "os", value: "linux", people: 12, activated: 12, returned: 12 },
  ];
  const findings = segmentFindings(rows);
  const iosActivation = findings.find((finding) => finding.value === "ios" && finding.metric === "activated");
  assert.ok(iosActivation && iosActivation.lift_pp > 0);
  assert.equal(iosActivation.rest_rate_pct, 11.3);
  assert.ok(findings.some((finding) => finding.value === "android" && finding.metric === "activated" && finding.lift_pp < 0));
  assert.ok(findings.every((finding) => finding.value !== "unknown" && finding.value !== "linux"));
  const ranked = segmentFindings([
    { dimension: "os", value: "android", people: 4000, activated: 16, returned: 190 },
    { dimension: "os", value: "macos", people: 60, activated: 8, returned: 8 },
    { dimension: "os", value: "ios", people: 500, activated: 23, returned: 29 },
  ]);
  // A 3.7 pp gap across 4,000 people matters more than a 13 pp lift across 60.
  assert.equal(ranked[0].value, "android");
  assert.deepEqual(segmentFindings([
    { dimension: "os", value: "ios", people: 40, activated: 9, returned: 5 },
    { dimension: "os", value: "android", people: 40, activated: 8, returned: 5 },
  ]), []);
});

test("retention grid hides immature cells and weights the average curve by cohort size", () => {
  const rows = [
    { cohort_week: "2026-01-05", week_offset: 1, people: 10, eligible: 10, retained: 4 },
    { cohort_week: "2026-01-05", week_offset: 2, people: 10, eligible: 10, retained: 2 },
    { cohort_week: "2026-01-12", week_offset: 1, people: 30, eligible: 30, retained: 6 },
    // Only some members have lived through week 2, so the cell must not read as churn.
    { cohort_week: "2026-01-12", week_offset: 2, people: 30, eligible: 12, retained: 1 },
  ];
  const { cohorts, curve } = summarizeRetentionGrid(rows, 2);
  assert.deepEqual(cohorts.map((cohort) => cohort.rates), [[40, 20], [20, null]]);
  assert.deepEqual(curve.map((point) => [point.week_offset, point.rate_pct, point.people, point.cohorts]), [[1, 25, 40, 2], [2, 20, 10, 1]]);
  assert.deepEqual(summarizeRetentionGrid([]).curve, []);
});

test("pooled retention weights by people so one tiny cohort cannot headline 100%", () => {
  const pooled = pooledCohortRetention([
    { signups: 34, retained: 0 },
    { signups: 17, retained: 0 },
    { signups: 1, retained: 1 },
    { signups: 0, retained: 0 },
  ]);
  assert.deepEqual(pooled, { signups: 52, retained: 1, cohorts: 3, rate_pct: 1.9 });
  assert.equal(pooledCohortRetention([]), null);
});

test("bounded series windows match the SQL trend ranges so partial buckets can be flagged", () => {
  assert.deepEqual(boundedSeriesRange("daily", { startDate: "1970-01-01", endDate: "2026-12-23" }), { startDate: "2026-11-24", endDate: "2026-12-23" });
  assert.deepEqual(boundedSeriesRange("weekly", { startDate: "1970-01-01", endDate: "2026-12-23" }), { startDate: "2026-10-07", endDate: "2026-12-23" });
  assert.deepEqual(boundedSeriesRange("monthly", { startDate: "2026-12-01", endDate: "2026-12-23" }), { startDate: "2026-12-01", endDate: "2026-12-23" });
  assert.deepEqual(boundedSeriesRange("yearly", { startDate: "1970-01-01", endDate: "2026-12-23" }), { startDate: "2022-12-23", endDate: "2026-12-23" });
  // A weekly window starting on a Wednesday makes its first Monday-labelled bucket partial.
  const weekly = boundedSeriesRange("weekly", { startDate: "1970-01-01", endDate: "2026-12-23" });
  assert.deepEqual(partialBucketIndices(["2026-10-05", "2026-10-12", "2026-12-21"], "weekly", weekly, "2026-12-23T12:00:00Z"), [0, 2]);
});

test("feature reach shares never round a real audience down to 0%", () => {
  assert.equal(formatShare(15, 4834), "<1%");
  assert.equal(formatShare(0, 4834), "0%");
  assert.equal(formatShare(61, 1000), "6.1%");
  assert.equal(formatShare(500, 1000), "50%");
  assert.equal(formatShare(5, 0), "0%");
});
