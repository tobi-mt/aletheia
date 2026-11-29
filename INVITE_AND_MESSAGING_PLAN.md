# Invite acceptance and private messaging implementation plan

## Findings

The reported behavior has two different causes: operating-system routing and
application workflow. A browser redirect alone cannot fix installed-app routing.

| Area | Root cause | Change |
| --- | --- | --- |
| iOS native | Associated Domains entitlement was absent; the server association claimed every path | Add the production domain entitlement and query-aware Universal Link rules for both invite types |
| Android native | App Links claimed the entire domain, including browser-only workflows | Claim the home route and invite paths only; retain the verified Play App Signing certificate alongside configured certificates |
| Installed PWA | External link capture is platform-dependent, not an application redirect API | Stable manifest identity, supported launch handler, and in-place launch-queue processing |
| iPhone Home Screen PWA | iOS does not route external links directly into a Home Screen web app | Explain the limitation; accept in the browser with the same account, reopen to sync, or copy/paste the invite inside the app |
| Browser acceptance | Finishing acceptance dismissed the handoff controls | Retain the accepted handoff on mobile browsers; native/PWA/desktop keep their existing destination flow |
| Message latency | Repeated schema ALTER statements take exclusive database locks | Memoize schema initialization per server instance; retry initialization after failure |
| Message confirmation | Push fan-out blocked comment responses | Confirm database persistence first; run notification work through Next.js `after` |
| Thread freshness | Comments were snapshots without polling or optimistic updates | Shared thread component, immediate outgoing bubble, visible-thread polling, and parent-state reconciliation |
| Retry reliability | An uncertain response could create duplicate messages | Client-generated IDs with a database unique index scoped to contact, decision and sender |

The original query-link format is intentionally retained. Previously distributed
native clients understand `counselInvite` and `challengeInvite`; switching new
links to a path-only format would strand those clients. Path forms are accepted
by the new parser, not emitted by the link builders.

## Intended journeys

### Installed native app

1. A trusted-voice or shared-circle link is tapped in Mail, Messages or a browser.
2. Verified Universal/App Links route to the installed native application.
3. Existing native launch listeners retain the token through authentication.
4. The recipient previews and explicitly accepts the invitation.
5. Native acceptance retains the existing counsel or formation destination.

If the OS, an embedded browser, or a user preference keeps the link in the
browser, the invite surface offers a deliberate **Open in Aletheia app** action.
Android uses an intent with a browser fallback. iOS uses the registered app
scheme; without the native app, Safari may show its standard cannot-open prompt.
There is deliberately no timed automatic app-store redirect or forced launch.

### Installed PWA

Where supported and permitted by the user's browser link-opening preferences,
the launch handler focuses the existing app and dispatches the invite without a
reload. Unsupported browsers retain normal web navigation.

On iOS, users cannot be promised automatic routing into the Home Screen PWA.
The handoff explains this honestly and supports:

- accepting in the browser while signed in with the **same account**, then
  reopening the PWA;
- copying the full invite link and choosing **Paste invite link** in the app's
  Counsel circle (the parser supports trusted-voice and shared-circle invites);
- a manual paste prompt when clipboard access is unavailable.

Counsel refreshes on visible/focus/native resume, coalescing duplicate events
within one second and preventing overlapping requests. Returning from browser
acceptance does not wait through a long throttle window. Unconfirmed local
messages survive workspace refreshes. Circle refresh retains the existing
formation flow.

### Private counsel messages

1. Submit clears the composer and shows an outgoing **Sending** bubble immediately.
2. The composer remains usable while a previous send is pending.
3. The server validates authorization and content, persists once, and confirms
   **Sent** without waiting for push delivery.
4. A recipient fetching the message through their workspace or thread records
   **Delivered**. Push-service acceptance alone never creates this receipt.
5. Opening the visible thread records **Read** for incoming messages in the
   fetched window. It means the conversation was opened, not proof that a person
   understood every word.
6. A failed or uncertain send shows **Not confirmed** and **Retry**. Retry uses
   the original client ID, so an accepted-but-lost response does not duplicate
   the message.
