import { cors } from "@elysiajs/cors";
import { openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";
import { about } from "./about/routes";
import { me } from "./me/routes";
import { runs } from "./runs/routes";
import { services } from "./services/routes";
import { workflows } from "./workflows/routes";

export const app = new Elysia()
  .use(cors())
  .use(
    openapi({
      exclude: { staticFile: false },
      documentation: {
        info: { title: "AREA API", version: "0.1.0" },
      },
    }),
  )
  .use(about)
  .group("/api", (api) => api.use(me).use(services).use(workflows).use(runs));

export type App = typeof app;
