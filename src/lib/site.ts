export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  "https://aletheia.mirrortalkpodcast.com"
).replace(/\/+$/, "");

export const SITE_NAME = "Aletheia";
export const SITE_TITLE =
  "Aletheia: Christian Wisdom App for Decisions, Prayer & Journal";
export const SITE_DESCRIPTION =
  "Scripture-grounded Christian wisdom for money, work, and next-step decisions. Ask a question, journal privately, and track decisions. Free to install.";

export const APP_STORE_URL =
  "https://apps.apple.com/us/app/aletheia-christian-wisdom/id6781547449";
export const APP_STORE_DEVELOPER_URL =
  "https://apps.apple.com/us/developer/oluwatobi-bolaji-ojekunle/id6781547451";
export const MIRROR_TALK_URL = "https://mirrortalkpodcast.com/";
export const FOUNDER_ABOUT_URL = "https://mirrortalkpodcast.com/about/";
export const SUPPORT_EMAIL = "team@mirrortalkpodcast.com";

export const FOUNDER_NAME = "Tobi Ojekunle";
export const FOUNDER_LEGAL_NAME = "Oluwatobi Bolaji Ojekunle";

export const SUPPORT_TIERS = [
  {
    id: "small",
    price: 1.99,
    label: "$1.99",
    note: "A small one-time gift",
  },
  {
    id: "meaningful",
    price: 3.99,
    label: "$3.99",
    note: "A meaningful one-time gift",
  },
  {
    id: "generous",
    price: 8.99,
    label: "$8.99",
    note: "A generous one-time gift",
  },
] as const;

export const PRICING_ANCHOR =
  "Free to install. If it helps, support it once — $1.99 to $8.99, no subscription.";

export const TRUST_DISCLAIMER =
  "Aletheia never replaces your pastor, your small group, or your own discernment.";
export const TRUST_PRIVACY =
  "Your journal is private: we don't sell your data, and nothing you write is used for third-party tracking or advertising.";

export const DEFAULT_OG_IMAGE = {
  url: "/og/aletheia-og.jpg",
  width: 1200,
  height: 630,
  alt: "Aletheia: Scripture-grounded Christian wisdom for money, work, and next-step decisions. Free to install with optional one-time support.",
} as const;

export const HOME_FAQS = [
  {
    question: "Is Aletheia free, or is there a subscription?",
    answer:
      "Aletheia installs free and has no subscription. If it helps you, you can support the mission once with $1.99, $3.99, or $8.99. Support is optional and never changes the counsel you receive or unlocks features.",
  },
  {
    question: "Does Aletheia replace my pastor or small group?",
    answer:
      "No. Aletheia never replaces your pastor, your small group, or your own discernment. It is a Scripture-grounded companion for reflection, not a pastor, counselor, or source of divine certainty, and it does not replace qualified financial, legal, tax, medical, or pastoral care.",
  },
  {
    question: "Is my journal private?",
    answer:
      "Yes. Your journal is private: Aletheia does not sell your data, and nothing you write is used for third-party tracking or advertising. You can export or delete your account data from inside the app. AI features are optional and ask for explicit permission before content is sent to OpenAI.",
  },
  {
    question: "Where can I use Aletheia?",
    answer:
      "You can use Aletheia on the web by continuing without an account, and on iPhone and iPad through the App Store. An Android app is in testing.",
  },
] as const;

export const NAV_LINKS = [
  { label: "How it helps", href: "/#how-it-helps" },
  { label: "Features", href: "/#features" },
  { label: "Pricing", href: "/pricing" },
  { label: "About", href: "/about" },
  { label: "Compare", href: "/christian-discernment-app" },
] as const;

export const FOOTER_LINKS = [
  { label: "How it helps", href: "/#how-it-helps" },
  { label: "Features", href: "/#features" },
  { label: "Pricing", href: "/pricing" },
  { label: "About the founder", href: "/about" },
  { label: "Christian discernment app", href: "/christian-discernment-app" },
  { label: "FAQ", href: "/#faq" },
  { label: "Privacy policy", href: "/privacy" },
] as const;

export const PUBLIC_ROUTES = [
  { path: "/", changeFrequency: "weekly" as const, priority: 1 },
  { path: "/pricing", changeFrequency: "monthly" as const, priority: 0.8 },
  { path: "/about", changeFrequency: "monthly" as const, priority: 0.7 },
  {
    path: "/christian-discernment-app",
    changeFrequency: "monthly" as const,
    priority: 0.8,
  },
  { path: "/privacy", changeFrequency: "yearly" as const, priority: 0.4 },
];
