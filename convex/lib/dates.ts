import { ConvexError } from "convex/values";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today's date in UTC as YYYY-MM-DD. */
export function today(now: number = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function assertIsoDate(value: string, label: string): void {
  const at = Date.parse(`${value}T00:00:00Z`);
  // Parsing accepts 31 February and quietly moves it to March, so check it reads back the same.
  if (!ISO_DATE.test(value) || Number.isNaN(at) || today(at) !== value) {
    throw new ConvexError(`${label} must be a date like 2026-12-31.`);
  }
}

/**
 * The last day a loan keeps its tool. One that is late still has it today, whatever the
 * agreed date was, so nobody else can be promised it until it is back.
 */
export function heldUntil(endDate: string, now: string = today()): string {
  return endDate < now ? now : endDate;
}

/** True when two inclusive date ranges share at least one day. */
export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}
