import assert from "node:assert/strict";
import { access, readFile, stat } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { SPLASH_COPY, SPLASH_LANGUAGES } from "../src/lib/splash-copy.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");
const exists = (relativePath) =>
  access(path.join(root, relativePath)).then(
    () => true,
    () => false
  );

test("the site ships a server-rendered landing layer above the app gate", async () => {
  const shell = await read("src/components/home-client-shell.tsx");
  const landing = await read("src/components/landing-page.tsx");
  const home = await read("src/app/page.tsx");

  assert.match(home, /<HomeClientShell appStoreProof=\{appStoreProof\} \/>/);
  assert.match(home, /export const revalidate = 21600;/);
  assert.match(home, /const appStoreProof = await getAppStoreProof\(\);/);
  assert.match(home, /<JsonLd data=\{siteStructuredData\(appStoreProof\)\} \/>/);
  assert.match(shell, /import \{ LandingPage \} from "@\/components\/landing-page"/);
  assert.match(shell, /entryMode === "landing" \? \(/);
  assert.match(shell, /<LandingPage[\s\S]{0,160}appStoreProof=\{appStoreProof\}[\s\S]{0,160}onContinueAsGuest=\{enterAsGuest\}[\s\S]{0,80}onOpenApp=\{enterApp\}/);
  assert.match(shell, /NEXT_PUBLIC_NATIVE_WEB_BUNDLE === "1" \|\| Capacitor\.isNativePlatform\(\)/);
  assert.match(shell, /function applyGuestEntry\(\)[\s\S]{0,500}ONBOARDING_PROGRESS_STORAGE_KEY, "guest"[\s\S]{0,220}FIRST_RUN_GATE_COMPLETE_STORAGE_KEY, "yes"/);
  assert.match(shell, /APP_ENTRY_SESSION_KEY = "aletheia_app_entry"/);
  assert.match(shell, /function markAppEntrySession\(\)[\s\S]{0,260}sessionStorage\.setItem\(APP_ENTRY_SESSION_KEY, "1"\)/);
  assert.match(shell, /sessionStorage\.getItem\(APP_ENTRY_SESSION_KEY\) === "1"/);
  assert.match(shell, /window\.addEventListener\(ENTRY_MODE_CHANGE_EVENT, callback\)/);
  assert.match(landing, /data-site-landing/);
  assert.match(landing, /<h1[^>]*>[\s\S]{0,180}Aletheia: Scripture-grounded counsel for your money, work, and\s+next-step decisions\./);
});

test("the landing page names the audience, category, and discernment vocabulary", async () => {
  const landing = await read("src/components/landing-page.tsx");

  assert.match(landing, /Christian wisdom app · Scripture-grounded counsel/);
  assert.match(landing, /For Christians seeking God&rsquo;s will/);
  assert.match(landing, /small-group meetings/);
  assert.match(landing, /pray about it/);
  assert.match(landing, /discern your next\s+step with Scripture and wise counsel/);
  assert.match(landing, /seek God&rsquo;s will/);
});

test("pricing, the support tiers, and the no-subscription promise are visible", async () => {
  const landing = await read("src/components/landing-page.tsx");
  const pricing = await read("src/components/pricing-section.tsx");
  const pricingPage = await read("src/app/pricing/page.tsx");
  const site = await read("src/lib/site.ts");

  for (const price of ["$1.99", "$3.99", "$8.99"]) {
    assert.match(site, new RegExp(price.replace("$", "\\$")));
  }
  assert.match(site, /Free to install\. If it helps, support it once — \$1\.99 to \$8\.99, no subscription\./);
  assert.match(landing, /<PricingSection onStartFree=\{onContinueAsGuest\} \/>/);
  assert.match(pricing, /id="pricing"/);
  assert.match(pricing, /Aletheia installs free\. Support it once if it helps\./);
  assert.match(pricing, /No subscription\. No locked features\./);
  assert.match(pricing, /Support Aletheia/);
  assert.match(pricing, /one-time · optional/);
  assert.match(pricing, /Account → Support the mission/);
  assert.match(pricingPage, /No subscription\. No locked counsel\./);
  assert.match(pricingPage, /SUPPORT_TIERS/);
  assert.match(pricingPage, /export const revalidate = 21600;/);
  assert.match(pricingPage, /const appStoreProof = await getAppStoreProof\(\);/);
  assert.match(pricingPage, /<JsonLd data=\{productStructuredData\(appStoreProof\)\} \/>/);
});

test("visible privacy and discernment boundaries are on the landing page and gate", async () => {
  const landing = await read("src/components/landing-page.tsx");
  const site = await read("src/lib/site.ts");
  const app = await read("src/components/aletheia-app.tsx");
  const gate = app.slice(
    app.indexOf("function WelcomeGateScreen"),
    app.indexOf("function WelcomeAuthModal")
  );

  assert.match(site, /Aletheia never replaces your pastor, your small group, or your own discernment\./);
  assert.match(site, /Your journal is private: we don't sell your data, and nothing you write is used for third-party tracking or advertising\./);
  assert.match(landing, /TRUST_DISCLAIMER/);
  assert.match(landing, /TRUST_PRIVACY/);
  assert.match(landing, /AI is optional and transparent/);
  assert.match(landing, /explicit permission/);
  assert.match(gate, /labels\.welcomeGatePrivacy/);
  assert.match(gate, /labels\.welcomeGatePricing/);
});

test("splash copy matches every locale without bundling full translations into the landing page", async () => {
  const shell = await read("src/components/home-client-shell.tsx");

  assert.doesNotMatch(shell, /@\/lib\/translations/);
  assert.match(shell, /from "@\/lib\/splash-copy"/);

  for (const code of SPLASH_LANGUAGES) {
    const locale = JSON.parse(await read(`src/locales/${code}.json`));
    assert.deepEqual(SPLASH_COPY[code].startupRecovery, locale.startupRecovery, `${code} startup recovery`);
    assert.equal(SPLASH_COPY[code].appTagline, locale.labels.appTagline, `${code} tagline`);
    assert.equal(SPLASH_COPY[code].loading, locale.labels.loading, `${code} loading label`);
  }
});

test("first-time service worker install does not reload a visitor out of the app entry", async () => {
  const app = await read("src/components/aletheia-app.tsx");
  const updateBlock = app.slice(
    app.indexOf("async function resetStaleBuildState()"),
    app.indexOf('navigator.serviceWorker.removeEventListener("controllerchange"')
  );

  assert.match(updateBlock, /let controllerRefreshArmed = Boolean\(navigator\.serviceWorker\.controller\)/);
  assert.match(updateBlock, /if \(!controllerRefreshArmed\) \{[\s\S]{0,320}controllerRefreshArmed = true;[\s\S]{0,80}return;/);
  assert.ok(
    updateBlock.indexOf("if (!controllerRefreshArmed)") <
      updateBlock.indexOf("trackClientEvent(\"app_update_overlay_shown\""),
    "The first-install guard must run before the update overlay and reload path"
  );
});

test("the mobile gate leads with the guest path and tucks account options behind a disclosure", async () => {
  const app = await read("src/components/aletheia-app.tsx");
  const gate = app.slice(
    app.indexOf("function WelcomeGateScreen"),
    app.indexOf("function WelcomeAuthModal")
  );

  assert.match(gate, /const showGuestPrimary = !signedOutName && !inviteContextActive/);
  assert.match(gate, /onClick=\{onContinueWithoutAccount\}[\s\S]{0,600}labels\.continueWithoutAccount/);
  assert.match(gate, /aria-expanded=\{authOptionsOpen\}/);
  assert.match(gate, /aria-controls="welcome-gate-auth-options"/);
  assert.match(gate, /setAuthOptionsOpen\(\(current\) => !current\)/);
  assert.match(gate, /const showAuthOptions = authOptionsOpen \|\| Boolean\(signedOutName\) \|\| inviteContextActive/);
  assert.ok(
    gate.indexOf("{ts(\"labels.continueWithoutAccount\")}") <
      gate.indexOf("{ts(\"labels.welcomeGateAccountToggle\")}"),
    "Guest action must appear before the account-options disclosure"
  );
  assert.doesNotMatch(gate, /welcomeGateBenefitThree/);
  assert.deepEqual(
    [...gate.matchAll(/alt="([^"]*)"/g)].map((match) => match[1]),
    ["Aletheia app icon: a stylized letter A with a leaf on a pale green background"]
  );
});

test("gate growth copy is translated in every supported locale", async () => {
  const localeCodes = ["ar", "de", "en", "es", "fr", "ha", "hi", "ig", "pt", "tl", "yo"];
  const english = JSON.parse(await read("src/locales/en.json"));

  assert.equal(english.labels.welcomeGateAccountToggle, "Sign in or create account");
  assert.match(english.labels.welcomeGatePricing, /\$1\.99 to \$8\.99, no subscription\./);
  assert.match(english.labels.welcomeGatePrivacy, /journal is private/);

  for (const code of localeCodes) {
    const locale = JSON.parse(await read(`src/locales/${code}.json`));
    for (const key of ["welcomeGateAccountToggle", "welcomeGatePricing", "welcomeGatePrivacy"]) {
      assert.equal(typeof locale.labels[key], "string", `${code}.labels.${key}`);
      assert.ok(locale.labels[key].trim().length > 0, `${code}.labels.${key}`);
    }
    if (code !== "en") {
      assert.notEqual(
        locale.labels.welcomeGateAccountToggle,
        english.labels.welcomeGateAccountToggle,
        `${code}: gate account toggle is still English`
      );
    }
  }
});

test("metadata includes title, description, canonical, and social tags", async () => {
  const layout = await read("src/app/layout.tsx");
  const home = await read("src/app/page.tsx");
  const site = await read("src/lib/site.ts");

  assert.match(site, /Aletheia: Christian Wisdom App for Decisions, Prayer & Journal/);
  assert.match(site, /Scripture-grounded Christian wisdom for money, work, and next-step decisions\./);
  assert.match(layout, /metadataBase: new URL\(SITE_URL\)/);
  assert.match(layout, /title:\s*\{\s*default: SITE_TITLE,\s*template:/);
  assert.match(layout, /description: SITE_DESCRIPTION/);
  assert.match(layout, /openGraph:[\s\S]{0,500}description: SITE_DESCRIPTION/);
  assert.match(layout, /twitter:[\s\S]{0,400}description: SITE_DESCRIPTION/);
  assert.match(layout, /robots:[\s\S]{0,200}index: true[\s\S]{0,80}follow: true/);
  assert.match(home, /title:\s*\{\s*absolute: SITE_TITLE,?\s*\}/);
  assert.match(home, /alternates:\s*\{\s*canonical: "\/",?\s*\}/);

  for (const [file, canonical] of [
    ["src/app/about/page.tsx", "/about"],
    ["src/app/pricing/page.tsx", "/pricing"],
    ["src/app/christian-discernment-app/page.tsx", "/christian-discernment-app"],
    ["src/app/privacy/page.tsx", "/privacy"],
  ]) {
    const source = await read(file);
    assert.match(source, new RegExp(`canonical: "${canonical.replace("/", "\\/")}"`), `${file} canonical`);
    assert.match(source, /description[,:]/, `${file} description`);
  }
});

test("all product imagery has descriptive alt text and exists locally", async () => {
  const pages = [
    "src/components/landing-page.tsx",
    "src/app/about/page.tsx",
  ];

  for (const file of pages) {
    const source = await read(file);
    assert.doesNotMatch(source, /alt=""/, `${file} has an empty alt attribute`);
    for (const match of source.matchAll(/alt="([^"]+)"/g)) {
      assert.ok(match[1].trim().length > 20, `${file} has non-descriptive alt text: ${match[1]}`);
    }
  }

  for (const asset of [
    "public/landing/ask.jpg",
    "public/landing/decisions.jpg",
    "public/landing/journal.jpg",
    "public/landing/tobi-ojekunle.jpg",
  ]) {
    assert.ok(await exists(asset), `${asset} is missing`);
    assert.ok((await stat(path.join(root, asset))).size > 20_000, `${asset} looks empty`);
  }
});

test("robots, sitemap, and llms.txt expose every public page to search and AI crawlers", async () => {
  const robots = await read("src/app/robots.ts");
  const sitemap = await read("src/app/sitemap.ts");
  const site = await read("src/lib/site.ts");
  const llms = await read("public/llms.txt");

  for (const agent of ["GPTBot", "ClaudeBot", "PerplexityBot", "OAI-SearchBot"]) {
    assert.match(robots, new RegExp(`"${agent}"`), `robots.txt allows ${agent}`);
  }
  assert.match(robots, /allow: "\/"/);
  assert.match(robots, /sitemap: `\$\{SITE_URL\}\/sitemap\.xml`/);
  assert.match(sitemap, /PUBLIC_ROUTES\.map/);
  for (const route of ["/pricing", "/about", "/christian-discernment-app", "/privacy"]) {
    assert.match(site, new RegExp(`path: "${route.replace("/", "\\/")}"`), `sitemap route ${route}`);
  }
  assert.match(llms, /^# Aletheia: Christian Wisdom/m);
  assert.match(llms, /\$1\.99, \$3\.99, or \$8\.99 USD/);
  assert.match(llms, /no subscription/i);
  assert.match(llms, /never replaces your pastor/);
  assert.match(llms, /journal is private/);
  assert.match(llms, /https:\/\/aletheia\.mirrortalkpodcast\.com\/sitemap\.xml/);
});

test("structured data describes the organization, product offers, founder, and FAQ", async () => {
  const structured = await read("src/lib/structured-data.ts");
  const home = await read("src/app/page.tsx");
  const about = await read("src/app/about/page.tsx");
  const compare = await read("src/app/christian-discernment-app/page.tsx");
  const pricing = await read("src/app/pricing/page.tsx");

  assert.match(structured, /"@type": "Organization"/);
  assert.match(structured, /"@type": "Product"/);
  assert.match(structured, /"@type": "WebSite"/);
  assert.match(structured, /"@type": "FAQPage"/);
  assert.match(structured, /"@type": "Person"/);
  assert.match(structured, /SUPPORT_TIERS\.map/);
  assert.match(structured, /priceCurrency: "USD"/);
  assert.match(structured, /FOUNDER_ABOUT_URL/);
  assert.match(structured, /proof: AppStoreProof = FALLBACK_APP_STORE_PROOF/);
  assert.match(structured, /aggregateRating:[\s\S]{0,220}ratingValue: proof\.rating,[\s\S]{0,80}ratingCount: proof\.ratingCount/);
  assert.match(structured, /review: proof\.reviews\.map/);
  assert.match(structured, /reviewRating:[\s\S]{0,100}ratingValue: review\.rating/);
  assert.match(home, /<JsonLd data=\{siteStructuredData\(appStoreProof\)\} \/>/);
  assert.match(about, /<JsonLd data=\{aboutStructuredData\(\)\} \/>/);
  assert.match(pricing, /<JsonLd data=\{productStructuredData\(appStoreProof\)\} \/>/);
  assert.match(compare, /faqStructuredData\(faqs\)/);
  assert.match(compare, /breadcrumbStructuredData/);
  assert.match(compare, /<table/);
  assert.match(compare, /<details/);
});

test("social cards, description lengths, alternates, and FAQ schema are complete", async () => {
  const layout = await read("src/app/layout.tsx");
  const site = await read("src/lib/site.ts");
  const pageFiles = [
    "src/app/about/page.tsx",
    "src/app/pricing/page.tsx",
    "src/app/christian-discernment-app/page.tsx",
    "src/app/privacy/page.tsx",
  ];

  assert.match(site, /url: "\/og\/aletheia-og\.jpg"/);
  assert.match(site, /width: 1200/);
  assert.match(site, /height: 630/);
  assert.ok(await exists("public/og/aletheia-og.jpg"), "OG image is missing");
  assert.ok((await stat(path.join(root, "public/og/aletheia-og.jpg"))).size > 30_000);
  assert.match(layout, /images: \[DEFAULT_OG_IMAGE\]/);
  assert.match(layout, /twitter:[\s\S]{0,300}DEFAULT_OG_IMAGE\.url/);
  assert.match(layout, /rel="alternate"[\s\S]{0,120}href="\/llms\.txt"/);

  for (const file of pageFiles) {
    const source = await read(file);
    assert.match(source, /DEFAULT_OG_IMAGE/, `${file} social image`);
    assert.match(source, /images: \[DEFAULT_OG_IMAGE\]/, `${file} meta image`);
  }

  const siteDescription = site.match(/export const SITE_DESCRIPTION =\s*\n\s*"([^"]+)"/)?.[1];
  assert.ok(siteDescription && siteDescription.length <= 160, "Home description length");
  for (const file of ["src/app/about/page.tsx", "src/app/christian-discernment-app/page.tsx"]) {
    const source = await read(file);
    const description = source.match(/const description =\s*\n\s*"([^"]+)"/)?.[1];
    assert.ok(description && description.length <= 160, `${file} description length`);
  }

  const pricing = await read("src/app/pricing/page.tsx");
  assert.match(pricing, /<JsonLd data=\{faqStructuredData\(pricingFaqs\)\} \/>/);
  assert.match(pricing, /breadcrumbStructuredData\(\[[\s\S]{0,160}Pricing/);

  const home = await read("src/app/page.tsx");
  const landing = await read("src/components/landing-page.tsx");
  assert.match(home, /<JsonLd data=\{faqStructuredData\(HOME_FAQS\)\} \/>/);
  assert.match(landing, /id="faq"/);
  assert.match(landing, /HOME_FAQS\.map/);
  assert.match(landing, /<details/);
});

test("about, rating proof, and founder story stay honest and sync automatically", async () => {
  const landing = await read("src/components/landing-page.tsx");
  const about = await read("src/app/about/page.tsx");

  assert.match(landing, /appStoreProof = FALLBACK_APP_STORE_PROOF/);
  assert.match(landing, /appStoreProof\.rating\.toFixed\(1\)/);
  assert.match(landing, /ratingCountLabel\(appStoreProof\.ratingCount\)/);
  assert.match(landing, /synced automatically/);
  assert.match(landing, /Real proof, not placeholder testimonials/);
  assert.match(landing, /appear here automatically — unedited and attributed/);
  assert.match(landing, /Recent App Store reviews/);
  assert.match(landing, /appStoreProof\.reviews\.map/);
  assert.match(landing, /<ReviewCard key=\{review\.id\} review=\{review\} \/>/);
  assert.match(landing, /appStoreProof\.appStoreUrl/);
  assert.doesNotMatch(landing, /5\.0 out of 5 on the App Store/);
  assert.doesNotMatch(landing, /Based on 1 App Store rating/);
  assert.match(landing, /Built by Tobi Ojekunle/);
  assert.match(landing, /\/landing\/tobi-ojekunle\.jpg/);
  assert.match(about, /Built by Tobi Ojekunle/);
  assert.match(about, /Why I built Aletheia/);
  assert.match(about, /Mirror Talk profile/);
  assert.match(about, /App Store developer page/);
  assert.match(about, /FOUNDER_ABOUT_URL/);
});

test("comparison page covers discernment, pricing, privacy, and decision tracking", async () => {
  const compare = await read("src/app/christian-discernment-app/page.tsx");

  assert.match(compare, /A Christian discernment app for the decisions/);
  assert.match(compare, /Free install, one-time support, decision tracking, and Scripture\s+grounding\./);
  assert.match(compare, /Typical subscription journaling app/);
  assert.match(compare, /What does it mean to seek God&rsquo;s will for a decision\?/);
  assert.match(compare, /Is Aletheia free, or is there a subscription\?/);
  assert.match(compare, /Does Aletheia replace my pastor or small group\?/);
  assert.match(compare, /Is my journal private\?/);
  assert.match(compare, /General category comparison, not a claim about any specific app/);
});
