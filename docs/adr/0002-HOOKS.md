# ADR 0002 — Hook scheduling and event deduplication

- Date: 2026-11-30
- Status: Accepted

## Context

The server must detect events and start workflows while the web and mobile clients are closed. A provider can return the same event in several polls or return events out of order.

This decision deserves a record because the detection mechanism determines how quickly workflows react, what infrastructure connectors need, and whether an event can trigger the same workflow more than once.

## Alternatives considered

- **Webhooks only.** Providers could notify AREA as events arrive, reducing latency and avoiding regular requests. This depends on each selected provider offering the required webhook and on AREA operating a public endpoint for inbound events.
- **Webhooks and polling.** Using webhooks where available would improve latency for some connectors. The team would still need to implement, test and operate both delivery paths and handle events consistently across them.
- **A last-seen cursor for deduplication.** A cursor can be sufficient when a provider guarantees stable ordering. Persisting event IDs lets AREA handle late or out-of-order events without relying on that guarantee for deduplication.

## Decision

Use scheduled polling for all hooks. Store a detected event's ID with the workflow ID under a PostgreSQL uniqueness constraint. If the pair already exists, skip the event for that workflow.

On a new workflow's first poll, record the existing events returned by the provider without starting any runs. For example, creating a Gmail workflow does not trigger reactions for messages already in the inbox.

## Accepted consequences

- The team builds and tests one detection mechanism, and hooks need no public callback endpoint. Detection latency depends on the polling interval, and provider rate limits constrain how often hooks can poll.
- The same event can trigger different workflows, but a previously recorded pair is skipped even if the event arrives out of order. This requires storing event IDs per workflow.
- Events returned by the initial poll are treated as existing events, including any that appeared between workflow creation and that first poll.
