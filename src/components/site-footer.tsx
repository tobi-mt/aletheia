import Image from "next/image";
import Link from "next/link";
import {
  APP_STORE_URL,
  FOOTER_LINKS,
  SUPPORT_EMAIL,
  SUPPORT_TIERS,
} from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-[#d5dfd8] bg-[#e7ede8]">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <div className="flex items-center gap-3">
            <Image
              src="/brand/aletheia-app-icon-192.png"
              alt="Aletheia app icon: a stylized letter A with a leaf on a pale green background"
              width={44}
              height={44}
              className="rounded-xl border border-[#c8d5cc] shadow-sm"
            />
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#203d33]">
                Aletheia
              </p>
              <p className="text-sm text-[#52675d]">
                Scripture-grounded counsel for your next step.
              </p>
            </div>
          </div>
          <p className="mt-5 max-w-xl text-sm leading-7 text-[#4a5f55]">
            Aletheia is a Christian wisdom app for decisions about money,
            work, and next steps. It offers Scripture-grounded reflection and
            does not replace your pastor, your small group, your own
            discernment, or qualified professional care.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-[#203d33]">
            <a
              href={APP_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-[#9bae9f] underline-offset-4 hover:text-[#12271f]"
            >
              Download on the App Store
            </a>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="underline decoration-[#9bae9f] underline-offset-4 hover:text-[#12271f]"
            >
              {SUPPORT_EMAIL}
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8 text-sm">
          <div>
            <p className="font-semibold text-[#203d33]">Explore</p>
            <ul className="mt-3 space-y-2.5 text-[#4a5f55]">
              {FOOTER_LINKS.map((link) => (
                <li key={link.href}>
                  <Link prefetch={false}
                    href={link.href}
                    className="hover:text-[#12271f] hover:underline hover:underline-offset-4"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-semibold text-[#203d33]">Support is optional</p>
            <p className="mt-3 leading-6 text-[#4a5f55]">
              Aletheia installs free. If it helps, you can support the mission
              once with {SUPPORT_TIERS.map((tier) => tier.label).join(", ")} —
              no subscription.
            </p>
          </div>
        </div>
      </div>
      <div className="border-t border-[#d5dfd8]">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-5 text-xs text-[#52665b] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© 2026 Aletheia · Built by Tobi Ojekunle</p>
          <p>Private by default · No data selling · No third-party ads</p>
        </div>
      </div>
    </footer>
  );
}
