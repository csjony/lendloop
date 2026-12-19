import { test as base, expect, type Browser, type Page } from "@playwright/test";

export const BACKEND = "http://localhost:3210";

export type Person = { name: string; email: string };
export const OLIVIA: Person = { name: "Olivia Lane", email: "olivia@example.com" };
export const BEN: Person = { name: "Ben Ortiz", email: "ben@example.com" };
export const ADA: Person = { name: "Ada Park", email: "ada@example.com" };

/** Calls a Convex function on the test backend as someone, for setting up data quickly. */
export async function convex(kind: "query" | "mutation", name: string, args: object, as?: Person) {
  const res = await fetch(`${BACKEND}/call`, {
    method: "POST",
    body: JSON.stringify({ kind, name, args, identity: as ? { ...as, subject: as.email } : null }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(body));
  return body.value;
}

export async function listTool(owner: Person, name: string, category = "Power tools", description = "Works well.") {
  await convex("mutation", "users:store", {}, owner);
  return convex("mutation", "tools:create", { name, category, condition: "Good", description }, owner);
}

/** Opens the app signed in as someone, in a browser context of their own. */
export async function signedInPage(browser: Browser, person: Person): Promise<Page> {
  const context = await browser.newContext();
  await context.addInitScript((identity) => {
    window.localStorage.setItem("lendloop-e2e-identity", JSON.stringify(identity));
  }, { ...person, subject: person.email });
  const page = await context.newPage();
  await page.goto("/app");
  await expect(page.getByText(`Hi ${person.name.split(" ")[0]}`)).toBeVisible();
  return page;
}

/** A date string `days` from today, in the browser's format for <input type="date">. */
export function inDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export const test = base.extend({});
test.beforeEach(async () => {
  await fetch(`${BACKEND}/reset`, { method: "POST" });
});

export { expect };
