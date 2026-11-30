// Shareable image cards (wisdom/scripture quote cards and gratitude postcards).
// The pure helpers at the top are DOM-free so they can be unit tested; the
// canvas renderers below only touch the DOM when they are called.

import { drawArtwork, pickArtwork } from "@/lib/share-card-art";

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1350;

export type ShareCardPalette = {
  background: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  glow: string;
};

export type ShareCardBrand = {
  name: string;
  tagline: string;
  url?: string;
  logoSrc?: string;
};

export type QuoteCardContent = {
  eyebrow: string;
  quote: string;
  quoteStyle: "scripture" | "principle";
  attribution?: string;
  reflection?: string;
};

type MeasureText = (text: string, fontSize: number) => number;

export function normalizeCardText(text: string | null | undefined) {
  return (text ?? "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function comparableCardText(text: string) {
  return normalizeCardText(text)
    .toLocaleLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function cardTextsOverlap(left: string, right: string) {
  const a = comparableCardText(left);
  const b = comparableCardText(right);
  if (!a || !b) return false;
  if (a === b) return true;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return shorter.length >= 12 && ` ${longer} `.includes(` ${shorter} `);
}

/** Joins passage verses into one clean reading, without verse numbers. */
export function scripturePassageText(read: { text: string; verses?: Array<{ verse: string; text: string }> }) {
  const verses = read.verses?.map((verse) => normalizeCardText(verse.text)).filter(Boolean) ?? [];
  if (verses.length) return verses.join(" ");
  return stripLeadingVerseNumbers(read.text);
}

/** Removes inline verse numbers only when they follow the passage's own numbering sequence. */
export function stripLeadingVerseNumbers(text: string) {
  const normalized = normalizeCardText(text);
  const leading = normalized.match(/^(\d{1,3})\s+(?=\S)/);
  if (!leading) return normalized;
  let expected = Number(leading[1]);
  let result = normalized.slice(leading[0].length);
  for (;;) {
    expected += 1;
    const marker = new RegExp(`(^|[\\s.;:!?,”’"'»)\\]])${expected}\\s+(?=\\S)`);
    const match = result.match(marker);
    if (!match || match.index === undefined) break;
    result = `${result.slice(0, match.index)}${match[1]}${result.slice(match.index + match[0].length)}`;
  }
  return result.replace(/\s+/g, " ").trim();
}

const SENTENCE_END = /[.!?;:।؟۔。]["”’»)]*$/u;

/** Shortens long text at a sentence boundary when possible so cards never end mid-thought. */
export function excerptForCard(text: string, maxChars: number) {
  const normalized = normalizeCardText(text);
  if (normalized.length <= maxChars) return normalized;
  const words = normalized.split(" ");
  let excerpt = "";
  let lastSentence = "";
  for (const word of words) {
    const next = excerpt ? `${excerpt} ${word}` : word;
    if (next.length > maxChars) break;
    excerpt = next;
    if (SENTENCE_END.test(word)) lastSentence = excerpt;
  }
  if (lastSentence.length >= maxChars * 0.45) return lastSentence;
  return `${(excerpt || normalized.slice(0, maxChars)).replace(/[\s,;:.]+$/u, "")}…`;
}

/** Builds deduplicated card content: nothing appears twice on a shared card. */
export function composeQuoteCard(input: {
  eyebrow?: string;
  quote: string;
  quoteStyle: QuoteCardContent["quoteStyle"];
  attribution?: string;
  reflection?: string;
  maxQuoteChars?: number;
}): QuoteCardContent {
  const attribution = normalizeCardText(input.attribution);
  let quote = normalizeCardText(input.quote);
  if (attribution && quote.toLocaleLowerCase().endsWith(attribution.toLocaleLowerCase())) {
    quote = quote.slice(0, quote.length - attribution.length).replace(/[\s—–-]+$/u, "").trim();
  }
  quote = excerptForCard(quote, input.maxQuoteChars ?? (input.quoteStyle === "scripture" ? 360 : 240));
  let reflection = normalizeCardText(input.reflection);
  if (reflection && (cardTextsOverlap(reflection, quote) || (attribution && cardTextsOverlap(reflection, attribution)))) {
    reflection = "";
  }
  return {
    eyebrow: normalizeCardText(input.eyebrow),
    quote,
    quoteStyle: input.quoteStyle,
    attribution: attribution && !cardTextsOverlap(attribution, quote) ? attribution : undefined,
    reflection: reflection ? excerptForCard(reflection, 200) : undefined,
  };
}

export type ChallengeCardContent = {
  eyebrow: string;
  title: string;
  progressLabel: string;
  day: number;
  totalDays: number;
  scriptureLabel?: string;
  scripture?: string;
  practiceLabel?: string;
  practice?: string;
  noteLabel?: string;
  note?: string;
  cta?: string;
};

/** Normalizes a challenge-day card so the day is in range and no line repeats another. */
export function composeChallengeCard(input: ChallengeCardContent): ChallengeCardContent {
  const totalDays = Math.max(1, Math.round(input.totalDays) || 1);
  const day = Math.min(totalDays, Math.max(1, Math.round(input.day) || 1));
  const title = normalizeCardText(input.title);
  const scripture = normalizeCardText(input.scripture);
  let practice = normalizeCardText(input.practice);
  if (practice && cardTextsOverlap(practice, title)) practice = "";
  let note = normalizeCardText(input.note);
  if (note && [title, practice, scripture].some((text) => text && cardTextsOverlap(note, text))) note = "";
  return {
    eyebrow: normalizeCardText(input.eyebrow),
    title: excerptForCard(title, 90),
    progressLabel: normalizeCardText(input.progressLabel),
    day,
    totalDays,
    scriptureLabel: scripture ? normalizeCardText(input.scriptureLabel) : undefined,
    scripture: scripture || undefined,
    practiceLabel: practice ? normalizeCardText(input.practiceLabel) : undefined,
    practice: practice ? excerptForCard(practice, 220) : undefined,
    noteLabel: note ? normalizeCardText(input.noteLabel) : undefined,
    note: note ? excerptForCard(note, 150) : undefined,
    cta: normalizeCardText(input.cta) || undefined,
  };
}

export function wrapCardText(measure: MeasureText, text: string, fontSize: number, maxWidth: number, maxLines = Infinity) {
  const words = normalizeCardText(text).split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  let consumed = 0;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next, fontSize) > maxWidth) {
      lines.push(line);
      if (lines.length === maxLines) {
        line = "";
        break;
      }
      line = word;
    } else {
      line = next;
    }
    consumed += 1;
  }
  if (line && lines.length < maxLines) lines.push(line);
  const truncated = consumed < words.length;
  if (truncated && lines.length) {
    let last = lines[lines.length - 1];
    while (last.includes(" ") && measure(`${last}…`, fontSize) > maxWidth) {
      last = last.slice(0, last.lastIndexOf(" "));
    }
    lines[lines.length - 1] = `${last.replace(/[\s,;:.]+$/u, "")}…`;
  }
  return { lines, truncated };
}

