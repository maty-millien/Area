# ADR 0003: Repository and deployment

- Date: 2026-11-30
- Status: Accepted

## Context

AREA needs a reproducible local setup, an installable Android build and automated deployment. The deployed server must stay up for scheduled hooks while clients are closed, and the web client and API need a public HTTPS address for users and OAuth callbacks.

Why a record: hosting decides whether polling keeps running and what infrastructure the team maintains.

## Alternatives considered

- **Free PaaS tiers (Render, Koyeb).** No VM to maintain, but the tiers we evaluated put the server to sleep, which stops polling, and Render deletes its free PostgreSQL after 30 days.
- **Heroku with student credits.** No VM to maintain either, but it needs its own deployment configuration next to the Docker Compose setup the subject requires.
- **Separate repositories for the server and the clients.** Each gets its own history and pipeline, but every API contract change spans two repositories, and the clients can't import the server's types.

## Decision

A Bun workspaces monorepo with `server/` (Elysia API) and `app/` (Expo, web and Android). `docker-compose.yml` sits at the root and builds the server, the web client and the Android APK. One CI pipeline lints, typechecks and tests both workspaces.

The deployed stack runs on one Azure VM paid with student credits, from the same Compose file. Caddy serves HTTPS in front of it on the Azure DNS hostname, which is also the public OAuth callback. After each merge into `main`, GitHub Actions connects to the VM over SSH, rebuilds and restarts the stack.

## Accepted consequences

- The same Compose configuration runs locally and on Azure, and the server never sleeps, so hooks keep polling.
- We own VM updates, the firewall and SSH keys. Building on the VM slows each deploy and takes resources from the running app.
- One VM is simple to run, but when it goes down, the web client, the API and polling all stop until it's back.
