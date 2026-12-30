import { ADA, BACKEND, BEN, convex, expect, inDays, listTool, OLIVIA, signedInPage, test } from "./fixtures";

test("the public page lists tools by name and category only", async ({ page }) => {
  await listTool(OLIVIA, "Cordless drill", "Power tools", "18V, two batteries. Collect from Elm Street.");

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "LendLoop" })).toBeVisible();
  const card = page.locator(".card", { hasText: "Cordless drill" });
  await expect(card).toContainText("Power tools");
  // Owners and descriptions stay behind sign-in.
  await expect(page.getByText("Elm Street")).toHaveCount(0);
  await expect(page.getByText("Olivia")).toHaveCount(0);
});

test("a signed-out visitor is sent to sign in, then lands in the app", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveURL("/");

  await page.getByRole("button", { name: "Sign in to lend or borrow" }).click();
  const dialog = page.getByRole("dialog", { name: "Test sign-in" });
  await dialog.getByLabel("Name").fill("Ben Ortiz");
  await dialog.getByLabel("Email").fill("ben@example.com");
  await dialog.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL("/app");
  await expect(page.getByText("Hi Ben")).toBeVisible();
  await expect(page.getByRole("button", { name: "Admin" })).toHaveCount(0);
});

test("an owner lists, edits and removes a tool", async ({ browser }) => {
  const page = await signedInPage(browser, OLIVIA);
  await page.getByRole("button", { name: "My listings" }).click();

  await page.getByLabel("Name").fill("Ladder");
  await page.getByLabel("Category").selectOption("Garden");
  await page.getByLabel("Short description").fill("3 m aluminium ladder.");
  await page.getByRole("button", { name: "List tool" }).click();

  const card = page.locator(".card", { hasText: "Ladder" });
  await expect(card).toContainText("Garden · Good");
  await expect(card).toContainText("Available");

  await card.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("heading", { name: "Edit Ladder" })).toBeVisible();
  await page.getByLabel("Name").fill("Extension ladder");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".card", { hasText: "Extension ladder" })).toBeVisible();

  await page.locator(".card", { hasText: "Extension ladder" }).getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByText("You haven't listed anything yet.")).toBeVisible();
});

test("the server's own validation message reaches the form", async ({ browser }) => {
  const page = await signedInPage(browser, OLIVIA);
  await page.getByRole("button", { name: "My listings" }).click();

  // The browser only checks that the field isn't empty; the server rejects whitespace.
  await page.getByLabel("Name").fill("   ");
  await page.getByLabel("Short description").fill("Something");
  await page.getByRole("button", { name: "List tool" }).click();

  await expect(page.locator(".error")).toHaveText("Name can't be empty.");
});

test("borrowing a tool from request to return, across two people", async ({ browser }) => {
  await listTool(OLIVIA, "Cordless drill");
  const ben = await signedInPage(browser, BEN);
  const olivia = await signedInPage(browser, OLIVIA);

  // Ben asks to borrow the drill.
  const drill = ben.locator(".card", { hasText: "Cordless drill" });
  await expect(drill).toContainText("lent by Olivia");
  await drill.getByRole("button", { name: "Request to borrow" }).click();
  // Starting today, so the approved loan makes the drill unavailable straight away.
  await drill.getByLabel("From").fill(inDays(0));
  await drill.getByLabel("To").fill(inDays(2));
  await drill.getByRole("button", { name: "Send request" }).click();
  await expect(drill.getByText("Request sent.")).toBeVisible();

  await ben.getByRole("button", { name: "My requests" }).click();
  const request = ben.locator(".card", { hasText: "Cordless drill" });
  await expect(request).toContainText("Waiting for the owner");
  await expect(request).toContainText("Ben borrowing from Olivia");

  // Olivia approves it; Ben sees the change without reloading.
  await olivia.getByRole("button", { name: "Incoming requests" }).click();
  const incoming = olivia.locator(".card", { hasText: "Cordless drill" });
  await incoming.getByRole("button", { name: "Approve" }).click();
  await expect(incoming).toContainText("Approved");
  await expect(request).toContainText("Approved");
  await expect(request.getByRole("button", { name: "Withdraw request" })).toHaveCount(0);

  // The drill shows as on loan to everyone.
  await ben.getByRole("button", { name: "All tools" }).click();
  await expect(drill).toContainText("On loan");

  // Olivia marks it returned.
  await incoming.getByRole("button", { name: "Mark returned" }).click();
  await expect(incoming).toContainText("Returned");
  await expect(drill).toContainText("Available");
});

test("searching by date shows what is free on those days", async ({ browser }) => {
  const tent = await listTool(OLIVIA, "Four-person tent", "Camping");
  await convex("mutation", "users:store", {}, ADA);
  const loan = await convex("mutation", "loans:request", { toolId: tent, startDate: inDays(5), endDate: inDays(8) }, ADA);
  await convex("mutation", "loans:approve", { loanId: loan }, OLIVIA);
  const ben = await signedInPage(browser, BEN);
  const card = ben.locator(".card", { hasText: "Four-person tent" });

  // Free today, but not next week.
  await expect(card).toContainText("Available");
  await ben.getByLabel("Needed from").fill(inDays(6));
  await expect(card).toContainText("On loan until");
  await ben.getByLabel("Needed from").fill(inDays(9));
  await expect(card).toContainText("Available");

  // The request starts from the dates searched for.
  await card.getByRole("button", { name: "Request to borrow" }).click();
  await expect(card.getByLabel("From")).toHaveValue(inDays(9));
});

test("a request with the end date before the start shows the server's reason", async ({ browser }) => {
  await listTool(OLIVIA, "Hedge trimmer", "Garden");
  const ben = await signedInPage(browser, BEN);

  const card = ben.locator(".card", { hasText: "Hedge trimmer" });
  await card.getByRole("button", { name: "Request to borrow" }).click();
  await card.getByLabel("From").fill(inDays(5));
  await card.getByLabel("To").fill(inDays(2));
  await card.getByRole("button", { name: "Send request" }).click();

  await expect(card.locator(".notice")).toHaveText("The end date must be on or after the start date.");
});

test("owners can't request their own tools", async ({ browser }) => {
  await listTool(OLIVIA, "Cordless drill");
  const olivia = await signedInPage(browser, OLIVIA);

  const card = olivia.locator(".card", { hasText: "Cordless drill" });
  await expect(card).toBeVisible();
  await expect(card.getByRole("button", { name: "Request to borrow" })).toHaveCount(0);
});

test("only admins see the admin tab, and an admin can remove a listing", async ({ browser }) => {
  await listTool(OLIVIA, "Pressure washer", "Cleaning");
  await listTool(ADA, "Spare tool");
  await fetch(`${BACKEND}/internal`, {
    method: "POST",
    body: JSON.stringify({ name: "admin:setRole", args: { email: ADA.email, role: "admin" } }),
  });

  const olivia = await signedInPage(browser, OLIVIA);
  await expect(olivia.getByRole("button", { name: "Admin" })).toHaveCount(0);

  const ada = await signedInPage(browser, ADA);
  await ada.getByRole("button", { name: "Admin" }).click();
  await expect(ada.getByRole("heading", { name: "All listings" })).toBeVisible();

  await ada.locator("li", { hasText: "Pressure washer" }).getByRole("button", { name: "Remove" }).click();
  await ada.getByRole("button", { name: "Yes, remove" }).click();

  await olivia.goto("/");
  await expect(olivia.getByText("Spare tool")).toBeVisible();
  await expect(olivia.getByText("Pressure washer")).toHaveCount(0);
});