/** Picks the largest font size whose wrapped lines fit the box; truncates only at the minimum size. */
export function fitCardText(
  measure: MeasureText,
  text: string,
  box: { maxWidth: number; maxHeight: number; maxFontSize: number; minFontSize: number; lineHeight: number }
) {
  for (let fontSize = box.maxFontSize; fontSize >= box.minFontSize; fontSize -= 2) {
    const lineHeight = Math.round(fontSize * box.lineHeight);
    const maxLines = Math.max(1, Math.floor(box.maxHeight / lineHeight));
    const wrapped = wrapCardText(measure, text, fontSize, box.maxWidth, maxLines);
    if (!wrapped.truncated) {
      return { fontSize, lineHeight, lines: wrapped.lines, truncated: false };
    }
  }
  const fontSize = box.minFontSize;
  const lineHeight = Math.round(fontSize * box.lineHeight);
  const wrapped = wrapCardText(measure, text, fontSize, box.maxWidth, Math.max(1, Math.floor(box.maxHeight / lineHeight)));
  return { fontSize, lineHeight, lines: wrapped.lines, truncated: wrapped.truncated };
}

export function shareUrlLabel(url: string | undefined) {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    return parsed.host.replace(/^www\./, "");
  } catch {
    return url.replace(/^https?:\/\//, "").replace(/[?#].*$/, "").replace(/\/$/, "");
  }
}

// ---------------------------------------------------------------------------
// Canvas rendering
// ---------------------------------------------------------------------------

const SERIF_STACK = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Noto Serif", "Noto Naskh Arabic", "Noto Serif Devanagari", serif';
const SANS_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Arabic", "Noto Sans Devanagari", sans-serif';

export function withAlpha(color: string, alpha: number) {
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
  if (!hex) return color;
  const full = hex.length === 3 ? hex.split("").map((char) => char + char).join("") : hex;
  const value = Number.parseInt(full, 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${Math.max(0, Math.min(1, alpha))})`;
}

const RTL_CHAR = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/u;
const STRONG_CHAR = /[\p{L}]/u;

/** Direction follows the text's first strong character, so an English verse stays LTR inside an Arabic UI. */
export function cardTextIsRtl(text: string, fallbackRtl = false) {
  for (const char of text) {
    if (RTL_CHAR.test(char)) return true;
    if (STRONG_CHAR.test(char)) return false;
  }
  return fallbackRtl;
}

/** Keeps references such as "4:11-13" in reading order when they sit inside right-to-left text. */
export function isolateNumericRuns(text: string) {
  return text.replace(/\d+(?:[:.,\-–—]\d+)+/g, (run) => `\u2066${run}\u2069`);
}

function fillCardText(context: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth?: number) {
  const previous = context.direction;
  const rtl = cardTextIsRtl(text, previous === "rtl");
  context.direction = rtl ? "rtl" : "ltr";
  const value = rtl ? isolateNumericRuns(text) : text;
  if (maxWidth === undefined) {
    context.fillText(value, x, y);
  } else {
    context.fillText(value, x, y, maxWidth);
  }
  context.direction = previous;
}

type CanvasSetup = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  rtl: boolean;
};

function createCardCanvas(rtl: boolean): CanvasSetup {
  const canvas = document.createElement("canvas");
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  context.direction = rtl ? "rtl" : "ltr";
  context.textBaseline = "alphabetic";
  return { canvas, context, rtl };
}

function setFont(context: CanvasRenderingContext2D, weight: number, size: number, family: string, tracking = 0) {
  context.font = `${weight} ${size}px ${family}`;
  if ("letterSpacing" in context) {
    (context as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${tracking}px`;
  }
}

