// Opens the built demo in a browser and borrows a tool, before it is published.
//   node demo/app/check.mjs <built folder>
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium, expect } from "@playwright/test";

const dir = process.argv[2] ?? "site";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  const file = req.url === "/" ? "index.html" : req.url.split("?")[0];
  try {
    const body = readFileSync(join(dir, file));
    res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, r));

const browser = await chromium.launch();
const page = await browser.newPage();
const problems = [];
page.on("pageerror", (e) => problems.push(e.message));
page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
await page.goto(`http://localhost:${server.address().port}/`);

const drill = page.locator(".card", { hasText: "Cordless drill" });
await drill.getByRole("button", { name: "Request to borrow" }).click();
await drill.getByRole("button", { name: "Send request" }).click();
await expect(drill.getByText("Request sent.")).toBeVisible();
await page.getByRole("button", { name: "Olivia" }).click();
await page.getByRole("button", { name: "Incoming requests" }).click();
await drill.getByRole("button", { name: "Approve" }).click();
await expect(drill).toContainText("Approved");
await page.getByRole("button", { name: /Messages sent/ }).click();
await expect(page.getByText("Olivia said yes to lending you the cordless drill")).toBeVisible();
await page.getByRole("button", { name: "Run the morning overdue check" }).click();
await expect(page.getByText(/The carpet cleaner was due back 2 days ago/)).toBeVisible();

await browser.close();
server.close();
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("Demo works: asked, approved, messages and reminder sent.");
