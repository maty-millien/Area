const join = (...parts: string[]) => {
  const out: string[] = []
  for (const segment of parts.join("/").split("/"))
    if (segment === "..") out.pop()
    else if (segment && segment !== ".") out.push(segment)
  return `${parts[0]?.startsWith("/") ? "/" : ""}${out.join("/")}`
}
const dirname = (path: string) =>
  path.slice(0, Math.max(path.lastIndexOf("/"), 0))
const extname = (path: string) => /\.[^./]+$/.exec(path)?.[0] ?? ""
const root = join(import.meta.dir, "..")
const argv = new Set(process.argv.slice(2))
const flag = (name: string, fallback: number) =>
  Number(
    process.argv.find(arg => arg.startsWith(`--${name}=`))?.split("=")[1] ??
      fallback
  )
const minTokens = flag("min", 60)
const limit = argv.has("--all") ? Infinity : flag("limit", 25)
const loose = argv.has("--loose")

const codeExt = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".mts",
  ".cts"
])
const resolveExt = [...codeExt, ".d.ts", ".json"]
const assetExt = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".svg",
  ".ico",
  ".ttf",
  ".otf",
  ".woff",
  ".woff2",
  ".mp3",
  ".mp4",
  ".wav",
  ".lottie"
])
const platforms = ["web", "native", "ios", "android"]
const routeExports = new Set([
  "default",
  "unstable_settings",
  "ErrorBoundary",
  "generateStaticParams",
  "loader",
  "generateMetadata"
])
const keywords = new Set(
  "break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with as implements interface let package private protected public static yield async await of type keyof readonly declare abstract infer is satisfies unique never unknown any string number boolean undefined".split(
    " "
  )
)
const ALL = "*"

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const parseJson = (text = ""): Record<string, unknown> => {
  try {
    const value: unknown = JSON.parse(text)
    return isRecord(value) ? value : {}
  } catch {
    return {}
  }
}
const record = (value: unknown) => (isRecord(value) ? value : {})
const strings = (value: unknown): string[] =>
  typeof value === "string"
    ? [value]
    : isRecord(value) || Array.isArray(value)
      ? Object.values(value).flatMap(strings)
      : []
const isTest = (path: string) =>
  /(^|\/)(tests?|__tests__|__mocks__)\/|\.(test|spec)\.[cm]?[jt]sx?$/.test(path)
const sorted = <T>(items: Iterable<T>, compare: (a: T, b: T) => number) => {
  const copy = [...items]
  copy.sort(compare)
  return copy
}
const link = (path: string, line?: number) => (line ? `${path}:${line}` : path)

const listed = Bun.spawnSync(["git", "ls-files", "-co", "--exclude-standard"], {
  cwd: root
})
  .stdout.toString()
  .split("\n")
  .filter(
    path =>
      path && !/(^|\/)(node_modules|dist|build|\.expo|drizzle)\//.test(path)
  )
const exists = await Promise.all(
  listed.map(path => Bun.file(join(root, path)).exists())
)
const tracked = [...new Set(listed.filter((_, index) => exists[index]))]
const trackedSet = new Set(tracked)
const texts = new Map<string, string>()
await Promise.all(
  tracked
    .filter(
      path =>
        !assetExt.has(extname(path).toLowerCase()) && !path.endsWith(".lock")
    )
    .map(async path => {
      const text = await Bun.file(join(root, path)).text()
      if (!text.slice(0, 1000).includes("\0")) texts.set(path, text)
    })
)
const readJson = (path: string) => parseJson(texts.get(path))

type Workspace = {
  dir: string
  pkg: Record<string, unknown>
  paths: [string, string[]][]
  baseUrl: string
}
const rootPkg = readJson("package.json")
const workspaces: Workspace[] = [
  "",
  ...strings(
    Array.isArray(rootPkg.workspaces)
      ? rootPkg.workspaces
      : record(rootPkg.workspaces).packages
  )
].map(dir => {
  const options = record(readJson(join(dir, "tsconfig.json")).compilerOptions)
  const baseUrl = join(
    dir,
    typeof options.baseUrl === "string" ? options.baseUrl : "."
  )
  return {
    dir,
    pkg: readJson(join(dir, "package.json")),
    baseUrl,
    paths: Object.entries(record(options.paths)).map(([key, value]) => [
      key,
      strings(value)
    ])
  }
})
const workspaceOf = (path: string) =>
  workspaces
    .filter(ws => ws.dir === "" || path.startsWith(`${ws.dir}/`))
    .reduce(
      (best, ws) => (ws.dir.length > (best?.dir.length ?? -1) ? ws : best),
      workspaces[0]
    ) ?? workspaces[0]
