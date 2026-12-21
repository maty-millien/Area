import { describe, expect, it } from "bun:test"

import { execute } from "@server/src/runs/engine"
import type { Graph } from "@server/src/workflows/schemas"
import { echo, graph, registry, slowSignals } from "@server/tests/fake"

const run = (
  workflow: Graph,
  outputs: Record<string, string> = { branch: "main", url: "https://ci" }
) => execute(workflow, outputs, { registry, userId: "test", timeoutMs: 50 })

const summary = async (workflow: Graph, outputs?: Record<string, string>) => {
  const { status, steps, failure } = await run(workflow, outputs)
  return {
    status,
    steps: steps.map(step => [
      step.nodeId,
      step.status,
      step.branch ?? step.error ?? null
    ]),
    failure
  }
}

const branches = (operator: "equals" | "contains", right: string) =>
  graph({
    condition: {
      left: "{{ trigger.branch }}",
      operator,
      right,
      ifTrue: [echo("yes", "true")],
      ifFalse: [echo("no", "else")]
    }
  })

describe("execute", () => {
  it("passes outputs from step to step", async () => {
    const workflow = graph({
      steps: [
        echo("first", "Failed: {{ trigger.url }}"),
        echo("second", "{{ first.echo }} on {{trigger.branch}}")
      ],
      condition: {
        left: "{{ second.echo }}",
        operator: "equals",
        right: "Failed: https://ci on main",
        ifTrue: [],
        ifFalse: []
      }
    })
    expect(await summary(workflow)).toEqual({
      status: "succeeded",
      steps: [
        ["first", "succeeded", null],
        ["second", "succeeded", null],
        ["condition", "succeeded", "true"]
      ],
      failure: null
    })
  })

  it("reports the steps after each one ends", async () => {
    const reported: string[][] = []
    await execute(
      graph({
        steps: [
          echo("first", "a"),
          { id: "broken", type: "fake.fail", params: {} }
        ]
      }),
      {},
      {
        registry,
        userId: "test",
        onStep: steps => {
          reported.push(steps.map(step => `${step.nodeId} ${step.status}`))
          return Promise.resolve()
        }
      }
    )
    expect(reported).toEqual([
      ["first succeeded"],
      ["first succeeded", "broken failed"]
    ])
  })

  it("fails the run when a step can't be recorded", async () => {
    const result = await execute(
      graph({ steps: [echo("first", "a"), echo("second", "b")] }),
      {},
      {
        registry,
        userId: "test",
        onStep: () => Promise.reject(new Error("Database unreachable"))
      }
    )
    expect(result).toMatchObject({
      status: "failed",
      steps: [{ nodeId: "first", status: "succeeded" }],
      failure: {
        nodeId: null,
        missingKey: null,
        message: "Database unreachable"
      }
    })
  })

  it("does not substitute references inside values", async () => {
    const workflow = graph({
      steps: [
        echo("first", "{{ trigger.url }}"),
        echo("second", "{{ first.echo }}")
      ],
      condition: {
        left: "{{ second.echo }}",
        operator: "equals",
        right: "{{ trigger.branch }}",
        ifTrue: [],
        ifFalse: [echo("literal", "else")]
      }
    })
    expect(
      (await summary(workflow, { branch: "main", url: "{{ trigger.branch }}" }))
        .steps
    ).toEqual([
      ["first", "succeeded", null],
      ["second", "succeeded", null],
      ["condition", "succeeded", "true"]
    ])
  })

  it("takes the branch matching the condition", async () => {
    expect((await summary(branches("equals", "main"))).steps).toEqual([
      ["condition", "succeeded", "true"],
      ["yes", "succeeded", null]
    ])
    expect((await summary(branches("equals", "Main"))).steps).toEqual([
      ["condition", "succeeded", "false"],
      ["no", "succeeded", null]
    ])
    expect((await summary(branches("contains", "ai"))).steps[0]).toEqual([
      "condition",
      "succeeded",
      "true"
    ])
  })

  it("succeeds on an empty branch", async () => {
    const workflow = graph({
      condition: {
        left: "{{ trigger.branch }}",
        operator: "equals",
        right: "main",
        ifTrue: [],
        ifFalse: [echo("no", "else")]
      }
    })
    expect(await summary(workflow)).toEqual({
      status: "succeeded",
      steps: [["condition", "succeeded", "true"]],
      failure: null
    })
  })

  it("stops on a missing key and records it", async () => {
    const workflow = graph({
      steps: [echo("first", "{{ trigger.url }}"), echo("second", "after")]
    })
    expect(await summary(workflow, { branch: "main" })).toEqual({
      status: "failed",
      steps: [["first", "failed", "Missing {{ trigger.url }}"]],
      failure: {
        nodeId: "first",
        missingKey: "trigger.url",
        message: "Missing {{ trigger.url }}"
      }
    })
  })

  it("fails the condition on a missing key", async () => {
    expect(
      (await summary(branches("equals", "main"), { url: "x" })).failure
    ).toEqual({
      nodeId: "condition",
      missingKey: "trigger.branch",
      message: "Missing {{ trigger.branch }}"
    })
  })

  it("stops when a REAction fails", async () => {
    const workflow = graph({
      steps: [
        { id: "broken", type: "fake.fail", params: {} },
        echo("after", "never")
      ]
    })
    expect(await summary(workflow)).toEqual({
      status: "failed",
      steps: [["broken", "failed", "Provider down"]],
      failure: { nodeId: "broken", missingKey: null, message: "Provider down" }
    })
  })

  it("fails a REAction that doesn't answer in time", async () => {
    const workflow = graph({
      steps: [{ id: "slow", type: "fake.slow", params: {} }]
    })
    expect((await summary(workflow)).failure?.message).toBe(
      "No answer after 0.05 s"
    )
    expect(slowSignals.at(-1)?.aborted).toBe(true)
  })

  it("checks parameters after substitution", async () => {
    const workflow = graph({
      steps: [
        { id: "date", type: "fake.date", params: { at: "{{ trigger.url }}" } }
      ]
    })
    expect((await summary(workflow)).failure?.message).toBe(
      "Invalid parameter at: Expected string to match 'date-time' format"
    )
  })

  it("checks patterns after substitution", async () => {
    const workflow = graph({
      steps: [
        {
          id: "date",
          type: "fake.date",
          params: { at: "2026-12-01T09:00:00Z", hour: "{{ trigger.url }}" }
        }
      ]
    })
    expect((await summary(workflow)).failure?.message).toBe(
      "Invalid parameter hour: Expected string to match '^\\d\\d$'"
    )
  })

  it("treats built-in object properties as missing keys", async () => {
    const workflow = graph({
      steps: [echo("first", "{{ trigger.constructor }}")]
    })
    expect((await summary(workflow)).failure).toEqual({
      nodeId: "first",
      missingKey: "trigger.constructor",
      message: "Missing {{ trigger.constructor }}"
    })
  })

  it("fails on a node type removed since the save", async () => {
    const workflow = graph({
      steps: [{ id: "gone", type: "fake.gone", params: {} }]
    })
    expect((await summary(workflow)).failure?.message).toBe(
      'Unknown REAction "fake.gone"'
    )
  })
})
