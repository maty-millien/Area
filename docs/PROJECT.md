# Project

The decisions we took before building AREA, and why. The technology selection documents and the architecture decision records due at Plan are written from them.

## Numbers we must reach

We are 4 (M = 4): Amayyas, Maty, Nawfal and Sefkan. Counts are taken on the less complete client, so a service only counts once both web and mobile offer it.

| Quantity                    | Rule                                    | Minimum for us            |
| --------------------------- | --------------------------------------- | ------------------------- |
| Services (S)                | S >= 1 + M, half of them through OAuth2 | 5 services, 3 with OAuth2 |
| Actions + REActions (A + R) | A + R >= 2M + 2                         | 10                        |
| Additional features (D)     | sum of categories >= 2M                 | 8 points                  |

## Product

### Use case

A mix of student life, developer workflow and personal productivity. Each service serves a workflow one of us would use.

### Services, Actions and REActions

7 services with 10 Actions and 4 REActions, and every service has at least two components. Gmail and Calendar share one Google consent, so we count them as one service: 3 of the 6 services use OAuth2 (Google, GitHub, Discord), exactly half. Without Timer, 3 of 5 remain.

Discord uses OAuth2 with the `bot` scope: the user adds our bot to their server during consent, and the bot polls the channel for new messages (Message Content intent, no review under 100 servers) and posts. A webhook could only post.

| Service         | OAuth2  | Actions                                                                             | REActions                   | Use case                                                          |
| --------------- | ------- | ----------------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------- |
| Gmail           | Google  | New mail matching a search                                                          | Send a mail                 | Forward school mails, mail the team                               |
| Google Calendar | Google  | Event starts within N minutes                                                       | Create an event             | Block time to fix or prepare                                      |
| GitHub          | GitHub  | Workflow run failed                                                                 | Create an issue             | Follow our own repositories                                       |
| Discord         | Discord | New message in a channel                                                            | Post a message in a channel | Team notifications, commands from the team channel                |
| Timer           | No      | Every day at a time, every N minutes                                                |                             | Scheduled workflows, reliable demo trigger                        |
| iCal feed       | No      | Event starts within N minutes, new event added                                      |                             | Epitech planning from its .ics URL, alert when a defense is added |
| Weather         | No      | Rain forecast tomorrow, temperature below a threshold tomorrow (Open-Meteo, no key) |                             | Daily personal reminders                                          |

Demo workflow: a GitHub workflow run fails. On `main`, it creates an issue with the run link, posts in the team's Discord channel, mails the commit author, and blocks one hour the next morning in the workflow owner's calendar. On any other branch, it only posts in Discord.

Known limit: while our Google app is in testing mode, Google accepts at most 100 test users and expires refresh tokens after 7 days, which stops that user's Google hooks. Leaving testing mode would need a security review for the restricted Gmail scope, so we reconnect Google accounts before each demo.

### Additional features

8 points, each feature extending a part of the base we build anyway, so it is tested and used every day rather than added at the end.

| Id          | Points | Owner   | Why                                                                                                                                                          |
| ----------- | ------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SEC-CRYPTO  | 2      | Sefkan  | Tokens are already encrypted with AES-256-GCM. Remains: a dump before and after, no token in the logs, documented key rotation.                              |
| ENG-EXT     | 2      | Maty    | `about.json` and the builder forms already come from one registry of node types. Remains: `HOWTOCONTRIBUTE.md` and a trivial node added live at the defense. |
| SYS-HEALTH  | 1      | Sefkan  | One endpoint checking the database, Google, GitHub and the hook scheduler.                                                                                   |
| SYS-SECRETS | 1      | Sefkan  | A `.env.example` and secret scanning in CI.                                                                                                                  |
| SEC-DEPS    | 1      | Amayyas | A dependency scan job in CI over the server and the Expo app.                                                                                                |
| ENG-ADR     | 1      | Sefkan  | The records reuse the alternatives and consequences in this file.                                                                                            |

