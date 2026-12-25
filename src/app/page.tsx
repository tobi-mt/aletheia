import type { Metadata } from "next";
import HomeClientShell from "@/components/home-client-shell";
import { JsonLd } from "@/components/json-ld";
import { SITE_DESCRIPTION, SITE_TITLE } from "@/lib/site";
import { siteStructuredData } from "@/lib/structured-data";

export const metadata: Metadata = {
  title: {
    absolute: SITE_TITLE,
  },
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
};

export default function Home() {
  return (
    <>
      <JsonLd data={siteStructuredData()} />
      <HomeClientShell />
    </>
  );
}
