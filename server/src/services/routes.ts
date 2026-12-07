import { Elysia, t } from "elysia"

import { ErrorBody } from "../errors"
import { signedIn } from "../session"
import { registry } from "./registry"

const Service = t.Object({
  id: t.String(),
  name: t.String(),
  auth: t.Union([t.Literal("oauth2"), t.Literal("none")]),
  connected: t.Boolean()
})

export const services = new Elysia({ prefix: "/services" })
  .use(signedIn)
  .get(
    "",
    () =>
      registry.services.map(({ id, name, auth }) => ({
        id,
        name,
        auth,
        connected: auth === "none"
      })),
    {
      signedIn: true,
      response: { 200: t.Array(Service), 401: ErrorBody },
      detail: {
        tags: ["Services"],
        summary: "Services and their connection state"
      }
    }
  )
  .delete("/:id", ({ status }) => status(204, undefined), {
    params: t.Object({ id: t.String() }),
    signedIn: true,
    response: { 204: t.Void(), 401: ErrorBody },
    detail: { tags: ["Services"], summary: "Disconnect a service" }
  })
