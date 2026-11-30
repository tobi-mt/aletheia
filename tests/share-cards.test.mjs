import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  cardTextIsRtl,
  composeChallengeCard,
  composeQuoteCard,
  excerptForCard,
  fitCardText,
  isolateNumericRuns,
  scripturePassageText,
  shareUrlLabel,
  stripLeadingVerseNumbers,
} from "../src/lib/share-cards.ts";
import { createSeededRandom, hashSeed, pickArtwork } from "../src/lib/share-card-art.ts";

const app = readFileSync(new URL("../src/components/aletheia-app.tsx", import.meta.url), "utf8");
const cardsSource = readFileSync(new URL("../src/lib/share-cards.ts", import.meta.url), "utf8");
const measure = (text, fontSize) => text.length * fontSize * 0.5;

test("scripture passages join verse text without leaking verse numbers", () => {
  assert.equal(
    scripturePassageText({ text: "11 Not that I speak 12 I know", verses: [{ verse: "11", text: "Not that I speak." }, { verse: "12", text: "I know how." }] }),
    "Not that I speak. I know how."
  );
  assert.equal(stripLeadingVerseNumbers("22 Where there is no counsel, plans fail."), "Where there is no counsel, plans fail.");
  assert.equal(stripLeadingVerseNumbers("6 Remember this. 7 Let each man give. Give 10 coins."), "Remember this. Let each man give. Give 10 coins.");
});

test("quote cards never repeat the quote, reference, or principle", () => {
  const card = composeQuoteCard({
    eyebrow: "Scripture Memory",
    quote: "Where there is no counsel, plans fail. Proverbs 15:22",
    quoteStyle: "scripture",
    attribution: "Proverbs 15:22",
    reflection: "where there is no counsel plans fail",
  });
  assert.equal(card.quote, "Where there is no counsel, plans fail.");
  assert.equal(card.attribution, "Proverbs 15:22");
  assert.equal(card.reflection, undefined);

  const distinct = composeQuoteCard({ quote: "A", quoteStyle: "principle", reflection: "Plans become sturdier with counsel." });
  assert.equal(distinct.reflection, "Plans become sturdier with counsel.");
});

test("long text is excerpted at a sentence boundary before falling back to an ellipsis", () => {
  const text = "First sentence is here. Second sentence keeps going for a while. Third sentence is far too long to fit.";
  assert.equal(excerptForCard(text, 70), "First sentence is here. Second sentence keeps going for a while.");
  assert.equal(excerptForCard("one two three four five six", 14), "one two three…");
  assert.equal(excerptForCard("short", 40), "short");
});

test("text fitting shrinks the font before truncating", () => {
  const text = "word ".repeat(30).trim();
  const fitted = fitCardText(measure, text, { maxWidth: 600, maxHeight: 400, maxFontSize: 72, minFontSize: 30, lineHeight: 1.3 });
  assert.ok(fitted.fontSize < 72);
  assert.equal(fitted.truncated, false);
  assert.equal(fitted.lines.join(" "), text);

  const overflow = fitCardText(measure, "word ".repeat(400).trim(), { maxWidth: 600, maxHeight: 200, maxFontSize: 40, minFontSize: 30, lineHeight: 1.3 });
  assert.equal(overflow.fontSize, 30);
  assert.equal(overflow.truncated, true);
  assert.match(overflow.lines.at(-1), /…$/);
  assert.ok(overflow.lines.every((line) => measure(line, 30) <= 600));
});

test("bidi helpers keep mixed-language cards readable", () => {
  assert.equal(cardTextIsRtl("Not that I speak", true), false);
  assert.equal(cardTextIsRtl("فيلبي 4:11-13 · World English Bible"), true);
  assert.equal(cardTextIsRtl("4:11", true), true);
  assert.equal(isolateNumericRuns("فيلبي 4:11-13"), "فيلبي \u20664:11-13\u2069");
  assert.equal(shareUrlLabel("https://www.example.com/path?ref=share"), "example.com");
});

test("app share cards use localized brand copy and deduplicated content", () => {
  assert.doesNotMatch(app, /"Wisdom for stewards(hip)?"/);
  assert.doesNotMatch(app, /footer: payload\.footer \|\| ts\('labels\.sharePrincipleNotStory'\)/);
  const scriptureCard = app.slice(app.indexOf("function shareScriptureMemoryCard"), app.indexOf("function askAboutCompanionCard"));
  assert.match(scriptureCard, /read\.kind === "unavailable"/);
  assert.match(scriptureCard, /scripturePassageText\(read\)/);
  assert.doesNotMatch(scriptureCard, /\$\{read\.text\}/);
  assert.match(app, /stickerLabel: \(sticker\) =>/);
  assert.match(app, /ts\("labels\.appTagline"\)/);
});

