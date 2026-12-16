# MVP

State of AREA for the MVP defense on 2026-12-16 (12:15 to 13:00), for [#19](https://github.com/maty-millien/Area/issues/19). It covers the updated plan, what changed and why, the core architecture, and what we can show against each MVP expectation of the [subject](SUBJECT.md). Decisions made before the MVP live in [PROJECT.md](PROJECT.md). Provider setup for each connector is in [CONNECTORS.md](CONNECTORS.md).

Status words used below:

- **Done**: written, covered by automated tests, and run in the local Docker Compose stack.
- **In progress**: being written now.
- **Not verified live**: the code and its tests exist, but the tests fake the provider. We have not run it against the real provider or on the Azure VM.

The [integration PR](https://github.com/maty-millien/Area/pull/52) landed on `main` as `b50f321`. The live GitHub and Discord account checks are separate from the deployment checks.

The [Azure deployment job](https://github.com/maty-millien/Area/actions/runs/49775532320/job/153345067365) passed on December 16. The public [catalogue](https://area-epitech.austriaeast.cloudapp.azure.com/about.json) included `timer.local_time`, `weather.current` and both inbox reactions. The [OpenAPI document](https://area-epitech.austriaeast.cloudapp.azure.com/openapi/json) included the inbox, OAuth and health endpoints. The health check returned 503: PostgreSQL and the scheduler were up, but Google, GitHub and Discord were unavailable.

## Updated plan

### What #19 asked for

A GitHub workflow run fails, a condition checks the branch is `main`, then AREA creates an issue and posts on Discord. The workflow is built in the web builder and runs on the Azure VM. A test checks every response against the OpenAPI description, and the core architecture and updated plan are documented.

### What we show instead

`bun run dev` starts PostgreSQL, the API and the web client, then creates a local account and two **disabled** workflows ([README](README.md#setup)). Each workflow is enabled by hand during the demo, then disabled again.

| Workflow           | Trigger               | Then                                                                           | Condition                               | If true                                                             | If false                                    |
| ------------------ | --------------------- | ------------------------------------------------------------------------------ | --------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------- |
| 1. Task and notice | Timer, every 1 minute | `timer.local_time` in Europe/Paris, as node `local`                            | `{{ local.weekday }} contains day`      | `inbox.create_task`, then `inbox.notify` quoting `{{ local.time }}` | `inbox.notify` with the unexpected day      |
| 2. Freezing alert  | Timer, every 1 minute | `timer.local_time`, then `weather.current` for Montpellier, as node `forecast` | `{{ forecast.temperature }} contains -` | `inbox.notify`: freezing                                            | `inbox.notify` with the current temperature |

- Workflow 1 is the subject's minimum: a trigger, one condition, two reactions, and data passed from one step to the next (`{{ local.time }}`). Its condition is always true, since every English weekday ends in `day`. It shows the mechanism, not a real decision.
- Workflow 2 is the real decision: a negative temperature contains `-`, so the branch taken depends on live Open-Meteo data. Open-Meteo needs no account or key.
- Both need no OAuth connection, so the demo doesn't depend on a provider app being configured.

The GitHub to Discord workflow from #19 stays the target for the Final milestone, once it has been checked against the real providers.

### State of the work

| Issue                                                 | Owner   | State                                                                                                        |
| ----------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------ |
| [#14](https://github.com/maty-millien/Area/issues/14) | Nawfal  | Hook scheduler and Timer: done. Discord connector: done with faked API, not verified live                    |
| [#16](https://github.com/maty-millien/Area/issues/16) | Sefkan  | GitHub connector: done with faked API, not verified live                                                     |
| [#17](https://github.com/maty-millien/Area/issues/17) | Sefkan  | Health endpoint (SYS-HEALTH): done                                                                           |
| [#12](https://github.com/maty-millien/Area/issues/12) | Nawfal  | OAuth2 connections and encrypted tokens: done, not verified live                                             |
| [#18](https://github.com/maty-millien/Area/issues/18) | Amayyas | Web builder: done                                                                                            |
| [#15](https://github.com/maty-millien/Area/issues/15) | Sefkan  | Weather and iCal: both trigger pairs implemented. Tested with Open-Meteo and the public French holiday feed. |
| [#44](https://github.com/maty-millien/Area/issues/44) | Maty    | Confirmation emails: open                                                                                    |
| [#19](https://github.com/maty-millien/Area/issues/19) | Maty    | Local demo and OpenAPI response checks done. Live GitHub to Discord run still pending.                       |

After the MVP: run the GitHub to Discord workflow live, finish Gmail and Google Calendar, complete the additional features and the WCAG audit.

## Changes and their reasons

Each change gives the evidence that caused it and what it costs us.

### 1. The demo runs locally on Timer, Weather and an inbox, not GitHub and Discord on the VM

- **Evidence.** The GitHub, Discord and OAuth2 code was only finished in the days before the defense. Their tests simulate the provider. The local rehearsal ran before the merge and did not verify real accounts.
- **Decision.** Keep the subject's shape (trigger, condition, two reactions) with nodes that need no OAuth: Timer, Open-Meteo weather, and a new local inbox (`inbox.create_task`, `inbox.notify`, stored in PostgreSQL, read through `/api/inbox`).
- **Cost.** The demo doesn't prove that OAuth tokens work during a run, nor that polling stays within provider rate limits. Those risks move to the Final milestone. The inbox is an extra service that wasn't in the plan.

### 2. "One workflow end to end in the first week" slipped

- **Evidence.** [PROJECT.md](PROJECT.md) planned a Timer to Discord workflow early, so that the engine, hooks, database and deployment were connected before anyone built on them. The engine ([#11](https://github.com/maty-millien/Area/issues/11)) was merged on 2026-12-01, the scheduler only in the last days.
- **Cost.** Integration happened in the same week as the milestone, which left no time to deploy and test it live.

### 3. Ownership of token encryption moved

- **Evidence.** SEC-CRYPTO was assigned to Sefkan, but token encryption was written by Nawfal inside the OAuth2 connections work (`server/src/connections/crypto.ts`), since the tokens are produced there.
- **Decision.** Nawfal leads SEC-CRYPTO. Sefkan keeps SYS-HEALTH, SYS-SECRETS and ENG-ADR, and the GitHub connector.
- **Cost.** The SEC-CRYPTO evidence note (dump before and after, key rotation) is still to write.

### 4. The selection of additional features is unchanged

We keep the same 8 points. This milestone is the last chance to change it, and we chose not to: each feature still extends something the base needs, and none has proven harder than planned. The accepted risk stays: losing one feature puts us under 8 points.

## Core architecture

### Overview

```text
  Expo app (web + Android)                 Bun + Elysia server                        PostgreSQL
  ------------------------                 -------------------                        ----------
  builder forms  <-- GET /about.json ----  service registry (one file per service)
  workflows      --- Eden typed calls -->  /api/workflows -> validate -> save ------>  workflows (JSONB graph)
  runs, inbox    <-- /api/runs, /inbox --  engine: trigger -> reactions -> condition  runs, inbox
  connections    --- /api/oauth/* ------>  OAuth2 + AES-256-GCM ------------------->  encrypted tokens
                                           scheduler (polls every 10 s) ----------->  events (unique per workflow)
                                           /api/health: database, Google, GitHub, Discord, scheduler
```

All of it runs from one `docker-compose.yml`: PostgreSQL, the server, the web build, and a target that builds the APK.

### Monorepo and contract

- `server/` (Elysia) and `app/` (Expo) in one Bun workspace, one `bun.lock`, one CI.
- Each route declares its TypeBox schema. Elysia builds the OpenAPI description from it and serves it at `/openapi`. The app calls the server through Eden, so a server change that breaks the app fails type checking.
- `server/tests/contract.test.ts` exercises every documented operation. It checks status codes, empty responses, required fields and the structure of JSON bodies against the served description. It does not check every format constraint.

### Services and `about.json`

- Each service is one file in `server/src/services/` that declares its Actions and REActions: id, description, parameters as a JSON Schema, and the keys it publishes.
- `registry.ts` lists the services. The same registry feeds `GET /about.json`, save-time validation, the engine and the scheduler. There is no second catalogue.
- The builder generates its forms from `about.json`, so a new node needs no client change. This is the base of ENG-EXT.

### Workflow model and validation

- A workflow is one row. Its graph is one JSONB value: a trigger, a list of reactions, and at most one condition holding two lists ([ADR 0001](adr/0001-WORKFLOW-ENGINE.md)).
- The format has no slot for a loop, a merge or a second condition, so the schema alone refuses what the subject forbids.
- Nodes read earlier values with `{{ node.key }}`, like `{{ task.id }}` or `{{ forecast.temperature }}`. On save, a reference to a key the node doesn't publish is refused (`server/src/workflows/validate.ts`).

### Engine

`server/src/runs/engine.ts` runs a graph:

1. Puts the trigger outputs in a scope under `trigger`.
2. For each reaction, replaces the `{{ }}` references with plain text (no code is evaluated), checks the parameters against the node's schema, then calls it with a 30 second timeout. Its outputs join the scope under its node id.
3. A condition compares one reference to a fixed value with `equals` or `contains` and runs one of its two branches. An empty branch is valid and ends the run as succeeded.
4. Each step is recorded with its status and times. A missing value fails the node, records the missing key, and ends the run as failed.

### Hooks and scheduler

`server/src/hooks/scheduler.ts`, following [ADR 0002](adr/0002-HOOKS.md):

- Every 10 seconds, the scheduler polls the trigger of each **enabled** workflow, with a 30 second timeout. A workflow still being handled is skipped, so polls of one workflow never overlap.
- Each event id is inserted with its workflow id under a unique constraint, with `ON CONFLICT DO NOTHING RETURNING`. Only the rows that come back start a run, so a repeated event never runs twice.
- The first poll after a workflow is enabled or its trigger changes only records the events it sees (the **baseline**). This is why the demo waits up to 90 seconds: the first poll records the current Timer minute, and the run starts when the next minute begins.
- A poll that fails is logged once and doesn't stop the other workflows. Runs stuck in `running` for 5 minutes are marked failed.
- Timer events are keyed by their time slot, like `2026-12-16T11:21:00.000Z`, so each minute triggers once.

### Health

`GET /api/health` checks the database, Google, GitHub and Discord token endpoints, and whether the scheduler ticked recently. Each check has an 800 ms timeout. It answers 200 when all are up, otherwise 503 with the name of each failing dependency and no internal detail. The demo deliberately runs without OAuth credentials, so the three providers show `down`.

On December 16 at 11:23 CET, the local Docker stack recorded the task and receipt on the true branch, and the weather workflow took the false branch with a live reading of 10.3 °C in Montpellier. With `area-demo-db-1` stopped, the same endpoint identified `database` as `down` in 25 ms. See [the reproduction steps](DEFENSE.md).

### Accounts and service connections

- Better Auth handles accounts, email confirmation, Google login (OIDC) and sessions, stored in PostgreSQL. Cookie on the web, token in SecureStore on Android.
- Connecting GitHub, Discord or Google uses OAuth2. Tokens are encrypted with AES-256-GCM before reaching the database, with the key (`CONNECTIONS_KEY`) only in the environment. An altered ciphertext is refused.
- GitHub and Discord calls always use the workflow owner's connection. Details and limits in [CONNECTORS.md](CONNECTORS.md).

### Deployment and CI

- CI (`ci.yml`) runs format, lint, type checks and the server and app tests on every pull request. A failure shows on the pull request.
- `dependencies.yml` runs `bun audit --audit-level=high` on every pull request and every day (SEC-DEPS).
- `deploy.yml` deploys each merge into `main` to the Azure VM over SSH and builds the Android APK separately ([ADR 0003](adr/0003-DEPLOYMENT.md)). [Deployment of b50f321](https://github.com/maty-millien/Area/actions/runs/49775532320).

## Evidence against the subject

| MVP expectation                                      | Status                   | Evidence                                                                                                                                               |
| ---------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Reproducibly deployable product                      | Done locally             | `docker compose up` after configuring `.env` ([README](README.md)).                                                                                    |
| Workflow end to end: trigger, 2 reactions, condition | Done locally             | Workflows 1 and 2 above, run live during the demo                                                                                                      |
| First technical documentation of the core            | Done                     | This file, [CONNECTORS.md](CONNECTORS.md), [ADR 0001 to 0003](adr/), [README](README.md)                                                               |
| Updated plan and analysis of changes                 | Done                     | Sections above                                                                                                                                         |
| Progress on at least 1/3 of the catalogue points     | Done: 3 points delivered | See the table below                                                                                                                                    |
| Tests cover important behaviors                      | Done                     | `server/tests/`: engine, validation, scheduler, health, connectors, weather, auth, connections, encryption, contract. `app/tests/`: builder and others |
| Lint, tests and build on every contribution          | Done                     | `ci.yml`, `dependencies.yml`, checks shown on each pull request                                                                                        |
| OpenAPI served and covering the MVP endpoints        | Done                     | `/openapi`, `server/tests/contract.test.ts` exercises each documented operation and checks status and response shape.                                  |
| Every member explains their contribution             | Prepared                 | [DEFENSE.md](DEFENSE.md), backed by the git history                                                                                                    |

### Additional features (8 points)

One third of 8 is about 3 points. Delivered: 3 points. Partly observable: the other 5.

| Id          | Points | Lead    | Observable now                                                                                                                                     | Left                                                        |
| ----------- | ------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| SEC-DEPS    | 1      | Amayyas | Delivered: failing scan on [#39](https://github.com/maty-millien/Area/pull/39), evidence note in [PROJECT.md](PROJECT.md)                          | Keep it green                                               |
| ENG-ADR     | 1      | Sefkan  | Delivered: three dated records with status, alternatives and consequences                                                                          | A record per new structural decision (inbox)                |
| SYS-HEALTH  | 1      | Sefkan  | Delivered: `/api/health` names the failing dependency within one second (`health.test.ts`). Stopping the `db` container turns `database` to `down` | Repeat with production credentials                          |
| SEC-CRYPTO  | 2      | Nawfal  | Ciphertext in the `connections` table, tampering refused in `crypto.test.ts`                                                                       | Dump before and after, no token in logs, key rotation, note |
| ENG-EXT     | 2      | Maty    | One registry feeds `about.json`, validation and the builder. [Extension procedure](HOWTOCONTRIBUTE.md)                                             | Add a node live at the defense                              |
| SYS-SECRETS | 1      | Sefkan  | Secrets only in `.env`, `.env.example` in the repository                                                                                           | Secret scanning over the history in CI                      |

## Known limits

- **No live OAuth check**: GitHub, Discord and Google connections are tested with faked providers only.
- **Demo data**: the example account, workflows and execution history are created in a separate local Docker volume. They are not provisioned on Azure.
- **Demo condition**: workflow 1's condition is always true. Workflow 2 carries the real branching.
- **Timer delay**: the first poll is a baseline, so a new or re-enabled Timer workflow first runs at the next slot, up to about 70 seconds later.
- **At most once**: an event recorded just before a server crash never triggers (accepted in ADR 0002).
- **Google testing mode**: refresh tokens expire after 7 days.
