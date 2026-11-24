# Project

This file lists every decision we need to make before building AREA. We brainstorm each one here, then record what we chose and why. Each section gives the question, what the [subject](SUBJECT.md) already imposes, and options worth comparing. Replace `Open` with the decision and its reason once the group agrees.

The three technology selection documents and the architecture decision records due at Plan (milestone 1, one week after the start) will be written from the decisions taken here.

## Numbers we must reach

We are 4 (M = 4): Amayyas, Maty, Nawfal and Sefkan.

| Quantity | Rule | Minimum for us |
|---|---|---|
| Services (S) | S >= 1 + M, half of them through OAuth2 | 5 services, 3 with OAuth2 |
| Actions + REActions (A + R) | A + R >= 2M + 2 | 10 |
| Additional features (D) | sum of categories >= 2M | 8 points |

Counts are taken on the less complete client, so a service only counts once both web and mobile offer it.

## Product

### Use case and users

Who uses our AREA, and which repetitive task does it remove for them? The subject values workflows that save real time, and services we use ourselves. The demo needs one meaningful workflow with at least 4 reaction nodes.

Options: student life (Epitech intranet, mail, Teams, calendar, GitHub), developer workflow (GitHub, Discord, CI notifications), personal productivity (Google Drive, Gmail, Notion, Spotify).

**Decision:** A mix of the three: student life, developer workflow and personal productivity. Each service must still serve a workflow one of us would use.

### Services, Actions and REActions

Which 5+ services, which 3+ use OAuth2, and which 10+ Actions and REActions? Each one should serve a workflow we actually want, not the count.

| Service | OAuth2 | Actions | REActions | Use case |
|---|---|---|---|---|
| | | | | |

**Decision:** Open.

### Additional features

Which features add up to 8+ points, and who owns each? The subject asks us to pick against our weaknesses and across domains. Some features overlap with work we must do anyway: ENG-ADR (1) with the decision records, SEC-DEPS (1) and SYS-RELEASE (2) with the CI, ENG-EXT (2) with the connector design.

| Id | Points | Owner | Why we take it |
|---|---|---|---|
| | | | |

**Decision:** Open.

## Stack

### Server

Language and framework for the application server. It holds the workflow engine, the hooks, OAuth token storage and the OpenAPI description. Full-stack frameworks (Next.js server, Django templates, Rails views) are discouraged.

Options: TypeScript (Fastify, NestJS, Hono), Python (FastAPI), Go, Kotlin (Ktor, Spring). Criteria to compare: OpenAPI generation, background job support, OAuth/OIDC libraries, security track record, what the team already knows.

**Decision:** Bun + Elysia. Maty has already used it, and the OpenAPI plugin documents every route from its TypeBox schema, so the description can't drift from the code. Eden gives the clients typed calls. Accepted cost: a younger framework that is mostly maintained by one person and has broken compatibility between versions.

### Persistence

Where users, subscriptions, encrypted tokens, workflows and execution records live.

Options: PostgreSQL (relational, JSONB for workflow graphs), SQLite (simplest, single writer), MongoDB (document-shaped workflows). Plus a queue or cache if needed (Redis, the database itself as a job queue).

**Decision:** PostgreSQL. Users, subscriptions and tokens are relational, workflow graphs fit in JSONB, and it can also hold a job queue if we need one.

### Web client

Hosts the builder, so it carries most of the UI work. Must meet WCAG AA and support 2 languages.

Options: React (Vite), Vue, Svelte. Builder form: canvas (React Flow), list of steps, form wizard.

**Decision:** The web build of the Expo app, with the builder as a React Flow canvas isolated in a `.web.tsx` file. One codebase keeps both clients at the same features, since the subject counts the less complete one. Accepted cost: react-native-web produces less semantic HTML, so the WCAG AA audit will need more fixes.

### Mobile client

Android, with a configurable server address. Lists, enables, disables and monitors workflows, no builder. Must meet WCAG AA and support 2 languages.

Options: Kotlin native (Jetpack Compose), React Native (shares language and maybe code with the web), Flutter.

**Decision:** React Native with Expo. Same language and libraries as the server and the web client.

## Architecture

### Authentication

Local accounts with email confirmation, plus OIDC login. Which OIDC provider, how an external identity links to a local user, and how delegated OAuth2 tokens are stored, refreshed and revoked.

Options for OIDC: Google, GitHub (OAuth2 only, not OIDC), Microsoft. Session format: JWT or server sessions.

**Decision:** Google for OIDC, because it is a real OIDC provider and the same Google account can grant OAuth2 access to Gmail, Drive and Calendar. Identity linking, session format and token storage are still open.

### Workflow model

How a workflow is stored and validated: a trigger, a linear chain of reactions, at most one condition with two branches that never merge, no fixed maximum of reactions. Still to choose:

- storage shape (rows per node, or one JSON graph);
- key path syntax and how saving rejects undeclared keys;
- what happens at runtime when a referenced value is missing;
- whether an empty branch is valid;
- what a failed node does to the rest of the run.

**Decision:** Open.

### Hooks

How Actions are detected without any client open, and how the same event is never handled twice.

Options: polling on a schedule, webhooks when the service offers them, or both. Deduplication by event id or last seen cursor, persisted per subscription.

**Decision:** Polling only, on a schedule. One mechanism to build and test, and no public URL needed. Accepted cost: detection is delayed by the polling interval, and API rate limits cap how often we can poll. Deduplication is still open.

### API contract

The OpenAPI description is the contract between client and server developers, and a test must fail when it disagrees with the code.

Options: code-first (generated from the server), spec-first (written by hand, server validated against it). Typed clients generated from it or written by hand.

**Decision:** Open.

### Service discovery

The schema of the endpoint listing services, Actions and REActions with their parameters, so clients never hard-code the catalogue. It must be versioned.

**Decision:** Open.

## Delivery

### Repository and deployment

One repository with `server/`, `web/` and `mobile/`, or another layout. Docker Compose must build and run everything and produce the Android APK. CI must lint, test and build each contribution, then deploy without manual steps. The product must be online behind a public URL.

**Decision:** Everything runs on one Azure VM paid with Azure for Students credits ($100 per member, no card). The VM runs the same `docker-compose.yml` we deliver, with Caddy in front for automatic HTTPS on the free Azure DNS name (`<label>.<region>.cloudapp.azure.com`), which Google accepts as an OAuth redirect. On each merge into `main`, GitHub Actions connects over SSH and rebuilds the stack on the VM. Nothing sleeps, so the polling hooks keep running.

We rejected free PaaS tiers: Render and Koyeb put the server to sleep, which stops polling, and Render deletes its free Postgres after 30 days. Heroku (Student Pack credit) would need a second, Heroku-specific configuration. Accepted cost: we maintain the VM (updates, firewall, SSH keys), and building on it makes each deploy slower. The repository layout is still open.

### Accessibility and languages

Which 2 languages, which i18n library per client, and which tools for the WCAG AA audit (axe, Lighthouse, Android Accessibility Scanner).

**Decision:** Open.

## Team

### Method and tools

How we plan and split work. The GitHub project [Area](https://github.com/users/maty-millien/projects/16) already exists.

Options: Kanban with weekly sync, short Scrum sprints matching the milestones.

**Decision:** Open.

### Architecture question per member

Each member picks one significant technical question to investigate at Plan, and defends a decision they contributed to at the final defense.

| Member | Question |
|---|---|
| Amayyas | |
| Maty | |
| Nawfal | |
| Sefkan | |

### Ownership

Who leads which part (server, web, mobile, infrastructure). The subject expects work spread evenly.

**Decision:** Open.
