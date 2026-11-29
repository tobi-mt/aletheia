export const INVITE_APP_SCHEME = "com.tobi.aletheia.app";
export const ANDROID_APP_PACKAGE = "com.tobi.aletheia.app";

export type InviteKind = "counsel" | "challenge";

export type ParsedInviteLink = {
  kind: InviteKind;
  token: string;
};

export type InviteHandoffPlatform = "native" | "installed-pwa" | "ios" | "android" | "desktop";

export type InviteHandoffEnvironment = {
  native: boolean;
  standalone: boolean;
  userAgent: string;
  maxTouchPoints?: number;
};

const INVITE_QUERY_PARAM: Record<InviteKind, string> = {
  counsel: "counselInvite",
  challenge: "challengeInvite",
};

const INVITE_PATH_KIND: Record<string, InviteKind> = {
  counsel: "counsel",
  circle: "challenge",
  challenge: "challenge",
};

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,256}$/;
const EMBEDDED_URL_PATTERN = new RegExp(`(?:https?|${INVITE_APP_SCHEME.replace(/\./g, "\\.")}):\\/\\/[^\\s<>"']+`, "i");
const PARSE_FALLBACK_ORIGIN = "https://aletheia.invalid";
const IN_APP_BROWSER_PATTERN = /FBAN|FBAV|FB_IAB|Instagram|Line\/|LinkedInApp|Snapchat|TikTok|musical_ly|Twitter|GSA\//i;

function normalizeToken(value: string | null | undefined) {
  const token = value?.trim();
  return token && TOKEN_PATTERN.test(token) ? token : null;
}

function toUrl(value: string, fallbackOrigin: string) {
  try {
    return new URL(value, fallbackOrigin);
  } catch {
    return null;
  }
}

/**
 * Accepts every invite link shape Aletheia has shipped (web query links,
 * custom-scheme links, path-style links) plus text pasted from a share sheet.
 */
export function parseInviteLink(
  value: string | null | undefined,
  options: { fallbackOrigin?: string; kind?: InviteKind } = {}
): ParsedInviteLink | null {
  const raw = value?.trim();
  if (!raw) {
    return null;
  }

  const candidate = /\s/.test(raw) ? raw.match(EMBEDDED_URL_PATTERN)?.[0] ?? raw : raw;
  const url = toUrl(candidate.replace(/[),.;!?]+$/, ""), options.fallbackOrigin ?? PARSE_FALLBACK_ORIGIN);
  if (!url) {
    return null;
  }
  if (!["https:", "http:", `${INVITE_APP_SCHEME}:`].includes(url.protocol)) return null;
  if (url.protocol === `${INVITE_APP_SCHEME}:` && url.hostname !== "invite") return null;

  const kinds: InviteKind[] = options.kind ? [options.kind] : ["counsel", "challenge"];
  for (const kind of kinds) {
    const token = normalizeToken(url.searchParams.get(INVITE_QUERY_PARAM[kind]));
    if (token) {
      return { kind, token };
    }
  }

  const segments = url.pathname.split("/").filter(Boolean);
  if (url.protocol === `${INVITE_APP_SCHEME}:` && url.hostname === "invite") {
    segments.unshift("invite");
  }
  if (segments.length === 3 && segments[0] === "invite") {
    const kind = INVITE_PATH_KIND[segments[1]];
    let token: string | null;
    try {
      token = normalizeToken(decodeURIComponent(segments[2]));
    } catch {
      return null;
    }
    if (kind && token && (!options.kind || options.kind === kind)) {
      return { kind, token };
    }
  }

  return null;
}

export function inviteTokenFromUrl(value: string | null | undefined, kind: InviteKind, fallbackOrigin?: string) {
  return parseInviteLink(value, { kind, fallbackOrigin })?.token ?? null;
}

export function inviteWebUrl(kind: InviteKind, token: string, base: string) {
  return `${base.replace(/\/$/, "")}/?${INVITE_QUERY_PARAM[kind]}=${encodeURIComponent(token)}`;
}

export function inviteAppSchemeUrl(kind: InviteKind, token: string) {
  return `${INVITE_APP_SCHEME}://invite?${INVITE_QUERY_PARAM[kind]}=${encodeURIComponent(token)}`;
}

/**
 * Chrome on Android opens the installed app through an intent URL and falls
 * back to `fallbackUrl` when the app is missing, avoiding a dead custom-scheme tap.
 */
export function androidInviteIntentUrl(kind: InviteKind, token: string, fallbackUrl: string) {
  return [
    `intent://invite?${INVITE_QUERY_PARAM[kind]}=${encodeURIComponent(token)}#Intent`,
    `scheme=${INVITE_APP_SCHEME}`,
    `package=${ANDROID_APP_PACKAGE}`,
    `S.browser_fallback_url=${encodeURIComponent(fallbackUrl)}`,
    "end",
  ].join(";");
}

export function detectInviteHandoffPlatform(environment: InviteHandoffEnvironment): InviteHandoffPlatform {
  if (environment.native) {
    return "native";
  }
  if (environment.standalone) {
    return "installed-pwa";
  }
  const userAgent = environment.userAgent || "";
  if (/android/i.test(userAgent)) {
    return "android";
  }
  if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && (environment.maxTouchPoints ?? 0) > 1)) {
    return "ios";
  }
  return "desktop";
}

export function isInAppBrowser(userAgent: string) {
  return IN_APP_BROWSER_PATTERN.test(userAgent || "");
}

export function inviteOpenInAppHref(
  platform: InviteHandoffPlatform,
  kind: InviteKind,
  token: string,
  fallbackUrl: string
) {
  if (platform === "android") {
    return androidInviteIntentUrl(kind, token, fallbackUrl);
  }
  if (platform === "ios") {
    return inviteAppSchemeUrl(kind, token);
  }
  return null;
}

export const INVITE_HANDOFF_FALLBACK_PARAM = "inviteHandoff";
export const INVITE_HANDOFF_FALLBACK_VALUE = "app-unavailable";

export function inviteHandoffFallbackUrl(kind: InviteKind, token: string, base: string) {
  const url = new URL(inviteWebUrl(kind, token, base));
  url.searchParams.set(INVITE_HANDOFF_FALLBACK_PARAM, INVITE_HANDOFF_FALLBACK_VALUE);
  return url.toString();
}
