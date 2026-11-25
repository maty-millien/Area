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

**Decision:** 7 services with 10 Actions and 4 REActions (14, for a minimum of 10), kept small on purpose. The subject says each service offers at least two components, so every service has two, and no evaluator can discard one for having a single component. Gmail and Calendar share one Google consent, so an evaluator may count them as one service: we count them that way, which gives 3 OAuth2 services (Google, GitHub, Discord) out of 6, exactly the half the subject requires. If an evaluator also refuses Timer as a service, 3 of 5 remain. Discord goes through OAuth2 with the `bot` scope: the user adds our bot to their server during consent, and the bot both reads new messages (by polling the channel, with the Message Content intent, which needs no review under 100 servers) and posts. A webhook could only post.

| Service | OAuth2 | Actions | REActions | Use case |
|---|---|---|---|---|
| Gmail | Google | New mail matching a search | Send a mail | Forward school mails, mail the team |
| Google Calendar | Google | Event starts within N minutes | Create an event | Block time to fix or prepare |
| GitHub | GitHub | Workflow run failed | Create an issue | Follow our own repositories |
| Discord | Discord | New message in a channel | Post a message in a channel | Team notifications, commands from the team channel |
| Timer | No | Every day at a time, every N minutes | | Scheduled workflows, reliable demo trigger |
| iCal feed | No | Event starts within N minutes, new event added | | Epitech planning from its .ics URL, alert when a defense is added |
| Weather | No | Rain forecast tomorrow, temperature below a threshold tomorrow (Open-Meteo, no key) | | Daily personal reminders |

We dropped Google Drive, Notion, RSS and the extra GitHub Actions and REActions to keep the work small. Any of them can come back later if a workflow needs it.

Demo workflow with 4 reactions: a GitHub workflow run fails. If the branch is `main`, the workflow creates an issue with the run link, posts in the team's Discord channel, mails the commit author, and blocks one hour in their calendar the next morning. On any other branch, it only posts in Discord.

Known limit: while our Google app stays in testing mode, Google lets at most 100 declared test users in and expires refresh tokens after 7 days, which stops Google hooks for that user. The Gmail read scope is restricted, so leaving testing mode would need a security review we won't do. We reconnect Google accounts before each demo and document it.

### Additional features

Which features add up to 8+ points, and who owns each? The subject asks us to pick against our weaknesses and across domains. Some features overlap with work we must do anyway: ENG-ADR (1) with the decision records, SEC-DEPS (1) and SYS-RELEASE (2) with the CI, ENG-EXT (2) with the connector design.

**Decision:** 8 points, the exact minimum: one AI feature that puts a model inside workflows, and five small features that build on work the base already needs. Owners are proposed in Ownership.

| Id | Points | Owner | Why we take it |
|---|---|---|---|
| AI-NODE | 3 | Maty | A model node in workflows, for example summarizing a mail before posting it to Discord, or classifying an issue to feed the condition node. Behind an abstraction with a deterministic implementation and a real one on Azure OpenAI (`gpt-5-mini`), billed on the Azure for Students credits. Student subscriptions start at quota tier 0 (500 requests and 500k tokens per minute for `gpt-5-mini`). If our subscription can't deploy it, the fallback is the Gemini API free tier. |
| AI-PROMPT | 1 | Maty | Prompts already have to live somewhere; keeping them as versioned files outside the code is little extra work once AI-NODE exists. |
| SYS-HEALTH | 1 | Sefkan | One endpoint checking the database, Google and GitHub, and the hook scheduler. Useful on the VM anyway. |
| SYS-SECRETS | 1 | Nawfal | We handle OAuth client secrets and tokens from day one; a `.env.example` and secret scanning in CI cover it. |
| SEC-DEPS | 1 | Amayyas | A dependency scan job in the CI we already write, over the server and the Expo app. |
| ENG-ADR | 1 | Sefkan | This file already records alternatives and consequences; the records reuse it. |

Accepted risk: no margin. If one feature isn't fully delivered, we fall under 8 points. We can still add one at the MVP milestone, the last point where the selection can change.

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

