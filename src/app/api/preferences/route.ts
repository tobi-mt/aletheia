import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { one, run } from "@/lib/db";
import { defaultPreferences, normalizePreferences, type UserPreferences } from "@/lib/localization";
import { readJsonBody } from "@/lib/request";

type PreferenceRow = {
  language: string;
  region: string;
  bible_translation: string;
  voice_enabled: boolean;
  third_party_ai_consent: boolean;
  counsel_notifications_enabled: boolean;
  formation_notifications_enabled: boolean;
  personalization: unknown;
};

function mapRow(row: PreferenceRow | undefined): UserPreferences {
  if (!row) {
    return defaultPreferences;
  }

  return normalizePreferences({
    language: row.language as UserPreferences["language"],
    region: row.region as UserPreferences["region"],
    bibleTranslation: row.bible_translation as UserPreferences["bibleTranslation"],
    voiceEnabled: row.voice_enabled,
    thirdPartyAiConsent: row.third_party_ai_consent,
    counselNotificationsEnabled: row.counsel_notifications_enabled,
    formationNotificationsEnabled: row.formation_notifications_enabled,
  });
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ preferences: defaultPreferences, persisted: false });
  }

  const row = await one<PreferenceRow>(
    `SELECT language, region, bible_translation, voice_enabled, third_party_ai_consent,
            counsel_notifications_enabled, formation_notifications_enabled, personalization
     FROM user_preferences
     WHERE user_id = ?`,
    user.id
  );

  return NextResponse.json({ preferences: mapRow(row), personalization: row?.personalization ?? {}, persisted: Boolean(row) });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ persisted: false });
  const parsed = await readJsonBody<{ personalization?: unknown }>(request, { maxBytes: 4_000, emptyBody: {} });
  if (!parsed.ok) return parsed.response;
  const input = parsed.data.personalization && typeof parsed.data.personalization === "object" ? parsed.data.personalization as Record<string, unknown> : {};
  const allowedThemes = ["classic", "dark", "black", "warm", "ocean", "forest", "sunset", "system"];
  // Only keys the client sent are written; the JSONB merge keeps the others intact.
  const personalization: Record<string, unknown> = {};
  if ("theme" in input) personalization.theme = typeof input.theme === "string" && allowedThemes.includes(input.theme) ? input.theme : "system";
  if ("selectedVoice" in input) personalization.selectedVoice = typeof input.selectedVoice === "string" ? input.selectedVoice.slice(0, 300) : null;
  if ("focusIntentions" in input) personalization.focusIntentions = Array.isArray(input.focusIntentions) ? input.focusIntentions.filter((value): value is string => typeof value === "string").slice(0, 3) : [];
  if (typeof input.biometricLockUsed === "boolean") personalization.biometricLockUsed = input.biometricLockUsed;
  if (Object.keys(personalization).length === 0) return NextResponse.json({ personalization, persisted: false });
  const now = new Date().toISOString();
  await run(`INSERT INTO user_preferences (user_id, language, region, bible_translation, voice_enabled, third_party_ai_consent, counsel_notifications_enabled, formation_notifications_enabled, personalization, created_at, updated_at) VALUES (?, 'en', 'global', 'WEB', TRUE, FALSE, TRUE, TRUE, ?::jsonb, ?, ?) ON CONFLICT (user_id) DO UPDATE SET personalization = COALESCE(user_preferences.personalization, '{}'::jsonb) || EXCLUDED.personalization, updated_at = EXCLUDED.updated_at`, user.id, JSON.stringify(personalization), now, now);
  return NextResponse.json({ personalization, persisted: true });
}

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  const parsedBody = await readJsonBody<Partial<UserPreferences>>(request, { maxBytes: 4_000, emptyBody: {} });
  if (!parsedBody.ok) {
    return parsedBody.response;
  }
  const body = parsedBody.data;
  const preferences = normalizePreferences(body);

  if (!user) {
    return NextResponse.json({ preferences, persisted: false });
  }

  const now = new Date().toISOString();
  await run(
    `INSERT INTO user_preferences (
      user_id, language, region, bible_translation, voice_enabled, third_party_ai_consent,
      counsel_notifications_enabled, formation_notifications_enabled,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id)
    DO UPDATE SET
      language = EXCLUDED.language,
      region = EXCLUDED.region,
      bible_translation = EXCLUDED.bible_translation,
      voice_enabled = EXCLUDED.voice_enabled,
      third_party_ai_consent = EXCLUDED.third_party_ai_consent,
      third_party_ai_consent_updated_at = CASE
        WHEN user_preferences.third_party_ai_consent IS DISTINCT FROM EXCLUDED.third_party_ai_consent THEN EXCLUDED.updated_at
        ELSE user_preferences.third_party_ai_consent_updated_at
      END,
      counsel_notifications_enabled = EXCLUDED.counsel_notifications_enabled,
      formation_notifications_enabled = EXCLUDED.formation_notifications_enabled,
      updated_at = EXCLUDED.updated_at`,
    user.id,
    preferences.language,
    preferences.region,
    preferences.bibleTranslation,
    preferences.voiceEnabled,
    preferences.thirdPartyAiConsent,
    preferences.counselNotificationsEnabled,
    preferences.formationNotificationsEnabled,
    now,
    now
  );

  return NextResponse.json({ preferences, persisted: true });
}
