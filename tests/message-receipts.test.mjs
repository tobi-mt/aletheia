import assert from "node:assert/strict";
import test from "node:test";
import { mergeThreadComments, messageDeliveryState } from "../src/lib/message-receipts.ts";
import { saveCounselMessage } from "../src/lib/counsel-messages.ts";

const comment = { id: "local-id", clientMessageId: "client-123", body: "Hello", createdAt: "2026-01-01T00:00:00.000Z", acceptanceId: null, mine: true };
test("receipt states distinguish persistence from delivery, reading and uncertainty", () => {
  assert.equal(messageDeliveryState({ ...comment, localStatus: "sending" }), "sending");
  assert.equal(messageDeliveryState(comment), "sent");
  assert.equal(messageDeliveryState({ ...comment, localStatus: "failed" }), "failed");
  assert.equal(messageDeliveryState({ ...comment, deliveredAt: comment.createdAt }), "delivered");
  assert.equal(messageDeliveryState({ ...comment, readAt: comment.createdAt, localStatus: "failed" }), "read");
});
test("poll and send races reconcile one optimistic message without regressing receipts", () => {
  const delivered = { ...comment, id: "server-id", deliveredAt: comment.createdAt };
  const polled = mergeThreadComments([{ ...comment, localStatus: "sending" }], [delivered]);
  const confirmed = mergeThreadComments(polled, [{ ...comment, id: "server-id" }]);
  assert.equal(confirmed.length, 1);
  assert.equal(confirmed[0].localStatus, undefined);
  assert.equal(messageDeliveryState(confirmed[0]), "delivered");
  assert.equal(mergeThreadComments(confirmed, [{ ...comment, id: "other-sender", mine: false }]).length, 2);
});
test("concurrent duplicate sends return the winner and idempotency is isolated by sender and decision", async () => {
  let queries = 0;
  const paramsSeen = [];
  const row = { id: "persisted", body: "Hello", created_at: comment.createdAt, acceptance_id: null };
  const result = await saveCounselMessage({
    one: async (sql, ...params) => { paramsSeen.push(params); return ++queries === 1 ? null : row; },
    run: async () => { throw Object.assign(new Error("Duplicate"), { code: "23505" }); },
  }, { id: "new", contactId: "contact", decisionId: "decision", senderUserId: "sender", body: "Hello", acceptanceId: null, clientMessageId: "client-123", createdAt: comment.createdAt });
  assert.equal(result.duplicate, true);
  assert.equal(result.comment.id, "persisted");
  assert.deepEqual(paramsSeen, [["contact", "decision", "sender", "client-123"], ["contact", "decision", "sender", "client-123"]]);
});
