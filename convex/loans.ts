import { ConvexError, v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireUser } from "./lib/auth";
import { assertIsoDate, heldUntil, rangesOverlap, today } from "./lib/dates";
import { queueLoanNotification, setLoanStatus } from "./lib/loanEvents";

const MAX_LOAN_DAYS = 30;
/** Requests one person can have waiting, so nobody fills the neighbourhood's inboxes. */
const MAX_WAITING = 20;

/** Throws if an approved loan on this tool covers any of these days, or is late coming back. */
async function assertNoClash(
  ctx: QueryCtx,
  toolId: Id<"tools">,
  startDate: string,
  endDate: string,
  ignore?: Id<"loans">,
) {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
  const clash = loans.find(
    (l) =>
      l._id !== ignore &&
      l.status === "approved" &&
      rangesOverlap(startDate, endDate, l.startDate, heldUntil(l.endDate)),
  );
  if (clash && clash.endDate < today()) throw new ConvexError("This tool is late coming back. Ask for a later day.");
  if (clash) throw new ConvexError("Someone already has this tool on some of those days.");
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removedAt !== undefined) throw new ConvexError("That listing doesn't exist.");
    if (tool.ownerId === me._id) throw new ConvexError("You can't borrow your own tool.");

    assertIsoDate(startDate, "Start date");
    assertIsoDate(endDate, "End date");
    if (startDate < today()) throw new ConvexError("The start date can't be in the past.");
    if (endDate < startDate) throw new ConvexError("The end date must be on or after the start date.");
    const days = (Date.parse(endDate) - Date.parse(startDate)) / 86_400_000 + 1;
    if (days > MAX_LOAN_DAYS) throw new ConvexError(`Loans can last up to ${MAX_LOAN_DAYS} days.`);
    await assertNoClash(ctx, toolId, startDate, endDate);

    const waiting = await ctx.db
      .query("loans")
      .withIndex("by_borrower_status", (q) => q.eq("borrowerId", me._id).eq("status", "pending"))
      .take(MAX_WAITING);
    if (waiting.some((l) => l.toolId === toolId && rangesOverlap(startDate, endDate, l.startDate, l.endDate))) {
      throw new ConvexError("You've already asked for this tool on some of those days.");
    }
    if (waiting.length >= MAX_WAITING) {
      throw new ConvexError(`You have ${MAX_WAITING} requests waiting. Withdraw one first.`);
    }

    const loanId = await ctx.db.insert("loans", {
      toolId,
      ownerId: tool.ownerId,
      borrowerId: me._id,
      startDate,
      endDate,
      status: "pending",
    });
    await queueLoanNotification(ctx, (await ctx.db.get(loanId))!);
    return loanId;
  },
});

/** Loads a loan and checks the caller's part in it. Admins pass every check. */
async function loadLoanFor(ctx: QueryCtx, loanId: Id<"loans">, as: "owner" | "borrower") {
  const me = await requireUser(ctx);
  const loan = await ctx.db.get(loanId);
  if (!loan) throw new ConvexError("That request doesn't exist.");
  const allowed = me.role === "admin" || (as === "owner" ? loan.ownerId : loan.borrowerId) === me._id;
  if (!allowed) throw new ConvexError("This request isn't yours to change.");
  return loan;
}

function expectStatus(loan: Doc<"loans">, status: Doc<"loans">["status"]) {
  if (loan.status !== status) throw new ConvexError(`This request is already ${loan.status}.`);
}

export const approve = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await loadLoanFor(ctx, loanId, "owner");
    expectStatus(loan, "pending");
    await assertNoClash(ctx, loan.toolId, loan.startDate, loan.endDate, loan._id);
    await setLoanStatus(ctx, loan, "approved", { decidedAt: Date.now() });
  },
});

export const decline = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await loadLoanFor(ctx, loanId, "owner");
    expectStatus(loan, "pending");
    await setLoanStatus(ctx, loan, "declined", { decidedAt: Date.now() });
  },
});

/** The borrower can withdraw a request the owner hasn't answered yet. */
export const cancel = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await loadLoanFor(ctx, loanId, "borrower");
    expectStatus(loan, "pending");
    await setLoanStatus(ctx, loan, "cancelled");
  },
});

/** The owner confirms the tool came back. */
export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await loadLoanFor(ctx, loanId, "owner");
    expectStatus(loan, "approved");
    await setLoanStatus(ctx, loan, "returned", { returnedAt: Date.now() });
  },
});

/** Adds the names and automation history the UI shows next to each loan. */
export async function describeLoan(ctx: QueryCtx, loan: Doc<"loans">) {
  const [tool, owner, borrower, events] = await Promise.all([
    ctx.db.get(loan.toolId),
    ctx.db.get(loan.ownerId),
    ctx.db.get(loan.borrowerId),
    ctx.db
      .query("automationEvents")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .collect(),
  ]);
  return {
    _id: loan._id,
    toolName: tool?.name ?? "Removed tool",
    ownerFirstName: owner?.firstName ?? "Unknown",
    borrowerFirstName: borrower?.firstName ?? "Unknown",
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    overdue: loan.status === "approved" && loan.endDate < today(),
    activity: events
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((e) => ({ kind: e.kind, status: e.status, at: e.updatedAt })),
  };
}

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", me._id))
      .order("desc")
      .collect();
    return await Promise.all(loans.map((l) => describeLoan(ctx, l)));
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", me._id))
      .order("desc")
      .collect();
    return await Promise.all(loans.map((l) => describeLoan(ctx, l)));
  },
});
