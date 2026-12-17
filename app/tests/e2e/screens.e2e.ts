import { expect, type Page, test } from "@playwright/test"

import { expectAccessible } from "./axe"

const openWorkflow = async (page: Page, name: string) => {
  await page.goto("/")
  await page.getByRole("link", { name, exact: true }).click()
}

const openRun = async (page: Page, name: string, status: string) => {
  await openWorkflow(page, name)
  await page.getByRole("link", { name: status }).first().click()
  await page.waitForURL("**/runs/*")
}

const weather = "Météo de Montpellier"
const github = "CI cassée sur main"

const signedIn: {
  screen: string
  title: string
  open: (page: Page) => Promise<unknown>
}[] = [
  { screen: "workflows", title: "Workflows", open: page => page.goto("/") },
  {
    screen: "workflow",
    title: github,
    open: page => openWorkflow(page, github)
  },
  {
    screen: "run succeeded",
    title: weather,
    open: page => openRun(page, weather, "Succeeded")
  },
  {
    screen: "run failed",
    title: github,
    open: page => openRun(page, github, "Failed")
  },
  { screen: "inbox", title: "Inbox", open: page => page.goto("/inbox") },
  {
    screen: "settings",
    title: "Settings",
    open: page => page.goto("/settings")
  },
  {
    screen: "new workflow",
    title: "New workflow",
    open: page => page.goto("/workflows/new")
  },
  {
    screen: "edit workflow",
    title: "Edit workflow",
    open: async page => {
      await openWorkflow(page, github)
      await page.getByRole("button", { name: "Edit" }).click()
    }
  }
]

const signedOut = [
  { screen: "sign in", title: "Welcome back", path: "/sign-in" },
  { screen: "sign up", title: "Create an account", path: "/sign-up" }
]

const scan = async (page: Page, screen: string, title: string) => {
  await expect(
    page.getByRole("heading", { level: 1, name: title })
  ).toBeVisible()
  await expect(page.getByText("Loading", { exact: false })).toHaveCount(0)
  await expectAccessible(page, screen)
}

for (const { screen, title, open } of signedIn)
  test(screen, async ({ page }) => {
    await open(page)
    await scan(page, screen, title)
  })

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  for (const { screen, title, path } of signedOut)
    test(screen, async ({ page }) => {
      await page.goto(path)
      await scan(page, screen, title)
    })
})
