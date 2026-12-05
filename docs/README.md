# AREA

An automation platform in the spirit of IFTTT and Zapier, built for Epitech by Amayyas, Maty, Nawfal and Sefkan. A workflow starts from an Action detected in a service (a failed GitHub run, a new mail, an event in the Epitech planning), runs REActions in other services, and can branch once on a condition. Workflows are built on the web and monitored from Android.

## Repository

| Path              | Content                                                                         |
| ----------------- | ------------------------------------------------------------------------------- |
| `server/`         | Bun + Elysia API: workflow validation and engine, services, OpenAPI description |
| `server/drizzle/` | SQL migrations, applied when the server starts                                  |
| `app/`            | Expo app, built for the web and Android, calling the server through Eden        |
| `docs/`           | This file, the project decisions, technology selections and ADRs                |

## Setup

Requirements: [Bun](https://bun.sh) 1.4 and a PostgreSQL 18 database. To run one locally:

```sh
docker run -d --name area-db -p 5432:5432 -e POSTGRES_PASSWORD=area postgres:18
bun install
```

| Variable              | Used by      | Example                                            |
| --------------------- | ------------ | -------------------------------------------------- |
| `DATABASE_URL`        | Server       | `postgres://postgres:area@localhost:5432/postgres` |
| `PORT`                | Server       | `8080` (default)                                   |
| `TEST_DATABASE_URL`   | Server tests | A separate database the tests can write to         |
| `EXPO_PUBLIC_API_URL` | App          | `http://localhost:8080` (default)                  |

The Docker Compose stack (server, web client, Android APK) isn't in the repository yet. Its design is in [ADR 0003](adr/0003-DEPLOYMENT.md).

## Running

| Command                        | Effect                                                                                  |
| ------------------------------ | --------------------------------------------------------------------------------------- |
| `bun run dev:server`           | Server on `http://localhost:8080` with reload, migrations applied at start              |
| `bun run dev:app`              | Expo dev server: `w` opens the web client, Expo Go scans the QR code, `a` opens Android |
| `bun run ci`                   | Format and lint (oxfmt, oxlint), typecheck both workspaces, run the server tests        |
| `bun --cwd server db:generate` | New migration after a change to `server/src/db/schema.ts`                               |

Accounts aren't implemented yet: every request acts as a single development user.

## API

The server serves its OpenAPI description, generated from each route's schema, with a browsable UI at `/openapi` and the raw JSON at `/openapi/json`. Main routes:

| Route                                              | Purpose                                                                            |
| -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `GET /about.json`                                  | Services, Actions and REActions, with parameters as JSON Schema and published keys |
| `GET /api/services`                                | Services and their connection state                                                |
| `DELETE /api/services/:id`                         | Disconnect a service                                                               |
| `GET`, `POST /api/workflows`                       | List workflows, create one (disabled)                                              |
| `GET`, `PUT`, `PATCH`, `DELETE /api/workflows/:id` | Read, replace, enable or disable, delete a workflow                                |
| `GET /api/workflows/:id/runs`                      | Last 100 runs of a workflow, newest first                                          |
| `GET /api/runs/:id`                                | One run, with each step and the failure if any                                     |

The workflow format, references such as `{{ trigger.branch }}` and failure rules are in [ADR 0001](adr/0001-WORKFLOW-ENGINE.md).

## Documentation

- [PROJECT.md](PROJECT.md): every decision in short, with services, additional features, plan, ownership and the contribution workflow.
- [DESIGN.md](DESIGN.md): logo, colors, font and component rules for both clients.
- [stack/](stack/): technology selections for the [server](stack/SERVER.md), [persistence](stack/PERSISTENCE.md) and [front-end](stack/FRONTEND.md).
- [adr/](adr/): architecture decision records for the [workflow engine](adr/0001-WORKFLOW-ENGINE.md), [hooks](adr/0002-HOOKS.md) and [deployment](adr/0003-DEPLOYMENT.md).
- [SUBJECT.md](SUBJECT.md): the official subject, read-only.
