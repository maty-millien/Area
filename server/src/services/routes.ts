import { ErrorBody, signedIn } from "@server/src/auth"
import { authorizeUrl, encodeState } from "@server/src/connections/oauth"
import { ProviderId, providers } from "@server/src/connections/providers"
import {
  connectedProviders,
  removeConnection
} from "@server/src/connections/store"
import { registry } from "@server/src/services/registry"
import { Elysia, t } from "elysia"

const Service = t.Object({
  id: t.String(),
  name: t.String(),
  auth: t.Union([t.Literal("oauth2"), t.Literal("none")]),
  provider: t.Optional(t.Object({ id: ProviderId, name: t.String() })),
  connected: t.Boolean()
})

const isTrustedCallback = (target: string) => {
  const url = URL.parse(target)
  if (!url) return false
  if (url.protocol === "area:") return true
  if (url.origin === URL.parse(process.env.BETTER_AUTH_URL ?? "")?.origin)
    return true
  if (process.env.NODE_ENV === "production") return false
  return (
    url.protocol === "exp:" ||
    (url.protocol === "http:" && url.hostname === "localhost")
  )
}

const findService = (id: string) =>
  registry.services.find(service => service.id === id)

export const services = new Elysia({ prefix: "/services" })
  .use(signedIn)
  .get(
    "",
    async ({ user }) => {
      const connected = await connectedProviders(user.id)
      return registry.services.map(service => ({
        id: service.id,
        name: service.name,
        auth: service.auth,
        provider:
          service.auth === "oauth2"
            ? {
                id: service.provider,
                name: providers[service.provider].name
              }
            : undefined,
        connected: service.auth === "none" || connected.has(service.provider)
      }))
    },
    {
      signedIn: true,
      response: { 200: t.Array(Service), 401: ErrorBody },
      detail: {
        tags: ["Services"],
        summary: "Services and their connection state",
        description:
          "Services with the same provider share one connection. Only services with auth oauth2 have a provider."
      }
    }
  )
  .post(
    "/:id/connect",
    ({ params, body, user, status }) => {
      const service = findService(params.id)
      if (!service) return status(404, { message: "Service not found" })
      if (service.auth === "none")
        return status(400, { message: `${service.name} needs no connection` })
      if (!isTrustedCallback(body.callbackURL))
        return status(400, { message: "Untrusted callback URL" })
      const state = encodeState({
        userId: user.id,
        serviceId: service.id,
        provider: service.provider,
        callbackURL: body.callbackURL
      })
      const url = authorizeUrl(service.provider, state)
      if (!url)
        return status(503, {
          message: `${providers[service.provider].name} is not configured on this server`
        })
      return { url }
    },
    {
      params: t.Object({ id: t.String() }),
      body: t.Object({ callbackURL: t.String() }),
      signedIn: true,
      response: {
        200: t.Object({ url: t.String() }),
        400: ErrorBody,
        401: ErrorBody,
        404: ErrorBody,
        503: ErrorBody
      },
      detail: {
        tags: ["Services"],
        summary: "Start connecting a service",
        description:
          "Returns the provider's consent page. After consent, the provider sends the user back to callbackURL with connected or error in the query."
      }
    }
  )
  .delete(
    "/:id",
    async ({ params, user, status }) => {
      const service = findService(params.id)
      if (!service) return status(404, { message: "Service not found" })
      if (service.auth === "oauth2")
        await removeConnection(user.id, service.provider)
      return status(204, undefined)
    },
    {
      params: t.Object({ id: t.String() }),
      signedIn: true,
      response: { 204: t.Void(), 401: ErrorBody, 404: ErrorBody },
      detail: {
        tags: ["Services"],
        summary: "Disconnect a service",
        description:
          "Deletes the stored tokens. Gmail and Google Calendar share one Google connection, so disconnecting one disconnects both."
      }
    }
  )
