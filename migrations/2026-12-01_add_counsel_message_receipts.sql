-- Counsel thread messages gain idempotent client ids and WhatsApp-style receipts.
-- delivered_at: the recipient's device fetched the message.
-- read_at: the recipient opened the thread.
-- All changes are additive and safe to apply repeatedly. On a fresh database the
-- table is created later by the application schema, so the block is a no-op.
DO $$
BEGIN
  IF to_regclass('public.counsel_comments') IS NOT NULL THEN
    ALTER TABLE counsel_comments ADD COLUMN IF NOT EXISTS acceptance_id TEXT;
    ALTER TABLE counsel_comments ADD COLUMN IF NOT EXISTS client_message_id TEXT;
    ALTER TABLE counsel_comments ADD COLUMN IF NOT EXISTS sender_user_id TEXT;
    ALTER TABLE counsel_comments ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;
    ALTER TABLE counsel_comments ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;
    CREATE UNIQUE INDEX IF NOT EXISTS counsel_comments_client_message_idx
      ON counsel_comments (contact_id, decision_id, sender_user_id, client_message_id)
      WHERE client_message_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS counsel_comments_thread_idx
      ON counsel_comments (contact_id, decision_id, created_at);
  END IF;
END
$$;
