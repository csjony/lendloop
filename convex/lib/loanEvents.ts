import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";

type Status = Doc<"loans">["status"];

/** Who hears about each status. */
const RECIPIENT: Record<Status, "owner" | "borrower"> = {
  pending: "owner", // a neighbour asked to borrow your tool
  cancelled: "owner", // they withdrew the request
  approved: "borrower",
  declined: "borrower",
  returned: "borrower", // receipt that the owner got the tool back
};

/**
 * Records a notification for a loan's new status and schedules delivery to n8n.
 * The key `${loanId}:${status}` makes this idempotent: the same change never queues twice.
 */
export async function queueLoanNotification(
  ctx: MutationCtx,
  loan: Doc<"loans">,
  recipient: "owner" | "borrower" = RECIPIENT[loan.status],
): Promise<void> {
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
    loanStatus: loan.status,
    recipient,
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
  status: Status,
  extra: Partial<Pick<Doc<"loans">, "decidedAt" | "returnedAt">> = {},
  recipient?: "owner" | "borrower",
): Promise<void> {
  await ctx.db.patch(loan._id, { status, ...extra });
  await queueLoanNotification(ctx, { ...loan, status, ...extra }, recipient);
}

/** Used when a listing is removed: open requests on it can't go ahead, and whoever asked is told. */
export async function cancelOpenRequests(ctx: MutationCtx, toolId: Id<"tools">): Promise<void> {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
  for (const loan of loans) {
    if (loan.status === "pending") await setLoanStatus(ctx, loan, "cancelled", {}, "borrower");
  }
}
