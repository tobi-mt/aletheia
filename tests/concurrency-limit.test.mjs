import assert from "node:assert/strict";
import test from "node:test";

import { coalesceInFlight, createConcurrencyLimiter } from "../src/lib/concurrency-limit.ts";

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

test("limiter never runs more than the limit at once and runs every queued task in order", async () => {
  const limit = createConcurrencyLimiter(3);
  let active = 0;
  let peak = 0;
  const started = [];
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, index) =>
      limit(async () => {
        started.push(index);
        active += 1;
        peak = Math.max(peak, active);
        await tick();
        active -= 1;
        return index * 2;
      })
    )
  );
  assert.equal(peak, 3);
  assert.deepEqual(started, Array.from({ length: 20 }, (_, index) => index));
  assert.deepEqual(results, Array.from({ length: 20 }, (_, index) => index * 2));
});

test("a failing task releases its slot and rejects only its own caller", async () => {
  const limit = createConcurrencyLimiter(1);
  const failed = limit(async () => {
    throw new Error("boom");
  });
  const next = limit(async () => "ok");
  await assert.rejects(failed, /boom/);
  assert.equal(await next, "ok");
});

test("identical concurrent calls share one run, and settled calls are not cached", async () => {
  let runs = 0;
  const load = coalesceInFlight(
    (key) => key,
    async (key) => {
      runs += 1;
      await tick();
      return { key, run: runs };
    }
  );
  const [a, b, other] = await Promise.all([load("week"), load("week"), load("month")]);
  assert.equal(a, b);
  assert.notEqual(a, other);
  assert.equal(runs, 2);
  await load("week");
  assert.equal(runs, 3);
});

test("a shared failure reaches every waiter and the next call retries", async () => {
  let runs = 0;
  const load = coalesceInFlight(
    () => "same",
    async () => {
      runs += 1;
      await tick();
      if (runs === 1) throw new Error("db down");
      return "recovered";
    }
  );
  const results = await Promise.allSettled([load(), load()]);
  assert.deepEqual(results.map((result) => result.status), ["rejected", "rejected"]);
  assert.equal(await load(), "recovered");
});
