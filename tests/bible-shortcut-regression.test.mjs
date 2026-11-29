import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { bibleTranslations, groupBibleTranslationsByLanguage } from "@/lib/localization";

const app = readFileSync(new URL("../src/components/aletheia-app.tsx", import.meta.url), "utf8");
const reader = readFileSync(new URL("../src/components/bible-reader.tsx", import.meta.url), "utf8");
const localeCodes = ["en", "es", "fr", "pt", "de", "yo", "ig", "ha", "tl", "ar", "hi"];

test("header Bible icon is a labeled shortcut into the reader, not a hidden translation select", () => {
  const header = app.slice(app.indexOf('className="flex min-w-0 items-center gap-1 md:hidden"'), app.indexOf('aria-label={ts(\'listen.compactTitle\')}'));
  assert.equal(header.match(/onClick=\{openBibleFromHeader\}/g)?.length, 2, "mobile and desktop header both open the Bible");
  assert.equal(header.match(/aria-label=\{ts\('labels\.openBible'\)\}/g)?.length, 2);
  assert.doesNotMatch(header, /bibleTranslation: event\.target\.value/);

  const navigation = app.slice(app.indexOf("function openBibleFromHeader"), app.indexOf("function openListenForScriptureFromHome"));
  assert.match(navigation, /setRequestedLibrarySection\("bible"\)/);
  assert.match(navigation, /showView\("library"\)/);
});

test("a plain Bible request resumes the last-read chapter rather than a stale pinned passage", () => {
  const library = app.slice(app.indexOf("function LibraryPanel"), app.indexOf("function JournalPanel"));
  assert.match(library, /if \(requestedSection === "bible"\) setSavedPassage\(null\)/);
});

test("Settings keeps the canonical Bible translation preference", () => {
  assert.match(app, /ariaLabel=\{ts\('bibleSelect'\)\}[\s\S]{0,200}onPreferenceChange\(\{ bibleTranslation: value as BibleTranslation \}\)/);
});

test("reader translation chip opens a focused tray and persists the choice through the app", () => {
  assert.match(app, /onBibleTranslationChange=\{\(bibleTranslation\) => \{ void updatePreferences\(\{ bibleTranslation \}, \{ silent: true \}\); \}\}/);
  assert.match(app, /onTranslationChange=\{onBibleTranslationChange\}/);
  assert.match(reader, /onClick=\{\(\) => setShowTranslations\(true\)\}/);
  assert.match(reader, /<TranslationSheet /);
  assert.match(reader, /else if \(showTranslations\) setShowTranslations\(false\)/);
  assert.match(reader, /const sheetOpen = Boolean\(noteDraft\) \|\| showSettings \|\| showTranslations/);
});

test("first-time readers can switch translation from the book navigator too", () => {
  assert.match(reader, /onChangeTranslation=\{onTranslationChange \? \(\) => setShowTranslations\(true\) : undefined\}/);
  assert.equal(reader.match(/\{translationSheet\}/g)?.length, 2, "tray renders in both navigator and reader views");
});

test("reader translation copy and header label are localized in every language", () => {
  for (const code of localeCodes) {
    assert.match(reader, new RegExp(`\\n  ${code}: \\{ books: [^\\n]*changeTranslation: "[^"]+", nowReading: "[^"]+"`), code);
    const locale = JSON.parse(readFileSync(new URL(`../src/locales/${code}.json`, import.meta.url), "utf8"));
    assert.ok(locale.labels.openBible?.trim(), `${code} labels.openBible`);
  }
});

test("translation tray groups the reader language first, then the active translation's language", () => {
  const groups = groupBibleTranslationsByLanguage("de", "KJV");
  assert.equal(groups[0].language, "de");
  assert.equal(groups[1].language, "en");
  assert.ok(groups[1].translations.includes("KJV"));

  const listed = groups.flatMap((group) => group.translations);
  assert.equal(listed.length, Object.keys(bibleTranslations).length);
  assert.equal(new Set(listed).size, listed.length);
  assert.equal(new Set(groups.map((group) => group.language)).size, groups.length);
});
