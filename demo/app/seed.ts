import type { Category, Condition } from "../../convex/lib/constants";

// Four made-up neighbours and what they lend.
export const PEOPLE = {
  ben: { name: "Ben Ortiz", email: "ben@example.com", note: "borrows and lends" },
  olivia: { name: "Olivia Lane", email: "olivia@example.com", note: "Trusted Lender" },
  marcus: { name: "Marcus Webb", email: "marcus@example.com", note: "new here" },
  ada: { name: "Ada Park", email: "ada@example.com", note: "admin" },
} as const;
export type PersonId = keyof typeof PEOPLE;

export const TOOLS: [PersonId, string, Category, Condition, string][] = [
  ["olivia", "Cordless drill", "Power tools", "Good", "18V with two batteries and a full set of bits."],
  ["ada", "Pressure washer", "Cleaning", "Good", "Brings a patio back in an afternoon. Hose included."],
  ["olivia", "Extension ladder", "Ladders", "Good", "Reaches 4.5 m and still fits in a small car."],
  ["ben", "Camping stove", "Camping", "Good", "Two burners. Bring your own gas."],
  ["marcus", "Tile cutter", "Power tools", "New", "Cuts up to 60 cm. Used on one bathroom."],
  ["ada", "Carpet cleaner", "Cleaning", "Good", "Comes with two bottles of shampoo."],
  ["ben", "Hedge trimmer", "Garden", "Good", "Electric, 50 cm blade, 10 m lead."],
  ["olivia", "Four-person tent", "Camping", "Good", "Pitched twice, dry and complete."],
  ["ada", "Socket set", "Hand tools", "Fair", "94 pieces. The 10 mm is still there."],
  ["ben", "Pasta machine", "Kitchen", "Good", "Hand-cranked, with three cutters."],
  ["marcus", "Orbital sander", "Power tools", "Good", "With a pack of 80 and 120 grit discs."],
  ["olivia", "Folding workbench", "Other", "Good", "Clamps, and folds flat for the car."],
];
