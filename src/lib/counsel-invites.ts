import { createHash, randomBytes } from "node:crypto";
import { run } from "@/lib/db";

export function createCounselInviteToken() {
  return randomBytes(32).toString("base64url");
}

export function hashCounselInviteToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

let counselSchemaReady: Promise<void> | null = null;

// DDL (especially ALTER TABLE) takes exclusive locks, so run it once per server
// instance instead of on every counsel request. A failure resets the memo so the
// next request retries.
export function ensureCounselInviteAcceptanceSchema() {
  if (!counselSchemaReady) {
    counselSchemaReady = applyCounselInviteAcceptanceSchema().catch((error) => {
      counselSchemaReady = null;
      throw error;
    });
  }
  return counselSchemaReady;
}

async function applyCounselInviteAcceptanceSchema() {
  await run(`
    CREATE TABLE IF NOT EXISTS counsel_invite_acceptances (
      id TEXT PRIMARY KEY,
      invite_token_hash TEXT NOT NULL UNIQUE,
      contact_id TEXT NOT NULL REFERENCES counsel_contacts(id) ON DELETE CASCADE,
      recipient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      accepted_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL,
      UNIQUE(contact_id, recipient_user_id)
    );

    ALTER TABLE counsel_invite_acceptances ADD COLUMN IF NOT EXISTS invite_token_hash TEXT UNIQUE;
    ALTER TABLE counsel_invite_acceptances ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ;
    ALTER TABLE counsel_invite_acceptances ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;
    CREATE INDEX IF NOT EXISTS counsel_invite_acceptances_recipient_idx ON counsel_invite_acceptances(recipient_user_id, accepted_at DESC);
    ALTER TABLE counsel_comments ADD COLUMN IF NOT EXISTS acceptance_id TEXT;
    CREATE INDEX IF NOT EXISTS counsel_comments_acceptance_idx ON counsel_comments(acceptance_id, created_at DESC);
    ALTER TABLE counsel_comments ADD COLUMN IF NOT EXISTS client_message_id TEXT;
    ALTER TABLE counsel_comments ADD COLUMN IF NOT EXISTS sender_user_id TEXT;
    ALTER TABLE counsel_comments ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;
    ALTER TABLE counsel_comments ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;
    CREATE UNIQUE INDEX IF NOT EXISTS counsel_comments_client_message_idx ON counsel_comments(contact_id, decision_id, sender_user_id, client_message_id) WHERE client_message_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS counsel_comments_thread_idx ON counsel_comments(contact_id, decision_id, created_at);
  `);
}
