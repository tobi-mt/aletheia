import assert from "node:assert/strict";
import test from "node:test";

import {
  APP_STORE_LOOKUP_URL,
  APP_STORE_REVIEWS_URL,
  FALLBACK_APP_STORE_PROOF,
  MAX_APP_STORE_REVIEWS,
  getAppStoreProof,
  parseAppStoreLookup,
  parseAppStoreReviews,
} from "../src/lib/app-store-proof.ts";

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("App Store lookup parsing accepts the Aletheia app and rounds ratings", () => {
  const parsed = parseAppStoreLookup({
    resultCount: 1,
    results: [
      {
        bundleId: "com.tobi.aletheia.app",
        averageUserRating: 4.667,
        userRatingCount: 27,
        trackViewUrl:
          "https://apps.apple.com/us/app/aletheia-christian-wisdom/id6781547449?uo=4",
        version: "1.1.5",
      },
    ],
  });

  assert.deepEqual(parsed, {
    rating: 4.7,
    ratingCount: 27,
    appStoreUrl:
      "https://apps.apple.com/us/app/aletheia-christian-wisdom/id6781547449?uo=4",
    version: "1.1.5",
  });
});

test("App Store lookup parsing handles zero ratings and rejects wrong or broken payloads", () => {
  assert.deepEqual(
    parseAppStoreLookup({
      results: [
        {
          bundleId: "com.tobi.aletheia.app",
          averageUserRating: 0,
          userRatingCount: 0,
          trackViewUrl: "https://evil.example/app",
        },
      ],
    }),
    {
      rating: 0,
      ratingCount: 0,
      appStoreUrl: FALLBACK_APP_STORE_PROOF.appStoreUrl,
      version: null,
    }
  );
  assert.equal(parseAppStoreLookup({ results: [] }), null);
  assert.equal(
    parseAppStoreLookup({
      results: [{ bundleId: "com.example.other", userRatingCount: 5, averageUserRating: 5 }],
    }),
    null
  );
  assert.equal(parseAppStoreLookup({ results: [{ bundleId: "com.tobi.aletheia.app", userRatingCount: 5, averageUserRating: 9 }] }), null);
  assert.equal(parseAppStoreLookup(null), null);
});

test("App Store review parsing normalizes entries, filters blanks, dedupes, and sorts newest first", () => {
  const parsed = parseAppStoreReviews({
    feed: {
      entry: [
        {
          id: { label: "review-1" },
          author: { name: { label: "Ada" } },
          title: { label: "  A calm place to think  " },
          content: { label: "  I asked before a work decision and\nfelt settled.  " },
          "im:rating": { label: "5" },
          "im:version": { label: "1.1.5" },
          updated: { label: "2026-12-20T10:00:00-07:00" },
        },
        {
          id: { label: "review-1" },
          author: { name: { label: "Ada duplicate" } },
          title: { label: "Duplicate" },
          content: { label: "Should be dropped." },
          "im:rating": { label: "4" },
          updated: { label: "2026-12-21T10:00:00-07:00" },
        },
        {
          id: { label: "review-blank" },
          author: { name: { label: "Blank" } },
          title: { label: "No body" },
          content: { label: "   " },
          "im:rating": { label: "5" },
        },
        {
          id: { label: "review-bad-rating" },
          author: { name: { label: "Bad rating" } },
          title: { label: "Out of range" },
          content: { label: "Rating is invalid." },
          "im:rating": { label: "8" },
        },
      ],
    },
  });

  assert.equal(parsed.length, 1);
  assert.deepEqual(parsed[0], {
    id: "review-1",
    author: "Ada",
    title: "A calm place to think",
    body: "I asked before a work decision and felt settled.",
    rating: 5,
    updatedAt: "2026-12-20T17:00:00.000Z",
    version: "1.1.5",
  });
});