function measureWith(context: CanvasRenderingContext2D, weight: number, family: string, tracking = 0): MeasureText {
  return (text, fontSize) => {
    setFont(context, weight, fontSize, family, tracking);
    return context.measureText(text).width;
  };
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = document.createElement("img");
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image failed to load"));
    image.src = src;
  });
}

async function loadOptionalImage(src: string | undefined) {
  if (!src) return null;
  try {
    return await loadImage(src);
  } catch {
    return null;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: "image/png" | "image/jpeg", quality?: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Card export failed"))), type, quality);
  });
}

// Deterministic film grain keeps flat gradients from banding after social-media recompression.
function drawGrain(context: CanvasRenderingContext2D, strength = 7) {
  const { width, height } = context.canvas;
  const image = context.getImageData(0, 0, width, height);
  const data = image.data;
  let seed = 0x2f6b9d;
  for (let index = 0; index < data.length; index += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const noise = ((seed >>> 24) / 255 - 0.5) * strength;
    data[index] += noise;
    data[index + 1] += noise;
    data[index + 2] += noise;
  }
  context.putImageData(image, 0, 0);
}

// Artwork is painted before the grain pass so the illustration and backdrop share one film texture.
function drawBackdrop(context: CanvasRenderingContext2D, palette: ShareCardPalette, paintArtwork?: () => void) {
  const width = SHARE_CARD_WIDTH;
  const height = SHARE_CARD_HEIGHT;
  const base = context.createLinearGradient(0, 0, width * 0.35, height);
  base.addColorStop(0, palette.surface);
  base.addColorStop(1, palette.background);
  context.fillStyle = base;
  context.fillRect(0, 0, width, height);

  const warm = context.createRadialGradient(width * 0.86, height * 0.06, 20, width * 0.86, height * 0.06, width * 0.78);
  warm.addColorStop(0, withAlpha(palette.accent, 0.26));
  warm.addColorStop(1, withAlpha(palette.accent, 0));
  context.fillStyle = warm;
  context.fillRect(0, 0, width, height);

  const cool = context.createRadialGradient(width * 0.08, height * 0.96, 20, width * 0.08, height * 0.96, width * 0.85);
  cool.addColorStop(0, withAlpha(palette.glow, 0.3));
  cool.addColorStop(1, withAlpha(palette.glow, 0));
  context.fillStyle = cool;
  context.fillRect(0, 0, width, height);

  paintArtwork?.();
  drawGrain(context);

  context.strokeStyle = withAlpha(palette.accent, 0.42);
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(34, 34, width - 68, height - 68, 38);
  context.stroke();
  context.strokeStyle = withAlpha(palette.accent, 0.16);
  context.lineWidth = 1.5;
  context.beginPath();
  context.roundRect(48, 48, width - 96, height - 96, 28);
  context.stroke();
}

function drawOrnament(context: CanvasRenderingContext2D, centerX: number, centerY: number, palette: ShareCardPalette) {
  context.strokeStyle = withAlpha(palette.accent, 0.6);
  context.fillStyle = withAlpha(palette.accent, 0.85);
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(centerX - 74, centerY);
  context.lineTo(centerX - 16, centerY);
  context.moveTo(centerX + 16, centerY);
  context.lineTo(centerX + 74, centerY);
  context.stroke();
  context.beginPath();
  context.moveTo(centerX, centerY - 7);
  context.lineTo(centerX + 7, centerY);
  context.lineTo(centerX, centerY + 7);
  context.lineTo(centerX - 7, centerY);
  context.closePath();
  context.fill();
}

function drawLogo(context: CanvasRenderingContext2D, logo: HTMLImageElement | null, x: number, y: number, size: number, palette: ShareCardPalette) {
  context.save();
  context.beginPath();
  context.roundRect(x, y, size, size, size * 0.24);
  if (logo) {
    context.clip();
    context.drawImage(logo, x, y, size, size);
  } else {
    context.fillStyle = palette.accent;
    context.fill();
    context.fillStyle = palette.background;
    setFont(context, 700, size * 0.56, SERIF_STACK);
    context.textAlign = "center";
    fillCardText(context, "A", x + size / 2, y + size * 0.72);
  }
  context.restore();
}

