import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";

/**
 * Records a notification for a loan's new status and schedules delivery to n8n.
 * The key `${loanId}:${status}` makes this idempotent: the same change never queues twice.
 */
export async function queueLoanNotification(ctx: MutationCtx, loan: Doc<"loans">): Promise<void> {
  const idempotencyKey = `notify:${loan._id}:${loan.status}`;
  const existing = await ctx.db
    .query("automationEvents")
    .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey))
    .unique();
  if (existing) return;

  const eventId = await ctx.db.insert("automationEvents", {
    loanId: loan._id,
    kind: "request_notification",
    idempotencyKey,
    status: "pending",
    attempts: 0,
    updatedAt: Date.now(),
  });
  await ctx.scheduler.runAfter(0, internal.automation.deliverLoanEvent, { eventId });
}

/** Moves a loan to a new status and tells the other person about it. */
export async function setLoanStatus(
  ctx: MutationCtx,
  loan: Doc<"loans">,
  status: Doc<"loans">["status"],
  extra: Partial<Pick<Doc<"loans">, "decidedAt" | "returnedAt">> = {},
): Promise<void> {
  await ctx.db.patch(loan._id, { status, ...extra });
  await queueLoanNotification(ctx, { ...loan, status, ...extra });
}

/** Used when a listing is removed: open requests on it can't go ahead. */
export async function cancelOpenRequests(ctx: MutationCtx, toolId: Id<"tools">): Promise<void> {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
  for (const loan of loans) {
    if (loan.status === "pending") await setLoanStatus(ctx, loan, "cancelled");
  }
}
