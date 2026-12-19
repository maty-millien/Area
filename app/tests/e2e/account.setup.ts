import { expect, test } from "@playwright/test"

test("sign in with the demo account", async ({ page }) => {
  await page.goto("/sign-in")
  await page.getByLabel("Email").fill(process.env.E2E_EMAIL ?? "")
  await page.getByLabel("Password").fill(process.env.E2E_PASSWORD ?? "")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(
    page.getByRole("heading", { level: 1, name: "Workflows" })
  ).toBeVisible()
  await page.context().storageState({ path: "test-results/.auth/demo.json" })
})