/** Centered brand lockup: logo, name and tagline, with the share link underneath. */
function drawBrandFooter(context: CanvasRenderingContext2D, brand: ShareCardBrand, logo: HTMLImageElement | null, palette: ShareCardPalette, rtl: boolean) {
  const top = SHARE_CARD_HEIGHT - 214;
  context.strokeStyle = withAlpha(palette.accent, 0.22);
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(SHARE_CARD_WIDTH * 0.24, top);
  context.lineTo(SHARE_CARD_WIDTH * 0.76, top);
  context.stroke();

  const logoSize = 62;
  const gap = 18;
  setFont(context, 700, 36, SERIF_STACK, 0.5);
  const nameWidth = context.measureText(brand.name).width;
  setFont(context, 500, 21, SANS_STACK, 0.4);
  const taglineWidth = Math.min(420, context.measureText(brand.tagline).width);
  const textWidth = Math.max(nameWidth, taglineWidth);
  const total = logoSize + gap + textWidth;
  const startX = (SHARE_CARD_WIDTH - total) / 2;
  const logoX = rtl ? startX + textWidth + gap : startX;
  const textX = rtl ? startX + textWidth : startX + logoSize + gap;
  const lockupY = top + 38;
  drawLogo(context, logo, logoX, lockupY, logoSize, palette);
  context.textAlign = rtl ? "right" : "left";
  context.fillStyle = palette.text;
  setFont(context, 700, 36, SERIF_STACK, 0.5);
  fillCardText(context, brand.name, textX, lockupY + 32);
  context.fillStyle = palette.muted;
  setFont(context, 500, 21, SANS_STACK, 0.4);
  fillCardText(context, brand.tagline, textX, lockupY + 60, 420);

  const url = shareUrlLabel(brand.url);
  if (url) {
    context.textAlign = "center";
    context.fillStyle = withAlpha(palette.muted, 0.9);
    setFont(context, 600, 20, SANS_STACK, 1.2);
    context.direction = "ltr";
    fillCardText(context, url, SHARE_CARD_WIDTH / 2, SHARE_CARD_HEIGHT - 70);
    context.direction = rtl ? "rtl" : "ltr";
  }
}

// ---------------------------------------------------------------------------
// Artwork window shared by the quote and challenge cards
// ---------------------------------------------------------------------------

const ART_MARGIN = 72;
const ART_RADIUS = 36;
// Overlay text sits on the illustration, so it uses fixed light inks rather than theme accents.
const ART_INK = "#fff8ea";
const ART_GOLD = "#f3d38a";

type ArtRect = { x: number; y: number; width: number; height: number; radius: number };

function artRect(height: number): ArtRect {
  return { x: ART_MARGIN, y: ART_MARGIN, width: SHARE_CARD_WIDTH - ART_MARGIN * 2, height, radius: ART_RADIUS };
}

function drawArtScrim(context: CanvasRenderingContext2D, rect: ArtRect, edge: "top" | "bottom", depth: number, alpha: number) {
  context.save();
  context.beginPath();
  context.roundRect(rect.x, rect.y, rect.width, rect.height, rect.radius);
  context.clip();
  const start = edge === "bottom" ? rect.y + rect.height : rect.y;
  const end = edge === "bottom" ? start - depth : start + depth;
  const gradient = context.createLinearGradient(0, start, 0, end);
  gradient.addColorStop(0, `rgba(8, 10, 16, ${alpha})`);
  gradient.addColorStop(1, "rgba(8, 10, 16, 0)");
  context.fillStyle = gradient;
  context.fillRect(rect.x, Math.min(start, end), rect.width, depth);
  context.restore();
}

function drawArtFrame(context: CanvasRenderingContext2D, rect: ArtRect, palette: ShareCardPalette) {
  context.strokeStyle = "rgba(255, 255, 255, 0.2)";
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(rect.x + 8, rect.y + 8, rect.width - 16, rect.height - 16, rect.radius - 8);
  context.stroke();
  context.strokeStyle = withAlpha(palette.accent, 0.5);
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(rect.x, rect.y, rect.width, rect.height, rect.radius);
  context.stroke();
}

/** Frosted-glass label pill that stays legible on any part of the illustration. */
function drawArtPill(context: CanvasRenderingContext2D, text: string, centerY: number, locale: string) {
  if (!text) return;
  const label = text.toLocaleUpperCase(locale);
  const tracking = /[\u0600-\u06ff\u0900-\u097f]/.test(label) ? 0 : 4;
  const measure = measureWith(context, 700, SANS_STACK, tracking);
  let size = 24;
  while (size > 17 && measure(label, size) > 700) size -= 1;
  const width = Math.min(760, measure(label, size) + 64);
  const height = size + 30;
  context.save();
  context.shadowColor = "rgba(0, 0, 0, 0.25)";
  context.shadowBlur = 18;
  context.fillStyle = "rgba(14, 16, 24, 0.42)";
  context.beginPath();
  context.roundRect(SHARE_CARD_WIDTH / 2 - width / 2, centerY - height / 2, width, height, height / 2);
  context.fill();
  context.restore();
  context.strokeStyle = "rgba(255, 255, 255, 0.34)";
  context.lineWidth = 1.5;
  context.beginPath();
  context.roundRect(SHARE_CARD_WIDTH / 2 - width / 2, centerY - height / 2, width, height, height / 2);
  context.stroke();
  setFont(context, 700, size, SANS_STACK, tracking);
  context.fillStyle = ART_INK;
  context.textAlign = "center";
  fillCardText(context, label, SHARE_CARD_WIDTH / 2, centerY + size * 0.36, 700);
}

