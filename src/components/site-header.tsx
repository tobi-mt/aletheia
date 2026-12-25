import Image from "next/image";
import Link from "next/link";
import { NAV_LINKS } from "@/lib/site";

type SiteHeaderProps = {
  onContinueAsGuest?: () => void;
  onOpenApp?: () => void;
};

export function SiteHeader({
  onContinueAsGuest,
  onOpenApp,
}: SiteHeaderProps = {}) {
  return (
    <header className="sticky top-0 z-50 border-b border-[#d5dfd8]/80 bg-[#eef2ef]/92 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link prefetch={false}
          href="/"
          className="flex items-center gap-2.5 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#765a17]"
          aria-label="Aletheia home"
        >
          <Image
            src="/brand/aletheia-app-icon-192.png"
            alt="Aletheia app icon: a stylized letter A with a leaf on a pale green background"
            width={38}
            height={38}
            className="rounded-xl border border-[#cdd9d1] shadow-sm"
            priority
          />
          <span className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-[#203d33]">
            Aletheia
          </span>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-5 text-sm font-medium text-[#395249] md:flex"
        >
          {NAV_LINKS.map((link) => (
            <Link prefetch={false}
              key={link.href}
              href={link.href}
              className="rounded-md px-1 py-1 transition hover:text-[#12271f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#765a17]"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {onOpenApp ? (
            <button
              type="button"
              onClick={onOpenApp}
              className="hidden min-h-11 items-center justify-center rounded-full px-3 text-sm font-semibold text-[#203d33] transition hover:bg-white/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765a17] sm:inline-flex"
            >
              Sign in
            </button>
          ) : (
            <Link prefetch={false}
              href="/?enter=app"
              className="hidden min-h-11 items-center justify-center rounded-full px-3 text-sm font-semibold text-[#203d33] transition hover:bg-white/70 sm:inline-flex"
            >
              Sign in
            </Link>
          )}
          {onContinueAsGuest ? (
            <button
              type="button"
              onClick={onContinueAsGuest}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#203d33] px-4 text-sm font-semibold text-[#f8f5e8] shadow-sm transition hover:bg-[#2b4c3e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#765a17]"
            >
              Start free
            </button>
          ) : (
            <Link prefetch={false}
              href="/?enter=guest"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#203d33] px-4 text-sm font-semibold text-[#f8f5e8] shadow-sm transition hover:bg-[#2b4c3e]"
            >
              Start free
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
