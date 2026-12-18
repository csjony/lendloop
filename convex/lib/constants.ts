// Shared by the Convex schema and the UI, so both use the same lists.
export const CATEGORIES = [
  "Garden",
  "Power tools",
  "Hand tools",
  "Ladders",
  "Cleaning",
  "Kitchen",
  "Camping",
  "Other",
] as const;

export const CONDITIONS = ["New", "Good", "Fair", "Worn"] as const;

export type Category = (typeof CATEGORIES)[number];
export type Condition = (typeof CONDITIONS)[number];
