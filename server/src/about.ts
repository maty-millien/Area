import { describeService, ServiceType } from "@server/src/services/define"
import { registry } from "@server/src/services/registry"
import { Elysia, t } from "elysia"

const About = t.Object({
  schemaVersion: t.Literal(1),
  client: t.Object({ host: t.String() }),
  server: t.Object({
    current_time: t.Integer({ description: "Unix time in seconds" }),
    services: t.Array(ServiceType)
  })
})

export const about = new Elysia().get(
  "/about.json",
  ({ request, server }) => ({
    schemaVersion: 1 as const,
    client: { host: server?.requestIP(request)?.address ?? "" },
    server: {
      current_time: Math.floor(Date.now() / 1000),
      services: registry.services.map(describeService)
    }
  }),
  {
    response: About,
    detail: { tags: ["Discovery"], summary: "Services, Actions and REActions" }
  }
)
