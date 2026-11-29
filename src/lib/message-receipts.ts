export type ThreadComment = {
  id: string;
  body: string;
  createdAt: string;
  acceptanceId: string | null;
  clientMessageId?: string | null;
  deliveredAt?: string | null;
  readAt?: string | null;
  mine?: boolean;
  localStatus?: "sending" | "failed";
};

export function messageDeliveryState(comment: ThreadComment) {
  if (comment.readAt) return "read";
  if (comment.deliveredAt) return "delivered";
  if (comment.localStatus) return comment.localStatus;
  return "sent";
}

export function mergeThreadComments(current: ThreadComment[], incoming: ThreadComment[]): ThreadComment[] {
  const result = [...current];
  for (const comment of incoming) {
    const index = result.findIndex((existing) =>
      existing.id === comment.id ||
      (Boolean(comment.clientMessageId) && existing.clientMessageId === comment.clientMessageId && existing.mine === comment.mine)
    );
    if (index < 0) result.push(comment);
    else {
      const previous = result[index];
      result[index] = {
        ...previous,
        ...comment,
        deliveredAt: comment.deliveredAt ?? previous.deliveredAt,
        readAt: comment.readAt ?? previous.readAt,
        localStatus: comment.localStatus,
      };
    }
  }
  return result.sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));
}
