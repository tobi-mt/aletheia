import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError } from "@/lib/api-errors";
import { ensureCounselInviteAcceptanceSchema } from "@/lib/counsel-invites";
import { incomingMessagePredicate, serializeCounselMessage, type CounselMessageRow } from "@/lib/counsel-messages";
import { many, one, run } from "@/lib/db";

type ContactOwnerRow = { id: string; user_id: string; invite_status: string; can_view_summaries: boolean };
type AcceptanceRow = { id: string };
type SharedRow = { id: string };
type ThreadRow = CounselMessageRow & { sender_user_id: string | null };

export type CounselThreadRouteDeps = {
  getCurrentUser: typeof getCurrentUser;
  ensureCounselInviteAcceptanceSchema: typeof ensureCounselInviteAcceptanceSchema;
  one: typeof one;
  many: typeof many;
  run: typeof run;
  now: () => Date;
};

export const counselThreadRouteDeps: CounselThreadRouteDeps = {
  getCurrentUser,
  ensureCounselInviteAcceptanceSchema,
  one,
  many,
  run,
  now: () => new Date(),
};

/**
 * Returns one counsel conversation (a contact + decision pair) with
 * WhatsApp-style receipts, and records that the viewer's device received the
 * incoming messages (delivered) and, when the thread is on screen, read them.
 */
export async function postCounselThread(request: Request, deps: CounselThreadRouteDeps = counselThreadRouteDeps) {
  const user = await deps.getCurrentUser();
  if (!user) {
    return apiError(401, "sign_in_required", "Sign in to view this conversation.");
  }

  const body = (await request.json().catch(() => ({}))) as { contactId?: unknown; decisionId?: unknown; markRead?: unknown };
  const contactId = typeof body.contactId === "string" ? body.contactId.trim() : "";
  const decisionId = typeof body.decisionId === "string" ? body.decisionId.trim() : "";
  if (!contactId || !decisionId) {
    return apiError(400, "invalid_input", "A conversation is required.");
  }

  await deps.ensureCounselInviteAcceptanceSchema();

  const contact = await deps.one<ContactOwnerRow>("SELECT id, user_id, invite_status, can_view_summaries FROM counsel_contacts WHERE id = ?", contactId);
  if (!contact) {
    return apiError(404, "not_found", "Conversation not found.");
  }

  let role: "owner" | "recipient";
  if (contact.user_id === user.id) {
    role = "owner";
  } else {
    if (contact.invite_status !== "accepted" || !contact.can_view_summaries) {
      return apiError(404, "not_found", "Conversation not found.");
    }
    const acceptance = await deps.one<AcceptanceRow>(
      "SELECT id FROM counsel_invite_acceptances WHERE contact_id = ? AND recipient_user_id = ?",
      contactId,
      user.id
    );
    if (!acceptance) {
      return apiError(404, "not_found", "Conversation not found.");
    }
    role = "recipient";
  }

  const shared = await deps.one<SharedRow>(
    "SELECT id FROM counsel_shared_decisions WHERE contact_id = ? AND decision_id = ?",
    contactId,
    decisionId
  );
  if (!shared) {
    return apiError(404, "not_found", "Conversation not found.");
  }

  const rows = await deps.many<ThreadRow>(
    `SELECT id, body, created_at, acceptance_id, client_message_id, sender_user_id, delivered_at, read_at
     FROM counsel_comments
     WHERE contact_id = ? AND decision_id = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 200`,
    contactId,
    decisionId
  );
  const now = deps.now().toISOString();
  const incoming = incomingMessagePredicate("", role);
  const ids = rows.map((row) => row.id);
  const receiptScope = ids.length ? ` AND id IN (${ids.map(() => "?").join(",")})` : " AND FALSE";
  if (body.markRead === true) {
    await deps.run(
      `UPDATE counsel_comments
       SET delivered_at = COALESCE(delivered_at, ?), read_at = ?
       WHERE contact_id = ? AND decision_id = ? AND read_at IS NULL AND ${incoming}${receiptScope}`,
      now,
      now,
      contactId,
      decisionId,
      user.id,
      ...ids
    );
  } else {
    await deps.run(
      `UPDATE counsel_comments
       SET delivered_at = ?
       WHERE contact_id = ? AND decision_id = ? AND delivered_at IS NULL AND ${incoming}${receiptScope}`,
      now,
      contactId,
      decisionId,
      user.id,
      ...ids
    );
  }

  return NextResponse.json(
    {
      comments: rows.reverse().map((row) => {
        const mine = row.sender_user_id
          ? row.sender_user_id === user.id
          : role === "owner"
            ? row.acceptance_id === null
            : row.acceptance_id !== null;
        return {
          ...serializeCounselMessage({
            ...row,
            delivered_at: !mine ? row.delivered_at ?? now : row.delivered_at,
            read_at: !mine && body.markRead === true ? row.read_at ?? now : row.read_at,
          }),
          mine,
        };
      }),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  return postCounselThread(request);
}
