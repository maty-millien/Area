import { readFile } from "node:fs/promises"

import { type Browser, expect, type Page, test } from "@playwright/test"
import { createInstance } from "i18next"

import en from "@/src/i18n/locales/en.json"
import fr from "@/src/i18n/locales/fr.json"
import { scan } from "@/tests/accessibility/scan"

const translate = createInstance()
void translate.init({
  resources: { en: { translation: en }, fr: { translation: fr } },
  interpolation: { escapeValue: false }
})

const sameInBoth = new Set([
  "AREA",
  "English",
  "Français",
  "Workflows",
  "Workflows · AREA",
  "Condition",
  "Gmail",
  "GitHub",
  "Discord"
])

const names = { en: "English", fr: "Français" }

const pick = async (page: Page, language: "en" | "fr") => {
  await page.getByRole("radio", { name: names[language] }).click()
  await expect(page.locator("html")).toHaveAttribute("lang", language)
}

const confirmationCode = async (email: string) => {
  const read = async () => {
    const log = await readFile(process.env.ACCESSIBILITY_SERVER_LOG ?? "")
    return log.toString().split(`Confirm ${email}: `)[1]?.slice(0, 6) ?? ""
  }
  await expect.poll(read).toMatch(/^\d{6}$/)
  return read()
}

const readableTexts = (page: Page) =>
  page.evaluate(() => {
    const texts = [document.title]
    const walker = document.createTreeWalker(document.body)
    while (walker.nextNode()) {
      const node = walker.currentNode
      const element = node instanceof Element ? node : node.parentElement
      if (!element?.checkVisibility({ visibilityProperty: true })) continue
      if (node === element)
        for (const name of ["aria-label", "placeholder", "alt", "title"])
          texts.push(element.getAttribute(name) ?? "")
      else if (node instanceof Text) texts.push(node.data)
    }
    return texts.map(text => text.trim()).filter(text => /\p{L}/u.test(text))
  })

const followMainFlow = async (browser: Browser, language: "en" | "fr") => {
  const t = translate.getFixedT(language)
  const context = await browser.newContext({
    locale: language === "en" ? "fr-FR" : "en-US"
  })
  const page = await context.newPage()
  const button = (name: string | RegExp) => page.getByRole("button", { name })
  const field = (label: string) =>
    page.getByLabel(label, { exact: true }).filter({ visible: true })
  const texts = new Set<string>()
  const check = async (title: string) => {
    await scan(page, title)
    await expect(page.locator("html")).toHaveAttribute("lang", language)
    for (const text of await readableTexts(page)) texts.add(text)
  }

  await page.goto("/sign-in")
  await pick(page, language)
  await check(t("auth.signIn.title"))
  await page.reload()
  await check(t("auth.signIn.title"))
  await page.getByRole("link", { name: t("auth.signIn.createOne") }).click()
  await check(t("auth.signUp.title"))

  const email = `${crypto.randomUUID()}@area.example`
  await field(t("auth.name")).fill("Ada")
  await field(t("auth.email")).fill("ada@area")
  await field(t("auth.password")).fill("a-long-enough-password")
  await button(t("auth.signUp.submit")).click()
  await expect(field(t("auth.email"))).toBeFocused()
  await check(t("auth.signUp.title"))
  await field(t("auth.email")).fill(email)
  await button(t("auth.signUp.submit")).click()
  await check(t("auth.checkEmail"))
  await field(t("auth.code")).fill(await confirmationCode(email))
  await button(t("auth.verify")).click()

  await check(t("workflows.title"))
  await button(t("workflows.fromTemplate")).click()
  await check(t("builder.newTitle"))
  await button(new RegExp(`^${t("builder.templates.blank")}`)).click()
  await check(t("builder.newTitle"))
  await button(t("builder.addStep")).click()
  await check(t("builder.newTitle"))
  await page.goto("/workflows/new")
  await button(new RegExp(`^${t("builder.templates.frost")}`)).click()
  await button(t("builder.templates.apply")).click()
  await check(t("builder.newTitle"))
  await button(t("builder.create")).click()
  await expect(page.getByRole("alert")).toContainText(t("builder.created"))
  await check(t("run.editWorkflow"))
  await context.close()
  return [...texts].map(text => text.replaceAll(email, ""))
}

test("the main flow has no text left in the other language", async ({
  browser
}) => {
  test.slow()
  const [english, french] = await Promise.all([
    followMainFlow(browser, "en"),
    followMainFlow(browser, "fr")
  ])
  const shared = english.filter(text => french.includes(text))
  expect(shared.filter(text => !sameInBoth.has(text))).toEqual([])
})

test("an error follows the language chosen after it", async ({ page }) => {
  await page.goto("/sign-in")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await pick(page, "fr")
  await expect(page.getByText("Saisissez votre e-mail")).toBeVisible()
  await page.getByLabel("E-mail").fill("demo@area.example")
  await page.getByLabel("Mot de passe").fill("not-the-password")
  await page.getByRole("button", { name: "Se connecter" }).click()
  await expect(page.getByRole("alert")).toContainText("incorrect")
  await pick(page, "en")
  await expect(page.getByRole("alert")).toContainText("Wrong email or password")
})

test("the language is chosen with the keyboard", async ({ page }) => {
  await page.goto("/sign-in")
  await page.getByRole("radio", { name: "English" }).focus()
  await page.keyboard.press("ArrowRight")
  const french = page.getByRole("radio", { name: "Français" })
  await expect(french).toBeFocused()
  await expect(french).toBeChecked()
  await expect(french).toHaveAttribute("lang", "fr")
  await expect(page.locator("html")).toHaveAttribute("lang", "fr")
})
