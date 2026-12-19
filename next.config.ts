import type { NextConfig } from "next";

// LENDLOOP_E2E=1 builds the app for Playwright: Clerk and the Convex client are swapped for
// small stand-ins in e2e/harness, which call the real Convex functions running in memory.
// Normal builds are untouched.
const e2e = process.env.LENDLOOP_E2E === "1";

const nextConfig: NextConfig = {
  distDir: e2e ? ".next-e2e" : ".next",
  ...(e2e && {
    turbopack: {
      resolveAlias: {
        "@clerk/nextjs": "./e2e/harness/clerk.tsx",
        "@clerk/nextjs/server": "./e2e/harness/clerk-server.ts",
        "convex/react": "./e2e/harness/convex-react.tsx",
        "convex/react-clerk": "./e2e/harness/convex-react-clerk.tsx",
      },
    },
  }),
  // Basic hardening headers. The app has no iframes, so framing is denied outright.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