test("challenge cards clamp the day and never repeat the title, practice, or note", () => {
  const card = composeChallengeCard({
    eyebrow: "Challenge day",
    title: "Seven days of **gratitude**",
    progressLabel: "Day 9 of 7",
    day: 9,
    totalDays: 7,
    scriptureLabel: "Scripture",
    scripture: "Philippians 4:11-13",
    practiceLabel: "Practice",
    practice: "Seven days of gratitude",
    noteLabel: "Note",
    note: "  ",
    cta: "Try this day",
  });
  assert.equal(card.day, 7);
  assert.equal(card.title, "Seven days of gratitude");
  assert.equal(card.practice, undefined, "practice that repeats the title is dropped");
  assert.equal(card.practiceLabel, undefined, "an orphan label is never drawn");
  assert.equal(card.note, undefined);
  assert.equal(card.scripture, "Philippians 4:11-13");

  const withNote = composeChallengeCard({ eyebrow: "", title: "Rest", progressLabel: "", day: 0, totalDays: 0, practice: "Take one quiet walk.", note: "Take one quiet walk." });
  assert.equal(withNote.day, 1);
  assert.equal(withNote.totalDays, 1);
  assert.equal(withNote.note, undefined, "a note that repeats the practice is dropped");
});

test("every generated card type uses the shared share-card renderers", () => {
  const blobFactory = app.slice(app.indexOf("function createWisdomPostcardBlob"), app.indexOf("function challengeDayCardContent"));
  assert.match(blobFactory, /renderChallengeCard\(payload\.challenge, options\)/);
  assert.match(blobFactory, /renderQuoteCard\(/);
  assert.doesNotMatch(blobFactory, /document\.createElement\("canvas"\)/);
  assert.doesNotMatch(app, /function drawWrappedCanvasText/);
  assert.equal(app.match(/challenge: challengeDayCardContent\(/g)?.length, 2, "share action and debug hook build the same card");
  assert.match(app, /aletheia-challenge-day-\$\{day\}\.jpg/);
});

test("card artwork is stable per text and follows the passage imagery", () => {
  const verse = "He leadeth me beside the still waters. Psalm 23:2";
  assert.deepEqual(pickArtwork(verse), pickArtwork(`  ${verse.replace(" ", "  ")} `), "whitespace never changes the artwork");
  assert.notEqual(hashSeed("Psalm 23"), hashSeed("Psalm 24"));
  assert.equal(pickArtwork(verse).scene, "waters");
  assert.equal(pickArtwork("I will lift up mine eyes unto the hills").scene, "mountains");
  assert.equal(pickArtwork("I am the vine, ye are the branches").scene, "olive");
  assert.equal(pickArtwork("Thy word is a lamp unto my feet").scene, "rays");
  assert.equal(pickArtwork("He shall direct thy paths").scene, "hills");
  const night = pickArtwork("I will both lay me down in peace, and sleep");
  assert.deepEqual([night.scene, night.mood], ["night", "night"]);
  assert.notEqual(pickArtwork("Rest in this").mood, "night", "only night scenes use the night palette");
  assert.equal(pickArtwork("توكل على الرب", { fallbackScene: "hills" }).scene, "hills", "untranslated imagery falls back safely");

  const random = createSeededRandom(hashSeed("seed"));
  const values = Array.from({ length: 500 }, random);
  assert.ok(values.every((value) => value >= 0 && value < 1));
  assert.deepEqual(Array.from({ length: 5 }, createSeededRandom(42)), Array.from({ length: 5 }, createSeededRandom(42)));
});

test("quote and challenge cards paint artwork under the grain and keep overlay text on fixed light ink", () => {
  for (const renderer of ["renderQuoteCard", "renderChallengeCard"]) {
    const start = cardsSource.indexOf(`export async function ${renderer}(`);
    const body = cardsSource.slice(start, cardsSource.indexOf("\n}\n", start));
    assert.match(body, /drawBackdrop\(context, palette, \(\) => drawArtwork\(context, artwork, rect\)\)/, `${renderer} paints artwork before grain`);
    assert.match(body, /drawArtPill\(context, content\.eyebrow/, `${renderer} keeps the eyebrow legible on the art`);
  }
  assert.match(cardsSource, /import \{ drawArtwork, pickArtwork \} from "@\/lib\/share-card-art";/, "alias import works for Next and the test loader");
});