7. Both parties refresh the open thread every four seconds; hidden threads stop
   fetching. Requests do not overlap, and closing the view aborts its fetch.

Clock/single-check/double-check icons have visible localized status text and
accessible labels. Read status is not communicated by color alone.

Pending/failed outgoing messages are retained in account-scoped workspace state
when the thread is closed and reopened during the session. They are **not** a
durable offline outbox: a full reload or account sign-out can discard an
unconfirmed local message. No automatic background retries are made.

## Backend and privacy rules

- Comment additions are additive: client ID, sender ID, delivery timestamp and
  read timestamp. Old clients can still send without a client ID.
- Idempotency lookups are scoped to the sender and decision, not merely the
  invitation/contact. Concurrent inserts return the winner only on a database
  unique violation; other failures are rethrown.
- Thread access requires the owner or an accepted recipient with summary-view
  permission and an existing shared decision. Unauthorized access returns 404.
- The token comment route also requires an acceptance belonging to the signed-in
  user; a contact's overall accepted status is not enough.
- Receipts are updated only for incoming messages in the fetched payload/window,
  never for every unseen historical comment.
- The thread returns the newest 200 comments, displayed oldest-to-newest.
  History pagination remains a future enhancement.
- Timestamps are monotonic. Stale polls/send confirmations cannot erase a known
  delivery/read receipt.
- These are aggregate thread receipts. If a contact has multiple accepted
  recipients, delivery/read means at least one other participant received/opened
  the message, not that all participants did.
- New rows have explicit sender identity. Legacy rows retain the existing
  owner-versus-recipient acceptance convention.
- Public invitation previews have not gained private receipt or sender fields.
- Schema and notification failures remain observable; notification failure does
  not falsely turn a persisted message into a failed send.

## Rollout sequence

1. **Database staging:** run `npm run db:migrate:counsel-message-receipts` against
   a staging database. The additive migration is safe to repeat and skips a table
   not yet created on a fresh database. Application initialization supplies the
   same columns/indexes. Production startup also includes the migration.
2. **Web deployment:** deploy association endpoints, parser, handoff, receipts
   routes, translations and client together. Deploy to the actual HTTPS origin
   without redirects/auth on the association files.
3. **Apple setup:** enable Associated Domains for App ID
   `com.tobi.aletheia.app` under team `2DFDVGFXUK` in Apple Developer. Regenerate
   provisioning profiles if required, then rebuild, sign and distribute the iOS
   app. Existing installed binaries cannot acquire new entitlements remotely.
4. **Android release:** rebuild and distribute through Google Play. Verify both
   Play-signed installs and any separately signed test installs; add their public
   SHA-256 fingerprints to configuration rather than replacing the Play identity.
5. **PWA refresh:** refresh the installed app's cached web/manifest version. Link
   capture still depends on browser support and the user's preferred app setting.
6. **Physical-device gate:** complete the matrix below before claiming that
   installed-device routing is fixed in production.

Do not apply a production migration, change developer-account capabilities, or
submit store binaries implicitly from this coding task.

## Release verification matrix

| Test | Required outcome |
| --- | --- |
| iOS installed, cold/warm start, both invite kinds | Opens native app with the exact token; authentication does not lose it |
| iOS embedded browser | Instructions remain usable; regular-browser handoff works where the OS permits |
| iOS without native app | Web acceptance remains available even if custom-scheme opening is rejected |
| iPhone Home Screen PWA | Same-account browser acceptance appears after resume refresh; pasted link opens the correct invite without reload |
| Android Play install, cold/warm start | Verified link opens the native invite flow |
| Android without app | Intent returns to browser with a usable invite and no repeated launch loop |
| Chromium installed PWA | Existing window receives the invite without losing current drafts |
| Guest and signed-in users | Invitation can be previewed, sign-in completed, and acceptance explicitly confirmed |
| Different browser/PWA accounts | No promise of cross-account synchronization; acceptance belongs to the accepting account |
| Password reset/privacy/auth callback | Continues in browser; does not get hijacked into an invite-only handler |
| Two real accounts/devices | Sending -> sent -> delivered -> read; sender never marks their own messages read |
| Delayed/failed send response | Optimistic bubble appears before response; retry yields one persisted message |
| Rapid sends, close/reopen, stale poll | Composer stays usable; messages/known receipts do not disappear or duplicate |
| Hidden/offline thread | No hidden polling; explicit update failure and manual retry on reconnection |
| Revoked recipient | Cannot fetch thread or mutate receipts |
| 11 locales, 320px viewport, RTL | No translation keys, overlap or color-only status |

