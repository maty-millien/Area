# Project

What we decided before building AREA, and why. Details live in the [technology selection documents](stack/) and the [architecture decision records](adr/).

## Targets

We are 4 (M = 4): Amayyas, Maty, Nawfal and Sefkan. Counts are taken on the less complete client: a service counts once both web and mobile offer it.

| Quantity                    | Rule                        | Our minimum               |
| --------------------------- | --------------------------- | ------------------------- |
| Services (S)                | S >= 1 + M, half via OAuth2 | 5 services, 3 with OAuth2 |
| Actions + REActions (A + R) | A + R >= 2M + 2             | 10                        |
| Additional features (D)     | Sum of categories >= 2M     | 8 points                  |

## Product

### Use case

Student life, developer workflow and personal productivity. Each service serves a workflow one of us would use.

### Services, Actions and REActions

7 services, 10 Actions, 4 REActions, at least two components per service. We count conservatively: Gmail and Calendar share one Google consent, so they count as one service, which gives 6 services with 3 on OAuth2 (Google, GitHub, Discord), exactly half. If Timer isn't accepted as a service, 5 remain with 3 on OAuth2, still enough.

| Service         | OAuth2  | Actions                                               | REActions                   | Use case                                                          |
| --------------- | ------- | ----------------------------------------------------- | --------------------------- | ----------------------------------------------------------------- |
| Gmail           | Google  | New mail matching a search                            | Send a mail                 | Forward school mails, mail the team                               |
| Google Calendar | Google  | Event starts within N minutes                         | Create an event             | Block time to fix or prepare                                      |
| GitHub          | GitHub  | Workflow run failed                                   | Create an issue             | Follow our own repositories                                       |
| Discord         | Discord | New message in a channel                              | Post a message in a channel | Team notifications, commands from the team channel                |
| Timer           | No      | Every day at a time, every N minutes                  |                             | Scheduled workflows, reliable demo trigger                        |
| iCal feed       | No      | Event starts within N minutes, new event added        |                             | Epitech planning from its .ics URL, alert when a defense is added |
| Weather         | No      | Rain tomorrow, temperature below a threshold tomorrow |                             | Daily personal reminders                                          |

Discord uses OAuth2 with the `bot` scope: the user adds our bot to their server during consent, and the bot both reads the channel (Message Content intent, no review under 100 servers) and posts. A webhook could only post. Weather uses Open-Meteo, which needs no key.

Demo workflow: a GitHub workflow run fails. On `main`, it creates an issue with the run link, posts in the team's Discord channel, mails the commit author and blocks one hour the next morning in the workflow owner's calendar. On other branches, it only posts in Discord.

Known limit: while our Google app is in testing mode, Google allows 100 test users and expires refresh tokens after 7 days, which stops that user's Google hooks. Leaving testing mode needs a security review for the restricted Gmail scope, so we reconnect Google accounts before each demo.

### Additional features

8 points, the minimum. Each feature extends something the common base needs anyway, so it gets built early and used every day instead of added at the end. Accepted risk: if one feature isn't fully delivered, we fall under 8 points. The selection can still change at the MVP milestone.

The need column restates the customer's quote as what AREA must guarantee.

| Id          | Points | Owner   | Need                                                                                                                                |
| ----------- | ------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| SEC-CRYPTO  | 2      | Sefkan  | A stolen database dump gives no usable Google, GitHub or Discord token, and an altered token is refused instead of used.            |
| ENG-EXT     | 2      | Maty    | Adding an Action or REAction touches only its own file and its registration: no engine, `about.json` or client change.              |
| SYS-HEALTH  | 1      | Sefkan  | When workflows stop firing, one request within a second says whether the database, an OAuth provider or the hook scheduler is down. |
| SYS-SECRETS | 1      | Sefkan  | No secret in the repository, its history, an image or a log, and a fresh clone runs from `.env.example` alone.                      |
| SEC-DEPS    | 1      | Amayyas | A vulnerable dependency in the server or the app fails the pull request that brings it, instead of being found after deployment.    |
| ENG-ADR     | 1      | Sefkan  | Anyone joining later finds why each structural choice was made, and what a rejected option would have changed.                      |

