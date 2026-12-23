# Aletheia Codebase Implementation Inventory (re-audited 2026-09-13)

## Executive Summary

Invite/private-message update: native invite association configuration, mobile
browser handoff, PWA launch-queue handling, paste-invite entry, resume refresh,
optimistic private counsel messages, idempotent retries and delivery/read
checkmarks are implemented. See [implementation and release plan](INVITE_AND_MESSAGING_PLAN.md).
Store rebuilds, Apple capability/provisioning, staging migration and physical-device
verification remain release gates. Formation-circle nudge receipts and a durable
offline message outbox are not included in this update.

This document compares **what is documented in FEATURES.md** with **what is implemented**. The September re-audit corrected stale June findings: Gratitude Lens, formation milestones, and PWA update recovery are implemented. Remaining work is primarily architecture, end-to-end verification, counsel check-ins, and release confidence rather than missing core product surfaces.

---

## 1. CORE APP STRUCTURE

### Location: `/src`

**Implemented:**
- ✅ **Layout** ([src/app/layout.tsx](src/app/layout.tsx)) - Root layout with metadata, viewport, theme colors, web manifest
- ✅ **Page** ([src/app/page.tsx](src/app/page.tsx)) - Home page routing to HomeClientShell component
- ✅ **Main App Component** ([src/components/aletheia-app.tsx](src/components/aletheia-app.tsx)) - 2,000+ line client component handling all UI logic
  - Views: companion, decisions, reflect, library, account
  - Theme system with 7 themes (classic, dark, black, warm, ocean, forest, sunset)
  - Voice input/output integration
  - Notification management
  - All major feature integration

**Status:** ✅ **COMPLETE** - Core shell and navigation fully functional

---

## 2. AUTHENTICATION & USER MANAGEMENT

### Location: `/src/auth.ts`, `/src/app/api/auth/`, `/src/app/api/account/`

**Implemented:**
- ✅ **Next-Auth Configuration** ([src/auth.ts](src/auth.ts))
  - Google OAuth provider (conditional on `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET`)
  - Native iOS Sign in with Apple with server-side identity-token and nonce verification
  - In-app Google authentication session with a single-use native-to-web session handoff
  - JWT session strategy
  - Fallback to derived secret for local dev

