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
  assert.match(sheet, /saved = await onSave\(imageFile, note\);[\s\S]{0,120}\} finally \{\s*setIsSaving\(false\);\s*\}\s*if \(saved\) \{\s*resetDraft\(\);\s*onClose\(\);\s*\} else \{[\s\S]{0,140}setSaveFailed\(true\);/);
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

const loadLocale = (code) => JSON.parse(readFileSync(new URL(`../src/locales/${code}.json`, import.meta.url), "utf8"));
const lookup = (locale, key) => key.split(".").reduce((node, part) => node?.[part], locale);

test("gratitude save controls only use translation keys that resolve in every locale", () => {
  const sheet = sliceFunction("QuickGratitudeSheet", "GratitudeLensPanel");
  const keys = [...new Set([...sheet.matchAll(/ts\('([a-zA-Z0-9_.]+)'\)/g)].map((match) => match[1]))];
  assert.ok(keys.includes("labels.saving") && keys.includes("avatar.preparingPhoto"));
  assert.doesNotMatch(app, /labels\.preparingPhoto/);
  for (const code of localeCodes) {
    const locale = loadLocale(code);
    for (const key of keys) {
      const value = lookup(locale, key);
      assert.ok(typeof value === "string" && value.trim().length > 0, `${code}.${key}`);
    }
  }
});

test("quick capture shows busy and failure feedback inside the sheet", () => {
  const sheet = sliceFunction("QuickGratitudeSheet", "GratitudeLensPanel");
  assert.match(sheet, /aria-busy=\{isSaving \|\| isPreparingImage\}/);
  assert.match(sheet, /isSaving \? ts\('labels\.saving'\)/);
  assert.match(sheet, /\{saveFailed \?[\s\S]{0,200}role="alert"/);
  assert.match(sheet, /\} finally \{\s*setIsSaving\(false\);/);
});

test("gratitude saves locally before any server sync so the sheet never waits on the network", () => {
  const save = app.slice(app.indexOf("async function saveGratitudeEntry("), app.indexOf("async function syncNewGratitudeEntry("));
  assert.doesNotMatch(save, /fetch\(/);
  assert.match(save, /await persistGratitudeEntries\(/);
  assert.match(save, /void syncNewGratitudeEntry\(entry\)/);
  assert.ok(save.indexOf("persistGratitudeEntries(") < save.indexOf("syncNewGratitudeEntry(entry)"));
});

test("account, avatar and label strings are real translations, not repeated placeholders", () => {
  const keys = ["labels.maybeLater", "labels.undo", "labels.sync", "labels.notifications", "auth.guest", "auth.welcomeBack", "auth.signOut", "auth.signingOut", "auth.guestMode"];
  for (const code of ["pt", "yo", "ig", "ha"]) {
    const locale = loadLocale(code);
    const values = keys.map((key) => lookup(locale, key));
    assert.equal(new Set(values).size, values.length, `${code} placeholder repeats: ${values.join(" | ")}`);
    for (const [key, value] of Object.entries(locale.avatar)) {
      assert.doesNotMatch(String(value), /^Avatar:/, `${code}.avatar.${key}`);
    }
  }
});

test("gratitude uses a heart-and-camera mark instead of the giving/donation hand", () => {
  assert.doesNotMatch(header, /<HandHeart/);
  assert.equal(header.match(/<GratitudeCaptureIcon size=\{\d+\} theme=\{theme\} showCamera=\{!capturedGratitudeToday\} \/>/g)?.length, 2);
  const icon = sliceFunction("GratitudeCaptureIcon", "GratitudeCapturedBadge");
  assert.match(icon, /<Heart size=\{size\}/);
  assert.match(icon, /<Camera /);
  assert.match(app, /\{ key: "gratitude", label: ts\('labels\.gratitudeLens'\), icon: Heart \}/);
});

test("newly asked questions carry a timestamp so history never mislabels them as welcome guidance", () => {
  assert.match(app, /const userMessage: ChatMessage = \{[^}]*createdAt: new Date\(\)\.toISOString\(\) \};/);
  assert.match(app, /const reply: ChatMessage = \{[^}]*sources: fallback\.sources, createdAt: new Date\(\)\.toISOString\(\) \};/);
});

test("Bible reader toolbar compacts on narrow phones so the book name stays readable", () => {
  const reader = readFileSync(new URL("../src/components/bible-reader.tsx", import.meta.url), "utf8");
  const toolbar = reader.slice(reader.indexOf("<div ref={toolbarRef}"), reader.indexOf("onClick={() => setShowSettings(true)}") + 300);
  assert.match(toolbar, /<div ref=\{toolbarRef\} className="flex items-center gap-2 max-\[379px\]:gap-1\.5">/);
  assert.equal(toolbar.match(/max-\[379px\]:size-11/g)?.length, 2);
  assert.match(toolbar, /max-\[379px\]:px-3/);
});
