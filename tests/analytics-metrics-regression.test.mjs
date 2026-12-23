import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const analytics = readFileSync(new URL("../src/lib/analytics.ts", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../src/app/internal/analytics/analytics-dashboard.tsx", import.meta.url), "utf8");
const client = readFileSync(new URL("../src/components/aletheia-app.tsx", import.meta.url), "utf8");
const notificationReport = readFileSync(new URL("../src/lib/notification-delivery-report.ts", import.meta.url), "utf8");

test("human analytics excludes cron traffic and uses a real rolling 24-hour window", () => {
  assert.match(analytics, /COALESCE\(\$\{alias\}\.source, ''\) <> 'cron'/);
  assert.match(analytics, /SELECT 'events_24h',[\s\S]*?created_at >= now\(\) - interval '24 hours'/);
  assert.doesNotMatch(analytics, /SELECT 'events_24h', COUNT\(\*\)::int FROM analytics_events WHERE \$\{selectedDateFilter\}/);
});

test("analytics ingestion is idempotent and campaign attribution survives the landing URL", () => {
  const eventsRoute = readFileSync(new URL("../src/app/api/analytics/events/route.ts", import.meta.url), "utf8");
  assert.match(client, /eventId: crypto\.randomUUID\(\)/);
  assert.match(eventsRoute, /eventId\?: string/);
  assert.match(analytics, /ON CONFLICT \(id\) DO NOTHING/);
  assert.match(client, /ANALYTICS_ACQUISITION_SOURCE_KEY/);
  assert.match(client, /localStorage\.setItem\(ANALYTICS_ACQUISITION_SOURCE_KEY, current\)/);
});

test("time-series payloads are bounded to the configured dashboard windows", () => {
  assert.match(analytics, /export function analyticsSeriesRange/);
  assert.match(analytics, /buildUsageTrendQuery\(period, analyticsSeriesRange\(period, dateRange\)/);
  assert.match(analytics, /buildFeatureTrendQuery\(period, analyticsSeriesRange\(period, dateRange\)/);
  assert.match(analytics, /recent14StartSql/);
  assert.match(analytics, /recent30StartSql/);
});

test("journey funnel requires milestones to happen in sequence", () => {
  assert.match(analytics, /WITH scoped_events AS MATERIALIZED \([\s\S]*?event_name,\s+metadata[\s\S]*?FROM analytics_events/);
  assert.match(analytics, /MIN\(created_at\) AS opened_at[\s\S]*?event_name = 'app_opened'/);
  assert.match(analytics, /metadata->>'onboarding_required' = 'true'/);
  assert.match(analytics, /opened_at::date >= \$\{startDateSql\}/);
  assert.match(analytics, /onboarded_at >= opened_at/);
  assert.match(analytics, /asked_at >= onboarded_at/);
  assert.doesNotMatch(analytics, /CASE WHEN authenticated_at >= opened_at/);
});

test("onboarding analytics cohorts only eligible first-run people with stable variants", () => {
  assert.match(client, /onboarding_required: onboardingRequired/);
  assert.match(client, /analytics_schema_version: 3/);
  // First-run state must reflect the welcome gate too, otherwise no visitor ever enters the funnel.
  assert.match(client, /function isFirstRunVisitorForAnalytics\(\)[\s\S]*?shouldShowWelcomeGate\(\) \|\| shouldShowOnboarding\(\)/);
  assert.match(client, /onboardingRequired = isFirstRunVisitorForAnalytics\(\);/);
  assert.match(client, /assignExperimentVariant\(window\.localStorage, "activation_onboarding_v1"\)/);
  assert.match(client, /experiment: "activation_onboarding_v1"[\s\S]*?variant: onboardingVariant/);
  assert.doesNotMatch(client, /experiment: "whole_product_refinement_v1",\s*variant: "refined_information_architecture",\s*\}\);/);
});

test("people are counted once across signed-out and signed-in activity", () => {
  assert.match(analytics, /COALESCE\(resolved_events\.user_id, identity_map\.user_id, resolved_events\.anon_id, resolved_events\.session_id\) AS person_id/);
  assert.match(analytics, /const \[identityMap, internalExclusions\] = await Promise\.all\(\[\s+loadIdentityMap\(\),/);
  assert.match(analytics, /const resolvedEvents = buildResolvedEventsSql\(identityMap\)/);
  assert.match(analytics, /HAVING COUNT\(DISTINCT user_id\) = 1/);
  assert.match(analytics, /segments\.identity === "signed_in"\) filters\.push\(`\$\{alias\}\.account_id IS NOT NULL`\)/);
  assert.match(analytics, /segments\.identity === "anonymous"\) filters\.push\(`\$\{alias\}\.account_id IS NULL AND \$\{alias\}\.anon_id IS NOT NULL`\)/);
  assert.doesNotMatch(analytics, /COALESCE\(anon_id, user_id, session_id\)/);
  assert.doesNotMatch(analytics, /COALESCE\(user_id, anon_id, session_id\)/);
});

test("rates use matching subsets and never report missing data as 0%", () => {
  assert.match(analytics, /WHERE opened AND onboarded/);
  assert.match(analytics, /COUNT\(\*\) FILTER \(WHERE mature_30d AND retained_30d\)/);
  assert.match(analytics, /NULLIF\(COUNT\(\*\) FILTER \(WHERE mature_30d\), 0\)/);
  assert.match(analytics, /AS helpful_rate/);
  assert.doesNotMatch(analytics, /COALESCE\([^)]*helpful[^)]*, 0\)[^,]*AS helpful_rate/);
  assert.match(analytics, /playstore-google/);
  // Google's page renderers execute the app shell but are not people.
  assert.match(analytics, /google-read-aloud\|\^google\$/);
  assert.match(dashboard, /retention_30d_pct === null \? <span className="text-slate-400">Maturing<\/span>/);
  assert.match(dashboard, /function formatRateValue[\s\S]*?hasRateSample\(metric\) \? `\$\{metric\.rate\}%` : "—"/);
});

test("trend charts separate scales, mark partial periods, and experiments report significance", () => {
  assert.match(dashboard, /label: "Active people",[\s\S]*?axis: "secondary"/);
  assert.match(dashboard, /partialIndices=\{usagePartialIndices\}/);
  assert.match(dashboard, /compareProportions\(control, row\)/);
  assert.match(dashboard, /rangeMomentum\.peopleBase >= MIN_DAILY_PEOPLE_FOR_CHANGE_ALERT/);
  assert.match(dashboard, /pp vs previous period/);
});

test("growth trends are responsive and compare only complete, comparable periods", () => {
  assert.match(analytics, /total_users/);
  assert.match(dashboard, /new ResizeObserver/);
  assert.match(dashboard, /latestPeriodGrowth\(activeValues, partialIndices\)/);
  assert.match(dashboard, /function rollingWeekGrowth/);
  assert.match(dashboard, /<GrowthBarChart/);
  assert.match(dashboard, /Needs two complete \{unit\}s/);
});

test("notification blockers exclude accounts that never opted into push", () => {
  assert.match(notificationReport, /subscription_history AS/);
  assert.match(notificationReport, /COALESCE\(subscription_history\.total_subscription_count, 0\) > 0/);
  assert.match(notificationReport, /FROM push_subscriptions\s+ORDER BY user_id, updated_at DESC/);
});

test("retention measures return windows only after cohorts mature", () => {
  assert.match(analytics, /created_at \+ interval '14 days' <= LEAST/);
  assert.match(analytics, /created_at >= signup_cohorts\.signup_at \+ interval '7 days'/);
  assert.match(analytics, /created_at < signup_cohorts\.signup_at \+ interval '14 days'/);
  assert.match(analytics, /created_at \+ interval '37 days' <= LEAST/);
  assert.match(analytics, /created_at >= signup_cohorts\.signup_at \+ interval '30 days'/);
  assert.match(analytics, /created_at < signup_cohorts\.signup_at \+ interval '37 days'/);
});

test("dashboard exposes privacy-safe audience and product-health dimensions", () => {
  assert.match(analytics, /generatedAt: new Date\(\)\.toISOString\(\)/);
  assert.match(analytics, /'anonymous_only_devices_30d'/);
  // Active-account and anonymous-only counts use the same stitched identity as active people.
  assert.match(analytics, /'anonymous_only_devices_30d', COUNT\(DISTINCT analytics_events\.person_id\)[\s\S]*?analytics_events\.account_id IS NULL/);
  assert.match(analytics, /'identified_active_users_30d', COUNT\(DISTINCT analytics_events\.account_id\)/);
  assert.match(analytics, /'runtime' AS dimension/);
  assert.match(analytics, /const DEVICE_CLASS_SQL = `CASE WHEN \$\{NATIVE_RUNTIME_WITHOUT_DEVICE_HINT_SQL\} THEN 'unknown' ELSE COALESCE\(NULLIF\(metadata->>'device_class'/);
  // Native shells report their OS through the runtime because their user agent has no OS hint.
  assert.match(analytics, /const OS_FAMILY_SQL = `CASE metadata->>'runtime' WHEN 'ios_app' THEN 'ios' WHEN 'android_app' THEN 'android'/);
  assert.match(analytics, /const COUNTRY_SQL = `COALESCE\(NULLIF\(metadata->>'geo_country'/);
  assert.match(analytics, /const ACQUISITION_SQL = `COALESCE\(NULLIF\(source/);
  assert.match(analytics, /'device', \$\{DEVICE_CLASS_SQL\}/);
  assert.match(analytics, /'country', \$\{COUNTRY_SQL\}/);
  assert.match(analytics, /'acquisition', \$\{ACQUISITION_SQL\}/);
  assert.match(analytics, /'returning_rate' AS metric/);
  assert.match(analytics, /'activation_rate'/);
  assert.match(analytics, /'eligible_activation_rate'/);
  assert.match(analytics, /'outcome_response_rate'/);
  assert.match(analytics, /'positive_outcome_rate'/);
  assert.match(analytics, /'impact_rate'/);
  assert.match(analytics, /feature_destinations.*feature_destination_opened/);
  assert.match(analytics, /audienceBreakdowns: audienceBreakdownRows/);
  assert.match(analytics, /growthMetrics: growthMetricRows/);
});

test("cached summaries preserve their computation timestamp", () => {
  const summaryRoute = readFileSync(new URL("../src/app/api/analytics/summary/route.ts", import.meta.url), "utf8");
  assert.doesNotMatch(summaryRoute, /generatedAt:\s*new Date\(\)\.toISOString\(\)/);
  assert.match(summaryRoute, /servedAt:\s*new Date\(\)\.toISOString\(\)/);
});

test("dashboard reports impact experiments and diagnosable authentication failures", () => {
  assert.match(analytics, /event_name IN \('answer_feedback', 'meaningful_outcome_recorded'\)/);
  assert.match(analytics, /impactBreakdowns: impactBreakdownRows/);
  assert.match(analytics, /WITH exposures AS[\s\S]*?event_name = 'experiment_exposed'/);
  assert.match(analytics, /conversions\.created_at >= exposures\.exposed_at/);
  assert.match(analytics, /exposures\.experiment = 'activation_onboarding_v1'[\s\S]*?conversions\.event_name = 'onboarding_completed'/);
  assert.match(analytics, /conversions\.event_name = 'experiment_converted'[\s\S]*?conversions\.metadata->>'experiment' = exposures\.experiment[\s\S]*?conversions\.metadata->>'variant' = exposures\.variant/);
  assert.match(analytics, /metadata->>'variant' <> 'unassigned'/);
  assert.match(analytics, /COALESCE\(metadata->>'eligible', 'true'\) = 'true'/);
  assert.match(analytics, /experiments: experimentRows/);
  assert.match(analytics, /authFailures30d: authFailureRows/);
  assert.match(analytics, /metadata->>'method'/);
  assert.match(analytics, /metadata->>'reason'/);
  assert.match(analytics, /NULLIF\(metadata->>'runtime', ''\)/);
  assert.match(dashboard, /<th className="pb-2">Platform<\/th>/);
});

test("dashboard turns measurements into prioritized actions without double-counting active people", () => {
  assert.match(dashboard, /function buildDashboardInsights/);
  assert.match(dashboard, /Decision briefing/);
  assert.match(dashboard, /conversion_from_previous_pct/);
  assert.match(dashboard, /averageUsers:[\s\S]*?unique_people/);
  assert.doesNotMatch(dashboard, /totals\.users/);
  assert.match(dashboard, /setSelectedPeriod/);
  assert.match(dashboard, /Intl\.DateTimeFormat\("en-GB"/);
  assert.match(dashboard, /onPointerMove=\{inspectPointer\}/);
  assert.match(dashboard, /onKeyDown=\{inspectWithKeyboard\}/);
  assert.match(dashboard, /Hover, drag, or use the arrow keys to inspect values/);
  assert.match(dashboard, /buildFeatureSeries\(featureRows, usageRows\.map/);
  assert.match(dashboard, /No activity was recorded for this chart/);
  assert.match(dashboard, /Measurement coverage/);
  assert.match(dashboard, /rangeDraft\.startDate > rangeDraft\.endDate/);
  assert.doesNotMatch(dashboard, /Promise\.all\(\[[\s\S]*?analytics\/summary[\s\S]*?notification-delivery-report/);
  assert.match(dashboard, /void hydrateNotificationDeliveryReport\(token\)/);
});

test("dashboard uses focused views and defers operational diagnostics", () => {
  assert.match(dashboard, /type DashboardView = "overview" \| "audience" \| "engagement" \| "journeys" \| "operations"/);
  assert.match(dashboard, /aria-label="Analytics sections"/);
  assert.match(dashboard, /selectedView === "operations"/);
  assert.match(dashboard, /payload\.notificationDeliveryReport === undefined/);
  assert.match(dashboard, /<details[\s\S]*?open=\{!payload\}/);
  assert.match(dashboard, /<option value="all">All time<\/option>/);
  assert.match(dashboard, /const startDate = "1970-01-01"/);
  assert.match(dashboard, /Account directory/);
  assert.match(dashboard, /\/api\/internal\/users/);
  assert.doesNotMatch(dashboard, /href="\/internal\/users"/);
});

test("dashboard supports comparison, segmentation, targets, drill-down, sharing, attribution, and coverage", () => {
  assert.match(dashboard, /formatComparison/);
  assert.match(dashboard, /Trend segment filters/);
  assert.match(dashboard, /Contributors for/);
  assert.match(dashboard, /Targets and alerts/);
  assert.match(dashboard, /Export CSV/);
  assert.match(dashboard, /Save view/);
  assert.match(dashboard, /Share snapshot/);
  assert.match(dashboard, /releaseAnnotations/);
  assert.match(dashboard, /Acquisition to retention/);
  assert.match(dashboard, /Event instrumentation coverage/);
  assert.match(analytics, /function segmentFilterWhere/);
  assert.match(analytics, /acquisitionRetention: acquisitionRetentionRows/);
  assert.match(analytics, /eventCoverage: \[\.\.\.ALLOWED_EVENTS\]/);
});

test("all-time analytics starts at real data and the admin secret can persist on-device", () => {
  assert.match(analytics, /requestedDateRange\.startDate === "1970-01-01"/);
  assert.match(analytics, /SELECT MIN\(observed_date\)::text AS earliest_date/);
  assert.match(dashboard, /PERSISTENT_SECRET_KEY/);
  assert.match(dashboard, /window\.localStorage\.setItem\(PERSISTENT_SECRET_KEY, token\)/);
  assert.match(dashboard, /Remember secret on this device/);
  assert.match(dashboard, /Forget saved secret/);
});

test("mode-fit calibration events are accepted and reported without question text", () => {
  assert.match(analytics, /"mode_fit_prediction"/);
  assert.match(analytics, /"mode_fit_outcome"/);
  assert.match(analytics, /export async function modeFitCalibrationSummary/);
  assert.match(analytics, /metadata->>'prediction_id'/);
  assert.match(analytics, /false-switch guardrails/);
  const calibration = analytics.slice(analytics.indexOf("export async function modeFitCalibrationSummary"));
  assert.doesNotMatch(calibration, /metadata->>'question'|metadata->>'answer'/);
});

test("geography and local-time rhythm are captured from device time zones and reported honestly", () => {
  const eventsRoute = readFileSync(new URL("../src/app/api/analytics/events/route.ts", import.meta.url), "utf8");
  const summaryRoute = readFileSync(new URL("../src/app/api/analytics/summary/route.ts", import.meta.url), "utf8");
  assert.match(client, /time_zone: currentTimeZone\(\)/);
  assert.match(eventsRoute, /countryFromTimeZone\(timeZone\)/);
  assert.match(eventsRoute, /geo_source:/);
  // Collection and reporting must agree on whether geo enrichment is on.
  assert.match(eventsRoute, /isGeoEnrichmentEnabled\(\)/);
  assert.match(summaryRoute, /isGeoEnrichmentEnabled\(\)/);
  assert.match(analytics, /function buildUsageRhythmQuery[\s\S]*?pg_timezone_names/);
  assert.match(analytics, /function buildSegmentPerformanceQuery/);
  assert.match(analytics, /segmentPerformance:/);
  assert.match(analytics, /usageRhythm:/);
  // Time-zone countries are estimates of the device clock setting, not verified locations.
  assert.match(analytics, /metadata->>'geo_source' = 'time_zone'/);
  assert.match(analytics, /COUNT\(\*\) FILTER \(WHERE primary_values\.inferred\)::int AS inferred/);
  assert.match(dashboard, /not a verified location/);
  assert.match(dashboard, /segmentFindingName\(segmentRows, largestGap\.dimension/);
  assert.match(dashboard, /segmentFindingName\(segmentPerformanceRows, finding\.dimension/);
  assert.doesNotMatch(dashboard, /Country and region are derived from trusted proxy headers when available\./);
  assert.match(dashboard, /segmentFindings\(/);
  assert.match(dashboard, /Working well/);
  assert.match(dashboard, /When people use Aletheia/);
  assert.doesNotMatch(dashboard, /retention_pct \?\? 0\}%/);
});

test("dashboard storage is restored after mount so server and client render the same markup", () => {
  assert.doesNotMatch(dashboard, /useState(?:<[^>]+>)?\(\s*\(\)\s*=>[^;]*?(?:localStorage|sessionStorage)/);
});

test("habit metrics use complete days, mature cohorts and first-ever visits", () => {
  // Stickiness never counts today, which is still in progress.
  assert.match(analytics, /export function buildStickinessQuery[\s\S]*?LEAST\(current_date - 1, \$\{endDateSql\}::date\) AS as_of/);
  // A retention cell only counts members whose full week has elapsed.
  assert.match(analytics, /export function buildRetentionGridQuery[\s\S]*?\(offsets\.week_offset \+ 1\) \* interval '7 days' <= cutoff\.at AS eligible/);
  // New people are measured against the all-time first visit, not the first visit inside the range.
  assert.match(analytics, /export function buildUsageTrendQuery[\s\S]*?first_seen AS \([\s\S]*?AS new_people/);
  assert.match(analytics, /stickiness: stickinessRows/);
  assert.match(analytics, /retentionGrid: retentionGridRows/);
  assert.match(dashboard, /summarizeRetentionGrid\(payload\?\.retentionGrid/);
  assert.match(dashboard, /<StackedBarChart/);
  assert.match(dashboard, /Do people come back\?/);
  assert.match(dashboard, /How to read this dashboard/);
  assert.match(dashboard, /It never means zero\./);
});

test("push reach counts native app devices, not only web push subscriptions", () => {
  assert.match(notificationReport, /native_devices AS \([\s\S]*?FROM native_push_devices/);
  assert.match(notificationReport, /usersReachable \+= countIf\(row\.activeSubscriptionCount > 0 \|\| row\.activeNativeDeviceCount > 0\)/);
  assert.match(notificationReport, /const \w+ = !hasActiveSubscription && !hasNativeDevice\s+\? \("no active subscription"/);
  assert.match(dashboard, /notificationReportSummary\.usersReachable \?\? notificationReportSummary\.usersWithActiveSubscriptions/);
});

test("reminder opt-in is measured: explicit enables, blockers and readable failure causes", () => {
  // notification_enabled was dropped from the subscribe route; it is now sent only on an explicit, successful enable.
  assert.match(client, /trackClientEvent\("notification_enabled", \{\s+channel: "web"/);
  assert.match(client, /if \(silent\) \{\s+trackClientEvent\("notification_self_healed", \{ trigger: "native_register" \}\);\s+\} else \{\s+trackClientEvent\("notification_enabled", \{ platform, channel: "native" \}\);/);
  assert.match(client, /if \(!silent\) trackClientEvent\("notification_enable_failed", \{ reason: "permission_denied", platform \}\)/);
  // Exposure records what blocked the person; automatic time-zone syncs are not counted as user choices.
  assert.match(client, /notification_blocker: notificationEnableBlocker\(/);
  assert.match(client, /void updateNotificationTiming\(patch, "auto_timezone"\)/);
  // Client failures have no server code, so the cause falls back to the client reason.
  assert.match(analytics, /COALESCE\(NULLIF\(metadata->>'server_error_code', ''\), NULLIF\(metadata->>'reason', ''\), 'unknown'\)/);
  assert.match(analytics, /export function buildNotificationOptInQuery[\s\S]*?'blocker:' \|\|/);
  assert.match(analytics, /notificationOptIn: notificationOptInRows/);
  assert.match(dashboard, /summarizeNotificationOptIn\(payload\?\.notificationOptIn\)/);
});

test("emitted analytics events are accepted and signed-in actions are not double-counted", () => {
  for (const eventName of [
    "auth_password_reset_completed",
    "auth_password_reset_requested",
    "biometric_reenable_card_dismissed",
    "biometric_reenable_card_enable",
    "challenge_circle_declined",
    "challenge_circle_updated",
    "challenge_day_postcard_shared",
    "challenge_day_shared",
    "challenge_shared",
    "challenge_started",
    "counsel_contact_removed",
    "counsel_summary_next_action",
    "focus_intentions_updated",
    "home_section_changed",
    "journal_reflection_added",
    "mode_auto_fit_toggled",
    "notification_foreground_discarded",
    "notification_foreground_received",
    "notification_prompt_shown",
    "notification_prompt_cta_clicked",
    "notification_prompt_dismissed",
    "notification_reenable_card_dismissed",
    "notification_reenable_card_enable",
    "scripture_memory_saved",
    "support_mission_clicked",
    "wisdom_postcard_shared",
  ]) {
    assert.match(analytics, new RegExp(`"${eventName}"`), `${eventName} must be allowed by trackEvent`);
  }
  // Server routes own persisted signed-in action events; the client must not emit a second copy.
  assert.doesNotMatch(client, /trackClientEvent\("decision_created"/);
  assert.doesNotMatch(client, /trackClientEvent\("journal_entry_created"/);
  assert.doesNotMatch(client, /trackClientEvent\("challenge_day_marked_complete"/);
  const challengeRoute = readFileSync(new URL("../src/app/api/challenges/complete/route.ts", import.meta.url), "utf8");
  const circleRoute = readFileSync(new URL("../src/app/api/challenge-circles/by-id/[circleId]/days/complete/route.ts", import.meta.url), "utf8");
  assert.match(challengeRoute, /eventName: "challenge_day_marked_complete"/);
  assert.match(circleRoute, /eventName: "challenge_day_marked_complete"/);
});

test("analytics query accuracy guards stay in place", () => {
  // Emulator traffic is excluded from human analytics.
  assert.match(analytics, /sdk_gphone\|emulator\|generic_x86\|android sdk built/);
  // Plain view changes are not friction; only account reopens are.
  assert.match(analytics, /event_name = 'app_view_changed' AND metadata->>'to_view' = 'account'/);
  // Segment filters use the same device/country classifiers as the breakdowns.
  assert.match(analytics, /qualifyAnalyticsSql\(DEVICE_CLASS_SQL, alias\)/);
  assert.match(analytics, /qualifyAnalyticsSql\(COUNTRY_SQL, alias\)/);
  // Acquisition sources only attribute app opens, never server/cron events.
  assert.match(analytics, /WHERE event_name = 'app_opened'[\s\S]*?GROUP BY COALESCE\(NULLIF\(source, ''\), 'direct'\)/);
  // Cron-only events still count as observed for instrumentation coverage.
  assert.match(analytics, /COALESCE\(analytics_events\.source, ''\) = 'cron'/);
  // Release annotations require a real build identifier, never a placeholder per-day release.
  assert.match(analytics, /NULLIF\(analytics_events\.metadata->>'build_id', ''\)/);
  assert.match(client, /build_id: BUILD_ID/);
  assert.doesNotMatch(analytics, /NULLIF\(metadata->>'build_version', ''\), 'release'\)/);
  // Only genuinely positive outcomes count toward positive outcome rates.
  assert.match(analytics, /meaningful_outcome_recorded' AND metadata->>'outcome' IN \('clearer', 'calmer', 'acted'\)/);
  // Partial buckets are detected against the bounded trend window, not the full selected range.
  assert.match(dashboard, /boundedSeriesRange\(period, payload\?\.selectedRange \?\? appliedRange\)/);
  // Chart and range date labels are rendered in UTC so negative-offset browsers do not shift days.
  assert.match(dashboard, /formatPeriodBucket[\s\S]*?timeZone: "UTC"/);
  // Internal/staff accounts and their unambiguous devices are excluded via configuration.
  assert.match(analytics, /ANALYTICS_INTERNAL_EMAILS/);
  assert.match(analytics, /ANALYTICS_INTERNAL_USER_IDS/);
  const eventsRoute = readFileSync(new URL("../src/app/api/analytics/events/route.ts", import.meta.url), "utf8");
  assert.match(eventsRoute, /isInternalAnalyticsUser\(user\) \? "internal" : traffic\.source/);
});

test("growth conversion prompts and referral attribution are wired", () => {
  // Post-value account prompt is not suppressed by a young session or by a toast timeout.
  assert.match(client, /bypassMinEngagement: options\?\.bypassMinEngagement \?\? true/);
  assert.match(client, /closeReason === "manual"/);
  assert.match(client, /isPromptNotice \? 15000 : 6500/);
  // Inline answer sign-in CTA records the same conversion event as the prompt.
  assert.match(client, /prompt_reason: "inline_guest_answer", surface: "answer_card"/);
  // Signed-in answerers get a one-time reminder opt-in prompt.
  assert.match(client, /scheduleReminderPrompt\(/);
  assert.match(client, /notification_prompt_shown/);
  assert.match(client, /notification_prompt_cta_clicked/);
  assert.match(client, /label: ts\("enableNotifications"\)/);
  assert.match(analytics, /"notification_prompt_shown"/);
  // Outbound share links carry campaign attribution so referral traffic is measurable.
  assert.match(client, /utm_source: "share"/);
  assert.match(client, /utm_medium: safeChannel/);
  assert.match(client, /utm_content: safePlacement/);
  assert.match(client, /const shareUrl = aletheiaShareUrl\(placement, channel\)/);
  assert.match(client, /sharePlatformUrl\(channel, shareUrl\)/);
});

test("analytics reads are throttled so a dashboard load cannot exhaust the shared DB pool", () => {
  const db = readFileSync(new URL("../src/lib/db.ts", import.meta.url), "utf8");
  // Every reporting read goes through the process-wide limiter, which always leaves pool connections for the app.
  assert.match(analytics, /import \{ dbPoolMax, many as dbMany, run \} from "@\/lib\/db"/);
  assert.match(analytics, /createConcurrencyLimiter\(\s+Math\.min\(dbPoolMax - 1,/);
  assert.match(analytics, /return analyticsQueryLimit\(\(\) => dbMany<T>\(sql, \.\.\.params\)\)/);
  assert.match(analytics, /export const analyticsSummary = coalesceInFlight\(/);
  assert.match(analytics, /ANALYTICS_SUMMARY_CACHE_MS \?\? 60_000/);
  assert.match(analytics, /analyticsSummaryCache\.set/);
  assert.match(db, /max: dbPoolMax,/);
  assert.match(db, /"timeout exceeded when trying to connect"/);
  assert.match(dashboard, /if \(refreshInFlight\) \{\s+return;\s+\}/);
  assert.match(dashboard, /if \(document\.visibilityState !== "hidden"\) \{\s+void refresh\(\);/);
});
