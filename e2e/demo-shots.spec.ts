// Screenshots for the demo site, taken from the real app running against the in-memory test
// backend (the same Convex functions, no Clerk or Convex accounts). Only runs with DEMO_SHOTS set:
//   DEMO_SHOTS=site/shots npx playwright test e2e/demo-shots.spec.ts
import { ADA, BEN, convex, expect, inDays, listTool, OLIVIA, signedInPage, test } from "./fixtures";

const out = process.env.DEMO_SHOTS;
test.skip(!out, "only for the demo site");

test("demo screenshots", async ({ browser, page }) => {
  await listTool(OLIVIA, "Cordless drill", "Power tools", "18V, two batteries.");
  await listTool(OLIVIA, "Tile cutter", "Power tools", "Cuts up to 60 cm tiles.");
  await listTool(BEN, "Hedge trimmer", "Garden", "Electric, 50 cm blade.");
  await listTool(BEN, "Camping stove", "Camping", "Two burners, gas not included.");
  await listTool(ADA, "Pressure washer", "Garden", "Great for patios.");
  await listTool(ADA, "Stud finder", "Hand tools", "Also finds live wires.");
  await convex("mutation", "users:store", {}, BEN);

  await page.setViewportSize({ width: 1280, height: 820 });
  await page.goto("/");
  await expect(page.locator(".card", { hasText: "Pressure washer" })).toBeVisible();
  await page.screenshot({ path: `${out}/public.png` });

  const ben = await signedInPage(browser, BEN);
  await ben.setViewportSize({ width: 1280, height: 820 });
  const drill = ben.locator(".card", { hasText: "Cordless drill" });
  await drill.getByRole("button", { name: "Request to borrow" }).click();
  await drill.getByLabel("From").fill(inDays(1));
  await drill.getByLabel("To").fill(inDays(3));
  await ben.screenshot({ path: `${out}/request.png` });
  await drill.getByRole("button", { name: "Send request" }).click();
  await expect(drill.getByText("Request sent.")).toBeVisible();

  const olivia = await signedInPage(browser, OLIVIA);
  await olivia.setViewportSize({ width: 1280, height: 820 });
  await olivia.getByRole("button", { name: "Incoming requests" }).click();
  const incoming = olivia.locator(".card", { hasText: "Cordless drill" });
  await expect(incoming).toContainText("Waiting");
  await olivia.screenshot({ path: `${out}/incoming.png` });
  await incoming.getByRole("button", { name: "Approve" }).click();
  await expect(incoming).toContainText("Approved");

  await ben.getByRole("button", { name: "My requests" }).click();
  const mine = ben.locator(".card", { hasText: "Cordless drill" });
  await expect(mine).toContainText("Approved");
  // Both loan events (requested, approved) reach the stand-in webhook and show as sent.
  await expect(mine.getByText(/Notification sent/)).toHaveCount(2, { timeout: 15_000 });
  await ben.screenshot({ path: `${out}/approved.png` });
});
