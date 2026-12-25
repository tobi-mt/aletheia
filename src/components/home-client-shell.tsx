"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { Component, startTransition, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ErrorInfo, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { LandingPage } from "@/components/landing-page";
import {
  FALLBACK_APP_STORE_PROOF,
  type AppStoreProof,
} from "@/lib/app-store-proof";
import { getTranslation, loadTranslationsSync } from "@/lib/translations";
import { NATIVE_WEB_BUNDLE, installNativeWebFetchProxy } from "@/lib/native-web";
import { traceStartup, traceStartupError } from "@/lib/startup-trace";

type SplashLanguage = "en" | "es" | "fr" | "de" | "pt" | "yo" | "ig" | "ha" | "tl" | "ar" | "hi";

const supportedSplashLanguages = new Set<SplashLanguage>(["en", "es", "fr", "de", "pt", "yo", "ig", "ha", "tl", "ar", "hi"]);
const LazyAletheiaApp = dynamic(
  async () => {
    traceStartup("home-client-shell:aletheia-app-import:start");
    try {
      const mod = await import("@/components/aletheia-app");
      traceStartup("home-client-shell:aletheia-app-import:ok");
      return mod.AletheiaApp;
    } catch (error) {
      traceStartupError("home-client-shell:aletheia-app-import:error", error);
      throw error;
    }
  },
  { ssr: false, loading: () => null }
);

const STARTUP_TIMEOUT_MS = 30_000;
const FIRST_PAINT_FALLBACK_MS = 120;
const FIRST_RUN_GATE_COMPLETE_STORAGE_KEY = "aletheia_first_run_gate_complete";
const ONBOARDING_PROGRESS_STORAGE_KEY = "aletheia_onboarding_progress";
const FIRST_RUN_LANGUAGE_PICKED_STORAGE_KEY = "aletheia_first_run_language_picked";
const APP_ENTRY_SESSION_KEY = "aletheia_app_entry";

function markAppEntrySession() {
  try {
    window.sessionStorage.setItem(APP_ENTRY_SESSION_KEY, "1");
  } catch {
    // Entry still works if session storage is unavailable.
  }
}

function applyGuestEntry() {
  try {
    window.localStorage.setItem(ONBOARDING_PROGRESS_STORAGE_KEY, "guest");
    window.localStorage.setItem(FIRST_RUN_GATE_COMPLETE_STORAGE_KEY, "yes");
    window.localStorage.removeItem("aletheia_post_sign_out_welcome");
    window.localStorage.removeItem("aletheia_post_sign_out_welcome_name");
  } catch {
    // Guest onboarding can still continue in-memory if storage is unavailable.
  }
  markAppEntrySession();
}

function shouldOpenAppDirectly() {
  if (typeof window === "undefined") {
    return false;
  }
  if (process.env.NEXT_PUBLIC_NATIVE_WEB_BUNDLE === "1" || Capacitor.isNativePlatform()) {
    return true;
  }
  try {
    if (window.matchMedia?.("(display-mode: standalone)").matches) {
      return true;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get("enter") === "app") {
      return true;
    }
    if (params.has("challengeInvite") || params.has("counselInvite")) {
      return true;
    }
    const authState = params.get("auth") || "";
    if (authState.startsWith("google_") || authState.startsWith("apple_") || authState === "oauth_failed") {
      return true;
    }
    if (
      params.get("resetFirstRun") === "1" &&
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
    ) {
      return true;
    }
    const storage = window.localStorage;
    if (
      window.sessionStorage.getItem(APP_ENTRY_SESSION_KEY) === "1" ||
      storage.getItem("aletheia_post_sign_out_welcome") === "yes" ||
      storage.getItem("aletheia_onboarding_complete") === "yes" ||
      storage.getItem(FIRST_RUN_GATE_COMPLETE_STORAGE_KEY) === "yes" ||
      storage.getItem(ONBOARDING_PROGRESS_STORAGE_KEY) === "guest"
    ) {
      return true;
    }
    return (
      Boolean(storage.getItem("aletheia_preferences")) &&
      storage.getItem(FIRST_RUN_LANGUAGE_PICKED_STORAGE_KEY) !== "yes"
    );
  } catch {
    return false;
  }
}

