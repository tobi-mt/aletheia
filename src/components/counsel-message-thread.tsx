"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CheckCheck, CircleAlert, Clock3 } from "lucide-react";
import type { ThemeColors } from "@/components/surfaces/surface-contracts";
import { mergeThreadComments, messageDeliveryState, type ThreadComment } from "@/lib/message-receipts";

export function CounselMessageThread({
  contactId, decisionId, initialComments, owner, name, theme, ts, language,
  onSend, canSend = true, focusComposer = false,
}: {
  contactId: string;
  decisionId: string;
  initialComments: ThreadComment[];
  owner: boolean;
  name: string;
  theme: ThemeColors;
  ts: (key: string, fallback?: string) => string;
  language: string;
  onSend: (body: string, clientMessageId: string) => Promise<ThreadComment | void> | ThreadComment | void;
  canSend?: boolean;
  focusComposer?: boolean;
}) {
  const [comments, setComments] = useState<ThreadComment[]>(() =>
    initialComments.map((comment) => ({ ...comment, mine: comment.mine ?? (owner ? !comment.acceptanceId : Boolean(comment.acceptanceId)) }))
  );
  const [draft, setDraft] = useState("");
  const [syncFailed, setSyncFailed] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const inFlight = useRef(new Set<string>());
  const formatter = new Intl.DateTimeFormat(language, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  useEffect(() => {
    if (focusComposer) textarea.current?.focus({ preventScroll: true });
  }, [focusComposer]);

  useEffect(() => {
    let active = true;
    let fetching = false;
    const controller = new AbortController();
    async function refresh() {
      if (!active || fetching || document.visibilityState !== "visible") return;
      fetching = true;
      try {
        const response = await fetch("/api/counsel/thread", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contactId, decisionId, markRead: true }),
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Thread refresh failed (${response.status})`);
        const data = await response.json() as { comments?: ThreadComment[] };
        const fetchedComments = data.comments;
        if (!Array.isArray(fetchedComments)) throw new Error("Invalid thread response");
        if (active) {
          setComments((current) => mergeThreadComments(current, fetchedComments));
          setSyncFailed(false);
        }
      } catch (error) {
        if (active) {
          console.warn("Could not refresh counsel conversation", error);
          setSyncFailed(true);
        }
      } finally {
        fetching = false;
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 4_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [contactId, decisionId]);

  async function send(comment: ThreadComment) {
    const clientMessageId = comment.clientMessageId;
    if (!clientMessageId || inFlight.current.has(clientMessageId)) return;
    inFlight.current.add(clientMessageId);
    setComments((current) => mergeThreadComments(current, [{ ...comment, localStatus: "sending" }]));
    try {
      const saved = await onSend(comment.body, clientMessageId);
      if (!saved) throw new Error("Message was not confirmed");
      setComments((current) => mergeThreadComments(current, [{ ...saved, clientMessageId, mine: true }]));
    } catch (error) {
      console.warn("Could not send counsel message", error);
      setComments((current) => current.map((item) =>
        item.clientMessageId === clientMessageId && item.localStatus ? { ...item, localStatus: "failed" } : item
      ));
    } finally {
      inFlight.current.delete(clientMessageId);
    }
  }

  return (
    <div className="mt-3 space-y-3">
      {syncFailed ? <p role="status" className="text-sm" style={{ color: theme.textSecondary }}>{ts("messageReceipts.syncFailed")}</p> : null}
      <div className="space-y-2.5" aria-live="polite" aria-relevant="additions">
        {comments.length ? comments.map((comment) => {
          const mine = comment.mine === true;
          const state = messageDeliveryState(comment);
          const Icon = state === "sending" ? Clock3 : state === "failed" ? CircleAlert : state === "sent" ? Check : CheckCheck;
          return (
            <div key={comment.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className="max-w-[92%] rounded-[1.15rem] border px-4 py-3" style={{
                borderColor: mine ? theme.primary : theme.borderLight,
                backgroundColor: mine ? theme.primary : theme.bgCardElevated,
                color: mine ? theme.textOnPrimary : theme.textPrimary,
              }}>
                <p className="whitespace-pre-wrap break-words text-sm leading-6">{comment.body}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span>{mine ? ts("labels.me", "You") : name} · {formatter.format(new Date(comment.createdAt))}</span>
                  {mine ? <span className="inline-flex items-center gap-1" aria-label={ts(`messageReceipts.${state}`)}>
                    <Icon size={15} aria-hidden="true" />
                    <span>{ts(`messageReceipts.${state}`)}</span>
                  </span> : null}
                  {mine && state === "failed" ? (
                    <button type="button" onClick={() => void send(comment)} className="min-h-9 rounded-full border px-3 font-semibold">{ts("messageReceipts.retry")}</button>
                  ) : null}
                </div>
              </div>
            </div>
          );
        }) : <p className="text-sm" style={{ color: theme.textSecondary }}>{ts("messageReceipts.empty")}</p>}
      </div>
      {canSend ? <form className="grid gap-2" onSubmit={(event) => {
        event.preventDefault();
        const body = draft.trim();
        if (!body) return;
        const id = crypto.randomUUID();
        setDraft("");
        void send({ id, clientMessageId: id, body, createdAt: new Date().toISOString(), acceptanceId: null, mine: true, localStatus: "sending" });
      }}>
        <label className="sr-only" htmlFor={`counsel-message-${contactId}-${decisionId}`}>{ts("labels.sendPrivateComment")}</label>
        <textarea id={`counsel-message-${contactId}-${decisionId}`} ref={textarea} value={draft} maxLength={1200} onChange={(event) => setDraft(event.target.value)} className="min-h-24 resize-none rounded-[1rem] border px-3 py-2 text-sm leading-6 outline-none" style={{ borderColor: theme.borderMedium, backgroundColor: theme.bgInput, color: theme.textPrimary }} placeholder={ts("placeholders.counselPlaceholder")} />
        <button type="submit" disabled={!draft.trim()} className="h-11 rounded-full px-4 text-sm font-semibold disabled:opacity-60" style={{ backgroundColor: theme.primary, color: theme.textOnPrimary }}>{ts("labels.sendPrivateComment")}</button>
      </form> : null}
    </div>
  );
}
