import { describe, expect, it } from "bun:test";
import snapshot from "../openapi.json";
import { app } from "../src/app";

const request = (method: string, path: string, body?: unknown) =>
  app.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    }),
  );

const workflow = { name: "Test", nodes: [], edges: [] };

describe("contract", () => {
  it("matches the committed snapshot (run `bun run openapi:snapshot` after a contract change)", async () => {
    const served = await (await request("GET", "/openapi/json")).json();
    expect(served).toEqual(snapshot);
  });

  it("documents every route", async () => {
    const served = await (await request("GET", "/openapi/json")).json();
    const documented = Object.entries(served.paths).flatMap(([path, operations]) =>
      Object.keys(operations as object).map((method) => `${method.toUpperCase()} ${path}`),
    );
    const routes = app.routes
      .filter((route) => route.method !== "OPTIONS" && !route.path.startsWith("/openapi"))
      .map((route) => `${route.method} ${route.path.replace(/:(\w+)/g, "{$1}")}`);
    expect(documented.sort()).toEqual(routes.sort());
  });

  it.each([
    ["GET", "/about.json", undefined, 200],
    ["GET", "/api/me", undefined, 200],
    ["GET", "/api/services", undefined, 200],
    ["DELETE", "/api/services/github", undefined, 204],
    ["GET", "/api/workflows", undefined, 200],
    ["POST", "/api/workflows", workflow, 201],
    ["GET", "/api/workflows/wf_1", undefined, 200],
    ["GET", "/api/workflows/unknown", undefined, 404],
    ["PUT", "/api/workflows/wf_1", workflow, 200],
    ["PATCH", "/api/workflows/wf_1", { enabled: false }, 200],
    ["DELETE", "/api/workflows/wf_1", undefined, 204],
    ["GET", "/api/workflows/wf_1/runs", undefined, 200],
    ["GET", "/api/runs/run_2", undefined, 200],
    ["GET", "/api/runs/unknown", undefined, 404],
  ] as const)("%s %s answers %#", async (method, path, body, expected) => {
    expect((await request(method, path, body)).status).toBe(expected);
  });

  it("rejects an invalid workflow", async () => {
    expect((await request("POST", "/api/workflows", { name: "" })).status).toBe(422);
  });
});
