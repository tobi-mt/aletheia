import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { deriveTrafficLabel, isInternalAnalyticsUser, trackEvent } from "@/lib/analytics";
import { checkRateLimit, getClientIdentity, rateLimitHeaders } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/request";
import { classifyAnalyticsClient, isGeoEnrichmentEnabled } from "@/lib/analytics-client-context";
import { countryFromTimeZone, normalizeTimeZone } from "@/lib/timezone-country";

function readCoarseGeo(headerStore: Awaited<ReturnType<typeof headers>>) {
  const country =
    headerStore.get("x-vercel-ip-country") ??
    headerStore.get("cf-ipcountry") ??
    headerStore.get("x-country-code");

  const region =
    headerStore.get("x-vercel-ip-country-region") ??
    headerStore.get("x-region-code");

  const normalizedCountry = country?.trim().toUpperCase();
  const normalizedRegion = region?.trim().toUpperCase();

  return {
    country: normalizedCountry && /^[A-Z]{2}$/.test(normalizedCountry) ? normalizedCountry : null,
    region: normalizedRegion && /^[A-Z0-9-]{1,12}$/.test(normalizedRegion) ? normalizedRegion : null,
  };
}

export async function POST(request: Request) {
  const identity = await getClientIdentity();
  const rateLimit = await checkRateLimit(identity, {
    namespace: "analytics-events",
    limit: 120,
    windowMs: 60 * 60 * 1000,
  });
  if (!rateLimit.allowed) {
    return NextResponse.json({ ok: false }, { status: 429, headers: rateLimitHeaders(rateLimit) });
  }

  const user = await getCurrentUser();
  const parsedBody = await readJsonBody<{
    eventId?: string;
    eventName?: string;
    anonId?: string;
    sessionId?: string;
    path?: string;
    referrer?: string;
    source?: string;
    metadata?: Record<string, string | number | boolean | null>;
  }>(request, { maxBytes: 6_000, emptyBody: {} });
  if (!parsedBody.ok) {
    return parsedBody.response;
  }
  const body = parsedBody.data;
  const eventId = typeof body.eventId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.eventId)
    ? body.eventId
    : undefined;

  const headerStore = await headers();
  const userAgent = headerStore.get("user-agent");
  const traffic = deriveTrafficLabel({
    source: body.source,
    userAgent,
    host: headerStore.get("host"),
  });

  if (traffic.source === "automation") {
    return NextResponse.json({ ok: true, skipped: "automation" }, { headers: rateLimitHeaders(rateLimit) });
  }

  const geoEnabled = isGeoEnrichmentEnabled();
  const coarseGeo = geoEnabled ? readCoarseGeo(headerStore) : { country: null, region: null };
  // Railway (our host) sends no edge geo headers, so the device time zone is the fallback country signal.
  const timeZone = geoEnabled ? normalizeTimeZone(body.metadata?.time_zone) : null;
  const timeZoneCountry = coarseGeo.country ? null : countryFromTimeZone(timeZone);
  const clientContext = classifyAnalyticsClient(userAgent, body.metadata?.runtime);
  const systemMetadata = {
    traffic_source: isInternalAnalyticsUser(user) ? "internal" : traffic.source,
    traffic_environment: traffic.environment,
    geo_country: coarseGeo.country ?? timeZoneCountry,
    geo_region: coarseGeo.region,
    geo_source: coarseGeo.country ? "edge" : timeZoneCountry ? "time_zone" : null,
    time_zone: timeZone,
    runtime: clientContext.runtime,
    device_class: clientContext.deviceClass,
    os_family: clientContext.osFamily,
    browser_family: clientContext.browserFamily,
  };

  await trackEvent({
    eventId,
    userId: user?.id ?? null,
    anonId: body.anonId,
    sessionId: body.sessionId,
    eventName: body.eventName ?? "",
    path: body.path,
    referrer: body.referrer,
    source: body.source,
    metadata: Object.assign({ ...systemMetadata, ...(body.metadata ?? {}) }, systemMetadata),
    userAgent,
  });

  return NextResponse.json({ ok: true }, { headers: rateLimitHeaders(rateLimit) });
}
