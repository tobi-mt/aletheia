import { APP_STORE_URL, PRICING_ANCHOR, SUPPORT_TIERS } from "@/lib/site";

type PricingSectionProps = {
  onStartFree?: () => void;
  ctaHref?: string;
  ctaLabel?: string;
  headingLevel?: "h2" | "h3";
};

export function PricingSection({
  onStartFree,
  ctaHref = "/?enter=guest",
  ctaLabel = "Open Aletheia free",
  headingLevel = "h2",
}: PricingSectionProps) {
  const Heading = headingLevel;
  return (
    <section
      id="pricing"
      className="scroll-mt-24 border-y border-[#d5dfd8] bg-[#f8f7f1]"
      aria-labelledby="pricing-title"
    >
      <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#8a6d24]">
            Simple, voluntary support
          </p>
          <Heading
            id="pricing-title"
            className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#1d332a] text-balance sm:text-4xl"
          >
            Aletheia installs free. Support it once if it helps.
          </Heading>
          <p className="mt-4 text-base leading-7 text-[#4a5f55]">
            No subscription. No locked features. Aletheia is free to install
            and use; if it helps you, you can support the mission with a
            one-time gift. Support never changes the counsel you receive.
          </p>
          <p className="mt-4 inline-flex rounded-full border border-[#d7c798] bg-white/70 px-4 py-2 text-sm font-medium text-[#5c4a1e]">
            {PRICING_ANCHOR}
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {SUPPORT_TIERS.map((tier) => (
            <article
              key={tier.id}
              className="flex flex-col rounded-[1.5rem] border border-[#d5dfd8] bg-white/85 p-6 shadow-[0_16px_44px_rgba(32,61,51,0.06)]"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8a6d24]">
                Support Aletheia
              </p>
              <p className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-[#1d332a]">
                {tier.label}
              </p>
              <p className="mt-1 text-sm font-medium text-[#5f7368]">
                one-time · optional
              </p>
              <p className="mt-4 text-sm leading-6 text-[#4a5f55]">
                {tier.note}. No subscription and no locked features — support
                simply helps keep Aletheia free, trustworthy, and available.
              </p>
            </article>
          ))}
        </div>

        <div className="mt-8 rounded-[1.35rem] border border-[#d5dfd8] bg-white/70 p-5 text-sm leading-7 text-[#4a5f55] sm:p-6">
          <p>
            On iPhone and iPad, these three tiers appear as one-time in-app
            purchases inside <strong>Account → Support the mission</strong>.
            Support is voluntary and one-time, with no recurring billing.
            Payment details are handled by the payment provider, not by
            Aletheia.
          </p>
          <p className="mt-2">
            Aletheia installs free. If you are on the web, open the app and
            choose <strong>Account → Support the mission</strong> to see the
            available support options.
          </p>
        </div>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {onStartFree ? (
            <button
              type="button"
              onClick={onStartFree}
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#203d33] px-6 text-sm font-semibold text-[#f8f5e8] shadow-sm transition hover:bg-[#2b4c3e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8a6d24]"
            >
              {ctaLabel}
            </button>
          ) : (
            <a
              href={ctaHref}
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#203d33] px-6 text-sm font-semibold text-[#f8f5e8] shadow-sm transition hover:bg-[#2b4c3e]"
            >
              {ctaLabel}
            </a>
          )}
          <a
            href={APP_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#bbcbc0] bg-white/70 px-6 text-sm font-semibold text-[#203d33] transition hover:bg-white"
          >
            Download on the App Store
          </a>
        </div>
      </div>
    </section>
  );
}
