import {
  action,
  type Outputs,
  reaction,
  type Service
} from "@server/src/services/define"
import { createRegistry } from "@server/src/services/registry"
import type { Graph } from "@server/src/workflows/schemas"
import { Type as t } from "@sinclair/typebox"

export const slowSignals: AbortSignal[] = []

const fake: Service = {
  id: "fake",
  name: "Fake",
  auth: "none",
  actions: [
    action({
      id: "fake.event",
      name: "Event",
      description: "A fake event.",
      parameters: t.Object({
        count: t.Integer(),
        label: t.Optional(t.String())
      }),
      publishes: ["branch", "url"],
      poll: () => Promise.reject(new Error("fake.event never polls"))
    })
  ],
  reactions: [
    reaction({
      id: "fake.echo",
      name: "Echo",
      description: "Publishes its text.",
      parameters: t.Object({
        text: t.String(),
        times: t.Optional(t.Integer()),
        prefix: t.Optional(t.String({ maxLength: 3 }))
      }),
      publishes: ["echo"],
      run: ({ text }) => Promise.resolve({ echo: text })
    }),
    reaction({
      id: "fake.date",
      name: "Date",
      description: "Needs a date.",
      parameters: t.Object({
        at: t.String({ format: "date-time" }),
        hour: t.Optional(t.String({ pattern: "^\\d\\d$" }))
      }),
      publishes: [],
      run: () => Promise.resolve({})
    }),
    reaction({
      id: "fake.fail",
      name: "Fail",
      description: "Always fails.",
      parameters: t.Object({}),
      publishes: [],
      run: () => Promise.reject(new Error("Provider down"))
    }),
    reaction({
      id: "fake.slow",
      name: "Slow",
      description: "Never answers.",
      parameters: t.Object({}),
      publishes: [],
      run: (_, { signal }) => {
        slowSignals.push(signal)
        return new Promise<Outputs>(() => {})
      }
    })
  ]
}

export const registry = createRegistry([fake])

export const trigger = {
  id: "trigger" as const,
  type: "fake.event",
  params: { count: 1 }
}

export const echo = (id: string, text: string) => ({
  id,
  type: "fake.echo",
  params: { text }
})

export const graph = (overrides: Partial<Graph> = {}): Graph => ({
  trigger,
  steps: [],
  ...overrides
})
