// Stand-in for the n8n webhook while CI takes the demo screenshots. It checks the HMAC
// signature the app puts on each loan event, the same way the n8n workflow does, and
// keeps what it received so the demo page can show it.
//   node demo/webhook.mjs <port> <log file>   (N8N_WEBHOOK_SECRET must be set)
import { createHmac, timingSafeEqual } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";

const [port = "5678", logFile = "webhook-log.json"] = process.argv.slice(2);
const secret = process.env.N8N_WEBHOOK_SECRET ?? "";
const received = [];

createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const timestamp = req.headers["x-lendloop-timestamp"] ?? "";
  const signature = String(req.headers["x-lendloop-signature"] ?? "");
  const expected = "sha256=" + createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  const valid =
    secret !== "" && signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  received.push({ path: req.url, signatureValid: valid, event: JSON.parse(body || "{}") });
  writeFileSync(logFile, JSON.stringify(received, null, 2));
  res.writeHead(valid ? 200 : 401, { "Content-Type": "application/json" }).end(JSON.stringify({ ok: valid }));
}).listen(Number(port), () => console.log(`webhook stand-in on :${port}`));
