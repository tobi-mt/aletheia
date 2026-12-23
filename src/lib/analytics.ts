import { headers } from "next/headers";
import { dbPoolMax, many as dbMany, run } from "@/lib/db";
import { coalesceInFlight, createConcurrencyLimiter } from "@/lib/concurrency-limit";
import { getNotificationHealthSnapshot, getVapidKeyPairStatus } from "@/lib/notifications";
import { boundedSeriesRange } from "@/lib/analytics-stats";

// One dashboard load fans out ~50 reporting queries. Admitting them all at once queued them inside
// pg-pool, where waiting counts toward connectionTimeoutMillis, so overlapping loads failed with
// "timeout exceeded when trying to connect" and starved app traffic sharing the pool. Reporting
// reads now queue here, process-wide, and always leave pool connections free for the app.
const configuredAnalyticsConcurrency = Number(process.env.ANALYTICS_DB_CONCURRENCY ?? 4);
const analyticsQueryLimit = createConcurrencyLimiter(
  Math.min(dbPoolMax - 1, Number.isFinite(configuredAnalyticsConcurrency) ? configuredAnalyticsConcurrency : 4)
);

function many<T extends Record<string, unknown>>(sql: string, ...params: unknown[]) {
  return analyticsQueryLimit(() => dbMany<T>(sql, ...params));
}

const ALLOWED_EVENTS = new Set([
  "app_opened",
  "app_installed",
  "app_update_overlay_shown",
  "app_update_refresh_landed",
  "app_view_changed",
  "answer_feedback",
  "answer_followup_asked",
  "answer_saved_or_acted",
  "meaningful_outcome_recorded",
  "return_path_selected",
  "experiment_exposed",
  "experiment_converted",
  "answer_abandoned_after_generation",
  "app_shared",
  "avatar_updated",
  "auth_signin_started",
  "auth_prompt_shown",
  "auth_prompt_dismissed",
  "auth_prompt_cta_clicked",
  "auth_failure",
  "auth_email_login_success",
  "auth_email_register_success",
  "auth_google_success",
  "auth_apple_success",
  "auth_password_reset_requested",
  "auth_password_reset_completed",
  "auth_logout",
  "bible_translation_changed",
  "biometric_reenable_card_dismissed",
  "biometric_reenable_card_enable",
  "chat_question_sent",
  "question_asked",
  "counsel_contact_added_local",
  "counsel_contact_created",
  "counsel_contact_removed",
  "counsel_summary_created",
  "counsel_summary_next_action",
  "counsel_decision_shared",
  "counsel_decisions_bulk_shared",
  "challenge_circle_created",
  "challenge_circle_joined",
  "challenge_circle_declined",
  "challenge_circle_updated",
  "challenge_circle_nudged",
  "challenge_day_marked_complete",
  "challenge_day_postcard_shared",
  "challenge_day_shared",
  "challenge_shared",
  "challenge_started",
  "decision_created_local",
  "decision_created",
  "decision_revisited",
  "decision_updated",
  "disclosure_section_toggled",
  "error_seen",
  "feature_destination_opened",
  "focus_intentions_updated",
  "gratitude_entry_created",
  "gratitude_entry_deleted",
  "gratitude_postcard_shared",
  "gratitude_reflection_prompt_used",
  "account_delete_completed",
  "account_delete_requested",
  "data_export_requested",
  "issue_reported",
  "journal_entry_created_local",
  "journal_entry_created",
  "journal_reflection_added",
  "language_changed",
  "listen_preview_processed",
  "listen_recognition_completed",
  "listen_recognition_failed",
  "listen_help_used",
  "mode_auto_fit_toggled",
  "milestone_celebration_shown",
  "milestone_celebration_triggered",
  "notification_disabled",
  "notification_daily_checked",
  "notification_enabled",
  "notification_enable_failed",
  "notification_foreground_discarded",
  "notification_foreground_received",
  "notification_prompt_shown",
  "notification_prompt_cta_clicked",
  "notification_prompt_dismissed",
  "notification_reenable_card_dismissed",
  "notification_reenable_card_enable",
  "notification_self_healed",
  "notification_self_heal_failed",
  "notification_clicked",
  "notification_timing_updated",
  "notification_test_sent",
  "gate_hit_notifications",
  "home_section_changed",
  "onboarding_completed",
  "guided_journey_presented",
  "guided_journey_dismissed",
  "guided_journey_actioned",
  "pwa_install_prompt_available",
  "pwa_install_prompt_outcome",
  "read_aloud_started",
  "rule_created",
  "rule_created_local",
  "scripture_opened",
  "scripture_memory_saved",
  "share_started",
  "support_mission_clicked",
  "theme_changed",
  "today_card_carried",
  "wisdom_mode_selected",
  "mode_semantic_classification_completed",
  "mode_better_fit_started",
  "mode_better_fit_accepted",
  "mode_better_fit_declined",
  "mode_better_fit_suppressed_by_preference",
  "mode_fit_prediction",
  "mode_fit_outcome",
  "wisdom_intelligence_completed",
  "wisdom_quality_gate_failed",
  "wisdom_routing_fallback",
  "wisdom_postcard_shared",
]);

type AnalyticsMetadata = Record<string, string | number | boolean | null>;

type NotificationHealthSummary = {
  enabledSubscriptions: number;
  dueNow: number;
  scanned: number;
  unauthorizedHits: number;
  hourUtc: number;
  generatedAt: string;
  cronSecretConfigured: boolean;
  cronHealthy: boolean;
  cronStatus: "missing_secret" | "stale" | "healthy";
  lastDailyCheckedAt: string | null;
  lastDailyCheckedMinutesAgo: number | null;
  vapidConfigured: boolean;
  vapidKeyPairValid: boolean;
  vapidSubjectConfigured: boolean;
  vapidPublicKeyConfigured: boolean;
  vapidReason: string;
  recommendedAction: "fix_vapid" | "check_cron" | "subscribe" | "none";
};

type AnalyticsPeriod = "daily" | "weekly" | "monthly" | "yearly";

type TimeSeriesRow = {
  bucket_start: string;
  bucket_label: string;
  events: number;
  unique_people: number;
  new_users: number;
  total_users: number;
  new_people: number;
};

type FeatureTrendRow = {
  bucket_start: string;
  bucket_label: string;
  feature: string;
  event_name: string;
  actions: number;
  unique_people: number;
};

export type NotificationOptInRow = {
  step: string;
  people: number;
};

/**
 * Reminder opt-in funnel: who opened notification settings, what blocked them at that moment,
 * and who went on to enable reminders, all within the selected range.
 */
export function buildNotificationOptInQuery(resolvedEvents: string, selectedDateFilter: string, trafficFilter: string) {
  return `WITH scoped AS (
      SELECT person_id, event_name, metadata
      FROM ${resolvedEvents} AS analytics_events
      WHERE ${selectedDateFilter}
        AND ${trafficFilter}
        AND (
          (event_name = 'feature_destination_opened' AND metadata->>'destination' = 'notifications')
          OR event_name IN ('gate_hit_notifications', 'notification_enabled')
        )
    )
    SELECT 'opened_settings' AS step, COUNT(DISTINCT person_id)::int AS people
      FROM scoped WHERE event_name = 'feature_destination_opened'
    UNION ALL
    SELECT 'blocker:' || COALESCE(NULLIF(metadata->>'notification_blocker', ''), 'not_recorded'), COUNT(DISTINCT person_id)::int
      FROM scoped WHERE event_name = 'feature_destination_opened'
      GROUP BY COALESCE(NULLIF(metadata->>'notification_blocker', ''), 'not_recorded')
    UNION ALL
    SELECT 'sign_in_clicked', COUNT(DISTINCT person_id)::int FROM scoped WHERE event_name = 'gate_hit_notifications'
    UNION ALL
    SELECT 'enabled', COUNT(DISTINCT person_id)::int FROM scoped WHERE event_name = 'notification_enabled'`;
}

type NotificationSyncFailureCauseRow = {
  cause: string;
  count: number;
  unique_people: number;
};

type NotificationSyncFailureTrendRow = {
  day: string;
  cause: string;
  count: number;
  total_count: number;
};

type CohortBreakdownRow = {
  cohort: string;
  signups: number;
  retained: number;
  retention_pct: number;
};

type AnalyticsDateRange = {
  startDate: string;
  endDate: string;
};

const AUTOMATION_USER_AGENT_PATTERN =
  "headlesschrome|lighthouse|bot|spider|crawler|curl|wget|python-requests|uptime|monitor|playwright|puppeteer|selenium|playstore-google|googleother|google-inspectiontool|facebookexternalhit|google-read-aloud|^google$|sdk_gphone|emulator|generic_x86|android sdk built";
const TEST_SOURCE_PATTERN = "test|qa|e2e|automation|playwright|cypress|loadtest|stress";

const TIME_SERIES_CONFIG: Record<AnalyticsPeriod, { unit: "day" | "week" | "month" | "year"; points: number }> = {
  daily: { unit: "day", points: 30 },
  weekly: { unit: "week", points: 12 },
  monthly: { unit: "month", points: 12 },
  yearly: { unit: "year", points: 5 },
};

// Canonical person identity: anonymous device activity is attributed to the account most recently
// seen on that device, so someone who browses signed-out and later signs in is counted once.
// The map is loaded once per summary and inlined so every query shares one identity snapshot.
async function loadIdentityMap() {
  const rows = await many<{ anon_id: string; user_id: string }>(
    `WITH unambiguous_devices AS (
       SELECT anon_id
       FROM analytics_events
       WHERE anon_id IS NOT NULL AND user_id IS NOT NULL
       GROUP BY anon_id
       HAVING COUNT(DISTINCT user_id) = 1
     )
     SELECT DISTINCT ON (analytics_events.anon_id)
            analytics_events.anon_id,
            analytics_events.user_id
     FROM analytics_events
     JOIN unambiguous_devices ON unambiguous_devices.anon_id = analytics_events.anon_id
     WHERE analytics_events.user_id IS NOT NULL
     ORDER BY analytics_events.anon_id, analytics_events.created_at DESC`
  );
  return Object.fromEntries(rows.map((row) => [row.anon_id, row.user_id]));
}

// Shared audience classifiers over an app-open row exposing metadata, source, and user_agent ('' when null).
const RUNTIME_SQL = `COALESCE(NULLIF(metadata->>'runtime', ''), CASE WHEN metadata->>'standalone' = 'true' THEN 'pwa' ELSE 'unknown' END)`;
// Native HTTP clients send a CFNetwork/Dalvik/okhttp-style user agent with no browser or device
// hint (not even Mozilla/), so earlier events stored os_family 'other' and device_class
// 'desktop'/'tablet'. Correct those at read time from the runtime.
const NATIVE_RUNTIME_WITHOUT_DEVICE_HINT_SQL = `metadata->>'runtime' IN ('ios_app', 'android_app') AND user_agent !~* 'mozilla|iphone|ipod|ipad|mobile|tablet|kindle|silk'`;
const DEVICE_CLASS_SQL = `CASE WHEN ${NATIVE_RUNTIME_WITHOUT_DEVICE_HINT_SQL} THEN 'unknown' ELSE COALESCE(NULLIF(metadata->>'device_class', ''), CASE
           WHEN user_agent ~* 'ipad|tablet|kindle|silk' OR (user_agent ~* 'android' AND user_agent !~* 'mobile') THEN 'tablet'
           WHEN user_agent ~* 'iphone|ipod|android|mobile' THEN 'mobile'
           WHEN user_agent <> '' THEN 'desktop'
           ELSE 'unknown' END) END`;
const OS_FAMILY_SQL = `CASE metadata->>'runtime' WHEN 'ios_app' THEN 'ios' WHEN 'android_app' THEN 'android' ELSE COALESCE(NULLIF(metadata->>'os_family', ''), CASE
           WHEN user_agent ~* 'iphone|ipad|ipod' THEN 'ios'
           WHEN user_agent ~* 'android' THEN 'android'
           WHEN user_agent ~* 'windows' THEN 'windows'
           WHEN user_agent ~* 'mac os|macintosh' THEN 'macos'
           WHEN user_agent ~* 'linux|x11' THEN 'linux'
           ELSE 'other' END) END`;
const COUNTRY_SQL = `COALESCE(NULLIF(metadata->>'geo_country', ''), 'unknown')`;
const COUNTRY_INFERRED_SQL = `(NULLIF(metadata->>'geo_country', '') IS NOT NULL AND metadata->>'geo_source' = 'time_zone')`;
const ACQUISITION_SQL = `COALESCE(NULLIF(source, ''), 'direct')`;
const ACTIVATION_EVENTS_SQL = `'question_asked', 'chat_question_sent', 'decision_created', 'decision_created_local', 'journal_entry_created', 'journal_entry_created_local', 'gratitude_entry_created', 'scripture_opened'`;

