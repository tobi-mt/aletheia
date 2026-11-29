import { NextResponse } from "next/server";

// Google Play App Signing certificate (deployment_cert.der). Used when the
// environment does not provide fingerprints so App Links verification never
// silently degrades to an empty list.
const PLAY_APP_SIGNING_SHA256 = "CA:17:77:8F:CD:8D:87:4F:92:67:67:B0:3A:04:F5:FA:F5:D8:C9:EE:6E:ED:A8:1A:66:2C:CC:9D:10:08:4A:B9";

function parseFingerprints() {
  const raw =
    process.env.ANDROID_APP_LINK_SHA256_FINGERPRINTS ||
    process.env.NEXT_PUBLIC_ANDROID_APP_LINK_SHA256_FINGERPRINTS ||
    "";

  const configured = raw
    .split(",")
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);

  return Array.from(new Set([PLAY_APP_SIGNING_SHA256, ...configured]));
}

export function GET() {
  return new NextResponse(
    JSON.stringify([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.tobi.aletheia.app",
          sha256_cert_fingerprints: parseFingerprints(),
        },
      },
    ]),
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600",
      },
    }
  );
}
