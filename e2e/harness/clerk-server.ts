// Stands in for "@clerk/nextjs/server" in end-to-end builds. Pages still gate on the
// client side (app/app/page.tsx), and the backend still checks identity on every call.
import { NextResponse, type NextRequest } from "next/server";

type Handler = (auth: { protect: () => Promise<void> }, req: NextRequest) => Promise<void> | void;

export function clerkMiddleware(handler: Handler) {
  const auth = Object.assign(async () => ({ userId: null }), { protect: async () => {} });
  return async (req: NextRequest) => {
    await handler(auth, req);
    return NextResponse.next();
  };
}

export function createRouteMatcher(patterns: string[]) {
  const regexes = patterns.map((p) => new RegExp(`^${p}$`));
  return (req: NextRequest) => regexes.some((r) => r.test(req.nextUrl.pathname));
}
