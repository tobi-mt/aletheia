import { NextResponse } from "next/server";

const IOS_APP_ID = "2DFDVGFXUK.com.tobi.aletheia.app";

// Only invite links open the native app. Auth, password reset, privacy, and API
// URLs must keep opening in the browser where those flows are completed.
const association = {
  applinks: {
    details: [
      {
        appIDs: [IOS_APP_ID],
        components: [
          { "/": "/api/*", exclude: true, comment: "API and OAuth callbacks stay in the browser." },
          { "/": "/reset-password*", exclude: true },
          { "/": "/privacy*", exclude: true },
          { "/": "/internal/*", exclude: true },
          { "/": "/", "?": { counselInvite: "?*" }, comment: "Trusted voice invite." },
          { "/": "/", "?": { challengeInvite: "?*" }, comment: "Shared circle invite." },
          { "/": "/invite/*", comment: "Path-style invite links." },
        ],
      },
    ],
  },
};

export function GET() {
  return new NextResponse(JSON.stringify(association), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
