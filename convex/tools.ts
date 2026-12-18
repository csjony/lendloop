import { ConvexError, v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireUser } from "./lib/auth";
import { today } from "./lib/dates";
import { category, condition } from "./schema";
import { cancelOpenRequests } from "./lib/loanEvents";

const MAX_NAME = 80;
const MAX_DESCRIPTION = 500;

function cleanText(value: string, label: string, max: number): string {
  const trimmed = value.trim();
  if (!trimmed) throw new ConvexError(`${label} can't be empty.`);
  if (trimmed.length > max) throw new ConvexError(`${label} must be ${max} characters or fewer.`);
  return trimmed;
}

/** A tool is on loan when an approved loan has started and hasn't been returned. */
export async function isOnLoan(ctx: QueryCtx, toolId: Id<"tools">): Promise<boolean> {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
  const now = today();
  return loans.some((l) => l.status === "approved" && l.startDate <= now);
}

async function activeTools(ctx: QueryCtx, cat?: Doc<"tools">["category"]) {
  const tools = cat
    ? await ctx.db
        .query("tools")
        .withIndex("by_category", (q) => q.eq("category", cat))
        .collect()
    : await ctx.db.query("tools").collect();
  return tools.filter((t) => t.removedAt === undefined);
}

/** Public, signed-out view. Only name and category: no owner details leave the server. */
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await activeTools(ctx);
    return tools.map((t) => ({ _id: t._id, name: t.name, category: t.category }));
  },
});

/** Signed-in browse view with availability, optionally filtered by category. */
export const browse = query({
  args: { category: v.optional(category) },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const tools = await activeTools(ctx, args.category);
    return await Promise.all(
      tools.map(async (t) => {
        const owner = await ctx.db.get(t.ownerId);
        return {
          _id: t._id,
          name: t.name,
          category: t.category,
          condition: t.condition,
          description: t.description,
          ownerFirstName: owner?.firstName ?? "Unknown",
          ownerTrusted: owner?.trustedLender ?? false,
          isMine: t.ownerId === me._id,
          available: !(await isOnLoan(ctx, t._id)),
        };
      }),
    );
  },
});

export const myListings = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", me._id))
      .collect();
    return await Promise.all(
      tools
        .filter((t) => t.removedAt === undefined)
        .map(async (t) => ({ ...t, available: !(await isOnLoan(ctx, t._id)) })),
    );
  },
});

const toolFields = {
  name: v.string(),
  category,
  condition,
  description: v.string(),
};

export const create = mutation({
  args: toolFields,
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    return await ctx.db.insert("tools", {
      ownerId: me._id,
      name: cleanText(args.name, "Name", MAX_NAME),
      category: args.category,
      condition: args.condition,
      description: cleanText(args.description, "Description", MAX_DESCRIPTION),
    });
  },
});

/** Loads a listing and checks that the caller owns it. */
async function requireOwnTool(ctx: QueryCtx, toolId: Id<"tools">) {
  const me = await requireUser(ctx);
  const tool = await ctx.db.get(toolId);
  if (!tool || tool.removedAt !== undefined) throw new ConvexError("That listing doesn't exist.");
  if (tool.ownerId !== me._id) throw new ConvexError("You can only change your own listings.");
  return tool;
}

export const update = mutation({
  args: { toolId: v.id("tools"), ...toolFields },
  handler: async (ctx, { toolId, ...fields }) => {
    await requireOwnTool(ctx, toolId);
    await ctx.db.patch(toolId, {
      name: cleanText(fields.name, "Name", MAX_NAME),
      category: fields.category,
      condition: fields.condition,
      description: cleanText(fields.description, "Description", MAX_DESCRIPTION),
    });
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    await requireOwnTool(ctx, toolId);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId))
      .collect();
    if (loans.some((l) => l.status === "approved")) {
      throw new ConvexError("This tool has an approved loan. Mark it returned before removing it.");
    }
    await cancelOpenRequests(ctx, toolId);
    await ctx.db.patch(toolId, { removedAt: Date.now() });
  },
});
