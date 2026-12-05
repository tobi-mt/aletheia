export type AnalyticsRuntime = "ios_app" | "android_app" | "pwa" | "web" | "unknown";

export type AnalyticsClientContext = {
  runtime: AnalyticsRuntime;
  deviceClass: "mobile" | "tablet" | "desktop" | "unknown";
  osFamily: "ios" | "android" | "windows" | "macos" | "linux" | "other";
  browserFamily: "native_webview" | "safari" | "chrome" | "edge" | "firefox" | "other";
};

const RUNTIMES = new Set<AnalyticsRuntime>(["ios_app", "android_app", "pwa", "web", "unknown"]);

export function normalizeAnalyticsRuntime(value: unknown): AnalyticsRuntime {
  return typeof value === "string" && RUNTIMES.has(value as AnalyticsRuntime)
    ? (value as AnalyticsRuntime)
    : "unknown";
}

export function classifyAnalyticsClient(userAgent: string | null | undefined, runtimeValue?: unknown): AnalyticsClientContext {
  const ua = (userAgent ?? "").toLowerCase();
  const runtime = normalizeAnalyticsRuntime(runtimeValue);
  const isTablet = /ipad|tablet|kindle|silk/.test(ua) || (/android/.test(ua) && !/mobile/.test(ua));
  const isMobile = !isTablet && /iphone|ipod|android|mobile/.test(ua);
  const isNative = runtime === "ios_app" || runtime === "android_app";
  // Native shells may send a bare CFNetwork/okhttp agent; the runtime is the reliable OS signal there.
  const osFamily = runtime === "ios_app" || /iphone|ipad|ipod/.test(ua)
    ? "ios"
    : runtime === "android_app" || /android/.test(ua)
      ? "android"
      : /windows/.test(ua)
        ? "windows"
        : /mac os|macintosh/.test(ua)
          ? "macos"
          : /linux|x11/.test(ua)
            ? "linux"
            : "other";
  const browserFamily = runtime === "ios_app" || runtime === "android_app"
    ? "native_webview"
    : /edg\//.test(ua)
      ? "edge"
      : /firefox|fxios/.test(ua)
        ? "firefox"
        : /chrome|crios/.test(ua)
          ? "chrome"
          : /safari/.test(ua)
            ? "safari"
            : "other";

  return {
    runtime,
    deviceClass: isTablet ? "tablet" : isMobile ? "mobile" : ua && !isNative ? "desktop" : "unknown",
    osFamily,
    browserFamily,
  };
}

// Coarse geo capture is on unless explicitly disabled; collection and reporting must share this rule.
export function isGeoEnrichmentEnabled(value: string | undefined = process.env.ANALYTICS_GEO_ENRICHMENT_ENABLED) {
  return value?.trim().toLowerCase() !== "false";
}