const byName = new Map(workspaces.map(ws => [String(ws.pkg.name), ws]))

const tokenRe =
  /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\[\s\S]|\$\{(?:[^{}]|\{[^{}]*\})*\}|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\d[\w.]*|[A-Za-z_$][\w$]*|=>|\?\?=?|\?\.|\.\.\.|[=!]==?|&&=?|\|\|=?|[-+*/%<>&|^]=?|[\s\S]/gy
type Kind = "id" | "str" | "tpl" | "num" | "op"
type Token = { text: string; kind: Kind; line: number }
const tokenize = (source: string, firstLine = 1): Token[] => {
  const tokens: Token[] = []
  let line = firstLine
  const re = new RegExp(tokenRe)
  for (let match = re.exec(source); match; match = re.exec(source)) {
    const text = match[0]
    const head = text[0] ?? ""
    const skip =
      /\s/.test(head) || text.startsWith("//") || text.startsWith("/*")
    if (!skip) {
      const kind: Kind =
        head === '"' || head === "'"
          ? "str"
          : head === "`"
            ? "tpl"
            : /\d/.test(head)
              ? "num"
              : /[A-Za-z_$]/.test(head)
                ? "id"
                : "op"
      tokens.push({
        text: kind === "str" ? text.slice(1, -1) : text,
        kind,
        line
      })
      if (kind === "tpl")
        for (const inner of text.matchAll(/\$\{((?:[^{}]|\{[^{}]*\})*)\}/g))
          tokens.push(
            ...tokenize(
              inner[1] ?? "",
              line + (text.slice(0, inner.index).match(/\n/g)?.length ?? 0)
            )
          )
    }
    for (
      let at = text.indexOf("\n");
      at !== -1;
      at = text.indexOf("\n", at + 1)
    )
      line++
  }
  return tokens
}

type Use = { from: string; spec: string; names: string[]; line: number }
type Parsed = {
  tokens: Token[]
  uses: Use[]
  exports: Map<string, number>
  skip: Set<number>
  counts: Map<string, number>
}

const readNames = (tokens: Token[], start: number) => {
  const pairs: [string, string][] = []
  let segment: string[] = []
  let at = start + 1
  for (; at < tokens.length && tokens[at]?.text !== "}"; at++) {
    const text = tokens[at]?.text ?? ""
    if (text === ",") {
      if (segment.length) pairs.push([segment[0] ?? "", segment.at(-1) ?? ""])
      segment = []
    } else if (
      text !== "as" &&
      !(
        text === "type" &&
        tokens[at + 1]?.text !== "," &&
        tokens[at + 1]?.text !== "}"
      )
    )
      segment.push(text)
  }
  if (segment.length) pairs.push([segment[0] ?? "", segment.at(-1) ?? ""])
  return { pairs, end: at }
}

