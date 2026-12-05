import assert from "node:assert/strict";
import test from "node:test";
import { countryFromTimeZone, normalizeTimeZone } from "../src/lib/timezone-country.ts";

test("device time zones map to a coarse country without guessing", () => {
  assert.equal(countryFromTimeZone("Africa/Lagos"), "NG");
  assert.equal(countryFromTimeZone("Europe/London"), "GB");
  assert.equal(countryFromTimeZone("America/New_York"), "US");
  assert.equal(countryFromTimeZone("Asia/Calcutta"), "IN");
  assert.equal(countryFromTimeZone(" Europe/Berlin "), "DE");
  // Zones that span or belong to no single country must stay unknown.
  assert.equal(countryFromTimeZone("UTC"), null);
  assert.equal(countryFromTimeZone("Etc/GMT+1"), null);
  assert.equal(countryFromTimeZone("Mars/Olympus"), null);
});

test("time zone input is validated before storage or SQL use", () => {
  assert.equal(normalizeTimeZone("Africa/Lagos"), "Africa/Lagos");
  assert.equal(normalizeTimeZone("Africa/Lagos'; DROP TABLE x;--"), null);
  assert.equal(normalizeTimeZone(""), null);
  assert.equal(normalizeTimeZone(42), null);
  assert.equal(normalizeTimeZone("A/".padEnd(80, "b")), null);
});
