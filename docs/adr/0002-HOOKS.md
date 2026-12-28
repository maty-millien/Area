# ADR 0002: Hook scheduling and event deduplication

- Date: 2026-11-30
- Status: Accepted

## Context

The server must detect events and start workflows while both clients are closed. A provider can return the same event in several polls, or return events out of order.

Why a record: the detection mechanism sets how fast workflows react, what infrastructure each connector needs, and whether one event can trigger the same workflow twice.

## Alternatives considered

- **Webhooks only.** Providers notify AREA as events happen: lower latency, no regular requests. It requires every selected provider to offer the needed webhook, and AREA to run a public endpoint for inbound events.
- **Webhooks and polling.** Webhooks where available would lower latency for some connectors, but we would build, test and run two delivery paths and keep their events consistent.
- **A last-seen cursor for deduplication.** Enough when a provider guarantees stable ordering. Storing event ids handles late or out-of-order events without that guarantee.

## Decision

All hooks poll on a schedule. A detected event's id is stored with the workflow id under a PostgreSQL unique constraint, in one `INSERT ... ON CONFLICT DO NOTHING RETURNING`. The workflow runs only when the statement returns a row, so two overlapping polls can't both treat the event as new.

A new workflow's first poll, and the first poll after its trigger or trigger parameters change or its service is connected again, records the events the provider returns without starting runs. Creating a Gmail workflow doesn't react to mails already in the inbox, pointing a GitHub workflow at another repository doesn't replay its past runs, and connecting another Google account doesn't answer the mails it already holds.

## Accepted consequences

- One detection mechanism to build and test, and no public callback endpoint. Latency depends on the polling interval, and provider rate limits cap how often we poll.
- One event can trigger several workflows, but a recorded pair is skipped even if the event comes back out of order. This costs one stored row per event and workflow.
- Events that appear between a workflow change and its baseline poll are treated as existing and never trigger. The same goes for events that appear while a service is disconnected.
- Gmail looks at the 200 most recent matching mails of the last 24 hours, which keeps a full read under Google's quota per user and minute. Past 200, deleting a recent mail can bring back an older one, which then triggers.
- Google Calendar looks at the primary calendar, up to 1,000 events in the window. All-day events never trigger, since they have no start time, and neither do working locations or events the user declined. Events created by AREA never trigger either, so a workflow can't start itself again. A moved event triggers again at its new time.
- Deduplication is at most once: an event is recorded before its workflow runs, so if the server stops between the two, that event never triggers. Retrying would need a status per recorded event, which we leave out.
- The table of recorded events grows with every polled event. It will need a cleanup job once we know how long a provider can resend an old event.
