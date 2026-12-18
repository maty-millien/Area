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

export const expectAccessible = async (page: Page, screen: string) => {
  const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze()
  const found = violations.flatMap(({ id, impact, help, nodes }) =>
    nodes
      .filter(node => !falsePositive(id, node.html))
      .map(
        node =>
          `${id} (${impact}): ${help}\n${node.html}\n${node.failureSummary}`
      )
  )
  expect(found, screen).toEqual([])
}
