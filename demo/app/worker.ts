/**
 * LendLoop's backend, in a Web Worker. convex-test runs the app's own Convex functions
 * (queries, mutations, actions, HTTP routes, schema and access checks) in memory, so the demo
 * needs no accounts and nothing leaves the browser. Only two things are stand-ins: sign-in
 * (the page says who is asking) and n8n (below), which checks the HMAC signatures the same
 * way the real workflows do.
 */
import "./env";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import schema from "../../convex/schema";
import { sign, verify } from "../../convex/lib/signing";
import { today } from "../../convex/lib/dates";
import { PEOPLE, TOOLS, type PersonId } from "./seed";

const modules: Record<string, () => Promise<unknown>> = {
  "/convex/_generated/api.js": () => import("../../convex/_generated/api.js"),
  "/convex/_generated/server.js": () => import("../../convex/_generated/server.js"),
  "/convex/admin.ts": () => import("../../convex/admin"),
  "/convex/automation.ts": () => import("../../convex/automation"),
  "/convex/http.ts": () => import("../../convex/http"),
  "/convex/loans.ts": () => import("../../convex/loans"),
  "/convex/tools.ts": () => import("../../convex/tools"),
  "/convex/users.ts": () => import("../../convex/users"),
};

const t = convexTest(schema, modules);

function as(person: PersonId | null) {
  if (!person) return t;
  const p = PEOPLE[person];
  return t.withIdentity({ name: p.name, givenName: p.name.split(" ")[0], email: p.email, subject: p.email });
}
const query = (name: string) => makeFunctionReference<"query", Record<string, unknown>, unknown>(name);
const mutation = (name: string) => makeFunctionReference<"mutation", Record<string, unknown>, unknown>(name);

export type AutomationLog = { at: number; kind: "event" | "reminder"; title: string; detail: string; body: unknown };
const send = (message: unknown) => self.postMessage(message);
const log = (entry: Omit<AutomationLog, "at">) => send({ log: { at: Date.now(), ...entry } });

// ---- n8n's side ----------------------------------------------------------------------

/** The "loan notifications" workflow: check the signature, write the message, answer 200. */
async function n8nLoanEvent(init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  const body = String(init.body);
  const ok = await verify(
    process.env.N8N_WEBHOOK_SECRET!,
    headers.get("X-LendLoop-Timestamp"),
    headers.get("X-LendLoop-Signature"),
    body,
  );
  if (!ok) return new Response("{}", { status: 401 });
  const e = JSON.parse(body);
  const what: Record<string, string> = {
    pending: `${e.otherPartyFirstName} would like to borrow your ${e.toolName.toLowerCase()}`,
    approved: `${e.otherPartyFirstName} said yes to lending you the ${e.toolName.toLowerCase()}`,
    declined: `${e.otherPartyFirstName} can't lend the ${e.toolName.toLowerCase()} this time`,
    cancelled:
      e.recipient.role === "owner"
        ? `The request for your ${e.toolName.toLowerCase()} was withdrawn`
        : `The ${e.toolName.toLowerCase()} is no longer listed, so your request is off`,
    returned: `${e.otherPartyFirstName} has the ${e.toolName.toLowerCase()} back. Thanks!`,
  };
  log({ kind: "event", title: `To ${e.recipient.firstName}`, detail: what[e.status] ?? e.status, body: e });
  return new Response('{"ok":true}', { status: 200 });
}

const nativeFetch = self.fetch.bind(self);
self.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) =>
  String(input) === process.env.N8N_REQUEST_WEBHOOK_URL ? n8nLoanEvent(init) : nativeFetch(input, init)) as typeof fetch;

/** The "overdue reminders" workflow, which runs every morning: ask, remind, write back. */
async function n8nOverdue(): Promise<number> {
  const secret = process.env.AUTOMATION_API_SECRET!;
  const call = async (path: string, method: string, body = "") => {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const headers = { "X-LendLoop-Timestamp": timestamp, "X-LendLoop-Signature": await sign(secret, timestamp, body) };
    return (await t.fetch(path, { method, headers, ...(body && { body }) })).json();
  };
  const { loans } = await call("/automation/overdue-loans", "GET");
  for (const loan of loans) {
    const days = `${loan.daysOverdue} day${loan.daysOverdue === 1 ? "" : "s"}`;
    log({
      kind: "reminder",
      title: `To ${loan.borrower.firstName}`,
      detail: `The ${loan.toolName.toLowerCase()} was due back ${days} ago`,
      body: loan,
    });
    await call("/automation/reminders", "POST", JSON.stringify({ loanId: loan.loanId, reminderKey: loan.reminderKey, status: "sent" }));
  }
  return loans.length;
}

// ---- Sample data ---------------------------------------------------------------------

const day = (n: number) => today(Date.now() + n * 86_400_000);

async function seed() {
  const ids: Record<string, string> = {};
  for (const id of Object.keys(PEOPLE) as PersonId[]) await as(id).mutation(mutation("users:store"), {});
  await t.mutation(mutation("admin:setRole"), { email: PEOPLE.ada.email, role: "admin" });
  const lenders = (await as("ada").query(query("admin:lenders"), {})) as { _id: string; firstName: string }[];
  const olivia = lenders.find((l) => l.firstName === "Olivia")!;
  await as("ada").mutation(mutation("admin:setTrustedLender"), { userId: olivia._id, trusted: true });
  for (const [owner, name, category, condition, description] of TOOLS) {
    ids[name] = (await as(owner).mutation(mutation("tools:create"), { name, category, condition, description })) as string;
  }
  // Loans that began before today can't be asked for through the app, so history goes straight in.
  const past = (tool: string, borrower: string, from: number, to: number, status: "approved" | "returned") =>
    t.run(async (ctx) => {
      const tl = await ctx.db.get(ids[tool] as never);
      const who = (await ctx.db.query("users").collect()).find((u) => u.firstName === borrower)!;
      const loanId = await ctx.db.insert("loans", {
        toolId: ids[tool] as never,
        ownerId: (tl as unknown as { ownerId: never }).ownerId,
        borrowerId: who._id,
        startDate: day(from),
        endDate: day(to),
        status,
        decidedAt: Date.now() + (from - 1) * 86_400_000,
        ...(status === "returned" && { returnedAt: Date.now() + to * 86_400_000 }),
      });
      const at = status === "returned" ? to : from - 1;
      await ctx.db.insert("automationEvents", {
        loanId,
        kind: "request_notification",
        idempotencyKey: `notify:${loanId}:${status}`,
        status: "sent",
        attempts: 1,
        updatedAt: Date.now() + at * 86_400_000,
      });
    });
  await past("Orbital sander", "Ben", -20, -17, "returned");
  await past("Carpet cleaner", "Ben", -6, -2, "approved");
  await past("Extension ladder", "Ada", -1, 2, "approved");
  await past("Folding workbench", "Marcus", -3, 4, "approved");
  await as("ada").mutation(mutation("loans:request"), { toolId: ids["Camping stove"], startDate: day(4), endDate: day(6) });
}

const ready = seed();
ready.then(
  () => send({ ready: true }),
  (e) => send({ failed: String(e?.stack ?? e) }),
);

self.onmessage = async ({ data }) => {
  const { id, kind, name, args, person } = data;
  try {
    await ready;
    const value =
      kind === "overdue"
        ? await n8nOverdue()
        : kind === "query"
          ? await as(person).query(query(name), args)
          : await as(person).mutation(mutation(name), args);
    send({ id, value: value ?? null });
  } catch (err) {
    send(err instanceof ConvexError ? { id, convexError: err.data } : { id, error: String(err) });
  }
};
