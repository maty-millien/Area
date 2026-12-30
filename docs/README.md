# AREA

An automation platform in the spirit of IFTTT and Zapier, built at Epitech by Amayyas, Maty, Nawfal and Sefkan. A workflow starts from an Action detected in a service, runs REActions in other services, and can branch once on a condition. Workflows are built on the web and followed from Android.

| Path      | Content                                                                     |
| --------- | --------------------------------------------------------------------------- |
| `server/` | Bun + Elysia API: services, workflow validation, engine, scheduler, OpenAPI |
| `app/`    | Expo app for the web and Android, calling the API through Eden              |
| `docs/`   | This file, the project file, technology selections and ADRs                 |

## Develop

Requirements: [Bun](https://bun.sh) 1.4, Node.js and Docker.

```sh
bun install
bun run dev
```

`bun run dev` starts PostgreSQL (`area-db` container, port 5432), the API with reload (port 8080) and Expo (port 8081, press `w` for the web). Ctrl+C stops everything; the data stays in the `area-db` volume. Secrets and OAuth clients are read from `.env`, and missing secrets are generated at each start.

It also fills the database with example data and prints the sign-in in a box once the web client is ready: the confirmed account `demo@area.example` / `area-demo-2026`, four example workflows (three already running: a break reminder every 30 minutes, the Montpellier weather every 15 minutes, French public holidays from an iCal feed, and a disabled GitHub to Discord alert that needs connected accounts), a run history with one failure, and inbox tasks and notifications. The history is only added to an account that has none, and the examples are brought back to their current version at each start. Remove the `area-db` volume to start over.

| Command                        | Effect                                                        |
| ------------------------------ | ------------------------------------------------------------- |
| `bun run ci`                   | Format, lint, typecheck and test both workspaces, like the CI |
| `bun run accessibility`        | Bundle the app and scan every web screen with axe             |
| `bun audit --audit-level=high` | Dependency vulnerability scan, like the CI                    |

Tests need Docker: they start a temporary PostgreSQL, run each server test file at the same time in its own database, then remove it.

## Run with Docker Compose

```sh
sed -e "s|^POSTGRES_PASSWORD=|&$(openssl rand -hex 24)|" \
  -e "s|^AREA_DB_PASSWORD=|&$(openssl rand -hex 24)|" \
  -e "s|^BETTER_AUTH_SECRET=|&$(openssl rand -base64 32)|" \
  -e "s|^CONNECTIONS_KEY=|&$(openssl rand -base64 32)|" .env.example > .env
docker compose up --build -d
```

| Result      | Where                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Web client  | http://localhost:8081, served by Caddy, which forwards the API routes                                   |
| API         | http://localhost:8080, published on localhost only                                                      |
| Android APK | `mkdir -p artifacts/android && docker compose run --rm --build apk` writes `artifacts/android/area.apk` |

The APK embeds `http://localhost:8080`: run `adb reverse tcp:8080 tcp:8080` on an emulator or USB phone, or build with `--build-arg ANDROID_API_URL=<address>`. Stop the stack with `docker compose down`.

The server address can be changed in the app, so the APK accepts plain `http://` servers, which Android blocks by default. We can't limit this to some addresses, because the user picks them. The accepted cost: on an `http://` address, the password and the session travel unencrypted, so keep it for a local network. A domain name typed without a scheme uses `https://`; only `localhost` and IP addresses get `http://`.

Copy the example with the command above to generate the four required Compose secrets. Leave the optional entries empty to use the local defaults. Set all entries for a provider together when enabling it: with only some of them, the server refuses to start and names the missing ones.

| Variable ([`.env.example`](../.env.example))                      | Description                                                                                                                       |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD`                                               | PostgreSQL superuser password                                                                                                     |
| `AREA_DB_PASSWORD`                                                | Password of the `area` user the API connects with (letters, digits, `-` and `_`)                                                  |
| `BETTER_AUTH_SECRET`                                              | Signs the session cookies, from `openssl rand -base64 32`                                                                         |
| `CONNECTIONS_KEY`                                                 | Encrypts the stored service tokens (AES-256-GCM), from `openssl rand -base64 32`                                                  |
| `BREVO_API_KEY`, `BREVO_EMAIL_SENDER`                             | Optional pair for sending account confirmation emails. See [Confirmation emails](#confirmation-emails).                           |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                        | Google OAuth client for sign-in, Gmail and Calendar, empty to disable Google                                                      |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`                        | GitHub OAuth app, empty to disable GitHub                                                                                         |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN` | Discord application and its bot token, empty to disable Discord                                                                   |
| `EXPO_PUBLIC_API_URL`, optional                                   | Override the API address for local Expo development. The Docker builds configure their own address.                               |
| `BETTER_AUTH_URL`, optional                                       | Public address of the web client and API, base of every OAuth callback, without a final slash; `http://localhost:8081` by default |
| `AREA_DOMAIN`, optional                                           | Hostname served by Caddy. When empty, Caddy serves local HTTP.                                                                    |
| `AREA_API_PORT`, `AREA_WEB_PORT`, `AREA_WEB_HTTPS_PORT`, optional | Host ports of the API (localhost only) and of the web client over HTTP and HTTPS; 8080, 8081 and 8443 by default                  |

Compose constructs `DATABASE_URL` from `AREA_DB_PASSWORD`. The [Azure workflow](../.github/workflows/deploy.yml) supplies the four required values from GitHub Actions secrets, sets the public HTTPS address from `AZURE_HOST`, and maps `OAUTH_GITHUB_CLIENT_ID` and `OAUTH_GITHUB_CLIENT_SECRET` to the server's `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.

## Confirmation emails

AREA sends a 6-digit code at registration and when an unconfirmed user signs in with the right password. The code expires after 5 minutes or 3 failed attempts. Requesting another code replaces it. Entering it confirms the account and starts a session.

If both settings below are missing, the server prints the code in its logs. Restrict log access and configure email before inviting users. If only one setting is supplied, the server refuses to start.

1. Create a [Brevo account](https://www.brevo.com/), then register and verify a sender address in the Senders settings. Authenticate a domain you control if available. Brevo can temporarily rewrite unverified sending domains to its own domain.
2. Create an API key in the SMTP & API settings, and enable transactional email sending if required by the account.
3. Set `BREVO_API_KEY` to that API key and `BREVO_EMAIL_SENDER` to the verified sender email address. Use GitHub repository secrets for deployment or `.env` locally.
4. After deployment, register with an inbox you control and enter the code in AREA. The server waits for the [Brevo email API](https://developers.brevo.com/reference/send-transac-email) to accept the message.

## Connect services

Each OAuth provider sends the user back to `<BETTER_AUTH_URL>/api/oauth/<provider>/callback`. Register that address on the provider's app (`http://localhost:8080` with `bun run dev`).

- **Google**: one client for sign-in, Gmail and Calendar. Enable the Gmail and Google Calendar APIs, and add `<BETTER_AUTH_URL>/api/auth/callback/google` for sign-in.
- **GitHub**: an OAuth app; AREA asks for the `repo` scope.
- **Discord**: an application with a bot (Message Content intent). Connecting adds the bot to a server you manage, and the nodes only reach that server's channels. Copy a channel ID with Developer Mode (Settings, Advanced), then a right click on the channel.

Timer, Weather, iCal and the AREA inbox need no account. An iCal feed must be a public HTTP or HTTPS address: private addresses and redirects are refused, and downloads stop at 5 MiB or 10 seconds.

## Deployment

Each push to `main` runs [`deploy.yml`](../.github/workflows/deploy.yml): over SSH, it fast-forwards `~/area` on the Azure VM, rebuilds the stack and checks the public web and API over HTTPS. A second job builds the APK for the public address, downloadable as the `area-android` artifact. Why one VM: [ADR 0003](adr/0003-DEPLOYMENT.md).

To prepare the VM once: Docker Compose 2.23.1 or newer, a DNS label on its public IP, ports 22, 80 and 443 open, a deployment user with Docker access and a read-only deploy key, and a clean checkout of `main` in `~/area`. The repository secrets are the source of truth: each deployment rewrites the VM `.env` from them, with `AREA_WEB_PORT=80`, `AREA_WEB_HTTPS_PORT=443` and `BETTER_AUTH_URL=https://<AZURE_HOST>`, then applies the database passwords to PostgreSQL. Changing a secret takes effect at the next deployment. Changing `CONNECTIONS_KEY` drops every service connection, and changing `BETTER_AUTH_SECRET` signs everyone out.

| Repository setting                                                                                                                                                    | Kind             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `AZURE_HOST`, `AZURE_SSH_USER`                                                                                                                                        | Variable         |
| `BREVO_API_KEY`, `BREVO_EMAIL_SENDER`                                                                                                                                 | Secret, optional |
| `AZURE_SSH_PRIVATE_KEY`, `AZURE_SSH_KNOWN_HOSTS`, `POSTGRES_PASSWORD`, `AREA_DB_PASSWORD`, `BETTER_AUTH_SECRET`, `CONNECTIONS_KEY`                                    | Secret           |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `OAUTH_GITHUB_CLIENT_ID`, `OAUTH_GITHUB_CLIENT_SECRET`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN` | Secret, optional |

GitHub forbids secret names starting with `GITHUB_`, so `OAUTH_GITHUB_CLIENT_ID` and `OAUTH_GITHUB_CLIENT_SECRET` become `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` on the VM.

## Checks

On every pull request, [`ci.yml`](../.github/workflows/ci.yml) runs `bun run ci` against a fresh PostgreSQL, bundles the app for every platform with `expo export`, scans every web screen with axe ([accessibility audit](ACCESSIBILITY.md)) and builds the server and web images. [`dependencies.yml`](../.github/workflows/dependencies.yml) fails on any `high` or `critical` advisory, on every pull request and daily ([SEC-DEPS evidence](PROJECT.md#sec-deps-evidence)).

## API

The OpenAPI description is generated from each route's schema: browsable at `/openapi`, raw at `/openapi/json`. A test calls every documented operation and checks its status and response shape.

| Route                                                                             | Purpose                                                                  |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `GET /about.json`                                                                 | Services, Actions and REActions with their parameters and published keys |
| `GET /api/health`                                                                 | State of the database, OAuth providers and scheduler                     |
| `GET /api/services`, `POST /api/services/:id/connect`, `DELETE /api/services/:id` | Connection state, connect, disconnect                                    |
| `GET`, `POST /api/workflows`                                                      | List workflows, create one (disabled)                                    |
| `GET`, `PUT`, `PATCH`, `DELETE /api/workflows/:id`                                | Read, replace, enable or disable, delete                                 |
| `GET /api/workflows/:id/runs`, `GET /api/runs/:id`                                | Run history and one run with its steps                                   |
| `GET /api/inbox`, `DELETE /api/inbox/:id`, `DELETE /api/inbox`                    | Inbox items, complete one, dismiss all notifications                     |

## Documentation

- [PROJECT.md](PROJECT.md): plan, services, additional features and where to check them, architecture, changes and team.
- [HOWTOCONTRIBUTE.md](HOWTOCONTRIBUTE.md): how to add a Service, Action or REAction.
- [ACCESSIBILITY.md](ACCESSIBILITY.md): the WCAG AA audit of both clients.
- [adr/](adr/): decision records for the [workflow engine](adr/0001-WORKFLOW-ENGINE.md), [hooks](adr/0002-HOOKS.md) and [deployment](adr/0003-DEPLOYMENT.md).
- [stack/](stack/): technology selections for the [server](stack/SERVER.md), [persistence](stack/PERSISTENCE.md) and [front-end](stack/FRONTEND.md).
- [SUBJECT.md](SUBJECT.md): the official subject, read-only.