export function buildSegmentPerformanceQuery(resolvedEvents: string, dateFilter: string, trafficFilter: string) {
  return `WITH range_events AS MATERIALIZED (
       SELECT person_id, event_name, created_at, metadata, source, COALESCE(user_agent, '') AS user_agent
       FROM ${resolvedEvents} AS analytics_events
       WHERE ${dateFilter} AND ${trafficFilter} AND person_id IS NOT NULL
     ), people AS (
       SELECT person_id,
              COUNT(DISTINCT created_at::date) AS active_days,
              BOOL_OR(event_name IN (${ACTIVATION_EVENTS_SQL})) AS activated
       FROM range_events
       GROUP BY person_id
     ), opens AS (
       -- inferred marks a country that only came from the device time zone, never from network geo headers.
       SELECT person_id, 'country' AS dimension, ${COUNTRY_SQL} AS value, ${COUNTRY_INFERRED_SQL} AS inferred FROM range_events WHERE event_name = 'app_opened'
       UNION ALL SELECT person_id, 'runtime', ${RUNTIME_SQL}, FALSE FROM range_events WHERE event_name = 'app_opened'
       UNION ALL SELECT person_id, 'device', ${DEVICE_CLASS_SQL}, FALSE FROM range_events WHERE event_name = 'app_opened'
       UNION ALL SELECT person_id, 'os', ${OS_FAMILY_SQL}, FALSE FROM range_events WHERE event_name = 'app_opened'
       UNION ALL SELECT person_id, 'acquisition', ${ACQUISITION_SQL}, FALSE FROM range_events WHERE event_name = 'app_opened'
     ), primary_values AS (
       -- One value per person and dimension: the most frequent known value, so people are never double-counted.
       SELECT DISTINCT ON (person_id, dimension) person_id, dimension, value, inferred
       FROM (SELECT person_id, dimension, value, COUNT(*) AS opens, BOOL_AND(inferred) AS inferred FROM opens GROUP BY person_id, dimension, value) counted
       ORDER BY person_id, dimension, (value IN ('unknown', 'other')) ASC, opens DESC, value ASC
     )
     SELECT primary_values.dimension,
            primary_values.value,
            COUNT(*)::int AS people,
            COUNT(*) FILTER (WHERE primary_values.inferred)::int AS inferred,
            COUNT(*) FILTER (WHERE people.activated)::int AS activated,
            COUNT(*) FILTER (WHERE people.active_days >= 2)::int AS returned
     FROM primary_values
     JOIN people ON people.person_id = primary_values.person_id
     GROUP BY primary_values.dimension, primary_values.value
     ORDER BY primary_values.dimension ASC, people DESC, primary_values.value ASC`;
}

// Daily, weekly and monthly active people over the trailing 28 complete days ending at the range end
// (never today, which is still in progress), plus the 28 days before that for comparison.
export function buildStickinessQuery(resolvedEvents: string, trafficFilter: string, endDateSql: string) {
  return `WITH anchors AS (
       SELECT 'current' AS window_name, LEAST(current_date - 1, ${endDateSql}::date) AS as_of
       UNION ALL SELECT 'previous', LEAST(current_date - 1, ${endDateSql}::date) - 28
     ), person_days AS MATERIALIZED (
       SELECT DISTINCT analytics_events.person_id, analytics_events.created_at::date AS day
       FROM ${resolvedEvents} AS analytics_events
       WHERE ${trafficFilter}
         AND analytics_events.person_id IS NOT NULL
         AND analytics_events.created_at::date BETWEEN LEAST(current_date - 1, ${endDateSql}::date) - 55 AND LEAST(current_date - 1, ${endDateSql}::date)
     ), daily AS (
       SELECT anchors.window_name, days.day, COUNT(person_days.person_id)::int AS people
       FROM anchors
       CROSS JOIN LATERAL generate_series(anchors.as_of - 27, anchors.as_of, interval '1 day') AS days(day)
       LEFT JOIN person_days ON person_days.day = days.day::date
       GROUP BY anchors.window_name, days.day
     )
     SELECT anchors.window_name,
            anchors.as_of::text AS as_of,
            (SELECT ROUND(AVG(daily.people)::numeric, 1)::double precision FROM daily WHERE daily.window_name = anchors.window_name) AS avg_daily_people,
            (SELECT COUNT(DISTINCT person_id)::int FROM person_days WHERE day BETWEEN anchors.as_of - 6 AND anchors.as_of) AS weekly_people,
            (SELECT COUNT(DISTINCT person_id)::int FROM person_days WHERE day BETWEEN anchors.as_of - 27 AND anchors.as_of) AS monthly_people
     FROM anchors
     ORDER BY anchors.window_name ASC`;
}

// Weekly cohorts by first-ever visit; for each of weeks 1-8 after the first visit, how many came back.
// eligible counts members whose full week N has elapsed, so immature cells are never shown as churn.
export function buildRetentionGridQuery(resolvedEvents: string, trafficFilter: string, startDateSql: string, endDateSql: string) {
  return `WITH scoped AS MATERIALIZED (
       SELECT analytics_events.person_id, analytics_events.created_at
       FROM ${resolvedEvents} AS analytics_events
       WHERE ${trafficFilter} AND analytics_events.person_id IS NOT NULL
     ), cutoff AS (
       SELECT LEAST(now(), ${endDateSql}::date + interval '1 day') AS at
     ), cohort AS (
       SELECT person_id, MIN(created_at) AS first_at
       FROM scoped
       GROUP BY person_id
       HAVING MIN(created_at)::date >= ${startDateSql}::date AND MIN(created_at)::date <= ${endDateSql}::date
     ), returns AS (
       SELECT DISTINCT cohort.person_id,
              FLOOR(EXTRACT(EPOCH FROM (scoped.created_at - cohort.first_at)) / 604800)::int AS week_offset
       FROM cohort
       JOIN scoped ON scoped.person_id = cohort.person_id
       CROSS JOIN cutoff
       WHERE scoped.created_at >= cohort.first_at + interval '7 days'
         AND scoped.created_at < cohort.first_at + interval '63 days'
         AND scoped.created_at < cutoff.at
     ), offsets AS (
       SELECT generate_series(1, 8) AS week_offset
     ), cells AS (
       SELECT date_trunc('week', cohort.first_at)::date AS cohort_week,
              offsets.week_offset,
              cohort.first_at + (offsets.week_offset + 1) * interval '7 days' <= cutoff.at AS eligible,
              returns.person_id IS NOT NULL AS retained
       FROM cohort
       CROSS JOIN offsets
       CROSS JOIN cutoff
       LEFT JOIN returns ON returns.person_id = cohort.person_id AND returns.week_offset = offsets.week_offset
     )
     SELECT cohort_week::text AS cohort_week,
            week_offset,
            COUNT(*)::int AS people,
            COUNT(*) FILTER (WHERE eligible)::int AS eligible,
            COUNT(*) FILTER (WHERE eligible AND retained)::int AS retained
     FROM cells
     GROUP BY cohort_week, week_offset
     ORDER BY cohort_week ASC, week_offset ASC`;
}

export function buildUsageRhythmQuery(resolvedEvents: string, dateFilter: string, trafficFilter: string) {
  // Unknown or invalid zone names fall back to UTC instead of failing the query.
  return `WITH zones AS MATERIALIZED (SELECT DISTINCT name FROM pg_timezone_names),
     located AS (
       SELECT analytics_events.person_id,
              zones.name IS NOT NULL AS local_clock,
              analytics_events.created_at AT TIME ZONE COALESCE(zones.name, 'UTC') AS clock_time
       FROM ${resolvedEvents} AS analytics_events
       LEFT JOIN zones ON zones.name = analytics_events.metadata->>'time_zone'
       WHERE ${dateFilter} AND ${trafficFilter} AND analytics_events.person_id IS NOT NULL
     )
     SELECT CASE WHEN local_clock THEN 'local' ELSE 'utc' END AS clock,
            EXTRACT(ISODOW FROM clock_time)::int AS day_of_week,
            EXTRACT(HOUR FROM clock_time)::int AS hour,
            COUNT(*)::int AS events,
            COUNT(DISTINCT person_id)::int AS people
     FROM located
     GROUP BY 1, 2, 3
     ORDER BY 1, 2, 3`;
}

export function buildResolvedEventsSql(identityMap: Record<string, string>) {
  return `(
  SELECT resolved_events.*,
         COALESCE(resolved_events.user_id, identity_map.user_id, resolved_events.anon_id, resolved_events.session_id) AS person_id,
         COALESCE(resolved_events.user_id, identity_map.user_id) AS account_id
  FROM analytics_events AS resolved_events
  LEFT JOIN jsonb_each_text(${sqlTextLiteral(JSON.stringify(identityMap))}::jsonb) AS identity_map(anon_id, user_id)
    ON identity_map.anon_id = resolved_events.anon_id
)`;
}

const CORE_FEATURE_MAP = [
  { feature: "questions_asked", event_name: "question_asked" },
  { feature: "mode_switches", event_name: "wisdom_mode_selected" },
  { feature: "decisions_started", event_name: "decision_created" },
  { feature: "reflections_saved", event_name: "journal_entry_created" },
  { feature: "counsel_contacts", event_name: "counsel_contact_created" },
  { feature: "notifications_enabled", event_name: "notification_enabled" },
  { feature: "app_shares", event_name: "app_shared" },
  { feature: "feature_destinations", event_name: "feature_destination_opened" },
] as const;

export type AnalyticsEventInput = {
  eventId?: string | null;
  userId?: string | null;
  anonId?: string | null;
  sessionId?: string | null;
  eventName: string;
  path?: string | null;
  referrer?: string | null;
  source?: string | null;
  metadata?: AnalyticsMetadata;
  userAgent?: string | null;
};

function trimField(value: string | null | undefined, limit: number) {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, limit) : null;
}

function sanitizeMetadata(metadata: AnalyticsMetadata = {}) {
  return Object.fromEntries(
    Object.entries(metadata)
      .slice(0, 20)
      .filter(([, value]) => value === null || ["string", "number", "boolean"].includes(typeof value))
      .map(([key, value]) => [
        key.replace(/[^a-zA-Z0-9_:-]/g, "").slice(0, 48),
        typeof value === "string" ? value.slice(0, 120) : value,
      ])
      .filter(([key]) => key)
  );
}

function hasRegexMatch(value: string | null | undefined, regex: RegExp) {
  return typeof value === "string" && regex.test(value);
}

function utcDateString(date: Date) {
  return date.toISOString().slice(0, 10);
}

function isValidDateString(value: string | undefined | null): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

function normalizeAnalyticsDateRange(options: { startDate?: string; endDate?: string } = {}): AnalyticsDateRange {
  const today = utcDateString(new Date());
  const defaultStart = utcDateString(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000));
  const candidateStart = isValidDateString(options.startDate) ? options.startDate : defaultStart;
  const candidateEnd = isValidDateString(options.endDate) ? options.endDate : today;

  return candidateStart <= candidateEnd
    ? { startDate: candidateStart, endDate: candidateEnd }
    : { startDate: candidateEnd, endDate: candidateStart };
}

function sqlDateLiteral(value: string) {
  return `'${value}'`;
}

function buildTimeSeriesBounds(unit: "day" | "week" | "month" | "year", range: AnalyticsDateRange) {
  return {
    start: `date_trunc('${unit}', ${sqlDateLiteral(range.startDate)}::date)`,
    end: `date_trunc('${unit}', ${sqlDateLiteral(range.endDate)}::date)`,
    step: `interval '1 ${unit}'`,
  };
}

export function analyticsSeriesRange(period: AnalyticsPeriod, range: AnalyticsDateRange): AnalyticsDateRange {
  return boundedSeriesRange(period, range);
}

