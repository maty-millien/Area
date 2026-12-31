# Project

The plan, the services, the additional features and where to check them, the architecture, what changed and who does what. Structural choices are argued in the [ADRs](adr/), technology choices in the [selections](stack/).

## Targets

We are 4 (M = 4). A service counts once both clients offer it.

| Quantity            | Rule                        | Ours                                             |
| ------------------- | --------------------------- | ------------------------------------------------ |
| Services            | S >= 1 + M, half via OAuth2 | 7, of which Google, GitHub and Discord on OAuth2 |
| Actions + REActions | A + R >= 2M + 2 = 10        | 10 Actions, 8 REActions                          |
| Additional features | Sum of categories >= 2M = 8 | 8 points                                         |

Gmail and Calendar share one Google consent, so we count them as one service.

## Services

| Service         | Account | Actions                                               | REActions                          |
| --------------- | ------- | ----------------------------------------------------- | ---------------------------------- |
| Gmail           | Google  | New mail matching a search                            | Send a mail                        |
| Google Calendar | Google  | Event starts within N minutes                         | Create an event                    |
| GitHub          | GitHub  | Workflow run failed                                   | Create an issue                    |
| Discord         | Discord | New message in a channel                              | Post a message                     |
| Timer           | None    | Every day at a time, every N minutes                  | Convert to local time              |
| iCal feed       | None    | Event starts within N minutes, new event added        |                                    |
| Weather         | None    | Rain tomorrow, temperature below a threshold tomorrow | Read the current temperature       |
| AREA inbox      | None    |                                                       | Send a notification, create a task |

Discord uses OAuth2 with the `bot` scope, so the bot reads and posts in the server the user picks. Weather uses Open-Meteo, which needs no key. While our Google app is in testing mode, Google refresh tokens expire after 7 days, so Google accounts are reconnected before each demo.

## Additional features

8 points, each extending something the base needs anyway. Accepted risk: one missing feature puts us under 8.

