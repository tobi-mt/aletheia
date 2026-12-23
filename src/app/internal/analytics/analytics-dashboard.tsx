"use client";

import { type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { getTranslation, loadTranslationsWithFallbackSync, type TranslationData } from "@/lib/translations";
import { type LanguageCode } from "@/lib/localization";
import { installNativeWebFetchProxy } from "@/lib/native-web";
import { boundedSeriesRange, bucketGrowthSeries, compareProportions, formatShare, latestPeriodGrowth, niceTicks, partialBucketIndices, percentagePointChange, pooledCohortRetention, segmentFindings, summarizeRetentionGrid, trailingAverage, type RetentionGridRow, type SegmentFinding, type SegmentPerformanceRow } from "@/lib/analytics-stats";

installNativeWebFetchProxy();

const SUPPORTED_ANALYTICS_LANGUAGES: LanguageCode[] = ["en", "es", "fr", "pt", "de", "yo", "ig", "ha", "tl", "ar", "hi"];

type PeriodKey = "daily" | "weekly" | "monthly" | "yearly";
type DashboardView = "overview" | "audience" | "engagement" | "journeys" | "operations";
type RangePreset = "all" | "7" | "30" | "90" | "365" | "custom";
type TrendSegments = { identity: "all" | "signed_in" | "anonymous"; device: string; country: string; acquisition: string; language: string };

type UserRow = {
  id: string;
  email: string;
  name: string | null;
  login_count: number;
  last_seen_at: string | null;
  created_at: string;
};

type UsersPayload = {
  users: UserRow[];
  total: number;
  limit: number;
  offset: number;
};

type FunnelStage = {
  stage: string;
  stage_order: number;
  unique_people: number;
  conversion_from_previous_pct: number;
  conversion_from_first_pct: number;
};

type FeatureRow = {
  feature: string;
  event_name: string;
  actions: number;
  unique_people: number;
};

type UsageTrendRow = {
  bucket_start: string;
  bucket_label: string;
  events: number;
  unique_people: number;
  new_users: number;
  total_users?: number;
  /** People whose first-ever visit falls in this bucket; the rest of unique_people are returning. */
  new_people?: number;
};

type FeatureTrendRow = {
  bucket_start: string;
  bucket_label: string;
  feature: string;
  event_name: string;
  actions: number;
  unique_people: number;
};

type CohortBreakdownRow = {
  cohort: string;
  signups: number;
  retained: number;
  retention_pct: number;
};

type RetentionRow = {
  cohort_week: string;
  signups: number;
  retained_7d: number;
  retention_7d_pct: number;
};

type ScreenRow = {
  view: string;
  count: number;
  unique_people: number;
};

type AudienceBreakdownRow = {
  dimension: "runtime" | "device" | "os" | "browser" | "country" | "acquisition";
  value: string;
  events: number;
  unique_people: number;
};

type GrowthMetricRow = {
  metric:
    | "returning_rate"
    | "engaged_rate"
    | "activation_rate"
    | "eligible_activation_rate"
    | "outcome_response_rate"
    | "positive_outcome_rate"
    | "impact_rate"
    | "sharing_rate";
  numerator: number;
  denominator: number;
  rate: number;
};

type ImpactBreakdownRow = {
  dimension: "helpfulness" | "meaningful_outcome";
  value: string;
  count: number;
  unique_people: number;
};

type ExperimentRow = {
  experiment: string;
  variant: string;
  exposed: number;
  converted: number;
  conversion_rate: number;
};

type AuthFailureRow = {
  method: string;
  flow: string;
  platform: string;
  category: string;
  reason: string;
  count: number;
  unique_people: number;
};

type TopicRow = {
  topic: string;
  count: number;
  unique_people: number;
  feedback_count?: number;
  helpful_rate: number | null;
};

type DistributionRow = {
  language?: string;
  theme?: string;
  count: number;
  unique_people: number;
};

type FrictionRow = {
  area: string;
  count: number;
  unique_people: number;
};

type AuthPromptOverview = {
  shown_count: number;
  dismissed_count: number;
  cta_count: number;
  unique_shown_people: number;
  unique_cta_people: number;
  dismiss_rate_pct: number;
  cta_rate_pct: number;
};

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

type UsageRhythmRow = { clock: "local" | "utc"; day_of_week: number; hour: number; events: number; people: number };
type StickinessRow = { window_name: "current" | "previous"; as_of: string; avg_daily_people: number | null; weekly_people: number; monthly_people: number };

type AnalyticsPayload = {
  overview: Record<string, number>;
  features30d: FeatureRow[];
  usageTrends: Record<PeriodKey, UsageTrendRow[]>;
  featureUsageTrends: Record<PeriodKey, FeatureTrendRow[]>;
  topScreens30d: ScreenRow[];
  funnel30d: FunnelStage[];
  retentionWeekly: RetentionRow[];
  retentionMonthly: CohortBreakdownRow[];
  cohortBreakdowns: {
    weekly: CohortBreakdownRow[];
    monthly: CohortBreakdownRow[];
  };
  notificationDeliveryReport?: NotificationDeliveryReportPayload | null;
  notificationSyncFailuresByCause?: NotificationSyncFailureCauseRow[];
  notificationSyncFailureTrend?: NotificationSyncFailureTrendRow[];
  selectedRange?: {
    startDate: string;
    endDate: string;
  };
  views30d?: ScreenRow[];
  audienceBreakdowns?: AudienceBreakdownRow[];
  segmentPerformance?: SegmentPerformanceRow[];
  usageRhythm?: UsageRhythmRow[];
  stickiness?: StickinessRow[];
  notificationOptIn?: Array<{ step: string; people: number }>;
  retentionGrid?: RetentionGridRow[];
  growthMetrics?: GrowthMetricRow[];
  impactBreakdowns?: ImpactBreakdownRow[];
  experiments?: ExperimentRow[];
  authFailures30d?: AuthFailureRow[];
  topics30d?: TopicRow[];
  languageDistribution30d?: DistributionRow[];
  themeDistribution30d?: DistributionRow[];
  frictionSignals30d?: FrictionRow[];
  authPrompts30d?: { overview: AuthPromptOverview };
  releaseAnnotations?: Array<{ date: string; version: string; events: number }>;
  eventCoverage?: Array<{ event_name: string; count: number; last_seen_at: string | null }>;
  acquisitionRetention?: Array<{ acquisition: string; signups: number; eligible_7d?: number; eligible_30d?: number; retained_7d: number; retained_30d: number; retention_7d_pct: number | null; retention_30d_pct: number | null }>;
  appliedSegments?: Partial<TrendSegments>;
  generatedAt?: string;
};

type NotificationDeliveryReason =
  | "before window"
  | "already sent today"
  | "no active subscription"
  | "VAPID failure"
  | "no recipient row"
  | "push endpoint rejected"
  | null;

type NotificationDeliveryReportRow = {
  userId: string;
  name: string | null;
  avatarUrl: string | null;
  activeSubscriptionCount: number;
  activeNativeDeviceCount?: number;
  nativeLastSentAt?: string | null;
  latestSubscriptionId: string | null;
  preferredLocalHour: number | null;
  preferredTimezone: string | null;
  timezoneMode: string | null;
  deliveryStrategy: string | null;
  lastSentAt: string | null;
  lastGratitudeSentAt: string | null;
  lastChallengeNotifiedAt: string | null;
  lastRefreshedAt: string | null;
  refreshDueAt: string | null;
  refreshDue: boolean;
  dailyWisdomReason: NotificationDeliveryReason;
  gratitudeReason: NotificationDeliveryReason;
  challengeReminderReason: NotificationDeliveryReason;
  commentReason: NotificationDeliveryReason;
  nudgeReason: NotificationDeliveryReason;
  recentPushFailureReason: string | null;
  recentPushFailureAt: string | null;
  recentPushFailureCount: number;
  recentEndpointRejectedCount: number;
  recentVapidFailureCount: number;
  recentNoRecipientRowCount: number;
  issueCount: number;
};

type NotificationDeliveryReportPayload = {
  generatedAt: string;
  lookbackDays: number;
  vapid: {
    configured: boolean;
    keyPairValid: boolean;
    reason: string;
  };
  summary: {
    totalUsers: number;
    usersWithActiveSubscriptions: number;
    usersWithoutActiveSubscriptions: number;
    usersWithNativePush?: number;
    usersReachable?: number;
    usersBeforeWindow: number;
    usersAlreadySentToday: number;
    usersWithNoRecipientRow: number;
    usersWithPushEndpointRejected: number;
    usersWithVapidFailure: number;
    usersWithRefreshDue: number;
    usersWithIssues: number;
  };
  rows: NotificationDeliveryReportRow[];
};

const SECRET_KEY = "aletheia_analytics_admin_secret";
const PERSISTENT_SECRET_KEY = "aletheia_analytics_admin_secret_remembered";
const USER_PAGE_SIZE = 50;
const PERIOD_ORDER: PeriodKey[] = ["daily", "weekly", "monthly", "yearly"];
const DASHBOARD_VIEWS: Array<{ key: DashboardView; translationKey: string; fallback: string }> = [
  { key: "overview", translationKey: "internalAnalytics.views.overview", fallback: "Overview" },
  { key: "audience", translationKey: "internalAnalytics.views.audience", fallback: "Audience" },
  { key: "engagement", translationKey: "internalAnalytics.views.engagement", fallback: "Engagement" },
  { key: "journeys", translationKey: "internalAnalytics.views.journeys", fallback: "Journeys" },
  { key: "operations", translationKey: "internalAnalytics.views.operations", fallback: "Operations" },
];
const PERIOD_META: Record<PeriodKey, { title: string; controlLabel: string; growthLabel: string }> = {
  daily: { title: "Daily trend", controlLabel: "Day", growthLabel: "Day over day" },
  weekly: { title: "Weekly trend", controlLabel: "Week", growthLabel: "Week over week" },
  monthly: { title: "Monthly trend", controlLabel: "Month", growthLabel: "Month over month" },
  yearly: { title: "Yearly trend", controlLabel: "Year", growthLabel: "Year over year" },
};

const FEATURE_SERIES = [
  { key: "questions_asked", label: "Questions asked", color: "#0f766e" },
  { key: "decisions_started", label: "Decisions started", color: "#2563eb" },
  { key: "reflections_saved", label: "Reflections saved", color: "#d97706" },
  { key: "counsel_contacts", label: "Counsel contacts", color: "#7c3aed" },
  { key: "notifications_enabled", label: "Notifications enabled", color: "#059669" },
  { key: "app_shares", label: "App shares", color: "#dc2626" },
] as const;

const DEFAULT_DATE_RANGE = getDefaultDateRange();

type ChartSeries = {
  label: string;
  color: string;
  values: number[];
  /** Plot against a right-hand axis so series of different magnitude stay readable. */
  axis?: "secondary";
  /** Reference lines such as moving averages. */
  dashed?: boolean;
};

type DashboardInsight = {
  priority: number;
  eyebrow: string;
  title: string;
  detail: string;
  action: string;
  tone: "rose" | "amber" | "blue" | "teal";
};

type SegmentDimension = "country" | "runtime" | "os" | "device" | "acquisition";

const SEGMENT_DIMENSIONS: Array<{ key: SegmentDimension; label: string; plural: string }> = [
  { key: "country", label: "Country", plural: "countries" },
  { key: "runtime", label: "App platform", plural: "platforms" },
  { key: "os", label: "Operating system", plural: "operating systems" },
  { key: "device", label: "Device", plural: "device types" },
  { key: "acquisition", label: "Source", plural: "sources" },
];

const SEGMENT_VALUE_LABELS: Record<string, string> = {
  ios_app: "iOS app",
  android_app: "Android app",
  pwa: "Installed web app",
  web: "Browser",
  ios: "iOS",
  macos: "macOS",
  ig: "Instagram",
  fb: "Facebook",
  instagram: "Instagram",
  facebook: "Facebook",
  substack: "Substack",
  direct: "Direct",
  unknown: "Unknown",
};

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function formatSegmentValue(dimension: string, value: string) {
  if (dimension === "country" && /^[A-Z]{2}$/.test(value)) {
    try {
      return new Intl.DisplayNames(["en"], { type: "region" }).of(value) ?? value;
    } catch {
      return value;
    }
  }
  return SEGMENT_VALUE_LABELS[value] ?? formatLabel(value);
}

function formatCohortDate(cohort: string, granularity: "week" | "month") {
  const date = new Date(`${cohort.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.valueOf())) return cohort;
  return granularity === "week"
    ? `Week of ${date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`
    : date.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

function formatLanguageName(code: string) {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

const COUNTRY_ESTIMATE_NOTE = "Country estimated from the device time zone, not a verified location; travel, VPNs, and manual clock settings can differ.";

// True when any person in this segment was placed by device time zone rather than network geo headers.
function isEstimatedSegment(rows: SegmentPerformanceRow[], dimension: string, value: string) {
  return dimension === "country" && (rows.find((row) => row.dimension === dimension && row.value === value)?.inferred ?? 0) > 0;
}

function segmentFindingName(rows: SegmentPerformanceRow[], dimension: string, value: string) {
  return `${formatSegmentValue(dimension, value)}${isEstimatedSegment(rows, dimension, value) ? " (time-zone estimate)" : ""}`;
}

function segmentDimensionMeta(dimension: string) {
  return SEGMENT_DIMENSIONS.find((entry) => entry.key === dimension) ?? { key: dimension, label: formatLabel(dimension), plural: "segments" };
}

const USER_SIDE_AUTH_CATEGORIES = new Set(["canceled", "validation", "bad_credentials", "rate_limit", "automation"]);
const LABEL_WORDS: Record<string, string> = { oauth: "OAuth", ios: "iOS", pwa: "PWA", api: "API", url: "URL", vapid: "VAPID", ui: "UI" };

function formatPeople(count: number) {
  return `${formatCount(count)} ${count === 1 ? "person" : "people"}`;
}

function formatLabel(value: string) {
  return value
    .split("_")
    .map((chunk) => LABEL_WORDS[chunk.toLowerCase()] ?? chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

function formatPeriodBucket(period: PeriodKey, bucketStart: string) {
  const date = new Date(bucketStart);
  if (Number.isNaN(date.valueOf())) {
    return bucketStart;
  }

  if (period === "yearly") {
    return String(date.getUTCFullYear());
  }

  if (period === "monthly") {
    return date.toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
  }

  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}

function formatDateLabel(value: string) {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.valueOf())) {
    return value;
  }
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function formatCount(value: number) {
  return value.toLocaleString();
}

function formatTimestamp(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? value
    : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

function normalizeAnalyticsLanguage(value: string | undefined | null): LanguageCode {
  const candidate = value?.split("-")?.[0]?.toLowerCase() as LanguageCode | undefined;
  return candidate && SUPPORTED_ANALYTICS_LANGUAGES.includes(candidate) ? candidate : "en";
}

function formatRelativeTime(value: string | null, reportTs: (key: string) => string) {
  if (!value) {
    return reportTs("internalAnalytics.notYet");
  }

  const ts = Date.parse(value);
  if (Number.isNaN(ts)) {
    return value;
  }

  const diffMs = ts - Date.now();
  const absoluteMinutes = Math.abs(Math.round(diffMs / 60000));
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (absoluteMinutes < 60) {
    return formatter.format(Math.round(diffMs / 60000), "minute");
  }

  const absoluteHours = Math.abs(Math.round(diffMs / 3600000));
  if (absoluteHours < 24) {
    return formatter.format(Math.round(diffMs / 3600000), "hour");
  }

  return formatter.format(Math.round(diffMs / 86400000), "day");
}

function getDefaultDateRange() {
  const endDate = new Date().toISOString().slice(0, 10);
  const startDate = "1970-01-01";
  return { startDate, endDate };
}

function getPresetDateRange(days: number) {
  const endDate = new Date().toISOString().slice(0, 10);
  const startDate = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return { startDate, endDate };
}

function getPreviousDateRange(range: { startDate: string; endDate: string }) {
  const start = new Date(`${range.startDate}T00:00:00Z`);
  const end = new Date(`${range.endDate}T00:00:00Z`);
  const duration = end.getTime() - start.getTime() + 24 * 60 * 60 * 1000;
  const previousEnd = new Date(start.getTime() - 24 * 60 * 60 * 1000);
  const previousStart = new Date(previousEnd.getTime() - duration + 24 * 60 * 60 * 1000);
  return { startDate: previousStart.toISOString().slice(0, 10), endDate: previousEnd.toISOString().slice(0, 10) };
}

function formatRangeLabel(range?: { startDate: string; endDate: string } | null, reportTs?: (key: string) => string) {
  if (!range?.startDate || !range?.endDate) {
    return reportTs ? reportTs("internalAnalytics.selectedRange") : "";
  }
  if (range.startDate === "1970-01-01") return "All time";

  const formatter = new Intl.DateTimeFormat("en-GB", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

  const start = new Date(`${range.startDate}T00:00:00Z`);
  const end = new Date(`${range.endDate}T00:00:00Z`);

  if (Number.isNaN(start.valueOf()) || Number.isNaN(end.valueOf())) {
    return `${range.startDate} - ${range.endDate}`;
  }

  return `${formatter.format(start)} - ${formatter.format(end)}`;
}

function formatNotificationReason(reason: NotificationDeliveryReason, reportTs: (key: string) => string) {
  switch (reason) {
    case null:
      return reportTs("internalAnalytics.ready");
    case "before window":
      return reportTs("internalAnalytics.beforeWindow");
    case "already sent today":
      return reportTs("internalAnalytics.alreadySentToday");
    case "no active subscription":
      return reportTs("internalAnalytics.noActiveSubscription");
    case "VAPID failure":
      return reportTs("internalAnalytics.vapidFailure");
    case "no recipient row":
      return reportTs("internalAnalytics.noRecipientRow");
    case "push endpoint rejected":
      return reportTs("internalAnalytics.pushEndpointRejected");
    default:
      return reportTs("internalAnalytics.ready");
  }
}

const NOTIFICATION_BLOCKER_LABELS: Record<string, string> = {
  none: "Nothing blocking: could turn reminders on",
  already_enabled: "Reminders already on",
  sign_in_required: "Signed out: an account is required",
  unsupported_browser: "Browser can't receive push (e.g. iPhone Safari without Home Screen install)",
  not_configured: "Push not configured on the server",
  permission_denied: "Notifications blocked in browser settings",
  not_recorded: "Not recorded (visits before blocker tracking)",
};

function summarizeNotificationOptIn(rows: Array<{ step: string; people: number }> | undefined) {
  const list = rows ?? [];
  const value = (step: string) => list.find((row) => row.step === step)?.people ?? 0;
  const blockers = list
    .filter((row) => row.step.startsWith("blocker:") && row.people > 0)
    .map((row) => {
      const key = row.step.slice("blocker:".length);
      return { key, label: NOTIFICATION_BLOCKER_LABELS[key] ?? formatLabel(key), people: row.people };
    })
    .sort((a, b) => b.people - a.people);
  return {
    available: rows !== undefined,
    openedSettings: value("opened_settings"),
    signInClicked: value("sign_in_clicked"),
    enabled: value("enabled"),
    blockers,
  };
}

function formatNotificationSyncFailureCause(cause: string, reportTs: (key: string) => string) {
  switch (cause) {
    case "sign_in_required":
      return reportTs("notifications.apiSignInRequired");
    case "invalid_subscription":
      return reportTs("notifications.apiInvalidSubscription");
    case "invalid_json":
    case "body_required":
    case "body_too_large":
      return reportTs("notifications.apiInvalidInput");
    case "not_configured":
      return reportTs("notifications.apiNotConfigured");
    case "save_failed":
      return reportTs("notifications.apiSaveFailed");
    case "permission_denied":
      return "Person declined the browser permission";
    case "missing_public_key":
      return "Web push key missing on server";
    case "subscription_save_failed":
      return "Subscription could not be saved";
    case "client_exception":
      return "Browser error while subscribing";
    case "native_registration_failed":
      return "App could not register for push";
    case "native_subscription_save_failed":
      return "App push device could not be saved";
    case "test_delivery_failed":
      return "Test notification did not arrive";
    case "unknown":
      return reportTs("internalAnalytics.unknownCause");
    default:
      return reportTs("internalAnalytics.unknownCause");
  }
}

function formatNotificationDeliveryStrategy(strategy: string | null, reportTs: (key: string) => string) {
  switch (strategy) {
    case "morning":
      return reportTs("internalAnalytics.deliveryStrategyMorning");
    case "midday":
      return reportTs("internalAnalytics.deliveryStrategyMidday");
    case "evening":
      return reportTs("internalAnalytics.deliveryStrategyEvening");
    case "custom":
      return reportTs("internalAnalytics.deliveryStrategyCustom");
    default:
      return reportTs("internalAnalytics.none");
  }
}

function formatNotificationTimezoneMode(mode: string | null, reportTs: (key: string) => string) {
  switch (mode) {
    case "auto":
      return reportTs("internalAnalytics.timezoneModeAutomatic");
    case "manual":
      return reportTs("internalAnalytics.timezoneModeManual");
    default:
      return reportTs("internalAnalytics.none");
  }
}

function notificationReasonTone(reason: NotificationDeliveryReason) {
  switch (reason) {
    case null:
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "before window":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "already sent today":
      return "border-sky-200 bg-sky-50 text-sky-800";
    case "no active subscription":
      return "border-rose-200 bg-rose-50 text-rose-800";
    case "VAPID failure":
      return "border-orange-200 bg-orange-50 text-orange-800";
    case "no recipient row":
      return "border-violet-200 bg-violet-50 text-violet-800";
    case "push endpoint rejected":
      return "border-red-200 bg-red-50 text-red-800";
    default:
      return "border-slate-200 bg-slate-50 text-slate-700";
  }
}

function rollingWeekGrowth(values: number[], partialIndices: number[]) {
  const partial = new Set(partialIndices);
  const averages = trailingAverage(values, 7);
  return averages.map((value, index) => {
    if (index < 13 || partial.has(index)) return null;
    const previous = averages[index - 7];
    return previous > 0 ? Math.round(((value - previous) / previous) * 1000) / 10 : null;
  });
}

function buildUsageSeries(rows: UsageTrendRow[], period: PeriodKey) {
  const showSmoothing = period === "daily" && rows.length > 14;
  return {
    labels: rows.map((row) => row.bucket_start),
    series: [
      {
        label: "Events",
        color: "#0f766e",
        values: rows.map((row) => row.events),
      },
      {
        label: "Active people",
        color: "#2563eb",
        values: rows.map((row) => row.unique_people),
        axis: "secondary",
      },
      ...(showSmoothing ? [{
        label: "Active people, 7-day average",
        color: "#1e3a8a",
        values: trailingAverage(rows.map((row) => row.unique_people), 7),
        axis: "secondary" as const,
        dashed: true,
      }] : []),
    ] satisfies ChartSeries[],
    totals: {
      events: rows.reduce((sum, row) => sum + row.events, 0),
      averageUsers: rows.length > 0 ? rows.reduce((sum, row) => sum + row.unique_people, 0) / rows.length : 0,
      newUsers: rows.reduce((sum, row) => sum + row.new_users, 0),
      peakEvents: rows.reduce((max, row) => Math.max(max, row.events), 0),
    },
  };
}

function percentageChange(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 100);
}

function buildRangeMomentum(rows: UsageTrendRow[], generatedAt?: string) {
  const generatedDay = generatedAt?.slice(0, 10);
  const completedRows = generatedDay
    ? rows.filter((row) => row.bucket_start.slice(0, 10) < generatedDay)
    : rows;
  const [previous, current] = completedRows.slice(-2);
  if (!previous || !current) {
    return { eventChange: null, activeUserChange: null, peopleBase: 0, eventBase: 0, currentPeople: null, previousPeople: null, currentEvents: null, previousEvents: null };
  }
  return {
    currentPeople: current.unique_people,
    previousPeople: previous.unique_people,
    currentEvents: current.events,
    previousEvents: previous.events,
    eventChange: percentageChange(current.events, previous.events),
    activeUserChange: percentageChange(current.unique_people, previous.unique_people),
    peopleBase: Math.max(current.unique_people, previous.unique_people),
    eventBase: Math.max(current.events, previous.events),
  };
}

function formatDelta(value: number | null) {
  if (value === null) return "New";
  if (value === 0) return "Flat";
  return `${value > 0 ? "+" : ""}${value}%`;
}

function formatComparison(current: number, previous: number | undefined) {
  if (previous === undefined) return "No prior all-time baseline";
  if (previous === 0) return current === 0 ? "No change vs previous period" : "New vs previous period";
  const change = ((current - previous) / previous) * 100;
  return `${change >= 0 ? "+" : ""}${change.toFixed(1)}% vs previous period`;
}

function formatRateComparison(current: number | null | undefined, previous: number | null | undefined) {
  if (current === null || current === undefined) return undefined;
  if (previous === null || previous === undefined) return "No comparable prior rate";
  const change = percentagePointChange(current, previous);
  return change === 0 ? "No change vs previous period" : `${change > 0 ? "+" : ""}${change.toFixed(1)} pp vs previous period`;
}

function hasRateSample(metric?: { denominator: number } | null): metric is { denominator: number; numerator: number; rate: number } {
  return Boolean(metric && metric.denominator > 0);
}

function formatRateValue(metric?: { numerator: number; denominator: number; rate: number } | null) {
  return hasRateSample(metric) ? `${metric.rate}%` : "—";
}

function formatRateSample(metric?: { numerator: number; denominator: number } | null, unit = "people") {
  return metric && metric.denominator > 0 ? `${formatCount(metric.numerator)} of ${formatCount(metric.denominator)} ${unit}` : "Not enough data yet";
}

function formatPValue(value: number | null) {
  if (value === null) return "Insufficient sample";
  return value < 0.001 ? "p < 0.001" : `p = ${value.toFixed(3)}`;
}

const MIN_SAMPLE_FOR_INSIGHT = 10;
// Builds before this date tagged every visitor as returning, so first-run funnels and eligible activation start here.
const FIRST_RUN_TRACKING_SINCE = "5 Dec 2026";
const MIN_DAILY_PEOPLE_FOR_CHANGE_ALERT = 20;
const MIN_DAILY_EVENTS_FOR_CHANGE_ALERT = 100;

function buildDashboardInsights({ funnelRows, growthMetrics, notificationIssues, activeSubscriptions, authFailureRows, authPrompt, latestRetention, segmentGaps = [], segmentRows = [] }: {
  funnelRows: FunnelStage[];
  growthMetrics: Record<string, GrowthMetricRow>;
  notificationIssues: number;
  activeSubscriptions?: number | null;
  authFailureRows: AuthFailureRow[];
  authPrompt?: AuthPromptOverview;
  latestRetention?: ReturnType<typeof pooledCohortRetention>;
  segmentGaps?: SegmentFinding[];
  segmentRows?: SegmentPerformanceRow[];
}): DashboardInsight[] {
  const insights: DashboardInsight[] = [];
  const largestDrop = funnelRows.slice(1).map((stage, index) => ({
    stage,
    previous: funnelRows[index],
    drop: Math.max(0, 100 - stage.conversion_from_previous_pct),
  })).filter((transition) => transition.previous.unique_people >= MIN_SAMPLE_FOR_INSIGHT).sort((a, b) => b.drop - a.drop)[0];

  if (largestDrop && largestDrop.drop > 0) insights.push({
    priority: largestDrop.drop >= 50 ? 100 : 70,
    eyebrow: "Journey",
    title: `Reduce the ${formatLabel(largestDrop.previous.stage)} → ${formatLabel(largestDrop.stage.stage)} drop`,
    detail: `${largestDrop.drop.toFixed(1)}% did not reach the next step; ${formatCount(largestDrop.stage.unique_people)} continued.`,
    action: "Review this transition first, then test one focused change and measure the same conversion again.",
    tone: largestDrop.drop >= 50 ? "rose" : "amber",
  });

  const activation = growthMetrics.activation_rate;
  if (activation && activation.denominator > 0 && activation.rate < 40 && (!largestDrop || largestDrop.drop < 50)) insights.push({
    priority: 90, eyebrow: "Activation", title: "Help more people reach a first meaningful action",
    detail: `${activation.rate}% activated (${formatCount(activation.numerator)} of ${formatCount(activation.denominator)} people).`,
    action: "Shorten the path from app open to asking, deciding, reflecting, gratitude, or Scripture.", tone: "rose",
  });

  const impact = growthMetrics.impact_rate;
  if (impact && impact.denominator > 0 && impact.rate < 25) insights.push({
    priority: 80, eyebrow: "Impact measurement", title: "Close the outcome-measurement gap",
    detail: `${formatCount(impact.numerator)} of ${formatCount(impact.denominator)} active people recorded a meaningful outcome; this does not prove that value was absent.`,
    action: "Ask for a lightweight outcome after counsel is applied, then separate response coverage from positive-outcome rate.", tone: "amber",
  });

  if (activeSubscriptions === 0) insights.push({
    priority: 85, eyebrow: "Reliability", title: "Nobody can receive daily notifications",
    detail: `No account has an active web or app push channel${notificationIssues > 0 ? `; ${formatCount(notificationIssues)} ${notificationIssues === 1 ? "account is" : "accounts are"} waiting for one` : ""}.`,
    action: "Check that enabling notifications saves a subscription (Operations → Notification sync failures), then re-prompt people who opted in.", tone: "rose",
  });
  else if (notificationIssues > 0) insights.push({
    priority: 85, eyebrow: "Reliability", title: "Restore notification reach",
    detail: `${formatCount(notificationIssues)} ${notificationIssues === 1 ? "account has" : "accounts have"} a delivery blocker.`,
    action: "Open the push delivery report and fix the most common blocker reason first.", tone: "rose",
  });

  // Cancellations, typos, wrong passwords, and throttling are user-side outcomes, not defects to fix.
  const byImpact = (a: AuthFailureRow, b: AuthFailureRow) => b.unique_people - a.unique_people || b.count - a.count;
  const leadingAuthFailure = authFailureRows.filter((row) => !USER_SIDE_AUTH_CATEGORIES.has(row.category)).sort(byImpact)[0];
  if (leadingAuthFailure) insights.push({
    priority: 85, eyebrow: "Access", title: `Fix ${formatLabel(leadingAuthFailure.method)} ${formatLabel(leadingAuthFailure.flow)} failures`,
    detail: `${formatCount(leadingAuthFailure.count)} ${formatLabel(leadingAuthFailure.reason)} ${leadingAuthFailure.count === 1 ? "event" : "events"} affected ${formatPeople(leadingAuthFailure.unique_people)}.`,
    action: "Reproduce this exact provider and flow first, then verify both affected people and event volume decline.", tone: "rose",
  });
  const canceledPeople = authFailureRows.filter((row) => row.category === "canceled").reduce((sum, row) => sum + row.unique_people, 0);
  if (canceledPeople >= MIN_SAMPLE_FOR_INSIGHT) insights.push({
    priority: 55, eyebrow: "Access", title: "People are backing out of sign-in",
    detail: `${formatPeople(canceledPeople)} cancelled a sign-in they started. This is friction, not an error.`,
    action: "Check what the provider sheet asks for and whether the value of an account is clear before the prompt.", tone: "amber",
  });

  if (authPrompt && authPrompt.shown_count >= 5 && authPrompt.cta_count === 0) insights.push({
    priority: 78, eyebrow: "Guest conversion", title: "Rework the post-answer account prompt",
    detail: `${formatCount(authPrompt.shown_count)} prompts produced no account CTA clicks; ${authPrompt.dismiss_rate_pct}% were dismissed.`,
    action: "Test timing and value framing after the user receives counsel, while keeping the sample-size caveat visible.", tone: "amber",
  });

  if (latestRetention && latestRetention.signups >= MIN_SAMPLE_FOR_INSIGHT && latestRetention.rate_pct < 20) insights.push({
    priority: 65, eyebrow: "Retention", title: "Strengthen the return loop",
    detail: `${latestRetention.rate_pct}% of new accounts came back 30 days after signing up (${formatCount(latestRetention.retained)} of ${formatCount(latestRetention.signups)} across ${latestRetention.cohorts} monthly ${latestRetention.cohorts === 1 ? "cohort" : "cohorts"}).`,
    action: "Connect the first meaningful action to a clear next visit, reminder, or counsel follow-up.", tone: "blue",
  });

  const largestGap = segmentGaps.find((finding) => finding.lift_pp < 0);
  if (largestGap) {
    const meta = segmentDimensionMeta(largestGap.dimension);
    insights.push({
      priority: 75, eyebrow: `${meta.label} gap`,
      title: `${segmentFindingName(segmentRows, largestGap.dimension, largestGap.value)} ${largestGap.metric === "activated" ? "rarely reaches a core action" : "rarely comes back"}`,
      detail: `${largestGap.rate_pct}% vs ${largestGap.rest_rate_pct}% for other known ${meta.plural} (${formatCount(largestGap.converted)} of ${formatCount(largestGap.people)} people, ${formatPValue(largestGap.p_value)}).${isEstimatedSegment(segmentRows, largestGap.dimension, largestGap.value) ? ` ${COUNTRY_ESTIMATE_NOTE}` : ""}`,
      action: largestGap.metric === "activated"
        ? "Walk the first-run path on this segment's setup and remove whatever stops the first question, decision, or reflection."
        : "Check this segment's reminders, install path, and sign-in persistence; a return visit needs to be easy here.",
      tone: "amber",
    });
  }

  return insights.sort((a, b) => b.priority - a.priority).slice(0, 3);
}

function buildFeatureSeries(rows: FeatureTrendRow[], labels: string[]) {
  const valuesByFeature = new Map<string, number[]>(FEATURE_SERIES.map((series) => [series.key, Array(labels.length).fill(0)]));
  const bucketIndex = new Map(labels.map((label, index) => [label, index]));

  for (const row of rows) {
    const slot = bucketIndex.get(row.bucket_start);
    const values = valuesByFeature.get(row.feature);
    if (slot === undefined || !values) {
      continue;
    }

    values[slot] = row.actions;
  }

  return {
    labels,
    series: FEATURE_SERIES.map((definition) => ({
      label: definition.label,
      color: definition.color,
      values: valuesByFeature.get(definition.key) ?? Array(labels.length).fill(0),
    })).filter((row) => row.values.some((value) => value > 0)) satisfies ChartSeries[],
  };
}

function buildNotificationSyncFailureSeries(
  rows: NotificationSyncFailureTrendRow[],
  reportTs: (key: string) => string
) {
  const labels = Array.from(new Set(rows.map((row) => row.day)));
  const causeTotals = new Map<string, number>();
  const valuesByCause = new Map<string, number[]>();
  const dayIndex = new Map(labels.map((label, index) => [label, index]));
  const palette = ["#0f766e", "#2563eb", "#d97706", "#7c3aed", "#dc2626", "#0891b2"];

  for (const row of rows) {
    causeTotals.set(row.cause, (causeTotals.get(row.cause) ?? 0) + row.count);
  }

  const sortedCauses = [...causeTotals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([cause]) => cause);

  for (const cause of sortedCauses) {
    valuesByCause.set(cause, Array(labels.length).fill(0));
  }

  for (const row of rows) {
    const slot = dayIndex.get(row.day);
    const values = valuesByCause.get(row.cause);
    if (slot === undefined || !values) {
      continue;
    }

    values[slot] = row.total_count > 0 ? Number(((row.count / row.total_count) * 100).toFixed(1)) : 0;
  }

  return {
    labels,
    series: sortedCauses.map((cause, index) => ({
      label: formatNotificationSyncFailureCause(cause, reportTs),
      color: palette[index % palette.length],
      values: valuesByCause.get(cause) ?? Array(labels.length).fill(0),
    })) satisfies ChartSeries[],
  };
}

function buildNotificationSyncFailureSpike(rows: NotificationSyncFailureTrendRow[]) {
  const totalsByDay = new Map<string, number>();
  for (const row of rows) {
    totalsByDay.set(row.day, (totalsByDay.get(row.day) ?? 0) + row.count);
  }

  const orderedDays = [...totalsByDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const latest = orderedDays.at(-1);
  if (!latest) {
    return {
      detected: false,
      latestDay: null,
      latestCount: 0,
      trailingAverage: 0,
      ratio: 0,
    };
  }

  const trailingWindow = orderedDays.slice(Math.max(0, orderedDays.length - 8), -1);
  const trailingAverage = trailingWindow.length > 0 ? trailingWindow.reduce((sum, [, count]) => sum + count, 0) / trailingWindow.length : 0;
  const latestCount = latest[1];
  const detected = latestCount >= 5 && (trailingAverage === 0 ? latestCount >= 5 : latestCount >= trailingAverage * 2);

  return {
    detected,
    latestDay: latest[0],
    latestCount,
    trailingAverage,
    ratio: trailingAverage > 0 ? latestCount / trailingAverage : latestCount,
  };
}

/** Tracks an element's rendered width so SVG charts draw in real pixels instead of letterboxing. */
function useMeasuredWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const update = () => setWidth(Math.max(280, Math.round(element.getBoundingClientRect().width)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function evenlySpacedIndices(count: number, maxLabels: number) {
  if (count <= 0) return new Set<number>();
  const slots = Math.max(2, Math.min(count, maxLabels));
  if (count <= slots) return new Set(Array.from({ length: count }, (_, index) => index));
  return new Set(Array.from({ length: slots }, (_, slot) => Math.round((slot * (count - 1)) / (slots - 1))));
}

function LineChart({
  labels,
  series,
  height = 180,
  onInspect,
  annotations = [],
  partialIndices = [],
  showLegend = true,
}: {
  labels: string[];
  series: ChartSeries[];
  height?: number;
  onInspect?: (index: number) => void;
  annotations?: Array<{ index: number; label: string }>;
  showLegend?: boolean;
  /** Buckets that do not cover a full period; drawn dashed so they are not read as a drop. */
  partialIndices?: number[];
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [containerRef, width] = useMeasuredWidth<HTMLDivElement>(640);
  const hasSecondaryAxis = series.some((row) => row.axis === "secondary") && series.some((row) => row.axis !== "secondary");
  const paddingLeft = 46;
  const paddingRight = hasSecondaryAxis ? 46 : 18;
  const paddingTop = 16;
  const paddingBottom = 30;
  const plotWidth = width - paddingLeft - paddingRight;
  const plotHeight = height - paddingTop - paddingBottom;
  const primaryTicks = niceTicks(Math.max(0, ...series.filter((row) => !hasSecondaryAxis || row.axis !== "secondary").flatMap((row) => row.values)));
  const primaryMax = primaryTicks.at(-1) ?? 1;
  const tickCount = Math.max(primaryTicks.length, 2);
  // Secondary ticks share the primary gridlines, so pick a nice step for the same number of segments.
  const secondaryRawMax = hasSecondaryAxis ? Math.max(0, ...series.filter((row) => row.axis === "secondary").flatMap((row) => row.values)) : 0;
  const secondaryMax = hasSecondaryAxis ? (niceTicks(secondaryRawMax / (tickCount - 1), 2).at(-1) ?? 1) * (tickCount - 1) : primaryMax;
  const scaleFor = (row: ChartSeries) => (hasSecondaryAxis && row.axis === "secondary" ? secondaryMax : primaryMax);
  const xStep = labels.length > 1 ? plotWidth / (labels.length - 1) : 0;
  // A lone bucket (e.g. a single year) sits in the centre instead of hugging the y-axis.
  const xAt = (index: number) => (labels.length > 1 ? paddingLeft + index * xStep : paddingLeft + plotWidth / 2);
  const partialSet = new Set(partialIndices.filter((index) => index >= 0 && index < labels.length));
  const completeIndices = labels.map((_, index) => index).filter((index) => !partialSet.has(index));
  const solidStart = completeIndices[0];
  const solidEnd = completeIndices.at(-1);
  const labelIndices = evenlySpacedIndices(labels.length, Math.floor(plotWidth / 96));
  const pointY = (row: ChartSeries, value: number) => paddingTop + plotHeight - (value / scaleFor(row)) * plotHeight;
  const buildPath = (row: ChartSeries, from: number, to: number) => row.values
    .slice(from, to + 1)
    .map((value, offset) => `${offset === 0 ? "M" : "L"}${xAt(from + offset).toFixed(1)} ${pointY(row, value).toFixed(1)}`)
    .join(" ");
  const seriesPaths = series.map((row) => {
    const lastIndex = Math.max(0, row.values.length - 1);
    return {
      ...row,
      fullPath: buildPath(row, 0, lastIndex),
      solidPath: solidStart !== undefined && solidEnd !== undefined ? buildPath(row, solidStart, solidEnd) : "",
      lastX: xAt(lastIndex),
      lastY: pointY(row, row.values[lastIndex] ?? 0),
    };
  });
  const inspectedIndex = hoveredIndex !== null && labels[hoveredIndex] !== undefined ? hoveredIndex : null;
  const inspectedX = inspectedIndex !== null ? xAt(inspectedIndex) : null;

  function inspectPointer(event: ReactPointerEvent<SVGSVGElement>) {
    if (labels.length === 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const svgX = ((event.clientX - bounds.left) / bounds.width) * width;
    const nextIndex = labels.length === 1 ? 0 : Math.round((svgX - paddingLeft) / xStep);
    const boundedIndex = Math.max(0, Math.min(labels.length - 1, nextIndex));
    setHoveredIndex(boundedIndex);
    onInspect?.(boundedIndex);
  }

  function inspectWithKeyboard(event: KeyboardEvent<SVGSVGElement>) {
    if (labels.length === 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Home") { setHoveredIndex(0); onInspect?.(0); return; }
    if (event.key === "End") { setHoveredIndex(labels.length - 1); onInspect?.(labels.length - 1); return; }
    const current = hoveredIndex ?? labels.length - 1;
    const nextIndex = Math.max(0, Math.min(labels.length - 1, current + (event.key === "ArrowRight" ? 1 : -1)));
    setHoveredIndex(nextIndex);
    onInspect?.(nextIndex);
  }

  return (
    <div ref={containerRef} className="relative">
      <div className={`${showLegend ? "flex" : "hidden"} flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600`}>
        {series.map((row) => (
          <span key={row.label} className="inline-flex items-center gap-1.5">
            {row.dashed
              ? <span className="inline-block w-4 border-t-2 border-dashed" style={{ borderColor: row.color }} />
              : <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: row.color }} />}
            {row.label}{hasSecondaryAxis ? (row.axis === "secondary" ? " (right axis)" : " (left axis)") : ""}
          </span>
        ))}
        {partialSet.size > 0 ? (
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-4 border-t-2 border-dashed border-slate-400" />
            Partial period
          </span>
        ) : null}
        {annotations.length > 0 ? (
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-0 w-0 border-x-[4px] border-b-[5px] border-x-transparent border-b-purple-500" />
            Release
          </span>
        ) : null}
      </div>
      {series.length === 0 || labels.length === 0 ? (
        <div className="mt-3 flex h-36 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white/60 px-4 text-center text-sm text-slate-500">
          No activity was recorded for this chart in the selected range.
        </div>
      ) : (
      <>
      {inspectedIndex !== null && inspectedX !== null ? (
        <div
          className={`pointer-events-none absolute ${showLegend ? "top-11" : "top-2"} z-10 min-w-36 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur`}
          style={{
            left: `${(inspectedX / width) * 100}%`,
            transform: inspectedIndex < labels.length / 2 ? "translateX(0)" : "translateX(-100%)",
          }}
          aria-live="polite"
        >
          <p className="font-semibold text-slate-900">{labels[inspectedIndex]}</p>
          {partialSet.has(inspectedIndex) ? <p className="text-[11px] text-amber-700">Partial period, not yet comparable</p> : null}
          {annotations.filter((annotation) => annotation.index === inspectedIndex).map((annotation) => <p key={annotation.label} className="text-[11px] text-purple-700">{annotation.label}</p>)}
          <div className="mt-1 space-y-1">
            {series.map((row) => (
              <p key={row.label} className="flex items-center justify-between gap-4 text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: row.color }} />
                  {row.label}
                </span>
                <strong className="text-slate-900">{formatCount(row.values[inspectedIndex] ?? 0)}</strong>
              </p>
            ))}
          </div>
        </div>
      ) : null}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        style={{ height }}
        className="mt-2 block w-full touch-pan-y cursor-crosshair outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2"
        role="img"
        aria-label="Analytics trend chart. Hover, drag, or use the arrow keys to inspect values."
        tabIndex={labels.length > 0 ? 0 : -1}
        onPointerMove={inspectPointer}
        onPointerDown={inspectPointer}
        onPointerLeave={() => setHoveredIndex(null)}
        onFocus={() => labels.length > 0 && setHoveredIndex((current) => current ?? labels.length - 1)}
        onBlur={() => setHoveredIndex(null)}
        onKeyDown={inspectWithKeyboard}
      >
        {Array.from({ length: tickCount }, (_, index) => {
          const fraction = index / (tickCount - 1);
          const y = paddingTop + plotHeight - fraction * plotHeight;
          const secondaryValue = Math.round(secondaryMax * fraction);
          return (
            <g key={index} aria-hidden="true">
              <text x={paddingLeft - 8} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px]">{formatCount(primaryTicks[index] ?? Math.round(primaryMax * fraction))}</text>
              {hasSecondaryAxis ? <text x={width - paddingRight + 8} y={y + 3} textAnchor="start" className="fill-blue-400 text-[9px]">{formatCount(secondaryValue)}</text> : null}
              <line x1={paddingLeft} x2={width - paddingRight} y1={y} y2={y} stroke="#e2e8f0" strokeWidth="1" />
            </g>
          );
        })}
        {seriesPaths.map((row) => (
          <g key={row.label}>
            {row.dashed ? <path d={row.fullPath} fill="none" stroke={row.color} strokeOpacity="0.8" strokeWidth="1.75" strokeDasharray="6 4" strokeLinecap="round" strokeLinejoin="round" /> : <>
            {partialSet.size > 0 ? <path d={row.fullPath} fill="none" stroke={row.color} strokeOpacity="0.55" strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" strokeLinejoin="round" /> : null}
            <path d={partialSet.size > 0 ? row.solidPath : row.fullPath} fill="none" stroke={row.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </>}
            {row.values.length > 0 && !row.dashed ? <circle cx={row.lastX} cy={row.lastY} r="2.8" fill={partialSet.has(row.values.length - 1) ? "white" : row.color} stroke={row.color} strokeWidth="1.5" /> : null}
          </g>
        ))}
        {annotations.map((annotation) => {
          const x = xAt(annotation.index);
          return <path key={`${annotation.index}-${annotation.label}`} d={`M${x - 3} ${paddingTop + plotHeight + 7} L${x + 3} ${paddingTop + plotHeight + 7} L${x} ${paddingTop + plotHeight + 2} Z`} fill="#a855f7"><title>{annotation.label}</title></path>;
        })}
        {inspectedIndex !== null && inspectedX !== null ? (
          <g aria-hidden="true">
            <line x1={inspectedX} x2={inspectedX} y1={paddingTop} y2={paddingTop + plotHeight} stroke="#64748b" strokeWidth="1" strokeDasharray="4 4" />
            {series.map((row) => {
              const value = row.values[inspectedIndex] ?? 0;
              return <circle key={row.label} cx={inspectedX} cy={pointY(row, value)} r="4" fill={row.color} stroke="white" strokeWidth="2" />;
            })}
          </g>
        ) : null}
        {labels.map((label, index) => {
          if (!labelIndices.has(index)) {
            return null;
          }

          const x = xAt(index);
          const y = height - 10;
          return (
            <text key={`${label}-${index}`} x={x} y={y} textAnchor={labels.length === 1 ? "middle" : index === 0 ? "start" : index === labels.length - 1 ? "end" : "middle"} className="fill-slate-500 text-[10px]">
              {label}
            </text>
          );
        })}
      </svg>
      </>
      )}
    </div>
  );
}

function GrowthBarChart({
  labels,
  values,
  baseValues,
  unitLabel,
  lag = 1,
  height = 180,
}: {
  labels: string[];
  values: Array<number | null>;
  baseValues: number[];
  unitLabel: string;
  /** How many buckets back each growth value is compared against. */
  lag?: number;
  height?: number;
}) {
  const [containerRef, width] = useMeasuredWidth<HTMLDivElement>(640);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const paddingLeft = 46;
  const paddingRight = 12;
  const paddingTop = 12;
  const paddingBottom = 26;
  const plotWidth = width - paddingLeft - paddingRight;
  const plotHeight = height - paddingTop - paddingBottom;
  const measured = values.filter((value): value is number => value !== null);
  // Scale each side on its own: declines bottom out at -100%, and gains are capped so one jump
  // from a tiny base does not flatten every other bar.
  const hasNegative = measured.some((value) => value < 0);
  const hasPositive = measured.some((value) => value > 0) || !hasNegative;
  const top = hasPositive ? Math.min(300, niceTicks(Math.max(10, ...measured.filter((value) => value > 0)), 2).at(-1) ?? 100) : 0;
  const bottom = hasNegative ? -Math.min(100, niceTicks(Math.max(10, ...measured.filter((value) => value < 0).map((value) => -value)), 2).at(-1) ?? 100) : 0;
  const yFor = (value: number) => paddingTop + ((top - Math.max(bottom, Math.min(top, value))) / (top - bottom || 1)) * plotHeight;
  const zeroY = yFor(0);
  const slot = labels.length > 0 ? plotWidth / labels.length : plotWidth;
  const barWidth = Math.max(2, Math.min(28, slot * 0.7));
  const labelIndices = evenlySpacedIndices(labels.length, Math.floor(plotWidth / 96));
  const gridValues = [top, top / 2, 0, bottom / 2, bottom].filter(
    (value, index, all) =>
      all.indexOf(value) === index && (value === top || value === 0 || value === bottom || Math.abs(yFor(value) - yFor(value * 2)) >= 18),
  );
  const inspected = hoveredIndex !== null && labels[hoveredIndex] !== undefined ? hoveredIndex : null;
  const formatPct = (value: number) => `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;

  function inspectPointer(event: ReactPointerEvent<SVGSVGElement>) {
    if (labels.length === 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const svgX = ((event.clientX - bounds.left) / bounds.width) * width;
    setHoveredIndex(Math.max(0, Math.min(labels.length - 1, Math.floor((svgX - paddingLeft) / slot))));
  }

  if (measured.length === 0) {
    return (
      <div ref={containerRef} className="flex h-36 items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 text-center text-sm text-slate-500">
        Growth needs at least two consecutive complete periods with activity. Widen the date range or choose a shorter period.
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <p className="min-h-5 text-[11px] text-slate-600" aria-live="polite">
        {inspected !== null
          ? <>{labels[inspected]} · {values[inspected] === null ? "Not comparable (partial period or no prior activity)" : <><strong className={(values[inspected] ?? 0) >= 0 ? "text-emerald-700" : "text-rose-700"}>{formatPct(values[inspected] ?? 0)}</strong> ({formatCount(baseValues[inspected - lag] ?? 0)} → {formatCount(baseValues[inspected] ?? 0)} {unitLabel})</>}</>
          : `Hover a bar for detail. Bars above zero are growth; below zero are declines.`}
      </p>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        style={{ height }}
        className="mt-1 block w-full cursor-crosshair touch-pan-y"
        role="img"
        aria-label={`Period-over-period growth in ${unitLabel}`}
        onPointerMove={inspectPointer}
        onPointerDown={inspectPointer}
        onPointerLeave={() => setHoveredIndex(null)}
      >
        {gridValues.map((value) => (
          <g key={value} aria-hidden="true">
            <text x={paddingLeft - 8} y={yFor(value) + 3} textAnchor="end" className="fill-slate-400 text-[9px]">{value === 0 ? "0%" : `${value > 0 ? "+" : ""}${Math.round(value)}%`}</text>
            <line x1={paddingLeft} x2={width - paddingRight} y1={yFor(value)} y2={yFor(value)} stroke={value === 0 ? "#94a3b8" : "#e2e8f0"} strokeWidth="1" />
          </g>
        ))}
        {values.map((value, index) => {
          const x = paddingLeft + index * slot + (slot - barWidth) / 2;
          const active = inspected === index;
          if (value === null) {
            return <circle key={index} cx={x + barWidth / 2} cy={zeroY} r="1.75" fill="#cbd5e1" />;
          }
          const y = yFor(value);
          const clipped = value > top || value < bottom;
          return (
            <g key={index}>
              <rect x={x} y={Math.min(y, zeroY)} width={barWidth} height={Math.max(1, Math.abs(zeroY - y))} rx="2" fill={value >= 0 ? "#059669" : "#e11d48"} fillOpacity={active ? 1 : 0.75} />
              {clipped ? <text x={x + barWidth / 2} y={value >= 0 ? y - 2 : y + 9} textAnchor="middle" className="fill-slate-500 text-[8px]">{value >= 0 ? "▲" : "▼"}</text> : null}
            </g>
          );
        })}
        {labels.map((label, index) => labelIndices.has(index) ? (
          <text key={`${label}-${index}`} x={paddingLeft + index * slot + slot / 2} y={height - 8} textAnchor={index === 0 ? "start" : index === labels.length - 1 ? "end" : "middle"} className="fill-slate-500 text-[10px]">{label}</text>
        ) : null)}
      </svg>
    </div>
  );
}

function StackedBarChart({
  labels,
  stacks,
  partialIndices = [],
  unitLabel,
  height = 180,
}: {
  labels: string[];
  /** Bottom-to-top layers; each bar's total is the sum of every layer at that index. */
  stacks: Array<{ label: string; color: string; values: number[] }>;
  partialIndices?: number[];
  unitLabel: string;
  height?: number;
}) {
  const [containerRef, width] = useMeasuredWidth<HTMLDivElement>(640);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const paddingLeft = 46;
  const paddingRight = 12;
  const paddingTop = 12;
  const paddingBottom = 26;
  const plotWidth = width - paddingLeft - paddingRight;
  const plotHeight = height - paddingTop - paddingBottom;
  const totals = labels.map((_, index) => stacks.reduce((sum, stack) => sum + (stack.values[index] ?? 0), 0));
  const ticks = niceTicks(Math.max(1, ...totals), 3);
  const top = ticks.at(-1) ?? 1;
  const yFor = (value: number) => paddingTop + plotHeight - (value / top) * plotHeight;
  const slot = labels.length > 0 ? plotWidth / labels.length : plotWidth;
  const barWidth = Math.max(2, Math.min(28, slot * 0.7));
  const labelIndices = evenlySpacedIndices(labels.length, Math.floor(plotWidth / 96));
  const partial = new Set(partialIndices);
  const inspected = hoveredIndex !== null && labels[hoveredIndex] !== undefined ? hoveredIndex : null;

  function inspectPointer(event: ReactPointerEvent<SVGSVGElement>) {
    if (labels.length === 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const svgX = ((event.clientX - bounds.left) / bounds.width) * width;
    setHoveredIndex(Math.max(0, Math.min(labels.length - 1, Math.floor((svgX - paddingLeft) / slot))));
  }

  if (totals.every((total) => total === 0)) {
    return <div ref={containerRef} className="flex h-36 items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 text-center text-sm text-slate-500">No activity in the selected range.</div>;
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
        {stacks.map((stack) => <span key={stack.label} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ backgroundColor: stack.color }} />{stack.label}</span>)}
        {partialIndices.length > 0 ? <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm border border-dashed border-slate-400" />Partial period</span> : null}
      </div>
      <p className="mt-1 min-h-5 text-[11px] text-slate-600" aria-live="polite">
        {inspected !== null
          ? <>{labels[inspected]}{partial.has(inspected) ? " (partial)" : ""} · {stacks.map((stack) => `${stack.label} ${formatCount(stack.values[inspected] ?? 0)}`).join(" · ")} · {formatCount(totals[inspected])} {unitLabel}</>
          : "Hover a bar for the split."}
      </p>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        style={{ height }}
        className="mt-1 block w-full cursor-crosshair touch-pan-y"
        role="img"
        aria-label={`${stacks.map((stack) => stack.label).join(" and ")} per period`}
        onPointerMove={inspectPointer}
        onPointerDown={inspectPointer}
        onPointerLeave={() => setHoveredIndex(null)}
      >
        {ticks.map((value) => (
          <g key={value} aria-hidden="true">
            <text x={paddingLeft - 8} y={yFor(value) + 3} textAnchor="end" className="fill-slate-400 text-[9px]">{formatCount(value)}</text>
            <line x1={paddingLeft} x2={width - paddingRight} y1={yFor(value)} y2={yFor(value)} stroke={value === 0 ? "#94a3b8" : "#e2e8f0"} strokeWidth="1" />
          </g>
        ))}
        {labels.map((label, index) => {
          const x = paddingLeft + index * slot + (slot - barWidth) / 2;
          let base = 0;
          const opacity = inspected === index ? 1 : partial.has(index) ? 0.35 : 0.8;
          return (
            <g key={`${label}-${index}`}>
              {stacks.map((stack) => {
                const value = stack.values[index] ?? 0;
                const y0 = yFor(base);
                base += value;
                const y1 = yFor(base);
                return value > 0 ? <rect key={stack.label} x={x} y={y1} width={barWidth} height={Math.max(1, y0 - y1)} fill={stack.color} fillOpacity={opacity} /> : null;
              })}
              {partial.has(index) && totals[index] > 0 ? <rect x={x} y={yFor(totals[index])} width={barWidth} height={Math.max(1, yFor(0) - yFor(totals[index]))} fill="none" stroke="#94a3b8" strokeDasharray="3 2" /> : null}
            </g>
          );
        })}
        {labels.map((label, index) => labelIndices.has(index) ? (
          <text key={`label-${label}-${index}`} x={paddingLeft + index * slot + slot / 2} y={height - 8} textAnchor={labels.length === 1 ? "middle" : index === 0 ? "start" : index === labels.length - 1 ? "end" : "middle"} className="fill-slate-500 text-[10px]">{label}</text>
        ) : null)}
      </svg>
    </div>
  );
}

function formatRetentionShare(retained: number, people: number) {
  if (people <= 0) return "—";
  const pct = (100 * retained) / people;
  if (pct > 0 && pct < 0.1) return "<0.1%";
  return `${pct < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
}

function retentionCellStyle(rate: number) {
  if (rate <= 0) return { backgroundColor: "#f1f5f9", color: "#64748b" };
  // Light-to-deep violet ramp; text flips to white once the background is dark enough to need it.
  const strength = Math.min(1, rate / 40);
  return { backgroundColor: `rgba(124, 58, 237, ${0.08 + strength * 0.72})`, color: strength > 0.55 ? "#ffffff" : "#1e293b" };
}

function MetricCard({
  label,
  value,
  tone = "slate",
  comparison,
  target,
  detail,
}: {
  label: string;
  value: number | string;
  tone?: "slate" | "teal" | "blue" | "amber" | "rose";
  comparison?: string;
  target?: string;
  /** Sample behind a rate, so small denominators are visible next to the headline number. */
  detail?: string;
}) {
  const toneClasses = {
    slate: "text-slate-900",
    teal: "text-teal-700",
    blue: "text-blue-700",
    amber: "text-amber-700",
    rose: "text-rose-700",
  } as const;

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-2 text-2xl font-semibold ${toneClasses[tone]}`}>{value}</p>
      {detail ? <p className="mt-1 text-xs text-slate-500">{detail}</p> : null}
      {comparison ? <p className="mt-1 text-xs text-slate-500">{comparison}</p> : null}
      {target ? <p className="mt-1 text-xs font-medium text-slate-700">Target {target}</p> : null}
    </article>
  );
}

function BreakdownList({ title, rows }: { title: string; rows: Array<{ dimension: string; value: string; events: number; unique_people: number }> }) {
  const max = rows.reduce((current, row) => Math.max(current, row.unique_people), 0);
  return (
    <article className="rounded-xl border border-slate-200 p-4">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <div className="mt-3 space-y-3">
        {rows.slice(0, 8).map((row) => (
          <div key={`${row.dimension}-${row.value}`}>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="font-medium text-slate-700">{formatSegmentValue(row.dimension, row.value)}</span>
              <span className="text-slate-500">{formatCount(row.unique_people)} people</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-blue-600" style={{ width: `${row.unique_people > 0 && max > 0 ? Math.max(2, (row.unique_people / max) * 100) : 0}%` }} />
            </div>
          </div>
        ))}
        {rows.length === 0 ? <p className="text-sm text-slate-500">No data captured yet.</p> : null}
      </div>
    </article>
  );
}

const DEFAULT_TARGETS: Record<string, number> = { activation_rate: 40, retention_30d: 25, impact_rate: 30, active_people: 100 };

export default function AnalyticsDashboard() {
  const [secret, setSecret] = useState("");
  const [lastSuccessfulSecret, setLastSuccessfulSecret] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<AnalyticsPayload | null>(null);
  const [includeAutomation, setIncludeAutomation] = useState(false);
  const [rangeDraft, setRangeDraft] = useState(DEFAULT_DATE_RANGE);
  const [appliedRange, setAppliedRange] = useState(DEFAULT_DATE_RANGE);
  const [lastLoaded, setLastLoaded] = useState<{ atIso: string; mode: string } | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodKey>("daily");
  const [selectedView, setSelectedView] = useState<DashboardView>("overview");
  const [rangePreset, setRangePreset] = useState<RangePreset>("all");
  const [usersPayload, setUsersPayload] = useState<UsersPayload | null>(null);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [userPage, setUserPage] = useState(0);
  const [notificationReportLoading, setNotificationReportLoading] = useState(false);
  const [rememberSecret, setRememberSecret] = useState(true);
  const [segments, setSegments] = useState<TrendSegments>({ identity: "all", device: "", country: "", acquisition: "", language: "" });
  const [comparisonPayload, setComparisonPayload] = useState<AnalyticsPayload | null>(null);
  const [inspectedTrendIndex, setInspectedTrendIndex] = useState<number | null>(null);
  const [segmentDimension, setSegmentDimension] = useState<SegmentDimension>("country");
  const [targets, setTargets] = useState<Record<string, number>>(DEFAULT_TARGETS);

  // Browser storage is only readable after hydration; reading it during the first render made the
  // client markup differ from the server markup whenever a secret or targets had been saved.
  useEffect(() => {
    let storedSecret = "";
    let storedTargets: Record<string, number> | null = null;
    try {
      storedSecret = window.localStorage.getItem(PERSISTENT_SECRET_KEY) ?? window.sessionStorage.getItem(SECRET_KEY) ?? "";
    } catch { /* Storage can be unavailable in private browsing. */ }
    try {
      const parsed: unknown = JSON.parse(window.localStorage.getItem("aletheia_analytics_targets") ?? "null");
      if (parsed && typeof parsed === "object") storedTargets = { ...DEFAULT_TARGETS, ...(parsed as Record<string, number>) };
    } catch { /* Ignore malformed saved targets. */ }
    /* eslint-disable react-hooks/set-state-in-effect -- one-time restore of browser-only state after hydration */
    if (storedSecret) {
      setSecret((current) => current || storedSecret);
      setLastSuccessfulSecret((current) => current || storedSecret);
    }
    if (storedTargets) setTargets(storedTargets);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  const skipNextAutoRefreshRef = useRef(false);
  const appliedSegmentsRef = useRef<TrendSegments>(segments);

  const trafficModeLabel = includeAutomation ? "All traffic" : "Human-only";
  const topScreens = payload?.topScreens30d ?? payload?.views30d ?? [];
  const selectedRange = payload?.selectedRange ?? appliedRange;
  const usageCards = useMemo(
    () =>
      PERIOD_ORDER.map((period) => {
        const usageRows = payload?.usageTrends?.[period] ?? [];
        const featureRows = payload?.featureUsageTrends?.[period] ?? [];
        const seriesRange = boundedSeriesRange(period, payload?.selectedRange ?? appliedRange);
        const partialIndices = partialBucketIndices(usageRows.map((row) => row.bucket_start), period, seriesRange, payload?.generatedAt);
        const activeValues = usageRows.map((row) => row.unique_people);
        return {
          period,
          meta: PERIOD_META[period],
          usage: buildUsageSeries(usageRows, period),
          features: buildFeatureSeries(featureRows, usageRows.map((row) => row.bucket_start)),
          usageRows,
          partialIndices,
          // Day-to-day changes are mostly noise, so daily growth compares 7-day averages a week apart.
          activeGrowth: period === "daily" ? rollingWeekGrowth(activeValues, partialIndices) : bucketGrowthSeries(activeValues, partialIndices),
          growthBase: period === "daily" ? trailingAverage(activeValues, 7) : activeValues,
          growthLag: period === "daily" ? 7 : 1,
          latestActiveGrowth: latestPeriodGrowth(activeValues, partialIndices),
          latestEventGrowth: latestPeriodGrowth(usageRows.map((row) => row.events), partialIndices),
        };
      }),
    [payload, appliedRange]
  );

  async function loadAnalyticsData(token: string, automation: boolean, range: { startDate: string; endDate: string }, trendSegments: TrendSegments) {
    const params = new URLSearchParams();
    if (automation) {
      params.set("includeAutomation", "1");
    }
    params.set("startDate", range.startDate);
    params.set("endDate", range.endDate);
    if (trendSegments.identity !== "all") params.set("identity", trendSegments.identity);
    if (trendSegments.device) params.set("device", trendSegments.device);
    if (trendSegments.country) params.set("country", trendSegments.country);
    if (trendSegments.acquisition) params.set("acquisition", trendSegments.acquisition);
    if (trendSegments.language) params.set("language", trendSegments.language);

    const summaryResponse = await fetch(`/api/analytics/summary${params.size ? `?${params.toString()}` : ""}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    if (!summaryResponse.ok) {
      throw new Error(summaryResponse.status === 401 ? "Unauthorized. Check your analytics secret." : "Failed to load analytics data.");
    }

    return (await summaryResponse.json()) as AnalyticsPayload;
  }

  async function loadNotificationDeliveryReport(token: string) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch("/api/analytics/notification-delivery-report?lookbackDays=30", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: controller.signal,
      });
      return response.ok ? ((await response.json()) as NotificationDeliveryReportPayload) : null;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function hydrateNotificationDeliveryReport(token: string) {
    setNotificationReportLoading(true);
    const report = await loadNotificationDeliveryReport(token);
    setPayload((current) => current ? { ...current, notificationDeliveryReport: report } : current);
    setNotificationReportLoading(false);
  }

  async function loadUsers(token: string, page = userPage, search = userSearch) {
    if (!token.trim()) {
      setUsersError("Load analytics before opening the account directory.");
      return;
    }

    setUsersLoading(true);
    setUsersError(null);
    try {
      const params = new URLSearchParams({
        limit: String(USER_PAGE_SIZE),
        offset: String(page * USER_PAGE_SIZE),
      });
      if (search.trim()) params.set("search", search.trim());
      const response = await fetch(`/api/internal/users?${params.toString()}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token.trim()}` },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(response.status === 401 ? "Unauthorized. Check your analytics secret." : "Failed to load accounts.");
      setUsersPayload((await response.json()) as UsersPayload);
      setUserPage(page);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : "Failed to load accounts.");
    } finally {
      setUsersLoading(false);
    }
  }

  async function loadAnalytics(event?: FormEvent, nextRange = rangeDraft, tokenOverride?: string, segmentsOverride = segments) {
    event?.preventDefault();
    const token = (tokenOverride ?? secret).trim();
    if (!token) {
      setError("Enter the analytics admin secret to load the dashboard.");
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const nextPayload = await loadAnalyticsData(token, includeAutomation, nextRange, segmentsOverride);
      setPayload(nextPayload);
      appliedSegmentsRef.current = segmentsOverride;
      if (nextRange.startDate !== "1970-01-01") {
        void loadAnalyticsData(token, includeAutomation, getPreviousDateRange(nextRange), segmentsOverride).then(setComparisonPayload).catch(() => setComparisonPayload(null));
      } else {
        setComparisonPayload(null);
      }
      const normalizedRange = nextPayload.selectedRange ?? nextRange;
      setAppliedRange((current) =>
        current.startDate === normalizedRange.startDate && current.endDate === normalizedRange.endDate ? current : normalizedRange
      );
      setRangeDraft((current) =>
        current.startDate === normalizedRange.startDate && current.endDate === normalizedRange.endDate ? current : normalizedRange
      );
      setLastLoaded({ atIso: new Date().toISOString(), mode: trafficModeLabel });
      setLastSuccessfulSecret(token);
      skipNextAutoRefreshRef.current = true;
      if (selectedView === "operations") {
        void hydrateNotificationDeliveryReport(token);
      }
      if (selectedView === "audience") {
        void loadUsers(token, 0, "");
      }

      try {
        window.sessionStorage.setItem(SECRET_KEY, token);
        if (rememberSecret) window.localStorage.setItem(PERSISTENT_SECRET_KEY, token);
        else window.localStorage.removeItem(PERSISTENT_SECRET_KEY);
      } catch {
        // Session storage is optional for this internal tool.
      }
    } catch (err) {
      setPayload(null);
      setError(err instanceof Error ? err.message : "Failed to load analytics data.");
    } finally {
      setLoading(false);
    }
  }

  function forgetAnalyticsSecret() {
    try {
      window.sessionStorage.removeItem(SECRET_KEY);
      window.localStorage.removeItem(PERSISTENT_SECRET_KEY);
    } catch { /* Storage is optional. */ }
    setSecret("");
    setLastSuccessfulSecret("");
    setRememberSecret(false);
    setPayload(null);
    setComparisonPayload(null);
  }

  async function applyRange(event: FormEvent) {
    event.preventDefault();
    if (!rangeDraft.startDate || !rangeDraft.endDate || rangeDraft.startDate > rangeDraft.endDate) {
      setError("Choose a valid date range with the start date on or before the end date.");
      return;
    }
    const token = secret.trim() || lastSuccessfulSecret.trim();
    if (!token) {
      setError("Enter the analytics admin secret before applying a date range.");
      return;
    }

    setSecret(token);
    await loadAnalytics(undefined, rangeDraft, token);
  }

  async function applyRangePreset(nextPreset: RangePreset) {
    setRangePreset(nextPreset);
    if (nextPreset === "custom") return;
    const nextRange = nextPreset === "all" ? getDefaultDateRange() : getPresetDateRange(Number(nextPreset));
    setRangeDraft(nextRange);
    const token = secret.trim() || lastSuccessfulSecret.trim();
    if (token) await loadAnalytics(undefined, nextRange, token);
  }

  function exportAnalyticsSnapshot() {
    if (!payload) {
      setError("Load the dashboard before exporting analytics.");
      return;
    }

    const snapshot = {
      generatedAt: payload.generatedAt ?? null,
      exportedAt: new Date().toISOString(),
      trafficMode: trafficModeLabel,
      includeAutomation,
      selectedRange: payload.selectedRange ?? appliedRange,
      overview: payload.overview,
      usageTrends: payload.usageTrends,
      featureUsageTrends: payload.featureUsageTrends,
      topScreens30d: payload.topScreens30d,
      funnel30d: payload.funnel30d,
      features30d: payload.features30d,
      retentionWeekly: payload.retentionWeekly,
      retentionMonthly: payload.retentionMonthly,
      cohortBreakdowns: payload.cohortBreakdowns,
      views30d: payload.views30d ?? payload.topScreens30d,
      notificationDeliveryReport: payload.notificationDeliveryReport ?? null,
      notificationSyncFailuresByCause: payload.notificationSyncFailuresByCause ?? [],
      notificationSyncFailureTrend: payload.notificationSyncFailureTrend ?? [],
      audienceBreakdowns: payload.audienceBreakdowns ?? [],
      segmentPerformance: payload.segmentPerformance ?? [],
      usageRhythm: payload.usageRhythm ?? [],
      stickiness: payload.stickiness ?? [],
      retentionGrid: payload.retentionGrid ?? [],
      growthMetrics: payload.growthMetrics ?? [],
      impactBreakdowns: payload.impactBreakdowns ?? [],
      experiments: payload.experiments ?? [],
      authFailures30d: payload.authFailures30d ?? [],
    };

    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const suffix = new Date().toISOString().slice(0, 10);

    anchor.href = url;
    anchor.download = `aletheia-analytics-${suffix}.json`;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function exportAnalyticsCsv() {
    if (!payload) return setError("Load the dashboard before exporting analytics.");
    const rows: Array<Array<string | number>> = [["section", "metric", "value", "secondary_value"]];
    Object.entries(payload.overview).forEach(([metric, value]) => rows.push(["overview", metric, value, ""]));
    (payload.growthMetrics ?? []).forEach((row) => rows.push(["growth", row.metric, row.rate, `${row.numerator}/${row.denominator}`]));
    (payload.features30d ?? []).forEach((row) => rows.push(["feature", row.feature, row.unique_people, row.actions]));
    (payload.acquisitionRetention ?? []).forEach((row) => rows.push(["acquisition_retention", row.acquisition, row.retention_7d_pct ?? "", row.retention_30d_pct ?? ""]));
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `aletheia-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
  }

  function saveCurrentView() {
    const saved = { selectedView, selectedPeriod, rangePreset, range: appliedRange, segments, includeAutomation };
    window.localStorage.setItem("aletheia_analytics_saved_view", JSON.stringify(saved));
    setError(null);
  }

  function restoreSavedView() {
    try {
      const saved = JSON.parse(window.localStorage.getItem("aletheia_analytics_saved_view") ?? "null") as null | { selectedView: DashboardView; selectedPeriod: PeriodKey; rangePreset: RangePreset; range: typeof appliedRange; segments: TrendSegments; includeAutomation: boolean };
      if (!saved) return setError("No saved analytics view is available yet.");
      setSelectedView(saved.selectedView); setSelectedPeriod(saved.selectedPeriod); setRangePreset(saved.rangePreset); setRangeDraft(saved.range); setSegments(saved.segments); setIncludeAutomation(saved.includeAutomation);
      const token = secret.trim() || lastSuccessfulSecret.trim();
      if (token) void loadAnalytics(undefined, saved.range, token, saved.segments);
    } catch { setError("The saved analytics view could not be restored."); }
  }

  async function shareReportSnapshot() {
    if (!payload) return setError("Load the dashboard before sharing a snapshot.");
    const activationRate = activationMetric?.rate;
    const retention = pooledCohortRetention(monthlyCohorts);
    const summary = `Aletheia analytics — ${formatRangeLabel(selectedRange, reportTs)}\nActive people: ${activePeople}\nEvents: ${overview.events_30d ?? "n/a"}\n${activationLabel}: ${typeof activationRate === "number" ? `${activationRate}%` : "n/a"}\n30-day retention: ${retention ? `${retention.rate_pct}% (${retention.retained} of ${retention.signups})` : "n/a (no mature cohort yet)"}`;
    try {
      if (navigator.share) await navigator.share({ title: "Aletheia analytics snapshot", text: summary });
      else await navigator.clipboard.writeText(summary);
    } catch { /* A dismissed native share sheet is not an analytics error. */ }
  }

  useEffect(() => {
    const token = lastSuccessfulSecret.trim();
    if (!token) {
      return;
    }

    let cancelled = false;
    let refreshTimer: number | null = null;
    let refreshInFlight = false;

    const refresh = async () => {
      if (refreshInFlight) {
        return;
      }
      refreshInFlight = true;
      try {
        setLoading(true);
        setError(null);
        const nextPayload = await loadAnalyticsData(token, includeAutomation, appliedRange, appliedSegmentsRef.current);
        if (cancelled) {
          return;
        }
        setPayload(nextPayload);
        const normalizedRange = nextPayload.selectedRange ?? appliedRange;
        setAppliedRange((current) =>
          current.startDate === normalizedRange.startDate && current.endDate === normalizedRange.endDate ? current : normalizedRange
        );
        setRangeDraft((current) =>
          current.startDate === normalizedRange.startDate && current.endDate === normalizedRange.endDate ? current : normalizedRange
        );
        setLastLoaded({ atIso: new Date().toISOString(), mode: trafficModeLabel });
        setNotificationReportLoading(true);
        void loadNotificationDeliveryReport(token).then((report) => {
          if (!cancelled) {
            setPayload((current) => current ? { ...current, notificationDeliveryReport: report } : current);
            setNotificationReportLoading(false);
          }
        });
      } catch (err) {
        if (cancelled) {
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load analytics data.");
      } finally {
        refreshInFlight = false;
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    const shouldSkipImmediateRefresh = skipNextAutoRefreshRef.current;
    skipNextAutoRefreshRef.current = false;

    if (!shouldSkipImmediateRefresh) {
      void refresh();
    }

    // Background tabs would otherwise each re-run the full summary every minute.
    refreshTimer = window.setInterval(() => {
      if (document.visibilityState !== "hidden") {
        void refresh();
      }
    }, 60000);

    return () => {
      cancelled = true;
      if (refreshTimer !== null) {
        window.clearInterval(refreshTimer);
      }
    };
  }, [appliedRange, includeAutomation, lastSuccessfulSecret, trafficModeLabel]);

  const overview = payload?.overview ?? {};
  const weeklyCohorts = payload?.cohortBreakdowns?.weekly ?? [];
  const monthlyCohorts = payload?.cohortBreakdowns?.monthly ?? [];
  const pooledRetention = pooledCohortRetention(monthlyCohorts);
  const funnelRows = payload?.funnel30d ?? [];
  const audienceRows = payload?.audienceBreakdowns ?? [];
  const growthMetrics = Object.fromEntries((payload?.growthMetrics ?? []).map((row) => [row.metric, row]));
  const previousGrowthMetrics = Object.fromEntries((comparisonPayload?.growthMetrics ?? []).map((row) => [row.metric, row]));
  // Eligible (first-run) activation is preferred; until it has a sample, fall back to all active people and say so.
  const activationUsesEligible = hasRateSample(growthMetrics.eligible_activation_rate);
  const activationMetric = activationUsesEligible ? growthMetrics.eligible_activation_rate : growthMetrics.activation_rate;
  const previousActivationMetric = activationUsesEligible ? previousGrowthMetrics.eligible_activation_rate : previousGrowthMetrics.activation_rate;
  const activationLabel = activationUsesEligible ? "Eligible activation" : "Activation (all visitors)";
  const positiveOutcomeMetric = growthMetrics.positive_outcome_rate ?? growthMetrics.impact_rate;
  const outcomeResponseMetric = growthMetrics.outcome_response_rate;
  const impactRows = payload?.impactBreakdowns ?? [];
  const experimentRows = payload?.experiments ?? [];
  const authFailureRows = payload?.authFailures30d ?? [];
  const topicRows = payload?.topics30d ?? [];
  const languageRows = payload?.languageDistribution30d ?? [];
  const knownLanguageRows = languageRows.filter((row) => row.language && row.language !== "unknown");
  const frictionRows = payload?.frictionSignals30d ?? [];
  const authPromptOverview = payload?.authPrompts30d?.overview;
  const topScreensMax = topScreens.reduce((max, row) => Math.max(max, row.count), 0);
  const notificationReport = payload?.notificationDeliveryReport ?? null;
  const notificationReportRows = notificationReport?.rows ?? [];
  const notificationReportSummary = notificationReport?.summary ?? null;
  const notificationReportIssueRows = notificationReportRows.filter((row) => row.issueCount > 0);
  const notificationReportVisibleRows = notificationReportIssueRows.length > 0 ? notificationReportIssueRows : notificationReportRows;
  const notificationSyncFailureRows = payload?.notificationSyncFailuresByCause ?? [];
  const notificationSyncFailureTrendRows = payload?.notificationSyncFailureTrend ?? [];
  const notificationOptIn = summarizeNotificationOptIn(payload?.notificationOptIn);
  const analyticsLanguage = useMemo(
    () => normalizeAnalyticsLanguage(typeof navigator !== "undefined" ? navigator.language : "en"),
    []
  );
  const analyticsTranslations = useMemo(
    () => loadTranslationsWithFallbackSync(analyticsLanguage),
    [analyticsLanguage]
  );
  const reportTs = (key: string, fallback?: string) => {
    const missingFallback = "__missing__";
    const value = getTranslation(analyticsTranslations as TranslationData, key, fallback ?? missingFallback);
    // Never surface a raw translation key; fall back to a readable label from its last segment.
    if (value === missingFallback) return formatLabel((key.split(".").pop() ?? key).replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase());
    return Array.isArray(value) ? value.join(", ") : String(value);
  };
  const notificationSyncFailureTrend = buildNotificationSyncFailureSeries(notificationSyncFailureTrendRows, reportTs);
  const notificationSyncFailureSpike = buildNotificationSyncFailureSpike(notificationSyncFailureTrendRows);
  const selectedUsageCard = usageCards.find((card) => card.period === selectedPeriod) ?? usageCards[0];
  const rangeMomentum = buildRangeMomentum(payload?.usageTrends?.daily ?? [], payload?.generatedAt);
  const segmentPerformanceRows = useMemo(() => payload?.segmentPerformance ?? [], [payload]);
  const retentionSummary = useMemo(() => summarizeRetentionGrid(payload?.retentionGrid ?? []), [payload]);
  const significantSegments = useMemo(() => segmentFindings(segmentPerformanceRows), [segmentPerformanceRows]);
  const actionInsights = buildDashboardInsights({
    funnelRows,
    growthMetrics: { ...growthMetrics, activation_rate: activationMetric, impact_rate: positiveOutcomeMetric },
    notificationIssues: notificationReportSummary?.usersWithIssues ?? 0,
    activeSubscriptions: notificationReportSummary
      ? notificationReportSummary.usersReachable ?? notificationReportSummary.usersWithActiveSubscriptions
      : null,
    authFailureRows,
    authPrompt: authPromptOverview,
    latestRetention: pooledRetention,
    segmentGaps: significantSegments,
    segmentRows: segmentPerformanceRows,
  });
  const activePeople = growthMetrics.activation_rate?.denominator ?? 0;
  const previousActivePeople = previousGrowthMetrics.activation_rate?.denominator;
  const previousPooledRetention = pooledCohortRetention(comparisonPayload?.cohortBreakdowns?.monthly ?? []);
  const workingWell: Array<{ eyebrow: string; title: string; detail: string }> = [];
  const strengthSegments = significantSegments
    .filter((candidate) => candidate.lift_pp > 0)
    .filter((candidate, index, all) => all.findIndex((other) => other.dimension === candidate.dimension && other.value === candidate.value) === index);
  for (const finding of strengthSegments.slice(0, 2)) {
    const meta = segmentDimensionMeta(finding.dimension);
    workingWell.push({
      eyebrow: `${meta.label} strength`,
      title: `${segmentFindingName(segmentPerformanceRows, finding.dimension, finding.value)} ${finding.metric === "activated" ? "reaches a core action more often" : "comes back more often"}`,
      detail: `${finding.rate_pct}% vs ${finding.rest_rate_pct}% for other known ${meta.plural} (${formatCount(finding.converted)} of ${formatCount(finding.people)} people, ${formatPValue(finding.p_value)}).${isEstimatedSegment(segmentPerformanceRows, finding.dimension, finding.value) ? ` ${COUNTRY_ESTIMATE_NOTE}` : ""}`,
    });
  }
  const weeklyGrowth = usageCards.find((card) => card.period === "weekly")?.latestActiveGrowth;
  if (weeklyGrowth && weeklyGrowth.change_pct !== null && weeklyGrowth.change_pct > 0 && Math.max(weeklyGrowth.latest, weeklyGrowth.previous) >= MIN_DAILY_PEOPLE_FOR_CHANGE_ALERT) {
    workingWell.push({
      eyebrow: "Growth",
      title: `Weekly active people up ${weeklyGrowth.change_pct.toFixed(1)}%`,
      detail: `${formatCount(weeklyGrowth.latest)} people in the latest complete week vs ${formatCount(weeklyGrowth.previous)} the week before.`,
    });
  }
  if (hasRateSample(positiveOutcomeMetric) && positiveOutcomeMetric.denominator >= MIN_SAMPLE_FOR_INSIGHT && positiveOutcomeMetric.rate >= 60) {
    workingWell.push({
      eyebrow: "Impact",
      title: "Counsel is landing for people who respond",
      detail: `${positiveOutcomeMetric.rate}% reported a helpful answer or meaningful outcome (${formatCount(positiveOutcomeMetric.numerator)} of ${formatCount(positiveOutcomeMetric.denominator)} responders).`,
    });
  }
  for (const row of experimentRows) {
    const arms = experimentRows.filter((candidate) => candidate.experiment === row.experiment);
    const control = arms.find((candidate) => candidate.variant === "control") ?? arms[0];
    if (!control || control === row) continue;
    const comparison = compareProportions(control, row);
    if (comparison.p_value !== null && comparison.p_value < 0.05 && comparison.lift_pp > 0) {
      workingWell.push({
        eyebrow: "Experiment",
        title: `${formatLabel(row.variant)} beats the baseline in ${formatLabel(row.experiment)}`,
        detail: `+${comparison.lift_pp.toFixed(1)} pp conversion (${row.conversion_rate}% vs ${control.conversion_rate}%, ${formatPValue(comparison.p_value)}).`,
      });
    }
  }
  if (pooledRetention && pooledRetention.signups >= MIN_SAMPLE_FOR_INSIGHT && pooledRetention.rate_pct >= 30) {
    workingWell.push({
      eyebrow: "Retention",
      title: "New accounts are sticking",
      detail: `${pooledRetention.rate_pct}% of new accounts came back 30 days after signing up (${formatCount(pooledRetention.retained)} of ${formatCount(pooledRetention.signups)}).`,
    });
  }
  const rhythmRows = payload?.usageRhythm ?? [];
  const localRhythmEvents = rhythmRows.filter((row) => row.clock === "local").reduce((sum, row) => sum + row.events, 0);
  const totalRhythmEvents = rhythmRows.reduce((sum, row) => sum + row.events, 0);
  // Local wall-clock time only became available with time-zone capture; until it covers enough
  // activity, show UTC so the heatmap never mixes clocks.
  const rhythmClock: "local" | "utc" = localRhythmEvents >= 200 || (totalRhythmEvents > 0 && localRhythmEvents / totalRhythmEvents >= 0.5) ? "local" : "utc";
  const rhythmGrid = WEEKDAY_LABELS.map((_, dayIndex) => Array.from({ length: 24 }, (_, hour) => rhythmRows.find((row) => row.clock === rhythmClock && row.day_of_week === dayIndex + 1 && row.hour === hour) ?? null));
  const rhythmMaxPeople = rhythmGrid.flat().reduce((max, cell) => Math.max(max, cell?.people ?? 0), 0);
  const rhythmPeak = rhythmGrid.flat().reduce<UsageRhythmRow | null>((best, cell) => (cell && (!best || cell.people > best.people || (cell.people === best.people && cell.events > best.events)) ? cell : best), null);
  const rhythmDayEvents = rhythmGrid.map((day) => day.reduce((sum, cell) => sum + (cell?.events ?? 0), 0));
  const rhythmBusiestDay = rhythmDayEvents.some((value) => value > 0) ? rhythmDayEvents.indexOf(Math.max(...rhythmDayEvents)) : -1;
  const selectedSegmentMeta = segmentDimensionMeta(segmentDimension);
  const selectedSegmentRows = segmentPerformanceRows
    .filter((row) => row.dimension === segmentDimension)
    .sort((a, b) => Number(a.value === "unknown" || a.value === "other") - Number(b.value === "unknown" || b.value === "other") || b.people - a.people);
  const selectedSegmentPeople = selectedSegmentRows.reduce((sum, row) => sum + row.people, 0);
  const selectedKnownSegmentPeople = selectedSegmentRows.filter((row) => row.value !== "unknown" && row.value !== "other").reduce((sum, row) => sum + row.people, 0);
  const usagePartialIndices = selectedUsageCard?.partialIndices ?? [];
  const newPeopleValues = selectedUsageCard?.usageRows.map((row) => Math.min(row.unique_people, row.new_people ?? 0)) ?? [];
  const hasNewPeopleData = selectedUsageCard?.usageRows.some((row) => typeof row.new_people === "number") ?? false;
  const stickinessCurrent = payload?.stickiness?.find((row) => row.window_name === "current") ?? null;
  const stickinessPrevious = payload?.stickiness?.find((row) => row.window_name === "previous") ?? null;
  const stickinessPct = (row: StickinessRow | null) =>
    row && row.monthly_people > 0 && row.avg_daily_people !== null ? Math.round((row.avg_daily_people / row.monthly_people) * 1000) / 10 : null;
  const retentionCohortRows = retentionSummary.cohorts.filter((cohort) => cohort.people > 0).slice(-12);
  const retentionWeek1 = retentionSummary.curve.find((point) => point.week_offset === 1) ?? null;
  const retentionWeek4 = retentionSummary.curve.find((point) => point.week_offset === 4) ?? null;
  const accountSeries: ChartSeries[] = selectedUsageCard && selectedUsageCard.usageRows.some((row) => typeof row.total_users === "number")
    ? [{ label: "Total accounts", color: "#7c3aed", values: selectedUsageCard.usageRows.map((row) => row.total_users ?? 0) }]
    : [];
  const countryRows = audienceRows.filter((row) => row.dimension === "country");
  const browserRows = audienceRows.filter((row) => row.dimension === "browser");
  // Segment rows place each person in exactly one country, so coverage is a true share of people.
  const countrySegments = segmentPerformanceRows.filter((row) => row.dimension === "country");
  const countryCoverageRows = countrySegments.length > 0
    ? countrySegments.map((row) => ({ value: row.value, people: row.people }))
    : countryRows.map((row) => ({ value: row.value, people: row.unique_people }));
  const countryPeople = countryCoverageRows.reduce((sum, row) => sum + row.people, 0);
  const knownCountryPeople = countryCoverageRows.filter((row) => row.value !== "unknown").reduce((sum, row) => sum + row.people, 0);
  const estimatedCountryPeople = countrySegments.filter((row) => row.value !== "unknown").reduce((sum, row) => sum + (row.inferred ?? 0), 0);
  const countryEstimateDetail = estimatedCountryPeople > 0
    ? `${formatCount(estimatedCountryPeople)} of ${formatCount(knownCountryPeople)} known countries are estimated from the device time zone`
    : null;
  const browserObservations = browserRows.reduce((sum, row) => sum + row.unique_people, 0);
  const classifiedBrowserObservations = browserRows.filter((row) => row.value !== "other" && row.value !== "unknown").reduce((sum, row) => sum + row.unique_people, 0);
  const coverageRate = (numerator: number, denominator: number) => denominator > 0 ? Math.round((numerator / denominator) * 100) : null;
  const formatCoverage = (numerator: number, denominator: number) => {
    const rate = coverageRate(numerator, denominator);
    return rate === null ? "—" : `${rate}%`;
  };
  const viewClass = (...views: DashboardView[]) => views.includes(selectedView) ? "" : "hidden";
  const selectedBucket = inspectedTrendIndex === null ? null : selectedUsageCard?.usageRows[inspectedTrendIndex] ?? null;
  const selectedBucketFeatures = selectedBucket
    ? (payload?.featureUsageTrends?.[selectedPeriod] ?? []).filter((row) => row.bucket_start === selectedBucket.bucket_start).sort((a, b) => b.actions - a.actions)
    : [];
  const trendAnnotations = (payload?.releaseAnnotations ?? []).flatMap((annotation) => {
    const index = selectedUsageCard?.usageRows.findIndex((row) => row.bucket_start.slice(0, 10) === annotation.date.slice(0, 10)) ?? -1;
    return index >= 0 ? [{ index, label: `Release ${annotation.version}` }] : [];
  });
  const alerts = [
    stickinessCurrent && stickinessCurrent.monthly_people < targets.active_people ? `People active in the last 28 days (${formatCount(stickinessCurrent.monthly_people)}) are below the ${formatCount(targets.active_people)} target.` : null,
    // Rate alerts only fire with a measured sample; an empty denominator is "no data", not 0%.
    hasRateSample(activationMetric) && activationMetric.denominator >= MIN_SAMPLE_FOR_INSIGHT && activationMetric.rate < targets.activation_rate ? `${activationLabel} is below the ${targets.activation_rate}% target (${formatRateSample(activationMetric)}).` : null,
    pooledRetention && pooledRetention.signups >= MIN_SAMPLE_FOR_INSIGHT && pooledRetention.rate_pct < targets.retention_30d ? `30-day retention is below the ${targets.retention_30d}% target (${formatCount(pooledRetention.retained)} of ${formatCount(pooledRetention.signups)} accounts).` : null,
    hasRateSample(positiveOutcomeMetric) && positiveOutcomeMetric.denominator >= MIN_SAMPLE_FOR_INSIGHT && positiveOutcomeMetric.rate < targets.impact_rate ? `Positive reported outcomes are below the ${targets.impact_rate}% target (${formatRateSample(positiveOutcomeMetric)}).` : null,
    rangeMomentum.activeUserChange !== null && rangeMomentum.peopleBase >= MIN_DAILY_PEOPLE_FOR_CHANGE_ALERT && Math.abs(rangeMomentum.activeUserChange) >= 50 ? `Daily active people changed ${formatDelta(rangeMomentum.activeUserChange)} versus the prior day.` : null,
    // Event spikes from a handful of people are noise (one heavy session can do it), so both bases must be met.
    rangeMomentum.eventChange !== null && rangeMomentum.peopleBase >= MIN_DAILY_PEOPLE_FOR_CHANGE_ALERT && rangeMomentum.eventBase >= MIN_DAILY_EVENTS_FOR_CHANGE_ALERT && Math.abs(rangeMomentum.eventChange) >= 50 ? `Daily events changed ${formatDelta(rangeMomentum.eventChange)} versus the prior day.` : null,
    notificationSyncFailureSpike.detected ? `Notification sync failures are ${notificationSyncFailureSpike.ratio.toFixed(1)}× the trailing average.` : null,
  ].filter((value): value is string => Boolean(value));
  const coverageReferenceTime = payload?.generatedAt ? Date.parse(payload.generatedAt) : 0;

  return (
    // Exact colors keep heatmaps, bars and retention cells visible in Print/PDF; scroll areas expand so wide tables are not clipped.
    <main className="min-h-screen bg-slate-100 text-slate-900 [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:[&_.overflow-x-auto]:overflow-visible print:[&_table]:min-w-0">
      <nav className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="border-b-2 border-slate-900 px-3 py-3 text-sm font-semibold text-slate-900">Analytics</span>
        </div>
      </nav>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <h1 className="text-3xl font-semibold tracking-tight">{reportTs("internalAnalytics.title", "Analytics")}</h1>
              <p className="mt-1 text-sm text-slate-600">{reportTs("internalAnalytics.summary", "Understand who is using Aletheia, what creates value, and where action is needed.")}</p>
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <span className="sr-only">Time range</span>
                <select
                  aria-label="Time range"
                  value={rangePreset}
                  onChange={(event) => void applyRangePreset(event.target.value as RangePreset)}
                  disabled={loading}
                  className="rounded-full border border-slate-200 bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-800 outline-none transition hover:bg-slate-200 focus:border-slate-400 disabled:opacity-60"
                >
                  <option value="all">All time</option>
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="90">Last 90 days</option>
                  <option value="365">Last 12 months</option>
                  <option value="custom">Custom range</option>
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex w-fit items-center rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                    includeAutomation ? "border-amber-200 bg-amber-50 text-amber-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  Mode: {trafficModeLabel}
                </span>
              </div>
              {lastLoaded ? (
                <div className="space-y-0.5 text-xs text-slate-500">
                  <p>
                    Last loaded in {lastLoaded.mode}: {formatTimestamp(lastLoaded.atIso)}
                  </p>
                  {payload?.generatedAt ? <p>Data generated at: {formatTimestamp(payload.generatedAt)}</p> : null}
              <p>Range: {formatRangeLabel(selectedRange, reportTs)}</p>
                </div>
              ) : null}
            </div>
          </div>

          <details className="mt-4 border-t border-slate-100 pt-4" open={!payload}>
            <summary className="cursor-pointer text-sm font-medium text-slate-700">{reportTs("internalAnalytics.dashboardSettings", "Dashboard settings")}</summary>
          <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={loadAnalytics}>
            <input
              type="password"
              aria-label="Analytics admin secret"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="Analytics admin secret"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none ring-0 transition focus:border-slate-500"
              autoComplete="off"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Loading..." : "Load Dashboard"}
            </button>
            <button
              type="button"
              onClick={exportAnalyticsSnapshot}
              disabled={!payload}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Export JSON
            </button>
            <button type="button" onClick={exportAnalyticsCsv} disabled={!payload} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60">Export CSV</button>
            <button type="button" onClick={saveCurrentView} disabled={!payload} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60">Save view</button>
            <button type="button" onClick={restoreSavedView} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">Restore view</button>
            <button type="button" onClick={() => void shareReportSnapshot()} disabled={!payload} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60">Share snapshot</button>
          </form>

          <form className={`${rangePreset === "custom" ? "" : "hidden"} mt-3 flex flex-col gap-3 lg:flex-row lg:items-end`} onSubmit={applyRange}>
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
                Start date
                <input
                  type="date"
                  max={rangeDraft.endDate}
                  value={rangeDraft.startDate}
                  onChange={(event) =>
                    setRangeDraft((current) => ({
                      ...current,
                      startDate: event.target.value,
                    }))
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-slate-500"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
                End date
                <input
                  type="date"
                  min={rangeDraft.startDate}
                  value={rangeDraft.endDate}
                  onChange={(event) =>
                    setRangeDraft((current) => ({
                      ...current,
                      endDate: event.target.value,
                    }))
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-slate-500"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Apply range
            </button>
          </form>

          <label className="mt-3 inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={includeAutomation}
              onChange={(event) => setIncludeAutomation(event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
            />
            Include automation and test traffic
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={rememberSecret} onChange={(event) => setRememberSecret(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-500" />
              Remember secret on this device
            </label>
            {(secret || lastSuccessfulSecret) ? <button type="button" onClick={forgetAnalyticsSecret} className="text-sm font-medium text-rose-700 hover:text-rose-900">Forget saved secret</button> : null}
          </div>

          {error ? <p className="mt-3 text-sm text-rose-700">{error}</p> : null}
          {!error && !payload ? (
            <p className="mt-3 text-sm text-slate-600">Enter the analytics admin secret and load live metrics.</p>
          ) : null}
          </details>
        </header>

        <nav className="overflow-x-auto border-b border-slate-200" aria-label="Analytics sections">
          <div className="flex min-w-max gap-6">
            {DASHBOARD_VIEWS.map((view) => (
              <button
                key={view.key}
                type="button"
                onClick={() => {
                  setSelectedView(view.key);
                  if (
                    view.key === "audience"
                    && !usersPayload
                    && !usersLoading
                    && lastSuccessfulSecret.trim()
                  ) {
                    void loadUsers(lastSuccessfulSecret.trim(), 0, "");
                  }
                  if (
                    view.key === "operations"
                    && payload
                    && payload.notificationDeliveryReport === undefined
                    && !notificationReportLoading
                    && lastSuccessfulSecret.trim()
                  ) {
                    void hydrateNotificationDeliveryReport(lastSuccessfulSecret.trim());
                  }
                }}
                aria-current={selectedView === view.key ? "page" : undefined}
                className={`border-b-2 px-0.5 pb-3 text-sm font-semibold transition ${
                  selectedView === view.key
                    ? "border-slate-900 text-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                {reportTs(view.translationKey, view.fallback)}
              </button>
            ))}
          </div>
        </nav>

        <section className={`${viewClass("overview")} grid grid-cols-2 gap-3 xl:grid-cols-4`}>
          <MetricCard label="Active people" value={formatCount(activePeople)} tone="teal" comparison={formatComparison(activePeople, previousActivePeople)} detail={stickinessCurrent ? `${formatCount(stickinessCurrent.monthly_people)} active in the last 28 days` : undefined} target={`${formatCount(targets.active_people)} active in 28 days`} />
          <MetricCard label="Events" value={formatCount(overview.events_30d ?? 0)} tone="blue" comparison={formatComparison(overview.events_30d ?? 0, comparisonPayload?.overview.events_30d)} />
          <MetricCard label={activationLabel} value={formatRateValue(activationMetric)} detail={activationUsesEligible ? formatRateSample(activationMetric, "first-time visitors") : `${formatRateSample(activationMetric, "active people")} · first-time tracking began ${FIRST_RUN_TRACKING_SINCE}`} tone="amber" comparison={hasRateSample(activationMetric) ? formatRateComparison(activationMetric.rate, hasRateSample(previousActivationMetric) ? previousActivationMetric.rate : undefined) : undefined} target={`${targets.activation_rate}%`} />
          <MetricCard label="30-day retention" value={pooledRetention ? `${pooledRetention.rate_pct}%` : "Not mature"} detail={pooledRetention ? `${formatCount(pooledRetention.retained)} of ${formatCount(pooledRetention.signups)} accounts · ${pooledRetention.cohorts} monthly ${pooledRetention.cohorts === 1 ? "cohort" : "cohorts"}${pooledRetention.signups < MIN_SAMPLE_FOR_INSIGHT ? " · small sample" : ""}` : "No signup has completed its 37-day window"} tone="slate" comparison={pooledRetention ? formatRateComparison(pooledRetention.rate_pct, previousPooledRetention?.rate_pct) : undefined} target={`${targets.retention_30d}%`} />
        </section>

        <details className="rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-sm">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">How to read this dashboard</summary>
          <dl className="mt-3 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            {[
              ["Active person", "Anyone who used the app in the period. Signed-out visits are joined to the account once that device signs in, so nobody is counted twice. Bots, tests and scheduled jobs are excluded."],
              ["New vs returning", "New means the person’s first-ever visit happened in that period; everyone else active that period is returning."],
              ["Core action (activation)", "Asking a question, creating a decision or reflection, recording gratitude, or opening Scripture."],
              ["Retention (week N)", "Share of new people who came back in the Nth week after their first visit. A cell stays blank until everyone in the cohort has had that full week."],
              ["Stickiness", "Average daily active people ÷ people active in the last 28 days. Higher means people use Aletheia on more days each month."],
              ["Partial period", "The current day, week, month or year is unfinished. It is dashed in charts and left out of every growth comparison."],
              ["▲ / ▼ and p-values", "A real difference that is unlikely to be chance (two-proportion test, at least 30 people per side). Unmarked differences may be noise."],
              ["Small sample", "Fewer people than needed for a reliable rate. Use the number as a signal to investigate, not a conclusion."],
              ["Time-zone estimate", "When the host gives no location, country comes from the device time zone. It shows where the clock is set, not a verified location."],
              ["—", "Not enough data to calculate. It never means zero."],
            ].map(([term, definition]) => (
              <div key={term}>
                <dt className="font-medium text-slate-900">{term}</dt>
                <dd className="text-slate-600">{definition}</dd>
              </div>
            ))}
          </dl>
        </details>

        <section className={`${viewClass("overview")} grid gap-4 lg:grid-cols-[1.35fr_1fr]`}>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Targets and alerts</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[["active_people", "Active people"], ["activation_rate", "Activation %"], ["retention_30d", "Retention %"], ["impact_rate", "Impact %"]].map(([key, label]) => (
                <label key={key} className="text-xs font-medium text-slate-600">{label}<input type="number" min="0" value={targets[key] ?? 0} onChange={(event) => { const next = { ...targets, [key]: Number(event.target.value) }; setTargets(next); window.localStorage.setItem("aletheia_analytics_targets", JSON.stringify(next)); }} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" /></label>
              ))}
            </div>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Anomaly alerts</h2>
            <div className="mt-3 space-y-2">{!payload ? <p className="text-sm text-slate-500">Load analytics to evaluate configured targets.</p> : alerts.length ? alerts.map((alert) => <p key={alert} className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{alert}</p>) : <p className="text-sm text-emerald-700">All configured targets are currently met.</p>}</div>
          </article>
        </section>

        <section className={`${viewClass("audience")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div>
            <h2 className="text-lg font-semibold">Identity and account mix</h2>
            <p className="text-sm text-slate-600">Accounts represent people; anonymous counts represent devices and can include the same person on multiple devices.</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
            <MetricCard label="Registered accounts" value={formatCount(overview.registered_users ?? 0)} tone="blue" />
            <MetricCard label="Active signed-in users" value={formatCount(overview.identified_active_users_30d ?? 0)} tone="teal" />
            <MetricCard label="Anonymous-only devices" value={formatCount(overview.anonymous_only_devices_30d ?? 0)} tone="amber" />
            <MetricCard label="New accounts" value={formatCount(overview.new_users_30d ?? 0)} tone="slate" />
          </div>
        </section>

        {payload ? (
          <section className={`${viewClass("audience", "operations")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
            <div>
              <h2 className="text-lg font-semibold">Measurement coverage</h2>
              <p className="text-sm text-slate-600">How complete the evidence is before using it for product decisions.</p>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Signed-in coverage" value={formatCoverage(overview.identified_active_users_30d ?? 0, activePeople)} tone="blue" />
              <MetricCard label="Known country" value={formatCoverage(knownCountryPeople, countryPeople)} detail={countryPeople > 0 ? `${formatCount(knownCountryPeople)} of ${formatCount(countryPeople)} people${countryEstimateDetail ? ` · ${formatCount(estimatedCountryPeople)} estimated from time zone` : ""}${knownCountryPeople === 0 ? ` · location capture began ${FIRST_RUN_TRACKING_SINCE}` : ""}` : undefined} tone={knownCountryPeople > 0 ? "teal" : "rose"} />
              <MetricCard label="Classified browser" value={formatCoverage(classifiedBrowserObservations, browserObservations)} tone="amber" />
              <MetricCard label="Outcome response coverage" value={formatRateValue(outcomeResponseMetric)} detail={formatRateSample(outcomeResponseMetric)} tone={(outcomeResponseMetric?.rate ?? 0) > 0 ? "teal" : "rose"} />
            </div>
            <p className="mt-3 text-xs text-slate-500">Coverage describes observability, not product success. Low coverage should trigger instrumentation work before causal conclusions.</p>
          </section>
        ) : null}

        {payload ? (
          <section className={`${viewClass("overview")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold">Decision briefing</h2>
                <p className="text-sm text-slate-600">What the evidence in the selected range says is working, and what to fix next.</p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-slate-600">
                {rangeMomentum.currentPeople !== null ? (
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1.5" title="Last complete day compared with the day before it">
                    Yesterday {formatPeople(rangeMomentum.currentPeople)} vs {formatCount(rangeMomentum.previousPeople ?? 0)}
                    {rangeMomentum.peopleBase >= MIN_DAILY_PEOPLE_FOR_CHANGE_ALERT ? ` (${formatDelta(rangeMomentum.activeUserChange)})` : " · small sample"}
                  </span>
                ) : null}
              </div>
            </div>
            <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-emerald-700">Working well</h3>
            {workingWell.length > 0 ? (
              <ul className="mt-2 divide-y divide-slate-100 border-y border-slate-100">
                {workingWell.map((item) => (
                  <li key={`${item.eyebrow}-${item.title}`} className="flex gap-3 py-3">
                    <span aria-hidden="true" className="mt-0.5 text-emerald-600">✓</span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{item.title} <span className="ml-1 text-xs font-medium text-slate-400">{item.eyebrow}</span></p>
                      <p className="mt-0.5 text-sm text-slate-600">{item.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">No strength has cleared the evidence bar yet. Strengths need a meaningful sample and, for segments, a statistically significant difference.</p>
            )}
            <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-rose-700">Fix next</h3>
            {actionInsights.length > 0 ? (
              <div className="mt-2 grid gap-3 lg:grid-cols-3">
                {actionInsights.map((insight) => {
                  const toneClasses = {
                    rose: "border-rose-200 bg-rose-50 text-rose-950",
                    amber: "border-amber-200 bg-amber-50 text-amber-950",
                    blue: "border-blue-200 bg-blue-50 text-blue-950",
                    teal: "border-teal-200 bg-teal-50 text-teal-950",
                  } as const;
                  return (
                    <article key={`${insight.eyebrow}-${insight.title}`} className={`rounded-xl border p-4 ${toneClasses[insight.tone]}`}>
                      <p className="text-[11px] font-semibold uppercase tracking-wide opacity-70">{insight.eyebrow}</p>
                      <h3 className="mt-1 font-semibold leading-snug">{insight.title}</h3>
                      <p className="mt-2 text-sm leading-5 opacity-80">{insight.detail}</p>
                      <p className="mt-3 border-t border-current/10 pt-3 text-sm font-medium leading-5">Next: {insight.action}</p>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
                No high-confidence issue is visible yet. Keep collecting data and watch the trend view below for movement.
              </p>
            )}
          </section>
        ) : null}

        <section className={`${viewClass("engagement")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div>
            <h2 className="text-lg font-semibold">Growth and product health</h2>
            <p className="text-sm text-slate-600">Behavioral rates for the selected range, using unique people as the denominator.</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-5">
            <MetricCard label="Eligible activation" value={formatRateValue(activationMetric)} detail={formatRateSample(activationMetric)} tone="teal" />
            <MetricCard label="Outcome response coverage" value={formatRateValue(outcomeResponseMetric)} detail={formatRateSample(outcomeResponseMetric)} tone="amber" />
            <MetricCard label="Positive outcome rate" value={formatRateValue(positiveOutcomeMetric)} detail={formatRateSample(positiveOutcomeMetric, "responders")} tone="teal" />
            <MetricCard label="Returned on 2+ days" value={formatRateValue(growthMetrics.returning_rate)} detail={formatRateSample(growthMetrics.returning_rate)} tone="blue" />
            <MetricCard label="Active on 3+ days" value={formatRateValue(growthMetrics.engaged_rate)} detail={formatRateSample(growthMetrics.engaged_rate)} tone="amber" />
            <MetricCard label="Shared" value={formatRateValue(growthMetrics.sharing_rate)} detail={formatRateSample(growthMetrics.sharing_rate)} tone="slate" />
          </div>
          <p className="mt-3 text-xs text-slate-500">Activation means asking a question, creating a decision or reflection, recording gratitude, or opening Scripture.</p>
        </section>

        <section className={`${viewClass("engagement", "audience")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div>
            <h2 className="text-lg font-semibold">Do people come back?</h2>
            <p className="text-sm text-slate-600">How habitual Aletheia is, and how many new people return in the weeks after their first visit.</p>
          </div>
          {stickinessCurrent ? (
            <>
              <dl className="mt-4 grid grid-cols-2 divide-slate-200 border-y border-slate-200 lg:grid-cols-4 lg:divide-x">
                {[
                  { label: "Avg daily active people", value: stickinessCurrent.avg_daily_people, previous: stickinessPrevious?.avg_daily_people ?? null, format: (value: number) => value.toFixed(1) },
                  { label: "Weekly active (7 days)", value: stickinessCurrent.weekly_people, previous: stickinessPrevious?.weekly_people ?? null, format: formatCount },
                  { label: "Monthly active (28 days)", value: stickinessCurrent.monthly_people, previous: stickinessPrevious?.monthly_people ?? null, format: formatCount },
                  { label: "Stickiness (daily ÷ monthly)", value: stickinessPct(stickinessCurrent), previous: stickinessPct(stickinessPrevious), format: (value: number) => `${value.toFixed(1)}%` },
                ].map((tile) => {
                  const delta = tile.value !== null && tile.previous !== null ? tile.value - tile.previous : null;
                  return (
                    <div key={tile.label} className="px-3 py-3">
                      <dt className="text-xs uppercase tracking-wide text-slate-500">{tile.label}</dt>
                      <dd className="mt-1 text-xl font-semibold text-slate-900">{tile.value === null ? "—" : tile.format(tile.value)}</dd>
                      <dd className="text-xs text-slate-500">
                        {tile.previous === null ? "No earlier window" : <>
                          <span className={delta === null || delta === 0 ? "" : delta > 0 ? "text-emerald-700" : "text-rose-700"}>{delta === null || delta === 0 ? "No change" : delta > 0 ? "▲" : "▼"}</span> vs {tile.format(tile.previous)} in the 28 days before
                        </>}
                      </dd>
                    </div>
                  );
                })}
              </dl>
              <p className="mt-2 text-xs text-slate-500">
                28 complete days ending {formatDateLabel(stickinessCurrent.as_of)}; today is excluded because it is still in progress.
                {stickinessPct(stickinessCurrent) !== null ? ` Stickiness of ${stickinessPct(stickinessCurrent)?.toFixed(1)}% means a typical monthly person is active on about ${Math.max(0, ((stickinessPct(stickinessCurrent) ?? 0) / 100) * 28).toFixed(1)} of 28 days.` : ""}
              </p>
            </>
          ) : null}

          <div className="mt-5 grid gap-6 xl:grid-cols-[1.6fr_1fr] [&>*]:min-w-0">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Return rate by first-visit week</h3>
              <p className="text-xs text-slate-500">Share of each week’s new people who came back in week 1–8 after their first visit. Week 1 is days 7–13. Blank cells have not had the full week yet.</p>
              {retentionCohortRows.length > 0 ? (
                <div className="mt-3 overflow-x-auto">
                  <p className="mb-1 text-xs text-slate-400 sm:hidden">Swipe sideways for weeks 3–8 →</p>
                  <table className="w-full min-w-[36rem] border-separate border-spacing-0.5 text-center text-xs">
                    <thead className="text-slate-500">
                      <tr>
                        <th className="sticky left-0 z-10 bg-white pb-1 pr-2 text-left font-medium">First visit week</th>
                        <th className="pb-1 pr-2 text-right font-medium">People</th>
                        {Array.from({ length: 8 }, (_, index) => <th key={index} className="pb-1 font-medium">Wk {index + 1}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {retentionCohortRows.map((cohort) => (
                        <tr key={cohort.cohort_week}>
                          <td className="sticky left-0 z-10 whitespace-nowrap bg-white py-1 pr-2 text-left text-slate-700">{formatDateLabel(cohort.cohort_week)}</td>
                          <td className={`py-1 pr-2 text-right ${cohort.people < 10 ? "text-slate-400" : "text-slate-700"}`}>{formatCount(cohort.people)}</td>
                          {cohort.rates.map((rate, index) => rate === null ? (
                            <td key={index} className="rounded bg-slate-50 py-1.5 text-slate-300" title="Not enough time has passed for everyone in this cohort">·</td>
                          ) : (
                            <td key={index} className="rounded py-1.5 font-medium tabular-nums" style={retentionCellStyle(rate)} title={`${formatCount(cohort.retained[index])} of ${formatCount(cohort.people)} people came back in week ${index + 1}`}>{Math.round(rate)}%</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-2 text-xs text-slate-500">Showing the latest {retentionCohortRows.length} cohorts. Cohorts under 10 people are greyed; treat their rates as anecdotes. Signed-out visitors are counted per device until they sign in.</p>
                </div>
              ) : <p className="mt-3 text-sm text-slate-500">No first visits in the selected range.</p>}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Average retention curve</h3>
              <p className="text-xs text-slate-500">Share of all new people who came back in each week, pooled across cohorts, using only weeks every cohort member has completed</p>
              {retentionSummary.curve.length > 0 ? (
                <>
                  <ul className="mt-3 space-y-1.5" aria-label="Average return rate by week after first visit">
                    {retentionSummary.curve.map((point) => {
                      const peak = Math.max(...retentionSummary.curve.map((entry) => entry.retained / Math.max(1, entry.people)));
                      const share = point.people > 0 ? point.retained / point.people : 0;
                      return (
                        <li key={point.week_offset} className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-2 text-xs" title={`${formatCount(point.retained)} of ${formatCount(point.people)} people across ${point.cohorts} cohorts`}>
                          <span className="text-slate-500">Week {point.week_offset}</span>
                          <span className="h-3 rounded-sm bg-slate-100">
                            <span className="block h-3 rounded-sm bg-violet-600" style={{ width: `${peak > 0 ? Math.max(share > 0 ? 2 : 0, (share / peak) * 100) : 0}%` }} />
                          </span>
                          <span className="w-28 text-right tabular-nums text-slate-700">{formatRetentionShare(point.retained, point.people)} <span className="text-slate-400">({formatCount(point.retained)})</span></span>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-2 text-sm text-slate-700">
                    {retentionWeek1 ? <>On average <strong>{formatRetentionShare(retentionWeek1.retained, retentionWeek1.people)}</strong> of new people come back the week after their first visit ({formatCount(retentionWeek1.retained)} of {formatCount(retentionWeek1.people)})</> : null}
                    {retentionWeek4 ? <>, and <strong>{formatRetentionShare(retentionWeek4.retained, retentionWeek4.people)}</strong> are still visiting in week 4</> : null}.
                  </p>
                </>
              ) : <p className="mt-3 text-sm text-slate-500">No cohort has completed a full week yet.</p>}
            </div>
          </div>
        </section>

        <section className={`${viewClass("engagement")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div>
            <h2 className="text-lg font-semibold">Impact, not attention</h2>
            <p className="text-sm text-slate-600">Voluntary answer helpfulness and privacy-safe outcomes. Categories are stored; users’ private answer and reflection text is not.</p>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <BreakdownList title="Answer helpfulness" rows={impactRows.filter((row) => row.dimension === "helpfulness").map((row) => ({ ...row, events: row.count }))} />
            <BreakdownList title="Meaningful outcomes" rows={impactRows.filter((row) => row.dimension === "meaningful_outcome").map((row) => ({ ...row, events: row.count }))} />
          </div>
        </section>

        <section className={`${viewClass("engagement")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">When people use Aletheia</h2>
              <p className="text-sm text-slate-600">
                Distinct people active in each hour of the week, {rhythmClock === "local" ? "in each person’s local time" : "in UTC"}. Use it to time reminders, releases, and content.
              </p>
            </div>
            {rhythmPeak ? (
              <p className="text-sm text-slate-700">
                Peak hour: <span className="font-semibold">{WEEKDAY_LABELS[rhythmPeak.day_of_week - 1]} {String(rhythmPeak.hour).padStart(2, "0")}:00{rhythmClock === "utc" ? " UTC" : ""}</span> ({formatPeople(rhythmPeak.people)})
                {rhythmBusiestDay >= 0 ? <> · most events on <span className="font-semibold">{WEEKDAY_LABELS[rhythmBusiestDay]}</span></> : null}
              </p>
            ) : null}
          </div>
          {rhythmMaxPeople > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <div className="grid min-w-[34rem] grid-cols-[2.5rem_repeat(24,minmax(0,1fr))] gap-[3px] text-[10px] text-slate-500">
                <span />
                {Array.from({ length: 24 }, (_, hour) => <span key={`hour-${hour}`} className="text-center">{hour % 3 === 0 ? String(hour).padStart(2, "0") : ""}</span>)}
                {rhythmGrid.map((day, dayIndex) => (
                  <div key={WEEKDAY_LABELS[dayIndex]} className="contents">
                    <span className="flex items-center font-medium">{WEEKDAY_LABELS[dayIndex]}</span>
                    {day.map((cell, hour) => {
                      const intensity = cell ? cell.people / rhythmMaxPeople : 0;
                      return (
                        <span
                          key={`${dayIndex}-${hour}`}
                          title={`${WEEKDAY_LABELS[dayIndex]} ${String(hour).padStart(2, "0")}:00 · ${formatCount(cell?.people ?? 0)} people · ${formatCount(cell?.events ?? 0)} events`}
                          className="h-5 rounded-[3px]"
                          style={{ backgroundColor: intensity > 0 ? `rgba(15, 118, 110, ${0.12 + intensity * 0.88})` : "#f1f5f9" }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">No activity in this range yet.</p>
          )}
          <p className="mt-3 text-xs text-slate-500">
            {rhythmMaxPeople > 0 && rhythmMaxPeople < 5 ? "No hour has more than a handful of people yet, so treat the peak as directional. " : ""}
            {totalRhythmEvents > 0
              ? rhythmClock === "local"
                ? `Local time is known for ${formatCoverage(localRhythmEvents, totalRhythmEvents)} of events; the rest are excluded here.`
                : `Local time is known for ${formatCoverage(localRhythmEvents, totalRhythmEvents)} of events so far, so this view uses UTC. It switches to local time once time-zone capture covers enough activity.`
              : null}
          </p>
        </section>

        <section className={`${viewClass("journeys")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div>
            <h2 className="text-lg font-semibold">Measured experiments</h2>
            <p className="text-sm text-slate-600">Stable variant assignment with unique-person exposure and conversion counts. Lift is in percentage points against the baseline arm; significance is a two-sided two-proportion z-test and needs at least 30 people per arm. Treat p ≥ 0.05 as directional, not causal.</p>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[42rem] text-left text-sm [&_td]:pr-4 [&_th]:whitespace-nowrap [&_th]:pr-4">
              <thead className="text-slate-500"><tr><th className="pb-2">Experiment</th><th className="pb-2">Variant</th><th className="pb-2">Exposed</th><th className="pb-2">Converted</th><th className="pb-2">Rate</th><th className="pb-2">Lift vs control</th><th className="pb-2">Significance</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {experimentRows.map((row) => {
                  const arms = experimentRows.filter((candidate) => candidate.experiment === row.experiment);
                  const control = arms.find((candidate) => candidate.variant === "control") ?? arms[0];
                  const isControl = control === row;
                  const comparison = isControl ? null : compareProportions(control, row);
                  return (
                    <tr key={`${row.experiment}-${row.variant}`}>
                      <td className="py-2 font-medium">{formatLabel(row.experiment)}</td>
                      <td>{formatLabel(row.variant)}{isControl ? <span className="ml-1 text-xs text-slate-400">(baseline)</span> : null}</td>
                      <td>{formatCount(row.exposed)}</td>
                      <td>{formatCount(row.converted)}</td>
                      <td>{row.conversion_rate}%</td>
                      <td>{comparison ? `${comparison.lift_pp > 0 ? "+" : ""}${comparison.lift_pp.toFixed(1)} pp` : "—"}</td>
                      <td className={comparison?.p_value !== null && comparison?.p_value !== undefined && comparison.p_value < 0.05 ? "font-medium text-emerald-700" : "text-slate-500"}>{comparison ? formatPValue(comparison.p_value) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {experimentRows.length === 0 ? <p className="py-3 text-sm text-slate-500">No experiment exposures captured yet.</p> : null}
            {experimentRows.some((row) => experimentRows.filter((candidate) => candidate.experiment === row.experiment).length === 1)
              ? <p className="py-3 text-xs text-slate-500">An experiment with a single row has no comparison arm yet. Only first-time visitors are exposed, and they have been recognised since {FIRST_RUN_TRACKING_SINCE}, so lift appears once both arms collect data.</p>
              : null}
          </div>
        </section>

        <section className={`${viewClass("journeys", "operations")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div>
            <h2 className="text-lg font-semibold">Authentication failure diagnosis</h2>
            <p className="text-sm text-slate-600">Failure events grouped by method, flow, platform, category, and normalized cause. Client transport failures are recorded only when the server did not already record the response.</p>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[54rem] text-left text-sm">
              <thead className="text-slate-500"><tr><th className="pb-2">Method</th><th className="pb-2">Flow</th><th className="pb-2">Platform</th><th className="pb-2">Category</th><th className="pb-2">Cause</th><th className="pb-2">Events</th><th className="pb-2">People</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {authFailureRows.map((row, index) => <tr key={`${row.method}-${row.flow}-${row.platform}-${row.reason}-${index}`}><td className="py-2 font-medium">{formatLabel(row.method)}</td><td>{formatLabel(row.flow)}</td><td>{formatLabel(row.platform)}</td><td>{formatLabel(row.category)}</td><td>{formatLabel(row.reason)}</td><td>{formatCount(row.count)}</td><td>{formatCount(row.unique_people)}</td></tr>)}
              </tbody>
            </table>
            {authFailureRows.length === 0 ? <p className="py-3 text-sm text-slate-500">No authentication failures in this range.</p> : null}
          </div>
        </section>

        <section className={`${viewClass("audience")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div>
            <h2 className="text-lg font-semibold">Audience, geography, and access</h2>
            <p className="text-sm text-slate-600">Privacy-safe app runtime, device, operating system, browser, country, and acquisition breakdowns from app opens.</p>
            <p className="mt-1 text-xs text-slate-500">“Unknown” mostly means the visit predates that signal: app platform has been recorded since September 2026 and country since {FIRST_RUN_TRACKING_SINCE}. Counts are people who opened the app, so totals can be slightly below Active people (which also counts background activity such as notification checks).</p>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <BreakdownList title="App runtime" rows={audienceRows.filter((row) => row.dimension === "runtime")} />
            <BreakdownList title="Device class" rows={audienceRows.filter((row) => row.dimension === "device")} />
            <BreakdownList title="Operating system" rows={audienceRows.filter((row) => row.dimension === "os")} />
            <BreakdownList title="Browser" rows={audienceRows.filter((row) => row.dimension === "browser")} />
            <BreakdownList title={estimatedCountryPeople > 0 ? "Country (time-zone estimate)" : "Country"} rows={audienceRows.filter((row) => row.dimension === "country")} />
            <BreakdownList title="Acquisition source" rows={audienceRows.filter((row) => row.dimension === "acquisition")} />
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Country and region come from trusted network geo headers when the host provides them. Otherwise country is estimated from the device time zone, which shows where the device clock is set rather than a verified location; travel, VPNs, and manual clock settings can differ.
            {countryEstimateDetail ? ` ${countryEstimateDetail}.` : ""} IP addresses and precise locations are not stored.
          </p>
        </section>

        <section className={`${viewClass("audience")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Where we do well, and where we don’t</h2>
              <p className="text-sm text-slate-600">Each person is counted once, under their most frequent known value. Rates compare people who opened the app in the selected range.</p>
            </div>
            <div role="group" aria-label="Segment dimension" className="flex max-w-full gap-1 overflow-x-auto whitespace-nowrap rounded-xl bg-slate-100 p-1">
              {SEGMENT_DIMENSIONS.map((dimension) => (
                <button key={dimension.key} type="button" aria-pressed={segmentDimension === dimension.key} onClick={() => setSegmentDimension(dimension.key)} className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition ${segmentDimension === dimension.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
                  {dimension.label}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            {selectedSegmentPeople > 0
              ? `${selectedSegmentMeta.label} known for ${formatCount(selectedKnownSegmentPeople)} of ${formatCount(selectedSegmentPeople)} people (${formatCoverage(selectedKnownSegmentPeople, selectedSegmentPeople)}).`
              : "No app opens in this range."}
            {segmentDimension === "country"
              ? ` Country comes from network geo headers when the host provides them, otherwise it is estimated from the device time zone, which is not a verified location.${countryEstimateDetail ? ` ${countryEstimateDetail}.` : ""} IP addresses are never stored. Opens recorded before time-zone capture stay unknown.`
              : ""}
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr><th className="py-2">{selectedSegmentMeta.label}{segmentDimension === "country" && estimatedCountryPeople > 0 ? " (estimated)" : ""}</th><th>People</th><th>Share</th><th>Took a core action</th><th>Returned on 2+ days</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedSegmentRows.slice(0, 12).map((row) => {
                  const unattributed = row.value === "unknown" || row.value === "other";
                  const smallSample = row.people < 30;
                  const rateCell = (metric: "activated" | "returned") => {
                    const finding = significantSegments.find((candidate) => candidate.dimension === row.dimension && candidate.value === row.value && candidate.metric === metric);
                    const rate = row.people > 0 ? Math.round((row[metric] / row.people) * 1000) / 10 : null;
                    return (
                      <td className={finding ? (finding.lift_pp > 0 ? "font-semibold text-emerald-700" : "font-semibold text-rose-700") : smallSample || unattributed ? "text-slate-400" : "text-slate-700"}>
                        {rate === null ? "—" : `${rate}%`}
                        <span className="ml-1 text-xs font-normal text-slate-400">({formatCount(row[metric])})</span>
                        {finding ? <span className="ml-1 text-xs" aria-label={finding.lift_pp > 0 ? "significantly above other segments" : "significantly below other segments"}>{finding.lift_pp > 0 ? "▲" : "▼"} {Math.abs(finding.lift_pp).toFixed(1)} pp</span> : null}
                      </td>
                    );
                  };
                  return (
                    <tr key={`${row.dimension}-${row.value}`} className={unattributed ? "text-slate-500" : undefined}>
                      <td className="py-2.5 font-medium">
                        {formatSegmentValue(row.dimension, row.value)}
                        {row.dimension === "country" && (row.inferred ?? 0) > 0 && !unattributed
                          ? <span className="ml-1.5 text-xs font-normal text-slate-500" title={`${formatCount(row.inferred ?? 0)} of ${formatCount(row.people)} people placed by device time zone`}>{(row.inferred ?? 0) >= row.people ? "time-zone estimate" : "partly estimated"}</span>
                          : null}
                        {smallSample && !unattributed ? <span className="ml-1.5 text-xs font-normal text-amber-700">small sample</span> : null}
                      </td>
                      <td>{formatCount(row.people)}</td>
                      <td>{formatCoverage(row.people, selectedSegmentPeople)}</td>
                      {rateCell("activated")}
                      {rateCell("returned")}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {selectedSegmentRows.length === 0 ? <p className="py-3 text-sm text-slate-500">No segment data for this range yet.</p> : null}
          </div>
          <p className="mt-3 text-xs text-slate-500">▲/▼ marks a statistically significant difference from the other known {selectedSegmentMeta.plural} (two-proportion z-test, Bonferroni-corrected, at least 30 people on each side). Unmarked differences may be noise.</p>
        </section>

        <section className={`${viewClass("audience")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <h2 className="text-lg font-semibold">Acquisition to retention</h2>
          <p className="text-sm text-slate-600">Signup sources connected to observed 7-day and 30-day return behavior.</p>
          <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[36rem] text-left text-sm"><thead className="border-b border-slate-200 text-xs uppercase text-slate-500"><tr><th className="py-2">Source</th><th>Signups</th><th>Retained 7d</th><th>7d rate</th><th>Retained 30d</th><th>30d rate</th></tr></thead><tbody className="divide-y divide-slate-100">{(payload?.acquisitionRetention ?? []).map((row) => <tr key={row.acquisition}><td className="py-3 font-medium">{formatSegmentValue("acquisition", row.acquisition)}</td><td>{formatCount(row.signups)}</td><td>{formatCount(row.retained_7d)} of {formatCount(row.eligible_7d ?? row.signups)}</td><td>{row.retention_7d_pct === null ? <span className="text-slate-400">Maturing</span> : `${row.retention_7d_pct}%`}</td><td>{formatCount(row.retained_30d)} of {formatCount(row.eligible_30d ?? row.signups)}</td><td>{row.retention_30d_pct === null ? <span className="text-slate-400">Maturing</span> : `${row.retention_30d_pct}%`}</td></tr>)}</tbody></table>{(payload?.acquisitionRetention ?? []).length === 0 ? <p className="py-4 text-sm text-slate-500">No attributable signup cohorts yet.</p> : null}</div>
        </section>

        <section className={`${viewClass("audience")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Account directory</h2>
              <p className="text-sm text-slate-600">Registered accounts, login frequency, and recency in the same audience workspace.</p>
            </div>
            <form
              className="flex w-full gap-2 lg:w-auto"
              onSubmit={(event) => {
                event.preventDefault();
                void loadUsers(secret.trim() || lastSuccessfulSecret.trim(), 0, userSearch);
              }}
            >
              <input
                type="search"
                value={userSearch}
                onChange={(event) => setUserSearch(event.target.value)}
                placeholder="Search name or email"
                aria-label="Search accounts"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 lg:w-64"
              />
              <button type="submit" disabled={usersLoading} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50">
                Search
              </button>
            </form>
          </div>

          {usersError ? <p className="mt-4 text-sm text-rose-700">{usersError}</p> : null}
          {usersLoading && !usersPayload ? <p className="mt-4 text-sm text-slate-500">Loading accounts…</p> : null}
          {usersPayload ? (
            <>
              <div className="mt-4 flex items-center justify-between gap-3 text-sm text-slate-600">
                <p><span className="font-semibold text-slate-900">{formatCount(usersPayload.total)}</span> registered accounts</p>
                <p>{usersPayload.total > 0 ? `${usersPayload.offset + 1}–${Math.min(usersPayload.offset + usersPayload.users.length, usersPayload.total)}` : "0"}</p>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[44rem] text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <tr><th className="py-2 pr-4 font-medium">Account</th><th className="py-2 pr-4 font-medium">Logins</th><th className="py-2 pr-4 font-medium">Last active</th><th className="py-2 font-medium">Registered</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {usersPayload.users.map((user) => (
                      <tr key={user.id}>
                        <td className="py-3 pr-4"><p className="font-medium text-slate-800">{user.name || "Unnamed account"}</p><p className="text-xs text-slate-500">{user.email}</p></td>
                        <td className="py-3 pr-4 text-slate-700">{formatCount(user.login_count)}</td>
                        <td className="py-3 pr-4 text-slate-600">{user.last_seen_at ? formatTimestamp(user.last_seen_at) : "Never"}</td>
                        <td className="py-3 text-slate-600">{formatTimestamp(user.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {usersPayload.users.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">No matching accounts.</p> : null}
              </div>
              {usersPayload.total > USER_PAGE_SIZE ? (
                <div className="mt-4 flex items-center justify-center gap-3">
                  <button type="button" disabled={userPage === 0 || usersLoading} onClick={() => void loadUsers(secret.trim() || lastSuccessfulSecret.trim(), userPage - 1, userSearch)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-40">Previous</button>
                  <span className="text-sm text-slate-600">Page {userPage + 1} of {Math.ceil(usersPayload.total / USER_PAGE_SIZE)}</span>
                  <button type="button" disabled={(userPage + 1) * USER_PAGE_SIZE >= usersPayload.total || usersLoading} onClick={() => void loadUsers(secret.trim() || lastSuccessfulSecret.trim(), userPage + 1, userSearch)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-40">Next</button>
                </div>
              ) : null}
            </>
          ) : null}
        </section>

        <section className={`${viewClass("operations")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div className="flex items-end justify-between gap-3"><div><h2 className="text-lg font-semibold">Event instrumentation coverage</h2><p className="text-sm text-slate-600">Allowed analytics events classified as healthy, stale, or never observed.</p></div><p className="text-xs text-slate-500">Stale after 30 days</p></div>
          <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[38rem] text-left text-sm"><thead className="border-b border-slate-200 text-xs uppercase text-slate-500"><tr><th className="py-2">Event</th><th>Lifetime count</th><th>Last observed</th><th>Status</th></tr></thead><tbody className="divide-y divide-slate-100">{(payload?.eventCoverage ?? []).map((row) => { const age = row.last_seen_at ? coverageReferenceTime - Date.parse(row.last_seen_at) : Number.POSITIVE_INFINITY; const status = !row.last_seen_at ? "Never observed" : age > 30 * 86400000 ? "Stale" : "Healthy"; return <tr key={row.event_name}><td className="py-2 font-medium">{formatLabel(row.event_name)}</td><td>{formatCount(row.count)}</td><td>{row.last_seen_at ? formatTimestamp(row.last_seen_at) : "—"}</td><td><span className={`font-medium ${status === "Healthy" ? "text-emerald-700" : status === "Stale" ? "text-amber-700" : "text-rose-700"}`}>{status}</span></td></tr>; })}</tbody></table></div>
        </section>

        <section className={`${viewClass("operations")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <h2 className="text-lg font-semibold">{reportTs("internalAnalytics.pushDeliveryReportTitle")}</h2>
              <p className="text-sm text-slate-600">
                {reportTs("internalAnalytics.pushDeliveryReportBody")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1">
                {reportTs("internalAnalytics.lookback").replace("{days}", String(notificationReport?.lookbackDays ?? 30))}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1">
                {reportTs("internalAnalytics.vapid")}:{" "}
                {notificationReport
                  ? notificationReport.vapid.configured && notificationReport.vapid.keyPairValid
                    ? reportTs("internalAnalytics.healthy")
                    : notificationReport.vapid.reason
                  : reportTs("internalAnalytics.unavailable")}
              </span>
            </div>
          </div>

          {notificationReportSummary ? (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
                <MetricCard label={reportTs("internalAnalytics.usersWithIssues")} value={formatCount(notificationReportSummary.usersWithIssues)} tone="slate" />
                <MetricCard label={reportTs("internalAnalytics.noActiveSubscription")} value={formatCount(notificationReportSummary.usersWithoutActiveSubscriptions)} tone="rose" />
                <MetricCard label={reportTs("internalAnalytics.beforeWindow")} value={formatCount(notificationReportSummary.usersBeforeWindow)} tone="amber" />
                <MetricCard label={reportTs("internalAnalytics.alreadySentToday")} value={formatCount(notificationReportSummary.usersAlreadySentToday)} tone="blue" />
                <MetricCard label={reportTs("internalAnalytics.noRecipientRow")} value={formatCount(notificationReportSummary.usersWithNoRecipientRow)} tone="teal" />
                <MetricCard label={reportTs("internalAnalytics.pushEndpointRejected")} value={formatCount(notificationReportSummary.usersWithPushEndpointRejected)} tone="rose" />
                <MetricCard label={reportTs("internalAnalytics.vapidFailure")} value={formatCount(notificationReportSummary.usersWithVapidFailure)} tone="amber" />
                <MetricCard label={reportTs("internalAnalytics.refreshDueNow")} value={formatCount(notificationReportSummary.usersWithRefreshDue)} tone="slate" />
                <MetricCard label="Web push accounts" value={formatCount(notificationReportSummary.usersWithActiveSubscriptions)} tone="slate" />
                {notificationReportSummary.usersWithNativePush !== undefined ? (
                  <>
                    <MetricCard label="App push accounts (iOS/Android)" value={formatCount(notificationReportSummary.usersWithNativePush)} tone="slate" />
                    <MetricCard label="Reachable accounts (any channel)" value={formatCount(notificationReportSummary.usersReachable ?? 0)} tone="teal" />
                  </>
                ) : null}
              </div>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[92rem] text-left text-sm">
                  <thead className="text-slate-500">
                    <tr>
                      <th className="pb-2 pr-3 font-medium">{reportTs("internalAnalytics.user")}</th>
                      <th className="pb-2 pr-3 font-medium">{reportTs("internalAnalytics.subs")}</th>
                      <th className="pb-2 pr-3 font-medium">{reportTs("internalAnalytics.dailyWisdom")}</th>
                      <th className="pb-2 pr-3 font-medium">{reportTs("internalAnalytics.gratitude")}</th>
                      <th className="pb-2 pr-3 font-medium">{reportTs("internalAnalytics.challengeReminder")}</th>
                      <th className="pb-2 pr-3 font-medium">{reportTs("internalAnalytics.privateComment")}</th>
                      <th className="pb-2 pr-3 font-medium">{reportTs("internalAnalytics.circleNudge")}</th>
                      <th className="pb-2 pr-3 font-medium">{reportTs("internalAnalytics.recentPushFailure")}</th>
                      <th className="pb-2 font-medium">{reportTs("internalAnalytics.timing")}</th>
                      <th className="pb-2 pl-3 font-medium">{reportTs("internalAnalytics.freshness")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {notificationReportVisibleRows.slice(0, 30).map((row) => (
                      <tr key={row.userId} className="border-t border-slate-100 align-top">
                        <td className="py-3 pr-3">
                          <div className="flex flex-col gap-1">
                            <span className="font-medium text-slate-800">{row.name ?? row.userId}</span>
                            <span className="font-mono text-[11px] text-slate-500">{row.userId}</span>
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-slate-700">
                          <div className="space-y-1">
                            <div>
                              {formatCount(row.activeSubscriptionCount)} web
                              {row.activeNativeDeviceCount ? ` · ${formatCount(row.activeNativeDeviceCount)} app` : ""}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {formatNotificationDeliveryStrategy(row.deliveryStrategy, reportTs)} · {formatNotificationTimezoneMode(row.timezoneMode, reportTs)} · {row.preferredTimezone ?? reportTs("internalAnalytics.utc")}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${notificationReasonTone(
                              row.dailyWisdomReason
                            )}`}
                          >
                            {formatNotificationReason(row.dailyWisdomReason, reportTs)}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${notificationReasonTone(
                              row.gratitudeReason
                            )}`}
                          >
                            {formatNotificationReason(row.gratitudeReason, reportTs)}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${notificationReasonTone(
                              row.challengeReminderReason
                            )}`}
                          >
                            {formatNotificationReason(row.challengeReminderReason, reportTs)}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${notificationReasonTone(
                              row.commentReason
                            )}`}
                          >
                            {formatNotificationReason(row.commentReason, reportTs)}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${notificationReasonTone(
                              row.nudgeReason
                            )}`}
                          >
                            {formatNotificationReason(row.nudgeReason, reportTs)}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="space-y-1">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${notificationReasonTone(
                                row.recentPushFailureReason === "push endpoint rejected"
                                  ? "push endpoint rejected"
                                  : row.recentPushFailureReason === "VAPID failure"
                                    ? "VAPID failure"
                                    : null
                              )}`}
                            >
                              {row.recentPushFailureReason
                                ? formatNotificationReason(
                                    row.recentPushFailureReason === "push endpoint rejected"
                                      ? "push endpoint rejected"
                                      : row.recentPushFailureReason === "VAPID failure"
                                        ? "VAPID failure"
                                        : null,
                                    reportTs
                                  )
                                : reportTs("internalAnalytics.ready")}
                            </span>
                            {row.recentPushFailureCount > 0 ? (
                              <p className="text-[11px] text-slate-500">
                                {reportTs("internalAnalytics.recentFailureCount").replace("{count}", formatCount(row.recentPushFailureCount))}
                              </p>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3 text-[11px] text-slate-500">
                          <div className="space-y-1">
                            <p>{reportTs("internalAnalytics.preferredHour").replace("{hour}", `${row.preferredLocalHour ?? 8}:00`)}</p>
                            <p>{reportTs("internalAnalytics.dailySent").replace("{value}", row.lastSentAt ?? reportTs("internalAnalytics.none"))}</p>
                            <p>{reportTs("internalAnalytics.gratitudeSent").replace("{value}", row.lastGratitudeSentAt ?? reportTs("internalAnalytics.none"))}</p>
                            <p>{reportTs("internalAnalytics.formationSent").replace("{value}", row.lastChallengeNotifiedAt ?? reportTs("internalAnalytics.none"))}</p>
                            <p>{reportTs("internalAnalytics.refreshed").replace("{value}", row.lastRefreshedAt ?? reportTs("internalAnalytics.never"))}</p>
                          </div>
                        </td>
                        <td className="py-3 pl-3">
                          <div className="space-y-1">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${
                                row.refreshDue ? "border-amber-200 bg-amber-50 text-amber-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"
                              }`}
                            >
                              {row.refreshDue ? reportTs("internalAnalytics.refreshDueNow") : reportTs("internalAnalytics.fresh")}
                            </span>
                            <p className="text-[11px] text-slate-500">
                              {row.refreshDueAt
                                ? reportTs("internalAnalytics.dueRelative").replace("{relative}", formatRelativeTime(row.refreshDueAt, reportTs))
                                : row.lastRefreshedAt
                                  ? reportTs("internalAnalytics.noRefreshDueTime")
                                  : reportTs("internalAnalytics.refreshDueNow")}
                            </p>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {notificationReportVisibleRows.length === 0 ? <p className="mt-2 text-sm text-slate-500">{reportTs("internalAnalytics.noNotificationReportRows")}</p> : null}
                {notificationReportVisibleRows.length > 30 ? (
                  <p className="mt-2 text-xs text-slate-500">{reportTs("internalAnalytics.showingTopBlockers")}</p>
                ) : notificationReportIssueRows.length > 0 ? (
                  <p className="mt-2 text-xs text-slate-500">{reportTs("internalAnalytics.showingAllBlockers")}</p>
                ) : null}
              </div>
            </>
          ) : (
            <p className="mt-4 text-sm text-slate-500">
              {notificationReportLoading ? "Loading delivery diagnostics…" : reportTs("internalAnalytics.reportUnavailable")}
            </p>
          )}
        </section>

        <section className={`${viewClass("operations")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <h2 className="text-lg font-semibold">{reportTs("internalAnalytics.notificationSyncFailureTitle")}</h2>
              <p className="text-sm text-slate-600">{reportTs("internalAnalytics.notificationSyncFailureBody")}</p>
            </div>
            <p className="text-xs text-slate-500">{formatRangeLabel(selectedRange, reportTs)}</p>
          </div>

          {notificationSyncFailureRows.length > 0 ? (
            <>
              {notificationSyncFailureSpike.detected ? (
                <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-rose-900">{reportTs("internalAnalytics.notificationSyncFailureTitle")}</h3>
                      <p className="mt-1 text-sm leading-6 text-rose-800">{reportTs("internalAnalytics.notificationSyncFailureBody")}</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-rose-800">
                      {formatCount(notificationSyncFailureSpike.latestCount)}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-rose-700">
                    {notificationSyncFailureSpike.latestDay} · {formatCount(Math.round(notificationSyncFailureSpike.trailingAverage))} · {notificationSyncFailureSpike.ratio.toFixed(1)}×
                  </p>
                </div>
              ) : null}
              <div className="mt-4">
                <LineChart
                  labels={notificationSyncFailureTrend.labels.map((bucket) => formatPeriodBucket("daily", bucket))}
                  series={notificationSyncFailureTrend.series}
                  height={200}
                />
              </div>

              <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {notificationSyncFailureRows.map((row) => (
                  <div key={row.cause} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                    <span className="text-sm font-medium text-slate-800">{formatNotificationSyncFailureCause(row.cause, reportTs)}</span>
                    <span className="text-sm text-slate-600">{formatCount(row.count)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="mt-4 text-sm text-slate-500">{reportTs("internalAnalytics.noNotificationSyncFailures")}</p>
          )}
        </section>

        {notificationOptIn.available ? (
          <section className={`${viewClass("operations")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
            <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-3xl">
                <h2 className="text-lg font-semibold">Reminder opt-in</h2>
                <p className="text-sm text-slate-600">
                  People who opened notification settings, what stopped them at that moment, and who turned reminders on. Most web visitors are signed out, and web push needs an account.
                </p>
              </div>
              <p className="text-xs text-slate-500">{formatRangeLabel(selectedRange, reportTs)}</p>
            </div>
            <div className="mt-4 grid grid-cols-3 overflow-hidden rounded-xl border border-slate-200">
              {[
                { label: "Opened notification settings", value: notificationOptIn.openedSettings },
                { label: "Tapped sign in to enable", value: notificationOptIn.signInClicked },
                { label: "Turned reminders on", value: notificationOptIn.enabled },
              ].map((step, index) => (
                <div key={step.label} className={`p-3 ${index > 0 ? "border-l border-slate-200" : ""}`}>
                  <p className="text-xs text-slate-500">{step.label}</p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">{formatCount(step.value)}</p>
                </div>
              ))}
            </div>
            {notificationOptIn.blockers.length > 0 ? (
              <ul className="mt-4 divide-y divide-slate-100 text-sm" aria-label="What blocked people in notification settings">
                {notificationOptIn.blockers.map((blocker) => (
                  <li key={blocker.key} className="flex items-center justify-between gap-3 py-2">
                    <span className="text-slate-700">{blocker.label}</span>
                    <span className="shrink-0 text-slate-600">{formatCount(blocker.people)} {blocker.people === 1 ? "person" : "people"}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="mt-3 text-xs text-slate-500">
              Enabled counts include the iOS/Android app, where reminders are turned on outside this settings screen.
            </p>
          </section>
        ) : null}

        <section className={viewClass("overview", "engagement")}>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <h2 className="text-lg font-semibold">Growth and usage trends</h2>
                <p className="text-sm text-slate-600">{formatRangeLabel(selectedRange, reportTs)} · growth compares complete periods only; the current, unfinished period is dashed.</p>
              </div>
              <div className="inline-flex shrink-0 rounded-lg bg-slate-100 p-1" role="group" aria-label="Usage trend granularity">
                {PERIOD_ORDER.map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => { setSelectedPeriod(period); setInspectedTrendIndex(null); }}
                    aria-pressed={selectedPeriod === period}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition ${
                      selectedPeriod === period ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {PERIOD_META[period].controlLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 overflow-hidden rounded-xl border border-slate-200 lg:grid-cols-4" aria-label="Active-people growth by period">
              {usageCards.map((card, index) => {
                const growth = card.latestActiveGrowth;
                const eventGrowth = card.latestEventGrowth;
                const unit = PERIOD_META[card.period].controlLabel.toLowerCase();
                return (
                  <button
                    key={card.period}
                    type="button"
                    onClick={() => { setSelectedPeriod(card.period); setInspectedTrendIndex(null); }}
                    aria-pressed={selectedPeriod === card.period}
                    className={`flex flex-col items-start justify-start p-4 text-left transition ${index % 2 === 1 ? "border-l" : ""} ${index >= 2 ? "border-t lg:border-t-0" : ""} ${index === 2 ? "lg:border-l" : ""} border-slate-200 ${selectedPeriod === card.period ? "bg-slate-50" : "hover:bg-slate-50"}`}
                  >
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{PERIOD_META[card.period].growthLabel}</p>
                    {growth ? (
                      <>
                        <p className={`mt-1 text-2xl font-semibold ${growth.change_pct === null ? "text-slate-900" : growth.change_pct >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                          {growth.change_pct === null ? "New" : `${growth.change_pct > 0 ? "+" : ""}${growth.change_pct.toFixed(1)}%`}
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          {formatCount(growth.latest)} vs {formatCount(growth.previous)} active people · {formatPeriodBucket(card.period, card.usageRows[growth.latestIndex]?.bucket_start ?? "")}
                          {Math.max(growth.latest, growth.previous) < MIN_DAILY_PEOPLE_FOR_CHANGE_ALERT ? <span className="text-amber-700"> · small sample</span> : null}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {growth.compound_pct !== null ? `Avg ${growth.compound_pct > 0 ? "+" : ""}${growth.compound_pct.toFixed(1)}% per ${unit} over last ${growth.compound_periods}` : `Events ${eventGrowth?.change_pct === null || !eventGrowth ? "—" : `${eventGrowth.change_pct > 0 ? "+" : ""}${eventGrowth.change_pct.toFixed(1)}%`}`}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="mt-1 text-2xl font-semibold text-slate-300">—</p>
                        <p className="mt-1 text-xs text-slate-500">Needs two complete {unit}s in the selected range</p>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            <details className="mt-4 group">
              <summary className="cursor-pointer select-none text-sm font-medium text-slate-700 hover:text-slate-900">
                Segment filters{segments.identity !== "all" || segments.device || segments.country || segments.acquisition || segments.language ? " · active" : ""}
              </summary>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-6" aria-label="Trend segment filters">
                <select aria-label="Identity segment" value={segments.identity} onChange={(event) => setSegments((current) => ({ ...current, identity: event.target.value as TrendSegments["identity"] }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="all">All identities</option><option value="signed_in">Signed in</option><option value="anonymous">Anonymous</option></select>
                {(["device", "country", "acquisition"] as const).map((dimension) => <select key={dimension} aria-label={`${dimension} segment`} value={segments[dimension]} onChange={(event) => setSegments((current) => ({ ...current, [dimension]: event.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">All {dimension}</option>{audienceRows.filter((row) => row.dimension === dimension).map((row) => <option key={row.value} value={row.value}>{formatSegmentValue(dimension, row.value)}</option>)}</select>)}
                <select aria-label="Language segment" value={segments.language} onChange={(event) => setSegments((current) => ({ ...current, language: event.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">All languages</option>{languageRows.map((row) => <option key={row.language} value={row.language}>{row.language?.toUpperCase()}</option>)}</select>
                <button type="button" disabled={loading || !lastSuccessfulSecret} onClick={() => void loadAnalytics(undefined, appliedRange, lastSuccessfulSecret)} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">Apply segments</button>
              </div>
            </details>

            {selectedUsageCard ? <>
              <dl className="mt-4 grid grid-cols-2 gap-y-3 border-y border-slate-200 py-3 sm:grid-cols-4">
                {[
                  ["Events", formatCount(selectedUsageCard.usage.totals.events)],
                  [`Avg active people / ${PERIOD_META[selectedUsageCard.period].controlLabel.toLowerCase()}`, formatCount(Math.round(selectedUsageCard.usage.totals.averageUsers))],
                  [`Peak events / ${PERIOD_META[selectedUsageCard.period].controlLabel.toLowerCase()}`, formatCount(selectedUsageCard.usage.totals.peakEvents)],
                  ["New accounts", formatCount(selectedUsageCard.usage.totals.newUsers)],
                ].map(([label, value]) => (
                  <div key={label} className="px-1">
                    <dt className="text-[11px] uppercase tracking-wide text-slate-500">{label}</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-slate-900">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5">
                <h3 className="text-sm font-semibold text-slate-900">Usage</h3>
                <p className="text-xs text-slate-500">Events on the left axis, active people on the right · {selectedUsageCard.usageRows.length} {PERIOD_META[selectedUsageCard.period].controlLabel.toLowerCase()}{selectedUsageCard.usageRows.length === 1 ? "" : "s"}</p>
                <div className="mt-2">
                  <LineChart labels={selectedUsageCard.usage.labels.map((bucket) => formatPeriodBucket(selectedUsageCard.period, bucket))} series={selectedUsageCard.usage.series} height={220} onInspect={setInspectedTrendIndex} annotations={trendAnnotations} partialIndices={usagePartialIndices} />
                </div>
              </div>

              <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900">{selectedUsageCard.period === "daily" ? "Rolling 7-day growth" : `${PERIOD_META[selectedUsageCard.period].growthLabel} growth`}</h3>
                  <p className="text-xs text-slate-500">{selectedUsageCard.period === "daily" ? "7-day average of daily active people versus the same average one week earlier" : `Change in active people versus the previous ${PERIOD_META[selectedUsageCard.period].controlLabel.toLowerCase()}`}</p>
                  <div className="mt-2">
                    <GrowthBarChart
                      labels={selectedUsageCard.usage.labels.map((bucket) => formatPeriodBucket(selectedUsageCard.period, bucket))}
                      values={selectedUsageCard.activeGrowth}
                      baseValues={selectedUsageCard.growthBase}
                      lag={selectedUsageCard.growthLag}
                      unitLabel={selectedUsageCard.period === "daily" ? "avg daily active people" : "active people"}
                    />
                  </div>
                </div>
                {hasNewPeopleData ? (
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900">New and returning people</h3>
                    <p className="text-xs text-slate-500">Active people each {PERIOD_META[selectedUsageCard.period].controlLabel.toLowerCase()}, split by whether it was their first-ever visit</p>
                    <div className="mt-2">
                      <StackedBarChart
                        labels={selectedUsageCard.usage.labels.map((bucket) => formatPeriodBucket(selectedUsageCard.period, bucket))}
                        stacks={[
                          { label: "Returning", color: "#2563eb", values: selectedUsageCard.usageRows.map((row, index) => Math.max(0, row.unique_people - (newPeopleValues[index] ?? 0))) },
                          { label: "New", color: "#f59e0b", values: newPeopleValues },
                        ]}
                        partialIndices={usagePartialIndices}
                        unitLabel="active people"
                      />
                    </div>
                  </div>
                ) : null}
                <div className={`min-w-0 ${hasNewPeopleData ? "lg:col-span-2" : ""}`}>
                  <h3 className="text-sm font-semibold text-slate-900">Account growth</h3>
                  <p className="text-xs text-slate-500">Total accounts at the end of each {PERIOD_META[selectedUsageCard.period].controlLabel.toLowerCase()} · {formatCount(selectedUsageCard.usage.totals.newUsers)} new in this range</p>
                  <div className="mt-2">
                    <LineChart labels={selectedUsageCard.usage.labels.map((bucket) => formatPeriodBucket(selectedUsageCard.period, bucket))} series={accountSeries} partialIndices={usagePartialIndices} showLegend={false} />
                  </div>
                </div>
              </div>

              <div className="mt-6">
                <h3 className="text-sm font-semibold text-slate-900">Feature usage</h3>
                <p className="text-xs text-slate-500">Core actions per {PERIOD_META[selectedUsageCard.period].controlLabel.toLowerCase()}, one chart per feature so each keeps its own scale</p>
                {selectedUsageCard.features.series.length > 0 ? (
                  <div className="mt-3 grid gap-x-10 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
                    {selectedUsageCard.features.series.map((row) => (
                      <div key={row.label} className="min-w-0">
                        <div className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: row.color }} />{row.label}</span>
                          <span className="text-xs text-slate-500">{formatCount(row.values.reduce((sum, value) => sum + value, 0))} total</span>
                        </div>
                        <LineChart labels={selectedUsageCard.features.labels.map((bucket) => formatPeriodBucket(selectedUsageCard.period, bucket))} series={[row]} height={110} partialIndices={usagePartialIndices} showLegend={false} />
                      </div>
                    ))}
                  </div>
                ) : <p className="mt-2 text-sm text-slate-500">No core feature activity in the selected range.</p>}
              </div>
              {selectedBucket ? <div className="mt-4 border-t border-slate-200 pt-4"><h3 className="text-sm font-semibold">Contributors for {formatPeriodBucket(selectedPeriod, selectedBucket.bucket_start)}</h3><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{selectedBucketFeatures.slice(0, 6).map((row) => <div key={row.feature} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"><span>{formatLabel(row.feature)}</span><strong>{formatCount(row.actions)}</strong></div>)}</div>{selectedBucketFeatures.length === 0 ? <p className="mt-2 text-sm text-slate-500">No contributing feature events in this bucket.</p> : null}</div> : null}
            </> : null}
          </article>
        </section>

        <section className={`${viewClass("overview", "journeys")} grid gap-6 lg:grid-cols-2 [&>*]:min-w-0`}>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Top Screens</h2>
                <p className="text-sm text-slate-600">Most used screens across the selected range.</p>
              </div>
              <p className="text-xs text-slate-500">{topScreens.length} screens</p>
            </div>

            <div className="mt-4 space-y-3">
              {topScreens.slice(0, 10).map((row) => {
                const width = topScreensMax > 0 ? (row.count / topScreensMax) * 100 : 0;
                return (
                  <div key={row.view} className="rounded-xl border border-slate-100 p-3">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-slate-800">{formatLabel(row.view)}</span>
                      <span className="text-slate-600">
                        {formatCount(row.count)} views · {formatCount(row.unique_people)} users
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                      <div className="h-full rounded-full bg-teal-600" style={{ width: `${row.count > 0 ? Math.max(2, width) : 0}%` }} />
                    </div>
                  </div>
                );
              })}
              {topScreens.length === 0 ? <p className="text-sm text-slate-500">No screen data yet.</p> : null}
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Journey Funnel</h2>
                <p className="text-sm text-slate-600">First-time entrants who opened the app, completed onboarding, and asked a question.</p>
              </div>
              <p className="text-xs text-slate-500">Cohorted by first-ever app open</p>
            </div>

            <div className="mt-4 space-y-3">
              {funnelRows.map((stage) => (
                <div key={stage.stage}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-800">{formatLabel(stage.stage)}</span>
                    <span className="text-slate-600">
                      {formatCount(stage.unique_people)} people · {stage.conversion_from_first_pct}% of openers
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full rounded-full bg-emerald-600" style={{ width: `${stage.conversion_from_first_pct > 0 ? Math.max(2, stage.conversion_from_first_pct) : 0}%` }} />
                  </div>
                </div>
              ))}
              {funnelRows.length === 0 ? <p className="text-sm text-slate-500">No funnel data yet.</p> : null}
              {funnelRows.length > 0 && (funnelRows[0]?.unique_people ?? 0) < MIN_SAMPLE_FOR_INSIGHT ? <p className="text-xs text-slate-500">First-time visitors are only recognised from {FIRST_RUN_TRACKING_SINCE}. Earlier app versions marked every visitor as returning, so journeys before then cannot be rebuilt and this funnel fills in as new people arrive.</p> : null}
            </div>
          </article>
        </section>

        <section className={`${viewClass("engagement")} rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`}>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold">Feature reach</h2>
                <p className="text-sm text-slate-600">How much of the active audience used each core capability.</p>
              </div>
            <p className="text-xs text-slate-500">Unique people; repeat actions shown as context</p>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {payload?.features30d.map((row) => (
              <article key={row.feature} className="rounded-xl border border-slate-100 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-slate-800">{formatLabel(row.feature)}</p>
                  <p className="text-sm text-slate-600">{formatShare(row.unique_people, activePeople)} reach</p>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {formatCount(row.unique_people)} people · {formatCount(row.actions)} actions
                </p>
              </article>
            ))}
            {payload && payload.features30d.length === 0 ? <p className="text-sm text-slate-500">No feature adoption data yet.</p> : null}
          </div>
        </section>

        <section className={`${viewClass("audience", "journeys")} grid gap-6 lg:grid-cols-2 [&>*]:min-w-0`}>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Audience needs</h2>
            <p className="text-sm text-slate-600">Question themes by people reached, with event volume as supporting context.</p>
            <div className="mt-4 space-y-3">
              {topicRows.slice(0, 6).map((row) => (
                <div key={row.topic} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                  <span className="font-medium text-slate-800">{formatLabel(row.topic)}</span>
                  <span className="text-right text-sm text-slate-600">
                    {formatCount(row.unique_people)} people · {formatCount(row.count)} events
                    <span className="block text-xs text-slate-500">{row.helpful_rate === null ? "No helpfulness feedback yet" : `${row.helpful_rate}% helpful${row.feedback_count ? ` (${formatCount(row.feedback_count)} ratings)` : ""}`}</span>
                  </span>
                </div>
              ))}
              {topicRows.length === 0 ? <p className="text-sm text-slate-500">No question-theme data yet.</p> : null}
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Conversion and friction signals</h2>
            <p className="text-sm text-slate-600">Small samples stay visible so directional signals are not mistaken for proof.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs uppercase tracking-wide text-slate-500">Account prompt CTA</p>
                <p className="mt-1 text-xl font-semibold">{authPromptOverview && authPromptOverview.shown_count > 0 ? `${authPromptOverview.cta_rate_pct}%` : "—"}</p>
                <p className="mt-1 text-xs text-slate-500">{formatCount(authPromptOverview?.shown_count ?? 0)} prompt impressions</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs uppercase tracking-wide text-slate-500">Languages observed</p>
                <p className="mt-1 text-xl font-semibold">{formatCount(knownLanguageRows.length)}</p>
                <p className="mt-1 text-xs text-slate-500" title={knownLanguageRows.map((row) => `${formatLanguageName(row.language ?? "")}: ${formatPeople(row.unique_people)}`).join("\n")}>
                  {knownLanguageRows.length > 0 ? `${knownLanguageRows.slice(0, 4).map((row) => formatLanguageName(row.language ?? "")).join(" · ")}${knownLanguageRows.length > 4 ? ` +${knownLanguageRows.length - 4} more` : ""}` : "No data yet"}
                </p>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {frictionRows.slice(0, 4).map((row) => (
                <div key={row.area} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-slate-700">{formatLabel(row.area)}</span>
                  <span className="text-slate-500">{formatCount(row.count)} events · {formatCount(row.unique_people)} people</span>
                </div>
              ))}
            </div>
          </article>
        </section>

        <section className={`${viewClass("audience", "engagement")} grid gap-6 lg:grid-cols-2 [&>*]:min-w-0`}>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">New accounts: 7-day return</h2>
                <p className="text-sm text-slate-600">Accounts that came back 7–13 days after signing up, by signup week. Grey rows have fewer than {MIN_SAMPLE_FOR_INSIGHT} accounts.</p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[26rem] text-left text-sm">
                <thead className="text-slate-500">
                  <tr>
                    <th className="pb-2 pr-3 font-medium">Signed up</th>
                    <th className="pb-2 pr-3 font-medium">Signups</th>
                    <th className="pb-2 pr-3 font-medium">Retained 7d</th>
                    <th className="pb-2 font-medium">Retention</th>
                  </tr>
                </thead>
                <tbody>
                  {weeklyCohorts.map((row) => (
                    <tr key={row.cohort} className={`border-t border-slate-100 ${row.signups < MIN_SAMPLE_FOR_INSIGHT ? "text-slate-400" : ""}`} title={row.signups < MIN_SAMPLE_FOR_INSIGHT ? "Small cohort: treat the rate as a signal, not a conclusion" : undefined}>
                      <td className="py-2 pr-3 whitespace-nowrap">{formatCohortDate(row.cohort, "week")}</td>
                      <td className="py-2 pr-3">{formatCount(row.signups)}</td>
                      <td className="py-2 pr-3">{formatCount(row.retained)}</td>
                      <td className="py-2">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200">
                            <div className="h-full rounded-full bg-violet-600" style={{ width: `${row.retention_pct > 0 ? Math.max(2, Math.min(100, row.retention_pct)) : 0}%` }} />
                          </div>
                          <span>{row.retention_pct}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {weeklyCohorts.length > 1 ? (() => {
                  const total = pooledCohortRetention(weeklyCohorts);
                  return total ? (
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 font-semibold text-slate-900">
                        <td className="py-2 pr-3">All cohorts</td>
                        <td className="py-2 pr-3">{formatCount(total.signups)}</td>
                        <td className="py-2 pr-3">{formatCount(total.retained)}</td>
                        <td className="py-2">{total.rate_pct}%</td>
                      </tr>
                    </tfoot>
                  ) : null;
                })() : null}
              </table>
              {weeklyCohorts.length === 0 ? <p className="mt-2 text-sm text-slate-500">No weekly cohort data yet.</p> : null}
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">New accounts: 30-day return</h2>
                <p className="text-sm text-slate-600">Accounts that came back 30–36 days after signing up, by signup month. Only signups whose window has fully passed are counted.</p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[26rem] text-left text-sm">
                <thead className="text-slate-500">
                  <tr>
                    <th className="pb-2 pr-3 font-medium">Signed up</th>
                    <th className="pb-2 pr-3 font-medium">Signups</th>
                    <th className="pb-2 pr-3 font-medium">Retained 30d</th>
                    <th className="pb-2 font-medium">Retention</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlyCohorts.map((row) => (
                    <tr key={row.cohort} className={`border-t border-slate-100 ${row.signups < MIN_SAMPLE_FOR_INSIGHT ? "text-slate-400" : ""}`} title={row.signups < MIN_SAMPLE_FOR_INSIGHT ? "Small cohort: treat the rate as a signal, not a conclusion" : undefined}>
                      <td className="py-2 pr-3 whitespace-nowrap">{formatCohortDate(row.cohort, "month")}</td>
                      <td className="py-2 pr-3">{formatCount(row.signups)}</td>
                      <td className="py-2 pr-3">{formatCount(row.retained)}</td>
                      <td className="py-2">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200">
                            <div className="h-full rounded-full bg-emerald-600" style={{ width: `${row.retention_pct > 0 ? Math.max(2, Math.min(100, row.retention_pct)) : 0}%` }} />
                          </div>
                          <span>{row.retention_pct}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {monthlyCohorts.length > 1 ? (() => {
                  const total = pooledCohortRetention(monthlyCohorts);
                  return total ? (
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 font-semibold text-slate-900">
                        <td className="py-2 pr-3">All cohorts</td>
                        <td className="py-2 pr-3">{formatCount(total.signups)}</td>
                        <td className="py-2 pr-3">{formatCount(total.retained)}</td>
                        <td className="py-2">{total.rate_pct}%</td>
                      </tr>
                    </tfoot>
                  ) : null;
                })() : null}
              </table>
              {monthlyCohorts.length === 0 ? <p className="mt-2 text-sm text-slate-500">No monthly cohort data yet.</p> : null}
            </div>
          </article>
        </section>
      </div>
    </main>
  );
}
