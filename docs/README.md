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

### Run the API, PostgreSQL and web client with Docker Compose

```sh
cp .env.example .env
docker compose up --build -d
curl -fsS http://localhost:8081/about.json
docker compose down
```

Compose starts PostgreSQL and waits for it before starting the API. The API applies the migrations and connects as the non-superuser `area`. PostgreSQL stays on the Compose network, and the named volume keeps its data between runs. The API is published only on localhost. Set `AREA_API_PORT` in `.env` if port 8080 is already in use.

The example passwords are for local use. Before creating a database on another environment, choose unique passwords and use URL-safe characters for `AREA_DB_PASSWORD` (letters, digits, hyphens and underscores). PostgreSQL initializes the credentials only when the data volume is empty.

Open the web client at [localhost:8081](http://localhost:8081). The web image exports Expo to static files and serves them with Caddy. The browser uses the same address for the site and API, and Caddy forwards API requests to the server container. Set `AREA_WEB_PORT` in `.env` if port 8081 is already in use.

### Build the Android APK with Docker Compose

```sh
mkdir -p artifacts/android
docker compose run --rm --build apk
```

The one-off build exports `artifacts/android/area.apk`. Expo generates the native project in the image, and Gradle builds a signed APK with the JavaScript bundle included. The preview build uses the generated debug key for signing and supports ARM64 and x86-64 devices and emulators. It is intended for direct installation, not for Google Play. The builder runs on Linux x86-64, so Docker Desktop emulates it on Apple Silicon.

Set `ANDROID_API_URL` in `.env` to an HTTPS API address reachable by the device before building. The value is embedded in the APK. The default `localhost` points to the device itself when the APK is installed.

The Azure deployment is described in [ADR 0003](adr/0003-DEPLOYMENT.md).

## Pull request checks

The [CI workflow](../.github/workflows/ci.yml) runs on every pull request. The checks job starts a fresh PostgreSQL 18 service, sets `TEST_DATABASE_URL` and runs `bun run ci` before building the server and web images with Docker Compose. CI also reports source fixes that the local check command would otherwise apply automatically.

The Android job builds the signed preview APK in parallel. Download it as the `area-android` artifact from the workflow run.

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
- [stack/](stack/): technology selections for the [server](stack/SERVER.md), [persistence](stack/PERSISTENCE.md) and [front-end](stack/FRONTEND.md).
- [adr/](adr/): architecture decision records for the [workflow engine](adr/0001-WORKFLOW-ENGINE.md), [hooks](adr/0002-HOOKS.md) and [deployment](adr/0003-DEPLOYMENT.md).
- [SUBJECT.md](SUBJECT.md): the official subject, read-only.
