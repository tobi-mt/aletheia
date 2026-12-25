import { APP_STORE_URL } from "@/lib/site";

export const APP_STORE_APP_ID = "6781547449";
export const APP_STORE_COUNTRY = "us";
export const APP_STORE_PROOF_REVALIDATE_SECONDS = 21_600;
export const APP_STORE_LOOKUP_URL = `https://itunes.apple.com/lookup?bundleId=com.tobi.aletheia.app&country=${APP_STORE_COUNTRY}`;
export const APP_STORE_REVIEWS_URL = `https://itunes.apple.com/${APP_STORE_COUNTRY}/rss/customerreviews/page=1/id=${APP_STORE_APP_ID}/sortBy=mostRecent/json`;

export const MAX_APP_STORE_REVIEWS = 3;
const MAX_REVIEW_BODY_LENGTH = 600;
const MAX_REVIEW_TITLE_LENGTH = 120;

export type AppStoreReview = {
  id: string;
  author: string;
  title: string;
  body: string;
  rating: number;
  updatedAt: string | null;
  version: string | null;
};

export type AppStoreProof = {
  rating: number;
  ratingCount: number;
  reviews: AppStoreReview[];
  appStoreUrl: string;
  fetchedAt: string | null;
  source: "app-store" | "fallback";
  version: string | null;
};

export const FALLBACK_APP_STORE_PROOF: AppStoreProof = {
  rating: 5,
  ratingCount: 1,
  reviews: [],
  appStoreUrl: APP_STORE_URL,
  fetchedAt: null,
  source: "fallback",
  version: null,
};

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function labelValue(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  const record = asRecord(value);
  if (record && typeof record.label === "string") {
    return record.label;
  }
  return "";
}

function cleanText(value: unknown, maxLength: number): string {
  const text = labelValue(value).replace(/\s+/g, " ").trim();
  if (!text) {
    return "";
  }
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}

function toBoundedNumber(value: unknown, minimum: number, maximum: number): number | null {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < minimum || numeric > maximum) {
    return null;
  }
  return numeric;
}

function normalizeIsoDate(value: unknown): string | null {
  const raw = labelValue(value).trim();
  if (!raw) {
    return null;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export type AppStoreLookupResult = {
  rating: number;
  ratingCount: number;
  appStoreUrl: string;
  version: string | null;
};

export function parseAppStoreLookup(payload: unknown): AppStoreLookupResult | null {
  const root = asRecord(payload);
  const results = root?.results;
  if (!Array.isArray(results) || results.length === 0) {
    return null;
  }
  const result = asRecord(results[0]);
  if (!result) {
    return null;
  }
  if (typeof result.bundleId === "string" && result.bundleId !== "com.tobi.aletheia.app") {
    return null;
  }
  const ratingCount = toBoundedNumber(result.userRatingCount, 0, 100_000_000);
  if (ratingCount === null) {
    return null;
  }
  const rating = ratingCount > 0
    ? toBoundedNumber(result.averageUserRating, 0, 5)
    : 0;
  if (rating === null) {
    return null;
  }
  const trackViewUrl =
    typeof result.trackViewUrl === "string" && result.trackViewUrl.startsWith("https://apps.apple.com/")
      ? result.trackViewUrl
      : APP_STORE_URL;
  return {
    rating: Math.round(rating * 10) / 10,
    ratingCount: Math.round(ratingCount),
    appStoreUrl: trackViewUrl,
    version: typeof result.version === "string" ? result.version : null,
  };
}

export function parseAppStoreReviews(payload: unknown): AppStoreReview[] {
  const root = asRecord(payload);
  const feed = asRecord(root?.feed);
  const rawEntries = feed?.entry;
  if (!rawEntries) {
    return [];
  }
  const entries = Array.isArray(rawEntries) ? rawEntries : [rawEntries];
  const seen = new Set<string>();
  const reviews: AppStoreReview[] = [];

  for (const rawEntry of entries) {
    const entry = asRecord(rawEntry);
    if (!entry) {
      continue;
    }
    const rating = toBoundedNumber(labelValue(entry["im:rating"]), 1, 5);
    const title = cleanText(entry.title, MAX_REVIEW_TITLE_LENGTH);
    const body = cleanText(entry.content, MAX_REVIEW_BODY_LENGTH);
    if (rating === null || !body) {
      continue;
    }
    const authorRecord = asRecord(entry.author);
    const author = cleanText(authorRecord?.name, 80) || "An App Store reviewer";
    const id = labelValue(entry.id).trim() || `${author}-${rating}-${title}-${body.slice(0, 40)}`;
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    reviews.push({
      id,
      author,
      title: title || "App Store review",
      body,
      rating: Math.round(rating),
      updatedAt: normalizeIsoDate(entry.updated),
      version: cleanText(entry["im:version"], 40) || null,
    });
  }

  return reviews
    .sort((left, right) => {
      const leftTime = left.updatedAt ? Date.parse(left.updatedAt) : 0;
      const rightTime = right.updatedAt ? Date.parse(right.updatedAt) : 0;
      return rightTime - leftTime;
    })
    .slice(0, MAX_APP_STORE_REVIEWS);
}

async function fetchAppStoreJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "AletheiaWebsite/1.0 (+https://aletheia.mirrortalkpodcast.com)",
    },
    next: { revalidate: APP_STORE_PROOF_REVALIDATE_SECONDS },
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) {
    throw new Error(`App Store request failed with ${response.status}`);
  }
  return response.json();
}

export async function getAppStoreProof(): Promise<AppStoreProof> {
  const [lookupResult, reviewsResult] = await Promise.allSettled([
    fetchAppStoreJson(APP_STORE_LOOKUP_URL),
    fetchAppStoreJson(APP_STORE_REVIEWS_URL),
  ]);

  if (lookupResult.status !== "fulfilled") {
    return FALLBACK_APP_STORE_PROOF;
  }
  const lookup = parseAppStoreLookup(lookupResult.value);
  if (!lookup) {
    return FALLBACK_APP_STORE_PROOF;
  }
  const reviews =
    reviewsResult.status === "fulfilled"
      ? parseAppStoreReviews(reviewsResult.value)
      : [];

  return {
    rating: lookup.rating,
    ratingCount: lookup.ratingCount,
    reviews,
    appStoreUrl: lookup.appStoreUrl,
    fetchedAt: new Date().toISOString(),
    source: "app-store",
    version: lookup.version,
  };
}