test("App Store review parsing supports a single entry object and returns a bounded newest list", () => {
  const single = parseAppStoreReviews({
    feed: {
      entry: {
        id: { label: "only" },
        author: { name: { label: "Tobi" } },
        title: { label: "Helpful" },
        content: { label: "A real review." },
        "im:rating": { label: "5" },
      },
    },
  });
  assert.equal(single.length, 1);
  assert.equal(single[0].author, "Tobi");

  const entries = Array.from({ length: 6 }, (_, index) => ({
    id: { label: `review-${index}` },
    author: { name: { label: `Reviewer ${index}` } },
    title: { label: `Title ${index}` },
    content: { label: `Body ${index}` },
    "im:rating": { label: String((index % 5) + 1) },
    updated: { label: `2026-12-${String(10 + index).padStart(2, "0")}T12:00:00Z` },
  }));
  const bounded = parseAppStoreReviews({ feed: { entry: entries } });
  assert.equal(bounded.length, MAX_APP_STORE_REVIEWS);
  assert.deepEqual(
    bounded.map((review) => review.id),
    ["review-5", "review-4", "review-3"]
  );
  assert.deepEqual(parseAppStoreReviews({ feed: {} }), []);
  assert.deepEqual(parseAppStoreReviews(null), []);
});

test("getAppStoreProof falls back safely when Apple is unavailable", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("network down");
  };
  try {
    const proof = await getAppStoreProof();
    assert.deepEqual(proof, FALLBACK_APP_STORE_PROOF);
    assert.equal(proof.source, "fallback");
    assert.deepEqual(proof.reviews, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("getAppStoreProof merges live rating with an empty review feed", async () => {
  const originalFetch = globalThis.fetch;
  const requested = [];
  globalThis.fetch = async (url) => {
    requested.push(String(url));
    if (String(url) === APP_STORE_LOOKUP_URL) {
      return jsonResponse({
        results: [
          {
            bundleId: "com.tobi.aletheia.app",
            averageUserRating: 5,
            userRatingCount: 3,
            trackViewUrl: "https://apps.apple.com/us/app/aletheia-christian-wisdom/id6781547449?uo=4",
            version: "1.1.5",
          },
        ],
      });
    }
    if (String(url) === APP_STORE_REVIEWS_URL) {
      return jsonResponse({ feed: {} });
    }
    return jsonResponse({}, 404);
  };
  try {
    const proof = await getAppStoreProof();
    assert.equal(proof.source, "app-store");
    assert.equal(proof.rating, 5);
    assert.equal(proof.ratingCount, 3);
    assert.equal(proof.reviews.length, 0);
    assert.equal(proof.version, "1.1.5");
    assert.ok(proof.fetchedAt);
    assert.ok(requested.includes(APP_STORE_LOOKUP_URL));
    assert.ok(requested.includes(APP_STORE_REVIEWS_URL));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("getAppStoreProof still publishes live reviews when lookup succeeds and reviews are present", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url) === APP_STORE_LOOKUP_URL) {
      return jsonResponse({
        results: [
          {
            bundleId: "com.tobi.aletheia.app",
            averageUserRating: 4.5,
            userRatingCount: 2,
          },
        ],
      });
    }
    return jsonResponse({
      feed: {
        entry: [
          {
            id: { label: "r1" },
            author: { name: { label: "Grace" } },
            title: { label: "Wise and calm" },
            content: { label: "It helped me pray through a job decision." },
            "im:rating": { label: "5" },
            updated: { label: "2026-12-22T10:00:00Z" },
          },
        ],
      },
    });
  };
  try {
    const proof = await getAppStoreProof();
    assert.equal(proof.source, "app-store");
    assert.equal(proof.rating, 4.5);
    assert.equal(proof.ratingCount, 2);
    assert.equal(proof.reviews.length, 1);
    assert.equal(proof.reviews[0].author, "Grace");
    assert.equal(proof.appStoreUrl, FALLBACK_APP_STORE_PROOF.appStoreUrl);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
