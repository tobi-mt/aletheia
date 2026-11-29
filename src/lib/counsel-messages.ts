import type { one } from "@/lib/db";

// Pure helpers for counsel thread messages. Database access is injected so the
// comment routes stay testable without a live Postgres connection.

const CLIENT_MESSAGE_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const UNIQUE_VIOLATION = "23505";

export type CounselMessageRow = {
  id: string;
  body: string;
  created_at: string | Date;
  acceptance_id: string | null;
  client_message_id?: string | null;
  sender_user_id?: string | null;
  delivered_at?: string | Date | null;
  read_at?: string | Date | null;
};

export type CounselMessagePayload = {
  id: string;
  body: string;
  createdAt: string;
  acceptanceId: string | null;
  clientMessageId: string | null;
  deliveredAt: string | null;
  readAt: string | null;
};

type QueryOne = typeof one;
type QueryRun = (sql: string, ...params: unknown[]) => Promise<unknown>;

export type DeferTask = (task: () => Promise<unknown>) => void;

export function normalizeClientMessageId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return CLIENT_MESSAGE_ID_PATTERN.test(trimmed) ? trimmed : null;
}

function toIso(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return value;
}

export function serializeCounselMessage(row: CounselMessageRow): CounselMessagePayload {
  return {
    id: row.id,
    body: row.body,
    createdAt: toIso(row.created_at) ?? "",
    acceptanceId: row.acceptance_id,
    clientMessageId: row.client_message_id ?? null,
    deliveredAt: toIso(row.delivered_at),
    readAt: toIso(row.read_at),
  };
}

/**
 * SQL predicate (for a `counsel_comments` row aliased by `alias`) that matches
 * messages the viewer received rather than sent. Rows written before
 * sender_user_id existed fall back to the acceptance_id convention: owner
 * messages have no acceptance, counselor messages do.
 */
export function incomingMessagePredicate(alias: string, viewerRole: "owner" | "recipient") {
  const prefix = alias ? `${alias}.` : "";
  const legacyIncoming = viewerRole === "owner" ? "IS NOT NULL" : "IS NULL";
  return `((${prefix}sender_user_id IS NOT NULL AND ${prefix}sender_user_id <> ?) OR (${prefix}sender_user_id IS NULL AND ${prefix}acceptance_id ${legacyIncoming}))`;
}

function isUniqueViolation(error: unknown) {
  return Boolean(error && typeof error === "object" && (error as { code?: unknown }).code === UNIQUE_VIOLATION);
}

const MESSAGE_COLUMNS = "id, body, created_at, acceptance_id, client_message_id, delivered_at, read_at";

async function findByClientMessageId(one: QueryOne, contactId: string, decisionId: string, senderUserId: string, clientMessageId: string) {
  return one<CounselMessageRow>(
    `SELECT ${MESSAGE_COLUMNS}
     FROM counsel_comments
     WHERE contact_id = ? AND decision_id = ? AND sender_user_id = ? AND client_message_id = ?`,
    contactId,
    decisionId,
    senderUserId,
    clientMessageId
  );
}

/**
 * Inserts a thread message. When the client supplies a clientMessageId, retries
 * of the same send return the original row instead of creating a duplicate, and
 * `duplicate` tells the caller to skip notifications.
 */
export async function saveCounselMessage(
  db: { one: QueryOne; run: QueryRun },
  input: {
    id: string;
    contactId: string;
    decisionId: string;
    body: string;
    acceptanceId: string | null;
    senderUserId: string;
    clientMessageId: string | null;
    createdAt: string;
  }
): Promise<{ comment: CounselMessagePayload; duplicate: boolean }> {
  if (input.clientMessageId) {
    const existing = await findByClientMessageId(db.one, input.contactId, input.decisionId, input.senderUserId, input.clientMessageId);
    if (existing) {
      return { comment: serializeCounselMessage(existing), duplicate: true };
    }
  }

  try {
    await db.run(
      "INSERT INTO counsel_comments (id, contact_id, decision_id, body, acceptance_id, created_at, client_message_id, sender_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      input.id,
      input.contactId,
      input.decisionId,
      input.body,
      input.acceptanceId,
      input.createdAt,
      input.clientMessageId,
      input.senderUserId
    );
  } catch (error) {
    // Two concurrent retries of the same send: the loser returns the winner's row.
    if (input.clientMessageId && isUniqueViolation(error)) {
      const existing = await findByClientMessageId(db.one, input.contactId, input.decisionId, input.senderUserId, input.clientMessageId);
      if (existing) {
        return { comment: serializeCounselMessage(existing), duplicate: true };
      }
    }
    throw error;
  }

  return {
    comment: {
      id: input.id,
      body: input.body,
      createdAt: input.createdAt,
      acceptanceId: input.acceptanceId,
      clientMessageId: input.clientMessageId,
      deliveredAt: null,
      readAt: null,
    },
    duplicate: false,
  };
}

/**
 * Runs side effects (push fan-out) after the response when a scheduler is
 * provided, so the sender sees their message confirmed immediately. Without a
 * scheduler the task runs inline, which keeps unit tests deterministic.
 */
export async function runAfterResponse(defer: DeferTask | undefined, task: () => Promise<unknown>) {
  const guarded = () => task().catch((error) => {
    console.warn("Could not send counsel message notifications", error);
  });
  if (defer) {
    defer(guarded);
    return;
  }
  await guarded();
}
