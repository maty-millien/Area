import { expect, type Locator, type Page, test } from "@playwright/test"

import { scan } from "@/tests/accessibility/scan"

const openWorkflow = async (page: Page, name: string) => {
  await page.goto("/")
  await page.getByRole("link", { name, exact: true }).click()
}

const openRun = async (page: Page, name: string, status: string) => {
  await openWorkflow(page, name)
  await page.getByRole("link", { name: status }).first().click()
  await page.waitForURL("**/runs/*")
}

const pressUntil = async (
  page: Page,
  key: string,
  target: Locator,
  presses = 80
): Promise<void> => {
  if (await target.evaluate(element => element === document.activeElement))
    return
  expect(presses, `${key} reaches ${target.toString()}`).toBeGreaterThan(0)
  await page.keyboard.press(key)
  await pressUntil(page, key, target, presses - 1)
}

const tabTo = (page: Page, target: Locator) => pressUntil(page, "Tab", target)

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name })

const signUpNewAccount = async (page: Page) => {
  await page.goto("/sign-up")
  await page.getByLabel("Name").fill("Ada")
  await page.getByLabel("Email").fill(`${crypto.randomUUID()}@area.example`)
  await page.getByLabel("Password").fill("a-long-enough-password")
  await page.getByRole("button", { name: "Create account" }).click()
}

const enterWrongCode = async (page: Page) => {
  await page.getByLabel("6-digit code").fill("000000")
  await page.getByRole("button", { name: "Confirm my account" }).click()
  await expect(page.getByRole("alert")).toContainText("Incorrect")
}

const weather = "Météo de Montpellier"
const github = "CI cassée sur main"

const editGithub = async (page: Page, control?: string | RegExp) => {
  await openWorkflow(page, github)
  await button(page, "Edit").click()
  await expect(button(page, /Create an issue/)).toBeVisible()
  if (control) await button(page, control).click()
}

const editIssueStep = async (page: Page, control: string | RegExp) => {
  await editGithub(page, /Create an issue/)
  await button(page, control).click()
}

const nameField = (page: Page) =>
  page.getByRole("textbox", { name: "Workflow name" })

const inboxLink = (page: Page) => page.getByRole("link", { name: /^Inbox/ })

const editName = async (page: Page) => {
  await editGithub(page)
  await nameField(page).fill("Renamed")
}

const waysOut: {
  way: string
  from: (page: Page) => Locator
  leave: (page: Page) => Promise<unknown>
  to: RegExp
}[] = [
  {
    way: "Cancel",
    from: page => button(page, "Cancel"),
    leave: page => button(page, "Cancel").press("Enter"),
    to: /workflows\/[^/]+$/
  },
  {
    way: "a link",
    from: inboxLink,
    leave: page => inboxLink(page).press("Enter"),
    to: /inbox$/
  },
  {
    way: "the browser's back button",
    from: nameField,
    leave: page => page.evaluate(() => history.back()),
    to: /workflows\/[^/]+$/
  }
]

const newWorkflow = async (page: Page, control?: string | RegExp) => {
  await page.goto("/workflows/new")
  await button(page, /^Start from scratch/).click()
  if (control) await button(page, control).click()
}

const signedOut = [
  { screen: "sign in", title: "Welcome back", path: "/sign-in" },
  { screen: "sign up", title: "Create an account", path: "/sign-up" }
]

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
  { screen: "edit workflow", title: "Edit workflow", open: editGithub }
]

