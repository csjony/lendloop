<div align="center">

# LendLoop

**Borrow what you need, lend what you don't: a neighbourhood tool-lending app in Next.js, Convex and Clerk, with n8n automations.**

<p><a href="https://csjony.github.io/lendloop/"><img alt="Try the live app" src="https://img.shields.io/badge/Live%20app-try%20it-2f6f4f?style=for-the-badge"></a>
<a href="https://csjony.github.io/lendloop/tour.html"><img alt="How it works" src="https://img.shields.io/badge/Tour-how%20it%20works-1e293b?style=for-the-badge"></a></p>

<p><a href="https://github.com/csjony/lendloop/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/csjony/lendloop/actions/workflows/ci.yml/badge.svg"></a>
<a href="https://github.com/csjony/lendloop/actions/workflows/pages.yml"><img alt="Demo site build" src="https://github.com/csjony/lendloop/actions/workflows/pages.yml/badge.svg"></a><br>
<img alt="Next.js" src="https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white">
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white">
<img alt="Convex" src="https://img.shields.io/badge/Convex-EE342F?style=flat-square">
<img alt="Clerk" src="https://img.shields.io/badge/Clerk-6C47FF?style=flat-square&logo=clerk&logoColor=white">
<img alt="n8n" src="https://img.shields.io/badge/n8n-EA4B71?style=flat-square&logo=n8n&logoColor=white">
<img alt="Playwright" src="https://img.shields.io/badge/Playwright-2EAD33?style=flat-square">
<img alt="license MIT" src="https://img.shields.io/badge/license%20MIT-64748b?style=flat-square"></p>

</div>

> Portfolio project, built with AI-assisted engineering.

![LendLoop walkthrough: tools in the neighbourhood, asking to borrow a drill, the owner approving it and the borrower seeing the answer](docs/walkthrough.gif)

Neighbours list tools they're happy to lend, ask to borrow each other's tools for a date range, and get notified and reminded by n8n workflows.

## For reviewers

**What it shows, in 30 seconds**

- Access rules enforced on the server in Convex functions, never only hidden in the UI; signed-out visitors see no owner details.
- Webhooks signed with HMAC in both directions, with a clock-skew limit, and idempotent writes.
- Automation with n8n: notifications and reminders, with retries and an error workflow. CI runs the exported workflows on a real n8n and checks that a failed send is tried again and a repeated event is sent once.
- Unit tests for every Convex function and Playwright end-to-end tests.
- A live demo with no server: the app's own Convex functions run in a Web Worker in your browser, with made-up neighbours to switch between.

**Code worth reading**

| File | Why |
| --- | --- |
| [`convex/loans.ts`](convex/loans.ts) | Requesting, approving and returning loans, with the access checks |
| [`convex/lib/signing.ts`](convex/lib/signing.ts) | HMAC signing and verification for webhooks |
| [`convex/automation.ts`](convex/automation.ts) | Events to n8n with retries and backoff, idempotent write-backs |
| [`convex/schema.ts`](convex/schema.ts) | The data model and its indexes |
| [`n8n/check.mjs`](n8n/check.mjs) | The workflows on a real n8n in Docker, with failing mail, repeats and bad signatures |
| [`convex/lendloop.test.ts`](convex/lendloop.test.ts) | Tests for the server functions |

## What it does

**Signed out**, the home page shows the tagline and a read-only list of tools: name and category only, no owner details.

**Signed in**, people can:

- list a tool (name, category, condition, short description), and edit or remove their own listings
- search all tools by word, category or the days they need, and see when a tool on loan is due back
- ask to borrow a tool for a date range, and withdraw a request that hasn't been answered
- approve or decline requests for their own tools, and mark a loan as returned
- see **My listings**, **My requests** and **Incoming requests**
- see what the automations did for each loan, such as "Reminder sent 2 days ago"

**Admins** can also remove any listing, see every loan and mark someone as a **Trusted Lender**.

## How it works

```
 Browser (Next.js + Clerk)
   │  Clerk session token (JWT, audience "convex")
   ▼
 Convex ── queries / mutations ── every one checks who you are and what you may do
   │
   │  loan created or status changed
   │  → scheduled action POSTs a signed event ──────────────►  n8n: loan notifications
   │                                                           (verify HMAC → message → send)
   │
   │  GET /automation/overdue-loans  (signed)   ◄───────────  n8n: overdue reminders
   │  POST /automation/reminders     (signed)   ◄───────────  (daily schedule → remind → write back)
   ▼
 automationEvents table → "Notification sent 5 min ago" in the UI
```

### Walkthrough of the code

