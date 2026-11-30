# ADR 0003: Repository and deployment

- Date: 2026-11-30
- Status: Accepted

## Context

AREA needs a reproducible local setup, an installable Android build and an automated deployment. The deployed server must remain available for scheduled hooks when clients are closed. The web client and API also need a public HTTPS entry point for users and OAuth callbacks.

This decision deserves a record because hosting affects whether polling continues and determines what infrastructure the team must maintain.

## Alternatives considered

- **Free platform-as-a-service tiers such as those evaluated on Render and Koyeb.** A managed platform reduces VM maintenance. The evaluated tiers can put the server to sleep, which interrupts scheduled polling, and Render deletes its free PostgreSQL database after 30 days.
- **Separate repositories for the server and the clients.** Each repository would get its own history and pipeline. Changes to the API contract would then span two repositories, and the clients could not import the server's types directly.
- **Heroku with student credits.** This would also reduce VM maintenance. The team would need a separate Heroku deployment configuration alongside the Docker Compose setup required for the project.

## Decision

Use a Bun workspaces monorepo with `server/` for the Elysia API and `app/` for the Expo web and Android clients. Keep `docker-compose.yml` at the root and use one CI pipeline to lint, typecheck and test both workspaces. Docker Compose builds the Android APK alongside the server and web images.

Run the deployed stack on one Azure VM using student credits and the same Compose file. Put Caddy in front of the stack to serve HTTPS on the Azure DNS hostname, which is also used for the public OAuth callback. After a merge into `main`, GitHub Actions connects to the VM over SSH, rebuilds and updates the stack.

## Accepted consequences

- The team uses the same Compose configuration locally and on Azure. The VM can keep the server running between requests so hooks continue polling.
- The team owns VM updates, firewall configuration and SSH key management. Rebuilding on the VM makes each deployment slower and uses resources on the same host that runs the application.
- A single VM simplifies operation, but if it goes offline, the web client, the API and polling are all unavailable until it recovers.
