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
const sorted = <T>(items: Iterable<T>, compare: (a: T, b: T) => number) => {
  const copy = [...items]
  copy.sort(compare)
  return copy
}
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const textOf = (value: unknown) => (typeof value === "string" ? value : "")
const record = (value: unknown) => (isRecord(value) ? value : {})
const strings = (value: unknown): string[] =>
  typeof value === "string"
    ? [value]
    : isRecord(value) || Array.isArray(value)
      ? Object.values(value).flatMap(strings)
      : []
const parseJson = (text = ""): Record<string, unknown> => {
  const clean = text
    .replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, match =>
      match.startsWith('"') ? match : ""
    )
    .replace(/,(\s*[}\]])/g, "$1")
  try {
    const value: unknown = JSON.parse(clean)
    return isRecord(value) ? value : {}
  } catch {
    return {}
  }
}
const resolveCache = new Map<string, string | null>()
const tryResolve = (spec: string, from: string) => {
  const key = `${from}\0${spec}`
  const cached = resolveCache.get(key)
  if (cached !== undefined) return cached
  let resolved: string | null = null
  try {
    resolved = Bun.resolveSync(spec, from)
  } catch {
    resolved = null
  }
  resolveCache.set(key, resolved)
  return resolved
}
const listings = new Map<string, string[]>()
const listing = (dir: string) => {
  const cached = listings.get(dir)
  if (cached) return cached
  let names: string[] = []
  try {
    names = [...new Bun.Glob("*").scanSync({ cwd: dir, onlyFiles: true })]
  } catch {
    names = []
  }
  listings.set(dir, names)
  return names
}

const root = join(import.meta.dir, "..")
const minTokens = 60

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
  "loader"
])
const literalValue =
  /^(?:"[^"]*"|'[^']*'|true|false|null|-?\d[\w.]*|\{ (?:"[^"]*"|'[^']*'|true|false|null|-?\d[\w.]*) \})$/
