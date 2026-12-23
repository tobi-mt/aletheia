import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const app = readFileSync(new URL("../src/components/aletheia-app.tsx", import.meta.url), "utf8");

test("client does not duplicate authentication failures already recorded by the server", () => {
  assert.match(app, /serverRecordedFailure = Boolean\(data\.errorCode\)/);
  assert.match(app, /if \(!serverRecordedFailure\) \{\s*trackAuthFailure\(failureMetadata\)/);
});

test("transient authentication starts retry once and preserve diagnostic failure categories", () => {
  assert.match(app, /async function retryTransientAuthRequest/);
  assert.match(app, /failure\.reason === "network_failure"/);
  assert.match(app, /retryTransientAuthRequest\(\(\) => authSignIn\("google"/);
  assert.match(app, /authMode === "login" \? 1 : 0/);
  assert.match(app, /const classifiedFailure = classifyClientAuthFailure\(error\)/);
  assert.doesNotMatch(app, /reason: "client_fetch_failed"/);
});

test("onboarding question CTA submits the first question immediately", () => {
  const completion = app.slice(app.indexOf("function completeOnboarding"), app.indexOf("function continueDecisionFlow"));
  assert.match(completion, /const firstQuestion = onboardingConcern\.trim\(\)/);
  assert.match(completion, /submitQuestionWithModeCheck\(firstQuestion\)/);
  assert.doesNotMatch(completion, /setQuery\(onboardingConcern/);
});

test("meaningful outcomes remain categorical and do not include private answer text", () => {
  const outcomeFunction = app.match(/function recordMeaningfulOutcome[\s\S]*?\n  \}/)?.[0] ?? "";
  assert.match(outcomeFunction, /outcome: value/);
  assert.doesNotMatch(outcomeFunction, /question|answer|response|text:/);
});
