# Server technology selection

We chose Bun + Elysia over Fastify, Hono and FastAPI. It is the only candidate where the OpenAPI description, the request validation and the client types all come from the same route schema with no generation step, and Maty has already shipped a server with it. The cost is security: Elysia had 8 critical advisories in 2026, and we answer it with the mitigations listed in [Security](#security).

Facts and figures were collected on 2026-11-28.

## What the server must do

The criteria come from the subject and from [PROJECT.md](../PROJECT.md):

- Serve an OpenAPI description with a browsable UI, covering every endpoint and its errors, and fail a test when the code and the description disagree.
- Give the Expo app (web and Android) typed calls, so the app can be built against the contract while the logic behind it is written.
- Poll services on a schedule, since our hooks are polling only.
- Log users in with Google (OIDC) and hold OAuth2 tokens for Google, GitHub and Discord.
- Stay secure while exposed on a public VM.
- Be learnable by the four of us in the first week. All four write TypeScript, nobody has used Python for a web server.

## Candidates

- **Bun + Elysia 1.4**: a TypeScript framework built for Bun, with TypeBox schemas on each route.
- **Fastify 5**: the established Node.js framework, part of the OpenJS Foundation, with JSON Schema on each route.
- **Hono 4**: a TypeScript framework that runs on Bun, Node and edge runtimes, with Zod schemas through `@hono/zod-openapi`.
- **FastAPI**: the Python framework, with Pydantic models on each route.

## Comparison

| Criterion                     | Elysia                                                                                                        | Fastify                                                                                                                         | Hono                                                                                                                     | FastAPI                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| OpenAPI generation            | `@elysiajs/openapi` builds the description from the TypeBox schema that also validates the request.           | `@fastify/swagger` builds it from the route JSON Schemas, `@fastify/swagger-ui` serves it.                                      | Routes must be declared with `createRoute` from `@hono/zod-openapi`. A plain Hono route is missing from the description. | Built in from Pydantic models and type hints, Swagger UI at `/docs`. The most mature of the four.                      |
| Typed client                  | Eden Treaty infers the client from the server's type, no generation step.                                     | None. Types are generated from the description, for example with `openapi-typescript`, and must be regenerated on every change. | `hono/client` infers the client from the server's type. Hono's docs warn the IDE slows down as routes grow.              | Generated from the description into TypeScript, and the server types live in another language.                         |
| Background jobs               | `@elysiajs/cron` (on croner) for in-process schedules.                                                        | `@fastify/schedule` (on toad-scheduler).                                                                                        | No official plugin, croner directly.                                                                                     | `BackgroundTasks` only runs after a response, so polling needs APScheduler, or Celery with a Redis or RabbitMQ broker. |
| OAuth2 and OIDC               | Better Auth documents an Elysia integration, and an Expo one for the app.                                     | Better Auth documents Fastify, and `@fastify/oauth2` exists.                                                                    | Better Auth documents Hono.                                                                                              | Better Auth is TypeScript only. Authlib or fastapi-users, with their own session and account model.                    |
| Security (advisories in 2026) | 33: 8 critical, 12 high. Core written almost entirely by one person (1,920 commits, the next contributor 26). | 14: 6 high, no critical. Several core maintainers and a documented threat model.                                                | 56: 5 high, no critical. Mostly one maintainer.                                                                          | 1 (high), plus 5 for Starlette underneath. Mostly one maintainer.                                                      |
| Team knowledge                | Maty built the Survivor backend with it. The others know TypeScript, not Elysia.                              | Nobody has used it. Its plugin model is close to Express.                                                                       | Nobody has used it.                                                                                                      | Nobody writes Python for the web, and it adds a second language next to the Expo app.                                  |

The background jobs row doesn't separate the TypeScript candidates: a cron library doesn't depend on the framework, and a durable queue would be pg-boss on our PostgreSQL in all three cases. It rules out FastAPI only because polling would need a second process or a broker.

FastAPI falls on its own: it generates the best OpenAPI description, but it splits the code base into two languages, loses Better Auth and gives the app generated types instead of inferred ones. Between the three TypeScript frameworks, the typed client decides. Fastify would put a code generation step between every server change and the app, which is exactly the step Eden removes. Hono comes closest to Elysia, but its OpenAPI description only covers routes written with `createRoute`, so nothing stops a route from missing from the contract.

## Practical evidence

We wrote no new code for this selection. The evidence is Survivor, the Tek3 pool project Maty built in September 2026: a Bun + Elysia 1.4 backend with Better Auth, Drizzle and PostgreSQL ([repository](https://github.com/EpitechPGE3-2026/G-SVR-500-MPL-5-1-survivor-1)). The links below point to commit `5ad081f`.

- [`backend/src/index.ts` L11-L34](https://github.com/EpitechPGE3-2026/G-SVR-500-MPL-5-1-survivor-1/blob/5ad081f289928ac6ecb03d8ae16d887e7f0cc31a/backend/src/index.ts#L11-L34) serves the OpenAPI description and its UI at `/swagger` in about twenty lines, with the session cookie declared as a security scheme.
- [`backend/src/api/partners.ts` L127-L211](https://github.com/EpitechPGE3-2026/G-SVR-500-MPL-5-1-survivor-1/blob/5ad081f289928ac6ecb03d8ae16d887e7f0cc31a/backend/src/api/partners.ts#L127-L211) declares the body schema and one response schema per status code (201, 409, 422, 500). The same schemas validate the request and appear in the description, so error responses are documented with no extra work, which the subject requires.
- [`backend/src/api/index.ts` L20-L38](https://github.com/EpitechPGE3-2026/G-SVR-500-MPL-5-1-survivor-1/blob/5ad081f289928ac6ecb03d8ae16d887e7f0cc31a/backend/src/api/index.ts#L20-L38) turns every validation failure into a 422 in one place and mounts all Better Auth routes under `/auth/*` with one handler.

Survivor proves less than we need on three points. Its front-end calls the API without Eden, so we checked the typed client in Area instead: the app builds its client with `treaty<App>` ([`app/src/api/client.ts`](../../app/src/api/client.ts)), the server tests call the routes through Eden ([`server/tests/workflows.test.ts`](../../server/tests/workflows.test.ts)), and `bun run typecheck` in the CI checks both against the server's types. It has no scheduled jobs, so `@elysiajs/cron` hasn't been tested by us. It uses `@elysiajs/swagger`, which `@elysiajs/openapi` replaces for Elysia 1.4, and Area will use the latter.

## Security

Elysia's record is the strongest argument against it. 28 advisories were published on 2026-11-24 alone, fixed in 1.4.31. Several critical ones come from the same design: Elysia compiles each route into JavaScript source with `new Function()` for speed, and route paths, schema property names or form field names reached that source unescaped, which allowed code execution. That design stays, so more advisories of this kind are likely.

The advisories' descriptions suggest most of the November critical ones miss Area. Three concern file upload validation (`t.File`) and one WebSocket validation, and Area has neither. Three inject route paths or schema property names, which in Area are written by us, not sent by users. We still don't rely on that reading, and reduce the risk instead:

- Require `elysia >= 1.4.31`, with exact versions locked in `bun.lock`.
- Run the dependency scan of SEC-DEPS (#13) on every pull request, so a new advisory fails the CI instead of waiting for someone to read it.
- Keep the API to JSON bodies: no file uploads, no WebSocket, no server-sent events.
- Put Caddy in front, so the server is never reached directly from the internet.

Fastify would be the fallback if the rate of critical advisories continued after the MVP. Its routes also carry JSON Schema, so they would move over without redesign, but the app would lose Eden.

## Decision

Bun + Elysia, with `@elysiajs/openapi` for the description, Eden Treaty for the app, `@elysiajs/cron` for polling and Better Auth for accounts.

Accepted costs:

- A framework mostly maintained by one person, with a heavy advisory record in 2026 and breaking changes between minor versions. We follow its releases and advisories through the CI scan.
- Eden ties the app to the server's TypeScript types, so the server can't later move to another language without replacing the client.
- Only Maty knows Elysia. The others learn it on the first contract routes (#7), where Survivor serves as a working example.

## Sources

- Elysia: [OpenAPI plugin](https://elysiajs.com/plugins/openapi), [Eden](https://elysiajs.com/eden/overview), [cron plugin](https://elysiajs.com/plugins/cron), [security advisories](https://github.com/elysiajs/elysia/security/advisories)
- Fastify: [@fastify/swagger](https://github.com/fastify/fastify-swagger), [type providers](https://fastify.dev/docs/latest/Reference/Type-Providers/), [@fastify/schedule](https://github.com/fastify/fastify-schedule), [security policy](https://github.com/fastify/fastify/blob/main/SECURITY.md), [security advisories](https://github.com/fastify/fastify/security/advisories)
- Hono: [Zod OpenAPI](https://hono.dev/examples/zod-openapi), [RPC client](https://hono.dev/docs/guides/rpc), [security advisories](https://github.com/honojs/hono/security/advisories)
- FastAPI: [OpenAPI and docs](https://fastapi.tiangolo.com/features/), [background tasks](https://fastapi.tiangolo.com/tutorial/background-tasks/), [security advisories](https://github.com/fastapi/fastapi/security/advisories)
- Better Auth: [integrations](https://www.better-auth.com/docs/integrations/elysia)