| Id          | Already in the base                                                 | Left to deliver                                                                      |
| ----------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| SEC-CRYPTO  | Service tokens encrypted with AES-256-GCM, key outside the database | Dump before and after, no token in the logs, documented key rotation, evidence note  |
| ENG-EXT     | One node type registry feeding `about.json` and the builder forms   | `HOWTOCONTRIBUTE.md`, a trivial node added live at the defense                       |
| SYS-HEALTH  | Docker Compose stack                                                | Endpoint checking the database, Google, GitHub and the hook scheduler, with timeouts |
| SYS-SECRETS | Secrets passed as environment variables on the VM                   | `.env.example`, secret scanning over the history in CI                               |
| SEC-DEPS    | One `bun.lock` covering both workspaces                             | Scan job in CI with a severity threshold, evidence note                              |
| ENG-ADR     | [Three records](adr/) (engine, hooks, deployment)                   | A record per new structural decision, superseded ones linked to their replacement    |

#### SEC-DEPS evidence

**Claim.** A pull request that brings a dependency with a known `high` or `critical` advisory into the server or the app fails its checks.

**Attack scenario.** Someone outside the team publishes a vulnerable package version, or a flaw is disclosed in a version we use. A contributor adds or upgrades a package, directly or transitively, to that version. Without the scan, it reaches the server, which holds users' service tokens, or the APK, and nobody sees the advisory.

**Reproduction.** From a clean checkout of `main`, add a lodash version with `high` advisories to the server and run the CI command:

```sh
bun install
bun add lodash@4.17.20 --cwd server
bun audit --audit-level=high; echo "exit=$?"
git checkout -- server/package.json bun.lock && bun install
```

**Observed evidence.** Without the scan, `bun install` adds lodash silently and the other checks pass. With it, the command fails (output from 2026-12-07):

```text
$ bun audit --audit-level=high
lodash@4.17.20
  workspace:server > lodash
  high: Command Injection in lodash (<4.17.21) - https://github.com/advisories/GHSA-35jh-r3h4-6jhm
  high: lodash vulnerable to Code Injection via `_.template` imports key names (>=4.0.0 <=4.17.23) - https://github.com/advisories/GHSA-r5fr-rjxr-66jc

2 vulnerabilities (2 high)
exit=1
```