class AppStartupBoundary extends Component<
  { children: ReactNode; onError: (error: Error) => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    traceStartupError("home-client-shell:render:error", error, {
      componentStack: info.componentStack,
    });
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

installNativeWebFetchProxy();
traceStartup("home-client-shell:module-eval", {
  nativeWebBundle: NATIVE_WEB_BUNDLE,
});

const ENTRY_MODE_CHANGE_EVENT = "aletheia-entry-change";
let clientForcedEntryMode: "landing" | "app" | null = null;

function setClientEntryMode(mode: "landing" | "app") {
  clientForcedEntryMode = mode;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ENTRY_MODE_CHANGE_EVENT));
  }
}

function subscribeToEntryMode(callback: () => void) {
  if (typeof window === "undefined") {
    return () => undefined;
  }
  window.addEventListener(ENTRY_MODE_CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(ENTRY_MODE_CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getEntryModeSnapshot(): "landing" | "app" {
  if (typeof window === "undefined") {
    return "landing";
  }
  if (clientForcedEntryMode) {
    return clientForcedEntryMode;
  }
  return shouldOpenAppDirectly() ? "app" : "landing";
}

function getServerEntryModeSnapshot(): "landing" | "app" {
  return process.env.NEXT_PUBLIC_NATIVE_WEB_BUNDLE === "1" ? "app" : "landing";
}

function readStoredSplashLanguage(): SplashLanguage {
  if (typeof window === "undefined") {
    return "en";
  }
  try {
    const saved = window.localStorage.getItem("aletheia_preferences");
    if (!saved) {
      return "en";
    }
    const parsed = JSON.parse(saved) as { language?: string };
    if (parsed.language && supportedSplashLanguages.has(parsed.language as SplashLanguage)) {
      return parsed.language as SplashLanguage;
    }
  } catch {
    // Keep English fallback if preferences are malformed.
  }
  return "en";
}

export default function HomeClientShell({
  appStoreProof = FALLBACK_APP_STORE_PROOF,
}: {
  appStoreProof?: AppStoreProof;
} = {}) {
  const [showSplash, setShowSplash] = useState(true);
  const [splashVisible, setSplashVisible] = useState(true);
  const entryMode = useSyncExternalStore(
    subscribeToEntryMode,
    getEntryModeSnapshot,
    getServerEntryModeSnapshot
  );
  const [launchReady, setLaunchReady] = useState(false);
  const [paintReady, setPaintReady] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [startupFailed, setStartupFailed] = useState(false);
  const [splashLanguage, setSplashLanguage] = useState<SplashLanguage>("en");
  const [splashCopyReady, setSplashCopyReady] = useState(false);
  const lastHiddenAtRef = useRef<number | null>(null);
  const bootGateLoggedRef = useRef(false);
  const fontsReadyLoggedRef = useRef(false);
  const paintReadyLoggedRef = useRef(false);
  const splashTranslations = loadTranslationsSync(splashLanguage);
  const appTagline = String(getTranslation(splashTranslations, "labels.appTagline", "Curated wisdom, translation-aware."));
  const loadingLabel = String(getTranslation(splashTranslations, "labels.loading", "Loading…"));

  useLayoutEffect(() => {
    traceStartup("home-client-shell:first-commit", {
      nativeWebBundle: NATIVE_WEB_BUNDLE,
    });
  }, []);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const enter = params.get("enter");
      if (enter === "guest") {
        applyGuestEntry();
      }
      if (enter === "app") {
        markAppEntrySession();
      }
      if (enter === "guest" || enter === "app" || shouldOpenAppDirectly()) {
        if (enter === "guest" || enter === "app") {
          params.delete("enter");
          const query = params.toString();
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`
          );
        }
        setClientEntryMode("app");
      }
    } catch {
      // Entry still works if storage or history is unavailable.
    }
  }, []);

  useEffect(() => {
    if (entryMode === "landing") {
      document.documentElement.removeAttribute("data-app-entry");
    }
  }, [entryMode]);

  function enterAsGuest() {
    applyGuestEntry();
    setClientEntryMode("app");
  }

  function enterApp() {
    markAppEntrySession();
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("enter") === "app") {
        params.delete("enter");
        const query = params.toString();
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`
        );
      }
    } catch {
      // Entry still works if history is unavailable.
    }
    setClientEntryMode("app");
  }

  useEffect(() => {
    if (entryMode !== "app" || launchReady || startupFailed) {
      return;
    }

    const startupTimer = window.setTimeout(() => {
      traceStartupError("home-client-shell:boot-timeout", new Error("App startup timed out"));
      setStartupFailed(true);
    }, STARTUP_TIMEOUT_MS);

    return () => window.clearTimeout(startupTimer);
  }, [entryMode, launchReady, startupFailed]);

  useEffect(() => {
    const nextLanguage = readStoredSplashLanguage();
    const firstFrame = window.requestAnimationFrame(() => {
      startTransition(() => {
        if (nextLanguage !== "en") {
          setSplashLanguage(nextLanguage);
        }
        setSplashCopyReady(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fonts = document.fonts;
    if (!fonts) {
      const fallbackFrame = window.requestAnimationFrame(() => {
        if (!cancelled) {
          setFontsReady(true);
        }
      });
      return () => {
        cancelled = true;
        window.cancelAnimationFrame(fallbackFrame);
      };
    }

    void fonts.ready
      .then(() => {
        if (!cancelled) {
          if (!fontsReadyLoggedRef.current) {
            fontsReadyLoggedRef.current = true;
            traceStartup("home-client-shell:fonts-ready");
          }
          setFontsReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          if (!fontsReadyLoggedRef.current) {
            fontsReadyLoggedRef.current = true;
            traceStartup("home-client-shell:fonts-ready");
          }
          setFontsReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!launchReady) {
      return;
    }

    let cancelled = false;
    let firstFrame = 0;
    let fallbackTimer = 0;

    const markPaintReady = () => {
      if (cancelled) {
        return;
      }
      if (!paintReadyLoggedRef.current) {
        paintReadyLoggedRef.current = true;
        traceStartup("home-client-shell:paint-ready");
      }
      setPaintReady(true);
    };

    // A single committed frame is enough because AletheiaApp has already
    // reported its first layout. Keep a short fallback for folding/resizing
    // transitions where WebKit can temporarily throttle animation frames.
    firstFrame = window.requestAnimationFrame(markPaintReady);
    fallbackTimer = window.setTimeout(markPaintReady, FIRST_PAINT_FALLBACK_MS);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(firstFrame);
      window.clearTimeout(fallbackTimer);
    };
  }, [launchReady]);

  useEffect(() => {
    if (entryMode !== "app") {
      return;
    }
    let active = true;
    let dismissTimer: number | null = null;
    let exitTimer: number | null = null;

    const clearTimers = () => {
      if (dismissTimer !== null) {
        window.clearTimeout(dismissTimer);
        dismissTimer = null;
      }

      if (exitTimer !== null) {
        window.clearTimeout(exitTimer);
        exitTimer = null;
      }
    };

    const hideSplash = () => {
      if (!active) {
        return;
      }

      setSplashVisible(false);
      if (exitTimer !== null) {
        window.clearTimeout(exitTimer);
      }
      exitTimer = window.setTimeout(() => {
        if (active && launchReady) {
          setShowSplash(false);
        }
      }, 440);
    };

    const showSplashFor = (visibleMs: number) => {
      setShowSplash(true);
      setSplashVisible(true);
      clearTimers();
      dismissTimer = window.setTimeout(() => {
        hideSplash();
      }, visibleMs);
    };

    if (launchReady && paintReady && fontsReady) {
      if (!bootGateLoggedRef.current) {
        bootGateLoggedRef.current = true;
        traceStartup("home-client-shell:boot-gate-open", {
          launchReady,
          paintReady,
          fontsReady,
        });
      }
      showSplashFor(160);
    }

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        lastHiddenAtRef.current = Date.now();
        return;
      }

      const lastHiddenAt = lastHiddenAtRef.current;
      if (!lastHiddenAt) {
        return;
      }
      const hiddenForMs = Date.now() - lastHiddenAt;
      lastHiddenAtRef.current = null;

      if (hiddenForMs >= 5000) {
        showSplashFor(900);
      }
    };

    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      clearTimers();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [entryMode, launchReady, paintReady, fontsReady]);

  return (
    <>
      {entryMode === "landing" ? (
        <LandingPage
          appStoreProof={appStoreProof}
          onContinueAsGuest={enterAsGuest}
          onOpenApp={enterApp}
        />
      ) : (
        <>
      <AppStartupBoundary onError={() => setStartupFailed(true)}>
        <LazyAletheiaApp
          onBootReady={() => {
            traceStartup("home-client-shell:on-boot-ready", {
              paintReady,
              fontsReady,
            });
            setStartupFailed(false);
            setLaunchReady(true);
          }}
          startupPaintReady={paintReady}
        />
      </AppStartupBoundary>
      {startupFailed ? (
        <main
          data-testid="app-startup-recovery"
          className="fixed inset-0 z-[170] grid place-items-center overflow-y-auto px-6 py-10"
          style={{
            background:
              "radial-gradient(circle at 50% 28%, rgba(134, 170, 155, 0.18), transparent 35%), linear-gradient(160deg, #f7f8f4 0%, #edf2ed 58%, #e3ece5 100%)",
          }}
        >
          <section className="w-full max-w-sm rounded-[1.75rem] border border-[#cad8d1] bg-white/70 p-7 text-center shadow-[0_24px_70px_rgba(38,62,52,0.14)] backdrop-blur-xl">
            <Image
              src="/brand/aletheia-app-icon-192.png"
              alt="Aletheia app icon: a stylized letter A with a leaf on a pale green background"
              width={72}
              height={72}
              className="mx-auto rounded-[1.35rem] shadow-[0_10px_28px_rgba(38,62,52,0.14)]"
              priority
            />
            <h1 className="mt-6 text-xl tracking-[-0.025em] text-[#203d33]">
              {String(getTranslation(splashTranslations, "startupRecovery.title", "Aletheia needs a fresh start"))}
            </h1>
            <p className="mt-2 text-sm leading-6 text-[#50665c]">
              {String(getTranslation(splashTranslations, "startupRecovery.body", "Your information is safe. Reload the app to continue."))}
            </p>
            <button
              type="button"
              className="mt-6 min-h-12 w-full rounded-full bg-[#284c3f] px-5 py-3 text-sm font-semibold text-white shadow-[0_10px_24px_rgba(40,76,63,0.22)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#b99b4b]"
              onClick={() => window.location.reload()}
            >
              {String(getTranslation(splashTranslations, "startupRecovery.reload", "Reload Aletheia"))}
            </button>
          </section>
        </main>
      ) : null}
      {showSplash && !startupFailed ? (
        <div
          data-testid="app-launch-splash"
          className={`fixed inset-0 z-[160] flex items-center justify-center px-6 transition-[opacity,transform,filter] duration-500 ease-out ${splashVisible ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-1 scale-[1.015]"}`}
          style={{
            background:
              "radial-gradient(circle at 50% 36%, rgba(134, 170, 155, 0.18), rgba(238, 242, 239, 0) 34%), radial-gradient(circle at 50% 82%, rgba(214, 180, 93, 0.15), rgba(238, 242, 239, 0) 28%), linear-gradient(160deg, #f7f8f4 0%, #edf2ed 54%, #e3ece5 100%)",
            backdropFilter: "blur(14px) saturate(110%)",
            WebkitBackdropFilter: "blur(14px) saturate(110%)",
          }}
          role="status"
          aria-live="polite"
        >
          <div className={`relative flex w-full max-w-sm flex-col items-center text-center transition-[opacity,transform] duration-500 ease-out ${splashVisible ? "opacity-100 translate-y-0" : "opacity-90 -translate-y-1"}`}>
            <div className="pointer-events-none absolute inset-x-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#8fb3a4]/12 blur-3xl" />
            <div className="pointer-events-none absolute inset-x-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#d7bf7a]/10 blur-3xl" />

            <div className="relative size-36">
              <div
                className="absolute inset-0 rounded-full animate-[spin_10s_linear_infinite] motion-reduce:animate-none"
                style={{
                  background:
                    "conic-gradient(from 180deg, rgba(150, 185, 171, 0) 0deg, rgba(150, 185, 171, 0.72) 42deg, rgba(214, 180, 93, 0.95) 68deg, rgba(150, 185, 171, 0.78) 98deg, rgba(150, 185, 171, 0) 146deg, rgba(150, 185, 171, 0) 360deg)",
                  maskImage: "radial-gradient(circle, transparent 62%, black 64%)",
                  WebkitMaskImage: "radial-gradient(circle, transparent 62%, black 64%)",
                }}
              />
              <div className="absolute inset-[6px] rounded-full border border-[#d2ddd7] bg-white/30 shadow-[inset_0_0_24px_rgba(255,255,255,0.22)]" />
              <div className="absolute inset-[18px] overflow-hidden rounded-full border border-[#d2ddd7]/90 bg-[#f8faf5]/92 shadow-[0_10px_30px_rgba(65,83,74,0.12)]">
                <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_50%_18%,rgba(255,255,255,0.22),rgba(255,255,255,0)_62%)]" />
                <Image
                  src="/brand/aletheia-app-icon-192.png"
                  alt="Aletheia app icon: a stylized letter A with a leaf on a pale green background"
                  fill
                  sizes="100px"
                  className="object-cover"
                  priority
                />
              </div>
              <span className="pointer-events-none absolute left-2 top-8 size-2 rotate-45 rounded-[2px] bg-[#c9ac5e] shadow-[0_0_14px_rgba(201,172,94,0.45)] animate-pulse motion-reduce:animate-none" />
              <span className="pointer-events-none absolute right-5 top-6 size-1.5 rotate-45 rounded-[2px] bg-[#f4e7b9] shadow-[0_0_12px_rgba(244,231,185,0.5)] animate-pulse [animation-delay:-0.4s] motion-reduce:animate-none" />
              <span className="pointer-events-none absolute bottom-5 left-7 size-1.5 rotate-45 rounded-[2px] bg-[#7fa193] shadow-[0_0_12px_rgba(127,161,147,0.4)] animate-pulse [animation-delay:-0.7s] motion-reduce:animate-none" />
            </div>

            <p className={`mt-5 text-[0.68rem] font-semibold uppercase tracking-[0.32em] text-[#395249] transition-opacity duration-300 ${splashCopyReady ? "opacity-100" : "opacity-0"}`}>
              Aletheia
            </p>
            <p className={`mt-2 text-sm text-[#41564d] transition-opacity duration-300 ${splashCopyReady ? "opacity-100" : "opacity-0"}`}>
              {appTagline}
            </p>
            <p className={`mt-1 text-[0.85rem] text-[#50665c] transition-opacity duration-300 ${splashCopyReady ? "opacity-100" : "opacity-0"}`}>
              {loadingLabel}
            </p>
          </div>
        </div>
      ) : null}
        </>
      )}
    </>
  );
}
