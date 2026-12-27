import {
  action,
  type NodeContext,
  type Outputs,
  reaction,
  type Service
} from "@server/src/services/define"
import {
  connectedTokens,
  RequestFailed,
  requestJson
} from "@server/src/services/http"
import { Type as t } from "@sinclair/typebox"
import { Value } from "@sinclair/typebox/value"

const api = "https://gmail.googleapis.com/gmail/v1/users/me/messages"
const windowSeconds = 24 * 60 * 60
const pageSize = 100
const maxPages = 2
const batchSize = 10
const maxCached = 5000

const MessageList = t.Object({
  messages: t.Optional(t.Array(t.Object({ id: t.String() }))),
  nextPageToken: t.Optional(t.String())
})

const Message = t.Object({
  id: t.String(),
  snippet: t.Optional(t.String()),
  payload: t.Optional(
    t.Object({
      headers: t.Optional(
        t.Array(t.Object({ name: t.String(), value: t.String() }))
      )
    })
  )
})

const SentMessage = t.Object({ id: t.String() })

const Refusal = t.Object({
  error: t.Object({ errors: t.Array(t.Object({ reason: t.String() })) })
})

type Mail = Outputs<"from" | "subject" | "snippet" | "link">

const mails = new Map<string, Mail>()

const describe = (status: number, body: unknown) => {
  const reasons = Value.Check(Refusal, body)
    ? body.error.errors.map(({ reason }) => reason)
    : []
  if (status === 401) return "Google refused the connection, reconnect Google"
  if (
    status === 429 ||
    reasons.some(reason => /^(user)?rateLimitExceeded$/i.test(reason))
  )
    return "Gmail received too many requests, try again later"
  if (reasons.includes("accessNotConfigured"))
    return "The Gmail API is not enabled for this AREA server"
  return status === 403
    ? "Google refused access to Gmail, reconnect Google and allow Gmail"
    : `Gmail answered ${status}`
}

const gmailInit = async (
  { userId, signal }: NodeContext,
  init: RequestInit = {}
) => {
  const { accessToken } = await connectedTokens(userId, "google")
  return {
    ...init,
    signal,
    headers: {
      accept: "application/json",
      authorization: `Bearer ${accessToken}`,
      ...(init.body ? { "content-type": "application/json" } : {})
    },
    describe
  }
}

type GmailInit = Awaited<ReturnType<typeof gmailInit>>

const receivedRecently = (query: string) => {
  const after = Math.floor(Date.now() / 1000) - windowSeconds
  const search = query.trim()
  return `${search ? `(${search}) ` : ""}after:${after} -in:sent -in:drafts`
}

const listIds = async (
  q: string,
  init: GmailInit,
  pageToken?: string,
  page = 1
): Promise<string[]> => {
  const search = new URLSearchParams({ q, maxResults: String(pageSize) })
  if (pageToken) search.set("pageToken", pageToken)
  const { messages = [], nextPageToken } = await requestJson(
    MessageList,
    `${api}?${search}`,
    init
  )
  const ids = messages.map(({ id }) => id)
  return nextPageToken && page < maxPages
    ? [...ids, ...(await listIds(q, init, nextPageToken, page + 1))]
    : ids
}

const entities: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'"
}

const decodeEntities = (text: string) =>
  text.replace(/&(?:amp|lt|gt|quot|#39);/g, entity => entities[entity] ?? "")

const readMail = async (id: string, init: GmailInit): Promise<Mail> => {
  const search = new URLSearchParams([
    ["format", "metadata"],
    ["metadataHeaders", "From"],
    ["metadataHeaders", "Subject"]
  ])
  const { snippet = "", payload } = await requestJson(
    Message,
    `${api}/${encodeURIComponent(id)}?${search}`,
    init
  )
  const header = (name: string) =>
    payload?.headers?.find(entry => entry.name.toLowerCase() === name)?.value ??
    ""
  return {
    from: header("from"),
    subject: header("subject"),
    snippet: decodeEntities(snippet),
    link: `https://mail.google.com/mail/#all/${id}`
  }
}

const cachedMail = async (userId: string, id: string, init: GmailInit) => {
  const key = `${userId}:${id}`
  const known = mails.get(key)
  if (known) return [{ id, outputs: known }]
  try {
    const outputs = await readMail(id, init)
    mails.set(key, outputs)
    const [oldest] = mails.keys()
    if (mails.size > maxCached && oldest) mails.delete(oldest)
    return [{ id, outputs }]
  } catch (error) {
    if (error instanceof RequestFailed && error.status === 404) return []
    throw error
  }
}

const recipient = (to: string) => {
  const address = (/<([^<>]*)>\s*$/.exec(to)?.[1] ?? to).trim()
  if (
    !/^[!-~]+$/.test(address) ||
    !/^[^@<>,;:"()]+@[^@<>,;:"()]+$/.test(address)
  )
    throw new Error(`"${to}" is not an email address`)
  return address
}

const base64 = (text: string) => Buffer.from(text).toString("base64")

const encodeHeader = (text: string) =>
  (text.replace(/\s+/g, " ").match(/.{1,10}/gu) ?? [])
    .map(part => `=?UTF-8?B?${base64(part)}?=`)
    .join("\r\n ")

const composeMail = (to: string, subject: string, body: string) =>
  [
    `To: ${recipient(to)}`,
    `Subject: ${encodeHeader(subject)}`,
    "Auto-Submitted: auto-generated",
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64(body).replace(/.{76}/g, "$&\r\n")
  ].join("\r\n")

export const gmail: Service = {
  id: "gmail",
  name: "Gmail",
  auth: "oauth2",
  provider: "google",
  actions: [
    action({
      id: "gmail.new_mail",
      name: "New mail matching a search",
      description: "Triggers on each new mail matching a Gmail search query.",
      parameters: t.Object({ query: t.String() }),
      publishes: ["from", "subject", "snippet", "link"],
      poll: async ({ query }, context) => {
        const init = await gmailInit(context)
        const ids = (await listIds(receivedRecently(query), init)).toReversed()
        const batches = Array.from(
          { length: Math.ceil(ids.length / batchSize) },
          (_, index) => ids.slice(index * batchSize, (index + 1) * batchSize)
        )
        return batches.reduce<Promise<{ id: string; outputs: Mail }[]>>(
          async (previous, batch) => {
            const found = await previous
            const read = await Promise.all(
              batch.map(id => cachedMail(context.userId, id, init))
            )
            return [...found, ...read.flat()]
          },
          Promise.resolve([])
        )
      }
    })
  ],
  reactions: [
    reaction({
      id: "gmail.send_mail",
      name: "Send a mail",
      description: "Sends a mail from the connected Gmail account.",
      parameters: t.Object({
        to: t.String(),
        subject: t.String(),
        body: t.String()
      }),
      publishes: ["message_id"],
      run: async ({ to, subject, body }, context) => {
        const raw = Buffer.from(composeMail(to, subject, body)).toString(
          "base64url"
        )
        const init = await gmailInit(context, {
          method: "POST",
          body: JSON.stringify({ raw })
        })
        const { id } = await requestJson(SentMessage, `${api}/send`, init)
        return { message_id: id }
      }
    })
  ]
}