| Where | What it does |
| --- | --- |
| `convex/schema.ts` | Four tables: `users`, `tools`, `loans`, `automationEvents`. Categories, conditions and loan statuses are validated unions. |
| `convex/lib/auth.ts` | `requireUser` and `requireAdmin`. Every protected function starts with one of these. |
| `convex/tools.ts` | Listings. `listPublic` returns only `_id`, `name` and `category`. Edits and removals check ownership on the server. |
| `convex/loans.ts` | Borrow requests and their lifecycle: `pending → approved/declined/cancelled`, `approved → returned`. Rejects date clashes with approved loans, including one that is late coming back. |
| `convex/admin.ts` | Admin-only actions. `setRole` is an *internal* mutation, so no client can make itself an admin. |
| `convex/lib/loanEvents.ts` | Changes a loan's status and queues exactly one notification per change (idempotency key `notify:<loan>:<status>`). |
| `convex/automation.ts` | Sends events to n8n with retries and backoff, lists overdue loans, records reminder write-backs idempotently. |
| `convex/http.ts` | The two HTTP endpoints n8n calls, both behind HMAC signature checks. |
| `convex/lib/signing.ts` | HMAC-SHA256 signing and constant-time verification, with a five-minute timestamp window. |
| `app/`, `components/` | The UI. Client components use Convex's live queries, so lists update without refreshing. |
| `proxy.ts` | Clerk protects `/app` before the page renders (Next.js 16 renamed `middleware.ts` to `proxy.ts`). |
| `n8n/workflows/` | The three exported n8n workflows. |

### Roles and access control

Access rules live in the Convex functions, not just the UI. Hiding a button is a convenience. The server check is what actually stops a request.

- **User:** can create, edit and remove only their own listings, and can act only on requests for their own tools (approve, decline, mark returned) or on their own borrowing (request, withdraw).
- **Admin:** can remove any listing, see all loans and set the Trusted Lender flag. Admin-only queries and mutations call `requireAdmin`.
- New accounts are always plain users. You promote someone from the Convex CLI or dashboard:
  `npx convex run admin:setRole '{"email":"you@example.com","role":"admin"}'`

The tests in `convex/lendloop.test.ts` check each rule against the real functions.

### n8n workflows

1. **Loan notifications** (`n8n/workflows/loan-notifications.json`). When a request is created or changes status, Convex POSTs a signed event to an n8n webhook. The workflow checks the signature and the timestamp, skips event ids it has already sent, builds a short message and "sends" it. An id is remembered only after the send worked, so a failed one is tried again. Delivery is a logged mock; swap that node for Send Email, Slack or Discord.
2. **Overdue reminders** (`n8n/workflows/overdue-reminders.json`). Runs daily at 09:00 UTC. It fetches overdue loans from a signed Convex endpoint, sends each borrower a reminder (mock), and writes the result back to Convex.
3. **Error handler** (`n8n/workflows/error-handler.json`). Both workflows name it as their error workflow, so a failed run is logged instead of failing silently.

## Security and data-minimisation decisions

- **Signed webhooks, both ways.** Convex → n8n uses `N8N_WEBHOOK_SECRET`, n8n → Convex uses `AUTOMATION_API_SECRET`. The signature is HMAC-SHA256 over `timestamp.body`, sent as `X-LendLoop-Signature: sha256=…`. The receiving side compares in constant time and rejects timestamps more than five minutes off, which limits replays. Separate secrets mean a leak in one direction doesn't expose the other.
- **Secrets stay out of code.** Convex secrets are Convex environment variables. n8n reads its secrets from its own environment, and real senders would use n8n's credential store. The exported workflow JSON contains no secrets, only `$env.NAME` references.
- **Minimal payloads.** A notification carries the recipient's first name and email, the tool name, the dates and the other person's first name. No addresses, phone numbers, or the other person's email. The overdue endpoint returns only what a reminder needs. The public page returns only tool names and categories.
- **Minimal storage.** From Clerk, the app keeps only a first name and an email.
- **Idempotent write-backs.** Every automation record has an `idempotencyKey` (`notify:<loan>:<status>` or `remind:<loan>:<date>`) and a lookup index. A retried write-back updates the existing row instead of adding another, and a loan already reminded today drops out of the overdue list.
- **Retries and visible failures.** A failed notification is retried with exponential backoff (30 s, 1 min, 2 min, 4 min). After five attempts it's marked `failed`, logged, and shown on the loan in the app. Each event keeps the status and the person it was for, so a retry an hour later still tells the right one. The n8n HTTP nodes retry three times, and the error workflow catches anything left.
- **Validation on the server.** Text lengths, categories, date formats, past dates, loan length (30 days at most) and date clashes are all checked in Convex mutations.
- **Browser hardening.** `next.config.ts` sets `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`.

## Running it locally

You need Node 20+, a free Clerk account and a free Convex account. Docker is optional, for n8n.

```bash
npm install
cp .env.example .env.local
```

**1. Clerk.** Create an application. In the Clerk dashboard, open *Integrations* and turn on **Convex**. That makes Clerk issue tokens Convex accepts. Copy the publishable and secret keys into `.env.local`, and note your Frontend API URL (the issuer domain).

**2. Convex.**

```bash
npx convex dev          # creates a dev deployment, writes NEXT_PUBLIC_CONVEX_URL, regenerates convex/_generated
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-app.clerk.accounts.dev
```

