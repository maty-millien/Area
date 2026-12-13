import { cors } from "@elysiajs/cors"
import { openapi } from "@elysiajs/openapi"
import { Elysia } from "elysia"

import { about } from "./about/routes"
import { auth } from "./auth"
import { oauth } from "./connections/routes"
import { runs } from "./runs/routes"
import { services } from "./services/routes"
import { workflows } from "./workflows/routes"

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
  .group("/api", api => api.use(services).use(oauth).use(workflows).use(runs))

export type App = typeof app
