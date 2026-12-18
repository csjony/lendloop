import { ConvexError } from "convex/values";

/** Shows the server's own message for rule violations, and a plain fallback otherwise. */
export function errorMessage(err: unknown): string {
  if (err instanceof ConvexError) return String(err.data);
  return "Something went wrong. Please try again.";
}
