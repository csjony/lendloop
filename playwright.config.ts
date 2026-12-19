import { defineConfig, devices } from "@playwright/test";

const BACKEND_PORT = 3210;
const APP_PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  // Every test resets the one shared in-memory backend, so tests run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${APP_PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Lets a machine without Playwright's own browser download use a local Chromium.
        launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
          ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
          : {},
      },
    },
  ],
  webServer: [
    {
      command: "npx tsx e2e/harness/backend.ts",
      url: `http://localhost:${BACKEND_PORT}/health`,
      env: { E2E_BACKEND_PORT: String(BACKEND_PORT) },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npm run build:e2e && npx next start -p ${APP_PORT}`,
      url: `http://localhost:${APP_PORT}`,
      env: {
        LENDLOOP_E2E: "1",
        NEXT_PUBLIC_E2E_BACKEND_URL: `http://localhost:${BACKEND_PORT}`,
        NEXT_TELEMETRY_DISABLED: "1",
      },
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
