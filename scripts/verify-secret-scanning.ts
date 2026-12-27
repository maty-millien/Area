import { randomBytes } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const property = (value: unknown, key: string): unknown =>
  value && typeof value === "object"
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined

const workflowFile = join(
  import.meta.dir,
  "../.github/workflows/secret-scanning.yml"
)
const workflow = Bun.YAML.parse(await Bun.file(workflowFile).text())
const job = property(property(workflow, "jobs"), "scan")
const image = property(property(job, "env"), "GITLEAKS_IMAGE")
const workflowSteps = property(job, "steps")
const steps: unknown[] = Array.isArray(workflowSteps) ? workflowSteps : []
const scanStep = (name: string) =>
  property(
    steps.find(step => property(step, "name") === name),
    "run"
  )
const scanFiles = scanStep("Scan tracked files")
const scanHistory = scanStep("Scan Git history")
if (
  typeof scanFiles !== "string" ||
  typeof scanHistory !== "string" ||
  typeof image !== "string"
)
  throw new Error(
    "The secret scanning workflow is missing a scan step or image"
  )

const fakeToken = `ghp_${randomBytes(27).toString("base64").replaceAll("+", "A").replaceAll("/", "B")}`
const fixture = mkdtempSync(join(tmpdir(), "area-secret-scan-"))
const git = (...args: string[]) => {
  const result = Bun.spawnSync(
    ["git", "-c", "core.hooksPath=/dev/null", ...args],
    {
      cwd: fixture,
      env: {
        ...process.env,
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_CONFIG_GLOBAL: "/dev/null"
      },
      stderr: "pipe"
    }
  )
  if (result.exitCode !== 0)
    throw new Error(
      `Fixture git ${args[0]} failed: ${result.stderr.toString()}`
    )
}

const verify = (
  label: string,
  command: string,
  expectedExit: 0 | 1,
  expectedOutput = "github-pat"
) => {
  const result = Bun.spawnSync(["bash", "-eo", "pipefail", "-c", command], {
    cwd: fixture,
    env: {
      ...process.env,
      GITLEAKS_IMAGE: image,
      GITHUB_WORKSPACE: fixture
    },
    stdout: "pipe",
    stderr: "pipe"
  })
  const output = result.stdout.toString() + result.stderr.toString()
  if (output.includes(fakeToken)) throw new Error(`${label}: token was printed`)
  if (result.exitCode !== expectedExit)
    throw new Error(
      `${label}: expected exit ${expectedExit}, got ${result.exitCode}\n${output}`
    )
  if (expectedExit === 1 && !output.includes(expectedOutput))
    throw new Error(`${label}: expected "${expectedOutput}" in the output`)
  console.log(`PASS: ${label} (exit ${expectedExit})`)
}

try {
  git("init", "--quiet", "--template=")
  git("config", "user.name", "AREA secret scanning test")
  git("config", "user.email", "secret-scan@example.invalid")
  verify(
    "History scan that reads no commit fails",
    scanHistory,
    1,
    "The history scan did not complete"
  )
  await Bun.write(
    join(fixture, "README.md"),
    "Disposable secret scan fixture\n"
  )
  git("add", "README.md")
  git("commit", "--quiet", "-m", "Create a clean history")
  verify("Clean tracked files", scanFiles, 0)
  verify("Clean Git history", scanHistory, 0)

  await Bun.write(join(fixture, "example.txt"), `TOKEN=${fakeToken}\n`)
  git("add", "example.txt")
  git("commit", "--quiet", "-m", "Add a synthetic token")
  verify(
    "Synthetic token in tracked files is detected and masked",
    scanFiles,
    1
  )

  git("rm", "--quiet", "example.txt")
  git("commit", "--quiet", "-m", "Remove the synthetic token")
  verify("Tracked files after removal", scanFiles, 0)
  verify(
    "Deleted token is still detected and masked in history",
    scanHistory,
    1
  )

  await Bun.write(join(fixture, "example.txt"), `TOKEN=${fakeToken}\n`)
  await Bun.write(
    join(fixture, ".gitleaksignore"),
    "example.txt:github-pat:1\n"
  )
  git("add", ".")
  git("commit", "--quiet", "-m", "Accept the synthetic token")
  verify("Accepted finding in tracked files", scanFiles, 0)
  verify("Accepted finding in every commit", scanHistory, 0)

  git("switch", "--quiet", "--create", "side")
  git("commit", "--quiet", "--allow-empty", "-m", "Work on a branch")
  git("switch", "--quiet", "-")
  git("merge", "--quiet", "--no-ff", "--no-commit", "side")
  await Bun.write(join(fixture, "merged.txt"), `TOKEN=${fakeToken}\n`)
  git("add", "merged.txt")
  git("commit", "--quiet", "-m", "Add a synthetic token in a merge")
  git("rm", "--quiet", "merged.txt")
  git("commit", "--quiet", "-m", "Remove the merged token")
  verify("Tracked files after the merged token is removed", scanFiles, 0)
  verify("Deleted token from a merge commit is detected", scanHistory, 1)
} finally {
  rmSync(fixture, { recursive: true, force: true })
}
