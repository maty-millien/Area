# ADR 0001: Workflow engine

- Date: 2026-11-30
- Status: Accepted

## Context

The web builder edits an ordered list of steps. The server must validate the entire workflow when it is saved, then execute it after the trigger fires. The subject allows one trigger, a linear chain of reactions and at most one condition with two branches that end independently. The model must support workflows with more than four reactions.

This decision deserves a record because the workflow format is shared by the builder and the engine. Changing the format or the failure rules affects what users can save and what happens when their saved workflows run.

## Alternatives considered

- **Separate PostgreSQL rows for nodes and edges.** This would let us query and update individual nodes with relational constraints on their links. AREA saves and validates a workflow as a whole, so coordinating changes across several rows adds work without a current need for independent node edits.
- **One JSONB graph per workflow (chosen).** The server can load and save the whole definition in a single row. The graph maps to the builder's list, including the two branches of a condition. The server takes responsibility for validating the structure and references inside the document.

## Decision

Store the nodes and edges in a `JSONB` column on the workflow row. The server validates the graph against its schema and workflow rules before saving it in a single atomic write.

- Use references such as `{{ trigger.subject }}` and `{{ node_2.file_id }}` to pass values from earlier nodes. On save, reject a reference unless it points to a key declared by the trigger or by a node that runs before it on the same path, so references to later nodes, to the other branch of a condition or to unknown nodes are refused. Resolve references by plain text substitution without evaluating user-supplied code.
- A condition compares a referenced value with a fixed value using `equals` or `contains`. A true result selects the first branch, and a false result selects the second. Selecting an empty branch ends the run successfully. For example, with `{{ trigger.branch }} equals main` and an empty second branch, a workflow acts on `main` and finishes successfully without doing anything for other git branches.
- If a referenced value is missing at runtime, fail the node, record the missing key in the run record and end the run as failed. No later node runs because it may depend on the failed node's output. Every node, trigger or REAction, publishes an empty string for an absent optional output, so only a required key can be missing.

## Accepted consequences

- One atomic write keeps the saved graph consistent. Queries over individual nodes are less direct than with separate rows, and the server must enforce graph rules that PostgreSQL does not enforce inside `JSONB`.
- Missing inputs produce a predictable failure with a reported key. An absent optional output and an output containing an empty string are equivalent for later steps.
