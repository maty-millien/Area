# ADR 0002: Hook scheduling and event deduplication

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

Use scheduled polling for all hooks. Store a detected event's ID with the workflow ID under a PostgreSQL uniqueness constraint, using a single `INSERT ... ON CONFLICT DO NOTHING RETURNING`. Run the workflow only when the statement returns a row, so overlapping polls cannot both treat the same event as new.

On a new workflow's first poll, and on the first poll after its trigger or trigger parameters change, record the existing events returned by the provider without starting any runs. For example, creating a Gmail workflow does not trigger reactions for messages already in the inbox, and pointing a GitHub workflow at another repository does not replay that repository's past runs.

## Accepted consequences

- The team builds and tests one detection mechanism, and hooks need no public callback endpoint. Detection latency depends on the polling interval, and provider rate limits constrain how often hooks can poll.
- The same event can trigger different workflows, but a previously recorded pair is skipped even if the event arrives out of order. This requires storing event IDs per workflow.
- Events returned by a baseline poll are treated as existing events, including any that appeared between the workflow change and that poll.
- Deduplication is at most once: an event is recorded before its workflow runs, so if the server stops between the two, that event never triggers. Retrying it would need a status on each recorded event, which we leave out.
- The table of recorded events grows with every polled event. Old rows will need a cleanup job once we know how long a provider can resend an old event.