Accepted risk: if one feature isn't fully delivered, we fall under 8 points. The selection can still change at the MVP milestone.

## Stack

### Server

Bun + Elysia. Maty has already used it, and the OpenAPI plugin documents every route from its TypeBox schema, so the description can't drift from the code. Eden gives the clients typed calls. Accepted cost: a young framework, mostly maintained by one person, that has broken compatibility between versions.

### Persistence

PostgreSQL. Users, subscriptions and tokens are relational, workflow graphs fit in JSONB, and it can hold a job queue if we need one.

### Web client

The web build of the Expo app. The builder is a list of steps in plain React Native components: the trigger, the reactions stacked below it, and a condition opening two side-by-side columns. It matches the model, works with a keyboard and needs no web-only library. We rejected a React Flow canvas: it is a DOM library that doesn't run in React Native, and a canvas is hard to make keyboard accessible. One codebase keeps both clients at the same features. Accepted cost: react-native-web produces less semantic HTML, so the WCAG AA audit will need more fixes.

### Mobile client

React Native with Expo, same language and libraries as the server and the web. We all have iPhones, so we develop with Expo Go and test Android in the Android Studio emulator with the APK built by Docker Compose, retesting OAuth redirects and secure storage there often since they differ from iOS. The defense shows the APK in the emulator. iOS, the subject's bonus, is only shown through Expo Go: a real install needs the $99 per year Apple Developer account.

## Architecture

### Authentication

Google for OIDC: it is a real OIDC provider, and the same account grants OAuth2 access to Gmail and Calendar. Better Auth handles accounts, email confirmation, Google login and sessions, with its Elysia and Expo integrations. Sessions live in PostgreSQL, as a cookie on the web and a token in SecureStore on mobile. Accepted cost: Better Auth imposes its own tables, and we must be able to explain what it does for us.

Service tokens (GitHub, Discord, Google scopes) are encrypted with AES-256-GCM before reaching the database, with the key in an environment variable on the VM. A dump reveals no token, and GCM rejects an altered one. Key rotation and token refresh are still open.

### Workflow model

A workflow is one row with a JSONB column shaped as the builder's list: the trigger, the reactions after it, and an optional condition holding its two branches as two more lists. A list can't loop or merge and the format has no room for a second condition, so the schema alone refuses the shapes the subject forbids. A save is one atomic write.

Nodes reference earlier values as `{{ node.key }}`, like `{{ trigger.subject }}` or `{{ node_2.file_id }}`. Substitution is plain text replacement that never evaluates code, and a reference to a key the node type doesn't declare is refused on save. A condition compares one reference to a fixed value with `equals` or `contains`, like `{{ trigger.branch }} equals main`, and takes its first branch when true, its second otherwise.

A value missing at runtime fails the node, with the missing key in the run record. A failed node ends the run as failed and no later node runs, since they may depend on its output. Accepted cost: optional fields can fail runs, so Actions publish an empty string for an absent optional field. An empty condition branch is valid and ends the run as succeeded, which expresses "on `main` do X, otherwise nothing".

### Hooks

Polling only, on a schedule: one mechanism to build and test, and no public URL needed. Accepted cost: detection waits for the polling interval, and API rate limits cap how often we poll. Each detected event id is stored with its workflow under a unique constraint, so a seen event is skipped even if it arrives late or out of order. A new workflow's first poll records existing events without triggering, so enabling a Gmail workflow doesn't replay the inbox.

### API contract

Code-first. Elysia generates the OpenAPI description from each route's TypeBox schema and serves it with a browsable UI. A test checks that every route appears in the served description and that each route answers with the expected status. The app calls the server through Eden.

### Service discovery

`GET /about.json` carries a `schemaVersion`, and each Action and REAction gives its id, description, parameters as JSON Schema and published keys. The builder generates its forms from these schemas, so a new Action needs no client change.

## Delivery

### Repository and deployment