| Id          | Pts | Lead    | Need                                                                                       | Where to check                                                                                      | State                                                           |
| ----------- | --- | ------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| SEC-CRYPTO  | 2   | Nawfal  | A stolen dump gives no usable service token, and an altered token is refused               | `server/src/connections/crypto.ts`, `server/tests/crypto.test.ts`, the `connections` table          | Partial: dump before and after, rotation and evidence note left |
| ENG-EXT     | 2   | Maty    | A new Action or REAction touches only its file and its registration                        | [HOWTOCONTRIBUTE.md](HOWTOCONTRIBUTE.md), `git show --stat 50de85f`, `/about.json`                  | Delivered                                                       |
| SYS-HEALTH  | 1   | Sefkan  | One request within a second names the failing dependency                                   | `GET /api/health`, `server/tests/health.test.ts`, `docker pause area-db` turns `database` to `down` | Delivered                                                       |
| SYS-SECRETS | 1   | Sefkan  | No secret in the repository, its history, an image or a log; a clone runs from the example | `.env.example` and its [description](README.md#run-with-docker-compose)                             | Partial: scan and [proof](#sys-secrets-evidence) in place       |
| SEC-DEPS    | 1   | Amayyas | A vulnerable dependency fails the pull request that brings it                              | [Evidence](#sec-deps-evidence), `.github/workflows/dependencies.yml`                                | Delivered                                                       |
| ENG-ADR     | 1   | Sefkan  | Anyone joining later finds why each structural choice was made                             | [Three records](adr/), each saying why it deserved one                                              | Delivered                                                       |

## Architecture

```text
Expo app (web + Android)      Bun + Elysia server                         PostgreSQL
builder forms  <-- /about.json --  service registry, one file per service
workflows      -- Eden calls -->   validate -> save ------------------------>  workflows
runs, inbox    <-- /api/... ----   engine: trigger -> steps -> condition ---->  runs, inbox
connections    -- /api/oauth -->   OAuth2 + AES-256-GCM -------------------->  connections
                                   scheduler, every 10 s ------------------->  events
```

- **Workflow model and failure rules**: [ADR 0001](adr/0001-WORKFLOW-ENGINE.md). One JSONB graph per workflow; references `{{ node.key }}` are plain text substitution; a missing value fails the node and the run; an empty branch ends the run as succeeded.
- **Hooks**: [ADR 0002](adr/0002-HOOKS.md). Polling every 10 seconds, event ids unique per workflow, the first poll after enabling, a trigger change or a new connection of its service only records a baseline.
- **Service catalogue**: `GET /about.json` (`schemaVersion` 1) gives each Action and REAction its id, parameters as JSON Schema and published keys. The same registry feeds validation, the engine and the builder forms. A breaking change to this format raises `schemaVersion`.
- **API contract**: each route declares its TypeBox schema, Elysia serves the OpenAPI description, and the app calls it through Eden, so a breaking change fails type checking.
- **Accounts and credentials**: Better Auth handles accounts, email confirmation and Google sign-in (OIDC). A Google identity is linked to the local user through the `account` table, and sessions are cookies on the web and SecureStore tokens on Android. Service tokens are stored per user and provider, encrypted with AES-256-GCM under `CONNECTIONS_KEY`, which lives only in the environment. Reconnecting replaces them, disconnecting deletes them, and deleting the user deletes them. Google access tokens are renewed within five minutes of expiry; the update only applies if the stored connection has not changed, so it never overwrites a reconnection or restores a deleted one. Key rotation is not done yet.
- **Deployment**: [ADR 0003](adr/0003-DEPLOYMENT.md). One Compose file locally and on an Azure VM.

### Persistence model

| Table                                        | Holds                                                                                        |
| -------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `user`, `session`, `account`, `verification` | Better Auth: users, sessions, linked identities (Google) and email confirmation tokens       |
| `workflows`                                  | Owner, name, `enabled`, `graph` (JSONB, ADR 0001), `baseline_pending` for the next poll      |
| `runs`                                       | Workflow, `status`, times, `steps` (JSONB: node, status, times, branch, error) and `failure` |
| `events`                                     | Primary key (workflow, event id): every event already seen, so it never runs twice           |
| `connections`                                | Owner and provider (unique pair), token ciphertext, IV and GCM tag                           |
| `inbox`                                      | Owner, message, whether it is a task, creation time                                          |

Deleting a user cascades to everything they own. Migrations live in `server/drizzle/` and run at server start.

## Plan

Planned on the [GitHub project](https://github.com/users/maty-millien/projects/16): one issue per task with an owner, dates and dependencies, and each milestone finished a few days before its deadline (Plan 12-02, MVP 12-16, Final 01-17).

### Changes since the plan

| Change                                                                      | Evidence                                                                                            | Cost                                                                                |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| The MVP demo ran Timer, Weather and an inbox locally, not GitHub to Discord | GitHub, Discord and OAuth were only finished days before the defense and tested with fake providers | Real OAuth during a run is still unproven (#14, #19); the inbox is an extra service |
| "One workflow end to end in the first week" slipped                         | The engine merged on 12-01, the scheduler in the MVP week                                           | No time left to test the integration live before the MVP                            |
| SEC-CRYPTO moved from Sefkan to Nawfal                                      | Nawfal wrote the encryption inside the OAuth connections                                            | Its evidence note is still to write                                                 |
| Feature selection kept at the MVP, its last chance to change                | No feature proved harder than planned                                                               | The 8-point risk stays                                                              |

Left for the Final: live GitHub to Discord run, Gmail and Calendar, SEC-CRYPTO and SYS-SECRETS evidence, the WCAG AA audit, the post-mortem.

## Team

| Member  | Leads                                                     | Features                         | Architecture question                                                                       |
| ------- | --------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------- |
| Amayyas | Expo app, web builder, i18n, accessibility                | SEC-DEPS                         | How does the builder keep a workflow valid and usable with a keyboard?                      |
| Maty    | Server core, engine, validation, OpenAPI                  | ENG-EXT                          | How does the engine run a workflow, pass data and record failures?                          |
| Nawfal  | OAuth connections, token encryption, scheduler            | SEC-CRYPTO                       | How do hooks poll many services without missing or repeating events?                        |
| Sefkan  | Docker Compose, Azure VM, CI, deployment, secrets, GitHub | SYS-HEALTH, SYS-SECRETS, ENG-ADR | How do secrets and the encryption key reach the VM without being in the repository or logs? |

Each change goes through a pull request titled as a Conventional Commit, checked by CI and reviewed by a member leading another part.

## SEC-DEPS evidence

**Claim.** A pull request that brings a dependency with a `high` or `critical` advisory into the server or the app fails its checks.

**Attack scenario.** A contributor adds or upgrades a package, directly or transitively, to a version with a known flaw. Without a scan it reaches the server, which holds service tokens, or the APK.

**Reproduction.**

```sh
bun add lodash@4.17.20 --cwd server
bun audit --audit-level=high; echo "exit=$?"
git checkout -- server/package.json bun.lock && bun install
```

**Observed (2026-12-07).** The scan reports two `high` advisories on lodash (GHSA-35jh-r3h4-6jhm, GHSA-r5fr-rjxr-66jc) and exits 1. Pull request [#39](https://github.com/maty-millien/Area/pull/39) added the same version and its [dependency scan](https://github.com/maty-millien/Area/actions/runs/47787334377) failed.

**Protection.** [`dependencies.yml`](../.github/workflows/dependencies.yml) runs `bun audit --audit-level=high` over the whole `bun.lock` (both workspaces, transitive and development dependencies) on every pull request, on `main` and daily. A failing daily run opens an issue. The threshold is `high`: those are usually code execution or authentication bypass, while `moderate` findings often need an upstream release.

**Result (2026-12-22).** `main` passes with five accepted `moderate` advisories, listed in the run summary: three in `css-what` through `react-native-svg/css`, which the app never imports, and two in `minimatch` through `@expo/fingerprint`, used only at build time. The `high` advisory GHSA-rwwr-mcmf-whxp hit `plist@3.1.1`, which Expo's config plugins pull in through `xcode` and `simple-plist`. No release of `simple-plist` accepts a fixed `plist`, so an `overrides` entry in the root `package.json` forces `plist` 5, where it is fixed. An iOS `expo prebuild` writes the same files with both versions. `plist` 5 is published as ES modules only, which `simple-plist` can load from Node 20.19 on; our builds run Node 24 and 26. We drop the override once `simple-plist` accepts a fixed `plist`. The same evening, GHSA-42h4-gpjh-8xhf and GHSA-67qx-9g9r-35qr hit `domutils@3.2.2`, which `react-native-svg` pulls in through `css-select` 5, a package that only accepts `domutils` 3. A second override forces `domutils` 4.1 ([#94](https://github.com/maty-millien/Area/pull/94)). `domutils` 4 no longer exports `isTag`, so `css-select` breaks with its default adapter; only `react-native-svg/css` uses it, and the app never imports that entry. We drop this override once `css-select` accepts `domutils` 4. On 12-29, the daily run found GHSA-9qhm-wq3j-j774 and GHSA-q5xr-2c22-5qfr in `node-forge@1.4.5`, published the evening before, and opened [#114](https://github.com/maty-millien/Area/issues/114). Only the Expo command line uses it, for signing certificates. The range it accepts allows the fixed 1.6.0, so updating `bun.lock` was enough. On 12-31, the daily run found GHSA-8862-65x6-997w and GHSA-25qv-j4h4-x525 in `ws@7.5.15` and `ws@8.23.3`, published the night before, and opened [#119](https://github.com/maty-millien/Area/issues/119). Only the development tools of Expo and React Native use it. The ranges they accept allow the fixed 7.5.16 and 8.23.4, so updating `bun.lock` was enough again. Accepting a `high` advisory instead needs a reviewed `--ignore=<id>` in the workflow.

**Limits.** Only npm packages are scanned, not Docker images, Gradle or the Bun runtime. Unreported flaws pass. Severity ignores whether our code reaches the flaw. Without branch protection, the rule never to merge a failing check is a team rule.

## SYS-SECRETS evidence

**Scenario.** A contributor commits a token, then removes it in a later commit. A scan of the current files passes while the token is still in Git history.

**Reproduction.** With Docker running, execute `bun run verify:secrets` from the repository root. The command creates a disposable repository, generates a synthetic token locally, and runs the same two Gitleaks steps as the [CI workflow](../.github/workflows/secret-scanning.yml). It then accepts the token through `.gitleaksignore` and hides another copy in a merge commit. The fixture is removed after the run. The synthetic token never enters the AREA repository.

**Observed results.** Both scans pass on the clean fixture. The file scan detects the synthetic token when it is committed. After deletion in a new commit, the file scan passes again and the history scan still returns exit code 1. Once accepted, the token passes both scans in every commit. A token added in a merge commit and deleted afterwards is still found in history. The history step also fails when Git reports an error or no commit is scanned, because Gitleaks alone would report no leaks. The verification checks that the token value stays masked in every finding.

**Result on AREA (2026-12-27).** Both scans report no leaks on a fresh clone: the files of `main` at `a60c236`, and 109 commits across all branches, merge commits included.

**Limits.** Gitleaks finds known token formats and high-entropy values, so a weak password can pass. Commit messages are not scanned. An inline `gitleaks:allow` comment or a `.gitleaks.toml` file can also silence a finding, so reviewers must look for both.

### When a scan fails

Open the **Secret scanning** run in GitHub Actions. Identify which step failed using the redacted output. A finding lists the rule, file and line, plus the commit for a history finding. The history scan covers every branch, so a leak on one branch fails every pull request: `git branch -r --contains <commit>` names the branch. The log masks each detected value but prints a few characters around it, so another secret on the same line can be visible. The logs are public: rotate every secret on that line. Share only the run link and those details with the maintainer. Keep credential values out of issues, pull requests, messages and screenshots. Treat a finding as a real secret until its origin is confirmed.

**Real secret**

1. Pause the merge and notify the credential owner privately. Revoke the exposed credential, or rotate it and verify that the old value is disabled.
2. Update the GitHub Actions secret or deployment configuration that uses it. Remove the value from tracked files and use an environment variable or an inert example value. Verify that the application works with the replacement.
3. Rerun the scan. A deletion commit leaves the old value in history. If the history scan still flags a revoked credential, record the provider, affected commit, revocation date and redacted proof of revocation. Ask a maintainer to review that evidence and decide whether to accept the specific historical finding by its fingerprint or coordinate history cleanup. [GitHub guidance on exposed credentials](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository#about-removing-sensitive-data-from-a-repository)

**False positive**

1. Confirm where the value comes from. For example, a test fixture may generate an inert token locally. Record the reason it is safe using the rule and location.
2. Prefer replacing the value with a clearly inert placeholder. If the original shape is required, submit a reviewed change to the root `.gitleaksignore` with one `file:rule:line` entry, such as `server/tests/example.test.ts:github-pat:12`. Leave out the commit that starts a history `Fingerprint`: a squash merge creates a new commit, and the scan would then fail on `main`. The entry covers that rule on that line in every commit, so explain the exception in the pull request. If the line moves, add a new entry and keep the old one for the history. [Gitleaks documentation on fingerprints](https://github.com/gitleaks/gitleaks/blob/v8.30.1/README.md#gitleaksignore)
3. Rerun **Secret scanning** to confirm the exception works. `bun run verify:secrets` does not read the AREA exceptions: it only proves that the scan steps and default rules work.

### Related SYS-SECRETS evidence

The issues below track the remaining evidence for SYS-SECRETS. Each issue will link to its verification results once they are available. #88 also searches the service logs of a full run for secret values.

| What to verify                                                                                 | Evidence tracker                                                                     |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Startup accepts documented configuration and rejects invalid settings without exposing values. | [#86 — Startup configuration](https://github.com/maty-millien/Area/issues/86)        |
| The server and web images contain no embedded secrets and the check detects a synthetic leak.  | [#87 — Docker image scan](https://github.com/maty-millien/Area/issues/87)            |
| A fresh checkout starts from the documented example configuration and passes the smoke check.  | [#88 — Clean-clone acceptance check](https://github.com/maty-millien/Area/issues/88) |
