import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import { cancelOpenRequests } from "./lib/loanEvents";
import { describeLoan } from "./loans";

export const allLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(200);
    return await Promise.all(loans.map((l) => describeLoan(ctx, l)));
  },
});

export const lenders = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").collect();
    return users.map((u) => ({
      _id: u._id,
      firstName: u.firstName,
      role: u.role,
      trustedLender: u.trustedLender,
    }));
  },
});

/** Admins can take down any listing. Pending requests on it are cancelled; loan history stays. */
export const removeListing = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    await requireAdmin(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removedAt !== undefined) throw new ConvexError("That listing doesn't exist.");
    await cancelOpenRequests(ctx, toolId);
    await ctx.db.patch(toolId, { removedAt: Date.now() });
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    if (!(await ctx.db.get(userId))) throw new ConvexError("That person doesn't exist.");
    await ctx.db.patch(userId, { trustedLender: trusted });
  },
});

/**
 * Promotes someone to admin. Internal on purpose: no client can call it.
 * Run it from the Convex dashboard or CLI:
 *   npx convex run admin:setRole '{"email":"you@example.com","role":"admin"}'
 */
export const setRole = internalMutation({
  args: { email: v.string(), role: v.union(v.literal("admin"), v.literal("user")) },
  handler: async (ctx, { email, role }) => {
    const [user, another] = (await ctx.db.query("users").collect()).filter((u) => u.email === email);
    if (!user) throw new ConvexError("No user with that email has signed in yet.");
    if (another) throw new ConvexError("Two accounts use that email; remove the wrong one in Clerk first.");
    await ctx.db.patch(user._id, { role });
  },
});

