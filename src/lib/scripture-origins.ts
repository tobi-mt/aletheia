import { parseScriptureSelection } from "@/lib/scripture-text-matches";

const scriptureOriginNotes = [
  {
    id: "proverbs1522Sod",
    book: "Proverbs",
    chapter: 15,
    verse: 22,
    language: "hbo",
    term: "סוֹד",
    transliteration: "sôd",
    sourceUrl: "https://www.sefaria.org/Proverbs.15.22",
  },
  {
    id: "philippians411Autarkes",
    book: "Philippians",
    chapter: 4,
    verse: 11,
    language: "grc",
    term: "αὐτάρκης",
    transliteration: "autarkēs",
    sourceUrl: "https://www.biblestudytools.com/sblg/philippians/passage/?q=philippians+4:11-13",
  },
] as const;

export function getScriptureOriginNotes(scripture: string) {
  // Match the exact selection: canonicalScriptureReference can widen a verse to a curated range.
  const selection = parseScriptureSelection(scripture);
  if (!selection || selection.startVerse === undefined) {
    return [];
  }
  const { book, chapter, startVerse, endVerse = startVerse } = selection;
  return scriptureOriginNotes.filter((note) =>
    note.book.toLowerCase() === book.toLowerCase() &&
    note.chapter === chapter &&
    note.verse >= startVerse &&
    note.verse <= endVerse
  );
}
