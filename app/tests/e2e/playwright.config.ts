import { defineConfig, devices } from "@playwright/test"

export default defineConfig({
  testMatch: "*.e2e.ts",
  reporter: "list",
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: process.env.E2E_WEB_URL, locale: "en-US" },
  projects: (["light", "dark"] as const).flatMap(colorScheme =>
    (["Desktop Chrome", "Pixel 7"] as const).map(device => ({
      name: `${device === "Pixel 7" ? "mobile" : "desktop"} ${colorScheme}`,
      use: { ...devices[device], colorScheme }
    }))
  )
})