const ALL = "*"
const directive =
  /^(?:\/\/\/\s*<reference|\/[/*]\s*(?:oxlint-|eslint-|prettier-ignore|biome-ignore|@ts-|istanbul |c8 |@jsx|@refresh|webpackChunkName|@vite-ignore|#region|#endregion|global\s))/
const jsxAfter = new Set(["return", "yield", "default", "case", "await"])
const isTest = (path: string) =>
  /(^|\/)(tests?|__tests__|__mocks__)\/|\.(test|spec)\.[cm]?[jt]sx?$/.test(path)

const listed = Bun.spawnSync(["git", "ls-files", "-co", "--exclude-standard"], {
  cwd: root
})
  .stdout.toString()
  .split("\n")
  .filter(
    path => path && !/(^|\/)(node_modules|dist|build|\.expo)\//.test(path)
  )
const exists = await Promise.all(
  listed.map(path => Bun.file(join(root, path)).exists())
)
const tracked = [...new Set(listed.filter((_, index) => exists[index]))]
const trackedSet = new Set(tracked)
const texts = new Map<string, string>()
const hashes = new Map<string, string[]>()
await Promise.all(
  tracked.map(async path => {
    const bytes = await Bun.file(join(root, path)).bytes()
    const hash = Bun.hash(bytes).toString(36)
    hashes.set(hash, [...(hashes.get(hash) ?? []), path])
    if (assetExt.has(extname(path).toLowerCase()) || path.endsWith(".lock"))
      return
    if (!bytes.subarray(0, 1000).includes(0))
      texts.set(path, new TextDecoder().decode(bytes))
  })
)
const readJson = (path: string) => parseJson(texts.get(path))

type Workspace = {
  dir: string
  pkg: Record<string, unknown>
  paths: [string, string[]][]
  baseUrl: string
  types: string[]
}
const tsconfig = (
  path: string,
  seen = new Set<string>()
): Record<string, unknown> => {
  const config = readJson(path)
  const options = record(config.compilerOptions)
  if (seen.has(path)) return options
  seen.add(path)
  const parents = strings(config.extends).map(parent =>
    parent.startsWith(".")
      ? tsconfig(join(dirname(path), parent), seen)
      : parseJson(
          texts.get(
            tryResolve(parent, join(root, dirname(path)))?.slice(
              root.length + 1
            ) ?? ""
          )
        )
  )
  const merged: Record<string, unknown> = {}
  for (const parent of parents) Object.assign(merged, parent)
  return Object.assign(merged, options)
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
  const options = tsconfig(join(dir, "tsconfig.json"))
  return {
    dir,
    pkg: readJson(join(dir, "package.json")),
    baseUrl: join(
      dir,
      typeof options.baseUrl === "string" ? options.baseUrl : "."
    ),
    paths: Object.entries(record(options.paths)).map(([key, value]) => [
      key,
      strings(value)
    ]),
    types: strings(options.types)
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
type Kind = "id" | "str" | "tpl" | "num" | "op" | "re"
const regexLiteral =
  /\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y
const beforeRegex = new Set([
  "return",
  "typeof",
  "case",
  "do",
  "else",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "yield",
  "await",
  "instanceof"
])
const regexAllowed = (last?: Token) =>
  !last ||
  (last.kind === "op" && ![")", "]", "}"].includes(last.text)) ||
  (last.kind === "id" && beforeRegex.has(last.text))
type Token = { text: string; kind: Kind; line: number }
type Comment = { line: number; text: string }
const tokenize = (
  source: string,
  firstLine = 1,
  comments: Comment[] = []
): Token[] => {
  const tokens: Token[] = []
  let line = firstLine
  const re = new RegExp(tokenRe)
  const literal = new RegExp(regexLiteral)
  for (;;) {
    const position = re.lastIndex
    if (source[position] === "/" && regexAllowed(tokens.at(-1))) {
      literal.lastIndex = position
      const found = literal.exec(source)
      if (found) {
        tokens.push({ text: found[0], kind: "re", line })
        re.lastIndex = position + found[0].length
        continue
      }
    }
    const match = re.exec(source)
    if (!match) break
    const text = match[0]
    const head = text[0] ?? ""
    const comment = text.startsWith("//") || text.startsWith("/*")
    if (comment && source[match.index - 1] !== ":")
      comments.push({ line, text })
    if (!/\s/.test(head) && !comment) {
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
              line + (text.slice(0, inner.index).match(/\n/g)?.length ?? 0),
              comments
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

type Binding = { imported: string; local: string }
type Use = { spec: string; names: string[]; bindings: Binding[] }
type Jsx = {
  tag: string
  attrs: Map<string, string>
  spread: boolean
  children: boolean
}
type Component = {
  name: string
  line: number
  props: Map<string, number>
}
type Parsed = {
  tokens: Token[]
  uses: Use[]
  exports: Map<string, number>
  skip: Set<number>
  counts: Map<string, number>
  jsx: Jsx[]
  tags: Map<string, number>
  components: Component[]
  env: Map<string, boolean>
  envWrites: Set<string>
  comments: Comment[]
}

const readNames = (tokens: Token[], start: number) => {
  const pairs: [string, string][] = []
  let segment: string[] = []
  let at = start + 1
  const flush = () => {
    if (segment.length) pairs.push([segment[0] ?? "", segment.at(-1) ?? ""])
    segment = []
  }
  for (; at < tokens.length && tokens[at]?.text !== "}"; at++) {
    const text = tokens[at]?.text ?? ""
    const next = tokens[at + 1]?.text
    if (text === ",") flush()
    else if (
      text !== "as" &&
      !(text === "type" && next !== "," && next !== "}")
    )
      segment.push(text)
  }
  flush()
  return { pairs, end: at }
}

const balanced = (tokens: Token[], start: number) => {
  let depth = 0
  for (let at = start; at < tokens.length; at++) {
    const text = tokens[at]?.text
    if (text === "{" || text === "(" || text === "[") depth++
    if (text === "}" || text === ")" || text === "]") depth--
    if (depth === 0) return at
  }
  return tokens.length
}

const readJsx = (tokens: Token[], start: number): Jsx => {
  const tag = tokens[start + 1]?.text ?? ""
  const attrs = new Map<string, string>()
  let spread = false
  let at = start + 2
  while (tokens[at]?.text === "." && tokens[at + 1]?.kind === "id") at += 2
  for (; at < tokens.length; at++) {
    const token = tokens[at]
    if (!token || token.text === ">") break
    if (token.text === "/" && tokens[at + 1]?.text === ">")
      return { tag, attrs, spread, children: false }
    if (token.text === "{") {
      if (tokens[at + 1]?.text === "...") spread = true
      at = balanced(tokens, at)
    } else if (token.kind === "id") {
      let name = token.text
      while (tokens[at + 1]?.text === "-" && tokens[at + 2]?.kind === "id") {
        name += `-${tokens[at + 2]?.text ?? ""}`
        at += 2
      }
      if (tokens[at + 1]?.text !== "=") attrs.set(name, "true")
      else if (tokens[at + 2]?.kind === "str") {
        attrs.set(name, JSON.stringify(tokens[at + 2]?.text ?? ""))
        at += 2
      } else {
        const end = balanced(tokens, at + 2)
        attrs.set(
          name,
          tokens
            .slice(at + 2, end + 1)
            .map(item =>
              item.kind === "str" ? JSON.stringify(item.text) : item.text
            )
            .join(" ")
        )
        at = end
      }
    }
  }
  return { tag, attrs, spread, children: true }
}

const readProps = (tokens: Token[], open: number) => {
  const props = new Map<string, number>()
  if (tokens[open + 1]?.text !== "{") return props
  const end = balanced(tokens, open + 1)
  let depth = 0
  for (let at = open + 1; at <= end; at++) {
    const token = tokens[at]
    if (!token) break
    if (["{", "[", "("].includes(token.text)) depth++
    else if (["}", "]", ")"].includes(token.text)) depth--
    const previous = tokens[at - 1]?.text
    if (
      depth === 1 &&
      token.kind === "id" &&
      (previous === "{" || previous === ",")
    )
      props.set(token.text, token.line)
  }
  return props
}

const parse = (source: string): Parsed => {
  const comments: Comment[] = []
  const tokens = tokenize(source, 1, comments)
  const uses: Use[] = []
  const exports = new Map<string, number>()
  const skip = new Set<number>()
  const counts = new Map<string, number>()
  const jsx: Jsx[] = []
  const tags = new Map<string, number>()
  const components: Component[] = []
  const env = new Map<string, boolean>()
  const envWrites = new Set<string>()
  const at = (index: number) => tokens[index]?.text
  const importRanges: [number, number][] = []
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (!token) continue
    const previous = tokens[i - 1]
    if (token.kind === "id")
      counts.set(token.text, (counts.get(token.text) ?? 0) + 1)
    if (token.text === "env" && (at(i + 1) === "." || at(i + 1) === "[")) {
      const name = tokens[i + 2]
      const after = at(i + (at(i + 1) === "[" ? 4 : 3))
      if (name && /^[A-Z][A-Z0-9_]+$/.test(name.text)) {
        if (after === "=") envWrites.add(name.text)
        else
          env.set(
            name.text,
            (env.get(name.text) ?? false) || after === "??" || after === "||"
          )
      }
    }
    if (
      /^[A-Z][A-Z0-9]*_[A-Z0-9_]+$/.test(token.text) &&
      at(i + 1) === ":" &&
      (previous?.text === "{" || previous?.text === ",")
    )
      envWrites.add(token.text)
    if (
      token.text === "<" &&
      (at(i + 1) === "/" ? tokens[i + 2] : tokens[i + 1])?.kind === "id" &&
      (!previous ||
        (previous.kind === "op" && ![")", "]"].includes(previous.text)) ||
        jsxAfter.has(previous.text))
    ) {
      const closing = at(i + 1) === "/"
      const tag = at(i + (closing ? 2 : 1)) ?? ""
      if (/^[A-Z]/.test(tag)) {
        tags.set(tag, (tags.get(tag) ?? 0) + 1)
        if (!closing) jsx.push(readJsx(tokens, i))
      }
    }
    if (
      token.kind === "id" &&
      /^[A-Z]/.test(token.text) &&
      ((previous?.text === "function" && at(i + 1) === "(") ||
        (previous?.text === "const" &&
          at(i + 1) === "=" &&
          at(i + 2) === "(" &&
          tokens[i + 3]?.text === "{"))
    )
      components.push({
        name: token.text,
        line: token.line,
        props: readProps(tokens, at(i + 1) === "(" ? i + 1 : i + 2)
      })
    if (
      token.kind !== "id" ||
      previous?.text === "." ||
      previous?.text === "?."
    )
      continue
    if (
      (token.text === "import" || token.text === "require") &&
      at(i + 1) === "(" &&
      tokens[i + 2]?.kind === "str"
    )
      uses.push({ spec: at(i + 2) ?? "", names: [ALL], bindings: [] })
    else if (
      token.text === "import" &&
      at(i + 1) !== "." &&
      at(i + 1) !== "("
    ) {
      const bindings: Binding[] = []
      let j = i + 1
      if (at(j) === "type" && at(j + 1) !== "from" && at(j + 1) !== ",") j++
      for (; j < tokens.length && tokens[j]?.kind !== "str"; j++) {
        const text = at(j) ?? ""
        if (text === "{") {
          const read = readNames(tokens, j)
          for (const [imported, local] of read.pairs)
            bindings.push({ imported, local })
          j = read.end
        } else if (text === "*" && at(j + 1) === "as")
          bindings.push({ imported: ALL, local: at(j + 2) ?? "" })
        else if (
          tokens[j]?.kind === "id" &&
          !["from", "as"].includes(text) &&
          at(j - 1) !== "as"
        )
          bindings.push({ imported: "default", local: text })
      }
      for (let k = i; k <= j; k++) skip.add(k)
      importRanges.push([i, j])
      uses.push({
        spec: at(j) ?? "",
        names: bindings.map(binding => binding.imported),
        bindings
      })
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
        uses.push({ spec: spec?.text ?? "", names: [ALL], bindings: [] })
      } else if (text === "{") {
        const read = readNames(tokens, j)
        for (const [, name] of read.pairs) exports.set(name, token.line)
        if (at(read.end + 1) === "from") {
          uses.push({
            spec: at(read.end + 2) ?? "",
            names: read.pairs.map(([name]) => name),
            bindings: []
          })
          for (let k = i; k <= read.end + 2; k++) skip.add(k)
        } else
          for (const [local] of read.pairs)
            counts.set(local, (counts.get(local) ?? 1) - 1)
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
  const inImport = (index: number) =>
    importRanges.some(([start, end]) => index >= start && index <= end)
  for (const use of uses)
    for (const binding of use.bindings.filter(item => item.imported === ALL)) {
      const members = new Set<string>()
      let whole = false
      tokens.forEach((token, index) => {
        if (token.text !== binding.local || inImport(index)) return
        if (tokens[index + 1]?.text === "." && tokens[index + 2]?.kind === "id")
          members.add(tokens[index + 2]?.text ?? "")
        else whole = true
      })
      use.names = [
        ...use.names.filter(name => name !== ALL),
        ...(whole ? [ALL] : members)
      ]
    }
  return {
    tokens,
    uses,
    exports,
    skip,
    counts,
    jsx,
    tags,
    components,
    env,
    envWrites,
    comments: comments.filter(item => !directive.test(item.text))
  }
}

const codeFiles = [...texts.keys()].filter(path => codeExt.has(extname(path)))
const parsed = new Map(
  codeFiles.map(path => [path, parse(texts.get(path) ?? "")])
)

const resolveExt = [...codeExt, ".d.ts", ".json"]
const tryFile = (base: string): string[] => {
  const candidates = trackedSet.has(base)
    ? [base]
    : [
        ...resolveExt.map(ext => base + ext),
        ...resolveExt.map(ext => `${base}/index${ext}`)
      ]
  const found = candidates.find(candidate => trackedSet.has(candidate))
  const variants = (file: string) => [
    file,
    ...platforms.map(platform =>
      file.replace(/(\.[cm]?[jt]sx?)$/, `.${platform}$1`)
    )
  ]
  if (found) return variants(found).filter(file => trackedSet.has(file))
  return platforms
    .flatMap(platform => resolveExt.map(ext => `${base}.${platform}${ext}`))
    .filter(file => trackedSet.has(file))
}
const packageName = (spec: string) =>
  spec
    .split("/")
    .slice(0, spec.startsWith("@") ? 2 : 1)
    .join("/")
const isBuiltin = (spec: string) =>
  /^(node|bun):/.test(spec) ||
  spec === "bun" ||
  /^(assert|buffer|child_process|cluster|crypto|dgram|dns|events|fs|http|http2|https|module|net|os|path|perf_hooks|process|querystring|readline|stream|string_decoder|timers|tls|tty|url|util|v8|vm|worker_threads|zlib|async_hooks|constants|punycode|sys|inspector|diagnostics_channel)(\/|$)/.test(
    spec
  )
const exportTargets = (ws: Workspace, subpath: string) => {
  const exported = ws.pkg.exports
  const entry = isRecord(exported)
    ? exported[subpath]
    : subpath === "."
      ? (exported ?? ws.pkg.main ?? ws.pkg.module)
      : undefined
  return strings(entry).flatMap(target => tryFile(join(ws.dir, target)))
}
const resolveLocal = (
  from: string,
  spec: string
): { files: string[]; external?: string } => {
  if (spec.startsWith(".")) return { files: tryFile(join(dirname(from), spec)) }
  if (isBuiltin(spec)) return { files: [] }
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

const configTexts = [...texts].filter(
  ([path]) => !codeExt.has(extname(path)) && !/(^|\/)\.env/.test(path)
)
const commandText = [
  ...workspaces.flatMap(ws => strings(ws.pkg.scripts)),
  ...configTexts
    .filter(([path]) =>
      /\.(ya?ml|toml|sh)$|(^|\/)(Dockerfile|Makefile|Procfile)$/.test(path)
    )
    .map(([, text]) => text),
  ...[...parsed.values()].flatMap(file =>
    file.tokens
      .filter(
        (token, index) =>
          (token.kind === "str" || token.kind === "tpl") &&
          (/\s/.test(token.text) ||
            ["[", ","].includes(file.tokens[index - 1]?.text ?? ""))
      )
      .map(token => token.text)
  )
].join("\n")
const depConfigTexts = configTexts.filter(
  ([path]) =>
    !/\.(md|mdx|txt|lock)$|(^|\/)package\.json$|(^|\/)locales?\//.test(path)
)
const referenceKeys =
  /^(plugins|presets|preset|extends|parser|transformer|types|typeRoots|main|module|entry|setupFiles|setupFilesAfterEnv|require|loader|testEnvironment)$/
const configReferences: [string, string][] = []
const collectReferences = (path: string, value: unknown, keys: string[]) => {
  if (typeof value === "string") {
    if (
      keys.some(
        key =>
          referenceKeys.test(key) && !(key === "plugins" && /lint/i.test(path))
      )
    )
      configReferences.push([path, value])
    for (const match of value.matchAll(
      /node_modules\/((?:@[\w.-]+\/)?[\w.-]+)/g
    ))
      configReferences.push([path, match[1] ?? ""])
  } else if (Array.isArray(value))
    for (const item of value) collectReferences(path, item, keys)
  else if (isRecord(value))
    for (const [key, item] of Object.entries(value))
      collectReferences(path, item, [...keys, key])
}
for (const [path, text] of depConfigTexts) {
  if (/\.json$|rc$/.test(path)) collectReferences(path, parseJson(text), [])
  for (const match of text.matchAll(/node_modules\/((?:@[\w.-]+\/)?[\w.-]+)/g))
    configReferences.push([path, match[1] ?? ""])
}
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
const isPublished = (path: string) => workspaceOf(path)?.pkg.private !== true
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
const externals = new Map<string, Usage>()
const externalSpecs = new Map<string, Set<string>>()
const edges = new Map<string, string[]>()
const localImports = new Map<string, Set<string>>()
const localBindings = new Map<string, { file: string; name: string }>()
for (const [path, file] of parsed) {
  const targets: string[] = []
  const side = isTest(path) ? "test" : "prod"
  for (const use of file.uses) {
    const { files, external } = resolveLocal(path, use.spec)
    if (external) {
      const entry = externals.get(external) ?? {
        prod: new Set(),
        test: new Set()
      }
      entry[side].add(workspaceOf(path)?.dir ?? "")
      externals.set(external, entry)
      const wsDir = workspaceOf(path)?.dir ?? ""
      externalSpecs.set(
        wsDir,
        (externalSpecs.get(wsDir) ?? new Set()).add(use.spec)
      )
    }
    const local = packageName(use.spec)
    if (files.length && byName.has(local)) {
      const wsDir = workspaceOf(path)?.dir ?? ""
      localImports.set(wsDir, (localImports.get(wsDir) ?? new Set()).add(local))
    }
    for (const target of files) {
      targets.push(target)
      const entry = usage.get(target) ?? { prod: new Set(), test: new Set() }
      for (const name of use.names) entry[side].add(name)
      usage.set(target, entry)
      for (const binding of use.bindings)
        localBindings.set(`${path}\0${binding.local}`, {
          file: target,
          name: binding.imported
        })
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
const lineCount = (path: string) => (texts.get(path) ?? "").split("\n").length

const unusedFiles = sorted(
  codeFiles
    .filter(path => !anyReach.has(path))
    .map(path => ({ path, lines: lineCount(path) })),
  (a, b) => b.lines - a.lines
)
const testOnlyFiles = codeFiles
  .filter(path => anyReach.has(path) && !prodReach.has(path) && !isTest(path))
  .map(path => ({ path, lines: lineCount(path) }))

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
  for (const [name, line] of file.exports) {
    if (isRoute(path) && routeExports.has(name)) continue
    const hit = (set?: Set<string>) => Boolean(set?.has(name) || set?.has(ALL))
    if (hit(used?.prod)) continue
    if (publicEntries.has(path) && isPublished(path)) continue
    const local = name !== "default" && (file.counts.get(name) ?? 0) > 1
    if (hit(used?.test) && local) continue
    exportFindings.push({
      path,
      name,
      line,
      status: hit(used?.test)
        ? "only tests use it, production code never does"
        : local
          ? "drop `export` (used in its file)"
          : "unused"
    })
  }
}
const exportRank = ["unused", "only tests use it, production code never does"]
const exportsSorted = sorted(
  exportFindings,
  (a, b) =>
    (exportRank.indexOf(a.status) + 1 || 9) -
      (exportRank.indexOf(b.status) + 1 || 9) ||
    a.path.localeCompare(b.path) ||
    a.line - b.line
)

type PropFinding = { path: string; line: number; text: string }
const propFindings: PropFinding[] = []
for (const [path, file] of parsed) {
  if (isTest(path) || !anyReach.has(path)) continue
  for (const component of file.components) {
    const sites: { file: string; local: string }[] = [
      { file: path, local: component.name }
    ]
    for (const [key, target] of localBindings) {
      const [from = "", local = ""] = key.split("\0")
      const exportedAs = file.exports.has(component.name)
        ? component.name
        : file.exports.has("default")
          ? "default"
          : ""
      if (target.file === path && target.name === exportedAs && exportedAs)
        sites.push({ file: from, local })
    }
    let valueUse = false
    const calls: Jsx[] = []
    for (const site of sites) {
      const other = parsed.get(site.file)
      if (!other) continue
      const allowed =
        (other.tags.get(site.local) ?? 0) + (site.file === path ? 1 : 0)
      if ((other.counts.get(site.local) ?? 0) > allowed) valueUse = true
      calls.push(...other.jsx.filter(call => call.tag === site.local))
    }
    if (valueUse || !calls.length || calls.some(call => call.spread)) continue
    for (const [prop, line] of component.props) {
      const values = calls.map(call =>
        prop === "children" && call.children
          ? "<children>"
          : call.attrs.get(prop)
      )
      if (values.every(value => value === undefined))
        propFindings.push({
          path,
          line,
          text: `${component.name}.${prop}: never passed (${calls.length} calls)`
        })
      else if (
        calls.length > 1 &&
        values.every(value => value === values[0]) &&
        literalValue.test(values[0] ?? "")
      )
        propFindings.push({
          path,
          line,
          text: `${component.name}.${prop}: always ${values[0] === "true" ? "set" : values[0]} (${calls.length} calls)`
        })
    }
  }
}

type Manifest = Record<string, unknown>
const manifestCache = new Map<string, Promise<Manifest>>()
const manifest = (dir: string): Promise<Manifest> => {
  const cached = manifestCache.get(dir)
  if (cached) return cached
  const loaded = Bun.file(`${dir}/package.json`)
    .text()
    .then(
      text => parseJson(text),
      (): Manifest => ({})
    )
  manifestCache.set(dir, loaded)
  return loaded
}
const packageDir = (name: string, file: string) => {
  const marker = `/node_modules/${name}/`
  const index = file.lastIndexOf(marker)
  return index === -1 ? null : file.slice(0, index + marker.length - 1)
}
const findPackage = (name: string, from: string) => {
  const direct = tryResolve(`${name}/package.json`, from)
  if (direct) return dirname(direct)
  const entry = tryResolve(name, from)
  return entry ? packageDir(name, entry) : null
}
const subpathTargets = (field: unknown, subpath: string): string[] => {
  if (typeof field === "string" || Array.isArray(field))
    return subpath === "." ? strings(field) : []
  if (!isRecord(field)) return []
  const keys = Object.keys(field)
  if (!keys.some(key => key.startsWith(".")))
    return subpath === "." ? strings(field) : []
  const exact = field[subpath]
  if (exact !== undefined) return strings(exact)
  for (const key of keys) {
    const star = key.indexOf("*")
    if (star === -1) continue
    const head = key.slice(0, star)
    const tail = key.slice(star + 1)
    if (subpath.startsWith(head) && subpath.endsWith(tail))
      return strings(field[key]).map(target =>
        target.replace(
          "*",
          subpath.slice(head.length, subpath.length - tail.length)
        )
      )
  }
  return []
}

const loadedBy = new Map<string, Set<string>>()
const packageDirs = new Map<string, Set<string>>()
const resolvedBy = new Map<string, Set<string>>()
const nativeFiles = new Map<string, string>()
const envReadByDeps = new Set<string>()
const visited = new Set<string>()
const note = (map: Map<string, Set<string>>, name: string, by: string) =>
  map.set(name, (map.get(name) ?? new Set()).add(by))
const specRe =
  /(?:\bfrom\s*|\bimport\s*\(\s*|(?:\b|__)require\s*\(\s*|\bimport\s+|\bexport\s*\*\s*from\s*)["']([^"'\s]+)["']|(?:\brequire\.resolve|\bimport\.meta\.resolve|\bresolveFrom(?:\.silent)?|\bresolve\.sync|\bresolveSync|\brequireResolve)\s*\(\s*(?:[^()"']{0,80},\s*)?["']([^"'\s]+)["']|["']((?:@[\w.-]+\/)?[\w.-]+)\/package\.json["']/g
const envRe =
  /\benv\s*(?:\.\s*([A-Z][A-Z0-9_]+)|\[\s*["']([A-Z][A-Z0-9_]+)["'])|["']([A-Z][A-Z0-9]*_[A-Z0-9_]+)["']/g

const entryFiles = async (spec: string, from: string) => {
  const name = packageName(spec)
  const dir = findPackage(name, from)
  if (!dir) return { name, files: [] as string[] }
  packageDirs.set(name, (packageDirs.get(name) ?? new Set()).add(dir))
  const pkg = await manifest(dir)
  const subpath = `.${spec.slice(name.length)}`
  const targets = [
    ...subpathTargets(pkg.exports, subpath),
    ...(subpath === "."
      ? [pkg.main, pkg.module, pkg["react-native"], pkg.browser].filter(
          (value): value is string => typeof value === "string"
        )
      : [subpath])
  ]
  const direct = tryResolve(spec, from)
  const files = [
    ...(direct ? [direct] : []),
    ...targets.flatMap(target => {
      const file = tryResolve(`./${target.replace(/^\.\//, "")}`, dir)
      return file ? [file] : []
    })
  ]
  return { name, files }
}
const ownerOf = (file: string) => {
  const index = file.lastIndexOf("/node_modules/")
  return index === -1 ? "" : packageName(file.slice(index + 14))
}
type Traced = {
  next: string[]
  loads: string[]
  resolves: string[]
  native: boolean
}
const traceCache = new Map<string, Promise<Traced>>()
const readTrace = async (file: string): Promise<Traced> => {
  const empty = { next: [], loads: [], resolves: [], native: false }
  if (/\.(json|css|map|d\.ts|md)$/.test(file)) return empty
  const bytes = await Bun.file(file)
    .bytes()
    .catch(() => new Uint8Array())
  if (file.endsWith(".node") || bytes.subarray(0, 1000).includes(0))
    return { ...empty, native: true }
  const text = new TextDecoder().decode(bytes)
  for (const match of text.matchAll(envRe))
    envReadByDeps.add(match[1] ?? match[2] ?? match[3] ?? "")
  const next: string[] = []
  const bare = new Set<string>()
  const resolves = new Set<string>()
  const dir = dirname(file)
  for (const match of text.matchAll(specRe)) {
    const [, load, resolveOnly, packageJson] = match
    const spec = load ?? resolveOnly ?? packageJson ?? ""
    if (!spec || isBuiltin(spec) || spec.includes("${")) continue
    if (!load) {
      if (!spec.startsWith(".")) resolves.add(packageName(spec))
      continue
    }
    if (spec.startsWith(".") || spec.startsWith("/")) {
      const resolved = tryResolve(spec, dir)
      if (resolved) next.push(resolved)
      const target = join(dir, spec)
      const base = target.slice(target.lastIndexOf("/") + 1)
      for (const name of listing(dirname(target)))
        if (
          platforms.some(platform => name.startsWith(`${base}.${platform}.`)) ||
          (name.startsWith(`${base}.`) && !resolved)
        )
          next.push(join(dirname(target), name))
      continue
    }
    bare.add(spec)
  }
  const context = packageRoot(file)
  const found = await Promise.all(
    [...bare].map(spec => entryFilesCached(spec, context, dir))
  )
  return {
    next: [...next, ...found.flatMap(item => item.files)],
    loads: [...bare].map(packageName),
    resolves: [...resolves],
    native: false
  }
}
const traceFile = (file: string) => {
  const cached = traceCache.get(file)
  if (cached) return cached
  const loaded = readTrace(file)
  traceCache.set(file, loaded)
  return loaded
}
const packageRoot = (file: string) => {
  const index = file.lastIndexOf("/node_modules/")
  if (index === -1) return dirname(file)
  const rest = file.slice(index + 14).split("/")
  return (
    file.slice(0, index + 14) +
    rest.slice(0, rest[0]?.startsWith("@") ? 2 : 1).join("/")
  )
}
const entryCache = new Map<string, Promise<{ name: string; files: string[] }>>()
const entryFilesCached = (spec: string, context: string, dir: string) => {
  const key = `${context}\0${spec}`
  const cached = entryCache.get(key)
  if (cached) return cached
  const loaded = entryFiles(spec, dir).then(async result =>
    result.files.length
      ? result
      : ((
          await Promise.all(
            workspaces.map(ws => entryFiles(spec, join(root, ws.dir)))
          )
        ).find(item => item.files.length) ?? result)
  )
  entryCache.set(key, loaded)
  return loaded
}
const trace = async (wsDir: string, seeds: string[]) => {
  const seen = new Set<string>()
  const step = async (frontier: string[]): Promise<void> => {
    if (!frontier.length) return
    for (const file of frontier) {
      seen.add(file)
      visited.add(file)
    }
    const results = await Promise.all(frontier.map(traceFile))
    const next = new Set<string>()
    results.forEach((result, index) => {
      const file = frontier[index] ?? ""
      const owner = ownerOf(file) || "your code"
      if (result.native) nativeFiles.set(`${wsDir}\0${file}`, owner)
      for (const name of result.loads)
        if (name !== owner) note(loadedBy, `${wsDir}\0${name}`, owner)
      for (const name of result.resolves)
        if (name !== owner) note(resolvedBy, `${wsDir}\0${name}`, owner)
      for (const target of result.next) if (!seen.has(target)) next.add(target)
    })
    await step([...next])
  }
  await step([...new Set(seeds.filter(Boolean))])
}

type Dependency = {
  ws: Workspace
  name: string
  field: string
  dir: string | null
  bins: string[]
}
const dependencyFields = [
  "dependencies",
  "devDependencies",
  "optionalDependencies"
]
const dependencies: Dependency[] = await Promise.all(
  workspaces.flatMap(ws =>
    dependencyFields.flatMap(field =>
      Object.keys(record(ws.pkg[field])).map(async name => {
        const dir = findPackage(name, join(root, ws.dir))
        const pkg = dir ? await manifest(dir) : {}
        const bins =
          typeof pkg.bin === "string"
            ? [name.split("/").at(-1) ?? name]
            : Object.keys(record(pkg.bin))
        return { ws, name, field, dir, bins }
      })
    )
  )
)
const binIn = (text: string, bin: string) =>
  new RegExp(`(^|[\\s"'\`;&|(])${escape(bin)}([\\s"'\`;&|)]|$)`, "m").test(text)
const why = new Map<Dependency, string>()
const seedLists = await Promise.all(
  dependencies.map(async dep => {
    const from = join(root, dep.ws.dir)
    const imported = externals.get(dep.name)
    const importedHere =
      imported &&
      (dep.ws.dir === ""
        ? imported.prod.size + imported.test.size > 0
        : imported.prod.has(dep.ws.dir) || imported.test.has(dep.ws.dir))
    const configHit = configReferences.find(
      ([, value]) => value === dep.name || value.startsWith(`${dep.name}/`)
    )
    const entryHit = strings([dep.ws.pkg.main, dep.ws.pkg.module]).find(
      spec => packageName(spec) === dep.name
    )
    const bin = dep.bins.find(name => binIn(commandText, name))
    if (importedHere || localImports.get(dep.ws.dir)?.has(dep.name))
      why.set(dep, "imported by your code")
    else if (entryHit) why.set(dep, `package.json main "${entryHit}"`)
    else if (bin) why.set(dep, `runs as \`${bin}\``)
    else if (configHit) why.set(dep, `named in ${configHit[0]}`)
    if (!why.has(dep) || !dep.dir) return []
    const pkg = await manifest(dep.dir)
    const binPath = bin
      ? typeof pkg.bin === "string"
        ? pkg.bin
        : textOf(record(pkg.bin)[bin])
      : ""
    const binFile = binPath
      ? tryResolve(`./${binPath.replace(/^\.\//, "")}`, dep.dir)
      : null
    const specs = [
      ...(configHit ? [configHit[1]] : []),
      ...(entryHit ? [entryHit] : [])
    ]
    const found = await Promise.all(specs.map(spec => entryFiles(spec, from)))
    return [
      ...found.flatMap(item => item.files),
      ...(binFile ? [binFile] : [])
    ].map(file => ({ ws: dep.ws.dir, file }))
  })
)
const externalSeeds = await Promise.all(
  [...externalSpecs].flatMap(([wsDir, specs]) =>
    [...specs].map(async spec => {
      const { files } = await entryFiles(spec, join(root, wsDir))
      return files.map(file => ({ ws: wsDir, file }))
    })
  )
)
const seedsByWs = new Map<string, string[]>()
for (const { ws, file } of [...seedLists.flat(), ...externalSeeds.flat()])
  seedsByWs.set(ws, [...(seedsByWs.get(ws) ?? []), file])
await Promise.all(
  workspaces.map(ws => trace(ws.dir, seedsByWs.get(ws.dir) ?? []))
)

const requiredPeers = new Map<string, string>()
await Promise.all(
  [
    ...loadedBy.keys(),
    ...[...why.keys()].map(dep => `${dep.ws.dir}\0${dep.name}`)
  ].map(async key => {
    const [wsDir = "", name = ""] = key.split("\0")
    const manifests = await Promise.all(
      [...(packageDirs.get(name) ?? [])].map(manifest)
    )
    for (const pkg of manifests) {
      const optional = record(pkg.peerDependenciesMeta)
      for (const peer of Object.keys(record(pkg.peerDependencies)))
        if (record(optional[peer]).optional !== true)
          requiredPeers.set(`${wsDir}\0${peer}`, name)
    }
  })
)
const nativeTexts = await Promise.all(
  [...nativeFiles].map(async ([key, owner]) => {
    const [wsDir = "", file = ""] = key.split("\0")
    return {
      wsDir,
      owner,
      text: new TextDecoder("latin1").decode(await Bun.file(file).bytes())
    }
  })
)
for (const dep of dependencies) {
  if (why.has(dep)) continue
  const key = `${dep.ws.dir}\0${dep.name}`
  const loaders = loadedBy.get(key)
  const resolvers = resolvedBy.get(key)
  const peerOf = requiredPeers.get(key)
  const native = nativeTexts.find(
    ({ wsDir, text }) =>
      wsDir === dep.ws.dir &&
      [dep.name, ...dep.bins].some(word => text.includes(word))
  )
  const typed = dep.name.startsWith("@types/")
    ? dep.name.slice(7).replace(/^(.+)__/, "@$1/")
    : ""
  const typedUsed =
    typed &&
    (dep.ws.types.includes(typed) ||
      loadedBy.has(`${dep.ws.dir}\0${typed}`) ||
      dependencies.some(
        other => other.ws === dep.ws && other.name === typed && why.has(other)
      ))
  if (loaders) why.set(dep, `loaded by ${[...loaders].slice(0, 3).join(", ")}`)
  else if (peerOf) why.set(dep, `required peer of ${peerOf}`)
  else if (resolvers)
    why.set(dep, `resolved by ${[...resolvers].slice(0, 3).join(", ")}`)
  else if (native) why.set(dep, `referenced by native code of ${native.owner}`)
  else if (typedUsed) why.set(dep, `types for ${typed}`)
}

type DependencyFinding = { where: string; text: string }
const dependencyFindings: DependencyFinding[] = []
for (const dep of dependencies)
  if (!why.has(dep) && !byName.has(dep.name))
    dependencyFindings.push({
      where: `${dep.ws.dir || "."}/package.json`,
      text: `${dep.name} (${dep.field}): ${dep.dir ? "unused" : "unused and not installed"}`
    })
for (const [name, usageOf] of externals) {
  for (const wsDir of new Set([...usageOf.prod, ...usageOf.test])) {
    const ws = workspaces.find(item => item.dir === wsDir)
    if (!ws) continue
    const declared = dependencies.some(
      dep => dep.name === name && (dep.ws === ws || dep.ws.dir === "")
    )
    const builtin = ws.types.includes(name.split("/")[0] ?? "")
    if (!declared && !builtin && name !== String(ws.pkg.name))
      dependencyFindings.push({
        where: `${ws.dir || "."}/package.json`,
        text: `${name}: imported but not declared`
      })
    const dep = dependencies.find(item => item.name === name && item.ws === ws)
    if (
      dep?.field === "dependencies" &&
      !usageOf.prod.has(wsDir) &&
      usageOf.test.has(wsDir) &&
      why.get(dep) === "imported by your code"
    )
      dependencyFindings.push({
        where: `${ws.dir || "."}/package.json`,
        text: `${name}: only tests import it, move to devDependencies`
      })
  }
}
const ranges = new Map<string, Set<string>>()
for (const dep of dependencies) {
  const range = textOf(record(dep.ws.pkg[dep.field])[dep.name])
  if (!range.startsWith("workspace:"))
    ranges.set(dep.name, (ranges.get(dep.name) ?? new Set()).add(range))
}
for (const [name, set] of ranges)
  if (set.size > 1)
    dependencyFindings.push({
      where: "package.json files",
      text: `${name}: different versions ${[...set].join(" vs ")}`
    })

const assetFindings = tracked
  .filter(path => assetExt.has(extname(path).toLowerCase()))
  .filter(path => {
    const base = path.split("/").at(-1) ?? path
    const stem = base.replace(/(@\dx)?\.\w+$/, "")
    const servedAs = path.replace(/^(?:.*\/)?public\//, "/")
    return ![...texts].some(
      ([other, text]) =>
        other !== path &&
        (text.includes(base) ||
          (stem.length > 3 && text.includes(`/${stem}.`)) ||
          (servedAs !== path && text.includes(servedAs)))
    )
  })
const publicFrameworkFiles = new Set([
  "favicon.ico",
  "favicon.png",
  "robots.txt"
])
const assetsUnused = assetFindings.filter(
  path =>
    !(
      /(^|\/)public\//.test(path) &&
      publicFrameworkFiles.has(path.split("/").at(-1) ?? "")
    )
)
const sameFiles = [...hashes.values()].filter(paths => paths.length > 1)

const flatten = (value: unknown, prefix = ""): [string, string][] =>
  isRecord(value)
    ? Object.entries(value).flatMap(([key, child]) =>
        flatten(child, prefix ? `${prefix}.${key}` : key)
      )
    : [[prefix, String(value)]]
const locales = new Map<string, Map<string, Map<string, string>>>()
for (const path of tracked.filter(file =>
  /(^|\/)locales?\/[\w-]+\.json$/.test(file)
)) {
  const group =
    locales.get(dirname(path)) ?? new Map<string, Map<string, string>>()
  group.set(path, new Map(flatten(readJson(path))))
  locales.set(dirname(path), group)
}
const prodTokens = [...parsed]
  .filter(([path]) => !isTest(path))
  .flatMap(([, file]) => file.tokens)
const literals = new Set(
  prodTokens.filter(token => token.kind === "str").map(token => token.text)
)
const patterns = prodTokens
  .filter(token => token.kind === "tpl" && token.text.includes("${"))
  .map(token => token.text.slice(1, -1).split(/\$\{(?:[^{}]|\{[^{}]*\})*\}/))
  .filter(parts => (parts[0] ?? "").includes("."))
  .map(parts => new RegExp(`^${parts.map(escape).join(".+")}$`))
const prefixes = [...literals].filter(text =>
  /^[\w-]+(\.[\w-]+)*\.$/.test(text)
)
const bareKey = (key: string) =>
  key.replace(/_(zero|one|two|few|many|other)$/, "")
const keyUsed = (key: string) => {
  const bare = bareKey(key)
  return (
    literals.has(bare) ||
    patterns.some(pattern => pattern.test(bare)) ||
    prefixes.some(prefix => bare.startsWith(prefix)) ||
    [...literals].some(
      literal => bare.startsWith(`${literal}.`) && literal.includes(".")
    )
  )
}
type KeyFinding = { dir: string; text: string; count: number }
const keyFindings: KeyFinding[] = []
const groupKeys = (keys: string[]) => {
  const groups = new Map<string, string[]>()
  for (const key of keys) {
    const parent = key.split(".").slice(0, -1).join(".")
    groups.set(parent, [
      ...(groups.get(parent) ?? []),
      key.split(".").at(-1) ?? key
    ])
  }
  return [...groups].map(([parent, members]) => ({
    text: `${parent ? `${parent}.` : ""}{${members.join(",")}}`,
    count: members.length
  }))
}
for (const [dir, files] of locales) {
  const union = new Set(
    [...files.values()].flatMap(map => Array.from(map.keys()))
  )
  for (const group of groupKeys([...union].filter(key => !keyUsed(key))))
    keyFindings.push({ dir, text: `${group.text}: unused`, count: group.count })
  for (const [path, keys] of files)
    for (const group of groupKeys([...union].filter(key => !keys.has(key))))
      keyFindings.push({
        dir,
        text: `${group.text}: missing in ${path.split("/").at(-1) ?? path}`,
        count: group.count
      })
  const byValue = new Map<string, string[]>()
  for (const key of union) {
    const value = [...files.values()].map(map => map.get(key) ?? "").join("\0")
    byValue.set(value, [...(byValue.get(value) ?? []), key])
  }
  for (const [value, keys] of byValue) {
    if (keys.length < 2 || value.replace(/\0/g, "").length <= 2) continue
    const bases = new Set(keys.map(bareKey))
    const statics = keys.filter(
      key =>
        literals.has(bareKey(key)) &&
        !patterns.some(pattern => pattern.test(bareKey(key))) &&
        !prefixes.some(prefix => bareKey(key).startsWith(prefix))
    )
    if (bases.size === 1)
      keyFindings.push({
        dir,
        text: `identical plural forms, keep one key: ${keys.join(", ")}`,
        count: keys.length - 1
      })
    else if (statics.length)
      keyFindings.push({
        dir,
        text: `same text in every language: ${keys.map(key => (statics.includes(key) ? key : `${key} (built at runtime)`)).join(", ")}`,
        count: statics.length === keys.length ? keys.length - 1 : statics.length
      })
  }
}

const envFiles = tracked.filter(path =>
  /(^|\/)\.env\.(example|sample|template|dist)$/.test(path)
)
const envDeclared = new Map<string, string>()
for (const path of envFiles)
  for (const match of (texts.get(path) ?? "").matchAll(
    /^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=/gm
  ))
    envDeclared.set(match[1] ?? "", path)
const envRead = new Set(
  [...parsed.values()].flatMap(file => Array.from(file.env.keys()))
)
const envRequired = new Set(
  [...parsed.values()].flatMap(file =>
    Array.from(file.env)
      .filter(([, optional]) => !optional)
      .map(([name]) => name)
  )
)
const envWritten = new Set(
  [...parsed.values()].flatMap(file => Array.from(file.envWrites))
)
const envConfig = depConfigTexts.map(([, text]) => text).join("\n")
const envFindings: string[] = []
if (envFiles.length) {
  for (const [name, path] of envDeclared)
    if (
      !envRead.has(name) &&
      !envReadByDeps.has(name) &&
      !new RegExp(`\\b${name}\\b`).test(`${envConfig}\n${commandText}`)
    )
      envFindings.push(`${path}: ${name} is never read`)
  for (const name of envRequired)
    if (
      !envDeclared.has(name) &&
      !envWritten.has(name) &&
      !/^(NODE_ENV|CI|HOME|PATH|TZ)$/.test(name) &&
      !new RegExp(`\\b${name}\\b`).test(envConfig)
    )
      envFindings.push(
        `${name} is required (read without a default) but missing from ${envFiles.join(", ")}`
      )
}

const ids = new Map<string, number>()
const intern = (text: string) =>
  ids.get(text) ?? (ids.set(text, ids.size), ids.size - 1)
const normal = (token: Token) =>
  token.kind === "str" || token.kind === "tpl" || token.kind === "re"
    ? "$s"
    : token.kind === "num"
      ? "$n"
      : token.text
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
      raw: kept
    }
  })
const dataTokens = new Set(["{", "}", "[", "]", ",", ":"])
const isDataOnly = (tokens: Token[]) =>
  tokens.filter(token => token.kind === "op" && !dataTokens.has(token.text))
    .length <=
  tokens.length / 20
const buckets = new Map<number, number[]>()
const clones: { a: number; p: number; b: number; q: number; length: number }[] =
  []
let power = 1
for (let k = 1; k < minTokens; k++) power = Math.imul(power, 31)
const shift = Math.imul(power, 31)
streams.forEach((stream, f) => {
  const seq = stream.ids
  let hash = 0
  for (let p = 0; p < seq.length; p++) {
    hash = (Math.imul(hash, 31) + (seq[p] ?? 0)) | 0
    if (p >= minTokens)
      hash = (hash - Math.imul(seq[p - minTokens] ?? 0, shift)) | 0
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
      if (length < minTokens) continue
      const left = streams[g]?.raw.slice(q, q + length) ?? []
      const right = stream.raw.slice(start, start + length)
      const sameText = left.every(
        (token, index) => token.text === right[index]?.text
      )
      if (!sameText && isDataOnly(left)) continue
      clones.push({ a: g, p: q, b: f, q: start, length })
    }
    bucket.push(f * 1e7 + start)
    buckets.set(hash, bucket)
  }
})
type Fragment = { path: string; from: number; to: number }
const cloneGroups = new Map<string, Map<string, Fragment>>()
for (const clone of clones) {
  const source = streams[clone.a]
  if (!source) continue
  const key = `${clone.length}:${Bun.hash(source.ids.slice(clone.p, clone.p + clone.length))}`
  const group = cloneGroups.get(key) ?? new Map<string, Fragment>()
  for (const [index, start] of [
    [clone.a, clone.p],
    [clone.b, clone.q]
  ] as const) {
    const stream = streams[index]
    if (stream)
      group.set(`${index}:${start}`, {
        path: stream.path,
        from: stream.raw[start]?.line ?? 0,
        to: stream.raw[start + clone.length - 1]?.line ?? 0
      })
  }
  cloneGroups.set(key, group)
}
const duplicateFindings = sorted(
  [...cloneGroups.values()].map(group => {
    const fragments = sorted(
      group.values(),
      (a, b) => a.path.localeCompare(b.path) || a.from - b.from
    )
    const size = Math.max(...fragments.map(item => item.to - item.from + 1))
    return {
      fragments,
      size,
      saved: size * (fragments.length - 1),
      tests: fragments.every(item => isTest(item.path))
    }
  }),
  (a, b) => b.saved - a.saved
)

const commentFindings = codeFiles
  .filter(
    path =>
      !path.endsWith(".d.ts") || (parsed.get(path)?.tokens.length ?? 0) > 0
  )
  .map(path => {
    const comments = parsed.get(path)?.comments ?? []
    return {
      path,
      comments,
      lines: sum(comments.map(item => item.text.split("\n").length))
    }
  })
  .filter(row => row.comments.length)
const commentsSorted = sorted(commentFindings, (a, b) => b.lines - a.lines)

const problems: [string, string][] = [
  ...unusedFiles.map((row): [string, string] => [
    row.path,
    `unused file (${row.lines} lines)`
  ]),
  ...testOnlyFiles.map((row): [string, string] => [
    row.path,
    "file only reached from tests"
  ]),
  ...exportsSorted.map((row): [string, string] => [
    `${row.path}:${row.line}`,
    `export ${row.name}: ${row.status}`
  ]),
  ...propFindings.map((row): [string, string] => [
    `${row.path}:${row.line}`,
    `prop ${row.text}`
  ]),
  ...dependencyFindings.map((row): [string, string] => [row.where, row.text]),
  ...assetsUnused.map((path): [string, string] => [path, "unused asset"]),
  ...sameFiles.map((paths): [string, string] => [
    paths[0] ?? "",
    `identical to ${paths.slice(1).join(", ")}`
  ]),
  ...keyFindings.map((row): [string, string] => [row.dir, row.text]),
  ...envFindings.map((text): [string, string] => [".env", text]),
  ...duplicateFindings.map((row): [string, string] => [
    `${row.fragments[0]?.path ?? ""}:${row.fragments[0]?.from ?? 0}`,
    `${row.size} duplicated lines, also at ${row.fragments
      .slice(1)
      .map(item => `${item.path}:${item.from}-${item.to}`)
      .join(", ")}`
  ]),
  ...commentsSorted.flatMap(row =>
    row.comments.map((item): [string, string] => [
      `${row.path}:${item.line}`,
      `comment: ${item.text.split("\n")[0]?.slice(0, 60) ?? ""}`
    ])
  )
]
for (const [where, message] of problems)
  console.error(`error ${where} ${message}`)
console.log(
  problems.length
    ? `\n${problems.length} problems in ${codeFiles.length} code files`
    : `No problems in ${codeFiles.length} code files and ${visited.size} dependency files`
)
process.exit(problems.length ? 1 : 0)
