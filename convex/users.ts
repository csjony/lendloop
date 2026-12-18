import { mutation, query } from "./_generated/server";
import { getCurrentUser } from "./lib/auth";

/**
 * Creates or refreshes the signed-in person's row. Called once by the client after sign-in.
 * Only the first name and email are kept: that's all the app and notifications need.
 */
export const store = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not signed in");

    const firstName = (identity.givenName ?? identity.name ?? "Neighbour").split(" ")[0];
    const existing = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();

    if (existing) {
      if (existing.firstName !== firstName || existing.email !== identity.email) {
        await ctx.db.patch(existing._id, { firstName, email: identity.email });
      }
      return existing._id;
    }
    return await ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      email: identity.email,
      firstName,
      role: "user",
      trustedLender: false,
    });
  },
});

/** What the UI needs to know about the current person. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    return {
      _id: user._id,
      firstName: user.firstName,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});
