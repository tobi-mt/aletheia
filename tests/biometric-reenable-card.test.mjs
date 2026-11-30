import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BIOMETRIC_CARD_SNOOZE_MS, shouldShowBiometricReenableCard } from "../src/lib/biometric-reenable-card.ts";

const now = Date.parse("2026-11-30T05:00:00.000Z");
const reinstalled = {
  signedIn: true,
  nativeSupported: true,
  deviceAvailable: true,
  deviceEnabled: false,
  accountUsedLock: true,
  remindersCardVisible: false,
  dismissedAt: null,
  now,
};
const app = readFileSync(new URL("../src/components/aletheia-app.tsx", import.meta.url), "utf8");
const route = readFileSync(new URL("../src/app/api/preferences/route.ts", import.meta.url), "utf8");

test("offers biometric lock again after a reinstall when the account used it", () => {
  assert.equal(shouldShowBiometricReenableCard(reinstalled), true);
});

test("waits until the reminders re-enable card is gone", () => {
  assert.equal(shouldShowBiometricReenableCard({ ...reinstalled, remindersCardVisible: true }), false);
});

test("stays hidden when the lock was never used, is already on, or cannot run here", () => {
  for (const override of [
    { accountUsedLock: false },
    { accountUsedLock: null },
    { deviceEnabled: true },
    { deviceAvailable: false },
    { nativeSupported: false },
    { signedIn: false },
  ]) {
    assert.equal(shouldShowBiometricReenableCard({ ...reinstalled, ...override }), false, JSON.stringify(override));
  }
});

test("Not now snoozes the card for two weeks", () => {
  const recent = new Date(now - 60_000).toISOString();
  const expired = new Date(now - BIOMETRIC_CARD_SNOOZE_MS - 1).toISOString();
  assert.equal(shouldShowBiometricReenableCard({ ...reinstalled, dismissedAt: recent }), false);
  assert.equal(shouldShowBiometricReenableCard({ ...reinstalled, dismissedAt: expired }), true);
});

test("personalization PATCH merges keys so theme saves never erase the biometric memory", () => {
  assert.match(route, /COALESCE\(user_preferences\.personalization, '\{\}'::jsonb\) \|\| EXCLUDED\.personalization/);
  assert.match(route, /if \("theme" in input\)/);
  assert.match(route, /typeof input\.biometricLockUsed === "boolean"/);
});

test("the account remembers biometric lock changes and the card renders after the reminders card", () => {
  assert.match(app, /setAccountBiometricLockUsed\(next\.enabled\);/);
  assert.match(app, /personalization: \{ biometricLockUsed: next\.enabled \}/);
  assert.match(app, /remindersCardVisible: showRemindersReenableCard/);
  const reminders = app.indexOf("<RemindersReenableCard");
  const biometric = app.indexOf("<BiometricReenableCard");
  assert.ok(reminders > 0 && biometric > reminders);
});

test("biometric re-enable copy exists in every locale", () => {
  for (const code of ["en", "es", "fr", "pt", "de", "yo", "ig", "ha", "tl", "ar", "hi"]) {
    const locale = JSON.parse(readFileSync(new URL(`../src/locales/${code}.json`, import.meta.url), "utf8"));
    for (const key of ["reenableTitle", "reenableBody", "reenableCta", "reenableDismiss"]) {
      assert.ok(typeof locale.biometric[key] === "string" && locale.biometric[key].trim(), `${code}.biometric.${key}`);
    }
  }
});
