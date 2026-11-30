import assert from "node:assert/strict";
import test from "node:test";

import { recommendAnswerNextAction } from "../src/lib/answer-next-action.ts";

test("slows high-pressure decisions before other recommendations", () => {
  assert.equal(recommendAnswerNextAction("I need to decide right now and I am panicking"), "wait");
});

test("routes relational discernment toward trusted counsel", () => {
  assert.equal(recommendAnswerNextAction("How should I handle this conflict with my spouse?"), "counsel");
});

test("routes formation concerns toward reflection", () => {
  assert.equal(recommendAnswerNextAction("How can I rebuild a healthy prayer habit?"), "reflection");
});

test("routes concrete choices toward decision tracking", () => {
  assert.equal(recommendAnswerNextAction("Should I accept this job offer?"), "decision");
});

test("does not let common answer vocabulary force every recommendation to wait", () => {
  // Answers often say "today" or "fear"; only the user's question carries intent.
  assert.equal(recommendAnswerNextAction("Should I accept this job offer?", { mode: "Work" }), "decision");
  assert.equal(recommendAnswerNextAction("How do I rebuild trust with my wife?"), "counsel");
});

test("uses language-independent signals when keywords do not match", () => {
  assert.equal(recommendAnswerNextAction("Wie soll ich mit meinen Ersparnissen umgehen?", { mode: "Money" }), "decision");
  assert.equal(recommendAnswerNextAction("Ano ang layunin ko?", { mode: "Purpose" }), "reflection");
  assert.equal(recommendAnswerNextAction("Ce symptôme m’inquiète", { safeTopic: "medical", mode: "Life" }), "counsel");
  assert.equal(recommendAnswerNextAction("¿Qué hago con esta oportunidad?", { safeTopic: "financial" }), "decision");
});

test("recognises localized urgency and relationships", () => {
  assert.equal(recommendAnswerNextAction("Es ist dringend, ich muss mich entscheiden"), "wait");
  assert.equal(recommendAnswerNextAction("Tengo un conflicto con mi esposa"), "counsel");
});

test("every recommendation has a reason line in every locale", async () => {
  const { answerNextActionReasonKeys } = await import("../src/lib/answer-next-action.ts");
  const { readFileSync, readdirSync } = await import("node:fs");
  const dir = new URL("../src/locales/", import.meta.url);
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".json"))) {
    const locale = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
    for (const key of Object.values(answerNextActionReasonKeys)) {
      const [section, name] = key.split(".");
      assert.ok(locale[section]?.[name]?.trim(), `${file} is missing ${key}`);
    }
  }
});

test("the featured next step is never duplicated in the counsel rail", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../src/components/aletheia-app.tsx", import.meta.url), "utf8");
  assert.match(source, /railCounselActions = counselActions\.filter\(\(action\) => action\.id !== featuredCounselAction\?\.id\)/);
  assert.doesNotMatch(source, /<CounselAction /);
});
