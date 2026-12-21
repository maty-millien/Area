import { cors } from "@elysiajs/cors"
import { openapi } from "@elysiajs/openapi"
import { about } from "@server/src/about"
import { auth } from "@server/src/auth"
import { oauth } from "@server/src/connections/routes"
import { health } from "@server/src/health"
import { inboxRoutes } from "@server/src/inbox"
import { runs } from "@server/src/runs/routes"
import { services } from "@server/src/services/routes"
import { workflows } from "@server/src/workflows/routes"
import { Elysia } from "elysia"

export const app = new Elysia({ normalize: false })
  .use(cors({ credentials: process.env.NODE_ENV !== "production" }))
  .all("/api/auth/*", ({ request }) => auth.handler(request), {
    detail: { hide: true }
  })
  .use(
    openapi({
      exclude: { staticFile: false },
      documentation: {
        info: { title: "AREA API", version: "0.1.0" }
      }
    })
  )
  .use(about)
  .group("/api", api =>
    api
      .use(health)
      .use(services)
      .use(oauth)
      .use(workflows)
      .use(runs)
      .use(inboxRoutes)
  )

export type App = typeof app