- ✅ **User Model** ([src/lib/db.ts](src/lib/db.ts#L47))
  - `users` table: id, email, name, avatar_url, password_hash, last_seen_at, login_count, created_at
  
- ✅ **Account API Endpoints**
  - `GET /api/auth/profile` - Get current user
  - `POST /api/account/delete` - Delete account (requires "DELETE" confirmation)
  - `GET /api/account/export` - Export all user data as JSON

- ✅ **Auth Features** (from aletheia-app.tsx)
  - Sign in with Google
  - Sign in with Apple on iOS
  - Email login/register (guest can convert to signed-in)
  - Sign out
  - Session persistence
  - Transient network retry for Google OAuth start and email login
  - Failure telemetry separates offline, network, configuration, cancellation, validation, and server causes

**Status:** ✅ **COMPLETE** - In-app Apple/Google authentication + email/guest modes working

---

## 3. WISDOM COMPANION & AI RESPONSES

### Location: `/src/lib/openai.ts`, `/src/app/api/chat/route.ts`, `/src/lib/wisdom.ts`

**Implemented:**
- ✅ **OpenAI Integration** ([src/lib/openai.ts](src/lib/openai.ts))
  - `generateWisdomResponse()` - Main function calling GPT-4o-mini (or configured model)
  - Comprehensive system prompt with guardrails:
    - No prosperity-gospel language
    - No financial predictions
    - Detects harmful requests (fraud, tax evasion, self-harm)
    - Life support referrals for addiction, depression, loneliness, holiness concerns
  - Region-aware examples based on user preferences
  - Manual context injection when enabled
  - Mode-aware guidance using ModeProfile lens

- ✅ **Chat API** ([src/app/api/chat/route.ts](src/app/api/chat/route.ts))
  - POST endpoint receiving question + mode
  - Rate limiting: 20 requests per 10 minutes
  - Tracks analytics events
  - Returns generated response with metadata
  - Detects life support concerns
  - Injects manual context, memory, gratitude context

- ✅ **Wisdom Retrieval** ([src/lib/wisdom.ts](src/lib/wisdom.ts))
  - `getWisdomEntries()` - Fetches from wisdom_entries table
  - `searchWisdomEntries()` - Mode-aware keyword search (limit 3 by default)
  - `retrieveWisdom()` - Main retrieval function
  - Mode term mapping: Money, Work, Purpose, Generosity, Life

- ✅ **Wisdom Database** ([src/lib/wisdom-data.ts](src/lib/wisdom-data.ts))
  - 30+ curated wisdom entries covering:
    - Stewardship, Debt, Contentment, Counsel, Cost Counting
    - Diligence, Timing, Waiting, Generosity, Anxiety, Provision, etc.
  - Each entry: theme, scripture, principle, context, application, keywords, emotions, questions
  - Stored in PostgreSQL `wisdom_entries` table

- ✅ **Response Post-Actions** (from aletheia-app.tsx & API endpoints)
  - Track this decision
  - Save as reflection
  - Wait 3 days
  - Share with counsel
  - Create wisdom postcard

**Status:** ✅ **COMPLETE** - Full AI-powered wisdom system with guardrails

**Counsel reliability:** With AI consent, Auto-fit uses shared runtime semantic classification across all five lens profiles before Scripture retrieval. Classification compares the requested outcome with each lens's domain and diagnostic questions rather than surface nouns, with probability/margin checks and conservative handling of ambiguity and context-dependent continuations. Its fit survives counsel retries and deterministic fallback; phrase rules are only an availability fallback. Classification defaults independently to `gpt-6-luna` with reasoning disabled for low latency; `OPENAI_MODE_CLASSIFIER_MODEL` can override it (update older `gpt-4o-mini` overrides when deploying). Classification is bounded to 4 seconds within the shared 18-second provider budget. Model and deterministic answers enforce the Scripture evidence requirement; failed-quality answers are not returned or saved as successful counsel. Life-meaning fallback counsel includes two approved, localized, explained passages (Ephesians 2:10 and Micah 6:8), and the client refuses an uncited or insufficiently cited offline fallback.

For offline workload-priority questions, counsel draws on Proverbs 15:22 and Galatians 6:2-5 instead of ranking passages about incidental financial concerns. For model-generated counsel, each passage explanation is written before its grounding phrase is extracted; the phrase must still match both the question and the explanation.

The routing policy also displaces an implausible selected lens (at most 10% suitability) when a distinct leading lens reaches twice the uniform prior (40% across five lenses) for a single requested outcome, or 50% for mixed outcomes, even if another relevant lens is nearby; exact ties and uncertain/context-dependent questions retain the selection. A malformed classification gets at most one repair, sharing the original 4-second signal and deadline rather than resetting the budget. The runtime classifier has an opt-in, real-provider regression covering paraphrased goals, negation, ambiguity, and all 11 supported languages: `MODE_FIT_LIVE_EVAL=1 OPENAI_MODE_CLASSIFIER_MODEL=gpt-6-luna node --test --loader ./tests/alias-loader.mjs --test-name-pattern='live runtime mode-fit' tests/runtime-mode-fit.test.mjs`. It uses synthetic questions only, permits either relevant lens for an overlapping giving/relationship goal, requires a configured API key, and is skipped during ordinary offline tests.

**Discrepancies:**
- FEATURES.md mentions "Stronger emotional discernment for urgency, fear, shame, and pressure" but this is handled via pattern detection, not explicit emotional scoring beyond the basic readiness calculation

---

## 4. WISDOM MODES

### Location: `/src/lib/mode-profiles.ts`, `/src/lib/wisdom-data.ts`

**Implemented:**
- ✅ **5 Wisdom Modes** ([src/lib/mode-profiles.ts](src/lib/mode-profiles.ts))

| Mode | Intent | Focus | Diagnostics | Blind Spots | Maturity Signals | Practices | Response Moves |
|------|--------|-------|-------------|-------------|------------------|-----------|---|
| **Money** | Steward resources with peace and clarity | Budgeting, debt, saving, investing, contentment | Freedom, Enough, Risk, Peace | Confusing faith with certainty, lifestyle pressure = need, debt capacity = permission, generosity avoids budgeting | Plan makes sense after waiting, Numbers visible, Counsel challenged assumptions, Decision protects responsibility and generosity | Name enough, Write repayment plan, Wait overnight, Invite counsel | Separate desire/fear/responsibility, Build sustainable practices, Reframe scarcity |
| **Work** | Find calling and sustainable ambition without burnout | Career, leadership, business, calling, burnout | Impact, Rhythm, Calling, Capacity | Confusing busyness with value, Title = worth, Exhaustion = commitment, Missing permission to rest | Plans visible before accepting, Counsel affirms fit, Role clear, Boundaries set | Weekly check rhythms, Sabbath experiments, Career conversations | Examine motive, Challenge pace, Name calling, Invite accountability |
| **Purpose** | Discern identity and direction with peace | Identity, direction, peace, motives, timing, discernment | Identity, Alignment, Timing, Calling | Confusing urgency with clarity, External pressure = direction, Waiting = passivity, Motion = progress | Decision survived waiting, Counsel affirmed direction, Peace increased, Next step is clear | Regular reflection, Counsel conversations, Pattern observation | Name the desire, Examine the timing, Test the peace, Invite challenge |
| **Generosity** | Give from conviction, not guilt | Giving, family support, charity, boundaries, guilt | Conviction, Capacity, Boundaries, Sustainability | Confusing obligation with calling, Guilt as guide, Rescue = love, Enabling = help | Family affirms support, Plan is written, Giving is joyful, Boundaries are clear | Give from margin, Invite counsel, Pattern observation, Guard convictions | Name the conviction, Set capacity, Test for joy, Invite accountability |
| **Life** | Apply biblical wisdom to formation and care | Family, relationships, habits, rest, health, recovery, holiness | Character, Healing, Accountability, Relationships | Rushing formation, Shame as motivation, Isolation, Confusing performance with peace | Progress is visible, Counsel supports path, Habits take root, Peace increases | Small consistent practices, Community, Accountability, Regular reflection | Slow down, Name the pattern, Invite accountability, Practice ordinary care |

- ✅ **Mode Selection & Switching** (from aletheia-app.tsx)
  - Selectable during onboarding
  - Changeable anytime from Account/Personalization
  - Visual indicator in UI of active mode
  - Auto-fit preserves the latest manually selected mode across successive automatic fits. The existing keep-selected-mode action regenerates counsel with Auto-fit disabled and replaces the latest exchange; turning Auto-fit off does not remove that action.

**Status:** ✅ **COMPLETE** - All modes fully defined, integrated, and selectable

---

## 5. TODAY DASHBOARD

### Location: `/src/components/aletheia-app.tsx` (primary)

**Implemented:**
- ✅ **Daily Wisdom**
  - Today's principle + scripture anchor (selected via deterministic hash from date + mode)
  - "Tiny daily practice" text
  - Editorial Today's Companion card with featured insight
  - Carry phrase for the day

- ✅ **Quick Actions**
  - Quick action to start/continue a decision
  - Quick action to reflect on today's wisdom
  - Quick action to ask Aletheia

- ✅ **Dashboard Cards**
  - Sync and notification prompts
  - Manual Context hint when vault empty
  - Mode lens indicator
  - Weekly Wisdom Review with counts for:
    - Questions asked
    - Reflections saved
    - Gratitude moments (if enabled)
    - Active decisions
    - Weekly principle/next faithful step

- ✅ **Visual Hierarchy**
  - Top-level Today / Ask Aletheia switch
  - Counsel uses only approved passages that address the question, without padding to reach a count; each visible citation can open the Scripture reader and Dive Deep
  - The app supplies localized safety guidance in model and offline counsel. Detected emergencies bypass generation. Provider attempts share an 18-second budget; a timed-out model is not retried under the same model ID.
  - Primary next action prominent
  - Soft premium surfaces

**Status:** ✅ **COMPLETE** - Dashboard functional with all major elements

**Discrepancies:**
- Weekly counts are calculated but gratitude integration may be limited (see Gratitude section below)

---

## 6. ASK ALETHEIA (CHAT INTERFACE)

### Location: `/src/components/aletheia-app.tsx`, `/src/app/api/chat/route.ts`

**Implemented:**
- ✅ **Question Input**
  - Text input with mode selector
  - Auto-Fit prioritizes expressed outcomes over incidental topics and emotions, with explicit goal cues across all 11 supported languages. It keeps the current lens for competing goals and generated continuations, and uses the same cues for offline answers and initial Scripture retrieval. The switch message and controls use app translations rather than model-generated text.
  - Voice input (when supported & enabled in preferences)
  - Suggested prompts for common questions
  - Rate limiting: 20 requests per 10 minutes

- ✅ **Response Display**
  - Current counsel card keeps latest answer prominent
  - Collapsed conversation history (not a chat transcript)
  - Cited Scripture opens a quick-read modal from inline references and selected-translation excerpt cards
  - Counsel assembles the opening, localized Scripture explanations, and one manageable next step without asking the model to duplicate them; server and offline fallbacks share the same composer
  - Answer feedback buttons: helpful, too vague, too preachy, not relevant
  - Contextual personalization nudge after "too vague" when no manual context

- ✅ **Post-Answer Actions**
  - Track this decision
  - Save as reflection
  - Create counsel summary
  - Wait 3 days
  - Optional continuation for current or older counsel: offers one new, open-ended angle rather than repeating the answer or its next step; withheld for crisis questions and when no useful prompt is available.
  - Invite someone to Aletheia
  - Turn into wisdom postcard

- ✅ **Memory Integration**
  - Signed-in users: active decisions, recent reflections, rules of life used
  - Guest mode: local-only

- ✅ **Voice Features**
  - Voice input enabled by default (when browser supports)
  - Voice output for reading response aloud
  - Visible toggle in Account
  - Multiple language voice support via OpenAI TTS

**Status:** ✅ **COMPLETE** - Full chat experience with AI responses, feedback, and actions

---

## 7. DECISION COMPANION

### Location: `/src/app/api/decisions/route.ts`, `/src/app/api/decisions/[id]/route.ts`, `/src/lib/decision-intelligence.ts`

**Implemented:**
- ✅ **Decision Model** ([src/lib/db.ts](src/lib/db.ts#L195))
  - `wisdom_decisions` table with fields:
    - title, mode, pressure, initial_emotion, status
    - readiness (0-100), counsel_sought, cost_counted, alignment_clear, reversible_step, peace_over_urgency
    - waiting_until, revisit_at, outcome_review_at
    - summary, final_decision, learning

- ✅ **Decision Signals** ([src/lib/decision-intelligence.ts](src/lib/decision-intelligence.ts))
  - Pattern detection for: urgency, comparison, greed, fear, avoidance, shame, overgiving, burnout, approval
  - Readiness score calculation (0-95 range)
  - Emotional pressure scoring
  - Motive clarity scoring
  - Concerns array identifying missing counsel, unclear cost, etc.
  - Next faithful step recommendation

- ✅ **Decision Timeline**
  - Decision creation event
  - Status updates
  - Counsel notes
  - Learning/outcome tracking
  - Stored in `decision_events` table

- ✅ **Decision APIs**
  - `GET /api/decisions` - List all decisions for user
  - `POST /api/decisions` - Create new decision
  - `GET /api/decisions/[id]` - Get specific decision
  - `PUT /api/decisions/[id]` - Update decision with:
    - Status changes (discerning → decided → learning)
    - Waiting/revisit date setting
    - Outcome review date
    - Final decision + learning capture

- ✅ **Waiting Mode**
  - Options: 1, 3, 7, 30 days
  - Automatic reminder at due date
  - Tracked in `waiting_until`, `waiting_notified_at` columns

- ✅ **Revisit Support**
  - "What changed?" comparison feature
  - Tracks urgency, counsel, clarity, numbers, peace over time
  - Revisit reminders at configurable intervals

- ✅ **Outcome Review**
  - Prompts for 7, 30, 90 days post-decision
  - Captures final_decision + learning
  - Decision summary export
  - Decision postcard export

- ✅ **Decision Summary**
  - Privacy-first design: sharing principle/summary without exposing private story
  - Mentor-ready with privacy review
  - Postcard export format

**Status:** ✅ **COMPLETE** - Full decision tracking with timeline, waiting mode, revisits, and outcomes

---

## 8. REFLECT AREA (WISDOM CHECK & JOURNAL)

### Location: `/src/app/api/journal/route.ts`, `/src/app/api/journal/[id]/route.ts`

**Implemented:**
- ✅ **Reflection Journal**
  - `journal_entries` table: id, user_id, title, body, mode, created_at
  - `GET /api/journal` - List all reflections
  - `POST /api/journal` - Create new reflection
  - `DELETE /api/journal/[id]` - Delete reflection
  - Private journal entries per user

- ✅ **Wisdom Check Readiness**
  - Emotional state selector
  - Time horizon selector
  - Readiness signal based on urgency, counsel, time horizon
  - Mode-specific diagnostic readout
  - Watch-for guidance
  - Practical next faithful action

- ✅ **Voice Reflection Mode**
  - Guided moments: breathe, name pressure, name what is true, name next faithful step

- ✅ **Reflection Postcards**
  - Export for sharing principle/insight without exposing private context
  - Optional filters and styling

- ✅ **First-Reflection Milestone**
  - Acknowledges formation without gamification

- ✅ **Reflection Drafts**
  - Created from AI answers
  - Can be turned into saved reflections

**Status:** ✅ **COMPLETE** - Reflection & wisdom check functional

**September 2026 re-audit:**
- ✅ Gratitude Lens includes photo capture, local IndexedDB storage, optional account sync, timeline/weekly views, formation categories, postcard filters, overlays, stickers, and sharing.
- ✅ `gratitude_entries` persistence is defined in [src/lib/db.ts](src/lib/db.ts), with API routes under [src/app/api/gratitude](src/app/api/gratitude).

---

## 9. WISDOM LIBRARY & POSTCARDS

### Location: `/src/lib/wisdom.ts`, `/src/lib/wisdom-data.ts`, `/src/components/aletheia-app.tsx`

**Implemented:**
- ✅ **Curated Wisdom Library**
  - 30+ entries covering stewardship, debt, contentment, counsel, cost counting, diligence, timing, waiting, generosity, anxiety, provision, etc.
  - Each entry: theme, scripture, principle, context, application, keywords, emotions, questions
  - Searchable by mode and keywords

- ✅ **Scripture Features**
  - Scripture quick-read modal with context
  - 11 Bible translations supported:
    - English: WEB, KJV, ASV
    - Spanish: RV1909, RV1960
    - French: LSG1910, MARTIN
    - Portuguese: AA, ARC
    - German: LUTH1912, SCHLACH
    - Yoruba: YOR1900
    - Igbo: IGB1913
    - Hausa: HAU1932
  - Public-domain text or concise summaries
  - "Why this matters here" explanation
  - Related wisdom principle shown

- ✅ **Scripture Memory**
  - Carry one scripture/principle for the week
  - Revisit capability
  - Read aloud
  - Export as card

- ✅ **Listen for Scripture and Counsel**
  - Compact Library launcher and focused 2–60 second recording tray
  - Live audio-level feedback, periodic transcription checkpoints, and provisional candidates that revise as more wording is heard
  - Rolling server-mediated transcription with incremental stable-word retrieval and emerging/strengthening/reconsidering/locked candidate states
  - Multilingual retrieval normalization plus verified selected-translation search where licensed corpus text is available
  - Transcript correction, candidate rejection, and phrase/book/speaker/theme-assisted recovery
  - Calibrated quotation thresholds, evaluation fixtures, and content-free latency/cost/failure telemetry
  - Deterministic candidate retrieval from the verified WEB corpus; AI may rank and explain candidates but cannot invent references
  - Strong wording, likely paraphrase, and possible thematic echo labels
  - Selected-translation passage context, with Scripture visibly separated from interpretation
  - Account-synced captures with local guest fallback, decision/reflection attachment, and Counsel Circle sharing
  - Native microphone permission/interruption handling, localized UI, and regression coverage

- ✅ **Wisdom Postcards**
  - Beautiful shareable cards from:
    - Daily wisdom
    - Carry phrases
    - Scripture memory
    - Reflections
    - Decision summaries
  - Aletheia branding
  - Privacy-first: "Share the principle, not the private story"

**Status:** ✅ **COMPLETE** - Wisdom library and postcards implemented

---

## 10. COUNSEL CIRCLE

### Location: `/src/app/api/counsel/route.ts`, `/src/lib/counsel-invites.ts`, `/src/lib/email.ts`

**Implemented:**
- ✅ **Counsel Contacts Model** ([src/lib/db.ts](src/lib/db.ts#L169))
  - `counsel_contacts` table: id, name, role, avatar_url, contact, notes, invite_status, permissions
  - Permissions: can_view_summaries, can_comment_on_decisions, can_receive_checkins

- ✅ **Counsel APIs**
  - `GET /api/counsel` - List trusted voices
  - `POST /api/counsel` - Add new counsel contact
  - `POST /api/counsel/share` - Share decision summary with one contact
  - `POST /api/counsel/share/bulk` - Share multiple decisions

- ✅ **Counsel Invites** ([src/lib/counsel-invites.ts](src/lib/counsel-invites.ts))
  - Token-based invite system
  - Hashed tokens stored in database
  - Invite URL generation with state parameter
  - Email delivery via Nodemailer/Resend

- ✅ **Email Support** ([src/lib/email.ts](src/lib/email.ts))
  - Resend or SMTP provider support
  - Counsel invite email templates
  - HTML + plaintext versions
  - From/CC address configuration

- ✅ **Decision Sharing** ([src/lib/db.ts](src/lib/db.ts#L228))
  - `counsel_shared_decisions` table tracks shared decisions
  - `counsel_comments` table for counsel feedback

- ✅ **Features**
  - Empty state invites users to add trusted person before pressure
  - Private list for user only
  - Supports: spouse, mentor, pastor, advisor, friend
  - Encourages counsel for high-stakes choices
  - Privacy-conscious: only shares explicitly summaries

**Status:** ✅ **COMPLETE** - Counsel circle with invite system and decision sharing

---

## 11. RULES OF LIFE

### Location: `/src/app/api/rules/route.ts`, `/src/lib/db.ts`

**Implemented:**
- ✅ **Rule Model** ([src/lib/db.ts](src/lib/db.ts#L240))
  - `rule_of_life_entries` table: id, user_id, mode, principle, created_at

- ✅ **Rule APIs**
  - `GET /api/rules` - List all rules for user
  - `POST /api/rules` - Create new rule with mode + principle

- ✅ **Features**
  - Mode-specific (Money, Work, Purpose, Generosity, Life)
  - Personal principles users create
  - Examples: avoid debt under pressure, seek counsel before career moves, give from conviction not guilt, define enough
  - Helps form stable convictions before emotional pressure

**Status:** ✅ **COMPLETE** - Rules of Life fully implemented

---

## 12. MANUAL CONTEXT VAULT

### Location: `/src/app/api/context/route.ts`, `/src/lib/manual-context.ts`, `/src/lib/db.ts`

**Implemented:**
- ✅ **Context Model** ([src/lib/manual-context.ts](src/lib/manual-context.ts))
  - Current state: health, finance, work, obligations, goals, boundaries
  - Future state: finance, work, health, relationships, values, goals, boundaries
  - Numeric contexts: income, expenses, debt, savings buffer, work hours, stress, support, urgency
  - Future targets: savings buffer, work hours, sleep, exercise, loved-ones time, community time, stress, urgency
  - Values: risk tolerance, waiting preference, counsel cadence, definition of enough, definition of success, must-not-sacrifice

- ✅ **Context APIs**
  - `GET /api/context` - Retrieve user context
  - `PUT /api/context` - Update context (max 18KB)
  - Uses JSON for flexible storage in `user_manual_context` table

- ✅ **Strategic Counsel Signals** ([src/lib/manual-context.ts](src/lib/manual-context.ts#L356+))
  - Financial pressure signals
  - Burnout signals
  - Isolation signals
  - Urgency signals
  - Values signals
  - Future-state direction signals
  - Derived from vault and injected into counsel

- ✅ **Features**
  - Optional by default
  - Private by default
  - Fine-grained toggles for which areas shape answers (money, work, health, relationships, values)
  - "Add one helpful detail" quick flow
  - Works for guests (local) and signed-in users (synced)
  - Graceful fallback if sync fails

**Status:** ✅ **COMPLETE** - Manual context vault with strategic signals

---

## 13. PREFERENCES & PERSONALIZATION

### Location: `/src/app/api/preferences/route.ts`, `/src/lib/localization.ts`

**Implemented:**
- ✅ **User Preferences Model** ([src/lib/db.ts](src/lib/db.ts#L260))
  - `user_preferences` table: language, region, bible_translation, voice_enabled, notification settings

- ✅ **Preference APIs**
  - `GET /api/preferences` - Get user preferences or defaults
  - `PUT /api/preferences` - Update preferences

- ✅ **Language Support** (11 languages)
  - English (en), Spanish (es), French (fr), Portuguese (pt), German (de)
  - Yoruba (yo), Igbo (ig), Hausa (ha)
  - Filipino/Tagalog (tl), Arabic (ar), Hindi (hi)
  - Native-language labels + localized UI copy
  - LTR & RTL support for Arabic

- ✅ **Bible Translations** (13 versions)
  - English: WEB, KJV, ASV
  - Spanish: RV1909, RV1960
  - French: LSG1910, MARTIN
  - Portuguese: AA, ARC
  - German: LUTH1912, SCHLACH
  - Yoruba: YOR1900, Igbo: IGB1913, Hausa: HAU1932

- ✅ **Regions** (10 regions)
  - Global, US, UK, EU, Nigeria, Brazil, Latin America, Philippines, Middle East/North Africa, India
  - Region-aware examples in guidance

- ✅ **Theme Preferences** (7 themes)
  - Classic, Dark, Black, Warm, Ocean, Forest, Sunset
  - System preference option
  - Separate color roles for foreground accents, muted copy, and filled controls; focus and placeholder colors follow the resolved theme
  - Desktop navigation uses a separate row at tablet widths to keep destination labels visible
  - Applied to UI dynamically

- ✅ **Voice Preferences**
  - Device default or selected installed voice
  - Premium voice selector in Account
  - Preview playback
  - Multilingual voice support

- ✅ **Notification Preferences**
  - Local delivery hour
  - Timezone (manual or auto)
  - Delivery strategy (morning, custom, etc.)

- ✅ **Focus Intentions** (up to 3)
  - Tune prompt suggestions and guidance emphasis
  - Examples: reduce_anxiety, improve_stewardship, wait_with_peace, build_consistency, seek_counsel

**Status:** ✅ **COMPLETE** - Comprehensive personalization system

---

## 14. NOTIFICATIONS

### Location: `/src/app/api/notifications/`, `/src/lib/notifications.ts`

**Counsel acceptance banners:** `POST /api/counsel/notifications` atomically claims one fresh acceptance using the existing account-scoped `notification_delivery_receipts` table. Previously claimed events do not replay after reinstall or on another device; acceptances older than the existing 48-hour counsel push TTL are suppressed. No schema migration is required.

**Turn reminders back on card:** Home shows one short card when the account still has an enabled push device/subscription but this install has not been asked yet (e.g. after a reinstall or on a new phone). Visibility rules live in `src/lib/reminders-reenable-card.ts`: hidden for local opt-out, granted permission (silent self-heal handles it), denied permission, and for 14 days after "Not now". Native status exposes `accountEnabled` (any enabled device). No schema migration is required.

**Implemented:**
- ✅ **Web Push Support**
  - `POST /api/notifications/subscribe` - Subscribe to push notifications
  - `POST /api/notifications/unsubscribe` - Unsubscribe
  - `GET /api/notifications/key` - Get VAPID public key
  - `GET /api/notifications/health` - Health check endpoint

- ✅ **Push Subscription Model** ([src/lib/db.ts](src/lib/db.ts#L107))
  - `push_subscriptions` table: endpoint, p256dh, auth keys
  - Notification preferences: preferred_hour, preferred_local_hour, preferred_timezone, timezone_mode, delivery_strategy
  - last_sent_at, last_gratitude_sent_at tracking

- ✅ **Daily Notifications API**
  - `POST /api/notifications/daily` - Send daily notifications (server-side scheduled job endpoint)
  - `GET /api/notifications/daily?action=status` - Check notification health
  - Scheduled sends at user's preferred local time
  - Generates varied daily copy from selected wisdom principle + practice + scripture
  - Non-duplicative tags using local date + wisdom theme

- ✅ **Decision Reminders**
  - Waiting-mode notifications (1, 3, 7, 30 days)
  - Revisit notifications at due date
  - Outcome review prompts (7, 30, 90 days)

- ✅ **Gratitude Notifications**
  - Evening gratitude reminder (7 PM local time)
  - Tracked in `last_gratitude_sent_at`

- ✅ **Features**
  - VAPID key support
  - Rate limiting
  - Signed-in user requirement
  - Opt-in model
  - Premium daily copy rotation
  - PWA-friendly notification flow
  - Analytics tracking (non-private: notification kind + wisdom theme)

**Status:** ✅ **MOSTLY COMPLETE**
- Daily notifications infrastructure complete
- Decision reminder infrastructure complete
- Gratitude notification tracking exists but gratitude feature not fully implemented (see Gratitude section)

---

## 15. ACCOUNT & SETTINGS

### Location: `/src/app/api/account/`, `/src/components/aletheia-app.tsx`

**Implemented:**
- ✅ **Profile Section**
  - Avatar/photo display with upload
  - Email display
  - Personalized greeting
  - Sign-in status
  - Login count
  - Last seen timestamp

- ✅ **Avatar Management** ([src/lib/avatars.ts](src/lib/avatars.ts))
  - Curated presets
  - Custom URL support with validation
  - Avatar URL normalization

- ✅ **Personalization Controls**
  - Language selection (quick access from Account)
  - Bible translation selection
  - Theme color swatches (7 options)
  - Voice preference with preview
  - Focus intentions (up to 3)
  - Each row shows current value, expands to change

- ✅ **Data & Privacy**
  - Sync status indicator
  - Last synced timestamp
  - Notification status
  - Trust Center (explains boundaries, scripture sourcing, data behavior)
  - Data boundaries panel (what syncs, what stays local)
  - Manual context privacy toggles

- ✅ **Account Actions**
  - Guest mode
  - Email sign-up
  - Email sign-in
  - Google sign-in
  - Sign out
  - Clear local personalization
  - Account history summary
  - Export data (GET /api/account/export)
  - Delete account (POST /api/account/delete with confirmation)

- ✅ **Share Aletheia Card**
  - Native web share
  - Copy link
  - WhatsApp, Facebook, X/Twitter, LinkedIn links
  - Email, SMS links
  - Referral URL: `https://aletheia.mirrortalkpodcast.com?ref=share`
  - Privacy-conscious: only shares app link, not private content

- ✅ **Support the Mission Card**
  - Optional donation/support links
  - Impact area transparency
  - Non-pressure trust note

- ✅ **System Section**
  - Sync status
  - Trust Center
  - Data boundaries
  - Export data
  - Delete account
  - Report issue

**Status:** ✅ **COMPLETE** - Comprehensive account & settings section

---

## 16. ANALYTICS

### Location: `/src/lib/analytics.ts`, `/src/app/api/analytics/`

**Implemented:**
- ✅ **Event Tracking** ([src/lib/analytics.ts](src/lib/analytics.ts))
  - 50+ tracked events (allowlist-based)
  - Events: app_opened, app_installed, view_changed, answer_feedback, auth events, decision tracking, journal creation, sharing, notifications, preferences changes, etc.
  - Server-side ingestion with traffic classification:
    - traffic_source: human | test | automation
    - traffic_environment: production | test
    - Automation traffic dropped server-side
  - Client event UUIDs make ingestion idempotent across retries
  - Campaign acquisition source persists beyond the landing URL for downstream activation attribution
  - Ambiguous anonymous devices are never stitched across multiple accounts

- ✅ **Analytics APIs**
  - `POST /api/analytics/events` - Ingestion endpoint
  - `GET /api/analytics/summary` - Aggregate metrics (protected by ANALYTICS_ADMIN_SECRET)
  - `GET /api/analytics/update-rollout` - Feature rollout status
  - Bounded trend windows and a short-lived summary cache keep repeat dashboard loads small and fast
  - `npm run quality:analytics` audits identity ambiguity, future timestamps, blank events, orphan links, and identity coverage

- ✅ **Privacy**
  - No private answer text stored
  - No journal content stored
  - No decision pressure details
  - No counsel names
  - No rule text
  - Metadata limited to 20 fields, 120 chars each

- ✅ **Metrics Available**
  - funnel30d, features30d, views30d
  - acquisitionSources30d, hourlyUsage30d, retentionWeekly
  - Filtering for human traffic vs. automation

- ✅ **Formation Milestones** (tracked as events)
  - first_reflection_saved
  - first_decision_tracked
  - sought_counsel
  - waiting_mode_used
  - rule_of_life_created
  - notifications_enabled
  - 7_days_of_wisdom_practice

**Status:** ✅ **COMPLETE** - Comprehensive privacy-conscious analytics

---

## 17. AUDIO & VOICE

### Location: `/src/app/api/audio/speech/route.ts`, `/src/lib/native-audio.ts`

**Implemented:**
- ✅ **Text-to-Speech API**
  - `POST /api/audio/speech` - Generate speech from text
  - Uses OpenAI's text-to-speech API
  - Supports multiple languages (voice instructions vary)
  - Rate limited: 20 requests per 10 minutes
  - Returns audio as URL/stream

- ✅ **Voice Input** (browser-based)
  - Web Speech API integration for voice-to-text
  - Enabled by default when supported
  - Toggle in Account to disable/enable

- ✅ **Voice Output** (native integration)
  - Capacitor plugin integration ([src/lib/native-audio.ts](src/lib/native-audio.ts))
  - `ManagedAudio` plugin for iOS/Android
  - Methods: speak(), pause(), resume(), stop()
  - Events: progress, state (idle, loading, playing, paused, stopped, ended, error)
  - Labels: text, voice, language, speed, notice, label

- ✅ **Voice Support**
  - 11 languages with region-specific speech settings
  - Device default or selected voice
  - Preview playback in Account

**Status:** ✅ **COMPLETE** - Full voice input/output support

---

## 18. MOBILE (CAPACITOR)

### Location: `/android/`, `/ios/`, `/capacitor.config.ts`

**Implemented:**
- ✅ **Capacitor Integration**
  - Android & iOS projects configured
  - Build processes: bundleRelease (Android), archive (iOS)
  - Asset generation (icons, splash screens)
  - Mobile sync process

- ✅ **Plugins**
  - ManagedAudio plugin (custom audio playback for native voice output)
  - Notifications plugin (for push notifications)
  - Web-to-native communication

- ✅ **Mobile Features**
  - PWA + native app support
  - Status bar styling (black-translucent)
  - App icon configuration
  - Splash screen setup
  - Device-specific builds

**Status:** ✅ **MOSTLY COMPLETE** - Mobile infrastructure in place, likely needs testing

---

## 19. LOCALIZATION

### Location: `/src/locales/`, `/src/lib/localization.ts`

**Implemented:**
- ✅ **Translation System** ([src/lib/translations.ts](src/lib/translations.ts))
  - `loadTranslationsSync()` - Load full translation file
  - `loadTranslationsWithFallbackSync()` - Load with English fallback
  - `getTranslation()` - Get specific key from translation object

- ✅ **Localized Content** ([src/lib/localization.ts](src/lib/localization.ts))
  - Language copy: names, placeholders, UI strings
  - Onboarding copy per language
  - Mode profiles (intent, focus, uses, lens, diagnostics, blind spots, signals, practices, moves, prompts)
  - Scripture quick reads in multiple languages (where public-domain text available)
  - Daily wisdom labels per language
  - Region labels with currency + example contexts

- ✅ **Localization Features**
  - Direction support: LTR & RTL (Arabic)
  - Native language names for all languages
  - Region-aware example contexts
  - Safe fallback to English when localized text unavailable
  - Cross-language Bible translation options

**Status:** ✅ **COMPLETE** - Comprehensive localization system

---

## 20. DATABASE & PERSISTENCE

### Location: `/src/lib/db.ts`

**Database Tables Implemented:**

| Table | Purpose | Key Columns |
|-------|---------|------------|
| `users` | User accounts | id, email, name, avatar_url, login_count, last_seen_at, created_at |
| `sessions` | Auth sessions | id, user_id, token_hash, expires_at |
| `wisdom_entries` | Curated wisdom library | theme, scripture, principle, context, application, keywords, emotions, questions |
| `chat_messages` | Wisdom responses | user_id, role, mode, content, sources |
| `journal_entries` | Reflections | user_id, title, body, mode |
| `push_subscriptions` | Notification subscriptions | user_id, endpoint, p256dh, auth, preferred_hour, timezone |
| `counsel_contacts` | Trusted counsel | user_id, name, role, invite_status, permissions |
| `counsel_shared_decisions` | Shared decision records | user_id, contact_id, decision_id |
| `counsel_comments` | Counsel feedback | contact_id, decision_id, body |
| `wisdom_decisions` | Decision tracking | user_id, title, mode, pressure, readiness, counsel signals, waiting/revisit dates |
| `decision_events` | Decision timeline | decision_id, event_type, body |
| `rule_of_life_entries` | Personal principles | user_id, mode, principle |
| `user_preferences` | User settings | language, region, bible_translation, voice_enabled, notification prefs |
| `user_manual_context` | Life context vault | context_json, use_in_answers |
| `user_memory_summaries` | Session memory | summary, answer_preferences |
| `answer_feedback` | Feedback on responses | user_id, value, mode, placement |
| `analytics_events` | Product analytics | event_name, metadata, source, user_agent |
| `notification_metrics` | Notification stats | metric_key, metric_value |
| `rate_limits` | Rate limiting | key, count, reset_at |

**Status:** ✅ **COMPLETE** - Full PostgreSQL schema with 19 tables and 30+ indexes

---

## 21. API ENDPOINTS SUMMARY

**Complete API Surface:**

| Endpoint | Method | Purpose | Auth |
|----------|--------|---------|------|
| `/api/auth/profile` | GET | Get current user | Optional |
| `/api/account/export` | GET | Export all user data | Required |
| `/api/account/delete` | POST | Delete account | Required |
| `/api/chat` | POST | Ask Aletheia (wisdom response) | Rate-limited |
| `/api/decisions` | GET/POST | List/create decisions | Optional |
| `/api/decisions/[id]` | GET/PUT | Get/update decision | Optional |
| `/api/journal` | GET/POST | List/create reflections | Optional |
| `/api/journal/[id]` | DELETE | Delete reflection | Optional |
| `/api/counsel` | GET/POST | Manage counsel contacts | Optional |
| `/api/counsel/share` | POST | Share decision with counsel | Required |
| `/api/counsel/share/bulk` | POST | Share multiple decisions | Required |
| `/api/rules` | GET/POST | Manage rules of life | Optional |
| `/api/context` | GET/PUT | Manage manual context | Optional |
| `/api/preferences` | GET/PUT | User preferences | Optional |
| `/api/notifications/subscribe` | POST | Subscribe to push | Required |
| `/api/notifications/unsubscribe` | POST | Unsubscribe from push | Optional |
| `/api/notifications/key` | GET | Get VAPID public key | None |
| `/api/notifications/daily` | POST/GET | Daily notification delivery | System |
| `/api/notifications/health` | GET | Notification health check | None |
| `/api/audio/speech` | POST | Text-to-speech | Rate-limited |
| `/api/feedback` | POST | Answer feedback | Rate-limited |
| `/api/analytics/events` | POST | Event ingestion | Rate-limited |
| `/api/analytics/summary` | GET | Aggregate metrics | Admin-secret |
| `/api/analytics/update-rollout` | GET | Feature rollout status | None |
| `/api/support/report` | POST | Issue reporting | Rate-limited |
| `/api/wisdom` | GET | Wisdom library | None |

**Status:** ✅ **COMPLETE** - 27 API endpoints fully implemented

---

## 22. CONFIGURATION

### Location: `/next.config.ts`, `/tsconfig.json`, `/capacitor.config.ts`

**Implemented:**
- ✅ **Next.js Configuration** ([next.config.ts](next.config.ts))
  - Remote image whitelisting for avatars
  - Common avatar hosts support
  - Environment-based configuration
  - Dev/prod-specific settings

- ✅ **TypeScript Configuration** ([tsconfig.json](tsconfig.json))
  - Strict mode enabled
  - Path aliases (@/ for src/)
  - React 19 support
  - ES2020 target

- ✅ **Capacitor Configuration** ([capacitor.config.ts](capacitor.config.ts))
  - Android & iOS projects
  - App ID, name, version configuration
  - Server URL for web platform
  - Status bar styling
  - Plugins configuration

**Status:** ✅ **COMPLETE** - All configurations in place

---

## SUMMARY OF IMPLEMENTATION STATUS

### ✅ FULLY IMPLEMENTED (25 core areas)

1. ✅ Core App Structure & Navigation
2. ✅ Authentication (Google OAuth + email/guest)
3. ✅ Wisdom Companion & AI Responses
4. ✅ 5 Wisdom Modes
5. ✅ Today Dashboard
6. ✅ Ask Aletheia Interface
7. ✅ Decision Companion (full tracking + waiting + revisits)
8. ✅ Reflection Journal & Wisdom Check
9. ✅ Wisdom Library & Postcards
10. ✅ Counsel Circle (with invites + sharing)
11. ✅ Rules of Life
12. ✅ Manual Context Vault
13. ✅ Preferences & Personalization (11 languages, 7 themes)
14. ✅ Notifications (daily + decision reminders)
15. ✅ Account & Settings: grouped overview with direct pages for profile, appearance, language and Bible translation, voice, focus, notifications, privacy and data, personal context, support, and system status.

Home, Decide, Reflect, and Library share a flatter workspace layout and visible, keyboard-navigable section tabs. The existing forms, readers, journals, and formation workflows open directly beneath the tabs. The Ask question box keeps its 144 px mobile minimum on touch screens.

The mobile shell uses 44 px header shortcuts and a calmer, high-opacity navigation surface. Shared dialog close controls stay above editorial decoration. Bible reading uses a continuous chapter surface with tap-to-select verses (single or range), a bottom action sheet for highlights, notes, save, copy and share, reading settings (text size, font, spacing, layout, verse numbers), a searchable book/chapter navigator with passage jump and continue-reading, chapter-end navigation, a floating chapter capsule, listen-to-chapter, account-synced Scripture notes (`scripture_notes`, `/api/scripture-notes`) listed under Library → Saved, and account-synced highlights on every verse (`scripture_highlights`, `/api/scripture-highlights`; newest edit wins and removals sync). The Paragraphs layout uses real paragraph and poetry breaks generated from the public-domain World English Bible (`npm run scripture:paragraphs -- <eng-web-usfm-folder>` → `src/lib/bible-paragraphs.generated.ts`). Both tables ship via `migrations/2026-11-27_add_scripture_notes_and_highlights.sql` in `prestart`.

Formation lives entirely in Library → Formation with three tabs: My practices, Discover, and History. The Reflect Formation tab has been removed. Users can run several practices in parallel; each row shows its progress bar, today's status and circle avatars. Tapping a practice always opens that practice; there is no longer any auto-switch to the latest circle. The practice detail shows a single primary "today" action, a day list (done, current, locked, opens tomorrow) and a flat shared-circle surface with per-member progress, "Done today", re-shareable invite links (`challenge_circle_invite_links`, `POST /api/challenge-circles/by-id/[circleId]/invite-link`) and nudges. Failed saves show an inline error. Guests can browse and are prompted to sign in when they begin a practice. The Home card lists unfinished practices first and shows "+N more in progress". Beginning a practice is saved to the account immediately (`challenge_enrollments`, `POST`/`DELETE /api/challenges/enrollment`, exposed as `startedAt` on `GET /api/challenges`), so begun practices appear on every device before Day 1. Begins made offline wait in a per-account local queue and sync on the next load. Formation progress and enrollments are included in the account data export. Production applies `migrations/2026-11-27_add_formation_enrollments.sql` in `prestart`.

Floating notices and reading controls use the measured navigation clearance and safe-area insets. On mobile, bottom navigation stays out of the way until a pointer gesture that leaves a text field is complete.

Account's Focus intentions uses a vertical checklist with automatic saving and a three-selection maximum.

Appearance, Language, and Reading voice show feedback only for changes to their own settings.

Personal context is one Account page with visible privacy and answer-use controls, Quick Add, and one topic picker for current details and future goals. Answer-use changes save immediately. Quick Add saves only the note being added; other draft edits remain pending until saved.
16. ✅ Analytics (privacy-conscious, 50+ events)
17. ✅ Audio & Voice (TTS + voice input)
18. ✅ Mobile (Capacitor, iOS/Android)
19. ✅ Localization (comprehensive)
20. ✅ Database & Persistence (PostgreSQL plus local-first guest stores)
21. ✅ API Endpoints (71 route handlers at re-audit)
22. ✅ Configuration (Next.js, TypeScript, Capacitor)
23. ✅ Gratitude Lens (capture, timeline, sync, recap, and postcard styling)
24. ✅ Formation Milestones (quiet celebration and milestone history UI)
25. ✅ PWA Update Recovery (service-worker update prompt and refresh landing telemetry)

### ⚠️ PARTIALLY IMPLEMENTED / REQUIRES RELEASE VERIFICATION

- ⚠️ **Counsel check-ins** - permission data exists, but the complete request/response reminder workflow still needs confirmation or completion.
- ⚠️ **Native distribution** - platform contracts pass, but signed store builds, device push delivery, offline recovery, and store submission checks require release-environment verification.
- ⚠️ **Client architecture** - the main client shell remains over 34,000 lines and exceeds Babel's 500KB optimization threshold.

---

## KEY DISCREPANCIES: FEATURES.MD vs. ACTUAL CODE

| Feature | FEATURES.md Claims | Actual Implementation | Status |
|---------|------------------|----------------------|--------|
| Gratitude Lens | Full feature with timeline, gallery, postcards, photos | Local-first and account-synced implementation, including styled postcards | ✅ COMPLETE |
| Formation Milestones | Quiet acknowledgements shown | Celebration layer, milestone history, and analytics implemented | ✅ COMPLETE |
| Wisdom Check in Reflect | Included as "Wisdom Check for slowing down decisions" | Readiness flow and reflection journal implemented | ✅ COMPLETE |
| Counsel Check-ins | can_receive_checkins permission exists | Permission exists in DB, but check-in workflow not implemented | ❌ PLANNED |
| Manual Context "Enough Definition" | Full definition + future state tracking | Fully implemented with strategic signals | ✅ COMPLETE |
| Life mode (5th mode) | Full mode with diagnostics | Fully implemented | ✅ COMPLETE |
| Postcard styling (filters, overlays, stickers) | Styled visual gratitude sharing | Filters, overlays, stickers, emoji accents, and canvas export implemented | ✅ COMPLETE |

---

## TECHNICAL STACK

- **Frontend:** Next.js 16 (React 19, TypeScript)
- **Backend:** Next.js API Routes, Node.js
- **Database:** PostgreSQL (Neon)
- **AI:** OpenAI (GPT-4o-mini for chat, TTS for voice)
- **Auth:** NextAuth.js (Google OAuth provider)
- **Mobile:** Capacitor (iOS/Android)
- **Styling:** Tailwind CSS 4
- **State:** Local React state + server-side session
- **Notifications:** Web Push API + custom scheduling
- **Email:** Nodemailer/Resend (SMTP or API)
- **Routing:** Next.js App Router (dynamic routes, API routes)

---

## DEPLOYMENT & ENVIRONMENT

**Environment Variables Required:**
- `DATABASE_URL` - Neon PostgreSQL connection
- `OPENAI_API_KEY` - OpenAI API key
- `OPENAI_MODEL` - Model to use (defaults to gpt-4o-mini)
- `NEXTAUTH_SECRET` / `AUTH_SECRET` - Session secret
- `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` - Google OAuth credentials
- `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` - Web Push credentials
- `NEXT_PUBLIC_APP_URL` - App base URL
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` - Client-side VAPID key
- `ALETHEIA_RESEND_API_KEY` or SMTP settings - Email delivery
- `ANALYTICS_ADMIN_SECRET` - Protected analytics endpoint

---

## RECOMMENDATIONS FOR COMPLETION

### High Priority
1. **Decompose the client shell and measure startup bundles**
   - Extract product surfaces behind lazy client boundaries.
   - Separate shared domain types/utilities from UI modules so features can split cleanly.

2. **Verify Mobile Build & Distribution**
   - Test on Android emulator + real device
   - Test on iOS simulator + real device
   - Validate push notifications on both platforms
   - Check Google Play Store & App Store requirements

### Medium Priority (Polish)
3. **Complete Counsel Check-ins**
   - Build workflow for asking counsel for feedback on active decisions
   - Create notification for counsel to submit check-in
   - Display check-in history on decision timeline

4. **Verification & QA**
   - Test offline-first behavior for gratitude photos (local only)
   - Verify all notification types (daily wisdom, decision reminders, gratitude prompts)
   - Test all 11 languages + 13 Bible translations end-to-end
   - Verify analytics event tracking (50+ events)

### Low Priority (Future Enhancements)
7. **Advanced Features**
   - Implement app update prompts (PWA update detection)
   - Add formation milestone animations
   - Build decision pattern dashboard
   - Add reflection statistics/trends

---

## FILES SCANNED

**Key Source Files (100+):**
- `/src/app/layout.tsx`, `/src/app/page.tsx`
- `/src/components/aletheia-app.tsx` (34,000+ lines at re-audit)
- `/src/auth.ts`
- `/src/lib/` - 24 modules covering wisdom, decisions, notifications, auth, analytics, audio, etc.
- `/src/app/api/` - 71 route handlers covering product and operational features
- `/next.config.ts`, `/tsconfig.json`, `/capacitor.config.ts`
- Database schema in `/src/lib/db.ts` (43 guarded table declarations at re-audit)

**Configuration Files:**
- `package.json` - Dependencies (Next.js 16, React 19, NextAuth, Capacitor, Tailwind)
- `FEATURES.md` - Feature specification (used for comparison)

---

## CONCLUSION

**Aletheia is substantially feature-complete.** The core wisdom companion, decision tracking, counsel circle, gratitude, formation, personalization, and update-recovery systems are implemented. The primary gaps are client-shell modularity, counsel check-in completion, measurable accessibility coverage, and production mobile verification.

The app demonstrates strong attention to:
- Privacy-conscious design
- Accessibility (multilingual, voice support, theme options)
- Spiritual depth (guarded AI responses, biblical references)
- User data ownership (export, delete, local-first where appropriate)
- Mobile-first experience (Capacitor integration, PWA support)

**Recommended next step:** Decompose the client shell behind safe lazy boundaries, strengthen journey/accessibility release gates, and complete signed-device mobile verification before public launch.