export async function renderQuoteCard(
  content: QuoteCardContent,
  options: { palette: ShareCardPalette; brand: ShareCardBrand; locale: string; rtl?: boolean }
) {
  const { palette, brand, locale } = options;
  const { canvas, context, rtl } = createCardCanvas(Boolean(options.rtl));
  const logo = await loadOptionalImage(brand.logoSrc);

  const centerX = SHARE_CARD_WIDTH / 2;
  const contentBottom = SHARE_CARD_HEIGHT - 250;
  const maxWidth = 860;
  const serifWeight = content.quoteStyle === "scripture" ? 500 : 600;
  const measureQuote = measureWith(context, serifWeight, SERIF_STACK);
  const maxFontSize = content.quoteStyle === "scripture" ? 66 : 72;
  const comfortableFontSize = content.quoteStyle === "scripture" ? 44 : 48;

  const reflection = content.reflection
    ? fitCardText(measureWith(context, 400, SANS_STACK), content.reflection, { maxWidth: 820, maxHeight: 150, maxFontSize: 32, minFontSize: 26, lineHeight: 1.42 })
    : null;
  const attributionHeight = content.attribution ? 78 : 0;
  const reflectionHeight = reflection ? 64 + reflection.lines.length * reflection.lineHeight : 0;
  const quoteBudget = (artHeight: number) => contentBottom - (ART_MARGIN + artHeight + 44) - attributionHeight - reflectionHeight - 16;

  // Give the artwork as much room as the words allow: shrink it before shrinking the type.
  const artHeights = [500, 460, 420, 380, 340, 300, 260, 230];
  let artHeight = artHeights[artHeights.length - 1];
  let quote = fitCardText(measureQuote, content.quote, { maxWidth, maxHeight: quoteBudget(artHeight), maxFontSize, minFontSize: 34, lineHeight: 1.3 });
  for (const candidate of artHeights) {
    const fitted = fitCardText(measureQuote, content.quote, { maxWidth, maxHeight: quoteBudget(candidate), maxFontSize, minFontSize: comfortableFontSize, lineHeight: 1.3 });
    if (!fitted.truncated) {
      artHeight = candidate;
      quote = fitted;
      break;
    }
  }

  const rect = artRect(artHeight);
  const artwork = pickArtwork(`${content.quote} ${content.attribution ?? ""}`);
  drawBackdrop(context, palette, () => drawArtwork(context, artwork, rect));
  drawArtScrim(context, rect, "bottom", Math.min(220, artHeight * 0.5), 0.55);
  drawArtFrame(context, rect, palette);
  drawArtPill(context, content.eyebrow, rect.y + rect.height - 52, locale);

  const contentTop = rect.y + rect.height + 44;
  const quoteHeight = quote.lines.length * quote.lineHeight;
  const blockHeight = quoteHeight + attributionHeight + reflectionHeight;
  let y = contentTop + Math.max(0, (contentBottom - contentTop - blockHeight) / 2);

  context.fillStyle = palette.text;
  context.textAlign = "center";
  setFont(context, serifWeight, quote.fontSize, SERIF_STACK);
  quote.lines.forEach((line, index) => {
    fillCardText(context, line, centerX, y + quote.fontSize + index * quote.lineHeight, maxWidth + 20);
  });
  y += quoteHeight;

  if (content.attribution) {
    context.fillStyle = palette.accentText;
    let size = 28;
    const measure = measureWith(context, 700, SANS_STACK, 1.5);
    while (size > 20 && measure(content.attribution, size) > maxWidth) size -= 1;
    setFont(context, 700, size, SANS_STACK, 1.5);
    fillCardText(context, content.attribution, centerX, y + 58, maxWidth);
    y += attributionHeight;
  }

  if (reflection) {
    drawOrnament(context, centerX, y + 22, palette);
    context.fillStyle = palette.muted;
    setFont(context, 400, reflection.fontSize, SANS_STACK);
    reflection.lines.forEach((line, index) => {
      fillCardText(context, line, centerX, y + 64 + reflection.fontSize * 0.9 + index * reflection.lineHeight, 840);
    });
  }

  drawBrandFooter(context, brand, logo, palette, rtl);
  return canvasToBlob(canvas, "image/jpeg", 0.92);
}

function drawSmallLabel(context: CanvasRenderingContext2D, text: string, x: number, y: number, palette: ShareCardPalette, locale: string) {
  const label = text.toLocaleUpperCase(locale);
  setFont(context, 700, 20, SANS_STACK, /[\u0600-\u06ff\u0900-\u097f]/.test(label) ? 0 : 3.5);
  context.fillStyle = withAlpha(palette.muted, 0.92);
  fillCardText(context, label, x, y, 820);
}

