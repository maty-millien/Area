import { Elysia, t } from "elysia"
import { catalogue } from "../about/catalogue"

const Service = t.Object({
  id: t.String(),
  name: t.String(),
  auth: t.Union([t.Literal("oauth2"), t.Literal("none")]),
  connected: t.Boolean(),
})

export const services = new Elysia({ prefix: "/services" })
  .get(
    "",
    () =>
      catalogue.map(({ id, name, auth }) => ({
        id,
        name,
        auth,
        connected: auth === "none",
      })),
    {
      response: t.Array(Service),
      detail: {
        tags: ["Services"],
        summary: "Services and their connection state",
      },
    },
  )
  .delete("/:id", ({ status }) => status(204, undefined), {
    params: t.Object({ id: t.String() }),
    response: { 204: t.Void() },
    detail: { tags: ["Services"], summary: "Disconnect a service" },
  })