**Decision:** The web build of the Expo app. The builder is a list of steps made of plain React Native components: the trigger, then the reactions stacked below it, and a condition opening two side-by-side columns. It matches the model (linear chain, one condition, branches that never merge), works with a keyboard, and needs no web-only library. We dropped the React Flow canvas: it is a DOM library that doesn't run in React Native, so it would need a separate web-only component, and a canvas is hard to make keyboard accessible. One codebase keeps both clients at the same features, since the subject counts the less complete one. Accepted cost: react-native-web produces less semantic HTML, so the WCAG AA audit will need more fixes.

### Mobile client

Android, with a configurable server address. Lists, enables, disables and monitors workflows, no builder. Must meet WCAG AA and support 2 languages.

Options: Kotlin native (Jetpack Compose), React Native (shares language and maybe code with the web), Flutter.

**Decision:** React Native with Expo. Same language and libraries as the server and the web client. We all have iPhones, so we develop with Expo Go on them and test Android in the Android Studio emulator, where we install the APK built by Docker Compose. Retest OAuth redirects and secure storage on Android often, since they differ from iOS. The defense shows the APK in the emulator. iOS works from the same code and is the subject's bonus, but we only show it through Expo Go: a real iOS install needs the $99 per year Apple Developer account.

## Architecture

### Authentication

Local accounts with email confirmation, plus OIDC login. Which OIDC provider, how an external identity links to a local user, and how delegated OAuth2 tokens are stored, refreshed and revoked.

Options for OIDC: Google, GitHub (OAuth2 only, not OIDC), Microsoft. Session format: JWT or server sessions.

**Decision:** Google for OIDC, because it is a real OIDC provider and the same Google account can grant OAuth2 access to Gmail and Calendar. Accounts, email confirmation, Google login and sessions use Better Auth, which has Elysia and Expo integrations, instead of writing them ourselves. Sessions are stored in PostgreSQL: a cookie on the web, a token in SecureStore on mobile. Accepted cost: Better Auth imposes its own tables, and we must be able to explain at the defense what it does for us. Service OAuth2 tokens (GitHub, Discord, Google scopes) are encrypted with AES-256-GCM before they reach the database, with the key in an environment variable on the VM. A database dump alone reveals no token, and GCM rejects a token altered in the database. Key rotation and token refresh are still open.

### Workflow model

How a workflow is stored and validated: a trigger, a linear chain of reactions, at most one condition with two branches that never merge, no fixed maximum of reactions. Still to choose:

- storage shape (rows per node, or one JSON graph);
- key path syntax and how saving rejects undeclared keys;
- what happens at runtime when a referenced value is missing;
- whether an empty branch is valid;
- what a failed node does to the rest of the run.

**Decision:** A workflow is one row with its graph (nodes and edges) in a JSONB column, validated against a schema on save. It maps directly to the list the builder shows, and a save is a single atomic write. A reference to a value missing at runtime, like `{{ trigger.subject }}` on a mail without a subject, fails the node and ends the run as failed, with the missing key in the run record. Accepted cost: optional fields can fail runs, so Actions should publish an empty string rather than nothing when a field is optional. A failed node stops the run, marked as failed, and no later node runs, since later nodes may depend on its output. An empty condition branch is valid and ends the run as succeeded, which expresses "on `main` do X, otherwise nothing". Nodes reference earlier values as `{{ node.key }}`, like `{{ trigger.subject }}` or `{{ node_2.file_id }}`, as in the subject. Substitution is a plain text replacement that never evaluates code, and a reference to a key the node type doesn't declare is refused on save.

### Hooks

How Actions are detected without any client open, and how the same event is never handled twice.

Options: polling on a schedule, webhooks when the service offers them, or both. Deduplication by event id or last seen cursor, persisted per subscription.

**Decision:** Polling only, on a schedule. One mechanism to build and test, and no public URL needed. Accepted cost: detection is delayed by the polling interval, and API rate limits cap how often we can poll. Each detected event id is stored with its workflow under a unique constraint, so an event already seen is skipped, even if it arrives late or out of order. A new workflow's first poll records the existing events without triggering anything, so enabling a Gmail workflow doesn't replay the whole inbox.

### API contract

The OpenAPI description is the contract between client and server developers, and a test must fail when it disagrees with the code.

Options: code-first (generated from the server), spec-first (written by hand, server validated against it). Typed clients generated from it or written by hand.

