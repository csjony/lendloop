import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { daysBetween, today } from "./lib/dates";
import { sign } from "./lib/signing";

const MAX_ATTEMPTS = 5;
const REQUEST_TIMEOUT_MS = 10_000;

/** Who hears about each status, and why. */
const RECIPIENT: Record<string, "owner" | "borrower"> = {
  pending: "owner", // a neighbour asked to borrow your tool
  cancelled: "owner", // they withdrew the request (or the listing was removed)
  approved: "borrower",
  declined: "borrower",
  returned: "borrower", // receipt that the owner got the tool back
};

/**
 * Builds the webhook payload. Data minimisation: the recipient's first name and email,
 * the tool name and the dates. No addresses, no phone numbers, nothing about the other person
 * beyond their first name.
 */
export const loanEventPayload = internalQuery({
  args: { eventId: v.id("automationEvents") },
  handler: async (ctx, { eventId }) => {
    const event = await ctx.db.get(eventId);
    if (!event) return null;
    const loan = await ctx.db.get(event.loanId);
    if (!loan) return null;
    const tool = await ctx.db.get(loan.toolId);
    const recipientRole = RECIPIENT[loan.status];
    const recipient = await ctx.db.get(recipientRole === "owner" ? loan.ownerId : loan.borrowerId);
    const otherParty = await ctx.db.get(recipientRole === "owner" ? loan.borrowerId : loan.ownerId);
    return {
      eventId: event.idempotencyKey,
      type: "loan.status_changed",
      loanId: loan._id,
      status: loan.status,
      toolName: tool?.name ?? "a tool",
      startDate: loan.startDate,
      endDate: loan.endDate,
      recipient: { role: recipientRole, firstName: recipient?.firstName, email: recipient?.email },
      otherPartyFirstName: otherParty?.firstName,
      occurredAt: new Date(event.updatedAt).toISOString(),
    };
  },
});

/** Sends one notification to n8n. Retries are scheduled by recordDelivery. */
export const deliverLoanEvent = internalAction({
  args: { eventId: v.id("automationEvents") },
  handler: async (ctx, { eventId }) => {
    const url = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!url || !secret) {
      await ctx.runMutation(internal.automation.recordDelivery, {
        eventId,
        ok: false,
        error: "N8N_REQUEST_WEBHOOK_URL or N8N_WEBHOOK_SECRET is not set",
        retry: false,
      });
      return;
    }

    const payload = await ctx.runQuery(internal.automation.loanEventPayload, { eventId });
    if (!payload) return;

    const body = JSON.stringify(payload);
    const timestamp = Math.floor(Date.now() / 1000).toString();
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Timestamp": timestamp,
          "X-LendLoop-Signature": await sign(secret, timestamp, body),
          // n8n can use this to drop duplicates if Convex retries after a slow success.
          "Idempotency-Key": payload.eventId,
        },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      await ctx.runMutation(internal.automation.recordDelivery, {
        eventId,
        ok: res.ok,
        error: res.ok ? undefined : `n8n answered ${res.status}`,
        retry: true,
      });
    } catch (err) {
      await ctx.runMutation(internal.automation.recordDelivery, {
        eventId,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        retry: true,
      });
    }
  },
});

/** Stores the outcome of an attempt and schedules a retry with exponential backoff. */
export const recordDelivery = internalMutation({
  args: {
    eventId: v.id("automationEvents"),
    ok: v.boolean(),
    error: v.optional(v.string()),
    retry: v.boolean(),
  },
  handler: async (ctx, { eventId, ok, error, retry }) => {
    const event = await ctx.db.get(eventId);
    if (!event || event.status === "sent") return;
    const attempts = event.attempts + 1;

    if (ok) {
      await ctx.db.patch(eventId, { status: "sent", attempts, lastError: undefined, updatedAt: Date.now() });
      return;
    }
    if (retry && attempts < MAX_ATTEMPTS) {
      await ctx.db.patch(eventId, { attempts, lastError: error, updatedAt: Date.now() });
      const delayMs = 30_000 * 2 ** (attempts - 1); // 30s, 1m, 2m, 4m
      await ctx.scheduler.runAfter(delayMs, internal.automation.deliverLoanEvent, { eventId });
      return;
    }
    // Out of retries: mark it failed so it shows in the app and the logs, never silently.
    await ctx.db.patch(eventId, { status: "failed", attempts, lastError: error, updatedAt: Date.now() });
    console.error(`Notification ${event.idempotencyKey} failed after ${attempts} attempts: ${error}`);
  },
});

/** Approved loans past their end date that haven't had a reminder today. */
export const overdueLoans = internalQuery({
  args: {},
  handler: async (ctx) => {
    const now = today();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) => q.eq("status", "approved").lt("endDate", now))
      .collect();

    const result = [];
    for (const loan of loans) {
      const reminderKey = `remind:${loan._id}:${now}`;
      const done = await ctx.db
        .query("automationEvents")
        .withIndex("by_key", (q) => q.eq("idempotencyKey", reminderKey))
        .unique();
      if (done?.status === "sent") continue;

      const [tool, borrower] = await Promise.all([ctx.db.get(loan.toolId), ctx.db.get(loan.borrowerId)]);
      result.push({
        loanId: loan._id,
        reminderKey,
        toolName: tool?.name ?? "a tool",
        endDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, now),
        borrower: { firstName: borrower?.firstName, email: borrower?.email },
      });
    }
    return result;
  },
});

/**
 * Write-back from the overdue workflow. Idempotent on reminderKey: a retried call
 * updates the same row instead of adding another reminder.
 */
export const recordReminder = internalMutation({
  args: {
    loanId: v.id("loans"),
    reminderKey: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { loanId, reminderKey, status, error }) => {
    if (!reminderKey.startsWith(`remind:${loanId}:`)) {
      return { ok: false as const, reason: "reminderKey does not match loanId" };
    }
    if (!(await ctx.db.get(loanId))) return { ok: false as const, reason: "unknown loan" };

    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", reminderKey))
      .unique();
    if (existing) {
      // A reminder already marked sent stays sent; a failed one can be upgraded by a retry.
      if (existing.status !== "sent") {
        await ctx.db.patch(existing._id, {
          status,
          attempts: existing.attempts + 1,
          lastError: error,
          updatedAt: Date.now(),
        });
      }
      return { ok: true as const, duplicate: true };
    }
    await ctx.db.insert("automationEvents", {
      loanId,
      kind: "overdue_reminder",
      idempotencyKey: reminderKey,
      status,
      attempts: 1,
      lastError: error,
      updatedAt: Date.now(),
    });
    return { ok: true as const, duplicate: false };
  },
});

/** Checks that a string from outside is a real loan id before it's used as one. */
export const isLoanId = internalQuery({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const loanId = ctx.db.normalizeId("loans", id);
    return loanId !== null && (await ctx.db.get(loanId)) !== null;
  },
});
