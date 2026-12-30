// Must load before convex-test: it reads process.env, and patches globals it finds.
// The secrets only sign messages between two parts of this page.
(globalThis as Record<string, unknown>).process = {
  env: {
    N8N_REQUEST_WEBHOOK_URL: "https://n8n.demo.invalid/webhook/lendloop-loan-events",
    N8N_WEBHOOK_SECRET: "demo-page-only",
    AUTOMATION_API_SECRET: "demo-page-only-too",
  },
};
export {};
