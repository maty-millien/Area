# Adding a node to AREA

The server owns the catalogue. A service groups Actions (triggers) and REActions (steps). The builder, validation and execution use the same registry. No plugin code is uploaded or evaluated.

## Contract

See [define.ts](../server/src/services/define.ts) and [the registry](../server/src/services/registry.ts).

- Give every node a stable `service.operation` ID. Changing it breaks saved workflows. Use `name` and `description` for the English fallback.
- Declare the inputs in `parameters` with TypeBox. Use a flat object of strings, numbers, integers and booleans. The builder reads it from `/about.json`. The server validates the graph at save time and rechecks reaction inputs after substituting references.
- Declare every output key in `publishes`. Return strings. Later steps refer to them by the graph node ID, for example `{{ forecast.temperature }}`. A missing key fails the step and stops that run. Never publish credentials.
- An Action implements `poll(params, { userId, signal })`. Return a list of `{ id, outputs }` with stable event IDs. The scheduler records the first poll without firing, then deduplicates per workflow. Return `[]` for no events and throw a safe error if a poll fails. See [Timer](../server/src/services/timer.ts).
- A REAction implements `run(params, { userId, signal })`. Return one output object. Use the owner's connection for API calls, pass `signal` to `fetch`, and check the response shape. A thrown message appears in the run history. See [Weather](../server/src/services/weather.ts).
- For a new service, export a `Service` with `id`, `name`, `auth`, `actions` and `reactions`. Use `auth: "none"` or `auth: "oauth2"` with a registered `provider`. Add it to `createRegistry([...])` in `registry.ts`. A new OAuth provider also needs its client settings, permissions and callback in [providers.ts](../server/src/connections/providers.ts).

## Live exercise: add an uppercase step

1. Start `bun run dev` and sign in on `http://localhost:8081` as `demo@area.example` / `area-demo-2026`. Check that `inbox.uppercase` is absent from `http://localhost:8080/about.json`.
2. Create `server/src/services/uppercase.ts`:

```ts
import { Type as t } from "@sinclair/typebox"

import { reaction } from "./define"

export const uppercase = reaction({
  id: "inbox.uppercase",
  name: "Uppercase text",
  description: "Turns a line of text into capitals.",
  parameters: t.Object({ text: t.String({ maxLength: 500 }) }),
  publishes: ["result"],
  run: async ({ text }) => ({ result: text.toUpperCase() })
})
```

3. In `server/src/services/inbox.ts`, import `{ uppercase }` from `"./uppercase"` and append `uppercase` to `reactions`. No engine or client change is needed.
4. Save the file: the API reloads on its own. Check `curl -fsS http://localhost:8080/about.json | jq '.server.services[].reactions[] | select(.id == "inbox.uppercase")'`. Expect one result with `publishes: ["result"]`.
5. Reload the web app. Create a workflow with Timer every minute, Uppercase text (`pause`), then Send a notification. In Message use the value picker to insert the previous step's `result`. Save and enable. Close the tab, wait for the next minute after the first poll, and reopen Inbox. Expect `PAUSE`. Disable the workflow.
6. With `TEST_DATABASE_URL` pointed at a dedicated test database, run `bun run ci`. Keep the node and its registration in a separate commit. Use `git show --stat` to show the engine did not change.

For production connectors, add tests for outputs, provider errors, account isolation and cancellation. The UI can use optional `catalog` translations in both locales. See [the setup guide](README.md) for deployment and tests.