const builderStates: {
  state: string
  title: string
  shows: "listbox" | "alert" | "dialog"
  open: (page: Page) => Promise<unknown>
}[] = [
  {
    state: "choosing the trigger",
    title: "New workflow",
    shows: "listbox",
    open: newWorkflow
  },
  {
    state: "problems to fix",
    title: "New workflow",
    shows: "alert",
    open: page => newWorkflow(page, "Create workflow")
  },
  {
    state: "values for a field",
    title: "Edit workflow",
    shows: "listbox",
    open: page => editIssueStep(page, "Value to insert in Title")
  },
  {
    state: "removing a step others use",
    title: "Edit workflow",
    shows: "alert",
    open: page => editIssueStep(page, /^Remove If yes/)
  },
  {
    state: "values for the condition",
    title: "Edit workflow",
    shows: "listbox",
    open: page => editGithub(page, /^Value to compare/)
  },
  {
    state: "removing a condition with steps",
    title: "Edit workflow",
    shows: "alert",
    open: page => editGithub(page, "Remove the condition")
  },
  {
    state: "leaving with unsaved changes",
    title: "Edit workflow",
    shows: "dialog",
    open: async page => {
      await editName(page)
      await button(page, "Cancel").click()
    }
  }
]

const empty = [
  {
    screen: "empty inbox",
    path: "/inbox",
    request: "inbox",
    text: "Your inbox is empty",
    title: "Inbox"
  },
  {
    screen: "no workflows",
    path: "/",
    request: "workflows",
    text: "No workflows yet",
    title: "Workflows"
  }
]

for (const { screen, title, path } of signedOut)
  test(screen, async ({ page }) => {
    await page.goto(path)
    await scan(page, title)
  })

test("sign in focuses the missing field", async ({ page }) => {
  await page.goto("/sign-in")
  await page.getByLabel("Email").fill("demo@area.example")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  const password = page.getByLabel("Password")
  await expect(password).toBeFocused()
  await expect(password).toHaveAttribute("aria-invalid", "true")
})

test("sign up focuses the field the server refused", async ({ page }) => {
  await page.goto("/sign-up")
  await page.getByLabel("Name").fill("Ada")
  await page.getByLabel("Email").fill("ada@area.example")
  await page.getByLabel("Password").fill("short")
  await page.getByRole("button", { name: "Create account" }).click()
  await expect(page.getByLabel("Password")).toBeFocused()
})

test("sign in with a missing field", async ({ page }) => {
  await page.goto("/sign-in")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page.getByText("Enter your email")).toBeVisible()
  await scan(page, "Welcome back")
})

test("sign in refused", async ({ page }) => {
  await page.goto("/sign-in")
  await page.getByLabel("Email").fill("demo@area.example")
  await page.getByLabel("Password").fill("not-the-password")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page.getByRole("alert")).toContainText("Wrong email or password")
  await scan(page, "Welcome back")
})

for (const { screen, path, submit } of [
  { screen: "sign in", path: "/sign-in", submit: "Sign in" },
  { screen: "sign up", path: "/sign-up", submit: "Create account" },
  { screen: "Google", path: "/sign-in", submit: "Continue with Google" }
])
  test(`${screen} without a network says so and can be retried`, async ({
    page
  }) => {
    await page.goto(path)
    await page.route("**/api/auth/**", route => route.abort())
    if (path === "/sign-up") await page.getByLabel("Name").fill("Ada")
    await page.getByLabel("Email").fill("ada@area.example")
    await page.getByLabel("Password").fill("a-long-enough-password")
    const send = page.getByRole("button", { name: submit, exact: true })
    await send.click()
    await expect(page.getByRole("alert")).toContainText(
      "The request didn't go through"
    )
    await expect(send).toBeEnabled()
  })

test("a confirmation code without a network says so", async ({ page }) => {
  await signUpNewAccount(page)
  await page.getByLabel("6-digit code").fill("000000")
  await page.route("**/api/auth/**", route => route.abort())
  const send = page.getByRole("button", { name: "Confirm my account" })
  await send.click()
  await expect(page.getByRole("alert")).toContainText(
    "The request didn't go through"
  )
  await expect(send).toBeEnabled()
})

test("confirm email", async ({ page }) => {
  await signUpNewAccount(page)
  await scan(page, "Confirm your email")
  await enterWrongCode(page)
  await scan(page, "Confirm your email")
})

