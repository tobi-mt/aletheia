import {
  FALLBACK_APP_STORE_PROOF,
  type AppStoreProof,
} from "@/lib/app-store-proof";
import {
  APP_STORE_DEVELOPER_URL,
  APP_STORE_URL,
  FOUNDER_ABOUT_URL,
  FOUNDER_LEGAL_NAME,
  FOUNDER_NAME,
  MIRROR_TALK_URL,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  SUPPORT_TIERS,
} from "@/lib/site";

const organizationId = `${SITE_URL}/#organization`;
const websiteId = `${SITE_URL}/#website`;
const productId = `${SITE_URL}/#product`;
const founderId = `${SITE_URL}/about#founder`;

function organizationNode() {
  return {
    "@type": "Organization",
    "@id": organizationId,
    name: SITE_NAME,
    url: SITE_URL,
    description:
      "Aletheia is a free-to-install Christian wisdom app offering Scripture-grounded counsel for money, work, and next-step decisions.",
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/brand/aletheia-app-icon-512.png`,
      width: 512,
      height: 512,
    },
    founder: {
      "@type": "Person",
      "@id": founderId,
      name: FOUNDER_NAME,
      alternateName: FOUNDER_LEGAL_NAME,
      url: `${SITE_URL}/about`,
      jobTitle: "Host and Founder of Mirror Talk; builder of Aletheia",
    },
    sameAs: [
      MIRROR_TALK_URL,
      FOUNDER_ABOUT_URL,
      APP_STORE_DEVELOPER_URL,
      APP_STORE_URL,
    ],
  };
}

function websiteNode() {
  return {
    "@type": "WebSite",
    "@id": websiteId,
    url: SITE_URL,
    name: SITE_NAME,
    description: SITE_DESCRIPTION,
    inLanguage: "en",
    publisher: { "@id": organizationId },
  };
}

function productNode(proof: AppStoreProof = FALLBACK_APP_STORE_PROOF) {
  const hasRating = proof.ratingCount > 0 && proof.rating > 0;
  return {
    "@type": "Product",
    "@id": productId,
    name: "Aletheia: Christian Wisdom",
    description: SITE_DESCRIPTION,
    brand: { "@type": "Brand", name: SITE_NAME },
    manufacturer: { "@id": organizationId },
    category: "Christian wisdom and decision-making app",
    image: [
      `${SITE_URL}/landing/ask.jpg`,
      `${SITE_URL}/landing/decisions.jpg`,
      `${SITE_URL}/landing/journal.jpg`,
    ],
    ...(hasRating
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: proof.rating,
            ratingCount: proof.ratingCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    ...(proof.reviews.length > 0
      ? {
          review: proof.reviews.map((review) => ({
            "@type": "Review",
            author: { "@type": "Person", name: review.author },
            ...(review.updatedAt ? { datePublished: review.updatedAt.slice(0, 10) } : {}),
            name: review.title,
            reviewBody: review.body,
            reviewRating: {
              "@type": "Rating",
              ratingValue: review.rating,
              bestRating: 5,
              worstRating: 1,
            },
          })),
        }
      : {}),
    offers: [
      {
        "@type": "Offer",
        name: "Aletheia — free install",
        description:
          "Aletheia installs free and includes grounded questions, a private journal, decision tracking, and the biblical wisdom library.",
        price: "0.00",
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        url: APP_STORE_URL,
      },
      ...SUPPORT_TIERS.map((tier) => ({
        "@type": "Offer",
        name: `Support Aletheia — ${tier.label} one-time support`,
        description:
          "Optional one-time support for the Aletheia mission. No subscription, no locked features.",
        price: tier.price.toFixed(2),
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        url: APP_STORE_URL,
        category: "One-time support",
      })),
    ],
  };
}

export function siteStructuredData(proof?: AppStoreProof) {
  return {
    "@context": "https://schema.org",
    "@graph": [organizationNode(), websiteNode(), productNode(proof)],
  };
}

export function productStructuredData(proof?: AppStoreProof) {
  return {
    "@context": "https://schema.org",
    "@graph": [organizationNode(), productNode(proof)],
  };
}

export function aboutStructuredData() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      organizationNode(),
      {
        "@type": "Person",
        "@id": founderId,
        name: FOUNDER_NAME,
        alternateName: FOUNDER_LEGAL_NAME,
        jobTitle: "Host and Founder of Mirror Talk; builder of Aletheia",
        description:
          "Tobi Ojekunle is the host and founder of Mirror Talk and the builder of Aletheia, a Scripture-grounded Christian wisdom app for decisions about money, work, and next steps.",
        url: `${SITE_URL}/about`,
        image: `${SITE_URL}/landing/tobi-ojekunle.jpg`,
        worksFor: [
          {
            "@type": "Organization",
            name: "Mirror Talk",
            url: MIRROR_TALK_URL,
          },
          { "@id": organizationId },
        ],
        sameAs: [FOUNDER_ABOUT_URL, MIRROR_TALK_URL, APP_STORE_DEVELOPER_URL],
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: SITE_URL,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "About",
            item: `${SITE_URL}/about`,
          },
        ],
      },
    ],
  };
}

export function faqStructuredData(
  faqs: ReadonlyArray<{ question: string; answer: string }>
) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function breadcrumbStructuredData(
  items: ReadonlyArray<{ name: string; path: string }>
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.path === "/" ? SITE_URL : `${SITE_URL}${item.path}`,
    })),
  };
}
