import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { PricingSection } from "@/components/pricing-section";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import {
  APP_STORE_URL,
  DEFAULT_OG_IMAGE,
  PRICING_ANCHOR,
  SITE_URL,
  SUPPORT_TIERS,
} from "@/lib/site";
import {
  breadcrumbStructuredData,
  faqStructuredData,
  productStructuredData,
} from "@/lib/structured-data";
import { getAppStoreProof } from "@/lib/app-store-proof";

// Keep the product schema's App Store rating in sync with the homepage.
export const revalidate = 21600;

const title = "Pricing | Aletheia — Free to Install, One-Time Support";
const description =
  "Aletheia installs free. Support Aletheia is optional and one-time — $1.99, $3.99, or $8.99 — with no subscription and no locked features.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/pricing" },
  openGraph: {
    title,
    description,
    url: `${SITE_URL}/pricing`,
    siteName: "Aletheia",
    locale: "en_US",
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [
      {
        url: DEFAULT_OG_IMAGE.url,
        alt: DEFAULT_OG_IMAGE.alt,
      },
    ],
  },
};

const fundingItems = [
  "AI and retrieval costs for thoughtful wisdom responses",
  "Public-domain Scripture, translation polish, and language support",
  "Free access for people making high-pressure decisions",
  "Hosting, notifications, privacy, and reliability work",
] as const;

const pricingFaqs = [
  {
    question: "Is Aletheia really free to install?",
    answer:
      "Yes. Aletheia installs free and includes grounded questions, a private journal, decision tracking, and the biblical wisdom library. There is no subscription and no locked counsel.",
  },
  {
    question: "What is Support Aletheia?",
    answer:
      "Support Aletheia is an optional one-time gift that helps keep Aletheia free, trustworthy, multilingual, and available. The three tiers are $1.99, $3.99, and $8.99. Support never changes the counsel you receive and never unlocks features.",
  },
  {
    question: "How do I support Aletheia?",
    answer:
      "On iPhone and iPad, open Account → Support the mission and choose one of the three one-time in-app purchases ($1.99, $3.99, or $8.99). On the web, open the app and go to Account → Support the mission to see the available support options.",
  },
  {
    question: "Is there a subscription?",
    answer:
      "No. Aletheia has no subscription. Support Aletheia is voluntary and one-time, and payment details are handled by the payment provider rather than by Aletheia.",
  },
] as const;

export default async function PricingPage() {
  const appStoreProof = await getAppStoreProof();
  return (
    <div className="min-h-dvh bg-[#eef2ef] text-[#1d2c26]">
      <JsonLd data={productStructuredData(appStoreProof)} />
      <JsonLd data={faqStructuredData(pricingFaqs)} />
      <JsonLd
        data={breadcrumbStructuredData([
          { name: "Home", path: "/" },
          { name: "Pricing", path: "/pricing" },
        ])}
      />
      <SiteHeader />

      <main id="main-content">
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 16% 0%, rgba(214, 180, 93, 0.22), transparent 34%), radial-gradient(circle at 86% 12%, rgba(111, 151, 134, 0.18), transparent 34%), linear-gradient(180deg, #f1f5f1 0%, #eef2ef 100%)",
            }}
          />
          <div className="relative mx-auto max-w-4xl px-5 pb-10 pt-14 text-center sm:px-8 lg:pt-20">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
              Pricing
            </p>
            <h1 className="mt-3 text-4xl font-semibold leading-[1.05] tracking-[-0.04em] text-[#183128] text-balance sm:text-5xl">
              No subscription. No locked counsel. Just optional one-time
              support.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-[#42584d] sm:text-lg">
              Aletheia is free to install and free to use. If it helps you,
              you can support the mission once — $1.99, $3.99, or $8.99 — and
              nothing about the counsel you receive changes.
            </p>
            <p className="mt-5 inline-flex rounded-full border border-[#d7c798] bg-white/75 px-4 py-2 text-sm font-medium text-[#5c4a1e]">
              {PRICING_ANCHOR}
            </p>
          </div>
        </section>

        <PricingSection
          ctaHref="/?enter=guest"
          ctaLabel="Continue without account"
        />

        <section className="py-16 lg:py-20">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.95fr_1.05fr] lg:items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
                What support helps fund
              </p>
              <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#1d332a] sm:text-4xl">
                A free path kept sustainable by voluntary support.
              </h2>
              <p className="mt-4 text-base leading-7 text-[#4a5f55]">
                Support Aletheia is not a paywall. It is a way for people who
                find the app helpful to keep it calm, trustworthy, and
                available to others.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link prefetch={false}
                  href="/?enter=guest"
                  className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#203d33] px-5 text-sm font-semibold text-[#f8f5e8] transition hover:bg-[#2b4c3e]"
                >
                  Open Aletheia free
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <a
                  href={APP_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-12 items-center rounded-full border border-[#b6c8bc] bg-white/70 px-5 text-sm font-semibold text-[#203d33] transition hover:bg-white"
                >
                  Download on the App Store
                </a>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {fundingItems.map((item) => (
                <article
                  key={item}
                  className="flex gap-3 rounded-[1.35rem] border border-[#d5dfd8] bg-white/85 p-5"
                >
                  <Check
                    size={18}
                    aria-hidden="true"
                    className="mt-1 shrink-0 text-[#765a17]"
                  />
                  <p className="text-sm leading-7 text-[#42584d]">{item}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-[#d5dfd8] bg-[#f7f6f0] py-16 lg:py-20">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
                Pricing questions
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#1d332a] sm:text-4xl">
                Clear answers before you begin.
              </h2>
            </div>
            <div className="mt-8 space-y-4">
              {pricingFaqs.map((item) => (
                <article
                  key={item.question}
                  className="rounded-[1.35rem] border border-[#d5dfd8] bg-white/85 p-5 sm:p-6"
                >
                  <h3 className="text-base font-semibold text-[#1d332a] sm:text-lg">
                    {item.question}
                  </h3>
                  <p className="mt-2 text-sm leading-7 text-[#4a5f55]">
                    {item.answer}
                  </p>
                </article>
              ))}
            </div>
            <p className="mt-8 text-center text-sm text-[#52665b]">
              Tiers shown:{" "}
              {SUPPORT_TIERS.map((tier) => tier.label).join(", ")} — one-time,
              optional, no subscription.{" "}
              <Link prefetch={false}
                href="/privacy"
                className="font-semibold text-[#203d33] underline underline-offset-4"
              >
                Read the privacy policy
              </Link>
              .
            </p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
