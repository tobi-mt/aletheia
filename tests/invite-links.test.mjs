import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { X509Certificate } from "node:crypto";
import { GET as appleAssociation } from "../src/app/.well-known/apple-app-site-association/route.ts";
import { GET as androidAssociation } from "../src/app/.well-known/assetlinks.json/route.ts";
import manifest from "../src/app/manifest.ts";
import { parseInviteLink, inviteWebUrl, inviteAppSchemeUrl, androidInviteIntentUrl, detectInviteHandoffPlatform, inviteOpenInAppHref } from "../src/lib/invite-links.ts";

const token = "0123456789abcdef_ABC";
test("web links remain compatible with existing native releases and pasted share text", () => {
  for (const kind of ["counsel", "challenge"]) {
    const url = inviteWebUrl(kind, token, "https://aletheia.example/");
    assert.deepEqual(parseInviteLink(url), { kind, token });
    assert.deepEqual(parseInviteLink(`Join me: ${url}.`), { kind, token });
    assert.deepEqual(parseInviteLink(inviteAppSchemeUrl(kind, token)), { kind, token });
    assert.equal(parseInviteLink(url, { kind: kind === "counsel" ? "challenge" : "counsel" }), null);
  }
});
test("path and relative invite variants work without throwing on malformed input", () => {
  assert.deepEqual(parseInviteLink(`/invite/circle/${token}`), { kind: "challenge", token });
  assert.deepEqual(parseInviteLink(`com.tobi.aletheia.app://invite/counsel/${token}`), { kind: "counsel", token });
  for (const value of [null, "", "/?counselInvite=short", "/invite/counsel/%ZZ", `javascript:?counselInvite=${token}`, `com.tobi.aletheia.app://other?counselInvite=${token}`, "/?counselInvite=%3Cscript%3E"]) {
    assert.equal(parseInviteLink(value), null);
  }
});
test("Android intent has the package and encoded browser fallback without exposing an arbitrary intent", () => {
  const fallback = inviteWebUrl("counsel", token, "https://aletheia.example");
  const intent = androidInviteIntentUrl("counsel", token, fallback);
  assert.match(intent, /^intent:\/\/invite\?counselInvite=/);
  assert.ok(intent.includes(";package=com.tobi.aletheia.app;"));
  assert.ok(intent.endsWith(`S.browser_fallback_url=${encodeURIComponent(fallback)};end`));
  assert.equal(inviteOpenInAppHref("installed-pwa", "counsel", token, fallback), null);
});
test("platform detection prioritizes native and installed PWAs, including iPad desktop user agents", () => {
  const environment = { native: false, standalone: false, userAgent: "iPhone" };
  assert.equal(detectInviteHandoffPlatform(environment), "ios");
  assert.equal(detectInviteHandoffPlatform({ ...environment, native: true }), "native");
  assert.equal(detectInviteHandoffPlatform({ ...environment, standalone: true }), "installed-pwa");
  assert.equal(detectInviteHandoffPlatform({ ...environment, userAgent: "Macintosh", maxTouchPoints: 5 }), "ios");
  assert.equal(detectInviteHandoffPlatform({ ...environment, userAgent: "Android" }), "android");
});
test("association responses claim invitations and Android trusts the actual Play signing certificate", async () => {
  const apple = await appleAssociation().json();
  const rules = apple.applinks.details[0].components;
  assert.ok(rules.some((rule) => rule["/"] === "/" && rule["?"]?.counselInvite));
  assert.ok(rules.some((rule) => rule["/"] === "/" && rule["?"]?.challengeInvite));
  assert.ok(rules.some((rule) => rule["/"] === "/reset-password*" && rule.exclude));
  const android = await androidAssociation().json();
  const cert = new X509Certificate(await readFile(new URL("../deployment_cert.der", import.meta.url)));
  assert.ok(android[0].target.sha256_cert_fingerprints.includes(cert.fingerprint256));
  assert.equal(manifest().id, "/");
  assert.deepEqual(manifest().launch_handler.client_mode, ["focus-existing", "auto"]);
});