**3. The app.** In another terminal:

```bash
npm run dev             # http://localhost:3000
```

Sign in once, then make yourself an admin with the `admin:setRole` command above.

**4. n8n.**

```bash
cp n8n/.env.example n8n/.env      # fill in the two secrets and your .convex.site URL
docker compose up -d              # http://localhost:5678
```

In n8n, import the three files in `n8n/workflows` (the error handler first) and activate them. Then point Convex at the webhook and share the secrets:

```bash
npx convex env set N8N_REQUEST_WEBHOOK_URL http://<host-reachable-from-convex>:5678/webhook/lendloop-loan-events
npx convex env set N8N_WEBHOOK_SECRET <same value as in n8n/.env>
npx convex env set AUTOMATION_API_SECRET <same value as in n8n/.env>
```

Convex runs in the cloud, so it can't reach `localhost`. For local testing, expose n8n with a tunnel (for example `cloudflared` or `ngrok`) or use n8n Cloud.

### Environment variables

| Name | Where | What for |
| --- | --- | --- |
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` | Convex deployment URL for the client |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | Clerk, browser side |
| `CLERK_SECRET_KEY` | `.env.local` | Clerk, server side (`proxy.ts`) |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex | Which Clerk issuer Convex trusts |
| `N8N_REQUEST_WEBHOOK_URL` | Convex | Where loan events are sent |
| `N8N_WEBHOOK_SECRET` | Convex and n8n | Signs Convex → n8n events |
| `AUTOMATION_API_SECRET` | Convex and n8n | Signs n8n → Convex requests |
| `CONVEX_SITE_URL` | n8n | Convex HTTP actions URL (`.convex.site`) |

### Tests and checks

```bash
npm test           # Convex functions with convex-test: access rules, clashes, signatures, idempotency
npm run test:e2e   # Playwright: the real UI in a browser, end to end
npm run test:n8n   # the workflows on a real n8n (needs Docker)
npm run typecheck
npm run build
```

CI runs all of them on every push (`.github/workflows/ci.yml`), and keeps the Playwright report when a test fails.

#### End-to-end tests (Playwright)

`e2e/lendloop.spec.ts` drives the app in Chromium the way people use it: signing in, listing and editing a tool, a borrower and an owner taking a loan from request to approval to return in two separate browsers, server validation messages reaching the form, and the admin tab staying hidden from everyone else.

They need no Clerk account, Convex deployment or secrets, so they run on every pull request:

- `npm run build:e2e` builds the app with `LENDLOOP_E2E=1`. In that build only, `next.config.ts` swaps `@clerk/nextjs` and the Convex React client for small stand-ins in `e2e/harness/`: a name-and-email sign-in, and a client that calls the backend over HTTP.
- `e2e/harness/backend.ts` is that backend. It runs **the app's real Convex functions** (schema validation, access rules, loan clash checks) in memory with `convex-test`, and every test starts from an empty database.
- The normal build doesn't include any of this; CI checks both.

The first run of these tests found a real bug: after sending a borrow request, the confirmation closed together with the form, so borrowers never saw it. It's fixed in `components/BrowseTools.tsx`.

#### The live demo

`npm run build:demo` bundles the same pages and components for GitHub Pages. `demo/app/worker.ts` runs the Convex functions with `convex-test` in a Web Worker, and plays n8n's part: it checks each webhook's signature, then shows the message n8n would send. `demo/app/async-context.ts` is a small `AsyncLocalStorage` for browsers, which `convex-test` needs. The build borrows a tool in the finished demo (`demo/app/check.mjs`) before publishing it.

To run the end-to-end tests, install a browser once with `npx playwright install chromium`, then `npm run test:e2e`.

## What I'd change for production

- **Real delivery.** Replace the mock nodes with an email provider or Slack, with credentials in n8n's credential store, and send per-user notification preferences along with each event.
- **Outbox with a dead-letter view.** `automationEvents` already works like an outbox. In production I'd add an admin screen to retry failed events, and alerting on the error workflow (Slack, PagerDuty).
- **Secret rotation.** Accept two secrets at once (current and next) so they can be rotated without downtime.
- **Time zones.** Dates are compared in UTC. A real version would store each person's time zone and send reminders in their morning.
- **Scale.** `browse` and the admin lists read whole tables. With real traffic I'd paginate, keep an `onLoan` flag on each tool, and keep Clerk users in sync through a Clerk webhook instead of a client call.
- **Audit log.** Record who approved, declined or removed what, for disputes.
- **Hosting.** Next.js on Vercel or AWS Amplify, Convex production deployment, n8n on a managed instance with persistent storage and backups, Sentry for errors, a stricter Content Security Policy, and rate limits on the HTTP endpoints.

## Notes

- `convex/_generated` is checked in so the project typechecks straight after cloning. `npx convex dev` regenerates it.
- Dates are stored as `YYYY-MM-DD` strings and both ends are inclusive.