/** Day markers: one segment per day for short challenges, a continuous track for long ones. */
function drawDayProgress(context: CanvasRenderingContext2D, day: number, totalDays: number, y: number, colors: { filled: string; empty: string }, rtl: boolean) {
  const trackWidth = Math.min(620, Math.max(240, totalDays * 72));
  const left = (SHARE_CARD_WIDTH - trackWidth) / 2;
  const height = 12;
  if (totalDays <= 14) {
    const gap = 10;
    const segment = (trackWidth - gap * (totalDays - 1)) / totalDays;
    for (let index = 0; index < totalDays; index += 1) {
      const slot = rtl ? totalDays - 1 - index : index;
      const x = left + slot * (segment + gap);
      context.fillStyle = index < day ? colors.filled : colors.empty;
      context.beginPath();
      context.roundRect(x, y, segment, height, height / 2);
      context.fill();
    }
    return;
  }
  context.fillStyle = colors.empty;
  context.beginPath();
  context.roundRect(left, y, trackWidth, height, height / 2);
  context.fill();
  const filled = Math.max(height, (trackWidth * day) / totalDays);
  context.fillStyle = colors.filled;
  context.beginPath();
  context.roundRect(rtl ? left + trackWidth - filled : left, y, filled, height, height / 2);
  context.fill();
}

/** Challenge-day card in the same visual system as the quote card. */
export async function renderChallengeCard(
  input: ChallengeCardContent,
  options: { palette: ShareCardPalette; brand: ShareCardBrand; locale: string; rtl?: boolean }
) {
  const { palette, brand, locale } = options;
  const content = composeChallengeCard(input);
  const { canvas, context, rtl } = createCardCanvas(Boolean(options.rtl));
  const logo = await loadOptionalImage(brand.logoSrc);

  const centerX = SHARE_CARD_WIDTH / 2;
  const maxWidth = 860;
  const ctaHeight = content.cta ? 96 : 0;
  const contentBottom = SHARE_CARD_HEIGHT - 240 - ctaHeight;
  const gapBelowArt = 36;
  const minArt = 250;
  const maxArt = 460;

  const title = fitCardText(measureWith(context, 600, SERIF_STACK), content.title, { maxWidth, maxHeight: 180, maxFontSize: 64, minFontSize: 40, lineHeight: 1.22 });
  const note = content.note
    ? fitCardText(measureWith(context, 400, SANS_STACK), `“${content.note}”`, { maxWidth: 780, maxHeight: 84, maxFontSize: 27, minFontSize: 23, lineHeight: 1.42 })
    : null;
  const titleHeight = title.lines.length * title.lineHeight;
  const scriptureHeight = content.scripture ? 94 : 0;
  const noteHeight = note ? 40 + note.lines.length * note.lineHeight : 0;
  const fixedHeight = titleHeight + 64 + scriptureHeight + noteHeight;
  const fitPractice = (maxHeight: number) =>
    content.practice
      ? fitCardText(measureWith(context, 500, SERIF_STACK), content.practice, { maxWidth: 820, maxHeight, maxFontSize: 38, minFontSize: 28, lineHeight: 1.36 })
      : null;

  // Size the artwork from what the words need, then give any leftover space back to the practice.
  const natural = fitPractice(230);
  const naturalPracticeHeight = natural ? 70 + natural.lines.length * natural.lineHeight : 0;
  const room = contentBottom - ART_MARGIN - gapBelowArt - fixedHeight - naturalPracticeHeight;
  const artHeight = Math.round(Math.max(minArt, Math.min(maxArt, room)));
  const contentTop = ART_MARGIN + artHeight + gapBelowArt;
  const practice = natural && room < minArt ? fitPractice(Math.max(80, contentBottom - contentTop - fixedHeight - 70)) : natural;
  const practiceHeight = practice ? 70 + practice.lines.length * practice.lineHeight : 0;

  const rect = artRect(artHeight);
  const artwork = pickArtwork(`${content.title} ${content.practice ?? ""} ${content.day}`, { fallbackScene: "hills" });
  drawBackdrop(context, palette, () => drawArtwork(context, artwork, rect));
  drawArtScrim(context, rect, "top", 150, 0.42);
  drawArtScrim(context, rect, "bottom", Math.min(220, artHeight * 0.6), 0.62);
  drawArtFrame(context, rect, palette);
  drawArtPill(context, content.eyebrow, rect.y + 64, locale);

  const progressY = rect.y + rect.height - (content.progressLabel ? 96 : 52);
  drawDayProgress(context, content.day, content.totalDays, progressY, { filled: ART_GOLD, empty: "rgba(255, 255, 255, 0.3)" }, rtl);
  if (content.progressLabel) {
    context.textAlign = "center";
    context.fillStyle = ART_INK;
    setFont(context, 700, 28, SANS_STACK, 0.6);
    fillCardText(context, content.progressLabel, centerX, rect.y + rect.height - 36, 760);
  }

  const blockHeight = fixedHeight + practiceHeight;
  let y = contentTop + Math.max(0, (contentBottom - contentTop - blockHeight) / 2);

  context.textAlign = "center";
  context.fillStyle = palette.text;
  setFont(context, 600, title.fontSize, SERIF_STACK);
  title.lines.forEach((line, index) => fillCardText(context, line, centerX, y + title.fontSize + index * title.lineHeight, maxWidth + 20));
  y += titleHeight;
  drawOrnament(context, centerX, y + 34, palette);
  y += 64;

  if (content.scripture) {
    if (content.scriptureLabel) drawSmallLabel(context, content.scriptureLabel, centerX, y + 26, palette, locale);
    context.fillStyle = palette.accentText;
    let size = 36;
    const measure = measureWith(context, 700, SERIF_STACK, 0.5);
    while (size > 24 && measure(content.scripture, size) > maxWidth) size -= 1;
    setFont(context, 700, size, SERIF_STACK, 0.5);
    fillCardText(context, content.scripture, centerX, y + 72, maxWidth);
    y += scriptureHeight;
  }

  if (practice) {
    if (content.practiceLabel) drawSmallLabel(context, content.practiceLabel, centerX, y + 40, palette, locale);
    context.fillStyle = palette.text;
    setFont(context, 500, practice.fontSize, SERIF_STACK);
    practice.lines.forEach((line, index) => fillCardText(context, line, centerX, y + 62 + practice.fontSize * 0.95 + index * practice.lineHeight, 840));
    y += practiceHeight;
  }

  if (note) {
    context.fillStyle = palette.muted;
    setFont(context, 400, note.fontSize, SANS_STACK);
    note.lines.forEach((line, index) => fillCardText(context, line, centerX, y + 34 + note.fontSize * 0.9 + index * note.lineHeight, 800));
  }

  if (content.cta) {
    setFont(context, 700, 28, SANS_STACK, 0.4);
    const width = Math.min(760, context.measureText(content.cta).width + 88);
    const pillTop = SHARE_CARD_HEIGHT - 240 - 84;
    context.fillStyle = withAlpha(palette.accent, 0.14);
    context.strokeStyle = withAlpha(palette.accent, 0.62);
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(centerX - width / 2, pillTop, width, 64, 32);
    context.fill();
    context.stroke();
    context.fillStyle = palette.accentText;
    context.textAlign = "center";
    fillCardText(context, content.cta, centerX, pillTop + 42, width - 48);
  }

  drawBrandFooter(context, brand, logo, palette, rtl);
  return canvasToBlob(canvas, "image/jpeg", 0.92);
}

