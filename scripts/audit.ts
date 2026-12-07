import { appendFile, readFile, writeFile } from "node:fs/promises"

const severities = ["low", "moderate", "high", "critical"] as const
type Severity = (typeof severities)[number]

const threshold: Severity = "high"
const acceptedPath = new URL("accepted-advisories.json", import.meta.url)

type Advisory = {
  advisory: string
  package: string
  severity: Severity
  title: string
  url: string
  vulnerableVersions: string
}

type Accepted = {
  advisory: string
  package: string
  reason: string
  mitigation: string
  expires: string
}

type Status = "blocking" | "accepted" | "open"

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const text = (value: unknown, field: string) => {
  if (typeof value !== "string" || value === "") {
    throw new Error(`Expected a non-empty string for ${field}`)
  }
  return value
}

const severity = (value: unknown) => {
  const found = severities.find(level => level === value)
  if (!found) throw new Error(`Unknown severity ${String(value)}`)
  return found
}

const rank = (level: Severity) => severities.indexOf(level)

const parseAudit = (output: string): Advisory[] => {
  const report: unknown = JSON.parse(output)
  if (!isRecord(report)) throw new Error("bun audit returned no report")
  return Object.entries(report).flatMap(([name, entries]) => {
    if (!Array.isArray(entries)) throw new Error(`No advisories for ${name}`)
    return entries.map((entry: unknown): Advisory => {
      if (!isRecord(entry)) throw new Error(`Malformed advisory for ${name}`)
      const url = text(entry.url, `${name} url`)
      return {
        advisory: url.split("/").at(-1) ?? url,
        package: name,
        severity: severity(entry.severity),
        title: text(entry.title, `${name} title`),
        url,
        vulnerableVersions: text(
          entry.vulnerable_versions,
          `${name} vulnerable_versions`
        )
      }
    })
  })
}

const parseAccepted = (content: string): Accepted[] => {
  const list: unknown = JSON.parse(content)
  if (!Array.isArray(list))
    throw new Error("Accepted advisories must be a list")
  return list.map((entry: unknown): Accepted => {
    if (!isRecord(entry)) throw new Error("Malformed accepted advisory")
    const expires = text(entry.expires, "expires")
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expires)) {
      throw new Error(`expires must be YYYY-MM-DD, got ${expires}`)
    }
    return {
      advisory: text(entry.advisory, "advisory"),
      package: text(entry.package, "package"),
      reason: text(entry.reason, "reason"),
      mitigation: text(entry.mitigation, "mitigation"),
      expires
    }
  })
}

const cell = (value: string) => value.replaceAll("|", "\\|")

const audit = Bun.spawnSync(["bun", "audit", "--json"], { stderr: "inherit" })
const advisories = parseAudit(audit.stdout.toString()).toSorted(
  (a, b) => rank(b.severity) - rank(a.severity)
)
const accepted = parseAccepted(await readFile(acceptedPath, "utf8"))
const today = new Date().toISOString().slice(0, 10)

const acceptance = (advisory: Advisory) =>
  accepted.find(
    entry =>
      entry.advisory === advisory.advisory && entry.package === advisory.package
  )

const status = (advisory: Advisory): Status => {
  if (acceptance(advisory)) return "accepted"
  return rank(advisory.severity) >= rank(threshold) ? "blocking" : "open"
}

const findings = advisories.map(advisory => ({
  ...advisory,
  status: status(advisory)
}))
const blocking = findings.filter(finding => finding.status === "blocking")
const expired = accepted.filter(entry => entry.expires < today)
const stale = accepted.filter(
  entry =>
    !advisories.some(
      advisory =>
        advisory.advisory === entry.advisory &&
        advisory.package === entry.package
    )
)
const count = (value: Status) =>
  findings.filter(finding => finding.status === value).length

const lines = [
  "## Dependency scan",
  "",
  `Threshold: **${threshold}** and above blocks. ${findings.length} advisories: ${count("blocking")} blocking, ${count("open")} open below the threshold, ${count("accepted")} accepted.`,
  ""
]

if (findings.length > 0) {
  lines.push(
    "| Status | Severity | Package | Advisory | Vulnerable | Title |",
    "| --- | --- | --- | --- | --- | --- |",
    ...findings.map(
      finding =>
        `| ${finding.status} | ${finding.severity} | ${finding.package} | [${finding.advisory}](${finding.url}) | ${cell(finding.vulnerableVersions)} | ${cell(finding.title)} |`
    ),
    ""
  )
}

if (accepted.length > 0) {
  lines.push(
    "### Accepted advisories",
    "",
    "| Advisory | Package | Expires | Reason | Mitigation |",
    "| --- | --- | --- | --- | --- |",
    ...accepted.map(
      entry =>
        `| ${entry.advisory} | ${entry.package} | ${entry.expires} | ${cell(entry.reason)} | ${cell(entry.mitigation)} |`
    ),
    ""
  )
}

lines.push(
  ...expired.map(
    entry =>
      `- **Expired acceptance:** ${entry.advisory} in ${entry.package} expired on ${entry.expires}. Fix it or review the acceptance.`
  ),
  ...stale.map(
    entry =>
      `- **Stale acceptance:** ${entry.advisory} in ${entry.package} is no longer reported. Remove it from scripts/accepted-advisories.json.`
  )
)

const summary = `${lines.join("\n")}\n`
console.log(summary)

const reportPath = Bun.argv[2]
if (reportPath) {
  await writeFile(
    reportPath,
    `${JSON.stringify({ date: today, threshold, findings, accepted, expired, stale }, null, 2)}\n`
  )
}

const stepSummary = Bun.env.GITHUB_STEP_SUMMARY
if (stepSummary) await appendFile(stepSummary, summary)

if (blocking.length > 0 || expired.length > 0) process.exit(1)