export function buildUsageTrendQuery(
  period: AnalyticsPeriod,
  range: AnalyticsDateRange,
  trafficFilter: string,
  resolvedEvents: string,
  usersFilter = "TRUE"
) {
  const { unit } = TIME_SERIES_CONFIG[period];
  const { start, end, step } = buildTimeSeriesBounds(unit, range);

  return `
    WITH buckets AS (
      SELECT generate_series(${start}::date, ${end}::date, ${step}) AS bucket_start
    ),
    scoped AS MATERIALIZED (
      SELECT analytics_events.person_id, analytics_events.created_at
      FROM ${resolvedEvents} AS analytics_events
      WHERE ${trafficFilter}
    ),
    -- First visit ever (not just in range), so a long-time user is never counted as new.
    first_seen AS (
      SELECT person_id, MIN(created_at) AS first_at FROM scoped WHERE person_id IS NOT NULL GROUP BY person_id
    ),
    activity AS (
      SELECT date_trunc('${unit}', scoped.created_at) AS bucket_start,
             COUNT(*)::int AS events,
             COUNT(DISTINCT scoped.person_id)::int AS unique_people,
             COUNT(DISTINCT scoped.person_id) FILTER (
               WHERE date_trunc('${unit}', first_seen.first_at) = date_trunc('${unit}', scoped.created_at)
             )::int AS new_people
      FROM scoped
      LEFT JOIN first_seen ON first_seen.person_id = scoped.person_id
      WHERE scoped.created_at::date >= ${sqlDateLiteral(range.startDate)}::date
        AND scoped.created_at::date <= ${sqlDateLiteral(range.endDate)}::date
      GROUP BY 1
    ),
    signups AS (
      SELECT date_trunc('${unit}', created_at) AS bucket_start,
             COUNT(*)::int AS new_users
      FROM users
      WHERE ${usersFilter}
        AND created_at::date >= ${sqlDateLiteral(range.startDate)}::date
        AND created_at::date <= ${sqlDateLiteral(range.endDate)}::date
      GROUP BY 1
    )
    SELECT buckets.bucket_start::date::text AS bucket_start,
           TO_CHAR(buckets.bucket_start, 'YYYY-MM-DD') AS bucket_label,
           COALESCE(activity.events, 0)::int AS events,
           COALESCE(activity.unique_people, 0)::int AS unique_people,
           COALESCE(activity.new_people, 0)::int AS new_people,
           COALESCE(signups.new_users, 0)::int AS new_users,
           -- Accounts existing at the end of each bucket (capped at the selected range end).
           -- Counting from the bucket boundary also keeps the first partial bucket correct.
           (SELECT COUNT(*)::int FROM users
             WHERE ${usersFilter}
               AND users.created_at::date < LEAST(
                 (buckets.bucket_start + ${step})::date,
                 ${sqlDateLiteral(range.endDate)}::date + 1
               )) AS total_users
    FROM buckets
    LEFT JOIN activity ON activity.bucket_start = buckets.bucket_start
    LEFT JOIN signups ON signups.bucket_start = buckets.bucket_start
    ORDER BY buckets.bucket_start ASC`;
}

function buildFeatureTrendQuery(
  period: AnalyticsPeriod,
  range: AnalyticsDateRange,
  trafficFilter: string,
  resolvedEvents: string
) {
  const { unit } = TIME_SERIES_CONFIG[period];
  const { start, end, step } = buildTimeSeriesBounds(unit, range);
  const featureValues = CORE_FEATURE_MAP.map(({ feature, event_name }) => `('${feature}', '${event_name}')`).join(",\n           ");

  return `
    WITH buckets AS (
      SELECT generate_series(${start}::date, ${end}::date, ${step}) AS bucket_start
    ),
    feature_map(feature, event_name) AS (
      VALUES
           ${featureValues}
    ),
    activity AS (
      SELECT date_trunc('${unit}', analytics_events.created_at) AS bucket_start,
             feature_map.feature AS feature,
             feature_map.event_name AS event_name,
             COUNT(*)::int AS actions,
             COUNT(DISTINCT analytics_events.person_id)::int AS unique_people
      FROM ${resolvedEvents} AS analytics_events
      JOIN feature_map ON feature_map.event_name = analytics_events.event_name
      WHERE analytics_events.created_at::date >= ${sqlDateLiteral(range.startDate)}::date
        AND analytics_events.created_at::date <= ${sqlDateLiteral(range.endDate)}::date
        AND ${trafficFilter}
      GROUP BY 1, 2, 3
    )
    SELECT buckets.bucket_start::date::text AS bucket_start,
           TO_CHAR(buckets.bucket_start, 'YYYY-MM-DD') AS bucket_label,
           feature_map.feature,
           feature_map.event_name,
           COALESCE(activity.actions, 0)::int AS actions,
           COALESCE(activity.unique_people, 0)::int AS unique_people
    FROM buckets
    CROSS JOIN feature_map
    LEFT JOIN activity
      ON activity.bucket_start = buckets.bucket_start
     AND activity.feature = feature_map.feature
    ORDER BY buckets.bucket_start ASC, feature_map.feature ASC`;
}

export function deriveTrafficLabel(input: {
  source?: string | null;
  userAgent?: string | null;
  host?: string | null;
}) {
  const source = input.source ?? "";
  const userAgent = input.userAgent ?? "";
  const host = input.host ?? "";

  const isAutomation = hasRegexMatch(userAgent, new RegExp(AUTOMATION_USER_AGENT_PATTERN, "i"));
  const isTestSource = hasRegexMatch(source, new RegExp(TEST_SOURCE_PATTERN, "i"));
  const isProductionHost = /(^|\.)aletheia\.mirrortalkpodcast\.com(?::\d+)?$/i.test(host);

  return {
    source: isAutomation ? "automation" : isTestSource ? "test" : "human",
    environment: process.env.NODE_ENV === "production" && isProductionHost ? "production" : "test",
  } as const;
}

