import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";
import { sign, verify } from "./lib/signing";
import { today } from "./lib/dates";

const SECRET = "test-automation-secret";

function addDays(days: number): string {
  return today(Date.now() + days * 86_400_000);
}

/** A test world with an owner, a borrower, a stranger and an admin, plus one listed drill. */
async function setup() {
  const t = convexTest(schema, modules);
  const as = (name: string) =>
    t.withIdentity({ name, givenName: name, email: `${name.toLowerCase()}@example.com`, subject: name });
  const owner = as("Olivia");
  const borrower = as("Ben");
  const stranger = as("Sam");
  const admin = as("Ada");
  for (const user of [owner, borrower, stranger, admin]) await user.mutation(api.users.store, {});
  await t.mutation(internal.admin.setRole, { email: "ada@example.com", role: "admin" });

  const toolId = await owner.mutation(api.tools.create, {
    name: "Cordless drill",
    category: "Power tools",
    condition: "Good",
    description: "18V, two batteries.",
  });
  return { t, owner, borrower, stranger, admin, toolId };
}

async function signedFetch(
  t: ReturnType<typeof convexTest>,
  path: string,
  init: { method: string; body?: string; secret?: string; timestamp?: string },
) {
  const timestamp = init.timestamp ?? Math.floor(Date.now() / 1000).toString();
  const body = init.body ?? "";
  return t.fetch(path, {
    method: init.method,
    body: init.body,
    headers: {
      "Content-Type": "application/json",
      "X-LendLoop-Timestamp": timestamp,
      "X-LendLoop-Signature": await sign(init.secret ?? SECRET, timestamp, body),
    },
  });
}