**Decision:** Code-first. Elysia generates the OpenAPI description from the TypeBox schema of each route and serves it with a browsable UI. A test calls the routes and checks each response against the served description, so it fails when they disagree. The description is also committed as a snapshot, so a pull request that changes the contract shows it in its diff. The app calls the server through Eden, typed from the server code.

### Service discovery

The schema of the endpoint listing services, Actions and REActions with their parameters, so clients never hard-code the catalogue. It must be versioned.

**Decision:** `GET /about.json`, the name the subject's catalogue already uses. It carries a `schemaVersion`, and each Action and REAction gives its id, description, parameters as JSON Schema and the keys it publishes. The builder generates its forms from these schemas, so a new Action needs no client change.

## Delivery

### Repository and deployment

Docker Compose must build and run everything and produce the Android APK. CI must lint, test and build each contribution, then deploy without manual steps. The product must be online behind a public URL.

**Decision:** Everything runs on one Azure VM paid with Azure for Students credits ($100 per member, no card). The VM runs the same `docker-compose.yml` we deliver, with Caddy in front for automatic HTTPS on the free Azure DNS name (`<label>.<region>.cloudapp.azure.com`), which Google accepts as an OAuth redirect. On each merge into `main`, GitHub Actions connects over SSH and rebuilds the stack on the VM. Nothing sleeps, so the polling hooks keep running.

We rejected free PaaS tiers: Render and Koyeb put the server to sleep, which stops polling, and Render deletes its free Postgres after 30 days. Heroku (Student Pack credit) would need a second, Heroku-specific configuration. Accepted cost: we maintain the VM (updates, firewall, SSH keys), and building on it makes each deploy slower. The repository is a Bun workspaces monorepo: `server/` (Elysia) and `app/` (Expo, web and Android) with `docker-compose.yml` at the root. The app imports the server's types for Eden, and one CI covers both.

### Accessibility and languages

Which 2 languages, which i18n library per client, and which tools for the WCAG AA audit (axe, Lighthouse, Android Accessibility Scanner).

**Decision:** English and French on both clients, with i18next and react-i18next, which work on web and Android alike. expo-localization picks the device or browser language. The audit uses axe only: axe-core in Playwright tests and in CI on the web build. Since the Android app renders the same screens from the same code, we audit those screens once, on the web. Accepted risk: Android draws native views, not HTML, so axe can't see Android-only issues such as TalkBack labels or touch target sizes, and an evaluator may ask for an Android check.

## Team

### Method and tools

How we plan and split work. The GitHub project [Area](https://github.com/users/maty-millien/projects/16) already exists.

Options: Kanban with weekly sync, short Scrum sprints matching the milestones.

**Decision:** Kanban on the GitHub project, with a limit of tasks in progress per person and a weekly sync. The subject's three milestones are the deadlines.

### Architecture question per member

Each member picks one significant technical question to investigate at Plan, and defends a decision they contributed to at the final defense.

| Member | Question |
|---|---|
| Amayyas | How does the builder keep a workflow valid (one condition, no merging branches) and usable with a keyboard and a screen reader? |
| Maty | How does the engine run a workflow, pass data between nodes and record failures? |
| Nawfal | How do hooks poll many services on a schedule without missing or repeating events, within API rate limits? |
| Sefkan | How do secrets and the token encryption key reach the VM without being in the repository, the images or the logs? |

Proposed by Maty, to be confirmed by each member.

### Ownership

Who leads which part (server, web, mobile, infrastructure). The subject expects work spread evenly.

**Decision:** Proposal, to be confirmed by the group. Maty also works on every part of the project, across the server, the app and the infrastructure. The split below says who leads each part day to day.

| Member | Leads | Features |
|---|---|---|
| Amayyas | The Expo app: web builder, mobile screens, i18n, accessibility | SEC-DEPS |
| Maty | Server core: Elysia, workflow engine, validation, OpenAPI | AI-NODE, AI-PROMPT |
| Nawfal | Services and hooks: OAuth2 connections, token encryption, polling and deduplication | SYS-SECRETS |
| Sefkan | Infrastructure: Docker Compose with the APK build, Azure VM, Caddy, CI and deployment | SYS-HEALTH, ENG-ADR |

Everyone adds Actions and REActions to the services they use.
