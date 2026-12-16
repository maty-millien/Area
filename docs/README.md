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

Requirements: [Bun](https://bun.sh) 1.4, Node.js for Expo, and Docker for PostgreSQL 19.

```sh
bun install
bun run dev
```

`bun run dev` starts PostgreSQL in the `area-db` container on port 5432, the API on port 8080 with reload on save, and Expo on port 8081 (press `w` for the web client). Stopping it with Ctrl+C stops all three and removes the container. The data stays in the `area-db` volume. The script reads `BETTER_AUTH_SECRET`, `CONNECTIONS_KEY` and the OAuth clients from `.env` and generates each secret that is empty, which signs you out and drops your service connections at each start.

Once the API answers, `scripts/dev.ts` creates the confirmed account `demo@area.example` with the password `area-demo-2026`, and two disabled example workflows: a break reminder and a Montpellier weather report. Neither needs a connected service. Each start brings them back to the current examples, and leaves your other workflows alone. To see them run, turn one on, close the tab and reopen it after about 90 seconds: the first check only records the current minute, and the run starts at the next one. Turn it off afterwards.

| Variable                | Used by      | Example                                                                         |
| ----------------------- | ------------ | ------------------------------------------------------------------------------- |
| `DATABASE_URL`          | Server       | `postgres://postgres:area@localhost:5432/postgres`                              |
| `PORT`                  | Server       | `8080` (default)                                                                |
| `BETTER_AUTH_SECRET`    | Server       | Output of `openssl rand -base64 32`, signs the session cookies                  |
| `BETTER_AUTH_URL`       | Server       | `http://localhost:8080`, the public address of the API                          |
| `CONNECTIONS_KEY`       | Server       | Output of `openssl rand -base64 32`, encrypts the service tokens                |
| `GOOGLE_CLIENT_ID`      | Server       | OAuth client of the Google Cloud project, empty to disable Google               |
| `GOOGLE_CLIENT_SECRET`  | Server       | Secret of the same OAuth client                                                 |
| `GITHUB_CLIENT_ID`      | Server       | GitHub OAuth app, empty to disable connecting GitHub                            |
| `GITHUB_CLIENT_SECRET`  | Server       | Secret of the same OAuth app                                                    |
| `DISCORD_CLIENT_ID`     | Server       | Discord application, empty to disable connecting Discord                        |
| `DISCORD_CLIENT_SECRET` | Server       | Secret of the same application                                                  |
| `DISCORD_BOT_TOKEN`     | Server       | Discord bot token for reading and posting messages                              |
| `TEST_DATABASE_URL`     | Server tests | A separate database the tests can write to                                      |
| `EXPO_PUBLIC_API_URL`   | App          | `http://localhost:8080` (default), set before starting Expo or building the app |

### Connect services locally

Each OAuth provider sends the user back to `<BETTER_AUTH_URL>/api/oauth/<provider>/callback`, so register `http://localhost:8080/api/oauth/github/callback` (or `google`, `discord`) on the provider's app for `bun run dev`, and port 8081 for Docker Compose. The Google client also needs the Gmail API and Google Calendar API enabled in its project. The GitHub OAuth app asks for the `repo` scope. The Discord application needs a bot with the Message Content intent and the token in `DISCORD_BOT_TOKEN`. Connecting Discord adds the bot to a server you manage with View Channel, Send Messages and Read Message History, and the nodes only reach channels of that server. To copy a channel ID, enable Developer Mode in Discord (Settings, Advanced), then right click the channel.

A node that needs an account fails with "Connect <provider> first" until it is connected in Settings. Timer, Weather, iCal and the AREA inbox need no account. An iCal feed must be a public HTTP or HTTPS address: private destinations and redirects are refused, and the download stops at 5 MiB or 10 seconds.

### Run the API, PostgreSQL and web client with Docker Compose

```sh
sed -e "s|^BETTER_AUTH_SECRET=|&$(openssl rand -base64 32)|" \
  -e "s|^CONNECTIONS_KEY=|&$(openssl rand -base64 32)|" .env.example > .env
docker compose up --build -d
curl -fsS http://localhost:8081/about.json
docker compose down
```

The same `docker-compose.yml` runs locally and on the Azure VM: only `.env` differs. The root `Dockerfile` builds every image, one target per service (`server`, `web`, `apk`). Compose starts PostgreSQL and waits for it before starting the API. The API applies the migrations and connects as the non-superuser `area`. PostgreSQL stays on the Compose network, and the named volume keeps its data between runs. The API is published only on localhost. Set `AREA_API_PORT` in `.env` if port 8080 is already in use.

The example passwords are for local use. Before creating a database on another environment, choose unique passwords and use URL-safe characters for `AREA_DB_PASSWORD` (letters, digits, hyphens and underscores). PostgreSQL initializes the credentials only when the data volume is empty.

Open the web client at [localhost:8081](http://localhost:8081). The web image exports Expo to static files and serves them with Caddy. The browser uses the same address for the site and API, and Caddy forwards API requests to the server container. Set `AREA_WEB_PORT` and `AREA_WEB_HTTPS_PORT` in `.env` if port 8081 or 8443 is already in use. The services restart with Docker until you stop them with `docker compose down`.

### Build the Android APK with Docker Compose

```sh
mkdir -p artifacts/android
docker compose run --rm --build apk
```

The one-off build exports `artifacts/android/area.apk`. Expo generates the native project in the image, and Gradle builds a signed APK with the JavaScript bundle included. The preview build uses the generated debug key for signing and targets ARM64, which covers phones and the Android Studio emulator on Apple Silicon. It is intended for direct installation, not for Google Play. The builder runs on Linux x86-64, so Docker Desktop emulates it on Apple Silicon.

A local build embeds `http://localhost:8080` as its API address, which points to the device itself. Run `adb reverse tcp:8080 tcp:8080` to reach the API on your machine from an emulator or USB-connected phone. To embed a different address, run `docker compose build --build-arg ANDROID_API_URL=http://10.0.2.2:8080 apk` (using the Android emulator's host address in this example), then `docker compose run --rm apk`. The deployment workflow embeds the Azure address. The Docker web build uses `EXPO_PUBLIC_API_URL=same-origin`.

## Pull request checks

The [CI workflow](../.github/workflows/ci.yml) runs on every pull request, in three parallel jobs. The first starts a fresh PostgreSQL 19 container in the background, sets `TEST_DATABASE_URL` and runs `bun run ci`, then reports source fixes that the local check command would otherwise apply automatically. The second bundles the app's JavaScript for every platform with `expo export`, which catches bundling errors without compiling native code. The third builds the server and web images from `docker-compose.yml`.

The [dependency scan workflow](../.github/workflows/dependencies.yml) checks `bun.lock` against the GitHub Advisory Database on every pull request, on `main` and every day. A `high` or `critical` advisory fails it. The full report is in each run's summary. See the [SEC-DEPS evidence](PROJECT.md#sec-deps-evidence).

## Azure deployment

The [deployment workflow](../.github/workflows/deploy.yml) runs after pushes to `main`, including PR merges. It connects over SSH, fast-forwards the VM's checkout to the latest `main`, rebuilds the server and web images and waits for the stack. It then requests both the public web page and the API over HTTPS. In parallel, a second job builds the signed APK with `https://<AZURE_HOST>` as its API address. Download it as the `area-android` artifact from the workflow run. Deployments run one at a time. If several merges arrive during a deployment, GitHub can replace a pending run with a newer one. The next run deploys the latest `main`.

### Prepare the VM once

1. Use a Linux VM with Git, Bash, Docker Engine and Docker Compose 2.23.1 or newer, which reads the inline database init script in `docker-compose.yml`. Assign a DNS label to the VM's public IP. Allow inbound TCP 80 and 443 for Caddy and make SSH on TCP 22 reachable from the GitHub Actions runner.
2. Set up a dedicated deployment user with access to Docker. Give it a clean checkout of `main` in `~/area`. AREA's repository is private, so configure read access on the VM. For example, register a separate VM-generated public key as a read-only GitHub deploy key and use the SSH clone URL.
3. In `~/area`, create a private `.env` from `.env.example`. Set `AREA_WEB_PORT=80` and `AREA_WEB_HTTPS_PORT=443`, and choose distinct values for `POSTGRES_PASSWORD` and `AREA_DB_PASSWORD`. Generate `BETTER_AUTH_SECRET` and `CONNECTIONS_KEY` with `openssl rand -base64 32`, keep a copy of `CONNECTIONS_KEY` outside the VM since losing it drops every service connection, set `BETTER_AUTH_URL` to `https://<azure-dns-hostname>`, and fill in the OAuth clients. Register these redirect URIs: `https://<azure-dns-hostname>/api/auth/callback/google` and `https://<azure-dns-hostname>/api/oauth/google/callback` on the Google client, `https://<azure-dns-hostname>/api/oauth/github/callback` on the GitHub OAuth app and `https://<azure-dns-hostname>/api/oauth/discord/callback` on the Discord application. If PostgreSQL has already initialized its volume, preserve its credentials or rotate them in PostgreSQL before updating `.env`.

The deployment passes `AZURE_HOST` to Compose as `AREA_DOMAIN`. With a domain set, Caddy requests a certificate and serves HTTPS on ports 80 and 443. The API is published only on the VM's localhost and the database stays on the internal network. Named volumes preserve the database and Caddy's certificates, and the services restart after a VM reboot if they were running before it.

### Connect GitHub Actions to the VM

Add these values in GitHub under **Settings → Secrets and variables → Actions**:

| Kind     | Name                    | Value                                                                                                                                            |
| -------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Variable | `AZURE_HOST`            | Azure DNS hostname of the VM, without `https://`                                                                                                 |
| Variable | `AZURE_SSH_USER`        | Deployment user on the VM                                                                                                                        |
| Secret   | `AZURE_SSH_PRIVATE_KEY` | Private half of an SSH key dedicated to GitHub Actions, with no passphrase. Add its public half to the user's `authorized_keys` on the VM.       |
| Secret   | `AZURE_SSH_KNOWN_HOSTS` | A verified `known_hosts` entry for `AZURE_HOST`. Read the VM's SSH host public key from a trusted Azure console and prefix it with the hostname. |

The VM-to-GitHub deploy key in the first section and the GitHub-to-VM login key above have different roles. Keep the database passwords on the VM.

To run the same deployment manually as the deployment user, use:

```sh
cd ~/area
git pull --ff-only
AREA_DOMAIN=<azure-dns-hostname> docker compose up --detach --build --wait db server web
curl -fsS https://<azure-dns-hostname>/about.json
```

See [ADR 0003](adr/0003-DEPLOYMENT.md) for the architecture decision.

## Running

| Command                        | Effect                                                                                       |
| ------------------------------ | -------------------------------------------------------------------------------------------- |
| `bun run dev`                  | PostgreSQL, the server with reload and the Expo dev server, all stopped together with Ctrl+C |
| `bun run ci`                   | Format and lint (oxfmt, oxlint), typecheck both workspaces, run the server and app tests     |
| `bun audit --audit-level=high` | Scan both workspaces' dependencies for known vulnerabilities, as the CI does                 |
| `bun run db`                   | New migration after a change to `server/src/db/schema.ts`                                    |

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
- [MVP.md](MVP.md): the updated plan, what changed and why, the core architecture and where each acceptance criterion can be observed.
- [HOWTOCONTRIBUTE.md](HOWTOCONTRIBUTE.md): the node interface and how to add a Service, Action or REAction.
- [stack/](stack/): technology selections for the [server](stack/SERVER.md), [persistence](stack/PERSISTENCE.md) and [front-end](stack/FRONTEND.md).
- [adr/](adr/): architecture decision records for the [workflow engine](adr/0001-WORKFLOW-ENGINE.md), [hooks](adr/0002-HOOKS.md) and [deployment](adr/0003-DEPLOYMENT.md).
- [SUBJECT.md](SUBJECT.md): the official subject, read-only.