A Bun workspaces monorepo: `server/` (Elysia) and `app/` (Expo, web and Android), with `docker-compose.yml` at the root and one CI for both.

Everything runs on one Azure VM paid with Azure for Students credits ($100 per member, no card), using the same `docker-compose.yml` with Caddy in front for HTTPS on the free Azure DNS name (`<label>.<region>.cloudapp.azure.com`), which Google accepts as an OAuth redirect. On each merge into `main`, GitHub Actions rebuilds the stack on the VM over SSH. Nothing sleeps, so the hooks keep polling. We rejected free PaaS tiers: Render and Koyeb put the server to sleep, Render deletes its free Postgres after 30 days, and Heroku would need its own configuration. Accepted cost: we maintain the VM (updates, firewall, SSH keys), and building on it slows each deploy.

### Accessibility and languages

English and French on both clients with i18next and react-i18next, and expo-localization picks the device or browser language. The WCAG AA audit uses axe-core in Playwright tests and in CI on the web build, and covers Android through the same screens. Accepted risk: axe can't see Android-only issues such as TalkBack labels or touch target sizes, and an evaluator may ask for an Android check.

## Team

### Method and tools

The [Area GitHub project](https://github.com/users/maty-millien/projects/16) in its timeline view. Each task is an issue with an assignee, a start date, an end date and its dependencies as GitHub's native issue relationships ("blocked by", "blocking"), which is the scheduled and assigned task breakdown Plan asks for. Each milestone's work is planned to end a few days before its deadline (Plan by 11-29 for 12-02, MVP by 12-16 for 12-20, Final by 01-12 for 01-17), so a slipped task eats into the margin rather than the deadline. A weekly sync moves dates that slip.

To keep anyone from waiting on someone else, we build in this order:

1. The contract first: routes, types and the `about.json` format are merged in the first days, returning fake data if needed. Through Eden, the app gets the real types and its screens can be built while the logic behind them is written.
2. Docker Compose and CI in the first week, even nearly empty, since everyone depends on them.
3. One workflow running end to end early, Timer to a Discord post with no condition, so the engine, hooks, database and deployment are connected before anyone builds on them.

Then the four of us work in parallel. The engine is tested with Timer, Weather and iCal, which need no OAuth, while the OAuth connections are written. With AI coding tools, an issue can be a whole slice that works on its own, like a service with its Actions, REActions and tests, or the builder screen with its routes, and its pull request ships it complete. Anyone blocked for more than a day says so on Discord instead of waiting for the sync.

Each pull request is reviewed by a member who leads another part in the ownership table below. Everyone reads the code behind decisions they didn't take, so any of us can answer the evaluator on any of them, including what the product would look like under a rejected option.

### Architecture question per member

Proposed by Maty, to be confirmed by each member.

| Member  | Question                                                                                                                        |
| ------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Amayyas | How does the builder keep a workflow valid (one condition, no merging branches) and usable with a keyboard and a screen reader? |
| Maty    | How does the engine run a workflow, pass data between nodes and record failures?                                                |
| Nawfal  | How do hooks poll many services on a schedule without missing or repeating events, within API rate limits?                      |
| Sefkan  | How do secrets and the token encryption key reach the VM without being in the repository, the images or the logs?               |

### Ownership

Proposed, to be confirmed by the group. Maty works across every part; the table says who leads each one day to day. Everyone adds Actions and REActions to the services they use.

| Member  | Leads                                                                                          | Features                                     |
| ------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Amayyas | The Expo app: web builder, mobile screens, i18n, accessibility                                 | SEC-DEPS                                     |
| Maty    | Server core: Elysia, workflow engine, validation, OpenAPI                                      | ENG-EXT                                      |
| Nawfal  | Services and hooks: OAuth2 connections, token encryption, polling and deduplication            |                                              |
| Sefkan  | Infrastructure: Docker Compose with the APK build, Azure VM, Caddy, CI, deployment and secrets | SYS-HEALTH, ENG-ADR, SEC-CRYPTO, SYS-SECRETS |
