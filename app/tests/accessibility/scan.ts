import { AxeBuilder } from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"

const tags = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22a",
  "wcag22aa",
  "best-practice"
]

const falsePositive = (rule: string, html: string) =>
  rule === "label-content-name-mismatch" && html.startsWith('<a href="/inbox"')

export const scan = async (page: Page, title: string) => {
  await expect(
    page.getByRole("heading", { level: 1, name: title })
  ).toBeVisible()
  await expect(page.getByText(/^(Loading|Chargement)/)).toHaveCount(0)
  const { violations, incomplete } = await new AxeBuilder({ page })
    .withTags(tags)
    .analyze()
  const prohibited = incomplete.filter(
    ({ id }) => id === "aria-prohibited-attr"
  )
  const found = [...violations, ...prohibited].flatMap(
    ({ id, impact, help, nodes }) =>
      nodes
        .filter(node => !falsePositive(id, node.html))
        .map(
          node =>
            `${id} (${impact}): ${help}\n${node.html}\n${node.failureSummary}`
        )
  )
  expect(found, title).toEqual([])
}
