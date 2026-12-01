import { describe, expect, it } from "bun:test"
import { Type as t } from "@sinclair/typebox"
import { reaction } from "../src/services/define"
import { createRegistry } from "../src/services/registry"
import { validateGraph } from "../src/workflows/validate"
import { echo, graph, registry, trigger } from "./fake"

const errorsOf = (overrides: Parameters<typeof graph>[0]) =>
  validateGraph(graph(overrides), registry).map(
    ({ nodeId, field, message }) => `${nodeId}.${field}: ${message}`,
  )

const condition = {
  left: "{{ trigger.branch }}",
  operator: "equals" as const,
  right: "main",
  ifTrue: [],
  ifFalse: [],
}

describe("validateGraph", () => {
  it("accepts references to the trigger and earlier steps", () => {
    expect(
      errorsOf({
        steps: [
          echo("first", "{{ trigger.url }}"),
          echo("second", "{{first.echo}}"),
        ],
        condition: {
          ...condition,
          left: "{{ second.echo }}",
          ifTrue: [
            echo("then_one", "{{ first.echo }}"),
            echo("then_two", "{{ then_one.echo }}"),
          ],
          ifFalse: [echo("else_one", "{{ trigger.branch }}")],
        },
      }),
    ).toEqual([])
  })

  it("rejects unknown node types", () => {
    expect(
      errorsOf({
        trigger: { ...trigger, type: "fake.nothing" },
        steps: [{ id: "step", type: "fake.nothing", params: {} }],
      }),
    ).toEqual([
      'trigger.null: Unknown Action "fake.nothing"',
      'step.null: Unknown REAction "fake.nothing"',
    ])
  })

  it("rejects duplicate and reserved ids", () => {
    expect(
      errorsOf({
        steps: [echo("same", "a"), echo("condition", "b")],
        condition: { ...condition, ifFalse: [echo("same", "c")] },
      }),
    ).toEqual([
      'condition.null: The id "condition" is reserved',
      'same.null: The id "same" is used twice',
    ])
  })

  it("rejects malformed ids", () => {
    expect(
      errorsOf({ steps: [echo("My-Step", "a"), echo("x".repeat(65), "b")] }),
    ).toEqual([
      'My-Step.null: The id "My-Step" must start with a lowercase letter and hold at most 64 lowercase letters, digits or _',
      `${"x".repeat(65)}.null: The id "${"x".repeat(65)}" must start with a lowercase letter and hold at most 64 lowercase letters, digits or _`,
    ])
  })

  it("rejects a trigger id other than trigger", () => {
    expect(
      errorsOf({
        trigger: { ...trigger, id: "step" },
        steps: [echo("step", "a")],
      }),
    ).toEqual([
      'trigger.null: The trigger\'s id is "step" but must be "trigger"',
    ])
  })

  it("rejects parameters named like built-in object properties", () => {
    expect(
      errorsOf({
        steps: [
          {
            id: "step",
            type: "fake.echo",
            params: { text: "a", constructor: "b", toString: 5 },
          },
        ],
      }),
    ).toEqual([
      "step.constructor: Unknown parameter",
      "step.toString: Unknown parameter",
    ])
  })

  it("rejects an id shared by a step and a branch", () => {
    expect(
      errorsOf({
        steps: [echo("shared", "a")],
        condition: { ...condition, ifTrue: [echo("shared", "b")] },
      }),
    ).toEqual(['shared.null: The id "shared" is used twice'])
  })

  it("rejects missing, unknown and mistyped parameters", () => {
    expect(
      errorsOf({
        trigger: { ...trigger, params: { count: "two", extra: 1 } },
        steps: [{ id: "step", type: "fake.echo", params: {} }],
      }),
    ).toEqual([
      "trigger.extra: Unknown parameter",
      "trigger.count: Expected integer",
      "step.text: Expected required property",
    ])
  })

  it("rejects references outside text parameters", () => {
    expect(
      errorsOf({
        steps: [
          {
            id: "step",
            type: "fake.echo",
            params: { text: "a", times: "{{ trigger.url }}" },
          },
        ],
      }),
    ).toEqual(["step.times: References are only allowed in text parameters"])
  })

  it("rejects references in the trigger's parameters", () => {
    expect(
      errorsOf({
        trigger: {
          ...trigger,
          params: { count: 1, label: "{{ trigger.url }}" },
        },
      }),
    ).toEqual([
      'trigger.label: {{ trigger.url }} refers to "trigger", which doesn\'t run before this step',
    ])
  })

  it("rejects references to later steps and to the other branch", () => {
    expect(
      errorsOf({
        steps: [echo("first", "{{ second.echo }}"), echo("second", "a")],
        condition: {
          ...condition,
          ifTrue: [echo("yes", "a")],
          ifFalse: [echo("no", "{{ yes.echo }}")],
        },
      }),
    ).toEqual([
      'first.text: {{ second.echo }} refers to "second", which doesn\'t run before this step',
      'no.text: {{ yes.echo }} refers to "yes", which doesn\'t run before this step',
    ])
  })

  it("rejects unknown steps, unknown keys and malformed references", () => {
    expect(
      errorsOf({
        steps: [
          echo("step", "{{ ghost.echo }} {{ trigger.nope }} {{ trigger }}"),
        ],
      }),
    ).toEqual([
      'step.text: {{ ghost.echo }} refers to an unknown step "ghost"',
      'step.text: {{ trigger.nope }}: "trigger" publishes branch, url',
      "step.text: {{ trigger }} is not a reference like {{ node.key }}",
    ])
  })

  it("rejects a condition without a reference", () => {
    expect(errorsOf({ condition: { ...condition, left: "main" } })).toEqual([
      "condition.left: The condition must compare a reference",
    ])
  })

  it("rejects a reference in the compared value", () => {
    expect(
      errorsOf({ condition: { ...condition, right: "{{ trigger.url }}" } }),
    ).toEqual(["condition.right: The compared value can't hold a reference"])
  })

  it("checks lengths even on values with references", () => {
    expect(
      errorsOf({
        steps: [
          {
            id: "step",
            type: "fake.echo",
            params: { text: "a", prefix: "{{ trigger.url }}" },
          },
        ],
      }),
    ).toEqual(["step.prefix: Expected string length less or equal to 3"])
  })

  it("checks patterns only on values without references", () => {
    const hour = (value: string) => ({
      id: "step",
      type: "fake.date",
      params: { at: "2026-12-01T09:00:00Z", hour: value },
    })
    expect(errorsOf({ steps: [hour("9h")] })).toEqual([
      "step.hour: Expected string to match '^\\d\\d$'",
    ])
    expect(errorsOf({ steps: [hour("{{ trigger.url }}")] })).toEqual([])
  })

  it("reports an unknown format at save", () => {
    const strange = createRegistry([
      {
        id: "strange",
        name: "Strange",
        auth: "none",
        actions: [],
        reactions: [
          reaction({
            id: "strange.node",
            name: "Strange",
            description: "Declares a format nobody registered.",
            parameters: t.Object({
              value: t.String({ pattern: "^x$", format: "nothing" }),
            }),
            publishes: [],
            run: async () => ({}),
          }),
        ],
      },
      ...registry.services,
    ])
    const errors = validateGraph(
      graph({
        steps: [
          {
            id: "step",
            type: "strange.node",
            params: { value: "{{ trigger.url }}" },
          },
        ],
      }),
      strange,
    )
    expect(errors).toEqual([
      { nodeId: "step", field: "value", message: "Unknown format 'nothing'" },
    ])
  })

  it("checks formats only on values without references", () => {
    const date = (at: string) => ({
      id: "step",
      type: "fake.date",
      params: { at },
    })
    expect(errorsOf({ steps: [date("tomorrow")] })).toEqual([
      "step.at: Expected string to match 'date-time' format",
    ])
    expect(errorsOf({ steps: [date("{{ trigger.url }}")] })).toEqual([])
  })
})