const parse = (path: string, source: string): Parsed => {
  const tokens = tokenize(source)
  const uses: Use[] = []
  const exports = new Map<string, number>()
  const skip = new Set<number>()
  const counts = new Map<string, number>()
  const at = (index: number) => tokens[index]?.text
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (!token) continue
    if (token.kind === "id")
      counts.set(token.text, (counts.get(token.text) ?? 0) + 1)
    const previous = at(i - 1)
    if (token.kind !== "id" || previous === "." || previous === "?.") continue
    if (
      (token.text === "import" || token.text === "require") &&
      at(i + 1) === "(" &&
      tokens[i + 2]?.kind === "str"
    )
      uses.push({
        from: path,
        spec: at(i + 2) ?? "",
        names: [ALL],
        line: token.line
      })
    else if (
      token.text === "import" &&
      at(i + 1) !== "." &&
      at(i + 1) !== "("
    ) {
      const names: string[] = []
      let j = i + 1
      if (at(j) === "type" && at(j + 1) !== "from" && at(j + 1) !== ",") j++
      for (; j < tokens.length && tokens[j]?.kind !== "str"; j++) {
        const text = at(j)
        if (text === "{") {
          const read = readNames(tokens, j)
          names.push(...read.pairs.map(([name]) => name))
          j = read.end
        } else if (text === "*") names.push(ALL)
        else if (
          tokens[j]?.kind === "id" &&
          text !== "from" &&
          text !== "as" &&
          at(j - 1) !== "as"
        )
          names.push("default")
      }
      for (let k = i; k <= j; k++) skip.add(k)
      uses.push({ from: path, spec: at(j) ?? "", names, line: token.line })
      i = j
    } else if (token.text === "export") {
      let j = i + 1
      while (["declare", "async", "abstract"].includes(at(j) ?? "")) j++
      if (at(j) === "type" && at(j + 1) === "{") j++
      const text = at(j)
      if (text === "*") {
        const alias = at(j + 1) === "as" ? at(j + 2) : undefined
        if (alias) exports.set(alias, token.line)
        const spec = tokens.slice(j).find(item => item.kind === "str")
        uses.push({
          from: path,
          spec: spec?.text ?? "",
          names: [ALL],
          line: token.line
        })
      } else if (text === "{") {
        const read = readNames(tokens, j)
        for (const [, name] of read.pairs) exports.set(name, token.line)
        if (at(read.end + 1) === "from") {
          uses.push({
            from: path,
            spec: at(read.end + 2) ?? "",
            names: read.pairs.map(([name]) => name),
            line: token.line
          })
          for (let k = i; k <= read.end + 2; k++) skip.add(k)
        } else
          for (const [local] of read.pairs)
            counts.set(local, (counts.get(local) ?? 0) + 1)
      } else if (text === "default") exports.set("default", token.line)
      else if (
        text &&
        [
          "function",
          "class",
          "const",
          "let",
          "var",
          "type",
          "interface",
          "enum",
          "namespace"
        ].includes(text)
      ) {
        let k = j + 1
        if (at(k) === "*" || at(k) === "enum") k++
        if (at(k) === "{" || at(k) === "[") {
          for (k++; k < tokens.length && at(k) !== "}" && at(k) !== "]"; k++)
            if (
              tokens[k]?.kind === "id" &&
              [",", "}", "]"].includes(at(k + 1) ?? "")
            )
              exports.set(at(k) ?? "", token.line)
        } else if (tokens[k]?.kind === "id")
          exports.set(at(k) ?? "", token.line)
      }
    }
  }
  return { tokens, uses, exports, skip, counts }
}

const codeFiles = [...texts.keys()].filter(path => codeExt.has(extname(path)))
const parsed = new Map(
  codeFiles.map(path => [path, parse(path, texts.get(path) ?? "")])
)

const withPlatforms = (base: string) => [
  base,
  ...platforms.map(platform =>
    base.replace(/(\.[cm]?[jt]sx?)$/, `.${platform}$1`)
  )
]
const tryFile = (base: string): string[] => {
  const candidates = trackedSet.has(base)
    ? [base]
    : [
        ...resolveExt.map(ext => base + ext),
        ...resolveExt.map(ext => `${base}/index${ext}`)
      ]
  const found = candidates.find(candidate => trackedSet.has(candidate))
  if (found)
    return withPlatforms(found).filter(candidate => trackedSet.has(candidate))
  return platforms
    .flatMap(platform => resolveExt.map(ext => `${base}.${platform}${ext}`))
    .filter(candidate => trackedSet.has(candidate))
}
const packageName = (spec: string) =>
  spec
    .split("/")
    .slice(0, spec.startsWith("@") ? 2 : 1)
    .join("/")
const exportTargets = (ws: Workspace, subpath: string) => {
  const exported = ws.pkg.exports
  const entry = isRecord(exported)
    ? exported[subpath]
    : subpath === "."
      ? (exported ?? ws.pkg.main ?? ws.pkg.module)
      : undefined
  return strings(entry).flatMap(target => tryFile(join(ws.dir, target)))
}
const resolve = (
  from: string,
  spec: string
): { files: string[]; external?: string } => {
  if (spec.startsWith(".")) return { files: tryFile(join(dirname(from), spec)) }
  if (/^(node|bun):/.test(spec)) return { files: [] }
  const ws = workspaceOf(from)
  for (const [pattern, targets] of ws.paths) {
    const prefix = pattern.replace(/\*$/, "")
    if (pattern.endsWith("*") ? spec.startsWith(prefix) : spec === pattern) {
      const files = targets.flatMap(target =>
        tryFile(
          join(ws.baseUrl, target.replace("*", spec.slice(prefix.length)))
        )
      )
      if (files.length) return { files }
    }
  }
  const name = packageName(spec)
  const local = byName.get(name)
  if (local)
    return { files: exportTargets(local, `.${spec.slice(name.length)}`) }
  return { files: [], external: name }
}

