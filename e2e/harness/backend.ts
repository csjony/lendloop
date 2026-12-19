/**
 * A stand-in for the Convex deployment during end-to-end tests. It runs the app's real
 * Convex functions (queries, mutations, schema validation, auth checks) with convex-test,
 * in memory, behind a small HTTP API that the browser-side harness calls.
 *
 * Only the transport and the sign-in are replaced. Every rule the UI depends on is the
 * same code that runs in production.
 */
import { createServer, type IncomingMessage } from "node:http";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import schema from "../../convex/schema";

const CONVEX_DIR = join(__dirname, "../../convex");

export type Identity = { name: string; email: string; subject: string };

function convexModules(): Record<string, () => Promise<unknown>> {
  const modules: Record<string, () => Promise<unknown>> = {};
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(ts|js)$/.test(entry) && !entry.endsWith(".d.ts") && !entry.includes(".test.")) {
        modules[`/convex/${relative(CONVEX_DIR, full)}`] = () => import(pathToFileURL(full).href);
      }
    }
  };
  walk(CONVEX_DIR);
  return modules;
}

const modules = convexModules();
let t = convexTest(schema, modules);

function as(identity: Identity | null) {
  if (!identity) return t;
  return t.withIdentity({
    name: identity.name,
    givenName: identity.name.split(" ")[0],
    email: identity.email,
    subject: identity.subject,
  });
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let body = "";
  for await (const chunk of req) body += chunk;
  return body ? JSON.parse(body) : {};
}

type Call = { kind: "query" | "mutation"; name: string; args?: Record<string, unknown>; identity?: Identity | null };

async function handle(path: string, body: Record<string, unknown>) {
  if (path === "/health") return { ok: true };
  if (path === "/reset") {
    t = convexTest(schema, modules);
    return { ok: true };
  }
  if (path === "/internal") {
    // Test setup only: runs an internal function, e.g. making someone an admin.
    const ref = makeFunctionReference<"mutation", Record<string, unknown>, unknown>(String(body.name));
    return { value: await t.mutation(ref, (body.args ?? {}) as Record<string, unknown>) };
  }
  if (path === "/call") {
    const { kind, name, args = {}, identity = null } = body as unknown as Call;
    const client = as(identity);
    const value =
      kind === "query"
        ? await client.query(makeFunctionReference<"query", Record<string, unknown>, unknown>(name), args)
        : await client.mutation(makeFunctionReference<"mutation", Record<string, unknown>, unknown>(name), args);
    return { value: value ?? null };
  }
  throw new Error(`Unknown path ${path}`);
}

export function startBackend(port: number) {
  const server = createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") return res.writeHead(204).end();

    try {
      const result = await handle(req.url ?? "/", await readJson(req));
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result));
    } catch (err) {
      // ConvexError carries a message meant for users; anything else is a bug.
      const payload =
        err instanceof ConvexError
          ? { convexError: err.data }
          : { error: err instanceof Error ? err.message : String(err) };
      res.writeHead(400, { "Content-Type": "application/json" }).end(JSON.stringify(payload));
    }
  });
  return new Promise<typeof server>((resolve) => server.listen(port, () => resolve(server)));
}

if (require.main === module) {
  const port = Number(process.env.E2E_BACKEND_PORT ?? 3210);
  startBackend(port).then(() => console.log(`E2E backend on http://localhost:${port}`));
}