Native diagnostics:

```sh
curl -I https://aletheia.mirrortalkpodcast.com/.well-known/apple-app-site-association
curl https://aletheia.mirrortalkpodcast.com/.well-known/assetlinks.json
adb shell pm get-app-links com.tobi.aletheia.app
adb shell pm verify-app-links --re-verify com.tobi.aletheia.app
```

Apple's association CDN/device cache is not immediately invalidated by a web
deployment. Allow cache propagation (often around a day, not a guaranteed SLA)
and verify on a freshly installed signed build.

## Validation and measurable acceptance

Automated checks cover legacy/path/pasted link variants, malformed input, iPad
detection, intent fallback, association payloads, the actual Play certificate,
idempotency isolation/concurrent retries, deferred notifications, receipt merging,
thread authorization, and locale consistency.

Required commands:

```sh
npx tsc --noEmit
node --test --loader ./tests/alias-loader.mjs tests/invite-links.test.mjs tests/message-receipts.test.mjs tests/notification-routes.test.mjs tests/locale-consistency-regression.test.mjs tests/i18n-public-surface-regression.test.mjs
python3 scripts/validate-translation-keys.py
npm run translations:strict
```

Browser acceptance should verify the outgoing bubble before releasing a deliberately
held send response, then verify failed-send retry, one message after confirmation,
and a subsequent read receipt. On staging, measure response p50/p95 separately
from notification completion: no message response should wait for push fan-out.
Open-thread freshness is bounded by the four-second polling interval plus network
and database time; this is near-real-time polling, not a WebSocket SLA.

### Verified in this implementation session

- TypeScript, targeted ESLint, entitlement plist validation, and 43 focused
  regression tests passed.
- All 11 locales passed the translation-key validator (2,715 keys each); the
  strict locale checker also passed.
- Headless browser checks with synthetic accounts/API fixtures verified mobile
  handoff, post-accept handoff retention, an optimistic bubble before a delayed
  response, failed-send retry using the same ID, one confirmed message, read
  status, and no horizontal overflow at 375px.
- Further browser checks verified the Android intent URL, simulated installed-PWA
  launch-queue delivery without navigation, and clipboard-based paste invitation
  from the mobile Counsel Circle without reloading.
- Real local HTTP requests verified both association endpoints and the manifest
  return 200, and the thread route rejects unauthenticated receipt writes.
- The temporary validation server was stopped. No production database migration,
  provisioning change, or store submission was performed. Database-backed receipt
  semantics and native OS routing still need the staging/physical-device matrix.

## Follow-on work, not represented as shipped

- Formation-circle nudges remain the existing group feed. Their group delivery/read
  receipts need **per-message, per-member** records and an explicit UX for
  “seen by some/all”; private counsel ticks must not be copied onto them with
  misleading aggregate semantics.
- Durable offline outbox, history pagination, receipt privacy preferences, and
  authenticated streaming/SSE can be subsequent releases with dedicated tests.
- Native Universal/App Links behavior, provisioning, production database migration
  and store distribution require staging/physical-device verification; local
  TypeScript and browser checks are not substitutes for those release gates.

## Platform references

- [Apple: Supporting Associated Domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains)
- [Android: Verify App Links](https://developer.android.com/training/app-links/verify-android-applinks)
- [Chrome: Launch Handler API](https://developer.chrome.com/docs/web-platform/launch-handler)
- [PWA iOS platform limitations](https://progressivewebapps.com/platforms/ios-safari/)
- [Installed Next.js `after` reference](node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md)
