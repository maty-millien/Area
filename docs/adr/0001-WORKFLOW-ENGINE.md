# ADR 0001: Workflow engine

- Date: 2026-11-30
- Status: Accepted

## Context

The web builder edits an ordered list of steps. The server validates the whole workflow on save, then runs it when the trigger fires. The subject allows one trigger, a linear chain of reactions and at most one condition whose two branches end the workflow. Four reactions must not be a structural maximum.

Why a record: the builder and the engine share this format. Changing it or the failure rules changes what users can save and how their saved workflows run.

## Alternatives considered

- **Separate PostgreSQL rows for nodes and edges.** Nodes could be queried and updated one by one, with foreign keys on their links. AREA saves and validates a workflow as a whole, so keeping several rows consistent is extra work for an edit we never make.
- **One JSONB graph of nodes and edges per workflow.** One row, and any shape fits, including the forbidden ones: loops, merging branches, a second condition and unconnected nodes are all valid JSON, so the server would have to detect and refuse each.
- **One JSONB document shaped as the builder's list (chosen).** Still one row, holding the trigger, the ordered reactions after it, and an optional condition whose two branches are two more lists. A list can't loop or merge and the format has no slot for a second condition, so the schema alone refuses the forbidden shapes.

## Decision

Each workflow row holds a `JSONB` document: the `trigger`, the ordered `steps` after it, and an optional `condition` ending the chain with two lists of reactions, `ifTrue` and `ifFalse`, which can't hold another condition. The server checks the document against its schema and the reference rules below, then saves it in one atomic write.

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

- References such as `{{ trigger.subject }}` and `{{ node_2.file_id }}` pass values from earlier nodes. On save, a reference must point to a key declared by the trigger or by a node that runs before it on the same path: references to later nodes, to the other branch or to unknown nodes are refused. References are resolved by plain text substitution, never by evaluating user code.
- A condition compares a reference with a fixed value using `equals` or `contains`, then runs `ifTrue` or `ifFalse`. An empty branch ends the run as succeeded: the example opens an issue for failures on `main` and does nothing for other branches.
- A value missing at runtime fails the node, records the missing key in the run and ends the run as failed, since later nodes may depend on that output. Every node publishes an empty string for an absent optional output, so only a required key can be missing.

## Accepted consequences

- One atomic write keeps the saved workflow consistent, and the schema refuses forbidden shapes without graph checks. Querying single nodes is less direct than with rows: finding the workflows that use a node type means searching the trigger, `steps`, `ifTrue` and `ifFalse`.
- Reactions after the two branches, or a second condition, would need a new format and a migration of saved workflows.
- A missing input fails predictably and names its key. Later steps can't tell an absent optional output from an empty string.
