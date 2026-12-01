# ADR 0001: Workflow engine

- Date: 2026-11-30
- Status: Accepted

## Context

The web builder edits an ordered list of steps. The server must validate the entire workflow when it is saved, then execute it after the trigger fires. The subject allows one trigger, a linear chain of reactions and at most one condition with two branches that end independently. The model must support workflows with more than four reactions.

This decision deserves a record because the workflow format is shared by the builder and the engine. Changing the format or the failure rules affects what users can save and what happens when their saved workflows run.

## Alternatives considered

- **Separate PostgreSQL rows for nodes and edges.** This would let us query and update individual nodes with relational constraints on their links. AREA saves and validates a workflow as a whole, so coordinating changes across several rows adds work without a current need for independent node edits.
- **One JSONB graph of nodes and edges per workflow.** The whole definition loads and saves in a single row, and a graph can express any shape. That includes the shapes the subject forbids: loops, branches merging back, a second condition and unconnected nodes all fit in valid JSON, so the server would have to detect and refuse each one.
- **One JSONB document shaped as the builder's list (chosen).** The workflow is still one row, but the document holds the trigger, the ordered list of reactions after it, and an optional condition with its two branches as two more lists. A list can't loop or merge, and nothing in the format can hold a second condition, so the schema alone refuses the forbidden shapes.

## Decision

Store each workflow in a `JSONB` column on its row, as the trigger, the ordered `steps` that follow it, and an optional `condition` ending the chain. The condition holds two ordered lists of reactions, `ifTrue` and `ifFalse`, which cannot contain another condition. The server validates the document against its schema and the reference rules below before saving it in a single atomic write.

```json
{
  "trigger": {
    "id": "trigger",
    "type": "github.workflow_run_failed",
    "params": { "repository": "maty-millien/Area" }
  },
  "steps": [],
  "condition": {
    "left": "{{ trigger.branch }}",
    "operator": "equals",
    "right": "main",
    "ifTrue": [
      {
        "id": "issue",
        "type": "github.create_issue",
        "params": { "body": "{{ trigger.run_url }}" }
      }
    ],
    "ifFalse": []
  }
}
```

- Use references such as `{{ trigger.subject }}` and `{{ node_2.file_id }}` to pass values from earlier nodes. On save, reject a reference unless it points to a key declared by the trigger or by a node that runs before it on the same path, so references to later nodes, to the other branch of a condition or to unknown nodes are refused. Resolve references by plain text substitution without evaluating user-supplied code.
- A condition compares a referenced value with a fixed value using `equals` or `contains`. A true result runs `ifTrue`, and a false result runs `ifFalse`. Selecting an empty branch ends the run successfully. In the example above, the workflow opens an issue for failures on `main` and finishes successfully without doing anything for other git branches.
- If a referenced value is missing at runtime, fail the node, record the missing key in the run record and end the run as failed. No later node runs because it may depend on the failed node's output. Every node, trigger or REAction, publishes an empty string for an absent optional output, so only a required key can be missing.

## Accepted consequences

- One atomic write keeps the saved workflow consistent, and the schema rejects forbidden shapes without graph checks in the server. Queries over individual nodes are less direct than with separate rows: finding the workflows that use a node type means searching the trigger, `steps`, `ifTrue` and `ifFalse`.
- Allowing reactions after the two branches, or a second condition, would need a new format and a migration of saved workflows.
- Missing inputs produce a predictable failure with a reported key. An absent optional output and an output containing an empty string are equivalent for later steps.