function parseAnalyticsCsvEnv(name: string) {
  return (process.env[name] ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

export function isInternalAnalyticsUser(user: { id?: string | null; email?: string | null } | null | undefined) {
  if (!user) return false;
  const userIds = new Set(parseAnalyticsCsvEnv("ANALYTICS_INTERNAL_USER_IDS"));
  const emails = new Set(parseAnalyticsCsvEnv("ANALYTICS_INTERNAL_EMAILS").map((email) => email.toLowerCase()));
  return Boolean(
    (user.id && userIds.has(user.id)) ||
    (user.email && emails.has(user.email.trim().toLowerCase()))
  );
}

type InternalAnalyticsExclusions = {
  userIds: string[];
  /** Devices unambiguously linked to an internal account; their signed-out activity is internal too. */
  anonIds: string[];
};

async function loadInternalAnalyticsExclusions(): Promise<InternalAnalyticsExclusions> {
  const ids = new Set(parseAnalyticsCsvEnv("ANALYTICS_INTERNAL_USER_IDS"));
  const emails = parseAnalyticsCsvEnv("ANALYTICS_INTERNAL_EMAILS").map((email) => email.toLowerCase());
  if (emails.length > 0) {
    const placeholders = emails.map(() => "?").join(", ");
    const rows = await many<{ id: string }>(
      `SELECT id FROM users WHERE lower(email) IN (${placeholders})`,
      ...emails
    );
    for (const row of rows) ids.add(row.id);
  }
  const userIds = [...ids].filter(Boolean);
  if (userIds.length === 0) return { userIds: [], anonIds: [] };
  const placeholders = userIds.map(() => "?").join(", ");
  const anonRows = await many<{ anon_id: string }>(
    `SELECT anon_id
     FROM analytics_events
     WHERE anon_id IS NOT NULL AND user_id IS NOT NULL
     GROUP BY anon_id
     HAVING COUNT(DISTINCT user_id) = 1 AND BOOL_AND(user_id IN (${placeholders}))`,
    ...userIds
  );
  return { userIds, anonIds: anonRows.map((row) => row.anon_id) };
}

function sqlTextList(values: string[]) {
  return values.map(sqlTextLiteral).join(", ");
}

function internalExclusionsWhere(alias: string, exclusions: InternalAnalyticsExclusions) {
  const clauses: string[] = [];
  if (exclusions.userIds.length > 0) {
    clauses.push(`COALESCE(${alias}.user_id, '') NOT IN (${sqlTextList(exclusions.userIds)})`);
  }
  if (exclusions.anonIds.length > 0) {
    clauses.push(`COALESCE(${alias}.anon_id, '') NOT IN (${sqlTextList(exclusions.anonIds)})`);
  }
  return clauses.join(" AND ");
}

function usersNotInternalWhere(alias: string, exclusions: InternalAnalyticsExclusions) {
  return exclusions.userIds.length > 0
    ? `COALESCE(${alias}.id, '') NOT IN (${sqlTextList(exclusions.userIds)})`
    : "TRUE";
}

function trafficFilterWhere(
  includeAutomation: boolean,
  alias = "analytics_events",
  exclusions?: InternalAnalyticsExclusions
) {
  if (includeAutomation) {
    return "TRUE";
  }

  const internalFilter = exclusions ? internalExclusionsWhere(alias, exclusions) : "";
  return `
    COALESCE(${alias}.metadata->>'traffic_source', '') NOT IN ('automation', 'test', 'internal')
    AND COALESCE(${alias}.metadata->>'traffic_environment', 'production') = 'production'
    AND COALESCE(${alias}.user_agent, '') !~* '${AUTOMATION_USER_AGENT_PATTERN}'
    AND COALESCE(${alias}.source, '') !~* '${TEST_SOURCE_PATTERN}'
    AND COALESCE(${alias}.source, '') <> 'cron'
    ${internalFilter ? `AND ${internalFilter}` : ""}
  `;
}

type AnalyticsSegments = {
  identity?: "all" | "signed_in" | "anonymous";
  device?: string;
  country?: string;
  acquisition?: string;
  language?: string;
};

function sqlTextLiteral(value: string) {
  return `'${value.replace(/'/g, "''")}'`;
}

// Qualify the shared audience SQL snippets so segment filters use the exact same classifiers as
// the breakdowns they filter (they refer to metadata, user_agent and source unqualified).
function qualifyAnalyticsSql(sql: string, alias: string) {
  if (!alias) return sql;
  return sql.replace(/(?<![.\w])(metadata|user_agent|source)(?![.\w])/g, `${alias}.$1`);
}

function segmentFilterWhere(segments: AnalyticsSegments = {}, alias = "analytics_events") {
  const filters: string[] = [];
  // Trend queries run over buildResolvedEventsSql(), so identity filters must use the same
  // stitched account identity as the headline metrics. Raw user_id would split one person merely
  // because some of their activity happened before sign-in.
  if (segments.identity === "signed_in") filters.push(`${alias}.account_id IS NOT NULL`);
  if (segments.identity === "anonymous") filters.push(`${alias}.account_id IS NULL AND ${alias}.anon_id IS NOT NULL`);
  if (segments.device) filters.push(`${qualifyAnalyticsSql(DEVICE_CLASS_SQL, alias)} = ${sqlTextLiteral(segments.device)}`);
  if (segments.country) filters.push(`${qualifyAnalyticsSql(COUNTRY_SQL, alias)} = ${sqlTextLiteral(segments.country)}`);
  if (segments.acquisition) filters.push(`${qualifyAnalyticsSql(ACQUISITION_SQL, alias)} = ${sqlTextLiteral(segments.acquisition)}`);
  if (segments.language) filters.push(`COALESCE(${alias}.metadata->>'language', 'unknown') = ${sqlTextLiteral(segments.language)}`);
  return filters.length ? filters.join(" AND ") : "TRUE";
}

export async function trackEvent(input: AnalyticsEventInput) {
  if (!ALLOWED_EVENTS.has(input.eventName)) {
    return;
  }

  try {
  await run(
    `INSERT INTO analytics_events (
      id, user_id, anon_id, session_id, event_name, path, referrer, source, metadata, user_agent, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO NOTHING`,
    input.eventId ?? crypto.randomUUID(),
    input.userId ?? null,
    trimField(input.anonId, 120),
    trimField(input.sessionId, 120),
    input.eventName,
    trimField(input.path, 300),
    trimField(input.referrer, 300),
    trimField(input.source, 120),
    JSON.stringify(sanitizeMetadata(input.metadata)),
    trimField(input.userAgent, 300),
    new Date().toISOString()
  );
  } catch {
    // Analytics must never crash requests
  }
}

export async function trackServerEvent(input: Omit<AnalyticsEventInput, "userAgent">) {
  const headerStore = await headers();
  await trackEvent({
    ...input,
    userAgent: headerStore.get("user-agent"),
  });
}

type AnalyticsSummaryOptions = { includeAutomation?: boolean; startDate?: string; endDate?: string; segments?: AnalyticsSegments };

function analyticsSummaryKey(options: AnalyticsSummaryOptions = {}) {
  return JSON.stringify([
    options.includeAutomation ?? false,
    options.startDate ?? null,
    options.endDate ?? null,
    Object.entries(options.segments ?? {}).filter(([, value]) => value !== undefined).sort(([a], [b]) => a.localeCompare(b)),
  ]);
}

const analyticsSummaryCache = new Map<string, { expiresAt: number; value: Awaited<ReturnType<typeof computeAnalyticsSummary>> }>();
const analyticsSummaryCacheTtlMs = Math.max(5_000, Number(process.env.ANALYTICS_SUMMARY_CACHE_MS ?? 60_000));

// Overlapping refreshes share one computation, and identical dashboard views reuse the recent
// result briefly. This prevents every open admin tab from repeating ~50 reporting queries while
// keeping the internal dashboard near-real-time.
export const analyticsSummary = coalesceInFlight(
  analyticsSummaryKey,
  async (options: AnalyticsSummaryOptions = {}) => {
    const key = analyticsSummaryKey(options);
    const cached = analyticsSummaryCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    if (cached) analyticsSummaryCache.delete(key);
    const value = await computeAnalyticsSummary(options);
    analyticsSummaryCache.set(key, { expiresAt: Date.now() + analyticsSummaryCacheTtlMs, value });
    if (analyticsSummaryCache.size > 20) analyticsSummaryCache.delete(analyticsSummaryCache.keys().next().value!);
    return value;
  }
);

async function computeAnalyticsSummary(
  options: AnalyticsSummaryOptions = {}
) {
  const includeAutomation = options.includeAutomation ?? false;
  const requestedDateRange = normalizeAnalyticsDateRange({ startDate: options.startDate, endDate: options.endDate });
  let dateRange = requestedDateRange;
  if (requestedDateRange.startDate === "1970-01-01") {
    const earliestRows = await many<{ earliest_date: string | null }>(
      `SELECT MIN(observed_date)::text AS earliest_date
       FROM (
         SELECT MIN(created_at)::date AS observed_date FROM analytics_events
         UNION ALL
         SELECT MIN(created_at)::date AS observed_date FROM users
       ) earliest`
    );
    const earliestDate = earliestRows[0]?.earliest_date;
    if (earliestDate) dateRange = { ...requestedDateRange, startDate: earliestDate.slice(0, 10) };
  }
  const [identityMap, internalExclusions] = await Promise.all([
    loadIdentityMap(),
    loadInternalAnalyticsExclusions(),
  ]);
  const resolvedEvents = buildResolvedEventsSql(identityMap);
  const startDateSql = sqlDateLiteral(dateRange.startDate);
  const endDateSql = sqlDateLiteral(dateRange.endDate);
  const recent30StartSql = `GREATEST(${startDateSql}::date, ${endDateSql}::date - interval '29 days')`;
  const recent14StartSql = `GREATEST(${startDateSql}::date, ${endDateSql}::date - interval '13 days')`;
  const selectedDateFilter = `created_at::date >= ${startDateSql}::date AND created_at::date <= ${endDateSql}::date`;
  const trafficFilter = trafficFilterWhere(includeAutomation, "analytics_events", internalExclusions);
  const conversionsTrafficFilter = trafficFilterWhere(includeAutomation, "conversions", internalExclusions);
  const usersFilter = usersNotInternalWhere("users", internalExclusions);
  const sessionUsersFilter = internalExclusions.userIds.length > 0
    ? `COALESCE(user_id, '') NOT IN (${sqlTextList(internalExclusions.userIds)})`
    : "TRUE";
  const trendFilter = `${trafficFilter} AND ${segmentFilterWhere(options.segments, "analytics_events")}`;
  const usageTrendPromises = (Object.keys(TIME_SERIES_CONFIG) as AnalyticsPeriod[]).map((period) =>
    many<TimeSeriesRow>(buildUsageTrendQuery(period, analyticsSeriesRange(period, dateRange), trendFilter, resolvedEvents, usersFilter))
  );
  const featureTrendPromises = (Object.keys(TIME_SERIES_CONFIG) as AnalyticsPeriod[]).map((period) =>
    many<FeatureTrendRow>(buildFeatureTrendQuery(period, analyticsSeriesRange(period, dateRange), trendFilter, resolvedEvents))
  );

  const insightRowsPromise = Promise.all([
    many<{ dimension: string; value: string; people: number; inferred: number; activated: number; returned: number }>(
      buildSegmentPerformanceQuery(resolvedEvents, selectedDateFilter, trafficFilter)
    ),
    many<{ clock: "local" | "utc"; day_of_week: number; hour: number; events: number; people: number }>(
      buildUsageRhythmQuery(resolvedEvents, selectedDateFilter, trafficFilter)
    ),
    many<{ window_name: "current" | "previous"; as_of: string; avg_daily_people: number | null; weekly_people: number; monthly_people: number }>(
      buildStickinessQuery(resolvedEvents, trafficFilter, endDateSql)
    ),
    many<{ cohort_week: string; week_offset: number; people: number; eligible: number; retained: number }>(
      buildRetentionGridQuery(resolvedEvents, trafficFilter, startDateSql, endDateSql)
    ),
  ]);
  // Awaited after the main batch; this keeps an early failure there from leaving a dangling rejection.
  insightRowsPromise.catch(() => undefined);
  const notificationOptInPromise = many<NotificationOptInRow>(buildNotificationOptInQuery(resolvedEvents, selectedDateFilter, trafficFilter));
  notificationOptInPromise.catch(() => undefined);

  const [
    overviewRows,
    eventRows,
    modeRows,
    dailyRows,
    featureRows,
    funnelRows,
    feedbackRows,
    viewRows,
    sourceRows,
    pathRows,
    hourlyRows,
    retentionRows,
    authFailureRows,
    topicRows,
    emotionRows,
    feedbackByModeRows,
    journeyRateRows,
    languageRows,
    themeRows,
    frictionRows,
    notificationSelfHealRows,
    notificationSyncFailureCauseRows,
    notificationSyncFailureTrendRows,
    authPromptOverviewRows,
    authPromptReasonRows,
    authPromptCloseRows,
    authPromptDailyRows,
    retentionMonthlyRows,
    audienceBreakdownRows,
    growthMetricRows,
    impactBreakdownRows,
    experimentRows,
    releaseAnnotationRows,
    eventCoverageRows,
    acquisitionRetentionRows,
    usageTrendRows,
    featureTrendRows,
    notificationHealthRows,
  ] = await Promise.all([
    many<{ metric: string; value: number }>(
      `SELECT 'registered_users' AS metric, COUNT(*)::int AS value FROM users WHERE ${usersFilter}
       UNION ALL
       SELECT 'active_sessions', COUNT(*)::int FROM sessions WHERE expires_at > now() AND ${sessionUsersFilter}
        UNION ALL
       SELECT 'new_users_30d', COUNT(*)::int FROM users WHERE ${usersFilter} AND created_at::date >= ${startDateSql}::date AND created_at::date <= ${endDateSql}::date
       UNION ALL
       SELECT 'anonymous_devices_30d', COUNT(DISTINCT anon_id)::int FROM analytics_events
          WHERE anon_id IS NOT NULL AND ${selectedDateFilter} AND ${trafficFilter}
       UNION ALL
       -- Account-less resolved people in range. Uses the same identity stitching as active people,
       -- so identified + anonymous-only reconciles with the active-people denominator.
       SELECT 'anonymous_only_devices_30d', COUNT(DISTINCT analytics_events.person_id)::int
         FROM ${resolvedEvents} AS analytics_events
        WHERE analytics_events.account_id IS NULL
          AND analytics_events.person_id IS NOT NULL
          AND ${selectedDateFilter}
          AND ${trafficFilter}
       UNION ALL
       SELECT 'identified_active_users_30d', COUNT(DISTINCT analytics_events.account_id)::int
         FROM ${resolvedEvents} AS analytics_events
        WHERE analytics_events.account_id IS NOT NULL
          AND ${selectedDateFilter}
          AND ${trafficFilter}
       UNION ALL
       SELECT 'events_24h', COUNT(*)::int FROM analytics_events
          WHERE created_at >= now() - interval '24 hours' AND ${trafficFilter}
       UNION ALL
       SELECT 'events_30d', COUNT(*)::int FROM analytics_events WHERE ${selectedDateFilter} AND ${trafficFilter}`
    ),
    many<{ event_name: string; count: number; unique_people: number }>(
      `SELECT event_name,
              COUNT(*)::int AS count,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM ${resolvedEvents} AS analytics_events
       WHERE ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY event_name
       ORDER BY count DESC`
    ),
    many<{ mode: string; count: number }>(
      `SELECT metadata->>'mode' AS mode, COUNT(*)::int AS count
       FROM ${resolvedEvents} AS analytics_events
       WHERE metadata->>'mode' IS NOT NULL
         AND ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY metadata->>'mode'
       ORDER BY count DESC`
    ),
    many<{ day: string; signups: number; active_people: number; events: number }>(
      `WITH days AS (
         SELECT generate_series(${recent30StartSql}, ${endDateSql}::date, interval '1 day')::date AS day
       ),
       signup_counts AS (
         SELECT created_at::date AS day, COUNT(DISTINCT id)::int AS signups
         FROM users
         WHERE ${usersFilter}
           AND created_at::date >= ${recent30StartSql} AND created_at::date <= ${endDateSql}::date
         GROUP BY created_at::date
       ),
       event_counts AS (
         SELECT created_at::date AS day,
                COUNT(DISTINCT person_id)::int AS active_people,
                COUNT(*)::int AS events
         FROM ${resolvedEvents} AS analytics_events
         WHERE created_at::date >= ${recent30StartSql} AND created_at::date <= ${endDateSql}::date
           AND ${trafficFilter}
         GROUP BY created_at::date
       )
       SELECT days.day::text AS day,
              COALESCE(signup_counts.signups, 0)::int AS signups,
              COALESCE(event_counts.active_people, 0)::int AS active_people,
              COALESCE(event_counts.events, 0)::int AS events
       FROM days
       LEFT JOIN signup_counts ON signup_counts.day = days.day
       LEFT JOIN event_counts ON event_counts.day = days.day
       ORDER BY days.day ASC`
    ),
    many<{ feature: string; event_name: string; actions: number; unique_people: number }>(
      `WITH recent_events AS (
         SELECT event_name,
                person_id
         FROM ${resolvedEvents} AS analytics_events
         WHERE ${selectedDateFilter}
           AND ${trafficFilter}
       ),
       feature_map(feature, event_name) AS (
         VALUES
           ('questions_asked', 'question_asked'),
           ('mode_switches', 'wisdom_mode_selected'),
           ('decisions_started', 'decision_created'),
           ('decision_revisits', 'decision_revisited'),
           ('reflections_saved', 'journal_entry_created'),
           ('counsel_contacts', 'counsel_contact_created'),
           ('counsel_summaries', 'counsel_summary_created'),
           ('rules_created', 'rule_created'),
           ('notifications_enabled', 'notification_enabled'),
           ('read_aloud', 'read_aloud_started'),
           ('scripture_opened', 'scripture_opened'),
           ('today_card_carried', 'today_card_carried'),
           ('app_shares', 'app_shared')
       )
       SELECT feature_map.feature,
              feature_map.event_name,
              COUNT(*)::int AS actions,
              COUNT(DISTINCT recent_events.person_id)::int AS unique_people
       FROM recent_events
       JOIN feature_map ON feature_map.event_name = recent_events.event_name
       GROUP BY feature_map.feature, feature_map.event_name
       ORDER BY unique_people DESC, actions DESC`
    ),
    many<{ stage: string; stage_order: number; unique_people: number }>(
      `WITH scoped_events AS MATERIALIZED (
         SELECT person_id,
                created_at,
                event_name,
                metadata
         FROM ${resolvedEvents} AS analytics_events
         WHERE created_at < (${endDateSql}::date + interval '1 day')
           AND person_id IS NOT NULL
           AND ${trafficFilter}
       ),
       first_opens AS (
         SELECT person_id, MIN(created_at) AS opened_at
         FROM scoped_events
         WHERE event_name = 'app_opened'
           AND metadata->>'onboarding_required' = 'true'
         GROUP BY person_id
       ),
       entrants AS (
         SELECT person_id, opened_at
         FROM first_opens
         WHERE opened_at::date >= ${startDateSql}::date
           AND opened_at::date <= ${endDateSql}::date
       ),
       milestones AS (
         SELECT entrants.person_id,
                entrants.opened_at,
                MIN(analytics_events.created_at) FILTER (WHERE analytics_events.event_name = 'onboarding_completed') AS onboarded_at,
                MIN(analytics_events.created_at) FILTER (WHERE analytics_events.event_name IN ('question_asked', 'chat_question_sent')) AS asked_at
         FROM entrants
         LEFT JOIN scoped_events AS analytics_events
           ON analytics_events.person_id = entrants.person_id
          AND analytics_events.created_at >= entrants.opened_at
         GROUP BY entrants.person_id, entrants.opened_at
       ),
       ordered AS (
         SELECT person_id,
                opened_at,
                CASE WHEN onboarded_at >= opened_at THEN onboarded_at END AS onboarded_at,
                CASE WHEN asked_at >= onboarded_at
                       AND onboarded_at >= opened_at THEN asked_at END AS asked_at
         FROM milestones
       )
       SELECT 'opened_app' AS stage, 1::int AS stage_order, COUNT(*) FILTER (WHERE opened_at IS NOT NULL)::int AS unique_people FROM ordered
       UNION ALL
       SELECT 'completed_onboarding', 2, COUNT(*) FILTER (WHERE onboarded_at IS NOT NULL)::int FROM ordered
       UNION ALL
       SELECT 'asked_question', 3, COUNT(*) FILTER (WHERE asked_at IS NOT NULL)::int FROM ordered
       ORDER BY stage_order ASC`
    ),
    many<{ value: string; count: number }>(
      `SELECT metadata->>'value' AS value,
              COUNT(*)::int AS count
       FROM ${resolvedEvents} AS analytics_events
       WHERE event_name = 'answer_feedback'
         AND ${selectedDateFilter}
         AND ${trafficFilter}
         AND metadata->>'value' IS NOT NULL
       GROUP BY metadata->>'value'
       ORDER BY count DESC`
    ),
    many<{ view: string; count: number; unique_people: number }>(
      `SELECT metadata->>'to_view' AS view,
              COUNT(*)::int AS count,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM ${resolvedEvents} AS analytics_events
       WHERE event_name = 'app_view_changed'
         AND ${selectedDateFilter}
         AND ${trafficFilter}
         AND metadata->>'to_view' IS NOT NULL
       GROUP BY metadata->>'to_view'
       ORDER BY count DESC`
    ),
    many<{ source: string; count: number; unique_people: number }>(
      `SELECT COALESCE(NULLIF(source, ''), 'direct') AS source,
              COUNT(*)::int AS count,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM ${resolvedEvents} AS analytics_events
       WHERE event_name = 'app_opened'
         AND ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY COALESCE(NULLIF(source, ''), 'direct')
       ORDER BY count DESC`
    ),
    many<{ path: string; count: number; unique_people: number }>(
      `SELECT path,
              COUNT(*)::int AS count,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM ${resolvedEvents} AS analytics_events
       WHERE path IS NOT NULL
         AND ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY path
       ORDER BY count DESC
       LIMIT 15`
    ),
    many<{ hour_of_day_utc: number; events: number; unique_people: number }>(
      `SELECT EXTRACT(HOUR FROM created_at)::int AS hour_of_day_utc,
              COUNT(*)::int AS events,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM ${resolvedEvents} AS analytics_events
       WHERE ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY EXTRACT(HOUR FROM created_at)
       ORDER BY hour_of_day_utc ASC`
    ),
    many<{ cohort_week: string; signups: number; retained_7d: number; retention_7d_pct: number }>(
      `WITH signup_cohorts AS (
         SELECT date_trunc('week', created_at)::date AS cohort_week,
                id AS user_id,
                created_at AS signup_at
         FROM users
         WHERE ${usersFilter}
           AND ${selectedDateFilter}
           AND created_at + interval '14 days' <= LEAST(now(), (${endDateSql}::date + interval '1 day'))
       ),
       account_events AS MATERIALIZED (
         SELECT analytics_events.person_id, analytics_events.created_at
         FROM ${resolvedEvents} AS analytics_events
         WHERE analytics_events.account_id IS NOT NULL
           AND ${trafficFilter}
       ),
       retention AS (
         SELECT signup_cohorts.cohort_week,
                signup_cohorts.user_id,
                COALESCE(BOOL_OR(
                  account_events.created_at >= signup_cohorts.signup_at + interval '7 days'
                  AND account_events.created_at < signup_cohorts.signup_at + interval '14 days'
                ), false) AS retained_7d
         FROM signup_cohorts
         LEFT JOIN account_events ON account_events.person_id = signup_cohorts.user_id
         GROUP BY signup_cohorts.cohort_week, signup_cohorts.user_id
       )
       SELECT retention.cohort_week::text AS cohort_week,
              COUNT(*)::int AS signups,
              COUNT(*) FILTER (WHERE retention.retained_7d)::int AS retained_7d,
              ROUND((100.0 * COUNT(*) FILTER (WHERE retention.retained_7d) / NULLIF(COUNT(*), 0))::numeric, 1)::double precision AS retention_7d_pct
       FROM retention
       GROUP BY retention.cohort_week
       ORDER BY retention.cohort_week ASC`
    ),
    many<{ method: string; flow: string; platform: string; category: string; reason: string; count: number; unique_people: number }>(
      `SELECT COALESCE(metadata->>'method', 'unknown') AS method,
              COALESCE(metadata->>'flow', 'unknown') AS flow,
              COALESCE(NULLIF(metadata->>'runtime', ''), NULLIF(metadata->>'platform', ''), 'unknown') AS platform,
              COALESCE(metadata->>'category', 'unknown') AS category,
              COALESCE(metadata->>'reason', 'unknown') AS reason,
              COUNT(*)::int AS count,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM ${resolvedEvents} AS analytics_events
       WHERE event_name = 'auth_failure'
         AND ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY metadata->>'method', metadata->>'flow',
                COALESCE(NULLIF(metadata->>'runtime', ''), NULLIF(metadata->>'platform', ''), 'unknown'),
                metadata->>'category', metadata->>'reason'
       ORDER BY count DESC, unique_people DESC, method ASC, flow ASC, platform ASC, category ASC, reason ASC`
    ),
    many<{ topic: string; count: number; unique_people: number; feedback_count: number; helpful_rate: number | null }>(
      `WITH questions AS (
         SELECT COALESCE(metadata->>'topic', 'unknown') AS topic,
                person_id
       FROM ${resolvedEvents} AS analytics_events
       WHERE event_name IN ('question_asked', 'chat_question_sent')
           AND ${selectedDateFilter}
           AND ${trafficFilter}
       ),
       feedback AS (
         SELECT COALESCE(metadata->>'topic', 'unknown') AS topic,
                COUNT(*) FILTER (WHERE metadata->>'value' IN ('helpful', 'mildly_helpful'))::int AS positive,
                COUNT(*)::int AS total
        FROM ${resolvedEvents} AS analytics_events
        WHERE event_name = 'answer_feedback'
           AND ${selectedDateFilter}
           AND ${trafficFilter}
         GROUP BY COALESCE(metadata->>'topic', 'unknown')
       )
       SELECT questions.topic,
              COUNT(*)::int AS count,
              COUNT(DISTINCT questions.person_id)::int AS unique_people,
              COALESCE(feedback.total, 0)::int AS feedback_count,
              ROUND((100.0 * feedback.positive / NULLIF(feedback.total, 0))::numeric, 1)::double precision AS helpful_rate
       FROM questions
       LEFT JOIN feedback ON feedback.topic = questions.topic
       GROUP BY questions.topic, feedback.positive, feedback.total
       ORDER BY count DESC`
    ),
    many<{ emotional_tone: string; count: number; decision_like_count: number }>(
      `SELECT COALESCE(metadata->>'emotional_tone', 'unknown') AS emotional_tone,
              COUNT(*)::int AS count,
              COUNT(*) FILTER (WHERE metadata->>'decision_like' = 'true')::int AS decision_like_count
       FROM ${resolvedEvents} AS analytics_events
       WHERE event_name IN ('question_asked', 'chat_question_sent')
         AND ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY COALESCE(metadata->>'emotional_tone', 'unknown')
       ORDER BY count DESC`
    ),
    many<{ mode: string; value: string; count: number }>(
      `SELECT COALESCE(metadata->>'mode', 'unknown') AS mode,
              COALESCE(metadata->>'value', 'unknown') AS value,
              COUNT(*)::int AS count
       FROM ${resolvedEvents} AS analytics_events
       WHERE event_name = 'answer_feedback'
         AND ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY COALESCE(metadata->>'mode', 'unknown'), COALESCE(metadata->>'value', 'unknown')
       ORDER BY mode ASC, count DESC`
    ),
    many<{ metric: string; numerator: number; denominator: number; rate: number }>(
      `WITH people AS (
         SELECT person_id,
                BOOL_OR(event_name = 'app_opened') AS opened,
                BOOL_OR(event_name = 'onboarding_completed') AS onboarded,
                BOOL_OR(event_name IN ('question_asked', 'chat_question_sent')) AS asked,
                BOOL_OR(event_name IN ('journal_entry_created', 'journal_entry_created_local')) AS reflected,
                BOOL_OR(event_name IN ('decision_created', 'decision_created_local')) AS decided,
                BOOL_OR(event_name = 'notification_enabled') AS notified,
                BOOL_OR(event_name IN ('app_shared', 'share_started')) AS shared
         FROM ${resolvedEvents} AS analytics_events
         WHERE ${selectedDateFilter}
           AND ${trafficFilter}
           AND person_id IS NOT NULL
         GROUP BY person_id
       ),
       metrics(metric, numerator, denominator) AS (
         VALUES
           ('onboarding_completion', (SELECT COUNT(*)::int FROM people WHERE opened AND onboarded), (SELECT COUNT(*)::int FROM people WHERE opened)),
           ('first_question_conversion', (SELECT COUNT(*)::int FROM people WHERE opened AND asked), (SELECT COUNT(*)::int FROM people WHERE opened)),
           ('reflection_save_rate', (SELECT COUNT(*)::int FROM people WHERE opened AND reflected), (SELECT COUNT(*)::int FROM people WHERE opened)),
           ('decision_start_rate', (SELECT COUNT(*)::int FROM people WHERE opened AND decided), (SELECT COUNT(*)::int FROM people WHERE opened)),
           ('notification_opt_in_rate', (SELECT COUNT(*)::int FROM people WHERE opened AND notified), (SELECT COUNT(*)::int FROM people WHERE opened)),
           ('share_invite_rate', (SELECT COUNT(*)::int FROM people WHERE opened AND shared), (SELECT COUNT(*)::int FROM people WHERE opened))
       )
       SELECT metric,
              numerator,
              denominator,
              COALESCE(ROUND((100.0 * numerator / NULLIF(denominator, 0))::numeric, 1), 0)::double precision AS rate
       FROM metrics`
    ),
    many<{ language: string; count: number; unique_people: number }>(
      `SELECT COALESCE(metadata->>'language', 'unknown') AS language,
              COUNT(*)::int AS count,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM ${resolvedEvents} AS analytics_events
       WHERE event_name IN ('language_changed', 'question_asked', 'chat_question_sent')
         AND ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY COALESCE(metadata->>'language', 'unknown')
       ORDER BY unique_people DESC, count DESC`
    ),
    many<{ theme: string; count: number; unique_people: number }>(
      `SELECT COALESCE(metadata->>'theme', 'unknown') AS theme,
              COUNT(*)::int AS count,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM ${resolvedEvents} AS analytics_events
       WHERE event_name = 'theme_changed'
         AND ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY COALESCE(metadata->>'theme', 'unknown')
       ORDER BY unique_people DESC, count DESC`
    ),
    many<{ area: string; count: number; unique_people: number }>(
      `WITH signals AS (
         SELECT CASE
                  WHEN event_name IN ('auth_failure', 'notification_enable_failed', 'notification_self_heal_failed', 'error_seen') THEN 'failures'
                  WHEN event_name = 'notification_daily_checked' THEN 'notification_delivery_failed'
                  WHEN event_name = 'disclosure_section_toggled' THEN 'section_expansion'
                  WHEN event_name = 'app_view_changed' THEN 'account_reopens'
                  WHEN event_name = 'pwa_install_prompt_available' THEN 'install_prompt_seen'
                  WHEN event_name = 'app_update_refresh_landed' THEN 'pwa_update_applied'
                  ELSE event_name
                END AS area,
                person_id
         FROM ${resolvedEvents} AS analytics_events
         WHERE ${selectedDateFilter}
           AND ${trafficFilter}
           AND (
             event_name IN ('auth_failure', 'notification_enable_failed', 'notification_self_heal_failed', 'error_seen', 'disclosure_section_toggled', 'pwa_install_prompt_available', 'app_update_refresh_landed')
             OR (event_name = 'notification_daily_checked' AND COALESCE(metadata->>'failed', '0') <> '0')
             OR (event_name = 'app_view_changed' AND metadata->>'to_view' = 'account')
           )
       )
       SELECT area,
              COUNT(*)::int AS count,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM signals
       GROUP BY area
       ORDER BY count DESC`
    ),
    many<{ day: string; healed: number; failed: number; attempts: number; success_rate: number }>(
      `WITH days AS (
         SELECT generate_series(${recent14StartSql}, ${endDateSql}::date, interval '1 day')::date AS day
       ),
       grouped AS (
         SELECT
           created_at::date AS day,
           COUNT(*) FILTER (WHERE event_name = 'notification_self_healed')::int AS healed,
           COUNT(*) FILTER (WHERE event_name = 'notification_self_heal_failed')::int AS failed
         FROM ${resolvedEvents} AS analytics_events
         WHERE created_at::date >= ${recent14StartSql} AND created_at::date <= ${endDateSql}::date
           AND ${trafficFilter}
           AND event_name IN ('notification_self_healed', 'notification_self_heal_failed')
         GROUP BY created_at::date
       )
       SELECT
         days.day::text AS day,
         COALESCE(grouped.healed, 0)::int AS healed,
         COALESCE(grouped.failed, 0)::int AS failed,
         (COALESCE(grouped.healed, 0) + COALESCE(grouped.failed, 0))::int AS attempts,
         COALESCE(
           ROUND(
             (100.0 * COALESCE(grouped.healed, 0) / NULLIF((COALESCE(grouped.healed, 0) + COALESCE(grouped.failed, 0)), 0))::numeric,
             1
           ),
           0
         )::double precision AS success_rate
       FROM days
       LEFT JOIN grouped ON grouped.day = days.day
       ORDER BY days.day ASC`
    ),
    many<NotificationSyncFailureCauseRow>(
      `SELECT COALESCE(NULLIF(metadata->>'server_error_code', ''), NULLIF(metadata->>'reason', ''), 'unknown') AS cause,
              COUNT(*)::int AS count,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM ${resolvedEvents} AS analytics_events
       WHERE event_name IN ('notification_enable_failed', 'notification_self_heal_failed')
         AND ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY COALESCE(NULLIF(metadata->>'server_error_code', ''), NULLIF(metadata->>'reason', ''), 'unknown')
       ORDER BY count DESC, unique_people DESC, cause ASC`
    ),
    many<NotificationSyncFailureTrendRow>(
      `WITH days AS (
         SELECT generate_series(${recent30StartSql}, ${endDateSql}::date, interval '1 day')::date AS day
       ),
       cause_counts AS (
         SELECT created_at::date AS day,
                COALESCE(NULLIF(metadata->>'server_error_code', ''), NULLIF(metadata->>'reason', ''), 'unknown') AS cause,
                COUNT(*)::int AS count
         FROM ${resolvedEvents} AS analytics_events
         WHERE event_name IN ('notification_enable_failed', 'notification_self_heal_failed')
           AND created_at::date >= ${recent30StartSql} AND created_at::date <= ${endDateSql}::date
           AND ${trafficFilter}
         GROUP BY created_at::date, COALESCE(NULLIF(metadata->>'server_error_code', ''), NULLIF(metadata->>'reason', ''), 'unknown')
       ),
       cause_totals AS (
         SELECT cause,
                SUM(count)::int AS total_count
         FROM cause_counts
         GROUP BY cause
       ),
       day_totals AS (
         SELECT day,
                SUM(count)::int AS total_count
         FROM cause_counts
         GROUP BY day
       )
       SELECT days.day::text AS day,
              cause_totals.cause AS cause,
              COALESCE(cause_counts.count, 0)::int AS count,
              COALESCE(day_totals.total_count, 0)::int AS total_count
       FROM days
       CROSS JOIN cause_totals
       LEFT JOIN cause_counts ON cause_counts.day = days.day AND cause_counts.cause = cause_totals.cause
       LEFT JOIN day_totals ON day_totals.day = days.day
       ORDER BY days.day ASC, cause_totals.total_count DESC, cause_totals.cause ASC`
    ),
    many<{
      shown_count: number;
      dismissed_count: number;
      cta_count: number;
      gate_hits: number;
      unique_shown_people: number;
      unique_cta_people: number;
      dismiss_rate_pct: number;
      cta_rate_pct: number;
      cta_per_shown_person_pct: number;
    }>(
        `WITH events AS (
          SELECT event_name,
            person_id
          FROM ${resolvedEvents} AS analytics_events
          WHERE ${selectedDateFilter}
            AND ${trafficFilter}
            AND event_name IN ('auth_prompt_shown', 'auth_prompt_dismissed', 'auth_prompt_cta_clicked', 'gate_hit_notifications')
        ),
        people AS (
         SELECT person_id,
                BOOL_OR(event_name = 'auth_prompt_shown') AS shown,
                BOOL_OR(event_name = 'auth_prompt_dismissed') AS dismissed,
                BOOL_OR(event_name = 'auth_prompt_cta_clicked') AS clicked
         FROM ${resolvedEvents} AS analytics_events
         WHERE ${selectedDateFilter}
           AND ${trafficFilter}
           AND event_name IN ('auth_prompt_shown', 'auth_prompt_dismissed', 'auth_prompt_cta_clicked')
           AND person_id IS NOT NULL
         GROUP BY person_id
       )
       SELECT
         (SELECT COUNT(*)::int FROM events WHERE event_name = 'auth_prompt_shown') AS shown_count,
         (SELECT COUNT(*)::int FROM events WHERE event_name = 'auth_prompt_dismissed') AS dismissed_count,
         (SELECT COUNT(*)::int FROM events WHERE event_name = 'auth_prompt_cta_clicked') AS cta_count,
         (SELECT COUNT(*)::int FROM events WHERE event_name = 'gate_hit_notifications') AS gate_hits,
         (SELECT COUNT(*)::int FROM people WHERE shown) AS unique_shown_people,
         (SELECT COUNT(*)::int FROM people WHERE clicked) AS unique_cta_people,
         COALESCE(ROUND((100.0 * (SELECT COUNT(*) FROM events WHERE event_name = 'auth_prompt_dismissed') / NULLIF((SELECT COUNT(*) FROM events WHERE event_name = 'auth_prompt_shown'), 0))::numeric, 1), 0)::double precision AS dismiss_rate_pct,
         COALESCE(ROUND((100.0 * (SELECT COUNT(*) FROM events WHERE event_name = 'auth_prompt_cta_clicked') / NULLIF((SELECT COUNT(*) FROM events WHERE event_name = 'auth_prompt_shown'), 0))::numeric, 1), 0)::double precision AS cta_rate_pct,
         COALESCE(ROUND((100.0 * (SELECT COUNT(*) FROM people WHERE clicked) / NULLIF((SELECT COUNT(*) FROM people WHERE shown), 0))::numeric, 1), 0)::double precision AS cta_per_shown_person_pct`
    ),
    many<{ prompt_reason: string; shown_count: number; unique_people: number }>(
      `SELECT COALESCE(metadata->>'prompt_reason', 'unknown') AS prompt_reason,
              COUNT(*)::int AS shown_count,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM ${resolvedEvents} AS analytics_events
       WHERE event_name = 'auth_prompt_shown'
         AND ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY COALESCE(metadata->>'prompt_reason', 'unknown')
       ORDER BY shown_count DESC, unique_people DESC, prompt_reason ASC`
    ),
    many<{ close_reason: string; dismissed_count: number; unique_people: number }>(
      `SELECT COALESCE(metadata->>'close_reason', 'unknown') AS close_reason,
              COUNT(*)::int AS dismissed_count,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM ${resolvedEvents} AS analytics_events
       WHERE event_name = 'auth_prompt_dismissed'
         AND ${selectedDateFilter}
         AND ${trafficFilter}
       GROUP BY COALESCE(metadata->>'close_reason', 'unknown')
       ORDER BY dismissed_count DESC, unique_people DESC, close_reason ASC`
    ),
    many<{ day: string; shown_count: number; cta_count: number; cta_rate_pct: number }>(
      `WITH days AS (
         SELECT generate_series(${recent30StartSql}, ${endDateSql}::date, interval '1 day')::date AS day
       ),
       grouped AS (
         SELECT
           created_at::date AS day,
           COUNT(*) FILTER (WHERE event_name = 'auth_prompt_shown')::int AS shown_count,
           COUNT(*) FILTER (WHERE event_name = 'auth_prompt_cta_clicked')::int AS cta_count
         FROM ${resolvedEvents} AS analytics_events
         WHERE ${selectedDateFilter}
           AND ${trafficFilter}
           AND event_name IN ('auth_prompt_shown', 'auth_prompt_cta_clicked')
         GROUP BY created_at::date
       )
       SELECT
         days.day::text AS day,
         COALESCE(grouped.shown_count, 0)::int AS shown_count,
         COALESCE(grouped.cta_count, 0)::int AS cta_count,
         COALESCE(
           ROUND(
             (100.0 * COALESCE(grouped.cta_count, 0) / NULLIF(COALESCE(grouped.shown_count, 0), 0))::numeric,
             1
           ),
           0
         )::double precision AS cta_rate_pct
       FROM days
       LEFT JOIN grouped ON grouped.day = days.day
       ORDER BY days.day ASC`
    ),
    many<CohortBreakdownRow>(
      `WITH signup_cohorts AS (
         SELECT date_trunc('month', created_at)::date AS cohort,
                id AS user_id,
                created_at AS signup_at
         FROM users
         WHERE ${usersFilter}
           AND ${selectedDateFilter}
           AND created_at + interval '37 days' <= LEAST(now(), (${endDateSql}::date + interval '1 day'))
       ),
       account_events AS MATERIALIZED (
         SELECT analytics_events.person_id, analytics_events.created_at
         FROM ${resolvedEvents} AS analytics_events
         WHERE analytics_events.account_id IS NOT NULL
           AND ${trafficFilter}
       ),
       retention AS (
         SELECT signup_cohorts.cohort,
                signup_cohorts.user_id,
                COALESCE(BOOL_OR(
                  account_events.created_at >= signup_cohorts.signup_at + interval '30 days'
                  AND account_events.created_at < signup_cohorts.signup_at + interval '37 days'
                ), false) AS retained
         FROM signup_cohorts
         LEFT JOIN account_events ON account_events.person_id = signup_cohorts.user_id
         GROUP BY signup_cohorts.cohort, signup_cohorts.user_id
       )
       SELECT retention.cohort::text AS cohort,
              COUNT(*)::int AS signups,
              COUNT(*) FILTER (WHERE retention.retained)::int AS retained,
              COALESCE(ROUND((100.0 * COUNT(*) FILTER (WHERE retention.retained) / NULLIF(COUNT(*), 0))::numeric, 1), 0)::double precision AS retention_pct
       FROM retention
       GROUP BY retention.cohort
       ORDER BY retention.cohort ASC`
    ),
    many<{ dimension: string; value: string; events: number; unique_people: number }>(
      `WITH app_opens AS (
         SELECT person_id,
                metadata,
                source,
                COALESCE(user_agent, '') AS user_agent
         FROM ${resolvedEvents} AS analytics_events
         WHERE event_name = 'app_opened'
           AND ${selectedDateFilter}
           AND ${trafficFilter}
       ), dimensions AS (
         SELECT 'runtime' AS dimension,
                ${RUNTIME_SQL} AS value,
                person_id FROM app_opens
         UNION ALL
         SELECT 'device', ${DEVICE_CLASS_SQL}, person_id FROM app_opens
         UNION ALL
         SELECT 'os', ${OS_FAMILY_SQL}, person_id FROM app_opens
         UNION ALL
         SELECT 'browser', COALESCE(NULLIF(metadata->>'browser_family', ''), CASE
           WHEN user_agent ~* 'edg/' THEN 'edge'
           WHEN user_agent ~* 'firefox|fxios' THEN 'firefox'
           WHEN user_agent ~* 'chrome|crios' THEN 'chrome'
           WHEN user_agent ~* 'safari' THEN 'safari'
           ELSE 'other' END), person_id FROM app_opens
         UNION ALL
         SELECT 'country', ${COUNTRY_SQL}, person_id FROM app_opens
         UNION ALL
         SELECT 'acquisition', ${ACQUISITION_SQL}, person_id FROM app_opens
       )
       SELECT dimension,
              value,
              COUNT(*)::int AS events,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM dimensions
       GROUP BY dimension, value
       ORDER BY dimension ASC, unique_people DESC, events DESC`
    ),
    many<{ metric: string; numerator: number; denominator: number; rate: number }>(
      `WITH person_days AS (
         SELECT person_id,
                COUNT(DISTINCT created_at::date)::int AS active_days,
                BOOL_OR(event_name IN (${ACTIVATION_EVENTS_SQL})) AS activated,
                BOOL_OR(event_name = 'app_opened' AND metadata->>'onboarding_required' = 'true') AS activation_eligible,
                BOOL_OR(event_name IN ('question_asked', 'chat_question_sent')) AS received_answer,
                BOOL_OR(event_name IN ('answer_feedback', 'meaningful_outcome_recorded')) AS outcome_response,
                BOOL_OR(
                  (event_name = 'answer_feedback' AND metadata->>'value' IN ('helpful', 'mildly_helpful'))
                  OR (event_name = 'meaningful_outcome_recorded' AND metadata->>'outcome' IN ('clearer', 'calmer', 'acted'))
                ) AS impactful,
                BOOL_OR(event_name IN ('app_shared', 'share_started')) AS shared
         FROM ${resolvedEvents} AS analytics_events
         WHERE ${selectedDateFilter}
           AND ${trafficFilter}
           AND person_id IS NOT NULL
         GROUP BY person_id
       ), activity AS (
         SELECT
           COUNT(*)::int AS active_people,
           COUNT(*) FILTER (WHERE active_days >= 2)::int AS returning_people,
           COUNT(*) FILTER (WHERE active_days >= 3)::int AS engaged_people,
           COUNT(*) FILTER (WHERE activated)::int AS activated_people,
           COUNT(*) FILTER (WHERE activation_eligible)::int AS activation_eligible_people,
           COUNT(*) FILTER (WHERE activation_eligible AND activated)::int AS eligible_activated_people,
           COUNT(*) FILTER (WHERE received_answer)::int AS answer_people,
           COUNT(*) FILTER (WHERE outcome_response)::int AS outcome_response_people,
           COUNT(*) FILTER (WHERE impactful)::int AS impactful_people,
           COUNT(*) FILTER (WHERE shared)::int AS sharing_people
         FROM person_days
       )
       SELECT 'returning_rate' AS metric, returning_people AS numerator, active_people AS denominator,
              COALESCE(ROUND((100.0 * returning_people / NULLIF(active_people, 0))::numeric, 1), 0)::double precision AS rate FROM activity
       UNION ALL
       SELECT 'engaged_rate', engaged_people, active_people,
              COALESCE(ROUND((100.0 * engaged_people / NULLIF(active_people, 0))::numeric, 1), 0)::double precision FROM activity
       UNION ALL
       SELECT 'activation_rate', activated_people, active_people,
              COALESCE(ROUND((100.0 * activated_people / NULLIF(active_people, 0))::numeric, 1), 0)::double precision FROM activity
       UNION ALL
       SELECT 'eligible_activation_rate', eligible_activated_people, activation_eligible_people,
              COALESCE(ROUND((100.0 * eligible_activated_people / NULLIF(activation_eligible_people, 0))::numeric, 1), 0)::double precision FROM activity
       UNION ALL
       SELECT 'outcome_response_rate', outcome_response_people, answer_people,
              COALESCE(ROUND((100.0 * outcome_response_people / NULLIF(answer_people, 0))::numeric, 1), 0)::double precision FROM activity
       UNION ALL
       SELECT 'positive_outcome_rate', impactful_people, outcome_response_people,
              COALESCE(ROUND((100.0 * impactful_people / NULLIF(outcome_response_people, 0))::numeric, 1), 0)::double precision FROM activity
       UNION ALL
       SELECT 'impact_rate', impactful_people, active_people,
              COALESCE(ROUND((100.0 * impactful_people / NULLIF(active_people, 0))::numeric, 1), 0)::double precision FROM activity
       UNION ALL
       SELECT 'sharing_rate', sharing_people, active_people,
              COALESCE(ROUND((100.0 * sharing_people / NULLIF(active_people, 0))::numeric, 1), 0)::double precision FROM activity`
    ),
    many<{ dimension: string; value: string; count: number; unique_people: number }>(
      `WITH ranked AS (
         SELECT CASE WHEN event_name = 'answer_feedback' THEN 'helpfulness' ELSE 'meaningful_outcome' END AS dimension,
                COALESCE(NULLIF(CASE WHEN event_name = 'answer_feedback' THEN metadata->>'value' ELSE metadata->>'outcome' END, ''), 'unknown') AS value,
                person_id,
                ROW_NUMBER() OVER (
                  PARTITION BY person_id, event_name
                  ORDER BY created_at DESC
                ) AS recency
         FROM ${resolvedEvents} AS analytics_events
         WHERE event_name IN ('answer_feedback', 'meaningful_outcome_recorded')
           AND ${selectedDateFilter}
           AND ${trafficFilter}
           AND person_id IS NOT NULL
       )
       SELECT dimension,
              value,
              COUNT(*)::int AS count,
              COUNT(DISTINCT person_id)::int AS unique_people
       FROM ranked
       WHERE recency = 1
       GROUP BY dimension, value
       ORDER BY dimension ASC, count DESC`
    ),
    many<{ experiment: string; variant: string; exposed: number; converted: number; conversion_rate: number }>(
      `WITH exposures AS (
         SELECT metadata->>'experiment' AS experiment,
                metadata->>'variant' AS variant,
                person_id,
                MIN(created_at) AS exposed_at
         FROM ${resolvedEvents} AS analytics_events
         WHERE event_name = 'experiment_exposed'
           AND ${selectedDateFilter}
           AND ${trafficFilter}
           AND metadata->>'experiment' IS NOT NULL
           AND metadata->>'variant' IS NOT NULL
           AND metadata->>'variant' <> 'unassigned'
           AND COALESCE(metadata->>'eligible', 'true') = 'true'
         GROUP BY metadata->>'experiment', metadata->>'variant', person_id
       ), assignments AS (
         SELECT exposures.experiment,
                exposures.variant,
                exposures.person_id,
                EXISTS (
                  SELECT 1
                  FROM ${resolvedEvents} AS conversions
                  WHERE conversions.person_id = exposures.person_id
                    AND conversions.created_at >= exposures.exposed_at
                    AND (
                      (
                        exposures.experiment = 'activation_onboarding_v1'
                        AND conversions.event_name = 'onboarding_completed'
                      )
                      OR (
                        conversions.event_name = 'experiment_converted'
                        AND conversions.metadata->>'experiment' = exposures.experiment
                        AND conversions.metadata->>'variant' = exposures.variant
                      )
                    )
                    AND ${conversionsTrafficFilter}
                ) AS converted
         FROM exposures
       )
       SELECT experiment,
              variant,
              COUNT(*)::int AS exposed,
              COUNT(*) FILTER (WHERE converted)::int AS converted,
              COALESCE(ROUND((100.0 * COUNT(*) FILTER (WHERE converted) / NULLIF(COUNT(*), 0))::numeric, 1), 0)::double precision AS conversion_rate
       FROM assignments
       GROUP BY experiment, variant
       ORDER BY experiment ASC, variant ASC`
    ),
    many<{ date: string; version: string; events: number }>(
      `WITH landed AS (
         SELECT analytics_events.created_at::date AS date,
                COALESCE(
                  NULLIF(analytics_events.metadata->>'version', ''),
                  NULLIF(analytics_events.metadata->>'build_version', ''),
                  NULLIF(analytics_events.metadata->>'build_id', ''),
                  overlay.build_id
                ) AS version
         FROM ${resolvedEvents} AS analytics_events
         LEFT JOIN (
           SELECT metadata->>'cycle_id' AS cycle_id,
                  MAX(NULLIF(metadata->>'build_id', '')) AS build_id
           FROM analytics_events
           WHERE event_name = 'app_update_overlay_shown'
             AND metadata->>'cycle_id' IS NOT NULL
           GROUP BY 1
         ) AS overlay ON overlay.cycle_id = analytics_events.metadata->>'cycle_id'
         WHERE analytics_events.event_name = 'app_update_refresh_landed'
           AND ${selectedDateFilter}
           AND ${trafficFilter}
       )
       SELECT date::text AS date, version, COUNT(*)::int AS events
       FROM landed
       WHERE version IS NOT NULL
       GROUP BY date, version
       ORDER BY date ASC`
    ),
    many<{ event_name: string; count: number; last_seen_at: string | null }>(
      `SELECT event_name, COUNT(*)::int AS count, MAX(created_at)::text AS last_seen_at
       FROM ${resolvedEvents} AS analytics_events
       WHERE (${trafficFilter} OR COALESCE(analytics_events.source, '') = 'cron')
       GROUP BY event_name
       ORDER BY event_name ASC`
    ),
    many<{ acquisition: string; signups: number; eligible_7d: number; eligible_30d: number; retained_7d: number; retained_30d: number; retention_7d_pct: number | null; retention_30d_pct: number | null }>(
      `WITH signups AS (
         SELECT users.id AS user_id,
                users.created_at AS signup_at
         FROM users
         WHERE ${usersFilter}
           AND users.created_at::date >= ${startDateSql}::date
           AND users.created_at::date <= ${endDateSql}::date
       ), account_events AS MATERIALIZED (
         SELECT analytics_events.person_id, analytics_events.created_at, analytics_events.event_name,
                analytics_events.source, analytics_events.metadata
         FROM ${resolvedEvents} AS analytics_events
         WHERE analytics_events.account_id IS NOT NULL
           AND ${trafficFilter}
       ), first_opens AS (
         -- Identity stitching lets signed-out first opens (and their campaign source) attribute the account.
         SELECT DISTINCT ON (person_id) person_id,
                COALESCE(NULLIF(source, ''), NULLIF(metadata->>'acquisition', ''), 'direct') AS acquisition
         FROM account_events
         WHERE event_name = 'app_opened'
         ORDER BY person_id, created_at ASC
       ), retention AS (
         SELECT signups.user_id,
                COALESCE(first_opens.acquisition, 'direct') AS acquisition,
                -- Only cohorts whose full return window has elapsed can count toward the rate.
                signups.signup_at + interval '14 days' <= LEAST(now(), (${endDateSql}::date + interval '1 day')) AS mature_7d,
                signups.signup_at + interval '37 days' <= LEAST(now(), (${endDateSql}::date + interval '1 day')) AS mature_30d,
                COALESCE(BOOL_OR(account_events.created_at >= signups.signup_at + interval '7 days' AND account_events.created_at < signups.signup_at + interval '14 days'), false) AS retained_7d,
                COALESCE(BOOL_OR(account_events.created_at >= signups.signup_at + interval '30 days' AND account_events.created_at < signups.signup_at + interval '37 days'), false) AS retained_30d
         FROM signups
         LEFT JOIN first_opens ON first_opens.person_id = signups.user_id
         LEFT JOIN account_events ON account_events.person_id = signups.user_id
         GROUP BY signups.user_id, signups.signup_at, first_opens.acquisition
       )
       SELECT acquisition,
              COUNT(*)::int AS signups,
              COUNT(*) FILTER (WHERE mature_7d)::int AS eligible_7d,
              COUNT(*) FILTER (WHERE mature_30d)::int AS eligible_30d,
              COUNT(*) FILTER (WHERE mature_7d AND retained_7d)::int AS retained_7d,
              COUNT(*) FILTER (WHERE mature_30d AND retained_30d)::int AS retained_30d,
              ROUND((100.0 * COUNT(*) FILTER (WHERE mature_7d AND retained_7d) / NULLIF(COUNT(*) FILTER (WHERE mature_7d), 0))::numeric, 1)::double precision AS retention_7d_pct,
              ROUND((100.0 * COUNT(*) FILTER (WHERE mature_30d AND retained_30d) / NULLIF(COUNT(*) FILTER (WHERE mature_30d), 0))::numeric, 1)::double precision AS retention_30d_pct
       FROM retention
       GROUP BY acquisition
       ORDER BY signups DESC, acquisition ASC`
    ),
    Promise.all(usageTrendPromises),
    Promise.all(featureTrendPromises),
    (async () => {
      const [snapshot, vapidStatus, lastDailyCheckedRows] = await Promise.all([
        getNotificationHealthSnapshot(),
        Promise.resolve(getVapidKeyPairStatus()),
        many<{ created_at: string }>(
          `SELECT created_at
           FROM analytics_events
           WHERE event_name = 'notification_daily_checked'
             AND source = 'cron'
           ORDER BY created_at DESC
           LIMIT 1`
        ),
      ]);

      const lastDailyCheckedAt = lastDailyCheckedRows[0]?.created_at ?? null;
      const lastDailyCheckedMinutesAgo = lastDailyCheckedAt
        ? Math.floor((Date.now() - Date.parse(lastDailyCheckedAt)) / 60000)
        : null;
      const cronSecretConfigured = Boolean(process.env.NOTIFICATION_CRON_SECRET?.trim());
      const cronHealthy =
        cronSecretConfigured &&
        lastDailyCheckedMinutesAgo !== null &&
        lastDailyCheckedMinutesAgo <= 36 * 60;
      const cronStatus: "missing_secret" | "stale" | "healthy" = !cronSecretConfigured
        ? "missing_secret"
        : cronHealthy
          ? "healthy"
          : "stale";
      const recommendedAction =
        !vapidStatus.configured || !vapidStatus.keyPairValid
          ? "fix_vapid"
          : cronStatus !== "healthy"
            ? "check_cron"
            : snapshot.enabledSubscriptions === 0
              ? "subscribe"
              : "none";

      return {
        ...snapshot,
        cronSecretConfigured,
        cronHealthy,
        cronStatus,
        lastDailyCheckedAt,
        lastDailyCheckedMinutesAgo,
        vapidConfigured: vapidStatus.configured,
        vapidKeyPairValid: vapidStatus.keyPairValid,
        vapidSubjectConfigured: Boolean((process.env.VAPID_SUBJECT || process.env.VAPID_CLAIM_EMAIL || "").trim()),
        vapidPublicKeyConfigured: Boolean((process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || "").trim()),
        vapidReason: vapidStatus.reason,
        recommendedAction,
      } satisfies NotificationHealthSummary;
    })(),
  ]);

  const [usageDailyRows, usageWeeklyRows, usageMonthlyRows, usageYearlyRows] = usageTrendRows;
  const [featureDailyRows, featureWeeklyRows, featureMonthlyRows, featureYearlyRows] = featureTrendRows;

  const funnelSorted = [...funnelRows].sort((a, b) => a.stage_order - b.stage_order);
  const firstStage = funnelSorted[0]?.unique_people ?? 0;
  const [segmentPerformanceRows, usageRhythmRows, stickinessRows, retentionGridRows] = await insightRowsPromise;
  const notificationOptInRows = await notificationOptInPromise;

  return {
    generatedAt: new Date().toISOString(),
    overview: Object.fromEntries(overviewRows.map((row) => [row.metric, row.value])),
    events30d: eventRows,
    modes30d: modeRows.filter((row) => row.mode),
    daily14d: dailyRows,
    features30d: featureRows,
    featureUsageTrends: {
      daily: featureDailyRows,
      weekly: featureWeeklyRows,
      monthly: featureMonthlyRows,
      yearly: featureYearlyRows,
    },
    usageTrends: {
      daily: usageDailyRows,
      weekly: usageWeeklyRows,
      monthly: usageMonthlyRows,
      yearly: usageYearlyRows,
    },
    funnel30d: funnelSorted.map((stage, index) => {
      const previous = index > 0 ? funnelSorted[index - 1]?.unique_people ?? 0 : stage.unique_people;
      const fromPrevious = previous > 0 ? Number(((stage.unique_people / previous) * 100).toFixed(1)) : 0;
      const fromFirst = firstStage > 0 ? Number(((stage.unique_people / firstStage) * 100).toFixed(1)) : 0;
      return {
        ...stage,
        conversion_from_previous_pct: fromPrevious,
        conversion_from_first_pct: fromFirst,
      };
    }),
    feedback30d: feedbackRows,
    views30d: viewRows,
    topScreens30d: viewRows,
    acquisitionSources30d: sourceRows,
    audienceBreakdowns: audienceBreakdownRows,
    segmentPerformance: segmentPerformanceRows,
    usageRhythm: usageRhythmRows,
    stickiness: stickinessRows,
    notificationOptIn: notificationOptInRows,
    retentionGrid: retentionGridRows,
    growthMetrics: growthMetricRows,
    impactBreakdowns: impactBreakdownRows,
    experiments: experimentRows,
    releaseAnnotations: releaseAnnotationRows,
    eventCoverage: [...ALLOWED_EVENTS].sort().map((eventName) => {
      const observed = eventCoverageRows.find((row) => row.event_name === eventName);
      return { event_name: eventName, count: observed?.count ?? 0, last_seen_at: observed?.last_seen_at ?? null };
    }),
    acquisitionRetention: acquisitionRetentionRows,
    appliedSegments: options.segments ?? {},
    paths30d: pathRows,
    hourlyUsage30d: hourlyRows,
    retentionWeekly: retentionRows,
    retentionMonthly: retentionMonthlyRows,
    cohortBreakdowns: {
      weekly: retentionRows.map((row) => ({
        cohort: row.cohort_week,
        signups: row.signups,
        retained: row.retained_7d,
        retention_pct: row.retention_7d_pct,
      })),
      monthly: retentionMonthlyRows,
    },
    selectedRange: requestedDateRange,
    authFailures30d: authFailureRows,
    topics30d: topicRows,
    emotionalTones30d: emotionRows,
    feedbackByMode30d: feedbackByModeRows,
    journeyRates30d: journeyRateRows,
    languageDistribution30d: languageRows,
    themeDistribution30d: themeRows,
    frictionSignals30d: frictionRows,
    notificationSelfHeal14d: notificationSelfHealRows,
    notificationSyncFailuresByCause: notificationSyncFailureCauseRows,
    notificationSyncFailureTrend: notificationSyncFailureTrendRows,
    notificationHealth: notificationHealthRows,
    authPrompts30d: {
      overview: authPromptOverviewRows[0] ?? {
        shown_count: 0,
        dismissed_count: 0,
        cta_count: 0,
        gate_hits: 0,
        unique_shown_people: 0,
        unique_cta_people: 0,
        dismiss_rate_pct: 0,
        cta_rate_pct: 0,
        cta_per_shown_person_pct: 0,
      },
      reasons: authPromptReasonRows,
      closes: authPromptCloseRows,
      daily14d: authPromptDailyRows,
    },
  };
}

type UpdateRolloutOverviewRow = {
  shown_count: number;
  landed_count: number;
  shown_unique_cycles: number;
  landed_unique_cycles: number;
  landed_matched_cycles: number;
};

type UpdateRolloutLatencyRow = {
  samples: number;
  avg_elapsed_ms: number;
  p50_elapsed_ms: number;
  p95_elapsed_ms: number;
};

type UpdateRolloutHourlyRow = {
  hour_utc: number;
  shown: number;
  landed: number;
};

export async function updateRolloutSummary(windowHours = 24) {
  const boundedWindowHours = Math.min(24 * 14, Math.max(1, Math.floor(windowHours)));

  const [overview, latency, hourly] = await Promise.all([
    many<UpdateRolloutOverviewRow>(
      `WITH scoped AS (
         SELECT event_name, metadata
         FROM analytics_events
         WHERE created_at >= now() - (? * interval '1 hour')
           AND event_name IN ('app_update_overlay_shown', 'app_update_refresh_landed')
       ),
       shown AS (
         SELECT metadata->>'cycle_id' AS cycle_id
         FROM scoped
         WHERE event_name = 'app_update_overlay_shown'
       ),
       landed AS (
         SELECT metadata->>'cycle_id' AS cycle_id
         FROM scoped
         WHERE event_name = 'app_update_refresh_landed'
       )
       SELECT
         (SELECT COUNT(*)::int FROM shown) AS shown_count,
         (SELECT COUNT(*)::int FROM landed) AS landed_count,
         (SELECT COUNT(DISTINCT cycle_id)::int FROM shown WHERE cycle_id IS NOT NULL AND cycle_id <> '') AS shown_unique_cycles,
         (SELECT COUNT(DISTINCT cycle_id)::int FROM landed WHERE cycle_id IS NOT NULL AND cycle_id <> '') AS landed_unique_cycles,
         (SELECT COUNT(DISTINCT landed.cycle_id)::int
            FROM landed
            JOIN shown ON shown.cycle_id = landed.cycle_id
           WHERE landed.cycle_id IS NOT NULL AND landed.cycle_id <> '') AS landed_matched_cycles`,
      boundedWindowHours
    ),
    many<UpdateRolloutLatencyRow>(
      `SELECT
         COUNT(*)::int AS samples,
         COALESCE(ROUND(AVG((metadata->>'elapsed_ms')::numeric), 2), 0)::double precision AS avg_elapsed_ms,
         COALESCE(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY (metadata->>'elapsed_ms')::numeric), 0)::double precision AS p50_elapsed_ms,
         COALESCE(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY (metadata->>'elapsed_ms')::numeric), 0)::double precision AS p95_elapsed_ms
       FROM analytics_events
       WHERE event_name = 'app_update_refresh_landed'
         AND created_at >= now() - (? * interval '1 hour')
         AND metadata->>'elapsed_ms' ~ '^[0-9]+(\\.[0-9]+)?$'`,
      boundedWindowHours
    ),
    many<UpdateRolloutHourlyRow>(
      `SELECT
         EXTRACT(HOUR FROM created_at)::int AS hour_utc,
         COUNT(*) FILTER (WHERE event_name = 'app_update_overlay_shown')::int AS shown,
         COUNT(*) FILTER (WHERE event_name = 'app_update_refresh_landed')::int AS landed
       FROM analytics_events
       WHERE event_name IN ('app_update_overlay_shown', 'app_update_refresh_landed')
         AND created_at >= now() - (? * interval '1 hour')
       GROUP BY EXTRACT(HOUR FROM created_at)
       ORDER BY hour_utc ASC`,
      boundedWindowHours
    ),
  ]);

  const overviewRow = overview[0] ?? {
    shown_count: 0,
    landed_count: 0,
    shown_unique_cycles: 0,
    landed_unique_cycles: 0,
    landed_matched_cycles: 0,
  };
  const latencyRow = latency[0] ?? {
    samples: 0,
    avg_elapsed_ms: 0,
    p50_elapsed_ms: 0,
    p95_elapsed_ms: 0,
  };

  const landedPerShown = overviewRow.shown_count > 0
    ? Number((overviewRow.landed_count / overviewRow.shown_count).toFixed(4))
    : 0;
  const cycleMatchRate = overviewRow.shown_unique_cycles > 0
    ? Number((overviewRow.landed_matched_cycles / overviewRow.shown_unique_cycles).toFixed(4))
    : 0;

  return {
    windowHours: boundedWindowHours,
    generatedAt: new Date().toISOString(),
    events: {
      shown: overviewRow.shown_count,
      landed: overviewRow.landed_count,
      landedPerShown,
    },
    cycles: {
      shownUnique: overviewRow.shown_unique_cycles,
      landedUnique: overviewRow.landed_unique_cycles,
      matched: overviewRow.landed_matched_cycles,
      matchRate: cycleMatchRate,
    },
    latencyMs: {
      samples: latencyRow.samples,
      average: latencyRow.avg_elapsed_ms,
      p50: latencyRow.p50_elapsed_ms,
      p95: latencyRow.p95_elapsed_ms,
    },
    hourly,
  };
}

export async function modeFitCalibrationSummary(windowHours = 24 * 14) {
  const boundedWindowHours = Math.min(24 * 90, Math.max(1, Math.floor(windowHours)));
  const internalExclusions = await loadInternalAnalyticsExclusions();
  const humanProductionTraffic = trafficFilterWhere(false, "analytics_events", internalExclusions);
  const rows = await many<{
    policy: string;
    predictions: number;
    vetoes: number;
    feedback_samples: number;
    useful: number;
    not_relevant: number;
  }>(
    `WITH predictions AS (
       SELECT metadata->>'prediction_id' AS prediction_id,
              COALESCE(NULLIF(metadata->>'policy', ''), 'unknown') AS policy
       FROM analytics_events
       WHERE event_name = 'mode_fit_prediction'
         AND created_at >= now() - (? * interval '1 hour')
         AND metadata->>'prediction_id' IS NOT NULL
         AND ${humanProductionTraffic}
     ), outcomes AS (
       SELECT metadata->>'prediction_id' AS prediction_id,
              BOOL_OR(metadata->>'signal' = 'veto') AS vetoed,
              BOOL_OR(metadata->>'signal' = 'answer_feedback') AS has_feedback,
              BOOL_OR(metadata->>'signal' = 'answer_feedback' AND metadata->>'value' IN ('helpful', 'mildly_helpful')) AS useful,
              BOOL_OR(metadata->>'signal' = 'answer_feedback' AND metadata->>'value' = 'not_relevant') AS not_relevant
       FROM analytics_events
       WHERE event_name = 'mode_fit_outcome'
         AND created_at >= now() - (? * interval '1 hour')
         AND ${humanProductionTraffic}
       GROUP BY metadata->>'prediction_id'
     )
     SELECT predictions.policy,
            COUNT(*)::int AS predictions,
            COUNT(*) FILTER (WHERE outcomes.vetoed)::int AS vetoes,
            COUNT(*) FILTER (WHERE outcomes.has_feedback)::int AS feedback_samples,
            COUNT(*) FILTER (WHERE outcomes.useful)::int AS useful,
            COUNT(*) FILTER (WHERE outcomes.not_relevant)::int AS not_relevant
     FROM predictions
     LEFT JOIN outcomes USING (prediction_id)
     GROUP BY predictions.policy
     ORDER BY predictions.policy`,
    boundedWindowHours,
    boundedWindowHours,
  );

  return {
    windowHours: boundedWindowHours,
    generatedAt: new Date().toISOString(),
    policies: rows.map((row) => ({
      ...row,
      vetoRate: row.predictions ? Number((row.vetoes / row.predictions).toFixed(4)) : 0,
      usefulnessRate: row.feedback_samples ? Number((row.useful / row.feedback_samples).toFixed(4)) : 0,
      notRelevantRate: row.feedback_samples ? Number((row.not_relevant / row.feedback_samples).toFixed(4)) : 0,
      interpretation: row.policy === "shadow"
        ? "notRelevantRate is a missed-switch proxy for retained selected-lens answers"
        : "vetoRate and notRelevantRate are false-switch guardrails",
    })),
  };
}
