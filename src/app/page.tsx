import type { Metadata } from "next";
import HomeClientShell from "@/components/home-client-shell";
import { JsonLd } from "@/components/json-ld";
import { getAppStoreProof } from "@/lib/app-store-proof";
import { SITE_DESCRIPTION, SITE_TITLE } from "@/lib/site";
import { siteStructuredData } from "@/lib/structured-data";

// Refresh App Store rating and written reviews every six hours.
export const revalidate = 21600;

export const metadata: Metadata = {
  title: {
    absolute: SITE_TITLE,
  },
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
};

export default async function Home() {
  const appStoreProof = await getAppStoreProof();
  return (
    <>
      <JsonLd data={siteStructuredData(appStoreProof)} />
      <HomeClientShell appStoreProof={appStoreProof} />
    </>
  );
}