export type GratitudePostcardInput = {
  imageSrc: string;
  label: string;
  note?: string;
  details?: string;
  invite?: string;
  stickers: string[];
  showSignature: boolean;
  processPhoto?: (context: CanvasRenderingContext2D, width: number, height: number) => void;
};

function drawStickerChips(context: CanvasRenderingContext2D, stickers: string[], x: number, y: number, maxWidth: number, rtl: boolean) {
  let offset = 0;
  for (const item of stickers.slice(0, 5)) {
    const isWord = [...item].length > 2;
    setFont(context, 700, isWord ? 24 : 28, SANS_STACK, isWord ? 0.5 : 0);
    const width = Math.min(240, Math.max(isWord ? 120 : 64, context.measureText(item).width + 40));
    if (offset + width > maxWidth) break;
    const chipX = rtl ? x + maxWidth - offset - width : x + offset;
    context.save();
    context.shadowColor = "rgba(0, 0, 0, 0.3)";
    context.shadowBlur = 16;
    context.shadowOffsetY = 6;
    context.fillStyle = "rgba(13, 23, 20, 0.62)";
    context.beginPath();
    context.roundRect(chipX, y, width, 56, 28);
    context.fill();
    context.restore();
    context.strokeStyle = "rgba(248, 245, 232, 0.34)";
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = "#f8f5e8";
    context.textAlign = "center";
    fillCardText(context, item, chipX + width / 2, y + 37);
    offset += width + 12;
  }
}

