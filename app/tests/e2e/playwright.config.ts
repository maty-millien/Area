import { defineConfig, devices } from "@playwright/test"

const ci = !!process.env.CI

const session = "test-results/.auth/demo.json"

export default defineConfig({
  testDir: ".",
  testMatch: "*.e2e.ts",
  outputDir: "test-results",
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.E2E_WEB_URL,
    locale: "en-US",
    trace: "retain-on-failure"
  },
  projects: [
    { name: "account", testMatch: "account.setup.ts" },
    ...(["light", "dark"] as const).flatMap(colorScheme =>
      (["Desktop Chrome", "Pixel 7"] as const).map(device => ({
        name: `${device === "Pixel 7" ? "mobile" : "desktop"} ${colorScheme}`,
        dependencies: ["account"],
        use: { ...devices[device], colorScheme, storageState: session }
      }))
    )
  ]
})
