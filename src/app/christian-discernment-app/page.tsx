import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Minus } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { APP_STORE_URL, DEFAULT_OG_IMAGE, SITE_URL } from "@/lib/site";
import {
  breadcrumbStructuredData,
  faqStructuredData,
} from "@/lib/structured-data";

const title = "Christian Discernment App for Decisions | Aletheia";
const description =
  "Compare Aletheia's free install, optional one-time support ($1.99–$8.99), decision tracking, and Scripture grounding with subscription journaling apps.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/christian-discernment-app" },
  openGraph: {
    title,
    description,
    url: `${SITE_URL}/christian-discernment-app`,
    siteName: "Aletheia",
    locale: "en_US",
    type: "article",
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

const comparisonRows = [
  {
    label: "Cost to start",
    aletheia: "Free to install",
    typical: "Often paid or trial-limited",
  },
  {
    label: "Ongoing cost",
    aletheia: "No subscription",
    typical: "Recurring monthly or yearly fee",
  },
  {
    label: "Optional support",
    aletheia: "One-time $1.99, $3.99, or $8.99 gift",
    typical: "Usually tied to a recurring plan",
  },
  {
    label: "Decision tracking",
    aletheia: "Track the decision, counsel, and next step over time",
    typical: "Varies; often journal entries only",
  },
  {
    label: "Scripture grounding",
    aletheia: "Curated biblical wisdom library with Scripture references",
    typical: "Varies by app",
  },
  {
    label: "Private journal",
    aletheia: "Private by default; no data selling or third-party ads",
    typical: "Varies by provider",
  },
] as const;

const faqs = [
  {
    question: "What is a Christian discernment app?",
    answer:
      "A Christian discernment app helps you seek God's will for a real decision by bringing Scripture, prayer, wise counsel, and reflection into one place. Aletheia is a Christian discernment app for decisions about money, work, purpose, and next steps. It offers Scripture-grounded counsel, a private journal, decision tracking, and a curated biblical wisdom library.",
  },
  {
    question: "Is Aletheia free, or is there a subscription?",
    answer:
      "Aletheia installs free and has no subscription. If it helps you, you can support the mission once with $1.99, $3.99, or $8.99. Support is optional and never changes the counsel you receive or unlocks features.",
  },
  {
    question: "Does Aletheia replace my pastor or small group?",
    answer:
      "No. Aletheia never replaces your pastor, your small group, or your own discernment. It is a companion for reflection and Bible-grounded counsel, not a pastor, counselor, or source of divine certainty, and it does not replace qualified financial, legal, tax, medical, or pastoral care.",
  },
  {
    question: "Is my journal private?",
    answer:
      "Yes. Your journal is private: Aletheia does not sell your data, and nothing you write is used for third-party tracking or advertising. You can export or delete your account data from inside the app. AI features are optional, and the app asks for explicit permission before sending content to OpenAI; you can decline and still use grounded Scripture retrieval.",
  },
  {
    question: "How is Aletheia different from subscription journaling apps?",
    answer:
      "Many journaling apps use a recurring monthly or yearly subscription. Aletheia installs free and offers optional one-time support tiers of $1.99, $3.99, or $8.99 with no subscription. Beyond journaling, Aletheia adds decision tracking with the counsel behind each decision and a curated biblical wisdom library for Scripture-grounded discernment.",
  },
  {
    question: "Where can I use Aletheia?",
    answer:
      "You can use Aletheia on the web by continuing without an account, and on iPhone and iPad through the App Store. An Android app is in testing.",
  },
] as const;

export default function ChristianDiscernmentAppPage() {
  return (
    <div className="min-h-dvh bg-[#eef2ef] text-[#1d2c26]">
      <JsonLd
        data={[
          faqStructuredData(faqs),
          breadcrumbStructuredData([
            { name: "Home", path: "/" },
            {
              name: "Christian discernment app",
              path: "/christian-discernment-app",
            },
          ]),
        ]}
      />
      <SiteHeader />

      <main id="main-content">
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 16% 0%, rgba(214, 180, 93, 0.22), transparent 34%), radial-gradient(circle at 86% 10%, rgba(111, 151, 134, 0.2), transparent 34%), linear-gradient(180deg, #f1f5f1 0%, #eef2ef 100%)",
            }}
          />
          <div className="relative mx-auto max-w-4xl px-5 pb-10 pt-14 text-center sm:px-8 lg:pt-20">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
              Christian discernment app
            </p>
            <h1 className="mt-3 text-4xl font-semibold leading-[1.05] tracking-[-0.04em] text-[#183128] text-balance sm:text-5xl">
              A Christian discernment app for the decisions you&rsquo;re
              actually facing.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-[#42584d] sm:text-lg">
              Weighing a money, work, or next-step decision? Aletheia offers
              Scripture-grounded counsel, a private journal, and decision
              tracking — with a free install and optional one-time support
              instead of a subscription.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link prefetch={false}
                href="/?enter=guest"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#203d33] px-6 text-sm font-semibold text-[#f8f5e8] shadow-sm transition hover:bg-[#2b4c3e] sm:w-auto"
              >
                Continue without account
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <a
                href={APP_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-[#b6c8bc] bg-white/75 px-6 text-sm font-semibold text-[#203d33] transition hover:bg-white sm:w-auto"
              >
                Download on the App Store
              </a>
            </div>
          </div>
        </section>

        <section className="py-14 lg:py-18">
          <div className="mx-auto max-w-4xl px-5 sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
              Aletheia vs. subscription journaling apps
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#1d332a] text-balance sm:text-4xl">
              Free install, one-time support, decision tracking, and Scripture
              grounding.
            </h2>
            <p className="mt-4 text-base leading-7 text-[#4a5f55]">
              Aletheia is not built around a recurring plan. It is built
              around a free path: install free, ask grounded questions, keep a
              private journal, and track the decision until wisdom has had
              time to work. If it helps, support it once.
            </p>

            <div
              role="region"
              aria-label="Aletheia comparison table"
              tabIndex={0}
              className="mt-8 overflow-x-auto rounded-[1.5rem] border border-[#d5dfd8] bg-white/85 shadow-[0_16px_44px_rgba(32,61,51,0.06)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765a17]"
            >
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <caption className="sr-only">
                  Comparison of Aletheia and typical subscription journaling
                  apps across cost, support, decision tracking, Scripture
                  grounding, and privacy.
                </caption>
                <thead>
                  <tr className="border-b border-[#d5dfd8] text-xs uppercase tracking-[0.14em] text-[#52665b]">
                    <th scope="col" className="px-5 py-4 font-semibold">
                      Feature
                    </th>
                    <th
                      scope="col"
                      className="bg-[#eef5f0] px-5 py-4 font-semibold text-[#203d33]"
                    >
                      Aletheia
                    </th>
                    <th scope="col" className="px-5 py-4 font-semibold">
                      Typical subscription journaling app
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map((row) => (
                    <tr
                      key={row.label}
                      className="border-b border-[#e4ebe6] last:border-b-0"
                    >
                      <th
                        scope="row"
                        className="px-5 py-4 align-top font-semibold text-[#1d332a]"
                      >
                        {row.label}
                      </th>
                      <td className="bg-[#f4f8f5] px-5 py-4 align-top text-[#1d332a]">
                        <span className="flex gap-2">
                          <Check
                            size={16}
                            aria-hidden="true"
                            className="mt-0.5 shrink-0 text-[#2c6b51]"
                          />
                          <span>{row.aletheia}</span>
                        </span>
                      </td>
                      <td className="px-5 py-4 align-top text-[#52665b]">
                        <span className="flex gap-2">
                          <Minus
                            size={16}
                            aria-hidden="true"
                            className="mt-0.5 shrink-0 text-[#9bae9f]"
                          />
                          <span>{row.typical}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs leading-6 text-[#52665b]">
              General category comparison, not a claim about any specific app.
              Features, privacy practices, and prices vary by provider.
            </p>
          </div>
        </section>

        <section className="border-y border-[#d5dfd8] bg-[#f7f6f0] py-14 lg:py-18">
          <div className="mx-auto max-w-4xl px-5 sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
              Christian discernment
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#1d332a] text-balance sm:text-4xl">
              What does it mean to seek God&rsquo;s will for a decision?
            </h2>
            <div className="mt-5 space-y-4 text-base leading-8 text-[#42584d]">
              <p>
                Christian discernment is the prayerful practice of seeking
                God&rsquo;s will when a choice is not obvious. It usually
                involves slowing down, naming what is really going on in your
                heart, testing your motives, listening to Scripture, and
                seeking wise counsel from people who know you and love God.
              </p>
              <p>
                Aletheia supports that practice in the space between
                small-group meetings. It helps you ask a grounded question,
                notice what Scripture says, and keep a record of how you
                prayed and decided. It does not claim to hear God&rsquo;s
                voice for you, predict outcomes, or give certainty that
                belongs to God alone.
              </p>
            </div>
          </div>
        </section>

        <section id="faq" className="scroll-mt-24 py-14 lg:py-18">
          <div className="mx-auto max-w-4xl px-5 sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
              Frequently asked questions
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#1d332a] text-balance sm:text-4xl">
              Answers about Aletheia, pricing, privacy, and discernment.
            </h2>
            <div className="mt-8 flex flex-col gap-3">
              {faqs.map((item) => (
                <details
                  key={item.question}
                  className="group rounded-[1.35rem] border border-[#d5dfd8] bg-white/85 p-5 open:bg-white sm:p-6"
                >
                  <summary className="cursor-pointer list-none text-base font-semibold text-[#1d332a] marker:hidden sm:text-lg">
                    {item.question}
                  </summary>
                  <p className="mt-3 text-sm leading-7 text-[#4a5f55]">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#203d33] py-16 text-[#f5f3ea]">
          <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
            <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#fbf8ef] text-balance sm:text-4xl">
              Seek wise counsel for the decision in front of you.
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-[#d3e0d9]">
              Aletheia installs free. Try it as a guest, or download it on the
              App Store. If it helps, support it once — $1.99 to $8.99, no
              subscription.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link prefetch={false}
                href="/?enter=guest"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#f8f5e8] px-6 text-sm font-semibold text-[#203d33] transition hover:bg-white sm:w-auto"
              >
                Continue without account
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <a
                href={APP_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-white/30 px-6 text-sm font-semibold text-[#fbf8ef] transition hover:bg-white/10 sm:w-auto"
              >
                Download on the App Store
              </a>
            </div>
            <p className="mt-5 text-sm text-[#d3e0d9]">
              <Link prefetch={false} href="/pricing" className="font-semibold underline underline-offset-4">
                See pricing
              </Link>{" "}
              ·{" "}
              <Link prefetch={false} href="/about" className="font-semibold underline underline-offset-4">
                About the founder
              </Link>{" "}
              ·{" "}
              <Link prefetch={false} href="/" className="font-semibold underline underline-offset-4">
                Back to home
              </Link>
            </p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
