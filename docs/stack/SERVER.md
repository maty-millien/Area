# Server technology selection

**Choice: Bun + Elysia.** Facts collected on 2026-11-28.

## Criteria

From the subject and [PROJECT.md](../PROJECT.md):

- OpenAPI description with a UI, covering every endpoint and its errors.
- Typed calls from the Expo app, with no generation step.
- Scheduled polling of services.
- Google login (OIDC) and OAuth2 tokens for Google, GitHub and Discord.
- Security on a public VM.
- Learnable fast: the four of us write TypeScript, nobody writes Python for the web.

## Comparison

| Criterion                  | Elysia 1.4                                      | Fastify 5                                    | Hono 4                                                | FastAPI                                            |
| -------------------------- | ----------------------------------------------- | -------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------- |
| OpenAPI                    | From the same schema that validates the request | `@fastify/swagger` from route JSON Schemas   | Only routes declared with `createRoute` appear        | Built in, the most mature                          |
| Typed client               | Eden Treaty, inferred                           | Generated, regenerated on every change       | `hono/client`, inferred, slows the IDE as routes grow | Generated, server in another language              |
| Polling                    | `@elysiajs/cron`                                | `@fastify/schedule`                          | croner directly                                       | Needs APScheduler or Celery with a broker          |
| Auth                       | Better Auth                                     | Better Auth                                  | Better Auth                                           | No Better Auth (TypeScript only)                   |
| Security (2026 advisories) | 33: 8 critical, 12 high. Mostly one maintainer  | 14: 6 high, no critical. Several maintainers | 56: 5 high, no critical. Mostly one maintainer        | 1 high, plus 5 in Starlette. Mostly one maintainer |
| Team knowledge             | Maty shipped a server with it                   | Nobody                                       | Nobody                                                | Nobody, and a second language                      |

FastAPI splits the code into two languages and loses Better Auth. Fastify adds a code generation step between server and app. Hono lets a route silently miss from the contract. Elysia ties OpenAPI, validation and client types to one schema.

## Practical evidence

No new code. The evidence is Survivor, Maty's Bun + Elysia 1.4 backend with Better Auth, Drizzle and PostgreSQL (links at commit `5ad081f`):

- [`backend/src/index.ts` L11-L34](https://github.com/EpitechPGE3-2026/G-SVR-500-MPL-5-1-survivor-1/blob/5ad081f289928ac6ecb03d8ae16d887e7f0cc31a/backend/src/index.ts#L11-L34): OpenAPI and its UI at `/swagger` in about twenty lines.
- [`backend/src/api/partners.ts` L127-L211](https://github.com/EpitechPGE3-2026/G-SVR-500-MPL-5-1-survivor-1/blob/5ad081f289928ac6ecb03d8ae16d887e7f0cc31a/backend/src/api/partners.ts#L127-L211): one schema per status code (201, 409, 422, 500), used for validation and documentation.
- [`backend/src/api/index.ts` L20-L38](https://github.com/EpitechPGE3-2026/G-SVR-500-MPL-5-1-survivor-1/blob/5ad081f289928ac6ecb03d8ae16d887e7f0cc31a/backend/src/api/index.ts#L20-L38): all validation errors become 422 in one place, Better Auth mounted under `/auth/*`.
- Eden is checked in Area itself: [`app/src/api/client.ts`](../../app/src/api/client.ts) and [`server/tests/workflows.test.ts`](../../server/tests/workflows.test.ts) use `treaty<App>`, and `bun run ci` typechecks both.

Not covered: `@elysiajs/cron` is untested by us.

## Security

28 Elysia advisories came out on 2026-11-24, fixed in 1.4.31. Several critical ones come from compiling routes with `new Function()`, so more are likely. Most target file uploads, WebSocket, or route paths, which Area does not take from users. Mitigations:

- `elysia >= 1.4.31`, versions locked in `bun.lock`.
- Dependency scan on every pull request (SEC-DEPS, #13).
- JSON bodies only: no uploads, no WebSocket, no server-sent events.
- Caddy in front, so the server is never reached directly.

Fallback: Fastify, whose JSON Schema routes would move over without redesign.

## Decision

Bun + Elysia, with `@elysiajs/openapi`, Eden Treaty, `@elysiajs/cron` and Better Auth.

Accepted costs:

- One main maintainer and a heavy 2026 advisory record, watched by the CI scan.
- Eden ties the app to the server's TypeScript types.
- Only Maty knows Elysia. Survivor serves as the example.

Sources: [Elysia advisories](https://github.com/elysiajs/elysia/security/advisories), [Fastify advisories](https://github.com/fastify/fastify/security/advisories), [Hono advisories](https://github.com/honojs/hono/security/advisories), [FastAPI advisories](https://github.com/fastapi/fastapi/security/advisories), [Eden](https://elysiajs.com/eden/overview), [Better Auth](https://www.better-auth.com/docs/integrations/elysia).
