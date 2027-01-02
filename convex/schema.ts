import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { CATEGORIES, CONDITIONS } from "./lib/constants";

export const category = v.union(...CATEGORIES.map((c) => v.literal(c)));
export const condition = v.union(...CONDITIONS.map((c) => v.literal(c)));

export const loanStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);

export default defineSchema({
  // One row per signed-in person. The Clerk token identifier links the two.
  users: defineTable({
    tokenIdentifier: v.string(),
    email: v.optional(v.string()),
    firstName: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
    trustedLender: v.boolean(),
  }).index("by_token", ["tokenIdentifier"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    // Listings are archived rather than hard-deleted so loan history keeps its context.
    removedAt: v.optional(v.number()),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    // Calendar dates as YYYY-MM-DD, inclusive on both ends.
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
  })
    .index("by_tool", ["toolId"])
    .index("by_owner", ["ownerId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_borrower_status", ["borrowerId", "status"])
    .index("by_status_end", ["status", "endDate"]),

  // Everything the n8n workflows did (or failed to do) for a loan.
  automationEvents: defineTable({
    loanId: v.id("loans"),
    kind: v.union(v.literal("request_notification"), v.literal("overdue_reminder")),
    // Unique per logical event, so retries never create a second row.
    idempotencyKey: v.string(),
    // What happened and who hears about it, as it was then: a retry an hour later still tells the
    // right person about this change, not about the one after it.
    loanStatus: v.optional(loanStatus),
    recipient: v.optional(v.union(v.literal("owner"), v.literal("borrower"))),
    status: v.union(v.literal("pending"), v.literal("sent"), v.literal("failed")),
    attempts: v.number(),
    lastError: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),
});
