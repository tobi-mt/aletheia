import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const app = readFileSync(new URL("../src/components/aletheia-app.tsx", import.meta.url), "utf8");
const localeCodes = ["en", "es", "fr", "pt", "de", "yo", "ig", "ha", "tl", "ar", "hi"];
const header = app.slice(app.indexOf('className="flex min-w-0 items-center gap-1 md:hidden"'), app.indexOf("aria-label={ts('listen.compactTitle')}"));
const sliceFunction = (name, next) => app.slice(app.indexOf(`function ${name}`), app.indexOf(`function ${next}`));

test("header no longer carries a language flag selector", () => {
  assert.doesNotMatch(app, /languageFlags/);
  assert.doesNotMatch(header, /<select/);
  assert.doesNotMatch(header, /preferencePatchForLanguage/);
});

test("header offers labeled gratitude quick capture on mobile and desktop", () => {
  assert.equal(header.match(/onClick=\{openQuickGratitudeFromHeader\}/g)?.length, 2);
  assert.equal(header.match(/aria-label=\{quickGratitudeLabel\}/g)?.length, 2);
  assert.equal(header.match(/aria-haspopup="dialog"/g)?.length, 2);
});

test("quick capture saves through the shared gratitude pipeline and only clears the draft on success", () => {
  assert.match(app, /onSave=\{\(file, note\) => saveGratitudeEntry\(file, note, "", undefined, undefined, "header_quick_capture"\)\}/);
  const sheet = sliceFunction("QuickGratitudeSheet", "GratitudeLensPanel");
  assert.match(sheet, /const saved = await onSave\(imageFile, note\);\s*if \(saved\) \{\s*resetDraft\(\);\s*onClose\(\);/);
  assert.match(sheet, /event\.key === "Escape" && !isSaving/);
  assert.match(sheet, /role="dialog"/);
  assert.match(sheet, /resizeLocalImageFile\(file\)/);
});

test("welcome gate is the first-launch language prompt without hiding the gate", () => {
  const gate = sliceFunction("WelcomeGateScreen", "WelcomeAuthModal");
  assert.match(gate, /aria-label=\{ts\("languageSelect"\)\}/);
  assert.match(gate, /onLanguageChange\(event\.target\.value as LanguageCode\)/);
  assert.match(app, /onLanguageChange=\{chooseLanguageFromWelcomeGate\}/);
  const chooser = app.slice(app.indexOf("function chooseLanguageFromWelcomeGate"), app.indexOf("function openGratitudeLensFromQuickCapture"));
  assert.match(chooser, /FIRST_RUN_LANGUAGE_PICKED_STORAGE_KEY, "yes"/);
  assert.match(chooser, /updatePreferences\(preferencePatchForLanguage\(language\), \{ silent: true \}\)/);
  const shouldShow = sliceFunction("shouldShowWelcomeGate", "setPostSignOutWelcomeState");
  assert.match(shouldShow, /getItem\(FIRST_RUN_LANGUAGE_PICKED_STORAGE_KEY\) !== "yes"/);
});

test("Listen for Scripture keeps its microphone icon because it recognizes spoken verses", () => {
  const listen = app.slice(app.indexOf("aria-label={ts('listen.compactTitle')}"), app.indexOf("aria-label={ts('listen.compactTitle')}") + 800);
  assert.match(listen, /<Mic /);
  assert.doesNotMatch(listen, /Headphones/);
});

test("new header labels exist in every locale", () => {
  for (const code of localeCodes) {
    const locale = JSON.parse(readFileSync(new URL(`../src/locales/${code}.json`, import.meta.url), "utf8"));
    for (const key of ["gratitudeCapturedToday", "openGratitudeLens", "captureGratitude"]) {
      assert.equal(typeof locale.labels[key], "string", `${code}.labels.${key}`);
      assert.ok(locale.labels[key].trim().length > 0, `${code}.labels.${key}`);
    }
  }
});

test("gratitude and share-card failures never surface raw English error text", () => {
  for (const fallback of ["wisdomPostcardFailedBody", "gratitudePostcardFailedBody", "gratitudeSaveFailedBody"]) {
    assert.match(app, new RegExp(`localizedErrorBody\\(error, ts, 'notifications\\.${fallback}'\\)`));
    assert.doesNotMatch(app, new RegExp(`error\\.message : ts\\('notifications\\.${fallback}'\\)`));
  }
  assert.equal(app.match(/if \(isUserCanceledShare\(error\)\) return;/g)?.length, 2);
  assert.match(app, /Object\.entries\(englishText\.errors\)\.find\(\(\[, value\]\) => value === error\.message\)/);
});
