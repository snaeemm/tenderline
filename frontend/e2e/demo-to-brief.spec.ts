import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

// One journey: open the demo -> inspect evidence -> correct a value with a reason -> approve facts
// -> draft brief (template, no LLM needed) -> edit -> export Markdown.
test("open demo through exporting a reviewed brief", async ({ page }) => {
  const shots = process.env.SCREENSHOT_DIR;
  await page.goto("/");
  await page.getByTestId("reviewer-name").fill("E2E Reviewer");
  // fresh demo so the test is repeatable
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(page.getByTestId("tender-name")).toContainText("Demo");
  await expect(page.getByTestId("overview-cards")).toContainText("Not like-for-like");
  await page.getByTestId("start-review").click();
  await expect(page.getByTestId("review-flow")).toContainText("1 of");
  await page.getByTestId("flow-next").click();
  await expect(page.getByTestId("review-flow")).toContainText("2 of");
  await page.getByRole("button", { name: "Exit review" }).click();
  await page.getByTestId("tab-compare").click();
  const grid = page.getByTestId("comparison-grid");
  await expect(grid).toContainText("Falcon Fleet Services LLC");
  await expect(grid).toContainText("Scope gap");
  await expect(grid).toContainText("Bid says 117,000.00"); // Gulf Axle VAT mismatch
  await expect(page.getByTestId("review-queue")).toContainText("VAT");
  if (shots) await page.screenshot({ path: `${shots}/1-comparison.png` });

  // open Falcon's (unverified) base price evidence by clicking the cell
  const falconCol = await grid.locator("thead th").filter({ hasText: "Falcon" }).first();
  await expect(falconCol).toBeVisible();
  const cell = grid.locator('td[data-field="base_price_aed"]').first();
  await cell.click();
  const drawer = page.getByTestId("evidence-drawer");
  await expect(drawer).toContainText("Base price");
  await expect(drawer.getByTestId("drawer-page")).toContainText("Page 3");
  await expect(drawer.getByTestId("highlight-box").first()).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/2-evidence.png` });

  // correct it with a reason
  await drawer.getByTestId("correct-field").click();
  await drawer.getByTestId("correct-value").fill("1,850,000.00");
  await drawer.getByTestId("correct-reason").fill("Subtotal excluding VAT row on p.3 reads 1,850,000.00");
  await drawer.getByTestId("save-correction").click();
  await expect(drawer.getByTestId("drawer-value")).toContainText("1,850,000.00");
  await expect(drawer.getByTestId("field-history")).toContainText("E2E Reviewer");

  // keyboard: Escape closes the drawer; Enter reopens from the focused cell
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await cell.focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("evidence-drawer")).toBeVisible();
  await page.keyboard.press("Escape");

  // approve verified facts for every bid
  for (const btn of await page.getByRole("button", { name: "Approve verified facts" }).all()) await btn.click();
  await expect(grid.getByLabel("approved").first()).toBeVisible();

  // brief
  await page.getByTestId("tab-brief").click();
  await page.getByTestId("generate-brief").click();
  await page.getByTestId("edit-summary").click();
  const summary = page.getByTestId("brief-summary");
  await expect(summary).toHaveValue(/Like-for-like comparability/);
  await summary.fill((await summary.inputValue()) + "\n\nReviewer note: brief checked by E2E Reviewer.");
  await page.getByTestId("save-brief").click();
  await expect(page.getByTestId("save-brief")).toBeDisabled();
  if (shots) await page.screenshot({ path: `${shots}/3-brief.png` });

  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-brief").click()]);
  const md = readFileSync(await dl.path(), "utf8");
  expect(md).toContain("Reviewer note: brief checked by E2E Reviewer.");
  expect(md).toContain("Subtotal excluding VAT row on p.3 reads 1,850,000.00"); // audit trail in export
  expect(md).toContain("not an award decision");
  expect(md).toContain("Not commissioned");
});
