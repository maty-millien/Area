# SEC-DEPS: Dependency scanning

Evidence note in the structure of the subject's Appendix B.

## Feature

- Identifier: `SEC-DEPS`
- Claim: a pull request that brings a dependency with a known `high` or `critical` vulnerability into the server or the app fails its checks, instead of the flaw being found after deployment.

## Attack scenario

- **Attacker:** anyone who published a vulnerable or malicious version of a package we use, or a disclosed flaw in a version we already depend on. They start outside the team and need no access to the repository.
- **Asset:** the server, which holds users' service tokens, and the web and Android clients, built from the one `app/` workspace.
- **Action:** a contributor adds or upgrades a package, directly or through a transitive dependency, to a version with a known advisory.
- **Impact without protection:** the vulnerable code is merged and deployed to the VM or shipped in the APK without anyone seeing the advisory.

## Reproduction

From a clean checkout of `main`, add a version of lodash with known `high` advisories to the server, then run the same command as CI:

```sh
bun install
bun add lodash@4.17.20 --cwd server
bun run scan:deps; echo "exit=$?"
git checkout -- server/package.json bun.lock && bun install
```

In CI, push the same change on a branch and open a pull request: the **Dependency scan / Scan dependencies** check fails.

## Observed evidence

Without the protection, nothing in the pipeline looks at advisories: `bun install` adds lodash 4.17.20 silently and the other checks pass. With it, the scan reports the two `high` advisories as blocking and exits with 1 (output from 2026-12-07, trimmed):

```text
Threshold: **high** and above blocks. 7 advisories: 2 blocking, 2 open below the threshold, 3 accepted.

| Status   | Severity | Package | Advisory            | Vulnerable        | Title |
| blocking | high     | lodash  | GHSA-35jh-r3h4-6jhm | <4.17.21          | Command Injection in lodash |
| blocking | high     | lodash  | GHSA-r5fr-rjxr-66jc | >=4.0.0 <=4.17.23 | lodash vulnerable to Code Injection via `_.template` imports key names |
| open     | moderate | lodash  | GHSA-29mw-wpgm-hmr9 | >=4.0.0 <4.17.21  | Regular Expression Denial of Service (ReDoS) in lodash |
...
exit=1
```

The automation history keeps the same failure on a real pull request: [#39](https://github.com/maty-millien/Area/pull/39) added lodash 4.17.20 to the server, and its [Dependency scan run](https://github.com/maty-millien/Area/actions/runs/47787334377) failed on the two `high` advisories, with the report in the run summary and the `dependency-report` artifact. The pull request was closed without merging.

## Protection

- [`scripts/audit.ts`](../../scripts/audit.ts) runs `bun audit --json`, which checks every package in `bun.lock` against the GitHub Advisory Database through the npm registry. One lockfile covers both workspaces, so the server and the app (web and Android) are scanned together, including transitive and development dependencies.
- **Threshold:** `high` and `critical` advisories fail the scan. `moderate` and `low` ones are listed as open and don't block. A `high` advisory in our stack is usually remote code execution, injection or authentication bypass, which we never want to ship. Blocking on `moderate` would stop work on findings like the three below, which can't be fixed without upstream releases.
- **Accepted advisories** live in [`scripts/accepted-advisories.json`](../../scripts/accepted-advisories.json), each with a reason, a compensating measure and an expiry date. Accepting one is a reviewed change in a pull request. An expired acceptance fails the scan, so every acceptance is reviewed again. An acceptance that no longer matches a reported advisory is flagged for removal.
- [`.github/workflows/dependencies.yml`](../../.github/workflows/dependencies.yml) runs the scan on every pull request, on each push to `main`, every day at 06:00 UTC and on demand. It writes the report to the run summary and keeps it as the `dependency-report` artifact for 90 days. Running on a lockfile alone needs no install, so the check takes seconds.
- The scan fails closed: if the advisory service can't be reached, `bun audit` returns no report, the script throws and the check fails.

## Verification

On `main` the scan passes with exit code 0: no `high` or `critical` advisory, three `moderate` ones accepted. Run `bun run scan:deps` to see the same table. The vulnerable lodash change above fails, and reverting it passes again, so a passing run can be told apart from a run that never saw the vulnerable package.

## Current report and most severe open finding

The current report is the summary of the latest **Dependency scan** run on `main` in GitHub Actions, or `bun run scan:deps` locally. On 2026-12-07 it holds three `moderate` advisories, all accepted until 2027-01-12:

| Advisory            | Package   | Path                                 | CVSS |
| ------------------- | --------- | ------------------------------------ | ---- |
| GHSA-c859-jr93-m5j4 | minimatch | `app > expo > @expo/fingerprint`     | 5.4  |
| GHSA-67mh-4wv8-2f99 | esbuild   | `server > drizzle-kit` (development) | 5.3  |
| GHSA-g3hv-75wg-m249 | minimatch | `app > expo > @expo/fingerprint`     | n/a  |

The most severe by score is GHSA-c859-jr93-m5j4: `minimatch.escape()` can return a pattern that matches more or less than the literal string it was given. It matters when an application escapes user input to build a glob. Our only path to minimatch is `@expo/fingerprint`, which Expo's CLI uses at build time to hash native project files with fixed patterns. It never calls `escape()`, takes no user input and isn't bundled into the app. The fix needs minimatch 11, outside the `^10` range `@expo/fingerprint` declares, so it arrives with an Expo upgrade.

The esbuild advisory affects esbuild's development server, which drizzle-kit never starts. The server image installs with `--production`, so esbuild isn't deployed.

## How a new vulnerability reaches us

An advisory published against a version already in `bun.lock` doesn't need a pull request to surface:

1. The daily scheduled run checks `main` against the current advisory database.
2. If it fails, the workflow opens an issue titled "Dependency scan fails on main", or comments on the open one, linking to the run's report. The team gets the usual GitHub notification.
3. Every pull request runs the scan too, so the next contribution also shows the failure to its author.

A fix is a version bump in a pull request, often `bun audit fix`. When no fix exists yet, the team decides in that pull request whether to add an acceptance with its reason, measure and expiry.

## Alternatives considered

- **Dependabot alerts and security updates.** Free on private repositories and complementary, but they only alert and open pull requests: they can't fail a contributor's pull request on a threshold. Enabling them is a repository setting worth adding.
- **GitHub's dependency review action.** Blocks on severity in pull requests, but needs GitHub Advanced Security on a private repository.
- **OSV-Scanner or Trivy.** Broader databases and container image scanning, but a second tool to install and pin in CI, when `bun audit` already reads our lockfile with the runtime we use.

## Limits

- Only npm packages in `bun.lock` are scanned. Docker base images (`oven/bun`, `node`, `caddy`, `busybox`), the Android SDK and Gradle dependencies of the APK, and the Bun runtime itself are not.
- Detection depends on the GitHub Advisory Database: a flaw without an advisory, or a malicious package not yet reported, passes.
- Severity comes from the advisory, not from whether our code reaches the vulnerable function. Deciding reachability is manual and recorded in each acceptance.
- `main` has no branch protection, which GitHub doesn't enforce on private repositories of free accounts. A failing check marks the pull request red but doesn't technically prevent a merge. The team rule is to never merge a pull request with a failing check, and each pull request is reviewed by another member.
- The daily run starts only once the workflow is on `main`, and GitHub disables scheduled workflows after 60 days without repository activity.
