import assert from "node:assert/strict";
import test from "node:test";
import { getScriptureOriginNotes } from "@/lib/scripture-origins";

test("original-language notes match the cited verse and ranges that contain it", () => {
  const [hebrew] = getScriptureOriginNotes("Proverbs 15:22");
  assert.equal(hebrew?.term, "סוֹד");
  assert.equal(hebrew.language, "hbo");
  const greek = getScriptureOriginNotes("Philippians 4:11");
  assert.equal(greek[0]?.term, "αὐτάρκης");
  assert.equal(greek[0].language, "grc");
  assert.deepEqual(getScriptureOriginNotes(" philippians 4:10 – 13 "), greek);
});

test("uncurated, chapter-only, and malformed selections do not receive a note", () => {
  for (const reference of [
    "Philippians 4:12",
    "Philippians 4:12-13",
    "Philippians 4",
    "Proverbs 16:22",
    "Proverbs 15:23-21",
    "Proverbs 15:0-22",
    "Proverbs 15:22; John 1:1",
  ]) {
    assert.deepEqual(getScriptureOriginNotes(reference), [], reference);
  }
});
