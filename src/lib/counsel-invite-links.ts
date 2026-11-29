import { inviteAppSchemeUrl, inviteWebUrl } from "@/lib/invite-links";

export function counselInviteUrl(token: string, requestUrl?: string) {
  const configuredBase = process.env.NEXT_PUBLIC_APP_URL || process.env.AUTH_URL;
  const requestOrigin = requestUrl ? new URL(requestUrl).origin : null;
  const requestBase = requestOrigin && requestOrigin !== "null" ? requestOrigin : null;
  const base = (configuredBase || requestBase || "http://localhost:3000").replace(/\/$/, "");
  return inviteWebUrl("counsel", token, base);
}

export function counselInviteAppUrl(token: string) {
  return inviteAppSchemeUrl("counsel", token);
}