test("a wrong confirmation code focuses the code field", async ({ page }) => {
  await signUpNewAccount(page)
  await enterWrongCode(page)
  await expect(page.getByLabel("6-digit code")).toBeFocused()
})

test.describe("signed in", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/sign-in")
    await page.getByLabel("Email").fill(process.env.ACCESSIBILITY_EMAIL ?? "")
    await page
      .getByLabel("Password")
      .fill(process.env.ACCESSIBILITY_PASSWORD ?? "")
    await page.getByRole("button", { name: "Sign in", exact: true }).click()
    await expect(
      page.getByRole("heading", { level: 1, name: "Workflows" })
    ).toBeVisible()
  })

  for (const { screen, title, open } of signedIn)
    test(screen, async ({ page }) => {
      await open(page)
      await scan(page, title)
    })

  for (const { screen, path, request, text, title } of empty)
    test(screen, async ({ page }) => {
      await page.route(`**/api/${request}`, route =>
        route.request().method() === "GET"
          ? route.fulfill({ json: [] })
          : route.fallback()
      )
      await page.goto(path)
      await expect(page.getByText(text)).toBeVisible()
      await scan(page, title)
    })

  test("workflow without runs", async ({ page }) => {
    await openWorkflow(page, "Jours fériés")
    await expect(page.getByText("No runs yet")).toBeVisible()
    await scan(page, "Jours fériés")
  })

  test.describe("inbox", () => {
    test.beforeEach(async ({ page }) => {
      await page.route("**/api/inbox**", route =>
        route.request().method() === "DELETE"
          ? route.fulfill({ status: 204 })
          : route.fallback()
      )
      await page.goto("/inbox")
      await expect(page.getByRole("checkbox").first()).toBeVisible()
    })

    test("Space completes a task", async ({ page }) => {
      const task = page.getByRole("checkbox").first()
      const name = await task.getAttribute("aria-label")
      await task.focus()
      await page.keyboard.press("Space")
      await expect(
        page.getByRole("checkbox", { name: name ?? "" })
      ).toHaveCount(0)
    })

    test("completing a task focuses the next one and says so", async ({
      page
    }) => {
      await page.getByRole("radio", { name: "To do" }).click()
      const [first, second] = await page.getByRole("checkbox").all()
      const message = (await first.getAttribute("aria-label"))?.replace(
        "Mark done: ",
        ""
      )
      const next = await second.getAttribute("aria-label")
      await first.focus()
      await page.keyboard.press("Space")
      await expect(
        page.getByRole("checkbox", { name: next ?? "" })
      ).toBeFocused()
      await expect(page.locator("[aria-live=polite]")).toHaveText(
        `Done: ${message}`
      )
    })

    test("dismissing every notification keeps the focus on the page", async ({
      page
    }) => {
      await page.getByRole("radio", { name: "Notifications" }).click()
      await page.getByRole("button", { name: /^Dismiss all/ }).click()
      await expect(page.getByRole("button", { name: "Refresh" })).toBeFocused()
      await expect(page.locator("[aria-live=polite]")).toHaveText(
        /notifications dismissed$/
      )
    })
  })

  test.describe("builder", () => {
    for (const { state, title, shows, open } of builderStates)
      test(state, async ({ page }) => {
        await open(page)
        await expect(page.getByRole(shows)).toBeVisible()
        await scan(page, title)
      })

    test("a whole workflow with the keyboard only", async ({ page }) => {
      const { keyboard } = page
      const pick = async (name: string) => {
        await expect(page.locator("[role=option]:focus")).toBeVisible()
        await pressUntil(page, "ArrowDown", page.getByRole("option", { name }))
        await keyboard.press("Enter")
      }

      await page.goto("/workflows/new")
      await tabTo(page, button(page, /^Start from scratch/))
      await keyboard.press("Enter")
      await pick("Every N minutes")
      await expect(page.getByLabel("Minutes between runs")).toBeFocused()
      await keyboard.type("30")

      await tabTo(page, button(page, "Add a step"))
      await keyboard.press("Enter")
      await expect(page.locator("[aria-live=polite]")).toHaveText(
        "Step 1 added"
      )
      await pick("Convert to local time")
      const timestamp = page.getByRole("textbox", { name: "Timestamp" })
      await expect(timestamp).toBeFocused()
      await keyboard.press("Shift+Tab")
      await expect(button(page, "Value to insert in Timestamp")).toBeFocused()
      await keyboard.press("Enter")
      await pick("Time")
      await expect(timestamp).toBeFocused()
      await expect(timestamp).toHaveValue("{{ trigger.time }}")
      await tabTo(page, page.getByRole("textbox", { name: "Time zone" }))
      await keyboard.type("Europe/Paris")

      await tabTo(page, button(page, "Add a condition"))
      await keyboard.press("Enter")
      await expect(button(page, /^Value to compare/)).toBeFocused()
      await keyboard.press("Enter")
      await pick("Weekday")
      await expect(button(page, /^Value to compare.*Weekday/)).toBeFocused()
      await tabTo(page, page.getByRole("radio", { name: "equals" }))
      await keyboard.press("ArrowRight")
      await expect(page.getByRole("radio", { name: "contains" })).toBeChecked()
      await tabTo(page, page.getByRole("textbox", { name: "Fixed value" }))
      await keyboard.type("day")

      await tabTo(page, button(page, "Add a step to If yes"))
      await keyboard.press("Enter")
      await pick("Send a notification")
      await keyboard.type("A new day")
      await tabTo(page, button(page, "Add a step to If no"))
      await keyboard.press("Enter")
      await pick("Create a task")

      const name = `Keyboard ${crypto.randomUUID()}`
      await tabTo(page, page.getByRole("textbox", { name: "Workflow name" }))
      await keyboard.type(name)
      await tabTo(page, button(page, "Create workflow"))
      await keyboard.press("Enter")
      const problem = page.getByRole("link", {
        name: "If no · step 1, Task to complete: Fill in this field"
      })
      await expect(problem).toBeFocused()
      await keyboard.press("Enter")
      const task = page.getByRole("textbox", { name: "Task to complete" })
      await expect(task).toBeFocused()
      await keyboard.type("Check the calendar")
      await tabTo(page, button(page, "Create workflow"))
      await keyboard.press("Enter")

      await expect(page.getByRole("alert")).toContainText("Workflow created")
      await expect(button(page, "Save")).toBeFocused()
      await scan(page, "Edit workflow")
      await openWorkflow(page, name)
      await scan(page, name)
    })

    test("moving and removing a step keeps the focus", async ({ page }) => {
      await editGithub(page)
      const live = page.locator("[aria-live=polite]")
      await button(page, /Post a message in a channel/).press("Enter")
      await button(page, "Move If yes · step 2 up").press("Enter")
      await expect(button(page, "Move If yes · step 1 down")).toBeFocused()
      await expect(live).toHaveText("Moved to position 1 of 2")
      await button(page, "Remove If yes · step 1").press("Enter")
      await expect(
        button(page, /^If yes · step 1.*Create an issue/)
      ).toBeFocused()
      await expect(live).toHaveText("If yes · step 1 removed")
    })

    test("a template under the mouse", async ({ page }) => {
      await page.goto("/workflows/new")
      await button(page, /^Morning frost alert/).hover()
      await scan(page, "New workflow")
    })

    test("a template form gives the focus back to its card", async ({
      page
    }) => {
      await page.goto("/workflows/new")
      await button(page, /^Morning frost alert/).press("Enter")
      await expect(page.getByLabel("Latitude")).toBeFocused()
      await scan(page, "New workflow")
      await button(page, "Back to templates").press("Enter")
      await expect(button(page, /^Morning frost alert/)).toBeFocused()
    })

    test.describe("leaving", () => {
      for (const { way, from, leave, to } of waysOut)
        test(`${way} asks before dropping changes`, async ({ page }) => {
          await editName(page)
          const name = nameField(page)
          const dialog = page.getByRole("dialog", {
            name: "Discard your changes?"
          })
          const { keyboard } = page
          const url = page.url()

          await leave(page)
          await expect(button(page, "Keep editing")).toBeFocused()
          await keyboard.press("Tab")
          await expect(button(page, "Discard changes")).toBeFocused()
          await keyboard.press("Tab")
          await expect(button(page, "Keep editing")).toBeFocused()
          await keyboard.press("Escape")
          await expect(dialog).toHaveCount(0)
          await expect(from(page)).toBeFocused()
          await expect(name).toHaveValue("Renamed")
          expect(page.url()).toBe(url)

          await leave(page)
          await tabTo(page, button(page, "Discard changes"))
          await keyboard.press("Enter")
          await page.waitForURL(to)
          await expect(dialog).toHaveCount(0)
          await expect(page.locator("input[value=Renamed]")).toHaveCount(0)
        })

      test("coming back after leaving starts from the saved workflow", async ({
        page
      }) => {
        await editName(page)
        await inboxLink(page).click()
        await button(page, "Discard changes").click()
        await page.waitForURL(/inbox$/)
        await page.goBack()
        await expect(nameField(page)).toHaveValue(github)
        await nameField(page).fill("Renamed")
        await inboxLink(page).click()
        await expect(button(page, "Keep editing")).toBeFocused()
      })

      test("a save that ends behind the question closes it for good", async ({
        page
      }) => {
        const answer = Promise.withResolvers<void>()
        await page.route("**/api/workflows/*", async route => {
          if (route.request().method() !== "PUT") return route.fallback()
          await answer.promise
          return route.fulfill({ json: {} })
        })
        await editName(page)
        await button(page, "Save").click()
        await button(page, "Cancel").click()
        await expect(page.getByRole("dialog")).toBeVisible()
        answer.resolve()
        await expect(page.getByRole("dialog")).toHaveCount(0)
        await nameField(page).fill("Renamed again")
        await expect(page.getByText("Unsaved changes")).toBeVisible()
        await expect(page.getByRole("dialog")).toHaveCount(0)
      })

      test("closing the tab warns only with unsaved changes", async ({
        page
      }) => {
        const warnings: string[] = []
        page.on("dialog", dialog => {
          warnings.push(dialog.type())
          void dialog.accept()
        })
        await editGithub(page)
        await page.reload()
        expect(warnings).toEqual([])
        await nameField(page).fill("Renamed")
        await page.reload()
        expect(warnings).toEqual(["beforeunload"])
      })

      test("nothing is asked without changes or after a save", async ({
        page
      }) => {
        await editGithub(page)
        await button(page, "Back").last().click()
        await page.waitForURL(/workflows\/[^/]+$/)

        const name = `Leaving ${crypto.randomUUID()}`
        await newWorkflow(page)
        await page.getByRole("option", { name: "Every N minutes" }).click()
        await page.getByLabel("Minutes between runs").fill("30")
        await nameField(page).fill(name)
        await button(page, "Create workflow").click()
        await expect(page.getByRole("alert")).toContainText("Workflow created")
        await nameField(page).fill(`${name} again`)
        await button(page, "Save").click()
        await expect(page.getByText("All changes saved")).toBeVisible()
        await inboxLink(page).click()
        await page.waitForURL(/inbox$/)
      })
    })

    test("a step without a type says so on its list", async ({ page }) => {
      await newWorkflow(page, "Create workflow")
      await expect(page.getByRole("listbox")).toHaveAccessibleDescription(
        "Choose what this step does"
      )
    })
  })
})