beforeEach(() => {
  vi.stubEnv("AUTOMATION_API_SECRET", SECRET);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("public page", () => {
  test("shows only name and category, no owner details", async () => {
    const { t } = await setup();
    const tools = await t.query(api.tools.listPublic, {});
    expect(tools).toHaveLength(1);
    expect(Object.keys(tools[0]).sort()).toEqual(["_id", "category", "name"]);
  });

  test("signed-out callers can't use the signed-in views", async () => {
    const { t } = await setup();
    await expect(t.query(api.tools.browse, {})).rejects.toThrow(/sign in/);
  });
});

describe("searching by date", () => {
  test("a tool is free around an approved loan, not during it", async () => {
    const { owner, borrower, stranger, toolId } = await setup();
    const loanId = await borrower.mutation(api.loans.request, { toolId, startDate: addDays(5), endDate: addDays(8) });
    const look = async (from?: string, to?: string) => {
      const [tool] = await stranger.query(api.tools.browse, { ...(from && { from }), ...(to && { to }) });
      return { available: tool.available, dueBack: tool.dueBack };
    };
    // A request nobody has answered doesn't block anyone.
    expect(await look(addDays(6))).toEqual({ available: true, dueBack: null });

    await owner.mutation(api.loans.approve, { loanId });
    expect(await look()).toEqual({ available: true, dueBack: null });
    expect(await look(addDays(8), addDays(10))).toEqual({ available: false, dueBack: addDays(8) });
    expect(await look(addDays(9), addDays(10))).toEqual({ available: true, dueBack: null });
    await expect(look("soon")).rejects.toThrow(/Start date/);
  });
});

describe("listings", () => {
  test("only the owner can edit or remove a listing", async () => {
    const { owner, stranger, toolId } = await setup();
    const edit = { toolId, name: "Drill", category: "Power tools", condition: "Fair", description: "x" } as const;
    await expect(stranger.mutation(api.tools.update, edit)).rejects.toThrow(/own listings/);
    await expect(stranger.mutation(api.tools.remove, { toolId })).rejects.toThrow(/own listings/);
    await owner.mutation(api.tools.update, edit);
    await owner.mutation(api.tools.remove, { toolId });
    expect(await owner.query(api.tools.myListings, {})).toHaveLength(0);
  });

  test("only admins can remove someone else's listing", async () => {
    const { admin, stranger, toolId, t } = await setup();
    await expect(stranger.mutation(api.admin.removeListing, { toolId })).rejects.toThrow(/Only admins/);
    await admin.mutation(api.admin.removeListing, { toolId });
    expect(await t.query(api.tools.listPublic, {})).toHaveLength(0);
  });

  test("only admins can mark a trusted lender", async () => {
    const { admin, stranger, owner } = await setup();
    const me = await owner.query(api.users.me, {});
    await expect(
      stranger.mutation(api.admin.setTrustedLender, { userId: me!._id, trusted: true }),
    ).rejects.toThrow(/Only admins/);
    await admin.mutation(api.admin.setTrustedLender, { userId: me!._id, trusted: true });
    expect((await owner.query(api.users.me, {}))!.trustedLender).toBe(true);
  });
});

describe("borrowing", () => {
  test("only the tool's owner can approve, and only they can mark it returned", async () => {
    const { owner, borrower, stranger, toolId } = await setup();
    const loanId = await borrower.mutation(api.loans.request, {
      toolId,
      startDate: addDays(1),
      endDate: addDays(3),
    });
    await expect(stranger.mutation(api.loans.approve, { loanId })).rejects.toThrow(/isn't yours/);
    await expect(borrower.mutation(api.loans.approve, { loanId })).rejects.toThrow(/isn't yours/);
    await owner.mutation(api.loans.approve, { loanId });
    await expect(borrower.mutation(api.loans.markReturned, { loanId })).rejects.toThrow(/isn't yours/);
    await owner.mutation(api.loans.markReturned, { loanId });
    const [loan] = await borrower.query(api.loans.myRequests, {});
    expect(loan.status).toBe("returned");
  });

  test("you can't borrow your own tool", async () => {
    const { owner, toolId } = await setup();
    await expect(
      owner.mutation(api.loans.request, { toolId, startDate: addDays(1), endDate: addDays(2) }),
    ).rejects.toThrow(/own tool/);
  });

  test("dates that clash with an approved loan are refused", async () => {
    const { owner, borrower, stranger, toolId } = await setup();
    const loanId = await borrower.mutation(api.loans.request, {
      toolId,
      startDate: addDays(1),
      endDate: addDays(3),
    });
    await owner.mutation(api.loans.approve, { loanId });
    await expect(
      stranger.mutation(api.loans.request, { toolId, startDate: addDays(3), endDate: addDays(4) }),
    ).rejects.toThrow(/already has this tool/);
  });

  test("a status change queues one notification, and a missing webhook shows as failed", async () => {
    vi.useFakeTimers();
    const { t, borrower, toolId } = await setup();
    const loanId = await borrower.mutation(api.loans.request, {
      toolId,
      startDate: addDays(1),
      endDate: addDays(2),
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const events = await t.run((ctx) =>
      ctx.db.query("automationEvents").withIndex("by_loan", (q) => q.eq("loanId", loanId)).collect(),
    );
    expect(events).toHaveLength(1);
    expect(events[0].status).toBe("failed");
    expect(events[0].lastError).toMatch(/not set/);
  });
});

describe("n8n endpoints", () => {
  async function overdueLoan() {
    const world = await setup();
    const me = await world.owner.query(api.users.me, {});
    const ben = await world.borrower.query(api.users.me, {});
    const loanId = await world.t.run((ctx) =>
      ctx.db.insert("loans", {
        toolId: world.toolId,
        ownerId: me!._id,
        borrowerId: ben!._id,
        startDate: addDays(-6),
        endDate: addDays(-2),
        status: "approved",
      }),
    );
    return { ...world, loanId };
  }

  test("unsigned or wrongly signed calls are rejected", async () => {
    const { t } = await setup();
    expect((await t.fetch("/automation/overdue-loans", { method: "GET" })).status).toBe(401);
    const res = await signedFetch(t, "/automation/overdue-loans", { method: "GET", secret: "wrong" });
    expect(res.status).toBe(401);
  });

  test("old timestamps are rejected to limit replays", async () => {
    const { t } = await setup();
    const old = (Math.floor(Date.now() / 1000) - 3600).toString();
    const res = await signedFetch(t, "/automation/overdue-loans", { method: "GET", timestamp: old });
    expect(res.status).toBe(401);
  });

  test("overdue loans come back with only what a reminder needs", async () => {
    const { t, loanId } = await overdueLoan();
    const res = await signedFetch(t, "/automation/overdue-loans", { method: "GET" });
    expect(res.status).toBe(200);
    const { loans } = await res.json();
    expect(loans).toHaveLength(1);
    expect(loans[0]).toMatchObject({ loanId, daysOverdue: 2, borrower: { firstName: "Ben" } });
    expect(Object.keys(loans[0].borrower).sort()).toEqual(["email", "firstName"]);
  });

  test("a retried reminder write-back doesn't create a duplicate", async () => {
    const { t, loanId } = await overdueLoan();
    const body = JSON.stringify({ loanId, reminderKey: `remind:${loanId}:${today()}`, status: "sent" });
    const first = await signedFetch(t, "/automation/reminders", { method: "POST", body });
    const second = await signedFetch(t, "/automation/reminders", { method: "POST", body });
    expect(first.status).toBe(200);
    expect(await second.json()).toMatchObject({ ok: true, duplicate: true });
    const reminders = await t.run((ctx) =>
      ctx.db.query("automationEvents").withIndex("by_loan", (q) => q.eq("loanId", loanId)).collect(),
    );
    expect(reminders).toHaveLength(1);

    // Once reminded today, the loan drops out of the overdue list.
    const res = await signedFetch(t, "/automation/overdue-loans", { method: "GET" });
    expect((await res.json()).loans).toHaveLength(0);
  });
});

describe("signing", () => {
  test("verify accepts its own signatures and rejects tampering", async () => {
    const ts = "1700000000";
    const sig = await sign("s3cret", ts, '{"a":1}');
    expect(await verify("s3cret", ts, sig, '{"a":1}', 1700000000)).toBe(true);
    expect(await verify("s3cret", ts, sig, '{"a":2}', 1700000000)).toBe(false);
    expect(await verify("other", ts, sig, '{"a":1}', 1700000000)).toBe(false);
  });
});
