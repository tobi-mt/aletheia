import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  HeartHandshake,
  LockKeyhole,
  MessageCircleMore,
  NotebookPen,
  Route,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import { PricingSection } from "@/components/pricing-section";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import {
  FALLBACK_APP_STORE_PROOF,
  type AppStoreProof,
  type AppStoreReview,
} from "@/lib/app-store-proof";
import {
  APP_STORE_URL,
  FOUNDER_ABOUT_URL,
  HOME_FAQS,
  PRICING_ANCHOR,
  TRUST_DISCLAIMER,
  TRUST_PRIVACY,
} from "@/lib/site";

type LandingPageProps = {
  appStoreProof?: AppStoreProof;
  onContinueAsGuest: () => void;
  onOpenApp: () => void;
};

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function ratingCountLabel(count: number) {
  return `${count} rating${count === 1 ? "" : "s"}`;
}

function formatReviewMonth(updatedAt: string | null) {
  if (!updatedAt) {
    return null;
  }
  const parsed = new Date(updatedAt);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return `${MONTHS[parsed.getUTCMonth()]} ${parsed.getUTCFullYear()}`;
}

function StarRating({ rating, size = 14 }: { rating: number; size?: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className="flex items-center gap-0.5" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((star) => (
        <Star
          key={star}
          size={size}
          className={
            star < filled
              ? "fill-[#b58b2a] text-[#b58b2a]"
              : "fill-transparent text-[#c9b98f]"
          }
        />
      ))}
    </span>
  );
}

function ReviewCard({ review }: { review: AppStoreReview }) {
  const dateLabel = formatReviewMonth(review.updatedAt);
  return (
    <blockquote className="rounded-[1.2rem] border border-[#e4d6b0] bg-white/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StarRating rating={review.rating} size={14} />
        <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#7a8a80]">
          App Store review
        </span>
      </div>
      <p className="mt-2.5 text-sm font-semibold leading-6 text-[#1d332a]">
        {review.title}
      </p>
      <p className="mt-1.5 text-sm leading-7 text-[#42584d]">
        &ldquo;{review.body}&rdquo;
      </p>
      <footer className="mt-3 text-xs font-medium text-[#52665b]">
        — {review.author}
        {dateLabel ? ` · ${dateLabel}` : ""}
        {review.version ? ` · v${review.version}` : ""}
      </footer>
    </blockquote>
  );
}

const featureCards = [
  {
    icon: MessageCircleMore,
    title: "Ask a grounded question about money, work, or a next step",
    body: "Choose a wisdom lens, name what is really going on, and receive Scripture-anchored counsel with a clear next faithful step.",
  },
  {
    icon: NotebookPen,
    title: "Reflect in a journal that stays private",
    body: "Capture prayers, reflections, and gratitude. Your journal is private by default, and we never sell your data.",
  },
  {
    icon: Route,
    title: "Track the decision and the counsel behind it",
    body: "Keep a decision timeline with the pressure, Scripture, wise counsel, and outcome review in one calm place.",
  },
  {
    icon: BookOpen,
    title: "Search a curated biblical wisdom library",
    body: "Explore Scripture and curated wisdom themes for stewardship, work, purpose, anxiety, generosity, and more.",
  },
] as const;

const situationCards = [
  {
    title: "Money decisions",
    body: "Budgeting, debt, saving, investing, generosity, and contentment — weigh the next step with Scripture in view.",
  },
  {
    title: "Work and career",
    body: "Career moves, leadership, business pressure, burnout, and boundaries — bring the decision under wise counsel.",
  },
  {
    title: "Direction and calling",
    body: "Purpose, a hard conversation, or a quiet sense that something needs to change — ask one grounded question and take one faithful next step.",
  },
] as const;