In the automation history, [#39](https://github.com/maty-millien/Area/pull/39) added the same lodash to the server and its [Dependency scan run](https://github.com/maty-millien/Area/actions/runs/47787334377) failed. The pull request was closed without merging.

**Protection.** `bun audit --audit-level=high` checks every package of the one `bun.lock`, so the server and both clients, transitive and development dependencies included, against the GitHub Advisory Database. The [dependency scan workflow](../.github/workflows/dependencies.yml) runs it on every pull request, each push to `main`, every day at 06:00 UTC and on demand, after writing the full report to the run summary. If the advisory service can't be reached, the check fails. The threshold is `high` because those advisories are usually code execution, injection or authentication bypass, while blocking on `moderate` would stop work on findings that only an upstream release can fix.

**Verification.** On `main`, the command exits 0 with `No vulnerabilities found (checked 631 packages, 6 below --audit-level=high)`. Reverting the lodash change gives the same result.

**Current report and accepted findings.** The current report is the summary of the latest **Dependency scan** run on `main`, or `bun audit` locally. On 2026-12-16 it holds six `moderate` advisories, which we accept. The three on `css-what` were published on 2026-12-10, after the first version of this note:

| Advisory            | Path                                  | CVSS     | Rationale and compensating measure                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------- | ------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GHSA-c859-jr93-m5j4 | `app > expo > @expo/fingerprint`      | 5.4      | `minimatch.escape()` can match more or less than its literal input, which matters when user input builds a glob. `@expo/fingerprint` hashes native files at build time with fixed patterns, never calls `escape()` and isn't in the app. Fixed by an Expo upgrade (minimatch 11).                                                                                                                  |
| GHSA-g3hv-75wg-m249 | `app > expo > @expo/fingerprint`      | 6.9 (v4) | Denial of service through crafted globs. Same path, which only uses our fixed patterns, in CI and on developer machines. Fixed by the same upgrade.                                                                                                                                                                                                                                                |
| GHSA-67mh-4wv8-2f99 | `server > drizzle-kit` (development)  | 5.3      | The flaw is in esbuild's development server, which drizzle-kit never starts. The server image installs with `--production`, so esbuild isn't deployed.                                                                                                                                                                                                                                             |
| GHSA-4x64-245j-54h4 | `app > react-native-svg > css-select` | 5.3      | A crafted selector can escape its scope once written into a stylesheet. `css-what` is only used by `react-native-svg/css`, which styles SVG files with CSS. We never import it: our icons come from the package's main entry, and the exported web bundle doesn't contain `css-what`. The fix (`css-what` 8.1.0) is outside the range `react-native-svg` accepts, so it needs an upstream release. |
| GHSA-2xp8-p559-r942 | `app > react-native-svg > css-select` | 5.3      | Parsing a deeply nested selector overflows the call stack. Same unused path, and the app parses no CSS selector from users or services.                                                                                                                                                                                                                                                            |
| GHSA-9j36-46c5-8qff | `app > react-native-svg > css-select` | 5.3      | Writing a deeply nested selector back to text overflows the call stack. Same unused path.                                                                                                                                                                                                                                                                                                          |

The most severe is GHSA-g3hv-75wg-m249, the only one GitHub scores with CVSS v4 instead of v3. These findings sit below the threshold without any tool setting hiding them, so if GitHub raises one to `high`, the scan blocks again. Accepting a `high` or `critical` finding is a reviewed pull request that adds `--ignore=<GHSA id>` to the scan in the workflow and a row to this table. The run summary still shows ignored advisories.

**How a new vulnerability reaches us.** The daily run checks `main` against the current advisory database. When it fails, it opens an issue titled "Dependency scan fails on main", or comments on the open one, and the team gets the GitHub notification. The next passing daily run closes it. Every pull request fails meanwhile, so its author sees the advisory too. The fix is a version bump, often `bun audit fix`.

**Limits.** Only npm packages in `bun.lock` are scanned: not the Docker base images, the Gradle dependencies of the APK or the Bun runtime. A flaw without an advisory, or a malicious package not yet reported, passes. Severity comes from the advisory, not from whether our code reaches the flaw, so reachability is judged by hand. `main` has no branch protection on a free private repository, so a failing check doesn't technically block a merge: the team rule is to never merge one. GitHub disables scheduled workflows after 60 days without repository activity.

## Stack

### Server

Bun + Elysia ([selection](stack/SERVER.md)). Maty has shipped a server with it. The OpenAPI plugin documents each route from its TypeBox schema, so the description can't drift from the code, and Eden gives the clients typed calls. Accepted cost: a young framework, mostly maintained by one person, that breaks compatibility between versions.

### Persistence

PostgreSQL ([selection](stack/PERSISTENCE.md)). Users, subscriptions and tokens are relational, each workflow fits in one JSONB value, and it can hold a job queue if we need one.

### Web client

The web build of the Expo app ([selection](stack/FRONTEND.md)), so both clients share one codebase and the same features. The builder is a list of steps in plain React Native components: the trigger, the reactions below it, and a condition opening two side-by-side columns. It matches the workflow model, works with a keyboard and needs no web-only library. We rejected a React Flow canvas: it's a DOM library that doesn't run in React Native, and a canvas is hard to make keyboard accessible. Accepted cost: react-native-web produces less semantic HTML, so the WCAG AA audit will need more fixes.

### Mobile client

React Native with Expo, in the same language and libraries as the server and the web. We all have iPhones, so we develop with Expo Go and test Android in the Android Studio emulator with the APK built by Docker Compose. OAuth redirects and secure storage differ from iOS, so we retest them there often. The defense shows the APK in the emulator. iOS, the subject's bonus, is only shown in Expo Go: a real install needs the $99 per year Apple Developer account.

## Architecture

### Authentication

Google for OIDC: it's a real OIDC provider, and the same account grants OAuth2 access to Gmail and Calendar. Better Auth handles accounts, email confirmation, Google login and sessions through its Elysia and Expo integrations. Sessions live in PostgreSQL, sent as a cookie on the web and kept as a token in SecureStore on mobile. Accepted cost: Better Auth imposes its own tables, and we must be able to explain what it does for us.

Service tokens (GitHub, Discord, Google scopes) are encrypted with AES-256-GCM before reaching the database, with the key in an environment variable on the VM. A dump reveals no token, and GCM rejects an altered one. Open: key rotation and token refresh.

### Workflow model

[ADR 0001](adr/0001-WORKFLOW-ENGINE.md). A workflow is one row whose JSONB column has the builder's shape: the trigger, the reactions after it, and an optional condition holding its two branches as two more lists. Lists can't loop or merge and the format has no slot for a second condition, so the schema alone refuses the shapes the subject forbids. A save is one atomic write.

Nodes reference earlier values as `{{ node.key }}`, like `{{ trigger.subject }}` or `{{ node_2.file_id }}`. Substitution is plain text replacement that never evaluates code. On save, a reference to a key the node type doesn't declare is refused. A condition compares one reference to a fixed value with `equals` or `contains`, like `{{ trigger.branch }} equals main`, and runs its first branch when true, its second otherwise.

A value missing at runtime fails the node and records the missing key in the run. The run then ends as failed, since later nodes may depend on that output. Actions publish an empty string for an absent optional field, so only required keys can fail a run. An empty condition branch is valid and ends the run as succeeded, which expresses "on `main` do X, otherwise nothing".

### Hooks

[ADR 0002](adr/0002-HOOKS.md). Polling only, on a schedule: one mechanism to build and test, and no public URL needed. Accepted cost: detection waits for the polling interval, and API rate limits cap how often we poll. Each detected event id is stored with its workflow under a unique constraint, so a seen event is skipped even if it arrives late or out of order. A workflow's first poll, and the first one after its trigger changes, records existing events without triggering, so enabling a Gmail workflow doesn't replay the inbox.

### API contract

Code-first. Elysia generates the OpenAPI description from each route's TypeBox schema and serves it with a browsable UI. A test checks that every route appears in the served description and answers with the expected status. The app calls the server through Eden.

### Service discovery

`GET /about.json` carries a `schemaVersion`, and each Action and REAction gives its id, description, parameters as JSON Schema and published keys. The builder generates its forms from these schemas, so a new Action needs no client change.

## Delivery

### Repository and deployment

[ADR 0003](adr/0003-DEPLOYMENT.md). A Bun workspaces monorepo: `server/` (Elysia) and `app/` (Expo, web and Android), with `docker-compose.yml` at the root and one CI for both.

Everything runs on one Azure VM paid with Azure for Students credits ($100 per member, no card), with the same `docker-compose.yml` and Caddy in front for HTTPS on the free Azure DNS name (`<label>.<region>.cloudapp.azure.com`), which Google accepts as an OAuth redirect. On each merge into `main`, GitHub Actions rebuilds the stack on the VM over SSH. Nothing sleeps, so hooks keep polling. We rejected free PaaS tiers: Render and Koyeb put the server to sleep, Render deletes its free Postgres after 30 days, and Heroku would need its own configuration. Accepted cost: we maintain the VM (updates, firewall, SSH keys), and building on it slows each deploy.

### Accessibility and languages

English and French on both clients with i18next and react-i18next, and expo-localization picks the device or browser language. The WCAG AA audit runs axe-core in Playwright tests and in CI on the web build, which covers Android through the same screens. Accepted risk: axe can't see Android-only issues such as TalkBack labels or touch target sizes, and an evaluator may ask for an Android check.

## Team

### Method and tools

We plan in the [Area GitHub project](https://github.com/users/maty-millien/projects/16), timeline view. Each task is an issue with an assignee, start and end dates, and its dependencies as GitHub issue relationships ("blocked by", "blocking"). Each milestone's work ends a few days before its deadline (Plan by 11-29 for 12-02, MVP by 12-16 for 12-20, Final by 01-12 for 01-17), so a late task eats the margin, not the deadline. A weekly sync moves dates that slip.

So that nobody waits on someone else, we build in this order:

1. The contract: routes, types and the `about.json` format, merged in the first days with fake data if needed. Eden gives the app the real types, so screens are built while the logic behind them is written.
2. Docker Compose and CI in the first week, even nearly empty, since everyone depends on them.
3. One workflow running end to end, Timer to a Discord post with no condition, so the engine, hooks, database and deployment are connected before anyone builds on them.

Then the four of us work in parallel. The engine is tested with Timer, Weather and iCal, which need no OAuth, while the OAuth connections are written. With AI coding tools, an issue can be a whole slice, like a service with its Actions, REActions and tests, or the builder screen with its routes, and its pull request ships it complete. Anyone blocked for more than a day says so on Discord instead of waiting for the sync.

### Contributing

1. Take an issue from the project board and branch from `main` as `<type>/<topic>`, like `feat/workflow-engine` or `docs/frontend-selection`.
2. Run `bun run ci` (format, lint, typecheck, server tests) before pushing.
3. Open a pull request titled as a Conventional Commit (`feat:`, `fix:`, `docs:`, `chore:`, `ci:`) that closes its issue.
4. A member who leads another part reviews it, so everyone reads the code behind decisions they didn't take and can answer the evaluator on them, including what a rejected option would have changed.
5. Squash-merge into `main`. Every push is mirrored to the Epitech repository by `.github/workflows/mirror.yml`.

### Architecture question and exploration per member

| Member  | Question                                                                                                                        | Exploration so far                                                                        |
| ------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Amayyas | How does the builder keep a workflow valid (one condition, no merging branches) and usable with a keyboard and a screen reader? | [Front-end selection](stack/FRONTEND.md): Expo template on web and iPhone, axe scan       |
| Maty    | How does the engine run a workflow, pass data between nodes and record failures?                                                | [Server selection](stack/SERVER.md), workflow engine and its tests (#33)                  |
| Nawfal  | How do hooks poll many services on a schedule without missing or repeating events, within API rate limits?                      | [Persistence selection](stack/PERSISTENCE.md): deduplication run on PostgreSQL and SQLite |
| Sefkan  | How do secrets and the token encryption key reach the VM without being in the repository, the images or the logs?               | [Architecture decision records](adr/)                                                     |

### Ownership

Maty works across every part; the table says who leads each one day to day. Everyone adds Actions and REActions to the services they use.

| Member  | Leads                                                                                          | Features                                     |
| ------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Amayyas | Expo app: web builder, mobile screens, i18n, accessibility                                     | SEC-DEPS                                     |
| Maty    | Server core: Elysia, workflow engine, validation, OpenAPI                                      | ENG-EXT                                      |
| Nawfal  | Services and hooks: OAuth2 connections, token encryption, polling and deduplication            |                                              |
| Sefkan  | Infrastructure: Docker Compose with the APK build, Azure VM, Caddy, CI, deployment and secrets | SYS-HEALTH, ENG-ADR, SEC-CRYPTO, SYS-SECRETS |
