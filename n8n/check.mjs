// Runs the exported workflows on a real n8n in Docker, with this script playing Convex and the
// mail provider. Needs Docker and nothing else:  node n8n/check.mjs
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const IMAGE = "n8nio/n8n:2";
const [WEBHOOK_SECRET, API_SECRET, STUB] = ["check-webhook-secret", "check-api-secret", "http://127.0.0.1:5999"];
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const sign = (secret, timestamp, body) => "sha256=" + createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");

// ---- Convex and the mail provider ----
const today = new Date().toISOString().slice(0, 10);
const sent = [];
const reminders = [];
let mailDown = false;
const stub = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const answer = (status, data) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  if (req.url === "/send") {
    if (mailDown) return answer(503, { error: "busy" });
    sent.push(JSON.parse(body));
    return answer(200, { id: sent.length });
  }
  const signed = req.headers["x-lendloop-signature"] === sign(API_SECRET, req.headers["x-lendloop-timestamp"], body);
  if (!signed) return answer(401, { error: "invalid signature" });
  if (req.url === "/automation/overdue-loans") {
    const loan = { loanId: "loan1", reminderKey: `remind:loan1:${today}`, toolName: "Drill", endDate: "2026-12-30", daysOverdue: 2 };
    return answer(200, { loans: [{ ...loan, borrower: { firstName: "Ben", email: "ben@example.com" } }] });
  }
  reminders.push(JSON.parse(body));
  return answer(200, { ok: true, duplicate: false });
});
await new Promise((r) => stub.listen(5999, "127.0.0.1", r));

// ---- The workflows, with the mock sender swapped for a real HTTP call as the README suggests ----
const dir = mkdtempSync(join(tmpdir(), "lendloop-n8n-"));
cpSync(new URL("./workflows", import.meta.url).pathname, dir, { recursive: true });
function edit(name, node, changes) {
  const file = join(dir, name);
  const workflow = JSON.parse(readFileSync(file, "utf8"));
  Object.assign(workflow.nodes.find((n) => n.name === node), changes);
  writeFileSync(file, JSON.stringify(workflow));
}
edit("loan-notifications.json", "Send notification (mock)", {
  type: "n8n-nodes-base.httpRequest",
  typeVersion: 4.2,
  retryOnFail: false,
  parameters: { method: "POST", url: `${STUB}/send`, sendBody: true, specifyBody: "json", jsonBody: "={{ JSON.stringify($json) }}", options: {} },
});
// Started by hand here instead of at nine in the morning.
edit("overdue-reminders.json", "Every day at 09:00", { type: "n8n-nodes-base.manualTrigger", typeVersion: 1, parameters: {} });
execFileSync("chmod", ["-R", "a+rX", dir]);

const name = `lendloop-n8n-check-${process.pid}`;
const env = {
  N8N_WEBHOOK_SECRET: WEBHOOK_SECRET, AUTOMATION_API_SECRET: API_SECRET, CONVEX_SITE_URL: STUB, // the same settings as docker-compose.yml
  NODE_FUNCTION_ALLOW_BUILTIN: "crypto", N8N_BLOCK_ENV_ACCESS_IN_NODE: "false", GENERIC_TIMEZONE: "UTC", TZ: "UTC",
  N8N_DIAGNOSTICS_ENABLED: "false", N8N_VERSION_NOTIFICATIONS_ENABLED: "false", N8N_LISTEN_ADDRESS: "127.0.0.1",
};
const start = [
  "n8n import:workflow --separate --input=/workflows",
  ...["lendloopErrors01", "lendloopNotify01"].map((id) => `n8n publish:workflow --id=${id}`),
  "exec n8n start",
].join(" && ");
docker("run", "-d", "--name", name, "--network", "host", ...Object.entries(env).flatMap(([k, v]) => ["-e", `${k}=${v}`]), "-v", `${dir}:/workflows:ro`, "--entrypoint", "sh", IMAGE, "-c", start);

const event = (eventId, status = "approved") => ({
  eventId, type: "loan.status_changed", loanId: "loan1", status, toolName: "Drill", startDate: "2027-01-04", endDate: "2027-01-06",
  recipient: { role: "borrower", firstName: "Ben", email: "ben@example.com" }, otherPartyFirstName: "Olivia", occurredAt: new Date().toISOString(),
});
async function post(e, { secret = WEBHOOK_SECRET, at = Date.now() } = {}) {
  const body = JSON.stringify(e);
  const timestamp = Math.floor(at / 1000).toString();
  const res = await fetch("http://127.0.0.1:5678/webhook/lendloop-loan-events", {
    method: "POST", body,
    headers: { "Content-Type": "application/json", "X-LendLoop-Timestamp": timestamp, "X-LendLoop-Signature": sign(secret, timestamp, body) },
  });
  return res.status;
}

try {
  // A wrong signature answers 401 as soon as the workflow is up, and 404 before that.
  let up = false;
  for (let i = 0; i < 90 && !up; i++) {
    up = (await post(event("x"), { secret: "wrong" }).catch(() => 0)) === 401;
    if (!up) await new Promise((r) => setTimeout(r, 1000));
  }
  assert.ok(up, "the webhook answers");
  assert.equal(await post(event("old"), { at: Date.now() - 3_600_000 }), 401, "an old timestamp is refused");
  assert.equal(sent.length, 0);

  assert.equal(await post(event("notify:loan1:approved")), 200);
  assert.equal(await post(event("notify:loan1:approved")), 200, "the same event again is fine");
  assert.equal(sent.length, 1, "and sends nothing more");
  assert.match(sent[0].text, /Hi Ben, Good news: Olivia approved your request for the Drill/);
  console.log("loan notifications: signature checked, sent once");

  mailDown = true;
  assert.ok((await post(event("notify:loan1:returned", "returned"))) >= 500, "a failed send is an error, so Convex retries");
  mailDown = false;
  assert.equal(await post(event("notify:loan1:returned", "returned")), 200);
  assert.equal(sent.length, 2, "the retry is sent, not taken for a duplicate");
  console.log("loan notifications: a failed send is tried again");

  // Not the blocking kind: this script has to answer n8n meanwhile.
  await promisify(execFile)("docker", ["exec", "-e", "N8N_RUNNERS_BROKER_PORT=5690", name, "n8n", "execute", "--id=lendloopOverdue1"]);
  assert.deepEqual(reminders, [{ loanId: "loan1", reminderKey: `remind:loan1:${today}`, status: "sent" }]);
  console.log("overdue reminders: fetched, reminded and written back, signed both ways");
} catch (e) {
  console.error(docker("logs", "--tail", "40", name));
  throw e;
} finally {
  docker("rm", "-f", name);
  stub.close();
}
