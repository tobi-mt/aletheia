import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, HeartHandshake, LockKeyhole } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import {
  APP_STORE_DEVELOPER_URL,
  APP_STORE_URL,
  FOUNDER_ABOUT_URL,
  FOUNDER_LEGAL_NAME,
  MIRROR_TALK_URL,
  SITE_URL,
  SUPPORT_EMAIL,
} from "@/lib/site";
import { aboutStructuredData } from "@/lib/structured-data";

const title = "About Aletheia & Founder Tobi Ojekunle | Christian Wisdom App";
const description =
  "Meet Tobi Ojekunle, host and founder of Mirror Talk and builder of Aletheia, and read why he built a Scripture-grounded Christian wisdom app for money, work, and next-step decisions.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/about" },
  openGraph: {
    title,
    description,
    url: `${SITE_URL}/about`,
    siteName: "Aletheia",
    locale: "en_US",
    type: "profile",
    images: [
      {
        url: "/landing/tobi-ojekunle.jpg",
        width: 933,
        height: 1400,
        alt: "Portrait of Tobi Ojekunle, host and founder of Mirror Talk and builder of Aletheia.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/landing/tobi-ojekunle.jpg"],
  },
};

export default function AboutPage() {
  return (
    <div className="min-h-dvh bg-[#eef2ef] text-[#1d2c26]">
      <JsonLd data={aboutStructuredData()} />
      <SiteHeader />

      <main id="main-content">
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 12% 10%, rgba(214, 180, 93, 0.2), transparent 34%), radial-gradient(circle at 86% 8%, rgba(111, 151, 134, 0.2), transparent 34%), linear-gradient(180deg, #f1f5f1 0%, #eef2ef 70%, #f7f5ee 100%)",
            }}
          />
          <div className="relative mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:py-20">
            <div className="mx-auto w-full max-w-sm overflow-hidden rounded-[2rem] border border-[#cdd9d1] bg-white p-2 shadow-[0_24px_64px_rgba(32,61,51,0.16)]">
              <Image
                src="/landing/tobi-ojekunle.jpg"
                alt="Portrait of Tobi Ojekunle, host and founder of Mirror Talk and builder of Aletheia."
                width={933}
                height={1400}
                sizes="(max-width: 1024px) 80vw, 360px"
                className="h-auto w-full rounded-[1.6rem] object-cover"
                priority
              />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
                About Aletheia
              </p>
              <h1 className="mt-3 text-4xl font-semibold leading-[1.05] tracking-[-0.04em] text-[#183128] text-balance sm:text-5xl">
                Built by Tobi Ojekunle
              </h1>
              <p className="mt-4 text-lg leading-8 text-[#42584d]">
                Host and founder of{" "}
                <a
                  href={MIRROR_TALK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#203d33] underline decoration-[#9bae9f] underline-offset-4 hover:text-[#12271f]"
                >
                  Mirror Talk
                </a>{" "}
                and builder of Aletheia. Also known as {FOUNDER_LEGAL_NAME} on
                the App Store.
              </p>
              <p className="mt-4 text-base leading-8 text-[#4a5f55]">
                Aletheia is a free-to-install Christian wisdom app for
                Scripture-grounded counsel on money, work, and next-step
                decisions. It was built to sit quietly beside the ordinary
                ways God gives wisdom: Scripture, prayer, your pastor, your
                small group, and your own discernment.
              </p>
              <div className="mt-7 flex flex-wrap gap-x-5 gap-y-3 text-sm font-semibold">
                <a
                  href={FOUNDER_ABOUT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-[#9bae9f] underline-offset-4 text-[#203d33] hover:text-[#12271f]"
                >
                  Mirror Talk profile
                </a>
                <a
                  href={APP_STORE_DEVELOPER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-[#9bae9f] underline-offset-4 text-[#203d33] hover:text-[#12271f]"
                >
                  App Store developer page
                </a>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="underline decoration-[#9bae9f] underline-offset-4 text-[#203d33] hover:text-[#12271f]"
                >
                  {SUPPORT_EMAIL}
                </a>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-[#d5dfd8] bg-[#f7f6f0] py-16 lg:py-20">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
              Why I built Aletheia
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#1d332a] sm:text-4xl">
              Wisdom for the decisions that don&rsquo;t wait for Sunday.
            </h2>
            <div className="mt-6 space-y-5 text-base leading-8 text-[#42584d]">
              <p>
                Hosting Mirror Talk has given me a front-row seat to honest
                conversations about purpose, faith, resilience, relationships,
                and the things that shape us. Again and again, the hardest
                questions people carry are not abstract. They are present:
                a job offer, a budget that won&rsquo;t balance, a business
                decision, a boundary that needs courage, a next step that
                feels unclear.
              </p>
              <p>
                Those decisions rarely wait for a small-group meeting. I
                wanted to build a calm place where someone could bring a real
                question, slow down, pray about it, and notice what Scripture
                says — without being pressured, over-promised to, or handed
                false certainty.
              </p>
              <p>
                Aletheia means unconcealment, or truth brought into the open.
                That is the posture I want this app to have: not a oracle, not
                a substitute for your pastor or your church, but a gentle
                companion that helps you seek God&rsquo;s will with Scripture,
                wise counsel, and a record of how you discerned.
              </p>
              <p>
                I also wanted it to be honest about money. Aletheia installs
                free. There is no subscription and no locked counsel. If it
                helps, you can support the mission once — $1.99, $3.99, or
                $8.99 — and that is the whole model.
              </p>
            </div>
          </div>
        </section>

        <section className="py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
                What Aletheia is — and isn&rsquo;t
              </p>
              <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#1d332a] text-balance sm:text-4xl">
                A companion for discernment, with clear boundaries.
              </h2>
            </div>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              <article className="rounded-[1.5rem] border border-[#d5dfd8] bg-white/85 p-6">
                <span className="grid size-11 place-items-center rounded-2xl bg-[#e9f0eb] text-[#203d33]">
                  <BookOpen size={20} aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-[#1d332a]">
                  Scripture-grounded
                </h3>
                <p className="mt-2 text-sm leading-7 text-[#4a5f55]">
                  Aletheia retrieves relevant passages from a curated biblical
                  wisdom library and explains them alongside a practical next
                  step. It does not claim divine certainty or promise outcomes.
                </p>
              </article>
              <article className="rounded-[1.5rem] border border-[#d5dfd8] bg-white/85 p-6">
                <span className="grid size-11 place-items-center rounded-2xl bg-[#e9f0eb] text-[#203d33]">
                  <HeartHandshake size={20} aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-[#1d332a]">
                  Never a replacement
                </h3>
                <p className="mt-2 text-sm leading-7 text-[#4a5f55]">
                  Aletheia never replaces your pastor, your small group, or
                  your own discernment, and it does not replace qualified
                  financial, legal, tax, medical, or pastoral counsel.
                </p>
              </article>
              <article className="rounded-[1.5rem] border border-[#d5dfd8] bg-white/85 p-6">
                <span className="grid size-11 place-items-center rounded-2xl bg-[#e9f0eb] text-[#203d33]">
                  <LockKeyhole size={20} aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-[#1d332a]">
                  Private and transparent
                </h3>
                <p className="mt-2 text-sm leading-7 text-[#4a5f55]">
                  Your journal is private: we don&rsquo;t sell your data, and
                  nothing you write is used for third-party tracking or
                  advertising. AI features are optional, and the app asks for
                  explicit permission before sending content to OpenAI.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="bg-[#203d33] py-16 text-[#f5f3ea]">
          <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
            <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#fbf8ef] text-balance sm:text-4xl">
              Bring the decision you&rsquo;re carrying.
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
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
