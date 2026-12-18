import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { verify } from "./lib/signing";

// Endpoints the n8n workflows call. Every request must carry a valid HMAC signature
// made with AUTOMATION_API_SECRET, and a timestamp within five minutes.

const http = httpRouter();

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function isSigned(request: Request, body: string): Promise<boolean> {
  return verify(
    process.env.AUTOMATION_API_SECRET ?? "",
    request.headers.get("X-LendLoop-Timestamp"),
    request.headers.get("X-LendLoop-Signature"),
    body,
  );
}

http.route({
  path: "/automation/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    if (!(await isSigned(request, ""))) return json(401, { error: "invalid signature" });
    const loans = await ctx.runQuery(internal.automation.overdueLoans, {});
    return json(200, { loans });
  }),
});

http.route({
  path: "/automation/reminders",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.text();
    if (!(await isSigned(request, body))) return json(401, { error: "invalid signature" });

    let input: { loanId?: unknown; reminderKey?: unknown; status?: unknown; error?: unknown };
    try {
      input = JSON.parse(body);
    } catch {
      return json(400, { error: "body must be JSON" });
    }
    const { loanId, reminderKey, status, error } = input;
    if (
      typeof loanId !== "string" ||
      typeof reminderKey !== "string" ||
      (status !== "sent" && status !== "failed")
    ) {
      return json(400, { error: "expected loanId, reminderKey and status (sent or failed)" });
    }
    const loanIdValid = ctx.runQuery(internal.automation.isLoanId, { id: loanId });
    if (!(await loanIdValid)) return json(404, { error: "unknown loan" });

    const result = await ctx.runMutation(internal.automation.recordReminder, {
      loanId: loanId as Id<"loans">,
      reminderKey,
      status,
      error: typeof error === "string" ? error.slice(0, 500) : undefined,
    });
    return json(result.ok ? 200 : 400, result);
  }),
});

export default http;
