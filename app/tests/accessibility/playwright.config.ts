import { defineConfig, devices } from "@playwright/test"

export default defineConfig({
  testMatch: ["screens.ts", "languages.ts"],
  reporter: "list",
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: process.env.ACCESSIBILITY_WEB_URL, locale: "en-US" },
  projects: (["light", "dark"] as const).flatMap(colorScheme =>
    (["Desktop Chrome", "Pixel 7"] as const).map(device => ({
      name: `${device === "Pixel 7" ? "mobile" : "desktop"} ${colorScheme}`,
      use: { ...devices[device], colorScheme }
    }))
  )
})
