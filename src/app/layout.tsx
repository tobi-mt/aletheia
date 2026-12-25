import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { MANIFEST_URL } from "@/lib/build-version";
import {
  DEFAULT_OG_IMAGE,
  FOUNDER_NAME,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
} from "@/lib/site";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const nativeWebBundle = process.env.NEXT_PUBLIC_NATIVE_WEB_BUNDLE === "1";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "Christian wisdom app",
    "Christian discernment app",
    "Scripture-grounded counsel",
    "Christian decision making",
    "prayer journal",
    "biblical wisdom",
    "stewardship",
    "seek God's will",
  ],
  authors: [{ name: FOUNDER_NAME, url: SITE_URL }],
  creator: FOUNDER_NAME,
  publisher: SITE_NAME,
  manifest: MANIFEST_URL,
  verification: {
    google: "GFhv3_mo4gc4vNS--bjygZY4er1NVVaC0dne_tQkZ5g",
    other: {
      "msvalidate.01": "C0C1ACB6C3ACEFCD7A662F1B05D9ED27",
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: "en_US",
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: DEFAULT_OG_IMAGE.url,
        alt: DEFAULT_OG_IMAGE.alt,
      },
    ],
  },
  icons: {
    icon: [
      {
        url: "/brand/aletheia-app-icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: "/brand/aletheia-app-icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "Aletheia",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef2ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1514" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      dir="ltr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      style={{ backgroundColor: "#eef2ef" }}
    >
      <head>
        <link
          rel="alternate"
          type="text/plain"
          href="/llms.txt"
          title="Aletheia LLM source guide"
        />
        <Script
          id="aletheia-entry-hint"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                try {
                  var root = document.documentElement;
                  var nativeBuild = ${nativeWebBundle ? "true" : "false"};
                  var nativeShell = nativeBuild || Boolean(
                    window.Capacitor &&
                    typeof window.Capacitor.isNativePlatform === "function" &&
                    window.Capacitor.isNativePlatform()
                  );
                  if (nativeShell) {
                    root.dataset.nativeShell = "1";
                    root.dataset.appEntry = "1";
                    return;
                  }
                  var params = new URLSearchParams(window.location.search);
                  if (params.get("enter") === "guest" || params.get("enter") === "app") {
                    root.dataset.appEntry = "1";
                    return;
                  }
                  if (params.has("challengeInvite") || params.has("counselInvite")) {
                    root.dataset.appEntry = "1";
                    return;
                  }
                  var authState = params.get("auth") || "";
                  if (authState.indexOf("google_") === 0 || authState.indexOf("apple_") === 0 || authState === "oauth_failed") {
                    root.dataset.appEntry = "1";
                    return;
                  }
                  if (params.get("resetFirstRun") === "1" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
                    root.dataset.appEntry = "1";
                    return;
                  }
                  if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) {
                    root.dataset.appEntry = "1";
                    return;
                  }
                  var storage = window.localStorage;
                  if (
                    storage.getItem("aletheia_post_sign_out_welcome") === "yes" ||
                    storage.getItem("aletheia_onboarding_complete") === "yes" ||
                    storage.getItem("aletheia_first_run_gate_complete") === "yes" ||
                    storage.getItem("aletheia_onboarding_progress") === "guest"
                  ) {
                    root.dataset.appEntry = "1";
                    return;
                  }
                  if (storage.getItem("aletheia_preferences") && storage.getItem("aletheia_first_run_language_picked") !== "yes") {
                    root.dataset.appEntry = "1";
                  }
                } catch (error) {}
              })();
            `,
          }}
        />
        <Script
          id="aletheia-startup-error-hook"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                if (window.__aletheiaStartupErrorHookInstalled) {
                  return;
                }
                window.__aletheiaStartupErrorHookInstalled = true;

                var post = function (phase, payload) {
                  try {
                    var handlers = window.webkit && window.webkit.messageHandlers;
                    if (handlers && handlers.aletheiaStartupTrace) {
                      handlers.aletheiaStartupTrace.postMessage({
                        phase: phase,
                        payload: payload || null,
                      });
                    }
                  } catch (error) {
                  }
                };

                var summarize = function (value) {
                  if (!value) return null;
                  if (typeof value === "string") return value;
                  if (value instanceof Error) return value.stack || value.message || String(value);
                  if (typeof value === "object") {
                    try {
                      return JSON.stringify(value);
                    } catch (error) {
                      return String(value);
                    }
                  }
                  return String(value);
                };

                console.info("[startup:native-head-hook] installed");
                post("[startup:native-head-hook] installed");

                window.addEventListener("error", function (event) {
                  try {
                    var payload = {
                      message: event.message,
                      filename: event.filename,
                      lineno: event.lineno,
                      colno: event.colno,
                      error: summarize(event.error),
                    };
                    post("[startup:native-head-error]", payload);
                    console.error("[startup:native-head-error]", {
                      message: payload.message,
                      filename: payload.filename,
                      lineno: payload.lineno,
                      colno: payload.colno,
                      error: payload.error,
                    });
                  } catch (error) {
                    console.error("[startup:native-head-error:logging-failed]", summarize(error));
                  }
                });

                window.addEventListener("unhandledrejection", function (event) {
                  try {
                    var payload = {
                      reason: summarize(event.reason),
                    };
                    post("[startup:native-head-unhandledrejection]", payload);
                    console.error("[startup:native-head-unhandledrejection]", {
                      reason: payload.reason,
                    });
                  } catch (error) {
                    console.error("[startup:native-head-unhandledrejection:logging-failed]", summarize(error));
                  }
                });
              })();
            `,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
      </body>
    </html>
  );
}
