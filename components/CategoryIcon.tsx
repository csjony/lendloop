import {
  BrushCleaning,
  CookingPot,
  Drill,
  Hammer,
  Package,
  Sprout,
  Tent,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
import type { Category } from "@/convex/lib/constants";

/** Lucide has no ladder, so this one is drawn on the same 24-unit grid. */
function Ladder({ size = 24, strokeWidth = 2, ...rest }: LucideProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...rest}>
      <path d="M8 3 6 21M16 3l2 18M7.6 7h8.8M7.2 11h9.6M6.7 15h10.6M6.3 19h11.4" />
    </svg>
  );
}

const ICONS: Record<Category, LucideIcon | typeof Ladder> = {
  Garden: Sprout,
  "Power tools": Drill,
  "Hand tools": Hammer,
  Ladders: Ladder,
  Cleaning: BrushCleaning,
  Kitchen: CookingPot,
  Camping: Tent,
  Other: Package,
};

const TONE: Record<Category, string> = {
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
  const Icon = ICONS[category];
  return (
    <span className={`cat-tile tone-${TONE[category]}`} style={{ width: size, height: size }} aria-hidden="true">
      <Icon size={size * 0.52} strokeWidth={1.9} />
    </span>
  );
}

/** The picture band on top of a tool card. */
export function CategoryArt({ category }: { category: Category }) {
  const Icon = ICONS[category];
  return (
    <div className={`tool-art tone-${TONE[category]}`} aria-hidden="true">
      <Icon className="ghost" size={150} strokeWidth={0.9} />
      <Icon size={58} strokeWidth={1.5} />
    </div>
  );
}

const shortDate = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
/** "Fri 1 Jan" for a YYYY-MM-DD date. */
export const dayLabel = (iso: string) => shortDate.format(new Date(`${iso}T00:00:00`));

/** "Wed 23 Dec to Fri 25 Dec · 3 days" for a loan's dates (YYYY-MM-DD). */
export function dateRange(start: string, end: string): string {
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
  if (days === 1) return `${dayLabel(start)} · 1 day`;
  return `${dayLabel(start)} to ${dayLabel(end)} · ${days} days`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