export function LandingPage({
  appStoreProof = FALLBACK_APP_STORE_PROOF,
  onContinueAsGuest,
  onOpenApp,
}: LandingPageProps) {
  const hasAppStoreRating = appStoreProof.ratingCount > 0 && appStoreProof.rating > 0;
  const appStoreRatingSummary = appStoreProof.ratingCount > 0
    ? `on the App Store · ${ratingCountLabel(appStoreProof.ratingCount)}`
    : "New on the App Store";
  return (
    <div data-site-landing className="min-h-dvh bg-[#eef2ef] text-[#1d2c26]">
      <SiteHeader
        onContinueAsGuest={onContinueAsGuest}
        onOpenApp={onOpenApp}
      />

      <main id="main-content">
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 14% 12%, rgba(214, 180, 93, 0.2), transparent 32%), radial-gradient(circle at 88% 4%, rgba(111, 151, 134, 0.2), transparent 34%), linear-gradient(180deg, #f1f5f1 0%, #eef2ef 64%, #f7f5ee 100%)",
            }}
          />
          <div className="relative mx-auto grid max-w-6xl gap-12 px-5 pb-16 pt-10 sm:px-8 sm:pt-14 lg:grid-cols-[1.06fr_0.94fr] lg:items-center lg:gap-10 lg:pb-24 lg:pt-20">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 rounded-full border border-[#cdd9d1] bg-white/70 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#5c4a1e]">
                <Sparkles size={14} aria-hidden="true" />
                Christian wisdom app · Scripture-grounded counsel
              </p>
              <h1 className="mt-5 text-[2.35rem] font-semibold leading-[1.05] tracking-[-0.045em] text-[#183128] text-balance sm:text-[3.15rem] lg:text-[3.55rem]">
                Aletheia: Scripture-grounded counsel for your money, work, and
                next-step decisions.
              </h1>
              <div className="mt-5 flex flex-col">
                <p className="order-2 mt-4 max-w-2xl text-base leading-8 text-[#42584d] sm:order-1 sm:mt-5 sm:text-lg">
                  For Christians seeking God&rsquo;s will in the space between
                  small-group meetings. Weighing a money or career decision, or
                  needing wise counsel before you can pray about it with others?
                  Ask one grounded question, get Scripture-anchored counsel now,
                  and track the next faithful step.
                </p>

                <div className="order-1 mt-5 flex flex-col gap-3 sm:order-2 sm:mt-7 sm:flex-row sm:items-center">
                  <form
                    action="/"
                    method="get"
                    onSubmit={(event) => {
                      event.preventDefault();
                      onContinueAsGuest();
                    }}
                  >
                    <input type="hidden" name="enter" value="guest" />
                    <button
                      type="submit"
                      className="inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[#203d33] px-6 text-base font-semibold text-[#f8f5e8] shadow-[0_12px_28px_rgba(32,61,51,0.22)] transition hover:bg-[#2b4c3e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765a17] sm:w-auto"
                    >
                      Continue without account
                      <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </form>
                  <a
                    href={APP_STORE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-13 items-center justify-center rounded-full border border-[#b6c8bc] bg-white/75 px-6 text-base font-semibold text-[#203d33] transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765a17]"
                  >
                    Download on the App Store
                  </a>
                </div>
              </div>

              <p className="mt-4 text-sm font-medium leading-6 text-[#4a5f55]">
                {PRICING_ANCHOR}
              </p>
              <p className="mt-2 text-sm leading-6 text-[#52665b]">
                No pressure: try Aletheia as a guest before creating an
                account.{" "}
                <button
                  type="button"
                  onClick={onOpenApp}
                  className="font-semibold text-[#203d33] underline decoration-[#9bae9f] underline-offset-4 hover:text-[#12271f]"
                >
                  Sign in or create an account
                </button>
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#42584d]">
                <a
                  href={appStoreProof.appStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-[#d5dfd8] bg-white/70 px-3.5 py-2 font-medium transition hover:bg-white"
                  aria-label={
                    hasAppStoreRating
                      ? `${appStoreProof.rating.toFixed(1)} out of 5 on the App Store from ${ratingCountLabel(appStoreProof.ratingCount)}`
                      : "Rate Aletheia on the App Store"
                  }
                >
                  {hasAppStoreRating ? (
                    <StarRating rating={appStoreProof.rating} size={14} />
                  ) : null}
                  <span>
                    {hasAppStoreRating ? (
                      <>
                        <strong className="font-semibold text-[#1d332a]">
                          {appStoreProof.rating.toFixed(1)}
                        </strong>{" "}
                        {appStoreRatingSummary}
                      </>
                    ) : (
                      appStoreRatingSummary
                    )}
                  </span>
                </a>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={15} aria-hidden="true" />
                  Private by default · No subscription
                </span>
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-[460px] py-4 sm:py-8">
              <div className="relative flex items-center justify-center">
                <div className="absolute left-0 top-16 hidden w-[37%] -rotate-3 overflow-hidden rounded-[1.6rem] border border-[#c8d5cc] bg-white shadow-[0_22px_50px_rgba(32,61,51,0.16)] sm:block">
                  <Image
                    src="/landing/decisions.jpg"
                    alt="Aletheia Decisions screen for naming a decision under pressure, with fields for the decision title and the pressure attached to it."
                    width={644}
                    height={1400}
                    sizes="180px"
                    className="h-auto w-full"
                    priority
                  />
                </div>
                <div className="relative z-10 w-[64%] overflow-hidden rounded-[1.9rem] border border-[#bfcfc4] bg-white shadow-[0_28px_70px_rgba(32,61,51,0.22)]">
                  <Image
                    src="/landing/ask.jpg"
                    alt="Aletheia app Ask screen showing a money question, 'How do I build wealth without greed?', with a wisdom mode selector and an Ask button."
                    width={644}
                    height={1400}
                    sizes="(max-width: 640px) 64vw, 290px"
                    className="h-auto w-full"
                    priority
                  />
                </div>
                <div className="absolute bottom-10 right-0 hidden w-[37%] rotate-3 overflow-hidden rounded-[1.6rem] border border-[#c8d5cc] bg-white shadow-[0_22px_50px_rgba(32,61,51,0.16)] sm:block">
                  <Image
                    src="/landing/journal.jpg"
                    alt="Aletheia Reflection Journal screen with a private journal composer, guidance level selector, and a gentle reflection prompt about motives, fear, generosity, and peace."
                    width={644}
                    height={1400}
                    sizes="180px"
                    className="h-auto w-full"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="how-it-helps"
          className="scroll-mt-24 bg-[#f7f6f0] py-16 lg:py-20"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
                Is it for me?
              </p>
              <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#1d332a] text-balance sm:text-4xl">
                When small group doesn&rsquo;t meet for days, discern your next
                step with Scripture and wise counsel.
              </h2>
              <p className="mt-4 text-base leading-7 text-[#4a5f55]">
                Aletheia is a Christian wisdom app for discernment in money,
                work, and next steps. It helps you slow down, pray about it,
                name the pressure, and notice what Scripture says — without
                pretending to take the place of your pastor, your small group,
                or your own discernment.
              </p>
            </div>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {situationCards.map((card) => (
                <article
                  key={card.title}
                  className="rounded-[1.5rem] border border-[#d5dfd8] bg-white/80 p-6 shadow-[0_14px_36px_rgba(32,61,51,0.05)]"
                >
                  <h3 className="text-lg font-semibold tracking-[-0.02em] text-[#1d332a]">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm leading-7 text-[#4a5f55]">
                    {card.body}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="scroll-mt-24 py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
                What you can do
              </p>
              <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#1d332a] text-balance sm:text-4xl">
                Four ways Aletheia helps you seek God&rsquo;s will
              </h2>
              <p className="mt-4 text-base leading-7 text-[#4a5f55]">
                No streaks, no pressure — just grounded help for the decision
                in front of you.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2">
              {featureCards.map(({ icon: Icon, title, body }) => (
                <article
                  key={title}
                  className="flex gap-4 rounded-[1.5rem] border border-[#d5dfd8] bg-white/80 p-6 shadow-[0_14px_36px_rgba(32,61,51,0.05)]"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#e9f0eb] text-[#203d33]">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold leading-6 text-[#1d332a] sm:text-lg">
                      {title}
                    </h3>
                    <p className="mt-2 text-sm leading-7 text-[#4a5f55]">
                      {body}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            <p className="mx-auto mt-8 max-w-3xl text-center text-sm leading-7 text-[#52665b]">
              Also inside Aletheia: gentle daily wisdom reminders, 11
              languages, and Counsel Circle for sharing decision summaries
              with people you trust.
            </p>
          </div>
        </section>

        <section
          id="trust"
          className="scroll-mt-24 bg-[#203d33] py-16 text-[#f5f3ea] lg:py-20"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#e1c776]">
                  Can you trust it?
                </p>
                <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#fbf8ef] text-balance sm:text-4xl">
                  Built to support discernment — never to replace it.
                </h2>
                <p className="mt-4 text-base leading-8 text-[#d3e0d9]">
                  Aletheia is designed to be honest about what it is: a
                  Scripture-grounded companion for reflection, not a pastor, a
                  counselor, or a source of divine certainty.
                </p>
              </div>

              <div className="space-y-4">
                <div className="rounded-[1.5rem] border border-[#e1c776]/40 bg-white/10 p-5">
                  <div className="flex gap-3">
                    <HeartHandshake
                      size={20}
                      aria-hidden="true"
                      className="mt-1 shrink-0 text-[#e1c776]"
                    />
                    <p className="text-base font-medium leading-7 text-[#fbf8ef]">
                      {TRUST_DISCLAIMER}
                    </p>
                  </div>
                </div>
                <div className="rounded-[1.5rem] border border-[#e1c776]/40 bg-white/10 p-5">
                  <div className="flex gap-3">
                    <LockKeyhole
                      size={20}
                      aria-hidden="true"
                      className="mt-1 shrink-0 text-[#e1c776]"
                    />
                    <p className="text-base font-medium leading-7 text-[#fbf8ef]">
                      {TRUST_PRIVACY}
                    </p>
                  </div>
                </div>
                <ul className="space-y-3 rounded-[1.5rem] border border-white/15 bg-black/10 p-5 text-sm leading-7 text-[#d3e0d9]">
                  <li className="flex gap-3">
                    <Check
                      size={17}
                      aria-hidden="true"
                      className="mt-1 shrink-0 text-[#e1c776]"
                    />
                    <span>
                      <strong className="font-semibold text-[#fbf8ef]">
                        AI is optional and transparent.
                      </strong>{" "}
                      Before content is sent to OpenAI for an AI response,
                      Aletheia asks for explicit permission. You can decline
                      and still use grounded Scripture retrieval.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <Check
                      size={17}
                      aria-hidden="true"
                      className="mt-1 shrink-0 text-[#e1c776]"
                    />
                    <span>
                      <strong className="font-semibold text-[#fbf8ef]">
                        Your data stays yours.
                      </strong>{" "}
                      You can export or delete your account data from inside
                      the app, and we do not use your content for third-party
                      advertising.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <Check
                      size={17}
                      aria-hidden="true"
                      className="mt-1 shrink-0 text-[#e1c776]"
                    />
                    <span>
                      <strong className="font-semibold text-[#fbf8ef]">
                        Clear boundaries.
                      </strong>{" "}
                      Aletheia will not promise outcomes, predict markets,
                      claim divine certainty, or replace qualified financial,
                      legal, tax, medical, or pastoral counsel.
                    </span>
                  </li>
                </ul>
                <p className="text-sm">
                  <Link prefetch={false}
                    href="/privacy"
                    className="font-semibold text-[#fbf8ef] underline decoration-[#e1c776] underline-offset-4 hover:text-[#e1c776]"
                  >
                    Read the privacy policy
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </section>

        <PricingSection onStartFree={onContinueAsGuest} />

        <section
          id="reviews"
          className="scroll-mt-24 py-16 lg:py-20"
          aria-labelledby="reviews-title"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="grid gap-6 lg:grid-cols-2">
              <article className="rounded-[1.75rem] border border-[#d5dfd8] bg-white/85 p-6 shadow-[0_16px_44px_rgba(32,61,51,0.06)] sm:p-8">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
                  Reviews &amp; ratings
                </p>
                <h2
                  id="reviews-title"
                  className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-[#1d332a] sm:text-3xl"
                >
                  {appStoreProof.reviews.length > 0
                    ? "Real reviews, synced from the App Store."
                    : "Real proof, not placeholder testimonials."}
                </h2>
                <div className="mt-6 flex flex-wrap items-center gap-4 rounded-[1.35rem] border border-[#e4d6b0] bg-[#fbf8ef] p-4">
                  {hasAppStoreRating ? (
                    <StarRating rating={appStoreProof.rating} size={20} />
                  ) : null}
                  <div>
                    {hasAppStoreRating ? (
                      <>
                        <p className="text-sm font-semibold text-[#1d332a]">
                          {appStoreProof.rating.toFixed(1)} out of 5 on the App Store
                        </p>
                        <p className="text-sm text-[#52665b]">
                          Based on {ratingCountLabel(appStoreProof.ratingCount)} · synced automatically
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold text-[#1d332a]">
                          No App Store ratings yet
                        </p>
                        <p className="text-sm text-[#52665b]">
                          Be the first to rate Aletheia on the App Store.
                        </p>
                      </>
                    )}
                  </div>
                </div>
                <p className="mt-5 text-sm leading-7 text-[#4a5f55]">
                  {appStoreProof.reviews.length > 0
                    ? "These are the latest written reviews from the App Store, shown with the reviewer's name and rating. They refresh automatically as new reviews arrive."
                    : "Aletheia is new. We would rather show you real ratings and real words than invent testimonials. When written reviews arrive on the App Store, they appear here automatically — unedited and attributed. If Aletheia helps you, an honest App Store review is a real gift."}
                </p>
                <a
                  href={appStoreProof.appStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-[#bbcbc0] bg-white px-4 text-sm font-semibold text-[#203d33] transition hover:bg-[#f7f6f0]"
                >
                  See Aletheia on the App Store
                  <ArrowRight size={15} aria-hidden="true" />
                </a>
              </article>

              <article className="flex flex-col rounded-[1.75rem] border border-[#d5dfd8] bg-white/85 p-6 shadow-[0_16px_44px_rgba(32,61,51,0.06)] sm:flex-row sm:gap-6 sm:p-8">
                <div className="mb-5 w-32 shrink-0 overflow-hidden rounded-[1.35rem] border border-[#d5dfd8] bg-[#e9f0eb] sm:mb-0 sm:w-40">
                  <Image
                    src="/landing/tobi-ojekunle.jpg"
                    alt="Portrait of Tobi Ojekunle, host and founder of Mirror Talk and builder of Aletheia."
                    width={933}
                    height={1400}
                    sizes="(max-width: 640px) 128px, 160px"
                    className="h-auto w-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
                    Why I built Aletheia
                  </p>
                  <h2 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-[#1d332a]">
                    Built by Tobi Ojekunle
                  </h2>
                  <p className="mt-1 text-sm font-medium text-[#52665b]">
                    Host and Founder of Mirror Talk
                  </p>
                  <p className="mt-4 text-sm leading-7 text-[#4a5f55]">
                    The decisions that weigh on us most — money, work, family,
                    the next step — rarely wait for a small-group meeting. I
                    built Aletheia to be a calm place to seek God&rsquo;s will
                    with Scripture, wise counsel, and a record of how you
                    discerned.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
                    <Link prefetch={false}
                      href="/about"
                      className="inline-flex items-center gap-1.5 text-[#203d33] underline decoration-[#9bae9f] underline-offset-4 hover:text-[#12271f]"
                    >
                      Read the founder&rsquo;s story
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                    <a
                      href={FOUNDER_ABOUT_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#52665b] underline decoration-[#b7c7bc] underline-offset-4 hover:text-[#203d33]"
                    >
                      Mirror Talk profile
                    </a>
                  </div>
                </div>
              </article>
            </div>

            {appStoreProof.reviews.length > 0 ? (
              <div className="mt-6">
                <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                  <h3 className="text-lg font-semibold text-[#1d332a]">
                    Recent App Store reviews
                  </h3>
                  <a
                    href={appStoreProof.appStoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-[#203d33] underline decoration-[#9bae9f] underline-offset-4 hover:text-[#12271f]"
                  >
                    Read all on the App Store
                  </a>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  {appStoreProof.reviews.map((review) => (
                    <ReviewCard key={review.id} review={review} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </section>

        <section className="bg-[#f7f6f0] py-14">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-5 px-5 sm:px-8 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
                Comparing options?
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[#1d332a] sm:text-3xl">
                Free install, one-time support, decision tracking, and
                Scripture grounding.
              </h2>
              <p className="mt-2 text-sm leading-7 text-[#4a5f55]">
                See how Aletheia differs from subscription journaling apps and
                read answers to common questions about Christian discernment.
              </p>
            </div>
            <Link prefetch={false}
              href="/christian-discernment-app"
              className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full border border-[#b6c8bc] bg-white px-5 text-sm font-semibold text-[#203d33] transition hover:bg-[#eef2ef]"
            >
              Compare Aletheia
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section
          id="faq"
          className="scroll-mt-24 border-y border-[#d5dfd8] bg-[#f7f6f0] py-16 lg:py-20"
          aria-labelledby="home-faq-title"
        >
          <div className="mx-auto max-w-4xl px-5 sm:px-8">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
                Common questions
              </p>
              <h2
                id="home-faq-title"
                className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#1d332a] text-balance sm:text-4xl"
              >
                Before you begin.
              </h2>
            </div>
            <div className="mt-8 space-y-3">
              {HOME_FAQS.map((item) => (
                <details
                  key={item.question}
                  className="group rounded-[1.35rem] border border-[#d5dfd8] bg-white/85 p-0 open:bg-white"
                >
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-base font-semibold text-[#1d332a] marker:hidden [&::-webkit-details-marker]:hidden sm:text-lg">
                    <span>{item.question}</span>
                    <ChevronDown
                      size={18}
                      aria-hidden="true"
                      className="shrink-0 text-[#52665b] transition group-open:rotate-180"
                    />
                  </summary>
                  <p className="px-5 pb-5 text-sm leading-7 text-[#52665b]">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="py-16 lg:py-20">
          <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#765a17]">
              Start where you are
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.035em] text-[#1d332a] text-balance sm:text-4xl">
              Bring the decision you&rsquo;re carrying.
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-[#4a5f55]">
              Ask one grounded question, pray about it, and take one faithful
              next step. You can begin as a guest — no account required.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={onContinueAsGuest}
                className="inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[#203d33] px-6 text-base font-semibold text-[#f8f5e8] shadow-[0_12px_28px_rgba(32,61,51,0.2)] transition hover:bg-[#2b4c3e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765a17] sm:w-auto"
              >
                Start with your question
                <ArrowRight size={17} aria-hidden="true" />
              </button>
              <a
                href={APP_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-13 w-full items-center justify-center rounded-full border border-[#b6c8bc] bg-white/75 px-6 text-base font-semibold text-[#203d33] transition hover:bg-white sm:w-auto"
              >
                Download on the App Store
              </a>
            </div>
            <p className="mt-4 text-sm text-[#52665b]">{PRICING_ANCHOR}</p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

export default LandingPage;
