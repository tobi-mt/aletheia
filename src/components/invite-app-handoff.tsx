"use client";

import { useState, useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import { ChevronDown, Copy, ExternalLink, Smartphone } from "lucide-react";
import type { ThemeColors } from "@/components/surfaces/surface-contracts";
import {
  detectInviteHandoffPlatform,
  INVITE_HANDOFF_FALLBACK_PARAM,
  INVITE_HANDOFF_FALLBACK_VALUE,
  inviteHandoffFallbackUrl,
  inviteOpenInAppHref,
  inviteWebUrl,
  isInAppBrowser,
  type InviteHandoffPlatform,
  type InviteKind,
} from "@/lib/invite-links";

// Captured at module load, before the invite bootstrap strips the query string.
const INITIAL_SEARCH = typeof window !== "undefined" ? window.location.search : "";

function noopSubscribe() {
  return () => undefined;
}

function readClientPlatform(): InviteHandoffPlatform {
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return detectInviteHandoffPlatform({
    native: Capacitor.isNativePlatform(),
    standalone,
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
  });
}

function readServerPlatform(): InviteHandoffPlatform {
  return "desktop";
}

export function useInviteHandoffPlatform() {
  return useSyncExternalStore(noopSubscribe, readClientPlatform, readServerPlatform);
}

function appFallbackTriggered() {
  return new URLSearchParams(INITIAL_SEARCH).get(INVITE_HANDOFF_FALLBACK_PARAM) === INVITE_HANDOFF_FALLBACK_VALUE;
}

/**
 * One calm surface that helps a mobile-browser visitor continue an invite in the
 * installed Aletheia app. It never renders inside the native app, an installed
 * PWA, or on desktop, where there is nothing to hand off to.
 */
export function InviteAppHandoff({
  theme,
  ts,
  kind,
  token,
  accepted = false,
  publicOrigin,
  onCopied,
}: {
  theme: ThemeColors;
  ts: (key: string, fallback?: string) => string;
  kind: InviteKind;
  token: string | null;
  accepted?: boolean;
  publicOrigin: string;
  onCopied?: () => void;
}) {
  const platform = useInviteHandoffPlatform();
  const [homeScreenHelpOpen, setHomeScreenHelpOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  if (!token || (platform !== "ios" && platform !== "android")) {
    return null;
  }

  const inAppBrowser = typeof navigator !== "undefined" && isInAppBrowser(navigator.userAgent);
  const fallbackActive = appFallbackTriggered();
  const href = inviteOpenInAppHref(platform, kind, token, inviteHandoffFallbackUrl(kind, token, publicOrigin));
  const shareUrl = inviteWebUrl(kind, token, publicOrigin);

  const body = inAppBrowser
    ? ts("inviteHandoff.inAppBrowserBody", "This browser can't open apps. Use the menu and choose Open in browser, then tap Open in Aletheia app.")
    : fallbackActive
      ? ts("inviteHandoff.fallbackBody", "The app didn't open on this device, so you can continue right here. Everything syncs to your account.")
      : accepted
        ? ts("inviteHandoff.acceptedBody", "Accepted and saved to your account. Open the app to keep the conversation there.")
        : ts("inviteHandoff.body", "Open this invite in the app, or accept it here. It syncs to your account either way.");

  async function copyInviteLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setCopyFailed(false);
      onCopied?.();
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  }

  return (
    <section
      aria-label={ts("inviteHandoff.title", "Continue in the Aletheia app")}
      className="mt-3.5 rounded-2xl border p-3.5"
      style={{ borderColor: theme.borderLight, backgroundColor: theme.bgCardElevated }}
      data-invite-handoff={platform}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-xl border"
          style={{ borderColor: theme.borderMedium, backgroundColor: theme.bgInput, color: theme.textPrimary }}
        >
          <Smartphone size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold" style={{ color: theme.textPrimary }}>
            {ts("inviteHandoff.title", "Continue in the Aletheia app")}
          </p>
          <p className="mt-1 text-sm leading-6" style={{ color: theme.textSecondary }}>
            {body}
          </p>
        </div>
      </div>

      {href && !inAppBrowser && !fallbackActive ? (
        <a
          href={href}
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition"
          style={{ backgroundColor: theme.primary, color: theme.textOnPrimary }}
        >
          <ExternalLink size={15} aria-hidden="true" />
          {ts("inviteHandoff.openInApp", "Open in Aletheia app")}
        </a>
      ) : null}

      {platform === "ios" ? (
        <div className="mt-2.5">
          <button
            type="button"
            aria-expanded={homeScreenHelpOpen}
            onClick={() => setHomeScreenHelpOpen((open) => !open)}
            className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold"
            style={{ color: theme.textPrimary }}
          >
            {ts("inviteHandoff.homeScreenQuestion", "Using Aletheia from your Home Screen?")}
            <ChevronDown size={14} aria-hidden="true" className={homeScreenHelpOpen ? "rotate-180 transition" : "transition"} />
          </button>
          {copyFailed ? (
            <p role="alert" className="text-sm" style={{ color: theme.textSecondary }}>
              {ts("inviteHandoff.copyFailed", "Copy unavailable. Select and copy this link:")}
              <input aria-label={ts("inviteHandoff.copyLink", "Copy invite link")} readOnly value={shareUrl} onFocus={(event) => event.target.select()} className="mt-2 w-full rounded border p-2" />
            </p>
          ) : null}
          {homeScreenHelpOpen ? (
            <div className="mt-1.5 space-y-2.5">
              <p className="text-sm leading-6" style={{ color: theme.textSecondary }}>
                {ts("inviteHandoff.homeScreenBody", "iPhone opens links in Safari, not in Home Screen apps. Accept here while signed in with the same account and the invite appears in your Home Screen app automatically. You can also copy the link and use Paste invite link inside the app.")}
              </p>
              <button
                type="button"
                onClick={() => void copyInviteLink()}
                className="inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold"
                style={{ borderColor: theme.borderMedium, backgroundColor: theme.bgInput, color: theme.textPrimary }}
              >
                <Copy size={14} aria-hidden="true" />
                {copied ? ts("inviteHandoff.linkCopied", "Link copied") : ts("inviteHandoff.copyLink", "Copy invite link")}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
