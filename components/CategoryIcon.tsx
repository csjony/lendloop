import type { Category } from "@/convex/lib/constants";

// Simple line icons, one per category, drawn on a tinted tile.
const PATHS: Record<Category, string> = {
  Garden: "M12 21v-8m0 0c-4 0-7-3-7-7 4 0 7 3 7 7Zm0 0c0-4 3-7 7-7 0 4-3 7-7 7Z",
  "Power tools": "M3 8h11l2 2h4v3h-4l-2 2H9l-1 6H5l1-6H3V8Zm11 0V5",
  "Hand tools": "M14.5 3.5a4 4 0 0 0-5 5L3 15l3 3 6.5-6.5a4 4 0 0 0 5-5l-2.5 2.5-2-.5-.5-2 2.5-2.5Z",
  Ladders: "M7 3v18M17 3v18M7 7h10M7 11h10M7 15h10M7 19h10",
  Cleaning: "M9 3h6v4l2 3v11H7V10l2-3V3Zm-2 9h10",
  Kitchen: "M4 11h16v2a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7v-2Zm4-3c0-2 2-2 2-4m4 4c0-2 2-2 2-4",
  Camping: "M12 4 3 20h18L12 4Zm0 0v16m-3 0 3-6 3 6",
  Other: "M4 8l8-4 8 4v8l-8 4-8-4V8Zm0 0 8 4 8-4m-8 4v8",
};

export const CATEGORY_TONE: Record<Category, string> = {
  Garden: "green",
  "Power tools": "amber",
  "Hand tools": "blue",
  Ladders: "slate",
  Cleaning: "teal",
  Kitchen: "rose",
  Camping: "olive",
  Other: "violet",
};

export default function CategoryIcon({ category, size = 44 }: { category: Category; size?: number }) {
  return (
    <span className={`cat-tile tone-${CATEGORY_TONE[category]}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={size * 0.55} height={size * 0.55} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={PATHS[category]} />
      </svg>
    </span>
  );
}

/** "Wed 23 Dec – Fri 25 Dec · 3 days" for a loan's dates (YYYY-MM-DD). */
export function dateRange(start: string, end: string): string {
  const fmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const a = new Date(`${start}T00:00:00`);
  const b = new Date(`${end}T00:00:00`);
  const days = Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
  return `${fmt.format(a)} – ${fmt.format(b)} · ${days} day${days === 1 ? "" : "s"}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