/** Print-style postcard: the photo sits in its own frame so text never fights the image for contrast. */
export async function renderGratitudePostcard(
  input: GratitudePostcardInput,
  options: { palette: ShareCardPalette; brand: ShareCardBrand; locale: string; rtl?: boolean }
) {
  const { palette, brand, locale } = options;
  const { canvas, context, rtl } = createCardCanvas(Boolean(options.rtl));
  const [photo, logo] = await Promise.all([loadImage(input.imageSrc), loadOptionalImage(brand.logoSrc)]);
  drawBackdrop(context, palette);

  const margin = 72;
  const innerWidth = SHARE_CARD_WIDTH - margin * 2;
  const startX = rtl ? SHARE_CARD_WIDTH - margin : margin;
  const align: CanvasTextAlign = rtl ? "right" : "left";

  const note = input.note
    ? fitCardText(measureWith(context, 500, SERIF_STACK), input.note, { maxWidth: innerWidth, maxHeight: 196, maxFontSize: 52, minFontSize: 32, lineHeight: 1.3 })
    : null;
  const details = normalizeCardText(input.details);
  const footerHeight = input.showSignature ? 132 : 0;
  const textHeight = 52 + (note ? note.lines.length * note.lineHeight + 14 : 0) + (details ? 46 : 0);
  const photoTop = margin;
  const photoHeight = Math.max(600, SHARE_CARD_HEIGHT - margin - photoTop - 36 - textHeight - footerHeight - 28);

  const photoCanvas = document.createElement("canvas");
  photoCanvas.width = innerWidth;
  photoCanvas.height = photoHeight;
  const photoContext = photoCanvas.getContext("2d");
  if (!photoContext) throw new Error("Canvas is unavailable");
  const scale = Math.max(innerWidth / photo.naturalWidth, photoHeight / photo.naturalHeight);
  const drawWidth = photo.naturalWidth * scale;
  const drawHeight = photo.naturalHeight * scale;
  photoContext.drawImage(photo, (innerWidth - drawWidth) / 2, (photoHeight - drawHeight) / 2, drawWidth, drawHeight);
  input.processPhoto?.(photoContext, innerWidth, photoHeight);
  const shade = photoContext.createLinearGradient(0, photoHeight * 0.62, 0, photoHeight);
  shade.addColorStop(0, "rgba(0, 0, 0, 0)");
  shade.addColorStop(1, "rgba(0, 0, 0, 0.28)");
  photoContext.fillStyle = shade;
  photoContext.fillRect(0, 0, innerWidth, photoHeight);

  context.save();
  context.shadowColor = "rgba(0, 0, 0, 0.32)";
  context.shadowBlur = 36;
  context.shadowOffsetY = 18;
  context.fillStyle = palette.background;
  context.beginPath();
  context.roundRect(margin, photoTop, innerWidth, photoHeight, 30);
  context.fill();
  context.restore();
  context.save();
  context.beginPath();
  context.roundRect(margin, photoTop, innerWidth, photoHeight, 30);
  context.clip();
  context.drawImage(photoCanvas, margin, photoTop);
  context.restore();
  context.strokeStyle = withAlpha(palette.accent, 0.4);
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(margin, photoTop, innerWidth, photoHeight, 30);
  context.stroke();

  if (input.stickers.length) {
    drawStickerChips(context, input.stickers, margin + 24, photoTop + photoHeight - 80, innerWidth - 48, rtl);
  }

  let y = photoTop + photoHeight + 36;
  context.textAlign = align;
  const tracking = /[\u0600-\u06ff\u0900-\u097f]/.test(input.label) ? 0 : 4;
  setFont(context, 700, 22, SANS_STACK, tracking);
  context.fillStyle = palette.accentText;
  fillCardText(context, input.label.toLocaleUpperCase(locale), startX, y + 22, innerWidth);
  y += 52;

  if (note) {
    context.fillStyle = palette.text;
    setFont(context, 500, note.fontSize, SERIF_STACK);
    note.lines.forEach((line, index) => {
      fillCardText(context, line, startX, y + note.fontSize * 0.95 + index * note.lineHeight, innerWidth);
    });
    y += note.lines.length * note.lineHeight + 14;
  }

  if (details) {
    context.fillStyle = palette.muted;
    setFont(context, 500, 24, SANS_STACK, 0.3);
    fillCardText(context, details, startX, y + 26, innerWidth);
  }

  if (input.showSignature) {
    const footerTop = SHARE_CARD_HEIGHT - margin - 96;
    context.strokeStyle = withAlpha(palette.accent, 0.22);
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(margin, footerTop - 14);
    context.lineTo(SHARE_CARD_WIDTH - margin, footerTop - 14);
    context.stroke();
    const logoSize = 56;
    const logoX = rtl ? SHARE_CARD_WIDTH - margin - logoSize : margin;
    drawLogo(context, logo, logoX, footerTop + 12, logoSize, palette);
    const textX = rtl ? logoX - 16 : logoX + logoSize + 16;
    context.textAlign = align;
    context.fillStyle = palette.text;
    setFont(context, 700, 32, SERIF_STACK, 0.5);
    fillCardText(context, brand.name, textX, footerTop + 40);
    context.fillStyle = palette.muted;
    setFont(context, 500, 19, SANS_STACK, 0.3);
    fillCardText(context, brand.tagline, textX, footerTop + 66, 360);

    const endX = rtl ? margin : SHARE_CARD_WIDTH - margin;
    context.textAlign = rtl ? "left" : "right";
    if (input.invite) {
      const invite = wrapCardText(measureWith(context, 500, SANS_STACK), input.invite, 20, 400, 2);
      context.fillStyle = palette.muted;
      setFont(context, 500, 20, SANS_STACK);
      const inviteTop = footerTop + (invite.lines.length > 1 ? 30 : 42);
      invite.lines.forEach((line, index) => fillCardText(context, line, endX, inviteTop + index * 26, 400));
    }
    const url = shareUrlLabel(brand.url);
    if (url) {
      context.fillStyle = palette.accentText;
      setFont(context, 700, 19, SANS_STACK, 1);
      context.direction = "ltr";
      context.textAlign = rtl ? "left" : "right";
      fillCardText(context, url, endX, footerTop + 86, 400);
      context.direction = rtl ? "rtl" : "ltr";
    }
  }

  return canvasToBlob(canvas, "image/jpeg", 0.92);
}
