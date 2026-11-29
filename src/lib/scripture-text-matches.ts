import { canonicalScriptureReference, localizedScriptureReference, type LanguageCode } from "@/lib/localization";

export function normalizeScriptureMatchText(text: string) {
  return text.replace(/[–—]/g, "-");
}

export function parseScriptureSelection(scripture: string) {
  const normalized = normalizeScriptureMatchText(scripture).replace(/\s+/g, " ").trim();
  const match = normalized.match(/^(.+?)\s+(\d+)(?::(\d+)(?:\s*-\s*(\d+))?)?$/);
  if (!match) {
    return null;
  }

  const chapter = Number(match[2]);
  const startVerse = match[3] ? Number(match[3]) : undefined;
  const endVerse = match[4] ? Number(match[4]) : startVerse;
  if (!Number.isFinite(chapter) || chapter < 1) {
    return null;
  }
  if (startVerse !== undefined && (!Number.isFinite(startVerse) || startVerse < 1)) {
    return null;
  }
  if (endVerse !== undefined && (!Number.isFinite(endVerse) || endVerse < 1)) {
    return null;
  }

  return { book: match[1].trim(), chapter, startVerse, endVerse };
}

export function scriptureTextMatches(text: string, allowedScriptures: readonly string[], language: LanguageCode) {
  const referencesByLabel = new Map<string, string>();
  for (const allowed of allowedScriptures) {
    const reference = canonicalScriptureReference(allowed);
    if (!reference) continue;
    for (const label of [reference, localizedScriptureReference(reference, language)]) {
      referencesByLabel.set(normalizeScriptureMatchText(label).toLowerCase(), reference);
    }
  }
  if (!referencesByLabel.size) return [];

  const alternatives = [...referencesByLabel.keys()]
    .sort((a, b) => b.length - a.length)
    .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const pattern = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{M}\\p{N}]|-\\d)`, "giu");

  return Array.from(normalizeScriptureMatchText(text).matchAll(pattern)).flatMap((match) => {
    const scripture = referencesByLabel.get(match[0].toLowerCase());
    return scripture === undefined ? [] : [{ label: match[0], scripture, index: match.index }];
  });
}