const commandText = [
  ...workspaces.flatMap(ws => strings(ws.pkg.scripts)),
  ...[...texts]
    .filter(([path]) => /\.(ya?ml|toml)$|Dockerfile|Makefile|\.sh$/.test(path))
    .map(([, text]) => text),
  ...[...parsed.values()].flatMap(file =>
    file.tokens
      .filter(token => token.kind === "str" || token.kind === "tpl")
      .map(token => token.text)
  )
].join("\n")
const mentioned = new Set<string>()
for (const [path, text] of texts)
  for (const [raw] of text.matchAll(/[\w@./[\]()+-]+\.(?:[cm]?[jt]sx?)\b/g)) {
    const clean = raw.replace(/^\.\//, "")
    for (const base of [dirname(path), ...workspaces.map(ws => ws.dir), ""])
      for (const file of tryFile(join(base, clean)))
        if (file !== path) mentioned.add(file)
  }

const routeDirs = workspaces
  .filter(ws => "expo-router" in record(ws.pkg.dependencies))
  .flatMap(ws => ["src/app", "app"].map(dir => join(ws.dir, dir)))
const isRoute = (path: string) =>
  routeDirs.some(dir => path.startsWith(`${dir}/`))
const publicEntries = new Set(
  workspaces.flatMap(ws => [
    ...exportTargets(ws, "."),
    ...Object.keys(record(ws.pkg.exports)).flatMap(key =>
      exportTargets(ws, key)
    )
  ])
)
const entries = codeFiles.filter(
  path =>
    isTest(path) ||
    isRoute(path) ||
    path.endsWith(".d.ts") ||
    /(^|\/)[\w.-]+\.config\.[cm]?[jt]s$/.test(path) ||
    publicEntries.has(path) ||
    mentioned.has(path)
)

type Usage = { prod: Set<string>; test: Set<string> }
const usage = new Map<string, Usage>()
const externals = new Map<string, { prod: Set<string>; test: Set<string> }>()
const edges = new Map<string, string[]>()
for (const [path, file] of parsed) {
  const targets: string[] = []
  for (const use of file.uses) {
    const { files, external } = resolve(path, use.spec)
    const side = isTest(path) ? "test" : "prod"
    if (external) {
      const ws = workspaceOf(path).dir
      const entry = externals.get(external) ?? {
        prod: new Set(),
        test: new Set()
      }
      entry[side].add(ws)
      externals.set(external, entry)
    }
    for (const target of files) {
      targets.push(target)
      const entry = usage.get(target) ?? { prod: new Set(), test: new Set() }
      for (const name of use.names) entry[side].add(name)
      usage.set(target, entry)
    }
  }
  edges.set(path, targets)
}
const reach = (starts: string[]) => {
  const seen = new Set(starts)
  const queue = [...starts]
  for (let next = queue.pop(); next !== undefined; next = queue.pop())
    for (const target of edges.get(next) ?? [])
      if (!seen.has(target)) {
        queue.push(target)
        seen.add(target)
      }
  return seen
}
const prodReach = reach(entries.filter(path => !isTest(path)))
const anyReach = reach(entries)

const lines = (path: string) => (texts.get(path) ?? "").split("\n").length
const unusedFiles = codeFiles
  .filter(path => !anyReach.has(path))
  .map(path => ({ path, lines: lines(path) }))
const testOnlyFiles = codeFiles
  .filter(path => anyReach.has(path) && !prodReach.has(path) && !isTest(path))
  .map(path => ({ path, lines: lines(path) }))

type ExportFinding = {
  path: string
  name: string
  line: number
  status: string
}
const exportFindings: ExportFinding[] = []
for (const [path, file] of parsed) {
  if (isTest(path) || !anyReach.has(path) || path.endsWith(".d.ts")) continue
  const used = usage.get(path)
  const isPublic = publicEntries.has(path)
  for (const [name, line] of file.exports) {
    if (isRoute(path) && routeExports.has(name)) continue
    const hit = (set?: Set<string>) => Boolean(set?.has(name) || set?.has(ALL))
    if (hit(used?.prod)) continue
    const local = name !== "default" && (file.counts.get(name) ?? 0) > 1
    const status = isPublic
      ? "uncertain: public package export"
      : hit(used?.test)
        ? "test-only"
        : local
          ? "export unneeded (used in file)"
          : "unused"
    exportFindings.push({ path, name, line, status })
  }
}
const statusRank = (status: string) =>
  ["unused", "test-only", "export unneeded (used in file)"].indexOf(status) +
    1 || 9
exportFindings.sort(
  (a, b) =>
    statusRank(a.status) - statusRank(b.status) ||
    a.path.localeCompare(b.path) ||
    a.line - b.line
)

const dependencyFields = [
  "dependencies",
  "devDependencies",
  "optionalDependencies"
]
const manifests = new Map<string, Record<string, unknown>>()
await Promise.all(
  workspaces.flatMap(ws =>
    dependencyFields
      .flatMap(field => Object.keys(record(ws.pkg[field])))
      .map(async name => {
        const files = [ws.dir, ""].map(dir =>
          Bun.file(join(root, dir, "node_modules", name, "package.json"))
        )
        const found = await Promise.all(files.map(file => file.exists()))
        const file = files.find((_, index) => found[index])
        if (file)
          manifests.set(`${ws.dir}:${name}`, parseJson(await file.text()))
      })
  )
)
const manifestOf = (ws: Workspace, name: string) =>
  manifests.get(`${ws.dir}:${name}`) ?? {}
const dependencyFindings: {
  ws: string
  name: string
  field: string
  status: string
}[] = []
for (const ws of workspaces) {
  const declared = dependencyFields.flatMap(field =>
    Object.keys(record(ws.pkg[field])).map(name => ({ name, field }))
  )
  const usedByWs = (name: string) => {
    const entry = externals.get(name)
    return Boolean(
      entry &&
      (ws.dir === ""
        ? entry.prod.size + entry.test.size
        : entry.prod.has(ws.dir) || entry.test.has(ws.dir))
    )
  }
  const typesUsed = new Set(
    strings(
      record(readJson(join(ws.dir, "tsconfig.json")).compilerOptions).types
    )
  )
  const used = new Set(declared.map(dep => dep.name).filter(usedByWs))
  for (const { name, field } of declared) {
    if (used.has(name) || byName.has(name)) continue
    const manifest = manifestOf(ws, name)
    const bins =
      typeof manifest.bin === "string"
        ? [String(manifest.name).split("/").at(-1) ?? name]
        : Object.keys(record(manifest.bin))
    const typed = name.startsWith("@types/")
      ? name.slice(7).replace("__", "/")
      : ""
    const words = [name, ...bins].map(
      word =>
        new RegExp(
          `(^|[^\\w@/-])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\w-]|$)`
        )
    )
    const configText = [...texts]
      .filter(
        ([path]) =>
          workspaceOf(path) === ws &&
          !path.endsWith("package.json") &&
          !codeExt.has(extname(path))
      )
      .map(([, text]) => text)
      .join("\n")
    if (words.some(word => word.test(commandText) || word.test(configText)))
      continue
    if (
      typed &&
      (used.has(typed) || typesUsed.has(typed) || externals.has(typed))
    )
      continue
    const peerOf = [...used].find(other => {
      const otherManifest = manifestOf(ws, other)
      return (
        name in record(otherManifest.peerDependencies) ||
        name in record(otherManifest.optionalDependencies)
      )
    })
    const pluginOf =
      field !== "dependencies" &&
      declared.find(
        other =>
          other.name !== name &&
          (name.startsWith(`${other.name}-`) ||
            name.startsWith(`${other.name.replace(/^@[^/]+\//, "")}-plugin`))
      )
    const status = peerOf
      ? `uncertain: peer of ${peerOf}`
      : pluginOf
        ? `uncertain: plugin of ${pluginOf.name}`
        : manifest.name
          ? "unused"
          : "unused (not installed)"
    dependencyFindings.push({ ws: ws.dir || ".", name, field, status })
  }
}

const allText = [...texts].map(([path, text]) => [path, text] as const)
const assetFindings = tracked
  .filter(path => assetExt.has(extname(path).toLowerCase()))
  .filter(path => {
    const base = path.split("/").at(-1) ?? path
    const stem = base.replace(/(@\dx)?\.\w+$/, "")
    return !allText.some(
      ([other, text]) =>
        other !== path &&
        (text.includes(base) || (stem.length > 3 && text.includes(`/${stem}.`)))
    )
  })
  .map(path => ({
    path,
    status: /(^|\/)public\//.test(path)
      ? "uncertain: served from public/"
      : "unreferenced"
  }))

const flatten = (value: unknown, prefix = ""): string[] =>
  isRecord(value)
    ? Object.entries(value).flatMap(([key, child]) =>
        flatten(child, prefix ? `${prefix}.${key}` : key)
      )
    : [prefix]
const locales = new Map<string, Map<string, string[]>>()
for (const path of tracked.filter(file =>
  /(^|\/)locales?\/[\w-]+\.json$/.test(file)
)) {
  const group = locales.get(dirname(path)) ?? new Map<string, string[]>()
  group.set(path, flatten(readJson(path)))
  locales.set(dirname(path), group)
}
const prodTokens = [...parsed]
  .filter(([path]) => !isTest(path) && !path.endsWith(".json"))
  .flatMap(([, file]) => file.tokens)
const literals = new Set(
  prodTokens.filter(token => token.kind === "str").map(token => token.text)
)
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const patterns = prodTokens
  .filter(token => token.kind === "tpl" && token.text.includes("${"))
  .map(token => token.text.slice(1, -1).split(/\$\{(?:[^{}]|\{[^{}]*\})*\}/))
  .filter(parts => (parts[0] ?? "").includes("."))
  .map(parts => new RegExp(`^${parts.map(escape).join(".+")}$`))
const prefixes = [...literals].filter(
  text => text.endsWith(".") || text.includes(".")
)
const keyUsed = (key: string) => {
  const bare = key.replace(/_(zero|one|two|few|many|other)$/, "")
  return (
    literals.has(bare) ||
    patterns.some(pattern => pattern.test(bare)) ||
    prefixes.some(prefix =>
      prefix.endsWith(".")
        ? bare.startsWith(prefix)
        : bare.startsWith(`${prefix}.`)
    )
  )
}
const i18nFindings: {
  dir: string
  group: string
  count: number
  status: string
}[] = []
for (const [dir, files] of locales) {
  const union = new Set([...files.values()].flat())
  const report = (keys: string[], status: string) => {
    const groups = new Map<string, string[]>()
    for (const key of keys) {
      const parent = key.split(".").slice(0, -1).join(".")
      groups.set(parent, [...(groups.get(parent) ?? []), key])
    }
    for (const [parent, members] of groups)
      i18nFindings.push({
        dir,
        group: `${parent ? `${parent}.` : ""}{${members.map(key => key.split(".").at(-1)).join(",")}}`,
        count: members.length,
        status
      })
  }
  report(
    [...union].filter(key => !keyUsed(key)),
    `unused in ${files.size} locales`
  )
  for (const [path, keys] of files) {
    const own = new Set(keys)
    report(
      [...union].filter(key => !own.has(key)),
      `missing in ${path.split("/").at(-1)}`
    )
  }
}

const normal = (token: Token) =>
  token.kind === "str" || token.kind === "tpl"
    ? "$s"
    : token.kind === "num"
      ? "$n"
      : loose && token.kind === "id" && !keywords.has(token.text)
        ? "$i"
        : token.text

const ids = new Map<string, number>()
const intern = (text: string) =>
  ids.get(text) ?? (ids.set(text, ids.size), ids.size - 1)
const streams = codeFiles
  .filter(path => !path.endsWith(".d.ts"))
  .map(path => {
    const file = parsed.get(path)
    const kept = (file?.tokens ?? []).filter(
      (_, index) => !file?.skip.has(index)
    )
    return {
      path,
      ids: Int32Array.from(kept, token => intern(normal(token))),
      lines: kept.map(token => token.line)
    }
  })
const buckets = new Map<number, number[]>()
const clones: { a: number; p: number; b: number; q: number; length: number }[] =
  []
let power = 1
for (let k = 1; k < minTokens; k++) power = Math.imul(power, 31)
streams.forEach((stream, f) => {
  const seq = stream.ids
  let hash = 0
  for (let p = 0; p < seq.length; p++) {
    hash = (Math.imul(hash, 31) + (seq[p] ?? 0)) | 0
    if (p >= minTokens)
      hash =
        (hash - Math.imul(seq[p - minTokens] ?? 0, Math.imul(power, 31))) | 0
    const start = p - minTokens + 1
    if (start < 0) continue
    const bucket = buckets.get(hash) ?? []
    for (const packed of bucket.slice(0, 40)) {
      const g = Math.floor(packed / 1e7)
      const q = packed % 1e7
      const other = streams[g]?.ids ?? new Int32Array()
      if (start > 0 && q > 0 && other[q - 1] === seq[start - 1]) continue
      const max = Math.min(
        seq.length - start,
        other.length - q,
        g === f ? start - q : Infinity
      )
      let length = 0
      while (length < max && seq[start + length] === other[q + length]) length++
      if (length >= minTokens)
        clones.push({ a: g, p: q, b: f, q: start, length })
    }
    bucket.push(f * 1e7 + start)
    buckets.set(hash, bucket)
  }
})
type Fragment = { path: string; from: number; to: number }
const groups = new Map<
  string,
  { fragments: Map<string, Fragment>; tokens: number }
>()
for (const clone of clones) {
  const source = streams[clone.a]
  if (!source) continue
  const key = `${clone.length}:${Bun.hash(source.ids.slice(clone.p, clone.p + clone.length))}`
  const group = groups.get(key) ?? {
    fragments: new Map<string, Fragment>(),
    tokens: clone.length
  }
  for (const [index, start] of [
    [clone.a, clone.p],
    [clone.b, clone.q]
  ] as const) {
    const stream = streams[index]
    if (stream)
      group.fragments.set(`${index}:${start}`, {
        path: stream.path,
        from: stream.lines[start] ?? 0,
        to: stream.lines[start + clone.length - 1] ?? 0
      })
  }
  groups.set(key, group)
}
const duplicateFindings = sorted(
  [...groups.values()].map(group => {
    const fragments = sorted(
      group.fragments.values(),
      (a, b) => a.path.localeCompare(b.path) || a.from - b.from
    )
    const size = Math.max(
      ...fragments.map(fragment => fragment.to - fragment.from + 1)
    )
    return {
      fragments,
      size,
      saved: size * (fragments.length - 1),
      tokens: group.tokens,
      test: fragments.every(fragment => isTest(fragment.path))
    }
  }),
  (a, b) => b.saved - a.saved
)

const print = <T>(
  title: string,
  rows: T[],
  format: (row: T) => string,
  total?: string
) => {
  console.log(`\n## ${title} (${rows.length}${total ? `, ${total}` : ""})`)
  if (!rows.length) return console.log("none")
  for (const row of rows.slice(0, limit)) console.log(`- ${format(row)}`)
  if (rows.length > limit)
    console.log(`- ... ${rows.length - limit} more (use --all)`)
}
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const report = {
  files: unusedFiles,
  testOnlyFiles,
  exports: exportFindings,
  dependencies: dependencyFindings,
  assets: assetFindings,
  i18n: i18nFindings,
  duplicates: duplicateFindings
}
if (argv.has("--json")) console.log(JSON.stringify(report, null, 2))
else {
  console.log(
    `# Audit: ${codeFiles.length} code files, ${entries.length} entries, ${ids.size} distinct tokens, clones >= ${minTokens} tokens${loose ? " (loose)" : ""}`
  )
  print(
    "Unused files",
    sorted(unusedFiles, (a, b) => b.lines - a.lines),
    row => `${link(row.path)} ${row.lines} lines`,
    `${sum(unusedFiles.map(row => row.lines))} lines`
  )
  print(
    "Files only reached from tests",
    testOnlyFiles,
    row => `${link(row.path)} ${row.lines} lines`
  )
  print(
    "Exports",
    exportFindings,
    row => `${link(row.path, row.line)} ${row.name}: ${row.status}`
  )
  print(
    "Dependencies",
    dependencyFindings,
    row => `${row.ws}/package.json ${row.field} ${row.name}: ${row.status}`
  )
  print("Assets", assetFindings, row => `${link(row.path)}: ${row.status}`)
  print(
    "i18n keys",
    i18nFindings,
    row => `${row.dir} ${row.group}: ${row.status}`,
    `${sum(i18nFindings.map(row => row.count))} keys`
  )
  print(
    "Duplicates",
    duplicateFindings,
    row =>
      `${row.size} lines x${row.fragments.length}${row.test ? " (tests)" : ""}: ${row.fragments.map(fragment => `${link(fragment.path, fragment.from)}-${fragment.to}`).join(", ")}`,
    `about ${sum(duplicateFindings.map(row => row.saved))} lines removable`
  )
}
process.exit(
  argv.has("--strict") && Object.values(report).some(rows => rows.length)
    ? 1
    : 0
)
