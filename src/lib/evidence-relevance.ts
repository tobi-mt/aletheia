const genericTerms = new Set([
  "all", "and", "any", "are", "ask", "but", "can", "did", "for", "get", "got", "had", "has", "her", "his", "how", "its",
  "let", "may", "not", "now", "one", "our", "out", "own", "see", "the", "too", "try", "use", "was", "way", "who", "why",
  "yes", "you", "about", "advice", "also", "anything", "been", "best", "bible", "biblical", "could", "decide", "decision", "does", "doing",
  "feel", "feeling", "from", "have", "help", "into", "just", "know", "life", "make", "more", "much", "need", "next",
  "only", "other", "plan", "plans", "really", "right", "say", "says", "should", "some", "something", "tell", "than",
  "that", "their", "them", "then", "there", "these", "they", "thing", "things", "this", "want", "what", "when", "where",
  "which", "while", "will", "wisdom", "with", "without", "work", "would", "your",
  "always", "anymore", "day", "days", "every", "everything", "going", "keep", "lot", "still", "time", "times", "year", "years",
]);
// Word families whose forms do not share a regular suffix (anxious/anxiety, afraid/fear).
const families = new Map([
  ["anxious", "anxiety"], ["anxiously", "anxiety"], ["anxieties", "anxiety"],
  ["afraid", "fear"], ["fearful", "fear"], ["fears", "fear"], ["scared", "fear"],
]);
const inflections = ["s", "es", "ed", "d", "ing", "er", "ers", "ness", "ful", "ly", "ment", "ments", "ion", "ions"];

function normalizeWord(word: string) {
  return word.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

/** Content words worth matching: long enough to carry meaning and not generic question scaffolding. */
export function meaningfulTerms(text: string) {
  const words = text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return [...new Set(words.filter((word) => word.length >= 3 && !genericTerms.has(word)).map(normalizeWord))];
}

/** Light, language-agnostic inflection matching (forgive/forgiveness, worry/worried) without broad stem collisions. */
export function termsMatch(left: string, right: string): boolean {
  if (left === right) return true;
  if ((families.get(left) ?? left) === (families.get(right) ?? right)) return true;
  if (/y$/u.test(left) || /y$/u.test(right)) {
    const softened = [left.replace(/y$/u, "i"), right.replace(/y$/u, "i")];
    if (inflectedMatch(softened[0], softened[1])) return true;
  }
  return inflectedMatch(left, right);
}

function inflectedMatch(left: string, right: string) {
  if (left === right) return true;
  const [shorter, longer] = left.length <= right.length ? [left, right] : [right, left];
  if (shorter.length >= 4 && longer.startsWith(shorter)) {
    const suffix = longer.slice(shorter.length);
    if (inflections.includes(suffix) && !(suffix.startsWith("er") && shorter.endsWith("e"))) return true;
  }
  let prefix = 0;
  while (prefix < shorter.length && shorter[prefix] === longer[prefix]) prefix += 1;
  return prefix >= 5 && prefix >= shorter.length - 2;
}

export function matchingTerms(questionTerms: readonly string[], text: string) {
  const candidates = meaningfulTerms(text);
  return questionTerms.filter((term) => candidates.some((candidate) => termsMatch(term, candidate)));
}

/** A phrase (possibly multi-word) is present when each of its meaningful words matches a question term. */
export function phraseMatches(questionTerms: readonly string[], phrase: string) {
  const terms = meaningfulTerms(phrase);
  return terms.length > 0 && terms.every((term) => questionTerms.some((questionTerm) => termsMatch(term, questionTerm)));
}
